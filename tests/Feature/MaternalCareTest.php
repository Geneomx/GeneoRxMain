<?php

namespace Tests\Feature;

use App\Models\CareLink;
use App\Models\Doctor;
use App\Models\DoctorShare;
use App\Models\User;
use App\Models\UserProfile;
use App\Models\UserPushToken;
use App\Support\MaternalCare;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * GeneoRx Maternal on the server: the alert rules run on every save, only
 * linked doctors the patient shares with are told, and a doctor sees and
 * reviews only their own linked, sharing patients.
 */
class MaternalCareTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        Http::fake(['exp.host/*' => Http::response(['data' => []], 200)]);
    }

    private function patient(): User
    {
        return User::factory()->create(['is_admin' => false, 'name' => 'Sarah Review']);
    }

    private function doctorWithLogin(): Doctor
    {
        $user = User::factory()->create(['is_admin' => false]);
        UserPushToken::create(['user_id' => $user->id, 'expo_push_token' => 'ExponentPushToken[doc'.$user->id.']']);

        return Doctor::factory()->create(['user_id' => $user->id, 'name' => 'Dr Okafor']);
    }

    private function link(User $patient, Doctor $doctor, bool $share = true): void
    {
        CareLink::open($patient->id, $doctor->id);
        if ($share) {
            DoctorShare::grant($patient->id, $doctor->id);
        }
    }

    private function save(User $patient, array $maternity)
    {
        Sanctum::actingAs($patient);

        return $this->postJson('/api/mobile/profile', ['portal_state' => ['maternity' => $maternity]])->assertOk();
    }

    private function alerts(User $patient): array
    {
        return UserProfile::where('user_id', $patient->id)->first()->portal_state['maternity']['alerts'] ?? [];
    }

    private function pushesTo(string $token): int
    {
        return collect(Http::recorded())->filter(fn ($pair) => str_contains(json_encode($pair[0]->data()), $token))->count();
    }

    public function test_rules_match_the_phone(): void
    {
        $this->assertSame('bp_severe', MaternalCare::evaluateVital(['type' => 'bp', 'systolic' => 165, 'diastolic' => 100])['reason']);
        $this->assertSame('bp_high', MaternalCare::evaluateVital(['type' => 'bp', 'systolic' => 120, 'diastolic' => 90])['reason']);
        $this->assertNull(MaternalCare::evaluateVital(['type' => 'bp', 'systolic' => 139, 'diastolic' => 89]));
        $this->assertSame('glucose_low', MaternalCare::evaluateVital(['type' => 'glucose', 'value' => 60])['reason']);
        $reasons = fn (array $l) => array_column($l, 'reason');
        $this->assertSame(['preeclampsia_symptoms'], $reasons(MaternalCare::evaluateCheckin(['symptoms' => ['headache' => true, 'blurred_vision' => true]], 30)));
        $this->assertSame(['symptom_watch'], $reasons(MaternalCare::evaluateCheckin(['symptoms' => ['swelling' => true], 'movement' => 'less'], 20)));
        $this->assertSame(['movement_less'], $reasons(MaternalCare::evaluateCheckin(['symptoms' => [], 'movement' => 'less'], 28)));
        $this->assertSame(['epds_self_harm'], $reasons(MaternalCare::evaluateEpds(['answers' => '0,0,0,0,0,0,0,0,0,1'])));
        $this->assertSame(['epds_high'], $reasons(MaternalCare::evaluateEpds(['answers' => '2,2,2,2,2,1,1,1,0,0'])));
    }

    public function test_the_server_raises_an_alert_the_phone_did_not_send_and_tells_the_sharing_doctor(): void
    {
        $patient = $this->patient();
        $sharing = $this->doctorWithLogin();
        $notSharing = $this->doctorWithLogin();
        $this->link($patient, $sharing);
        $this->link($patient, $notSharing, share: false);

        $this->save($patient, ['vitals' => ['v1' => ['type' => 'bp', 'systolic' => 165, 'diastolic' => 112, 'measuredAt' => now()->toIso8601String(), 'source' => 'manual']]]);

        $alerts = array_values($this->alerts($patient));
        $this->assertCount(1, $alerts);
        $this->assertSame('urgent', $alerts[0]['severity']);
        $this->assertSame('server', $alerts[0]['source']);
        $this->assertNotEmpty($alerts[0]['notifiedAt']);
        $this->assertSame(1, $this->pushesTo('doc'.$sharing->user_id));
        $this->assertSame(0, $this->pushesTo('doc'.$notSharing->user_id));
    }

    public function test_an_alert_the_phone_sent_is_not_doubled_and_a_resave_does_not_push_again(): void
    {
        $patient = $this->patient();
        $doctor = $this->doctorWithLogin();
        $this->link($patient, $doctor);
        $payload = [
            'vitals' => ['v1' => ['type' => 'bp', 'systolic' => 150, 'diastolic' => 95, 'measuredAt' => now()->toIso8601String()]],
            'alerts' => ['a1' => ['severity' => 'needs_review', 'reason' => 'bp_high', 'detail' => '150/95 mmHg', 'status' => 'open', 'createdAt' => now()->toIso8601String()]],
        ];

        $this->save($patient, $payload);
        $this->save($patient, $payload);

        $this->assertSame(['a1'], array_keys($this->alerts($patient)));
        $this->assertSame(1, $this->pushesTo('doc'.$doctor->user_id));
    }

    public function test_no_link_means_no_push_and_no_notified_stamp(): void
    {
        $patient = $this->patient();
        $this->save($patient, ['epds' => ['e1' => ['answers' => '0,0,0,0,0,0,0,0,0,2', 'takenAt' => now()->toIso8601String()]]]);

        $alerts = array_values($this->alerts($patient));
        $this->assertSame('epds_self_harm', $alerts[0]['reason']);
        $this->assertArrayNotHasKey('notifiedAt', $alerts[0]);
        Http::assertNothingSent();
    }

    public function test_a_linked_sharing_doctor_sees_the_patient_and_reviews_an_alert(): void
    {
        $patient = $this->patient();
        $doctor = $this->doctorWithLogin();
        $this->link($patient, $doctor);
        $this->save($patient, [
            'pregnancy' => ['status' => 'pregnant', 'dueDate' => now()->addWeeks(16)->toDateString()],
            'vitals' => ['v1' => ['type' => 'bp', 'systolic' => 145, 'diastolic' => 92, 'measuredAt' => now()->toIso8601String()]],
        ]);
        $alertId = array_key_first($this->alerts($patient));

        Sanctum::actingAs($doctor->user);
        $this->getJson('/api/mobile/clinic/patients')->assertOk()
            ->assertJsonPath('patients.0.maternity.week', 24)
            ->assertJsonPath('patients.0.maternity.alerts.open', 1);
        $this->getJson("/api/mobile/clinic/patients/{$patient->id}/maternity")->assertOk()
            ->assertJsonPath('patient.name', 'Sarah Review')
            ->assertJsonPath("maternity.vitals.v1.systolic", 145);

        $this->postJson("/api/mobile/clinic/patients/{$patient->id}/alerts/{$alertId}/review", ['note' => 'Recheck tomorrow'])->assertOk();
        $alert = $this->alerts($patient)[$alertId];
        $this->assertSame('reviewed', $alert['status']);
        $this->assertSame('Dr Okafor', $alert['reviewedBy']);
        $this->assertSame('Recheck tomorrow', $alert['reviewNote']);

        $this->postJson("/api/mobile/clinic/patients/{$patient->id}/alerts/nope/review")->assertNotFound();
    }

    public function test_doctors_without_a_live_link_or_share_are_refused(): void
    {
        $patient = $this->patient();
        $stranger = $this->doctorWithLogin();
        $notSharing = $this->doctorWithLogin();
        $this->link($patient, $notSharing, share: false);
        $this->save($patient, ['vitals' => ['v1' => ['type' => 'bp', 'systolic' => 165, 'diastolic' => 112, 'measuredAt' => now()->toIso8601String()]]]);
        $alertId = array_key_first($this->alerts($patient));

        Sanctum::actingAs($stranger->user);
        $this->getJson("/api/mobile/clinic/patients/{$patient->id}/maternity")->assertForbidden();
        $this->postJson("/api/mobile/clinic/patients/{$patient->id}/alerts/{$alertId}/review")->assertForbidden();

        Sanctum::actingAs($notSharing->user);
        $this->getJson("/api/mobile/clinic/patients/{$patient->id}/maternity")->assertForbidden()->assertJsonPath('code', 'not_shared');
        $this->getJson('/api/mobile/clinic/patients')->assertOk()->assertJsonPath('patients.0.maternity', null);
        $this->assertSame('open', $this->alerts($patient)[$alertId]['status']);
    }

    public function test_the_web_clinic_shows_the_record_and_reviews_an_alert(): void
    {
        $patient = $this->patient();
        $doctor = $this->doctorWithLogin();
        $this->link($patient, $doctor);
        $this->save($patient, [
            'pregnancy' => ['status' => 'pregnant', 'dueDate' => now()->addWeeks(16)->toDateString()],
            'vitals' => ['v1' => ['type' => 'bp', 'systolic' => 165, 'diastolic' => 112, 'measuredAt' => now()->toIso8601String()]],
            'checkins' => [now()->toDateString() => ['symptoms' => ['headache' => true], 'feeling' => 'low']],
            'epds' => ['e1' => ['answers' => '1,1,1,1,1,1,1,1,1,0', 'takenAt' => now()->toIso8601String()]],
        ]);
        $alertId = collect($this->alerts($patient))->search(fn ($a) => $a['reason'] === 'bp_severe');

        $this->actingAs($doctor->user)->get('/clinic/patients')->assertOk()->assertSee('24 weeks pregnant')->assertSee('1 urgent');
        $this->actingAs($doctor->user)->get("/clinic/patients/{$patient->id}")->assertOk()
            ->assertSee('Severe-range blood pressure')->assertSee('165/112 mmHg')->assertSee('Mark reviewed');

        $this->actingAs($doctor->user)->post("/clinic/patients/{$patient->id}/alerts/{$alertId}/review", ['note' => 'Call me'])
            ->assertRedirect("/clinic/patients/{$patient->id}");
        $this->assertSame('reviewed', $this->alerts($patient)[$alertId]['status']);

        $stranger = $this->doctorWithLogin();
        $this->actingAs($stranger->user)->get("/clinic/patients/{$patient->id}")->assertForbidden();
    }
}
