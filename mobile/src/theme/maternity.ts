/**
 * GeneoRx Maternal look, taken from the client's mockup: white ground, deep purple actions,
 * lavender tints, teal brand headings. Used only by the maternity screens; the medication app
 * keeps its own blue theme in theme/index.ts.
 */
export const maternity = {
  background: '#FFFFFF',
  backgroundSoft: '#FBF8FC',
  surface: '#FFFFFF',
  border: '#EEE6F2',
  borderStrong: '#D9C7E2',
  text: '#1F1A24',
  textSoft: '#3A3342',
  textMuted: '#5E5866',
  textDim: '#8A8290',
  /** The one action colour: white text on it passes 4.5:1. */
  primary: '#6A1B7A',
  primaryPressed: '#4A1056',
  onPrimary: '#FFFFFF',
  lavender: '#F1E6F5',
  lavenderSoft: '#F7F0FA',
  segment: '#F3EEF6',
  teal: '#0E6E6E',
  tealAction: '#0E7C7B',
  success: '#17763F',
  successFill: '#1E8E4E',
  successBg: '#E6F4EA',
  warning: '#B03A00',
  warningFill: '#E65100',
  warningBg: '#FFF6EC',
  danger: '#C62828',
  dangerBg: '#FDECEA',
  pinkBg: '#FCE8EC',
  pink: '#C2185B',
  blueBg: '#EAF2FB',
  blue: '#1565C0',
} as const;

export const maternityRadius = { card: 20, row: 16, pill: 999, tile: 25 } as const;
