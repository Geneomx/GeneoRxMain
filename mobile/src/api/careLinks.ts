import { apiRequest } from './client';

/** A doctor the patient is linked to through an invite code (GeneoRx Maternal care team). */
export interface CareLinkDoctor {
  id: number;
  name: string;
  specialty?: string | null;
  type?: 'doctor' | 'nurse' | 'coordinator' | 'pharmacy' | string;
  photo_url?: string | null;
}

export interface CareLink {
  id: number;
  role?: string | null;
  linked_at?: string | null;
  active?: boolean;
  shared?: boolean;
  doctor: CareLinkDoctor | null;
}

export function claimDoctorCode(code: string, share: boolean) {
  return apiRequest<{ ok: boolean; doctor: CareLinkDoctor; link: CareLink }>('/mobile/care-links/claim', {
    method: 'POST',
    body: { code: normalizeDoctorCode(code), share },
  });
}

/** Ends the link. The doctor can no longer message first or see shared data. */
export function unlinkDoctor(linkId: number) {
  return apiRequest<{ ok: boolean }>(`/mobile/care-links/${linkId}`, { method: 'DELETE' });
}

export function fetchCareLinks() {
  return apiRequest<{ links: CareLink[] }>('/mobile/care-links', { method: 'GET' });
}

/** Codes are 8 letters/digits; people may type them with a dash, spaces or in lower case. */
export function normalizeDoctorCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Pulls the code out of a scanned QR or opened link: geneorx://join?code=XXXX or https://…/join?code=XXXX. */
export function doctorCodeFromUrl(url: string): string | null {
  const match = /^(?:geneorx:\/\/|https?:\/\/[^/]+\/)join\/?\?(?:.*&)?code=([^&#]+)/i.exec(url.trim());
  if (!match) return null;
  const code = normalizeDoctorCode(decodeURIComponent(match[1]));
  return code.length >= 6 && code.length <= 12 ? code : null;
}
