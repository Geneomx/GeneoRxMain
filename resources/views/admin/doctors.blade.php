@extends('admin.layout')
@section('title', 'Doctors')

@section('content')
<div class="page-header">
  <div>
    <h1>Doctors &amp; care team</h1>
    <p>The clinician directory: doctors, nurses, care coordinators and pharmacies. Added here only &mdash; there is no self-registration.
       Give a doctor a sign-in and they answer their own patients at
       <code style="font-family:ui-monospace,monospace;">/clinic</code>.</p>
  </div>
</div>

<div class="stats-grid" style="grid-template-columns:repeat(2,1fr);">
  <div class="stat-card">
    <div class="stat-label">Active</div>
    <div class="stat-value {{ $counts['active'] > 0 ? 'teal' : '' }}">{{ number_format($counts['active']) }}</div>
    <div class="stat-sub">Taking questions</div>
  </div>
  <div class="stat-card">
    <div class="stat-label">Inactive</div>
    <div class="stat-value">{{ number_format($counts['inactive']) }}</div>
    <div class="stat-sub">Past answers stay visible</div>
  </div>
</div>

{{-- Add a doctor --}}
<div class="admin-card" style="margin-bottom:20px;">
  <div class="admin-card-hd">
    <div>
      <h2>Add a provider</h2>
      <p>Mobile and email are for you to reach them. Neither is ever sent to the app. The type and photo show on a Maternal patient's care team.</p>
    </div>
  </div>
  @if ($errors->any())
    <div style="margin:14px 22px 0;padding:10px 14px;border-radius:8px;background:rgba(220,38,38,.08);color:var(--danger);font-size:13px;">
      {{ $errors->first() }}
    </div>
  @endif
  <form method="POST" action="{{ route('admin.doctors.store') }}" enctype="multipart/form-data" style="padding:18px 22px;">
    @csrf
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;">
      <div>
        <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">Type *</label>
        <select name="type" style="width:100%;">
          @foreach (\App\Models\Doctor::TYPE_LABELS as $value => $label)
            <option value="{{ $value }}" @selected(old('type', 'doctor') === $value)>{{ $label }}</option>
          @endforeach
        </select>
      </div>
      <div>
        <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">Name *</label>
        <input type="text" name="name" required maxlength="160" value="{{ old('name') }}" style="width:100%;">
      </div>
      <div>
        <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">Specialty</label>
        <input type="text" name="specialty" maxlength="120" value="{{ old('specialty') }}"
               placeholder="Internal medicine" style="width:100%;">
      </div>
      <div>
        <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">Mobile</label>
        <input type="text" name="mobile" maxlength="40" value="{{ old('mobile') }}" style="width:100%;">
      </div>
      <div>
        <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">Email</label>
        <input type="email" name="email" maxlength="255" value="{{ old('email') }}" style="width:100%;">
      </div>
    </div>
    <div style="margin-top:14px;">
      <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">
        Bio <span style="font-weight:400;">&mdash; patients see this</span>
      </label>
      <textarea name="bio" rows="2" maxlength="2000" style="width:100%;">{{ old('bio') }}</textarea>
    </div>
    <div style="margin-top:14px;">
      <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">
        Photo <span style="font-weight:400;">&mdash; optional; JPG, PNG or WebP up to 2 MB. Patients see it.</span>
      </label>
      <input type="file" name="photo" accept="image/jpeg,image/png,image/webp">
    </div>
    @include('admin.partials.doctor-availability', [
      'days' => array_map('intval', (array) old('available_days', \App\Support\DoctorSchedule::DEFAULT_DAYS)),
      'from' => old('available_from', \App\Support\DoctorSchedule::DEFAULT_FROM),
      'to' => old('available_to', \App\Support\DoctorSchedule::DEFAULT_TO),
      'slot' => old('slot_minutes', \App\Support\DoctorSchedule::DEFAULT_SLOT_MINUTES),
    ])
    <div style="margin-top:14px;">
      <button type="submit" class="btn btn-primary">Add to directory</button>
    </div>
  </form>
