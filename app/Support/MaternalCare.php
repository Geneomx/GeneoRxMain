<?php

namespace App\Support;

use App\Models\CareLink;
use App\Models\Doctor;
use App\Models\DoctorShare;
use App\Models\User;
use App\Models\UserProfile;
use App\Services\PushService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * GeneoRx Maternal on the server: the early-warning rules, telling linked
 * doctors about new alerts, and the doctor's read-only view of a patient.
 *
 * The phone keeps everything in portal_state.maternity as maps keyed by id.
 * The phone raises alerts itself (so they show offline); the server runs the
 * same rules on every save so an alert cannot be skipped by an old or
 * modified app, and it is the only place that tells doctors.
 *
 * The numbers mirror mobile/src/maternity/health.ts (ALERT_RULES) and
 * epds.ts (EPDS_RULES). PROVISIONAL until the client's clinician signs off.
 */
final class MaternalCare
{
    public const RULES = [
        'bp_review' => [140, 90],
        'bp_urgent' => [160, 110],
        'hr_review' => 120,
        'glucose_high' => 140,
        'glucose_low' => 60,
        'movement_from_week' => 28,
        'epds_review' => 13,
    ];

    /** Sections a linked doctor may see, newest first where it matters. */
    private const SNAPSHOT_LIMITS = ['vitals' => 200, 'labs' => 50, 'checkins' => 30, 'alerts' => 50, 'epds' => 20];

    /** What each alert means, in the doctor's words. */
    public const REASONS = [
        'bp_high' => 'Blood pressure above the review threshold',
        'bp_severe' => 'Severe-range blood pressure',
        'hr_high' => 'High heart rate',
        'glucose_high' => 'High glucose',
        'glucose_low' => 'Low glucose',
        'preeclampsia_symptoms' => 'Headache with blurred vision',
        'short_breath' => 'Shortness of breath',
        'symptom_watch' => 'Symptom reported',
        'movement_less' => 'Reduced fetal movement',
        'epds_high' => 'EPDS score at or above the review threshold',
        'epds_self_harm' => 'EPDS item 10: thoughts of self-harm',
    ];

    /** Whole weeks since the birth, or null if not postpartum. */
    public static function postpartumWeek(array $maternity): ?int
    {
        $p = $maternity['pregnancy'] ?? null;
        if (! is_array($p) || ($p['status'] ?? null) !== 'postpartum' || empty($p['deliveryDate'])) {
            return null;
        }
        try {
            return max(0, intdiv((int) Carbon::parse($p['deliveryDate'])->startOfDay()->diffInDays(now()->startOfDay(), false), 7));
        } catch (\Throwable) {
            return null;
        }
    }

    /** "24 weeks pregnant" / "3 weeks postpartum" / null. */
    public static function stageLabel(array $maternity): ?string
    {
        if (($w = self::pregnancyWeek($maternity)) !== null) {
            return $w.' weeks pregnant';
        }
        if (($w = self::postpartumWeek($maternity)) !== null) {
            return $w.' weeks postpartum';
        }

        return null;
    }

    // ── Rules ──────────────────────────────────────────────────────────────

    /** @return array{severity: string, reason: string, detail?: string}|null */
    public static function evaluateVital(array $v): ?array
    {
        $type = $v['type'] ?? null;
        if ($type === 'bp' && is_numeric($v['systolic'] ?? null) && is_numeric($v['diastolic'] ?? null)) {
            $s = (float) $v['systolic'];
            $d = (float) $v['diastolic'];
            $detail = ((int) round($s)).'/'.((int) round($d)).' mmHg';
            if ($s >= self::RULES['bp_urgent'][0] || $d >= self::RULES['bp_urgent'][1]) {
                return ['severity' => 'urgent', 'reason' => 'bp_severe', 'detail' => $detail];
            }
            if ($s >= self::RULES['bp_review'][0] || $d >= self::RULES['bp_review'][1]) {
                return ['severity' => 'needs_review', 'reason' => 'bp_high', 'detail' => $detail];
            }
        }
        $value = is_numeric($v['value'] ?? null) ? (float) $v['value'] : null;
        if ($type === 'hr' && $value !== null && $value >= self::RULES['hr_review']) {
            return ['severity' => 'needs_review', 'reason' => 'hr_high', 'detail' => ((int) round($value)).' bpm'];
        }
        if ($type === 'glucose' && $value !== null) {
            if ($value >= self::RULES['glucose_high']) {
                return ['severity' => 'needs_review', 'reason' => 'glucose_high', 'detail' => ((int) round($value)).' mg/dL'];
            }
            if ($value <= self::RULES['glucose_low']) {
                return ['severity' => 'needs_review', 'reason' => 'glucose_low', 'detail' => ((int) round($value)).' mg/dL'];
            }
        }

        return null;
    }

