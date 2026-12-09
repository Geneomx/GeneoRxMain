@extends('clinic.layout')
@section('title', $patient->name)

@php
  use App\Support\MaternalCare;
  use Illuminate\Support\Carbon;
  $alerts = collect($m['alerts'])->map(fn ($a, $id) => ['id' => $id] + $a)->values();
  $open = $alerts->where('status', 'open')->sortBy(fn ($a) => ($a['severity'] ?? '') === 'urgent' ? 0 : 1)->values();
  $closed = $alerts->where('status', '!=', 'open')->values();
  $vitals = collect($m['vitals']);
  $latest = fn (string $type) => $vitals->first(fn ($v) => ($v['type'] ?? null) === $type);
  $when = fn (?string $iso) => $iso ? Carbon::parse($iso)->timezone(config('app.timezone'))->format('j M, H:i') : '';
  $fmt = function (?array $v) {
      if (! $v) return '—';
      return match ($v['type'] ?? null) {
          'bp' => ($v['systolic'] ?? '?').'/'.($v['diastolic'] ?? '?').' mmHg',
          'hr' => round((float) ($v['value'] ?? 0)).' bpm',
          'weight' => round((float) ($v['value'] ?? 0), 1).' kg',
          'glucose' => round((float) ($v['value'] ?? 0)).' mg/dL',
          default => '—',
      };
  };
  $stage = MaternalCare::stageLabel(['pregnancy' => $m['pregnancy']]);
  $epds = collect($m['epds'])->values();
  $meds = collect($m['meds'])->filter(fn ($x) => ($x['active'] ?? true) !== false)->values();
  $today = now()->format('Y-m-d\TH:i');
  $appts = collect($m['appointments'])->filter(fn ($a) => ($a['startsAt'] ?? '') >= $today)->sortBy('startsAt')->values();
@endphp

@section('styles')
  .vitals{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
  @media (max-width:720px){ .vitals{grid-template-columns:1fr 1fr} }
  .vital{border:1px solid var(--border-soft);border-radius:12px;padding:12px}
  .vital strong{display:block;font-size:20px;margin-top:4px}
  .alert-row{border-left:4px solid var(--warn);padding-left:12px}
  .alert-row.urgent{border-left-color:var(--danger)}
  table.simple{width:100%;border-collapse:collapse;font-size:14px}
  table.simple th,table.simple td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--border-soft);vertical-align:top}
@endsection

@section('content')
<div class="page-head">
  <p><a href="{{ route('clinic.patients') }}">&larr; Your patients</a></p>
  <h1>{{ $patient->name }}</h1>
  <p>{{ $stage ?? 'No pregnancy details yet' }}@if (! empty($m['pregnancy']['dueDate']) && ($m['pregnancy']['status'] ?? null) === 'pregnant') &middot; due {{ Carbon::parse($m['pregnancy']['dueDate'])->format('j M Y') }}@endif</p>
</div>

<div class="card">
  <div class="card-hd">
    <h2>Open alerts</h2>
    <p>Raised by the patient's readings and check-ins against provisional thresholds. Not a diagnosis.</p>
  </div>
  @forelse ($open as $a)
    @php($urgent = ($a['severity'] ?? '') === 'urgent')
    <div class="row alert-row {{ $urgent ? 'urgent' : '' }}">
      <div class="stack" style="justify-content:space-between;">
        <strong>{{ MaternalCare::REASONS[$a['reason'] ?? ''] ?? 'Alert' }}@if (! empty($a['detail'])) &middot; {{ str_replace(',', ', ', str_replace('_', ' ', $a['detail'])) }}@endif</strong>
        <span class="stack" style="gap:8px;">
          <span class="badge {{ $urgent ? 'badge-danger' : 'badge-warn' }}">{{ $urgent ? 'Urgent' : 'Needs review' }}</span>
          @if (($a['status'] ?? '') === 'acknowledged')<span class="muted">Patient says they contacted the team</span>@endif
          <span class="muted">{{ $when($a['createdAt'] ?? null) }}</span>
        </span>
      </div>
      <form method="POST" action="{{ route('clinic.patients.alerts.review', [$patient->id, $a['id']]) }}" class="stack" style="margin-top:8px;gap:8px;">
        @csrf
        <input type="text" name="note" maxlength="1000" placeholder="Note for the patient (optional)" aria-label="Note for the patient" style="flex:1;min-width:200px;">
        <button type="submit" class="btn btn-primary btn-sm">Mark reviewed</button>
      </form>
    </div>
  @empty
    <div class="empty">No open alerts.</div>
  @endforelse
</div>

