<?php

namespace App\Http\Controllers;

use App\Models\AdminAuditLog;
use App\Models\CareLink;
use App\Models\Doctor;
use App\Models\DoctorInvite;
use App\Models\DoctorShare;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * GeneoRx Maternal links, for support: who is linked to which provider, and
 * which invite codes are out there. Admin only.
 *
 * Deliberately shows the link, never the record behind it: no readings,
 * check-ins or EPDS answers. Those are shared with the linked clinician by
 * the patient's own consent, not with the business.
 */
class AdminCareLinkController extends Controller
{
    private function requireWrite(): void
    {
        abort_unless(auth()->user()->canWriteAdmin(), 403, 'Support role is read-only.');
    }

    public function index(Request $request)
    {
        $doctorId = $request->integer('doctor') ?: null;
        $status = in_array($request->input('status'), ['active', 'ended'], true) ? $request->input('status') : 'active';
        $search = trim((string) $request->input('q'));

        $links = CareLink::with(['user:id,name,email', 'doctor:id,name,type,specialty', 'invite:id,code'])
            ->when($doctorId, fn ($q) => $q->where('doctor_id', $doctorId))
            ->when($status === 'active', fn ($q) => $q->active())
            ->when($status === 'ended', fn ($q) => $q->whereNotNull('ended_at'))
            ->when($search !== '', fn ($q) => $q->whereHas('user', fn ($u) => $u
                ->where('name', 'like', "%{$search}%")
                ->orWhere('email', 'like', "%{$search}%")))
            ->orderByDesc('linked_at')
            ->paginate(25, ['*'], 'links_page')
            ->withQueryString();

        $invites = DoctorInvite::with('doctor:id,name,is_active')
            ->when($doctorId, fn ($q) => $q->where('doctor_id', $doctorId))
            ->latest()
            ->paginate(25, ['*'], 'invites_page')
            ->withQueryString();

        $shared = DoctorShare::whereIn('user_id', $links->pluck('user_id'))
            ->whereNotNull('granted_at')
            ->whereNull('revoked_at')
            ->get(['user_id', 'doctor_id'])
            ->map(fn ($s) => $s->user_id.':'.$s->doctor_id)
            ->flip();

        $counts = [
            'active' => CareLink::active()->count(),
            'ended' => CareLink::whereNotNull('ended_at')->count(),
            'live_codes' => DoctorInvite::whereNull('revoked_at')
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->where(fn ($q) => $q->whereNull('max_uses')->orWhereColumn('uses', '<', 'max_uses'))
                ->count(),
        ];

        $doctors = Doctor::orderBy('name')->get(['id', 'name', 'type']);
        $selectedDoctor = $doctorId ? $doctors->firstWhere('id', $doctorId) : null;

        return view('admin.care-links', compact(
            'links', 'invites', 'shared', 'counts', 'doctors', 'selectedDoctor', 'status', 'search'
        ));
    }

    /**
     * End a link that should not exist (a wrong code, a patient who moved
     * clinic). Same effect as the patient leaving: the link ends and the
     * clinician's access to the shared summary stops with it.
     */
    public function end(CareLink $link): RedirectResponse
    {
        $this->requireWrite();

        if (! $link->isActive()) {
            return back()->with('error', 'That link has already ended.');
        }

        $link->update(['ended_at' => now()]);
        DoctorShare::revoke($link->user_id, $link->doctor_id);

        AdminAuditLog::record('care_link.ended', $link, [
            'user_id' => $link->user_id,
            'doctor_id' => $link->doctor_id,
        ], 'Care link #'.$link->id);

        return back()->with('success', 'Link ended. '.($link->doctor?->name ?? 'The provider').' can no longer see this patient\'s shared summary.');
    }

    /** Turn off a code, e.g. one printed on a poster that has been misused. */
    public function revokeInvite(DoctorInvite $invite): RedirectResponse
    {
        $this->requireWrite();

        if ($invite->revoked_at !== null) {
            return back()->with('error', 'That code is already turned off.');
        }

        $invite->update(['revoked_at' => now()]);

        AdminAuditLog::record('doctor_invite.revoked', $invite, [
            'doctor_id' => $invite->doctor_id,
            'code' => $invite->code,
        ], 'Invite code '.$invite->code);

        return back()->with('success', "Code {$invite->code} turned off. Patients already linked with it stay linked.");
    }
}