    /** @return list<array{severity: string, reason: string, detail?: string}> */
    public static function evaluateCheckin(array $c, ?int $pregnancyWeek): array
    {
        $s = is_array($c['symptoms'] ?? null) ? $c['symptoms'] : [];
        $on = fn (string $k) => ($s[$k] ?? false) === true;
        $out = [];
        if ($on('short_breath')) {
            $out[] = ['severity' => 'urgent', 'reason' => 'short_breath'];
        }
        $preeclampsia = $on('headache') && $on('blurred_vision');
        if ($preeclampsia) {
            $out[] = ['severity' => 'urgent', 'reason' => 'preeclampsia_symptoms'];
        }
        if (($c['movement'] ?? null) === 'less' && $pregnancyWeek !== null && $pregnancyWeek >= self::RULES['movement_from_week']) {
            $out[] = ['severity' => 'urgent', 'reason' => 'movement_less'];
        }
        $watch = array_values(array_filter(['headache', 'swelling', 'blurred_vision'], $on));
        if (! $preeclampsia && $watch !== []) {
            $out[] = ['severity' => 'needs_review', 'reason' => 'symptom_watch', 'detail' => implode(',', $watch)];
        }

        return $out;
    }

    /** @return list<array{severity: string, reason: string, detail?: string}> */
    public static function evaluateEpds(array $e): array
    {
        $scores = array_map('intval', explode(',', (string) ($e['answers'] ?? '')));
        if (count($scores) !== 10) {
            return [];
        }
        $out = [];
        if ($scores[9] > 0) {
            $out[] = ['severity' => 'urgent', 'reason' => 'epds_self_harm'];
        }
        $total = array_sum($scores);
        if ($total >= self::RULES['epds_review']) {
            $out[] = ['severity' => 'needs_review', 'reason' => 'epds_high', 'detail' => 'EPDS '.$total];
        }

        return $out;
    }

    /** Completed weeks of pregnancy from the due date, or null if not pregnant. */
    public static function pregnancyWeek(array $maternity, ?Carbon $today = null): ?int
    {
        $p = $maternity['pregnancy'] ?? null;
        if (! is_array($p) || ($p['status'] ?? null) !== 'pregnant' || empty($p['dueDate'])) {
            return null;
        }
        try {
            $due = Carbon::parse($p['dueDate'])->startOfDay();
        } catch (\Throwable) {
            return null;
        }
        $daysToGo = ($today ?? now())->copy()->startOfDay()->diffInDays($due, false);

        return max(0, intdiv(280 - (int) $daysToGo, 7));
    }

    // ── On every profile save ──────────────────────────────────────────────

    /**
     * Called inside the save transaction with the merged portal state.
     * Adds any alert the rules call for that the phone did not send, stamps
     * new alerts with who was told, and returns the new open alerts so the
     * caller can send pushes once the transaction has committed.
     *
     * @return list<array<string, mixed>>
     */
    public static function onSave(User $user, array $before, array &$merged, array $patch): array
    {
        $patchM = is_array($patch['maternity'] ?? null) ? $patch['maternity'] : null;
        if ($patchM === null || ! is_array($merged['maternity'] ?? null)) {
            return [];
        }
        $beforeM = is_array($before['maternity'] ?? null) ? $before['maternity'] : [];
        $m = &$merged['maternity'];

        $isNew = fn (string $section, string $key) => ! isset($beforeM[$section][$key]) && is_array($m[$section][$key] ?? null);

        // Alerts the phone raised in this save.
        $newAlertIds = [];
        foreach ((array) ($patchM['alerts'] ?? []) as $id => $a) {
            if (is_array($a) && $isNew('alerts', (string) $id)) {
                $newAlertIds[] = (string) $id;
            }
        }
        $sentReasons = array_map(fn ($id) => $m['alerts'][$id]['reason'] ?? null, $newAlertIds);

        // What the rules say about what was added in this save.
        $drafts = [];
        foreach ((array) ($patchM['vitals'] ?? []) as $id => $v) {
            if (is_array($v) && $isNew('vitals', (string) $id) && ($d = self::evaluateVital($v))) {
                $drafts[] = $d;
            }
        }
        $week = self::pregnancyWeek($m);
        foreach ((array) ($patchM['checkins'] ?? []) as $date => $c) {
            // A check-in is keyed by day and may be re-sent; only judge the first save of a day.
            if (is_array($c) && $isNew('checkins', (string) $date)) {
                array_push($drafts, ...self::evaluateCheckin($c, $week));
            }
        }
        foreach ((array) ($patchM['epds'] ?? []) as $id => $e) {
            if (is_array($e) && $isNew('epds', (string) $id)) {
                array_push($drafts, ...self::evaluateEpds($e));
            }
        }

        $now = now()->toIso8601String();
        foreach ($drafts as $d) {
            if (in_array($d['reason'], $sentReasons, true)) {
                continue;
            }
            $id = self::newId();
            $m['alerts'][$id] = $d + ['detail' => null, 'status' => 'open', 'createdAt' => $now, 'source' => 'server'];
            $newAlertIds[] = $id;
            $sentReasons[] = $d['reason'];
        }

        if ($newAlertIds === []) {
            return [];
        }

        $told = self::doctorsToTell($user)->isNotEmpty();
        $out = [];
        foreach ($newAlertIds as $id) {
            if (($m['alerts'][$id]['status'] ?? 'open') !== 'open') {
                continue;
            }
            if ($told) {
                // Lets the phone say "your care team has been notified" truthfully.
                $m['alerts'][$id]['notifiedAt'] = $now;
            }
            $out[] = ['id' => $id] + $m['alerts'][$id];
        }

        return $out;
    }

