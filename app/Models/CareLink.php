<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A patient linked to a clinician in their care team (GeneoRx Maternal).
 *
 * A live link makes the patient one of the doctor's own: the doctor can
 * message them first and see them in their patient list. It does not show
 * the doctor the patient's health summary — that is still a DoctorShare the
 * patient grants.
 *
 * One row per patient and doctor. Ending sets ended_at; linking again
 * re-opens the same row.
 */
class CareLink extends Model
{
    public const ROLES = ['ob', 'mfm', 'nurse', 'other'];

    protected $fillable = [
        'user_id',
        'doctor_id',
        'role',
        'invite_id',
        'linked_at',
        'ended_at',
    ];

    protected function casts(): array
    {
        return [
            'linked_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function invite(): BelongsTo
    {
        return $this->belongsTo(DoctorInvite::class, 'invite_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->whereNotNull('linked_at')->whereNull('ended_at');
    }

    public function isActive(): bool
    {
        return $this->linked_at !== null && $this->ended_at === null;
    }

    public static function activeBetween(int $userId, int $doctorId): bool
    {
        return self::active()->where('user_id', $userId)->where('doctor_id', $doctorId)->exists();
    }

    /** Link, or re-open an ended link. Never makes a second row for the pair. */
    public static function open(int $userId, int $doctorId, ?int $inviteId = null, string $role = 'ob'): self
    {
        $link = self::firstOrNew(['user_id' => $userId, 'doctor_id' => $doctorId]);
        $link->role = in_array($role, self::ROLES, true) ? $role : 'other';
        $link->invite_id = $inviteId;
        $link->linked_at = now();
        $link->ended_at = null;
        $link->save();

        return $link;
    }

    /** The patient's view: who is in my care team. */
    public function toPatientArray(): array
    {
        return [
            'id' => $this->id,
            'role' => $this->role,
            'linked_at' => $this->linked_at?->toIso8601String(),
            'active' => $this->isActive(),
            'shared' => DoctorShare::allows($this->user_id, $this->doctor_id),
            'doctor' => $this->doctor?->toCareTeamArray(),
        ];
    }

    /** The clinician's view: who the patient is, and whether they share. */
    public function toDoctorArray(): array
    {
        return [
            'id' => $this->id,
            'patient_id' => $this->user_id,
            'patient' => $this->user?->name,
            'role' => $this->role,
            'linked_at' => $this->linked_at?->toIso8601String(),
            'summary_shared' => DoctorShare::allows($this->user_id, $this->doctor_id),
        ];
    }
}
