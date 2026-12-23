@extends('admin.layout')
@section('title', 'Care links')

@section('content')
@php
  $canWrite = auth()->user()->canWriteAdmin();
  $roleLabels = ['ob' => 'OB / GYN', 'mfm' => 'Maternal Fetal Medicine', 'nurse' => 'Nurse', 'other' => 'Care team'];
  $inviteLabels = [
    'active' => ['Live', 'badge-success'],
    'revoked' => ['Turned off', ''],
    'expired' => ['Expired', ''],
    'used_up' => ['Used up', ''],
    'doctor_inactive' => ['Provider inactive', ''],
  ];
@endphp

<div class="page-header">
  <div>
    <h1>Care links</h1>
    <p>GeneoRx Maternal: which patients are linked to which provider, and the invite codes that link them.
       This page shows the links only. Patients' readings and answers are shared with their own clinician, not shown here.</p>
  </div>
</div>

<div class="stats-grid" style="grid-template-columns:repeat(3,1fr);">
  <div class="stat-card">
    <div class="stat-label">Active links</div>
    <div class="stat-value {{ $counts['active'] > 0 ? 'teal' : '' }}">{{ number_format($counts['active']) }}</div>
    <div class="stat-sub">Patient linked to a provider</div>
  </div>
  <div class="stat-card">
    <div class="stat-label">Ended links</div>
    <div class="stat-value">{{ number_format($counts['ended']) }}</div>
    <div class="stat-sub">Left by the patient or ended here</div>
  </div>
  <div class="stat-card">
    <div class="stat-label">Live invite codes</div>
    <div class="stat-value">{{ number_format($counts['live_codes']) }}</div>
    <div class="stat-sub">Can still be used to link</div>
  </div>
</div>

<form method="GET" action="{{ route('admin.care-links') }}" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px;align-items:flex-end;">
  <div style="flex:1;min-width:200px;">
    <label style="font-size:11.5px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:5px;">Patient</label>
    <input type="search" name="q" value="{{ $search }}" placeholder="Name or email…" style="width:100%;">
  </div>
  <div>
    <label style="font-size:11.5px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:5px;">Provider</label>
    <select name="doctor" style="min-width:200px;">
      <option value="">All providers</option>
      @foreach ($doctors as $d)
        <option value="{{ $d->id }}" @selected($selectedDoctor?->id === $d->id)>{{ $d->name }} ({{ $d->typeLabel() }})</option>
      @endforeach
    </select>
  </div>
  <div>
    <label style="font-size:11.5px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:5px;">Links</label>
    <select name="status">
      <option value="active" @selected($status === 'active')>Active</option>
      <option value="ended" @selected($status === 'ended')>Ended</option>
    </select>
  </div>
  <div style="display:flex;gap:8px;">
    <button type="submit" class="btn btn-primary">Filter</button>
    @if ($search !== '' || $selectedDoctor || $status !== 'active')
      <a href="{{ route('admin.care-links') }}" class="btn btn-ghost">Clear</a>
    @endif
  </div>
</form>

