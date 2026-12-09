<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CareLink;
use App\Models\DoctorShare;
use App\Support\CareLinks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The patient's side of doctor linking (GeneoRx Maternal): use a code, see
 * the care team, leave it. Every query is scoped to the signed-in patient.
 */
class CareLinkController extends Controller
{
    /** GET /api/mobile/care-links — active links only. */
    public function index(Request $request): JsonResponse
    {
        $links = CareLink::active()->with('doctor')
            ->where('user_id', $request->user()->id)
            ->latest('linked_at')->get();

        return response()->json([
            'links' => $links->map(fn (CareLink $l) => $l->toPatientArray())->values(),
        ]);
    }

    /**
     * POST /api/mobile/care-links/claim {code, share?}
     *
     * share: true only after the patient has said yes on screen; it turns on
     * the health-summary share for this doctor in the same step.
     */
    public function claim(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:32'],
            'share' => ['sometimes', 'boolean'],
        ]);

        [$link, $error] = CareLinks::claim($request->user(), $data['code'], (bool) ($data['share'] ?? false));

        if ($error) {
            return response()->json([
                'message' => CareLinks::message($error),
                'code' => $error,
            ], $error === 'unknown' ? 404 : 422);
        }

        return response()->json([
            'ok' => true,
            'doctor' => $link->doctor->toCareTeamArray(),
            'link' => $link->toPatientArray(),
        ], 201);
    }

    /** DELETE /api/mobile/care-links/{link} — ends the link; also stops sharing. */
    public function destroy(Request $request, CareLink $link): JsonResponse
    {
        abort_unless($link->user_id === $request->user()->id, 403);

        if ($link->isActive()) {
            $link->update(['ended_at' => now()]);
            // Leaving a care team should not leave the record open to it.
            DoctorShare::revoke($link->user_id, $link->doctor_id);
        }

        return response()->json(['ok' => true]);
    }
}