</div>

{{-- Filter --}}
<div class="admin-card" style="margin-bottom:20px;">
  <form method="GET" style="display:flex;gap:12px;align-items:flex-end;padding:18px;">
    <div>
      <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">Status</label>
      <select name="status" style="min-width:150px;">
        <option value="">All</option>
        <option value="active" @selected(request('status') === 'active')>Active</option>
        <option value="inactive" @selected(request('status') === 'inactive')>Inactive</option>
      </select>
    </div>
    <div>
      <label style="display:block;font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:5px;">Type</label>
      <select name="type" style="min-width:170px;">
        <option value="">All types</option>
        @foreach (\App\Models\Doctor::TYPE_LABELS as $value => $label)
          <option value="{{ $value }}" @selected(request('type') === $value)>{{ $label }}</option>
        @endforeach
      </select>
    </div>
    <button type="submit" class="btn btn-primary">Filter</button>
    @if (request('status') || request('type'))
      <a href="{{ route('admin.doctors') }}" class="btn btn-ghost">Clear</a>
    @endif
  </form>
</div>

{{-- Directory --}}
<div class="admin-card">
  <div class="admin-card-hd">
    <div>
      <h2>Directory</h2>
      <p>{{ $doctors->total() }} total</p>
    </div>
  </div>

  <div style="display:flex;flex-direction:column;">
    @forelse ($doctors as $doctor)
      <div style="padding:18px 22px;border-bottom:1px solid var(--border);">
        <div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap;">
          @if ($doctor->photoUrl())
            <img src="{{ $doctor->photoUrl() }}" alt="" width="48" height="48"
                 style="width:48px;height:48px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1px solid var(--border);">
          @else
            <div aria-hidden="true" style="width:48px;height:48px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:var(--surface-2, #eef2f5);color:var(--text-muted);font-weight:700;">
              {{ Str::upper(Str::substr($doctor->name, 0, 1)) }}
            </div>
          @endif
          <div style="flex:1;min-width:240px;">
            <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap;">
              <strong style="font-size:15px;">{{ $doctor->name }}</strong>
              <span class="badge">{{ $doctor->typeLabel() }}</span>
              @if ($doctor->is_active)
                <span class="badge badge-success">Active</span>
              @else
                <span class="badge">Inactive</span>
              @endif
              @if ($doctor->specialty)
                <span style="font-size:13px;color:var(--text-muted);">{{ $doctor->specialty }}</span>
              @endif
            </div>

            <div style="font-size:13px;color:var(--text-muted);margin-top:5px;">
              {{ $doctor->messages_count }} {{ Str::plural('question', $doctor->messages_count) }}
              &middot;
              {{ $doctor->appointment_requests_count }} {{ Str::plural('request', $doctor->appointment_requests_count) }}
              &middot;
              <a href="{{ route('admin.care-links', ['doctor' => $doctor->id]) }}">{{ $doctor->linked_patients_count }} linked {{ Str::plural('patient', $doctor->linked_patients_count) }}</a>
              @if ($doctor->mobile)
                &middot; <span style="font-family:ui-monospace,monospace;">{{ $doctor->mobile }}</span>
              @endif
              @if ($doctor->email)
                &middot; {{ $doctor->email }}
              @endif
            </div>

            <div style="font-size:13px;color:var(--text-muted);margin-top:5px;">
              Bookable {{ $doctor->availabilitySummary() }}
            </div>

            <div style="font-size:13px;margin-top:5px;">
              @if ($doctor->hasLogin())
                <span class="badge badge-success">Can sign in</span>
                <span style="color:var(--text-muted);">as {{ $doctor->user?->email }} &mdash; sees their own appointments and messages</span>
              @else
                <span class="badge">No sign-in</span>
                <span style="color:var(--text-muted);">you answer on their behalf from Consults</span>
              @endif
            </div>

            @if ($doctor->bio)
              <div style="font-size:13px;color:var(--text);margin-top:8px;max-width:70ch;">{{ $doctor->bio }}</div>
            @endif

            @if ($doctor->creator)
              <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">
                Added by {{ $doctor->creator->email }} &middot; {{ $doctor->created_at->diffForHumans() }}
              </div>
            @endif
          </div>

          <div style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;">
            @if ($doctor->email)
              <form method="POST" action="{{ route('admin.doctors.login', $doctor) }}">
                @csrf
                <button type="submit" class="btn btn-ghost"
                        title="Emails them a link to choose their own password. You never see it.">
                  {{ $doctor->hasLogin() ? 'Resend sign-in link' : 'Give them a sign-in' }}
                </button>
              </form>
            @endif
            @if ($doctor->hasLogin())
              <form method="POST" action="{{ route('admin.doctors.login.revoke', $doctor) }}">
                @csrf
                @method('DELETE')
                <button type="submit" class="btn btn-ghost">Revoke sign-in</button>
              </form>
            @endif
            <form method="POST" action="{{ route('admin.doctors.toggle', $doctor) }}">
              @csrf
              <button type="submit" class="btn btn-ghost">
                {{ $doctor->is_active ? 'Deactivate' : 'Reactivate' }}
              </button>
            </form>
          </div>
        </div>

        {{-- Edit, collapsed --}}
        <details style="margin-top:12px;">
          <summary style="cursor:pointer;font-size:13px;color:var(--text-muted);">Edit details</summary>
          <form method="POST" action="{{ route('admin.doctors.update', $doctor) }}" enctype="multipart/form-data" style="margin-top:12px;">
            @csrf
            @method('PUT')
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;">
              <select name="type" aria-label="Type">
                @foreach (\App\Models\Doctor::TYPE_LABELS as $value => $label)
                  <option value="{{ $value }}" @selected(($doctor->type ?? 'doctor') === $value)>{{ $label }}</option>
                @endforeach
              </select>
              <input type="text" name="name" required maxlength="160" value="{{ $doctor->name }}" placeholder="Name">
              <input type="text" name="specialty" maxlength="120" value="{{ $doctor->specialty }}" placeholder="Specialty">
              <input type="text" name="mobile" maxlength="40" value="{{ $doctor->mobile }}" placeholder="Mobile">
              <input type="email" name="email" maxlength="255" value="{{ $doctor->email }}" placeholder="Email">
            </div>
            <textarea name="bio" rows="2" maxlength="2000" placeholder="Bio"
                      style="width:100%;margin-top:12px;">{{ $doctor->bio }}</textarea>
            <div style="margin-top:12px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;font-size:13px;">
              <label>{{ $doctor->photo_path ? 'Replace photo' : 'Add photo' }}
                <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" style="margin-left:6px;">
              </label>
              @if ($doctor->photo_path)
                <label><input type="checkbox" name="remove_photo" value="1"> Remove photo</label>
              @endif
            </div>
            @include('admin.partials.doctor-availability', [
              'days' => $doctor->availableDays(),
              'from' => $doctor->available_from ?? \App\Support\DoctorSchedule::DEFAULT_FROM,
              'to' => $doctor->available_to ?? \App\Support\DoctorSchedule::DEFAULT_TO,
              'slot' => $doctor->slot_minutes ?: \App\Support\DoctorSchedule::DEFAULT_SLOT_MINUTES,
            ])
            <button type="submit" class="btn btn-primary" style="margin-top:12px;">Save changes</button>
          </form>
        </details>
      </div>
    @empty
      <div style="padding:40px 22px;text-align:center;color:var(--text-muted);">
        No doctors yet. Add one above &mdash; until then the app shows patients an empty directory
        and offers to send their question to whoever is available.
      </div>
    @endforelse
  </div>

  @if ($doctors->hasPages())
    <div style="padding:18px 22px;">{{ $doctors->links() }}</div>
  @endif
</div>
@endsection
