<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A code a clinician gives a patient so the patient can link to them.
 *
 * GeneoRx Maternal. The QR the clinic shows encodes the same code as
 * geneorx://join?code=XXXXXXXX.
 */
class DoctorInvite extends Model
{
    /** No 0/O, 1/I/L: people copy this off a card onto a phone keyboard. */
    public const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    public const LENGTH = 8;

    protected $fillable = [
        'doctor_id',
        'code',
        'expires_at',
        'max_uses',
        'uses',
        'revoked_at',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
            'max_uses' => 'integer',
            'uses' => 'integer',
        ];
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function links(): HasMany
    {
        return $this->hasMany(CareLink::class, 'invite_id');
    }

    /** A fresh code nobody else holds. */
    public static function newCode(): string
    {
        do {
            $code = '';
            for ($i = 0; $i < self::LENGTH; $i++) {
                $code .= self::ALPHABET[random_int(0, strlen(self::ALPHABET) - 1)];
            }
        } while (self::where('code', $code)->exists());

        return $code;
    }

    /** What a patient typed: spaces and dashes dropped, case ignored. */
    public static function normalize(?string $code): string
    {
        return strtoupper(preg_replace('/[\s\-]+/', '', (string) $code));
    }

    public static function findByCode(?string $code): ?self
    {
        $code = self::normalize($code);

        return $code === '' ? null : self::with('doctor')->where('code', $code)->first();
    }

    /**
     * Why this code cannot be used right now, or null if it can.
     *
     * @return 'revoked'|'expired'|'used_up'|'doctor_inactive'|null
     */
    public function problem(): ?string
    {
        return match (true) {
            $this->revoked_at !== null => 'revoked',
            $this->expires_at !== null && $this->expires_at->isPast() => 'expired',
            $this->max_uses !== null && $this->uses >= $this->max_uses => 'used_up',
            ! $this->doctor || ! $this->doctor->is_active => 'doctor_inactive',
            default => null,
        };
    }

    public function status(): string
    {
        return $this->problem() ?? 'active';
    }

    public function joinUrl(): string
    {
        return 'geneorx://join?code='.$this->code;
    }

    /** @return array<string, mixed> */
    public function toDoctorArray(): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'join_url' => $this->joinUrl(),
            'status' => $this->status(),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'max_uses' => $this->max_uses,
            'uses' => $this->uses,
            'revoked_at' => $this->revoked_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
