<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A patient linked to a clinician in their care team. GeneoRx Maternal.
 *
 * This is what makes someone "my patient" without them having written or
 * booked first. It does NOT by itself show the doctor the patient's health
 * summary: that stays a separate DoctorShare the patient grants.
 *
 * One row per patient and doctor, enforced by a unique key. Ending a link sets
 * ended_at; linking again re-opens the same row (the DoctorShare pattern).
 * That is how "only one active link per pair" holds on old MySQL, which has
 * no partial unique indexes.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('care_links')) {
            return;
        }

        Schema::create('care_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('doctor_id')->constrained()->cascadeOnDelete();
            // ob | mfm | nurse | other — the doctor's role in this patient's
            // care, which can differ from their directory specialty.
            $table->string('role', 12)->default('ob');
            // The code used, if any. Kept when the invite is revoked later.
            $table->foreignId('invite_id')->nullable()->constrained('doctor_invites')->nullOnDelete();
            $table->timestamp('linked_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'doctor_id']);
            $table->index(['doctor_id', 'ended_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('care_links');
    }
};