{{-- Links --}}
<div class="admin-card" style="margin-bottom:20px;">
  <div class="admin-card-hd">
    <div>
      <h2>{{ $status === 'ended' ? 'Ended links' : 'Active links' }}</h2>
      <p>{{ $links->total() }} {{ Str::plural('link', $links->total()) }}@if ($selectedDoctor) with {{ $selectedDoctor->name }}@endif</p>
    </div>
  </div>
  @if ($links->isEmpty())
    <div style="padding:40px 22px;text-align:center;color:var(--text-muted);">
      No {{ $status === 'ended' ? 'ended' : 'active' }} links{{ $search !== '' || $selectedDoctor ? ' match this filter' : ' yet' }}.
    </div>
  @else
    <div class="admin-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Patient</th>
            <th>Provider</th>
            <th>Role</th>
            <th>Linked</th>
            <th>How</th>
            <th>Summary shared</th>
            <th style="text-align:right;">{{ $status === 'ended' ? 'Ended' : 'Actions' }}</th>
          </tr>
        </thead>
        <tbody>
          @foreach ($links as $link)
            <tr>
              <td>
                @if ($link->user)
                  <a href="{{ route('admin.user-detail', $link->user) }}"><strong>{{ $link->user->name }}</strong></a>
                  <div style="font-size:12px;color:var(--text-muted);">{{ $link->user->email }}</div>
                @else
                  <span style="color:var(--text-muted);">Deleted account</span>
                @endif
              </td>
              <td>
                {{ $link->doctor?->name ?? 'Removed provider' }}
                @if ($link->doctor)
                  <div style="font-size:12px;color:var(--text-muted);">{{ $link->doctor->typeLabel() }}</div>
                @endif
              </td>
              <td>{{ $roleLabels[$link->role] ?? $link->role }}</td>
              <td title="{{ $link->linked_at?->toDayDateTimeString() }}">{{ $link->linked_at?->format('M j, Y') ?? '—' }}</td>
              <td>
                @if ($link->invite)
                  Code <code style="font-family:ui-monospace,monospace;">{{ $link->invite->code }}</code>
                @else
                  <span style="color:var(--text-muted);">Code no longer on file</span>
                @endif
              </td>
              <td>
                @if ($shared->has($link->user_id.':'.$link->doctor_id))
                  <span class="badge badge-success">Yes</span>
                @else
                  <span class="badge">No</span>
                @endif
              </td>
              <td style="text-align:right;">
                @if ($link->isActive())
                  @if ($canWrite)
                    <form method="POST" action="{{ route('admin.care-links.end', $link) }}" style="display:inline;">
                      @csrf
                      <button type="submit" class="btn btn-ghost btn-sm"
                              onclick="return confirm('End the link between {{ addslashes($link->user?->name ?? 'this patient') }} and {{ addslashes($link->doctor?->name ?? 'this provider') }}? Their summary sharing stops too. The patient can link again with a new code.')">
                        End link
                      </button>
                    </form>
                  @else
                    <span style="color:var(--text-muted);font-size:12px;">Read-only</span>
                  @endif
                @else
                  {{ $link->ended_at?->format('M j, Y') }}
                @endif
              </td>
            </tr>
          @endforeach
        </tbody>
      </table>
    </div>
    @if ($links->hasPages())
      <div style="padding:18px 22px;">{{ $links->links() }}</div>
    @endif
  @endif
</div>

{{-- Invite codes --}}
<div class="admin-card">
  <div class="admin-card-hd">
    <div>
      <h2>Invite codes</h2>
      <p>Providers make these in their clinic app or at /clinic/patients. Turn one off here if it has been misused.</p>
    </div>
  </div>
  @if ($invites->isEmpty())
    <div style="padding:40px 22px;text-align:center;color:var(--text-muted);">No invite codes{{ $selectedDoctor ? ' for '.$selectedDoctor->name : ' yet' }}.</div>
  @else
    <div class="admin-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Code</th>
            <th>Provider</th>
            <th>Status</th>
            <th>Uses</th>
            <th>Expires</th>
            <th>Made</th>
            <th style="text-align:right;">Actions</th>
          </tr>
        </thead>
        <tbody>
          @foreach ($invites as $invite)
            @php [$label, $badge] = $inviteLabels[$invite->status()] ?? [$invite->status(), '']; @endphp
            <tr>
              <td><code style="font-family:ui-monospace,monospace;font-size:14px;letter-spacing:1px;">{{ $invite->code }}</code></td>
              <td>{{ $invite->doctor?->name ?? 'Removed provider' }}</td>
              <td><span class="badge {{ $badge }}">{{ $label }}</span></td>
              <td>{{ $invite->uses }}{{ $invite->max_uses !== null ? ' of '.$invite->max_uses : '' }}</td>
              <td>{{ $invite->expires_at?->format('M j, Y') ?? 'Never' }}</td>
              <td>{{ $invite->created_at?->format('M j, Y') }}</td>
              <td style="text-align:right;">
                @if ($invite->revoked_at === null && $canWrite)
                  <form method="POST" action="{{ route('admin.care-links.invites.revoke', $invite) }}" style="display:inline;">
                    @csrf
                    <button type="submit" class="btn btn-ghost btn-sm"
                            onclick="return confirm('Turn off code {{ $invite->code }}? Nobody new can link with it. Patients already linked stay linked.')">
                      Turn off
                    </button>
                  </form>
                @endif
              </td>
            </tr>
          @endforeach
        </tbody>
      </table>
    </div>
    @if ($invites->hasPages())
      <div style="padding:18px 22px;">{{ $invites->links() }}</div>
    @endif
  @endif
</div>
@endsection
