<?php

namespace App\Support;

use App\Models\AppointmentRequest;
use App\Models\CareLink;
use App\Models\ConsultMessage;
use App\Models\Doctor;
use App\Models\DoctorInvite;
use App\Models\DoctorMessage;
use App\Models\DoctorShare;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Doctor ↔ patient linking for GeneoRx Maternal, in one place for the
 * patient's app, registration, the clinic app and the web clinic.
 */
final class CareLinks
{
    /**
     * Somebody who has written to, booked with, or linked to this doctor.
     * The one definition of "my patient" for both the clinic API and /clinic.
     */
    public static function isMyPatient(Doctor $doctor, User $user): bool
    {
        return CareLink::activeBetween($user->id, $doctor->id)
            || DoctorMessage::where('doctor_id', $doctor->id)->where('user_id', $user->id)->exists()
            || AppointmentRequest::where('doctor_id', $doctor->id)->where('user_id', $user->id)->exists();
    }

    /**
     * Use a code. Returns [link, null] on success or [null, error] where
     * error is unknown | revoked | expired | used_up | doctor_inactive |
     * own_code | already_linked.
     *
     * Counting a use and making the link happen together under a row lock, so
     * two patients racing for the last use of a one-use code cannot both win.
     *
     * @return array{0: ?CareLink, 1: ?string}
     */
    public static function claim(User $user, ?string $code, bool $share = false): array
    {
        return DB::transaction(function () use ($user, $code, $share) {
            $normalized = DoctorInvite::normalize($code);
            $invite = $normalized === ''
                ? null
                : DoctorInvite::with('doctor')->where('code', $normalized)->lockForUpdate()->first();

            if (! $invite) {
                return [null, 'unknown'];
            }
            if ($problem = $invite->problem()) {
                return [null, $problem];
            }
            // A clinician scanning their own poster to test it.
            if ($invite->doctor->user_id === $user->id) {
                return [null, 'own_code'];
            }
            if (CareLink::activeBetween($user->id, $invite->doctor_id)) {
                return [null, 'already_linked'];
            }

            $invite->increment('uses');
            $link = CareLink::open($user->id, $invite->doctor_id, $invite->id, self::roleFor($invite->doctor));

            // Only with the patient's explicit yes, sent as share: true.
            if ($share) {
                DoctorShare::grant($user->id, $invite->doctor_id);
            }

            return [$link->load('doctor'), null];
        });
    }

    /** A sensible starting role from the directory type; the patient can't pick yet. */
    private static function roleFor(Doctor $doctor): string
    {
        return ($doctor->type ?? 'doctor') === 'nurse' ? 'nurse' : (($doctor->type ?? 'doctor') === 'doctor' ? 'ob' : 'other');
    }

    /** The words a phone shows for each refusal. */
    public static function message(string $error): string
    {
        return match ($error) {
            'unknown' => 'That code was not recognised. Check it and try again.',
            'revoked' => 'That code has been turned off by the clinic.',
            'expired' => 'That code has expired. Ask your clinic for a new one.',
            'used_up' => 'That code has already been used. Ask your clinic for a new one.',
            'doctor_inactive' => 'That clinician is not taking new patients here.',
            'own_code' => 'This is your own invite code.',
            'already_linked' => 'You are already linked to this clinician.',
            default => 'That code cannot be used.',
        };
    }

    /**
     * A linked doctor opens a conversation. Stored like a patient-opened
     * thread with opened_by = doctor, and its opening line also written to
     * reply_body so app builds that predate chat still show it as an answer.
     * Status 'answered': the doctor is now waiting on the patient, not the
     * other way round.
     */
    public static function doctorStartsThread(Doctor $doctor, User $author, User $patient, string $body): DoctorMessage
    {
        $thread = DoctorMessage::create([
            'user_id' => $patient->id,
            'doctor_id' => $doctor->id,
            'body' => $body,
            'opened_by' => ConsultMessage::DOCTOR,
            'status' => 'answered',
            'reply_body' => $body,
            'replied_at' => now(),
            'replied_by' => $author->id,
        ]);

        ConsultAlerts::doctorStartedThread($thread, $body);

        return $thread;
    }
}
