<?php

namespace Tests\Feature;

use App\Models\CareLink;
use App\Models\ConsultMessage;
use App\Models\Doctor;
use App\Models\DoctorInvite;
use App\Models\DoctorMessage;
use App\Models\DoctorShare;
use App\Models\User;
use App\Support\ConsultChat;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Doctor ↔ patient linking by invite code (GeneoRx Maternal).
 *
 * The danger is the same as the rest of the clinic: a code must only ever
 * link the patient who used it to the doctor who made it, a link must not
 * quietly hand over the health summary, and a doctor must not be able to
 * reach a patient who never linked.
 */
class CareLinkTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        Http::fake(['exp.host/*' => Http::response(['data' => []], 200)]);
    }

    private function patient(string $name = 'A Patient'): User
    {
        return User::factory()->create(['is_admin' => false, 'name' => $name]);
    }

    private function doctorWithLogin(array $overrides = []): Doctor
    {
        $user = User::factory()->create(['is_admin' => false]);

        return Doctor::factory()->create($overrides + ['user_id' => $user->id]);
    }

    private function invite(Doctor $doctor, array $extra = []): DoctorInvite
    {
        return DoctorInvite::create($extra + ['doctor_id' => $doctor->id, 'code' => DoctorInvite::newCode()]);
    }

    // ── Codes ──────────────────────────────────────────────────────────────

    public function test_codes_are_eight_unambiguous_uppercase_characters(): void
    {
        for ($i = 0; $i < 50; $i++) {
            $this->assertMatchesRegularExpression('/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/', DoctorInvite::newCode());
        }
    }

    public function test_a_doctor_creates_lists_and_revokes_their_own_codes_only(): void
    {
        $doctor = $this->doctorWithLogin();
        $other = $this->doctorWithLogin();
        $theirs = $this->invite($other);

        Sanctum::actingAs($doctor->user);

        $created = $this->postJson('/api/mobile/clinic/invites', ['expires_in_days' => 7, 'max_uses' => 1])
            ->assertCreated()
            ->assertJsonPath('invite.status', 'active')
            ->assertJsonPath('invite.max_uses', 1)
            ->json('invite');
        $this->assertSame('geneorx://join?code='.$created['code'], $created['join_url']);

        $this->getJson('/api/mobile/clinic/invites')
            ->assertOk()
            ->assertJsonCount(1, 'invites')
            ->assertJsonPath('invites.0.code', $created['code']);

        $this->postJson("/api/mobile/clinic/invites/{$created['id']}/revoke")
            ->assertOk()->assertJsonPath('invite.status', 'revoked');

        $this->postJson("/api/mobile/clinic/invites/{$theirs->id}/revoke")->assertForbidden();
        $this->assertNull($theirs->fresh()->revoked_at);
    }

    public function test_patients_cannot_reach_the_invite_endpoints(): void
    {
        Sanctum::actingAs($this->patient());
        $this->postJson('/api/mobile/clinic/invites')->assertForbidden();
        $this->getJson('/api/mobile/clinic/patients')->assertForbidden();
    }

    // ── Claiming ───────────────────────────────────────────────────────────

    public function test_a_valid_code_links_the_patient_without_sharing_by_default(): void
    {
        $doctor = $this->doctorWithLogin(['name' => 'Dr Okafor']);
        $invite = $this->invite($doctor);
        $patient = $this->patient();
        Sanctum::actingAs($patient);

        // Lowercase, with a space: what people actually type.
        $code = strtolower(substr($invite->code, 0, 4).' '.substr($invite->code, 4));

        $this->postJson('/api/mobile/care-links/claim', ['code' => $code])
            ->assertCreated()
            ->assertJsonPath('doctor.id', $doctor->id)
            ->assertJsonPath('doctor.name', 'Dr Okafor')
            ->assertJsonPath('link.active', true)
            ->assertJsonPath('link.shared', false)
            ->assertJsonMissingPath('doctor.mobile')
            ->assertJsonMissingPath('doctor.email');

        $this->assertTrue(CareLink::activeBetween($patient->id, $doctor->id));
        $this->assertSame(1, $invite->fresh()->uses);
        $this->assertFalse(DoctorShare::allows($patient->id, $doctor->id));

        $this->getJson('/api/mobile/care-links')
            ->assertOk()->assertJsonCount(1, 'links')
            ->assertJsonPath('links.0.doctor.id', $doctor->id);
    }

    public function test_share_true_turns_on_the_summary_share(): void
    {
        $doctor = $this->doctorWithLogin();
        $invite = $this->invite($doctor);
        $patient = $this->patient();
        Sanctum::actingAs($patient);

        $this->postJson('/api/mobile/care-links/claim', ['code' => $invite->code, 'share' => true])
            ->assertCreated()->assertJsonPath('link.shared', true);

        $this->assertTrue(DoctorShare::allows($patient->id, $doctor->id));
    }

    public function test_expired_revoked_used_up_and_unknown_codes_are_refused(): void
    {
        $doctor = $this->doctorWithLogin();
        $expired = $this->invite($doctor, ['expires_at' => now()->subMinute()]);
        $revoked = $this->invite($doctor, ['revoked_at' => now()]);
        $usedUp = $this->invite($doctor, ['max_uses' => 1, 'uses' => 1]);

        $patient = $this->patient();
        Sanctum::actingAs($patient);

        $this->postJson('/api/mobile/care-links/claim', ['code' => $expired->code])
            ->assertStatus(422)->assertJsonPath('code', 'expired');
        $this->postJson('/api/mobile/care-links/claim', ['code' => $revoked->code])
            ->assertStatus(422)->assertJsonPath('code', 'revoked');
        $this->postJson('/api/mobile/care-links/claim', ['code' => $usedUp->code])
            ->assertStatus(422)->assertJsonPath('code', 'used_up');
        $this->postJson('/api/mobile/care-links/claim', ['code' => 'ZZZZZZZZ'])
            ->assertNotFound()->assertJsonPath('code', 'unknown');

        $this->assertSame(0, CareLink::count());
        $this->assertSame(1, $usedUp->fresh()->uses);
    }

    public function test_a_one_use_code_is_spent_by_the_first_patient(): void
    {
        $doctor = $this->doctorWithLogin();
        $invite = $this->invite($doctor, ['max_uses' => 1]);

        Sanctum::actingAs($this->patient('First'));
        $this->postJson('/api/mobile/care-links/claim', ['code' => $invite->code])->assertCreated();

        Sanctum::actingAs($this->patient('Second'));
        $this->postJson('/api/mobile/care-links/claim', ['code' => $invite->code])
            ->assertStatus(422)->assertJsonPath('code', 'used_up');
    }

    public function test_claiming_again_while_linked_is_refused_and_uses_no_use(): void
    {
        $doctor = $this->doctorWithLogin();
        $invite = $this->invite($doctor);
        $patient = $this->patient();
        Sanctum::actingAs($patient);

        $this->postJson('/api/mobile/care-links/claim', ['code' => $invite->code])->assertCreated();
        $this->postJson('/api/mobile/care-links/claim', ['code' => $invite->code])
            ->assertStatus(422)->assertJsonPath('code', 'already_linked');

        $this->assertSame(1, $invite->fresh()->uses);
        $this->assertSame(1, CareLink::where('user_id', $patient->id)->count());
    }

    public function test_leaving_ends_the_link_and_the_share_and_relinking_reuses_the_row(): void
    {
        $doctor = $this->doctorWithLogin();
        $invite = $this->invite($doctor);
        $patient = $this->patient();
        Sanctum::actingAs($patient);

        $linkId = $this->postJson('/api/mobile/care-links/claim', ['code' => $invite->code, 'share' => true])
            ->json('link.id');

        $this->deleteJson("/api/mobile/care-links/{$linkId}")->assertOk();
        $this->assertFalse(CareLink::activeBetween($patient->id, $doctor->id));
        $this->assertFalse(DoctorShare::allows($patient->id, $doctor->id));
        $this->getJson('/api/mobile/care-links')->assertJsonCount(0, 'links');

        $this->postJson('/api/mobile/care-links/claim', ['code' => $invite->code])->assertCreated();
        $this->assertSame(1, CareLink::where('user_id', $patient->id)->count());
        $this->assertTrue(CareLink::activeBetween($patient->id, $doctor->id));
    }

    public function test_a_patient_cannot_end_someone_elses_link(): void
    {
        $doctor = $this->doctorWithLogin();
        $link = CareLink::open($this->patient()->id, $doctor->id);

        Sanctum::actingAs($this->patient('Stranger'));
        $this->deleteJson("/api/mobile/care-links/{$link->id}")->assertForbidden();
        $this->assertTrue($link->fresh()->isActive());
    }

    // ── Registration ───────────────────────────────────────────────────────

    public function test_register_with_a_good_doctor_code_links_the_new_account(): void
    {
        Notification::fake();
        $doctor = $this->doctorWithLogin();
        $invite = $this->invite($doctor);

        $this->postJson('/api/auth/register', [
            'name' => 'New Mum',
            'email' => 'mum@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
            'doctor_code' => $invite->code,
        ])->assertCreated()
            ->assertJsonPath('care_link.doctor.id', $doctor->id)
            ->assertJsonPath('doctor_code_warning', null);

        $user = User::where('email', 'mum@example.com')->firstOrFail();
        $this->assertTrue(CareLink::activeBetween($user->id, $doctor->id));
    }

    public function test_register_with_a_bad_doctor_code_still_creates_the_account(): void
    {
        Notification::fake();

        $this->postJson('/api/auth/register', [
            'name' => 'New Mum',
            'email' => 'mum2@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
            'doctor_code' => 'NOPE2345',
        ])->assertCreated()
            ->assertJsonStructure(['token'])
            ->assertJsonPath('care_link', null)
            ->assertJsonPath('doctor_code_warning.code', 'unknown');

        $this->assertDatabaseHas('users', ['email' => 'mum2@example.com']);
        $this->assertSame(0, CareLink::count());
    }

    // ── What a link gives the doctor ───────────────────────────────────────

    public function test_a_link_makes_the_patient_the_doctors_own_but_the_summary_still_needs_a_share(): void
    {
        $doctor = $this->doctorWithLogin();
        $patient = $this->patient();
        Sanctum::actingAs($doctor->user);

        // Not linked, never wrote: not my patient.
        $this->getJson("/api/mobile/clinic/patients/{$patient->id}/summary")->assertForbidden();

        CareLink::open($patient->id, $doctor->id);

        // Linked now, but nothing shared.
        $this->getJson("/api/mobile/clinic/patients/{$patient->id}/summary")
            ->assertForbidden()->assertJsonPath('code', 'not_shared');

        DoctorShare::grant($patient->id, $doctor->id);
        $this->getJson("/api/mobile/clinic/patients/{$patient->id}/summary")->assertOk();

        $this->getJson('/api/mobile/clinic/patients')
            ->assertOk()->assertJsonCount(1, 'patients')
            ->assertJsonPath('patients.0.patient_id', $patient->id)
            ->assertJsonPath('patients.0.summary_shared', true);
    }

    public function test_another_doctors_linked_patient_is_not_visible(): void
    {
        $doctor = $this->doctorWithLogin();
        $other = $this->doctorWithLogin();
        $patient = $this->patient();
        CareLink::open($patient->id, $other->id);
        DoctorShare::grant($patient->id, $other->id);

        Sanctum::actingAs($doctor->user);
        $this->getJson('/api/mobile/clinic/patients')->assertOk()->assertJsonCount(0, 'patients');
        $this->getJson("/api/mobile/clinic/patients/{$patient->id}/summary")->assertForbidden();
        $this->postJson("/api/mobile/clinic/patients/{$patient->id}/messages", ['body' => 'Hello'])
            ->assertForbidden();
        $this->assertSame(0, DoctorMessage::count());
    }

    public function test_a_doctor_cannot_message_first_a_patient_who_only_wrote_to_them(): void
    {
        $doctor = $this->doctorWithLogin();
        $patient = $this->patient();
        DoctorMessage::create(['user_id' => $patient->id, 'doctor_id' => $doctor->id, 'body' => 'Q', 'status' => 'new']);

        Sanctum::actingAs($doctor->user);
        $this->postJson("/api/mobile/clinic/patients/{$patient->id}/messages", ['body' => 'Hello'])
            ->assertForbidden();
    }

    public function test_an_ended_link_stops_the_doctor_messaging_first(): void
    {
        $doctor = $this->doctorWithLogin();
        $patient = $this->patient();
        CareLink::open($patient->id, $doctor->id)->update(['ended_at' => now()]);

        Sanctum::actingAs($doctor->user);
        $this->postJson("/api/mobile/clinic/patients/{$patient->id}/messages", ['body' => 'Hello'])
            ->assertForbidden();
    }

    public function test_a_doctor_starts_a_thread_with_a_linked_patient(): void
    {
        $doctor = $this->doctorWithLogin(['name' => 'Dr Okafor']);
        $patient = $this->patient('Amina');
        CareLink::open($patient->id, $doctor->id);

        Sanctum::actingAs($doctor->user);
        $this->postJson("/api/mobile/clinic/patients/{$patient->id}/messages", ['body' => 'How is your BP today?'])
            ->assertCreated()
            ->assertJsonPath('thread.opened_by', 'doctor')
            ->assertJsonPath('thread.status', 'answered')
            ->assertJsonPath('thread.patient', 'Amina')
            ->assertJsonCount(1, 'thread.thread')
            ->assertJsonPath('thread.thread.0.from', 'doctor');

        $thread = DoctorMessage::firstOrFail();
        $this->assertSame('doctor', $thread->opened_by);

        // The patient sees it as the doctor's line, and their reply puts it
        // in the doctor's queue like any follow-up.
        Sanctum::actingAs($patient);
        $this->getJson('/api/mobile/doctor-messages')
            ->assertOk()
            ->assertJsonPath('messages.0.opened_by', 'doctor')
            ->assertJsonPath('messages.0.thread.0.from', 'doctor');

        $this->postJson("/api/mobile/doctor-messages/{$thread->id}/reply", ['body' => 'Fine, 118/76'])
            ->assertSuccessful();
        $this->assertSame('new', $thread->fresh()->status);

        $transcript = ConsultChat::transcript($thread->fresh());
        $this->assertSame([ConsultMessage::DOCTOR, ConsultMessage::PATIENT], $transcript->pluck('sender')->all());
    }

    public function test_patient_opened_threads_read_exactly_as_before(): void
    {
        $doctor = $this->doctorWithLogin();
        $thread = DoctorMessage::create([
            'user_id' => $this->patient()->id, 'doctor_id' => $doctor->id, 'body' => 'Q', 'status' => 'new',
        ]);

        $this->assertSame('patient', $thread->fresh()->opened_by);
        $this->assertSame(ConsultMessage::PATIENT, ConsultChat::transcript($thread->fresh())->first()->sender);
    }

    // ── Web clinic ─────────────────────────────────────────────────────────

    public function test_the_web_clinic_patients_page_creates_shows_and_revokes_codes(): void
    {
        $doctor = $this->doctorWithLogin();
        $patient = $this->patient('Linked Lucy');
        CareLink::open($patient->id, $doctor->id);

        $this->actingAs($doctor->user)
            ->post('/clinic/invites', ['expires_in_days' => '', 'max_uses' => '5'])
            ->assertRedirect('/clinic/patients');

        $invite = DoctorInvite::where('doctor_id', $doctor->id)->firstOrFail();
        $this->assertSame(5, $invite->max_uses);
        $this->assertNull($invite->expires_at);

        $this->get('/clinic/patients')
            ->assertOk()
            ->assertSee($invite->code)
            ->assertSee('geneorx://join?code='.$invite->code, false)
            ->assertSee('Linked Lucy');

        $this->post("/clinic/invites/{$invite->id}/revoke")->assertRedirect('/clinic/patients');
        $this->assertNotNull($invite->fresh()->revoked_at);
    }

    public function test_the_web_clinic_messages_only_linked_patients_first(): void
    {
        $doctor = $this->doctorWithLogin();
        $linked = $this->patient();
        $stranger = $this->patient('Stranger');
        CareLink::open($linked->id, $doctor->id);

        $this->actingAs($doctor->user)
            ->post("/clinic/patients/{$stranger->id}/messages", ['body' => 'Hi'])
            ->assertForbidden();

        $this->post("/clinic/patients/{$linked->id}/messages", ['body' => 'Hi'])->assertRedirect();
        $this->assertSame('doctor', DoctorMessage::where('user_id', $linked->id)->value('opened_by'));
    }

    public function test_a_doctor_cannot_revoke_another_doctors_code_on_the_web(): void
    {
        $doctor = $this->doctorWithLogin();
        $theirs = $this->invite($this->doctorWithLogin());

        $this->actingAs($doctor->user)->post("/clinic/invites/{$theirs->id}/revoke")->assertForbidden();
        $this->assertNull($theirs->fresh()->revoked_at);
    }
}
