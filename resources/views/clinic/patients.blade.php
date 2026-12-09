@extends('clinic.layout')
@section('title', 'Patients')

@section('styles')
  .invite{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}
  .invite-qr{width:132px;height:132px;padding:6px;background:#fff;border:1px solid var(--border-soft);border-radius:10px;flex:none}
  .invite-qr img,.invite-qr canvas{width:100%!important;height:100%!important}
  .invite-code{font:800 24px/1.2 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:3px}
  .invite.off{opacity:.55}
  .grid2{display:grid;grid-template-columns:1fr 1fr auto;gap:12px;align-items:end}
  @media (max-width:640px){ .grid2{grid-template-columns:1fr} }
@endsection

@section('content')
<div class="page-head">
  <h1>Your patients</h1>
  <p>Give a patient a code or let them scan the QR in the GeneoRx app. Once they link, you can message them first. Their health summary stays private until they choose to share it.</p>
</div>

<div class="card">
  <div class="card-hd">
    <h2>New invite code</h2>
    <p>Leave both blank for a code that works until you turn it off.</p>
  </div>
  <form method="POST" action="{{ route('clinic.invites.store') }}" class="row grid2">
    @csrf
    <div>
      <label for="expires_in_days">Expires after (days)</label>
      <input type="number" id="expires_in_days" name="expires_in_days" min="1" max="365" placeholder="Never" value="{{ old('expires_in_days') }}">
    </div>
    <div>
      <label for="max_uses">Number of patients who can use it</label>
      <input type="number" id="max_uses" name="max_uses" min="1" max="10000" placeholder="No limit" value="{{ old('max_uses') }}">
    </div>
    <button type="submit" class="btn btn-primary">Create code</button>
  </form>
</div>

<div class="card">
  <div class="card-hd">
    <h2>Invite codes</h2>
    <p>The QR opens the GeneoRx app with the code filled in.</p>
  </div>

  @forelse ($invites as $invite)
    @php($status = $invite->status())
    <div class="row invite {{ $status === 'active' ? '' : 'off' }}">
      @if ($status === 'active')
        <div class="invite-qr" data-qr="{{ $invite->joinUrl() }}" role="img" aria-label="QR code for invite {{ $invite->code }}"></div>
      @endif
      <div style="flex:1;min-width:200px;">
        <div class="invite-code">{{ $invite->code }}</div>
        <div class="stack" style="margin-top:6px;gap:8px;">
          @switch($status)
            @case('active') <span class="badge badge-success">Active</span> @break
            @case('revoked') <span class="badge">Turned off</span> @break
            @case('expired') <span class="badge badge-warn">Expired</span> @break
            @case('used_up') <span class="badge badge-warn">All uses taken</span> @break
            @default <span class="badge">Unavailable</span>
          @endswitch
          <span class="muted">
            Used {{ $invite->uses }}{{ $invite->max_uses ? ' of '.$invite->max_uses : '' }}
            &middot; {{ $invite->expires_at ? 'expires '.$invite->expires_at->format('j M Y') : 'no expiry' }}
          </span>
        </div>
        @if ($invite->revoked_at === null)
          <form method="POST" action="{{ route('clinic.invites.revoke', $invite) }}" style="margin-top:10px;"
                onsubmit="return confirm('Turn off code {{ $invite->code }}? Patients already linked stay linked.');">
            @csrf
            <button type="submit" class="btn btn-ghost btn-sm">Turn off</button>
          </form>
        @endif
      </div>
    </div>
  @empty
    <div class="empty">No codes yet. Create one above.</div>
  @endforelse
</div>

<div class="card">
  <div class="card-hd">
    <h2>Linked patients</h2>
    <p>{{ $links->count() }} {{ Str::plural('patient', $links->count()) }}</p>
  </div>

  @forelse ($links as $link)
    <div class="row">
      <div class="stack" style="justify-content:space-between;">
        <strong style="font-size:15px;">{{ $link->user?->name ?? 'Deleted account' }}</strong>
        <span class="stack" style="gap:8px;">
          @if (\App\Models\DoctorShare::allows($link->user_id, $doctor->id))
            @php($mat = (array) (($link->user?->profile?->portal_state ?? [])['maternity'] ?? []))
            @php($counts = $link->user ? \App\Support\MaternalCare::openAlertCounts($link->user) : ['open' => 0, 'urgent' => 0])
            @if ($stage = \App\Support\MaternalCare::stageLabel($mat))
              <span class="muted">{{ $stage }}</span>
            @endif
            @if ($counts['urgent'] > 0)
              <span class="badge badge-danger">{{ $counts['urgent'] }} urgent</span>
            @elseif ($counts['open'] > 0)
              <span class="badge badge-warn">{{ $counts['open'] }} to review</span>
            @endif
            <span class="badge badge-teal">Shares summary</span>
            <a class="btn btn-ghost btn-sm" href="{{ route('clinic.patients.show', $link->user_id) }}">Open record</a>
          @endif
          <span class="muted">Linked {{ $link->linked_at?->diffForHumans() }}</span>
        </span>
      </div>
      <details style="margin-top:8px;">
        <summary class="muted" style="cursor:pointer;">Send a message</summary>
        <form method="POST" action="{{ route('clinic.patients.message', $link->user_id) }}" style="margin-top:8px;">
          @csrf
          <textarea name="body" maxlength="4000" required aria-label="Message to {{ $link->user?->name }}"></textarea>
          <button type="submit" class="btn btn-primary btn-sm" style="margin-top:8px;">Send</button>
        </form>
      </details>
    </div>
  @empty
    <div class="empty">No linked patients yet.</div>
  @endforelse
</div>

{{-- Drawn in the browser so the code never leaves this page for a QR service. --}}
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"
        integrity="sha512-CNgIRecGo7nphbeZ04Sc13ka07paqdeTu0WR1IM4kNcpmBAUSHSQX0FslNhTDadL4O5SAGapGt4FodqL8My0mA=="
        crossorigin="anonymous" referrerpolicy="no-referrer"></script>
<script>
  document.querySelectorAll('[data-qr]').forEach(function (el) {
    if (typeof QRCode === 'undefined') { el.style.display = 'none'; return; }
    new QRCode(el, { text: el.dataset.qr, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M });
  });
</script>
@endsection
