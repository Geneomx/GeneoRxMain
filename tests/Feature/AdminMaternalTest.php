<?php

namespace Tests\Feature;

use App\Models\AdminAuditLog;
use App\Models\CareLink;
use App\Models\Doctor;
use App\Models\DoctorInvite;
use App\Models\DoctorShare;
use App\Models\User;
use App\Models\UserProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * The admin panel's GeneoRx Maternal pieces: care-team provider types and
 * photos, the care links page, and the Maternal summary on a user.
 *
 * Besides "it works", these pin the privacy line: admin sees links and
 * counts, never a patient's readings or the reason for an alert.
 */
class AdminMaternalTest extends TestCase
{
    use RefreshDatabase;

    private function admin(string $role = 'owner'): User
    {
        return User::factory()->create(['is_admin' => true, 'role' => $role]);
    }

    private function patient(array $portalState = []): User
    {
        $user = User::factory()->create(['is_admin' => false, 'name' => 'Pat Example']);
        if ($portalState !== []) {
            UserProfile::create(['user_id' => $user->id, 'portal_state' => $portalState]);
        }

        return $user;
    }

    private function linked(User $patient, Doctor $doctor): CareLink
    {
        $invite = DoctorInvite::create(['doctor_id' => $doctor->id, 'code' => DoctorInvite::newCode(), 'uses' => 1]);

        return CareLink::open($patient->id, $doctor->id, $invite->id);
    }

    // ── Providers: type and photo ──────────────────────────────────────────

    public function test_admin_can_add_a_nurse_with_a_photo(): void
    {
        Storage::fake('public');

        $this->actingAs($this->admin())->post(route('admin.doctors.store'), [
            'name' => 'Nina Nurse',
            'type' => 'nurse',
            'photo' => UploadedFile::fake()->image('nina.jpg', 300, 300),
        ])->assertRedirect()->assertSessionHasNoErrors();

        $doctor = Doctor::where('name', 'Nina Nurse')->firstOrFail();
        $this->assertSame('nurse', $doctor->type);
        $this->assertNotNull($doctor->photo_path);
        Storage::disk('public')->assertExists($doctor->photo_path);

        // The app is given a URL that serves the file, with no sign-in.
        $this->assertSame('nurse', $doctor->toCareTeamArray()['type']);
        $this->get($doctor->toCareTeamArray()['photo_url'])->assertOk();
    }

    public function test_type_defaults_to_doctor_and_rejects_unknown_values(): void
    {
        $admin = $this->admin();

        $this->actingAs($admin)->post(route('admin.doctors.store'), ['name' => 'Dr Default'])->assertSessionHasNoErrors();
        $this->assertSame('doctor', Doctor::where('name', 'Dr Default')->value('type'));

        $this->actingAs($admin)->post(route('admin.doctors.store'), ['name' => 'Dr Bad', 'type' => 'surgeon'])
            ->assertSessionHasErrors('type');
    }

