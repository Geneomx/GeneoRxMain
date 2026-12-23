<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\Api\AiSummaryController;
use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AssistantController;
use App\Http\Controllers\Api\CareLinkController;
use App\Http\Controllers\Api\ClinicApiController;
use App\Http\Controllers\Api\DoctorController;
use App\Http\Controllers\Api\EmailOtpController;
use App\Http\Controllers\Api\FeedbackController;
use App\Http\Controllers\Api\MedicationLabelController;
use App\Http\Controllers\Api\PushTokenController;
use App\Http\Controllers\Api\SocialAuthController as ApiSocialAuthController;
use App\Http\Controllers\Api\SymptomSuggestionController;
use App\Http\Controllers\Api\TokenAuthController;
use App\Http\Controllers\HomeController;
use App\Models\Medication;
use Illuminate\Support\Facades\Route;

Route::post('/auth/register', [TokenAuthController::class, 'register']);
Route::post('/auth/login', [TokenAuthController::class, 'login']);
Route::post('/auth/email-otp/send', [EmailOtpController::class, 'send'])->middleware('throttle:5,1');
Route::post('/auth/email-otp/verify', [EmailOtpController::class, 'verify'])->middleware('throttle:10,1');

// Password reset (unauthenticated   user doesn't have a token yet)
Route::post('/auth/forgot-password', [TokenAuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/auth/reset-password', [TokenAuthController::class, 'resetPassword'])->middleware('throttle:10,1');

// ── Social login (unauthenticated   mobile native flows) ───────────────────
// Google: sends { access_token } obtained via expo-auth-session
// Apple:  sends { identity_token, email?, name? } from expo-apple-authentication
Route::post('/auth/social/google', [ApiSocialAuthController::class, 'google'])->middleware('throttle:10,1');
Route::post('/auth/social/apple', [ApiSocialAuthController::class, 'apple'])->middleware('throttle:10,1');

Route::get('/medications/catalog', function () {
    return response()->json(['catalog' => Medication::toMedDb()]);
});

Route::post('/mobile/medication-label', MedicationLabelController::class)->middleware('throttle:6,1');

Route::post('/mobile/ai-summary', AiSummaryController::class)->middleware('throttle:10,1');
Route::post('/mobile/symptom-suggestions', SymptomSuggestionController::class)
    ->middleware('throttle:20,1');

// Ask GeneoRx conversational assistant (guest-friendly; bearer attaches the
// user's own grounding context).
Route::post('/mobile/assistant', AssistantController::class)
    ->middleware('throttle:20,1');
Route::get('/mobile/assistant/options', [AssistantController::class, 'options']);

// ── Product analytics + feedback (guest-friendly; bearer token attaches user) ─
Route::post('/analytics/track', [AnalyticsController::class, 'track'])
    ->middleware('throttle:60,1');
Route::post('/feedback', [FeedbackController::class, 'store'])
    ->middleware('throttle:10,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [TokenAuthController::class, 'logout']);
    Route::get('/mobile/profile', [HomeController::class, 'getProfile']);
    Route::post('/mobile/profile', [HomeController::class, 'saveProfile']);
    Route::post('/mobile/push-token', [PushTokenController::class, 'store']);
    Route::delete('/mobile/push-token', [PushTokenController::class, 'destroy']);

    // ── Doctors: directory, async questions, appointment requests ─────────
    // Signed-in only, unlike feedback: a question to a named clinician needs an
    // account to reply to.
    Route::get('/mobile/doctors', [DoctorController::class, 'index']);
    Route::get('/mobile/doctors/{doctor}/slots', [DoctorController::class, 'slots']);
    Route::get('/mobile/doctor-messages', [DoctorController::class, 'messages']);
    Route::post('/mobile/doctor-shares', [DoctorController::class, 'setShare']);
    Route::post('/mobile/doctor-messages', [DoctorController::class, 'storeMessage'])
        ->middleware('throttle:10,1');
    Route::post('/mobile/doctor-messages/{message}/reply', [DoctorController::class, 'replyToMessage'])
        ->middleware('throttle:20,1');
    Route::get('/mobile/appointments', [DoctorController::class, 'appointments']);
    Route::post('/mobile/appointments', [DoctorController::class, 'storeAppointment'])
        ->middleware('throttle:10,1');

    // ── Care team links (GeneoRx Maternal): a patient uses a doctor's code ─
    Route::get('/mobile/care-links', [CareLinkController::class, 'index']);
    // Throttled: an 8-character code is guessable only by brute force.
    Route::post('/mobile/care-links/claim', [CareLinkController::class, 'claim'])
        ->middleware('throttle:10,1');
    Route::delete('/mobile/care-links/{link}', [CareLinkController::class, 'destroy']);

    // ── The clinician's own side of the app ───────────────────────────────
    // Registered, active doctors only; every query is scoped to their own
    // directory entry by the controller.
    Route::middleware('doctor')->prefix('mobile/clinic')->group(function () {
        Route::get('/overview', [ClinicApiController::class, 'overview']);
        Route::get('/appointments', [ClinicApiController::class, 'appointments']);
        Route::post('/appointments/{appointment}', [ClinicApiController::class, 'respondAppointment']);
        Route::get('/patients/{user}/summary', [ClinicApiController::class, 'patientSummary']);
        Route::get('/messages', [ClinicApiController::class, 'messages']);
        Route::post('/messages/{message}/read', [ClinicApiController::class, 'markRead']);
        Route::post('/messages/{message}/reply', [ClinicApiController::class, 'reply'])
            ->middleware('throttle:30,1');
        Route::post('/messages/{message}/close', [ClinicApiController::class, 'close']);

        // Invite codes and linked patients (GeneoRx Maternal).
        Route::get('/invites', [ClinicApiController::class, 'invites']);
        Route::post('/invites', [ClinicApiController::class, 'createInvite'])->middleware('throttle:20,1');
        Route::post('/invites/{invite}/revoke', [ClinicApiController::class, 'revokeInvite']);
        Route::get('/patients', [ClinicApiController::class, 'patients']);
        Route::get('/patients/{user}/maternity', [ClinicApiController::class, 'patientMaternity']);
        Route::post('/patients/{user}/alerts/{alert}/review', [ClinicApiController::class, 'reviewAlert'])
            ->where('alert', '[A-Za-z0-9_-]{1,40}')->middleware('throttle:60,1');
        Route::post('/patients/{user}/messages', [ClinicApiController::class, 'startThread'])
            ->middleware('throttle:30,1');
    });

    // Account management (Apple requires in-app account deletion)
    Route::put('/account/password', [AccountController::class, 'changePasswordApi']);
    Route::delete('/account', [AccountController::class, 'deleteAccountApi']);
});
