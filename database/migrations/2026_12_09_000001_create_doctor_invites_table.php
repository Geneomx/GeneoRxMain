<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A code a doctor hands a patient (typed, or scanned as a QR) so the patient
 * can link to them. GeneoRx Maternal.
 *
 * The code is 8 characters from an alphabet with no look-alikes (no 0/O, 1/I/L)
 * because people read it off a printed card or a screen and type it on a
 * phone. Stored uppercase; the claim endpoint uppercases what it is given.
 *
 * Expiry and a use limit are both optional: a code on a waiting-room poster
 * has neither, a code for one patient has max_uses = 1. Revoking sets a date
 * instead of deleting, so a link made with the code can still say where it
 * came from.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('doctor_invites')) {
            return;
        }

        Schema::create('doctor_invites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('doctor_id')->constrained()->cascadeOnDelete();
            // Short string: an 8-byte unique key stays far under the old
            // server's 1000-byte index limit.
            $table->string('code', 16)->unique();
            $table->timestamp('expires_at')->nullable();
            $table->unsignedInteger('max_uses')->nullable();   // null = unlimited
            $table->unsignedInteger('uses')->default(0);
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->index(['doctor_id', 'revoked_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('doctor_invites');
    }
};