<div class="card">
  <div class="card-hd"><h2>Latest readings</h2><p>Typed in by the patient.</p></div>
  <div class="row vitals">
    @foreach (['bp' => 'Blood pressure', 'hr' => 'Heart rate', 'weight' => 'Weight', 'glucose' => 'Glucose'] as $type => $label)
      @php($v = $latest($type))
      <div class="vital"><span class="muted">{{ $label }}</span><strong>{{ $fmt($v) }}</strong><span class="muted">{{ $v ? $when($v['measuredAt'] ?? null) : 'No reading' }}</span></div>
    @endforeach
  </div>
  @if ($vitals->isNotEmpty())
    <details class="row"><summary class="muted" style="cursor:pointer;">All readings ({{ $vitals->count() }})</summary>
      <table class="simple" style="margin-top:8px;">
        @foreach ($vitals->take(60) as $v)
          <tr><td>{{ $when($v['measuredAt'] ?? null) }}</td><td>{{ ['bp' => 'BP', 'hr' => 'Heart rate', 'weight' => 'Weight', 'glucose' => 'Glucose'][$v['type'] ?? ''] ?? '' }}</td><td>{{ $fmt($v) }}</td></tr>
        @endforeach
      </table>
    </details>
  @endif
</div>

<div class="card">
  <div class="card-hd"><h2>Daily check-ins</h2><p>Last {{ count($m['checkins']) }}.</p></div>
  @if (count($m['checkins']))
    <table class="simple">
      <tr><th>Day</th><th>Symptoms</th><th>Mood / energy / sleep</th><th>Baby movement</th><th>Notes</th></tr>
      @foreach ($m['checkins'] as $day => $c)
        @php($sym = collect((array) ($c['symptoms'] ?? []))->filter(fn ($on) => $on === true)->keys()->map(fn ($k) => str_replace('_', ' ', $k))->implode(', '))
        <tr>
          <td>{{ Carbon::parse($day)->format('j M') }}</td>
          <td>{{ $sym ?: 'None' }}</td>
          <td>{{ collect([$c['feeling'] ?? null, $c['energy'] ?? null, $c['sleep'] ?? null])->map(fn ($x) => $x ?? '—')->implode(' / ') }}</td>
          <td>{{ str_replace('_', ' ', $c['movement'] ?? '—') }}</td>
          <td>{{ $c['notes'] ?? '' }}</td>
        </tr>
      @endforeach
    </table>
  @else
    <div class="empty">No check-ins yet.</div>
  @endif
</div>

<div class="card">
  <div class="card-hd"><h2>Wellness check-ins (EPDS)</h2><p>Scores out of 30. Item 10 asks about thoughts of self-harm.</p></div>
  @forelse ($epds as $e)
    @php($scores = array_map('intval', explode(',', (string) ($e['answers'] ?? ''))))
    <div class="row stack" style="justify-content:space-between;">
      <span><strong>{{ array_sum($scores) }}</strong> &middot; {{ $when($e['takenAt'] ?? null) }}</span>
      @if (($scores[9] ?? 0) > 0)<span class="badge badge-danger">Item 10 positive</span>@endif
    </div>
  @empty
    <div class="empty">No wellness check-ins yet.</div>
  @endforelse
</div>

<div class="card">
  <div class="card-hd"><h2>Medicines and supplements</h2><p>As the patient listed them.</p></div>
  @forelse ($meds as $x)
    <div class="row"><strong>{{ $x['name'] ?? '' }}</strong> <span class="muted">{{ $x['dose'] ?? '' }} &middot; {{ $x['times'] ?? '' }}</span></div>
  @empty
    <div class="empty">None listed.</div>
  @endforelse
</div>

<div class="card">
  <div class="card-hd"><h2>Upcoming appointments</h2><p>Visits the patient added.</p></div>
  @forelse ($appts as $a)
    <div class="row"><strong>{{ $a['title'] ?? '' }}</strong> <span class="muted">{{ Carbon::parse($a['startsAt'])->format('D j M, H:i') }}{{ ! empty($a['provider']) ? ' · '.$a['provider'] : '' }}{{ ! empty($a['location']) ? ' · '.$a['location'] : '' }}</span></div>
  @empty
    <div class="empty">None upcoming.</div>
  @endforelse
</div>

@if ($closed->isNotEmpty())
  <div class="card">
    <div class="card-hd"><h2>Reviewed alerts</h2></div>
    @foreach ($closed->take(20) as $a)
      <div class="row stack" style="justify-content:space-between;">
        <span>{{ MaternalCare::REASONS[$a['reason'] ?? ''] ?? 'Alert' }} <span class="muted">{{ $when($a['createdAt'] ?? null) }}</span></span>
        <span class="muted">{{ ($a['status'] ?? '') === 'reviewed' ? 'Reviewed by '.($a['reviewedBy'] ?? 'care team') : 'Acknowledged by patient' }}</span>
      </div>
    @endforeach
  </div>
@endif
@endsection
