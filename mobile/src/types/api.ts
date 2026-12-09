// Shape mirrors backend payloads from `routes/api.php` and HomeController::getProfile.

export interface AuthUser {
  id?: number;
  name: string;
  email: string;
  emailVerified?: boolean;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
  /** Register only, and only when a doctor_code was sent: the new link, or why the code did not work. */
  care_link?: { doctor?: { name?: string } | null } | null;
  doctor_code_warning?: { code: string; message: string } | null;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  /** Optional — used only for reminders/support (backend accepts nullable phone). */
  phone?: string;
  /** GeneoRx Maternal: an optional doctor invite code; a bad code only comes back as doctor_code_warning. */
  doctor_code?: string;
  /** Turn on health-summary sharing with that doctor; sent only after the person ticks the box. */
  share_with_doctor?: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface Medication {
  id?: number;
  medId: string;
  dose: string;
  durationMonths: number;
  /** How often the medication is taken, e.g. "Once daily". Optional for older records. */
  frequency?: string;
  strength?: string;
  startDate?: string;
  modelInputsConfirmed?: boolean;
}

export interface Symptom {
  id?: number;
  name: string;
}

export interface CheckIn {
  id?: number;
  dateISO: string;
  adherencePct: number | null;
  notes: string;
  // arbitrary extra payload supported by backend
  [key: string]: unknown;
}

export interface ProfileData {
  age: string | number;
  gender: string;
  phone: string;
  pregnant: boolean;
  kidneyDisease: boolean;
  anticoagulants: boolean;
  medical_history?: string[];
}

export interface AccountData {
  email: string;
  consent: boolean;
  /** Separate opt-in for sending entries to the AI provider (personal answers). */
  aiConsent?: boolean;
}

/** Present only when the signed-in account is a registered, active doctor. */
export interface DoctorIdentity {
  id: number;
  name: string;
  specialty: string | null;
}

export interface ProfileResponse {
  user: AuthUser;
  doctor: DoctorIdentity | null;
  profile: ProfileData | null;
  account: AccountData;
  plan: unknown;
  portal_state: Record<string, unknown>;
  medications: Medication[];
  symptoms: Symptom[];
  checkins: CheckIn[];
}

export interface SaveProfilePayload {
  account?: Partial<AccountData>;
  profile?: Partial<ProfileData>;
  medications?: Medication[];
  symptoms?: Symptom[];
  checkins?: CheckIn[];
  plan?: unknown;
  portal_state?: Record<string, unknown>;
  /**
   * Check-in ids to delete. The server merges check-ins (absence never
   * deletes), so removals must be sent explicitly.
   */
  deleted_checkins?: Array<string | number>;
  /** Full wipe of check-in history — only the account-reset path sets this. */
  replace_all?: boolean;
}