    public function test_photo_must_be_an_image(): void
    {
        Storage::fake('public');

        $this->actingAs($this->admin())->post(route('admin.doctors.store'), [
            'name' => 'Dr Script',
            'photo' => UploadedFile::fake()->create('x.html', 5, 'text/html'),
        ])->assertSessionHasErrors('photo');

        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_replacing_and_removing_a_photo_deletes_the_old_file(): void
    {
        Storage::fake('public');
        $admin = $this->admin();
        $doctor = Doctor::factory()->create();

        $this->actingAs($admin)->put(route('admin.doctors.update', $doctor), [
            'name' => $doctor->name, 'type' => 'coordinator',
            'photo' => UploadedFile::fake()->image('a.png'),
        ])->assertSessionHasNoErrors();
        $first = $doctor->fresh()->photo_path;
        $this->assertSame('coordinator', $doctor->fresh()->type);

        $this->actingAs($admin)->put(route('admin.doctors.update', $doctor), [
            'name' => $doctor->name, 'type' => 'coordinator',
            'photo' => UploadedFile::fake()->image('b.png'),
        ]);
        $second = $doctor->fresh()->photo_path;
        $this->assertNotSame($first, $second);
        Storage::disk('public')->assertMissing($first);

        $this->actingAs($admin)->put(route('admin.doctors.update', $doctor), [
            'name' => $doctor->name, 'type' => 'coordinator', 'remove_photo' => '1',
        ]);
        $this->assertNull($doctor->fresh()->photo_path);
        Storage::disk('public')->assertMissing($second);
        $this->assertNull($doctor->fresh()->toCareTeamArray()['photo_url']);
    }

    public function test_photo_route_404s_without_a_photo(): void
    {
        $doctor = Doctor::factory()->create();

        $this->get(route('doctor.photo', $doctor))->assertNotFound();
    }

    public function test_support_role_cannot_change_providers(): void
    {
        $doctor = Doctor::factory()->create(['type' => 'doctor']);

        $this->actingAs($this->admin('support'))->put(route('admin.doctors.update', $doctor), [
            'name' => $doctor->name, 'type' => 'pharmacy',
        ])->assertForbidden();
        $this->assertSame('doctor', $doctor->fresh()->type);
    }

    public function test_doctors_page_shows_type_and_linked_count(): void
    {
        $doctor = Doctor::factory()->create(['name' => 'Dr Linked', 'type' => 'doctor']);
        Doctor::factory()->create(['name' => 'Main Pharmacy', 'type' => 'pharmacy']);
        $this->linked($this->patient(), $doctor);

        $this->actingAs($this->admin())->get(route('admin.doctors'))
            ->assertOk()
            ->assertSee('Main Pharmacy')
            ->assertSee('Pharmacy')
            ->assertSee('1 linked patient');

        $this->actingAs($this->admin())->get(route('admin.doctors', ['type' => 'pharmacy']))
            ->assertOk()
            ->assertSee('Main Pharmacy')
            ->assertDontSee('Dr Linked');
    }

    // ── Care links page ────────────────────────────────────────────────────

    public function test_care_links_page_lists_links_and_codes(): void
    {
        $doctor = Doctor::factory()->create(['name' => 'Dr Obi']);
        $patient = $this->patient();
        $link = $this->linked($patient, $doctor);

        $this->actingAs($this->admin('support'))->get(route('admin.care-links'))
            ->assertOk()
            ->assertSee('Pat Example')
            ->assertSee('Dr Obi')
            ->assertSee($link->invite->code)
            ->assertSee('Read-only');
    }

    public function test_care_links_page_is_admin_only(): void
    {
        $this->actingAs($this->patient())->get(route('admin.care-links'))->assertForbidden();
    }

    public function test_ending_a_link_also_stops_sharing_and_is_audited(): void
    {
        $doctor = Doctor::factory()->create();
        $patient = $this->patient();
        $link = $this->linked($patient, $doctor);
        DoctorShare::grant($patient->id, $doctor->id);

        $this->actingAs($this->admin())->post(route('admin.care-links.end', $link))->assertRedirect();

        $this->assertFalse($link->fresh()->isActive());
        $this->assertFalse(DoctorShare::allows($patient->id, $doctor->id));
        $this->assertTrue(AdminAuditLog::where('action', 'care_link.ended')->exists());
    }

    public function test_support_role_cannot_end_a_link_or_turn_off_a_code(): void
    {
        $doctor = Doctor::factory()->create();
        $link = $this->linked($this->patient(), $doctor);
        $support = $this->admin('support');

        $this->actingAs($support)->post(route('admin.care-links.end', $link))->assertForbidden();
        $this->actingAs($support)->post(route('admin.care-links.invites.revoke', $link->invite))->assertForbidden();
        $this->assertTrue($link->fresh()->isActive());
        $this->assertNull($link->invite->fresh()->revoked_at);
    }

    public function test_turning_off_a_code_keeps_existing_links(): void
    {
        $doctor = Doctor::factory()->create();
        $link = $this->linked($this->patient(), $doctor);

        $this->actingAs($this->admin())->post(route('admin.care-links.invites.revoke', $link->invite))->assertRedirect();

        $this->assertSame('revoked', $link->invite->fresh()->status());
        $this->assertTrue($link->fresh()->isActive());
    }

    // ── User detail and dashboard ──────────────────────────────────────────

    private function maternityState(): array
    {
        return [
            'appMode' => 'maternity',
            'maternity' => [
                'pregnancy' => ['status' => 'pregnant', 'dueDate' => now()->addWeeks(16)->toDateString()],
                'vitals' => ['v1' => ['type' => 'bp', 'systolic' => 162, 'diastolic' => 111, 'measuredAt' => now()->toIso8601String()]],
                'alerts' => [
                    'a1' => ['severity' => 'urgent', 'reason' => 'bp_severe', 'detail' => '162/111 mmHg', 'status' => 'open'],
                    'a2' => ['severity' => 'needs_review', 'reason' => 'symptom_watch', 'detail' => 'Headache', 'status' => 'reviewed'],
                ],
            ],
        ];
    }

    public function test_user_detail_shows_mode_stage_and_care_team_but_no_readings(): void
    {
        $doctor = Doctor::factory()->create(['name' => 'Dr Obi']);
        $patient = $this->patient($this->maternityState());
        $this->linked($patient, $doctor);

        $this->actingAs($this->admin())->get(route('admin.user-detail', $patient))
            ->assertOk()
            ->assertSee('GeneoRx Maternal')
            ->assertSee('Maternity')
            ->assertSee('24 weeks pregnant')
            ->assertSee('Dr Obi')
            ->assertSee('1 urgent')
            ->assertDontSee('162/111')
            ->assertDontSee('Headache');
    }

    public function test_user_detail_works_for_a_medication_only_user(): void
    {
        $this->actingAs($this->admin())->get(route('admin.user-detail', $this->patient()))
            ->assertOk()
            ->assertSee('Not chosen yet')
            ->assertSee('Not linked to any provider.');
    }

    public function test_dashboard_counts_maternal_accounts_links_and_alerts(): void
    {
        Cache::flush();
        $doctor = Doctor::factory()->create();
        $this->linked($this->patient($this->maternityState()), $doctor);
        $this->patient(['appMode' => 'maternity']);
        $this->patient(['appMode' => 'medication']);

        $response = $this->actingAs($this->admin())->get(route('admin.dashboard'))->assertOk();

        $stats = $response->viewData('maternalStats');
        $this->assertSame(2, $stats['accounts']);
        $this->assertSame(1, $stats['active_links']);
        $this->assertSame(1, $stats['live_codes']);
        $this->assertSame(1, $stats['alert_patients']);
        $this->assertSame(1, $stats['urgent_patients']);
    }
}
