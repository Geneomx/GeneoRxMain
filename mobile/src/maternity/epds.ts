/**
 * Edinburgh Postnatal Depression Scale (EPDS).
 * Source: Cox, J.L., Holden, J.M., and Sagovsky, R. (1987). Detection of postnatal depression: Development of the
 * 10-item Edinburgh Postnatal Depression Scale. British Journal of Psychiatry 150:782-786.
 * The scale may be reproduced without further permission provided the copyright is respected by quoting the names of
 * the authors, the title and the source of the paper in all reproduced copies. The wording below must stay unchanged.
 *
 * Stored in portal_state.maternity.epds as { [id]: { answers: "0,1,…" (item scores, text not a list), score, selfHarm, takenAt } }.
 */
import type { AlertDraft } from './health';

export interface EpdsItem { text: string; options: { label: string; score: number }[] }

const up = (...labels: string[]) => labels.map((label, score) => ({ label, score }));
const down = (...labels: string[]) => labels.map((label, i) => ({ label, score: 3 - i }));

export const EPDS_ITEMS: EpdsItem[] = [
  { text: 'I have been able to laugh and see the funny side of things', options: up('As much as I always could', 'Not quite so much now', 'Definitely not so much now', 'Not at all') },
  { text: 'I have looked forward with enjoyment to things', options: up('As much as I ever did', 'Rather less than I used to', 'Definitely less than I used to', 'Hardly at all') },
  { text: 'I have blamed myself unnecessarily when things went wrong', options: down('Yes, most of the time', 'Yes, some of the time', 'Not very often', 'No, never') },
  { text: 'I have been anxious or worried for no good reason', options: up('No, not at all', 'Hardly ever', 'Yes, sometimes', 'Yes, very often') },
  { text: 'I have felt scared or panicky for no very good reason', options: down('Yes, quite a lot', 'Yes, sometimes', 'No, not much', 'No, not at all') },
  { text: 'Things have been getting on top of me', options: down("Yes, most of the time I haven't been able to cope at all", "Yes, sometimes I haven't been coping as well as usual", 'No, most of the time I have coped quite well', 'No, I have been coping as well as ever') },
  { text: 'I have been so unhappy that I have had difficulty sleeping', options: down('Yes, most of the time', 'Yes, sometimes', 'Not very often', 'No, not at all') },
  { text: 'I have felt sad or miserable', options: down('Yes, most of the time', 'Yes, quite often', 'Not very often', 'No, not at all') },
  { text: 'I have been so unhappy that I have been crying', options: down('Yes, most of the time', 'Yes, quite often', 'Only occasionally', 'No, never') },
  { text: 'The thought of harming myself has occurred to me', options: down('Yes, quite often', 'Sometimes', 'Hardly ever', 'Never') },
];

export const EPDS_CITATION = 'Edinburgh Postnatal Depression Scale. Cox, J.L., Holden, J.M., and Sagovsky, R. (1987). British Journal of Psychiatry 150:782-786.';

/**
 * Follow-up thresholds. PROVISIONAL: the client's clinician must sign these off.
 * Any answer above "Never" on item 10 (self-harm) is always urgent, whatever the total.
 */
export const EPDS_RULES = { possibleFrom: 10, reviewFrom: 13 };

export type EpdsBand = 'low' | 'possible' | 'likely';
export interface EpdsResult { score: number; selfHarm: boolean; band: EpdsBand }

/** `scores` holds the chosen option's score for each of the 10 items, in order. */
export function scoreEpds(scores: number[]): EpdsResult {
  if (scores.length !== EPDS_ITEMS.length || scores.some(s => !Number.isInteger(s) || s < 0 || s > 3)) throw new Error('EPDS needs 10 answers scored 0-3');
  const score = scores.reduce((a, b) => a + b, 0);
  return {
    score,
    selfHarm: scores[9] > 0,
    band: score >= EPDS_RULES.reviewFrom ? 'likely' : score >= EPDS_RULES.possibleFrom ? 'possible' : 'low',
  };
}

export function evaluateEpds(r: EpdsResult): AlertDraft[] {
  const out: AlertDraft[] = [];
  if (r.selfHarm) out.push({ severity: 'urgent', reason: 'epds_self_harm' });
  if (r.score >= EPDS_RULES.reviewFrom) out.push({ severity: 'needs_review', reason: 'epds_high', detail: `EPDS ${r.score}` });
  return out;
}

export interface EpdsRecord extends EpdsResult { id: string; takenAt: string }

export function readEpds(portalState: Record<string, unknown> | null | undefined): EpdsRecord[] {
  const root = (portalState?.maternity ?? {}) as Record<string, unknown>;
  const map = root.epds && typeof root.epds === 'object' ? root.epds as Record<string, unknown> : {};
  return Object.entries(map).flatMap(([id, raw]) => {
    if (!raw || typeof raw !== 'object') return [];
    const e = raw as Record<string, unknown>;
    if (typeof e.answers !== 'string' || typeof e.takenAt !== 'string') return [];
    try { return [{ id, takenAt: e.takenAt, ...scoreEpds(e.answers.split(',').map(Number)) }]; } catch { return []; }
  }).sort((a, b) => b.takenAt.localeCompare(a.takenAt));
}
