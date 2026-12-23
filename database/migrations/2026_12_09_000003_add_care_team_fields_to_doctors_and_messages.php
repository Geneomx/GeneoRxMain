<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Care-team fields for GeneoRx Maternal.
 *
 * doctors.type: a care team is more than doctors (doctor | nurse |
 * coordinator | pharmacy). Defaults to 'doctor' so every existing directory
 * entry keeps meaning what it meant.
 *
 * doctors.photo_path: an optional headshot for the care-team screen. A path
 * on the public disk, not a URL, so the host can change.
 *
 * doctor_messages.opened_by: until now every thread began with a patient's
 * question. A linked doctor can now start one, and the transcript must
 * attribute the opening line to the right side. Defaults to 'patient' so
 * every existing thread reads exactly as before.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('doctors')) {
            if (! Schema::hasColumn('doctors', 'type')) {
                Schema::table('doctors', function (Blueprint $table) {
                    $table->string('type', 16)->default('doctor');
                });
            }
            if (! Schema::hasColumn('doctors', 'photo_path')) {
                Schema::table('doctors', function (Blueprint $table) {
                    $table->string('photo_path', 191)->nullable();
                });
            }
        }

        if (Schema::hasTable('doctor_messages') && ! Schema::hasColumn('doctor_messages', 'opened_by')) {
            Schema::table('doctor_messages', function (Blueprint $table) {
                $table->string('opened_by', 10)->default('patient');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('doctor_messages', 'opened_by')) {
            Schema::table('doctor_messages', fn (Blueprint $table) => $table->dropColumn('opened_by'));
        }
        foreach (['type', 'photo_path'] as $column) {
            if (Schema::hasColumn('doctors', $column)) {
                Schema::table('doctors', fn (Blueprint $table) => $table->dropColumn($column));
            }
        }
    }
};
