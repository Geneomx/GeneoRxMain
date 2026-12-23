<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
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
            if (Schema::hasIndex('care_links', ['user_id', 'doctor_id'], 'unique')) {
                return;
            }

            // Left half-built by a failed first run: rebuild it if it is empty.
            if (DB::table('care_links')->exists()) {
                throw new RuntimeException('care_links is half-built but holds rows; add its indexes by hand.');
            }
            Schema::drop('care_links');
        }

        $linkDoctors = $this->doctorsTakeForeignKeys();

        Schema::create('care_links', function (Blueprint $table) use ($linkDoctors) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $doctorId = $table->foreignId('doctor_id');
            if ($linkDoctors) {
                $doctorId->constrained()->cascadeOnDelete();
            }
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

    /**
     * The live `doctors` table is MyISAM, and MariaDB refuses a foreign key to
     * a MyISAM table (errno 150). Tests run on SQLite, which cannot show that.
     */
    private function doctorsTakeForeignKeys(): bool
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return true;
        }

        $row = DB::selectOne(
            'select engine as engine from information_schema.tables where table_schema = database() and table_name = ?',
            [DB::getTablePrefix().'doctors']
        );

        return strcasecmp((string) ($row->engine ?? ''), 'InnoDB') === 0;
    }

    public function down(): void
    {
        Schema::dropIfExists('care_links');
    }
};