    /** Linked doctors with a sign-in whom this patient lets see their health data. */
    public static function doctorsToTell(User $user)
    {
        return CareLink::active()->with('doctor.user')
            ->where('user_id', $user->id)->get()
            ->map(fn (CareLink $l) => $l->doctor)
            ->filter(fn (?Doctor $d) => $d && $d->user && DoctorShare::allows($user->id, $d->id))
            ->unique('id')->values();
    }

    /**
     * Push to each doctor. Only the patient's name and how urgent: the
     * reading itself stays out of the lock screen.
     *
     * @param  list<array<string, mixed>>  $alerts
     */
    public static function notifyDoctors(User $user, array $alerts): void
    {
        if ($alerts === []) {
            return;
        }
        $urgent = collect($alerts)->contains(fn ($a) => ($a['severity'] ?? null) === 'urgent');
        $who = $user->name ?: 'A patient';
        $title = $urgent ? 'Urgent alert: '.$who : 'Alert to review: '.$who;
        $body = count($alerts) > 1 ? count($alerts).' new alerts. Open GeneoRx to review.' : 'Open GeneoRx to review.';

        foreach (self::doctorsToTell($user) as $doctor) {
            app(PushService::class)->toUser($doctor->user, $title, $body, ['type' => 'maternal_alert', 'patient' => $user->id]);
        }
    }

    // ── The doctor's view ──────────────────────────────────────────────────

    /** The maternity sections, trimmed, in the same shape the phone stores them. */
    public static function snapshot(User $user): array
    {
        $m = (array) (($user->profile?->portal_state ?? [])['maternity'] ?? []);
        $newest = function (string $section, string $field) use ($m) {
            $rows = array_filter((array) ($m[$section] ?? []), 'is_array');
            uasort($rows, fn ($a, $b) => strcmp((string) ($b[$field] ?? ''), (string) ($a[$field] ?? '')));

            return array_slice($rows, 0, self::SNAPSHOT_LIMITS[$section], true);
        };
        $checkins = array_filter((array) ($m['checkins'] ?? []), 'is_array');
        krsort($checkins);

        return [
            'pregnancy' => is_array($m['pregnancy'] ?? null) ? $m['pregnancy'] : null,
            'vitals' => $newest('vitals', 'measuredAt'),
            'labs' => $newest('labs', 'date'),
            'checkins' => array_slice($checkins, 0, self::SNAPSHOT_LIMITS['checkins'], true),
            'alerts' => $newest('alerts', 'createdAt'),
            'epds' => $newest('epds', 'takenAt'),
            'meds' => array_filter((array) ($m['meds'] ?? []), 'is_array'),
            'appointments' => array_filter((array) ($m['appointments'] ?? []), 'is_array'),
            'units' => is_array($m['units'] ?? null) ? $m['units'] : null,
        ];
    }

    /** Counts for the doctor's patient list. */
    public static function openAlertCounts(User $user): array
    {
        $alerts = array_filter((array) (($user->profile?->portal_state ?? [])['maternity']['alerts'] ?? []), 'is_array');
        $open = array_filter($alerts, fn ($a) => ($a['status'] ?? 'open') === 'open');

        return [
            'open' => count($open),
            'urgent' => count(array_filter($open, fn ($a) => ($a['severity'] ?? null) === 'urgent')),
        ];
    }

    /**
     * A doctor marks one alert reviewed. Returns false if there is no such alert.
     * Locked, because the phone may be saving at the same moment.
     */
    public static function reviewAlert(User $patient, Doctor $doctor, string $alertId, ?string $note): bool
    {
        $done = DB::transaction(function () use ($patient, $doctor, $alertId, $note) {
            $profile = UserProfile::where('user_id', $patient->id)->lockForUpdate()->first();
            $state = $profile?->portal_state ?? [];
            if (! is_array($state['maternity']['alerts'][$alertId] ?? null)) {
                return false;
            }
            $state['maternity']['alerts'][$alertId] = array_merge($state['maternity']['alerts'][$alertId], [
                'status' => 'reviewed',
                'statusAt' => now()->toIso8601String(),
                'reviewedBy' => $doctor->name,
                'reviewNote' => $note !== null && trim($note) !== '' ? trim($note) : null,
            ]);
            $profile->update(['portal_state' => $state]);

            return true;
        });

        if ($done) {
            app(PushService::class)->toUser($patient, 'Your care team reviewed an alert', ($doctor->name ?: 'Your care team').' looked at your alert. Open GeneoRx for details.', ['type' => 'maternal_alert_reviewed']);
        }

        return $done;
    }

    private static function newId(): string
    {
        return base_convert((string) (int) (microtime(true) * 1000), 10, 36).substr(bin2hex(random_bytes(4)), 0, 5);
    }
}
