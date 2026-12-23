import { toQR } from '@/vendor/toqr';

/** The dark modules of a QR code as one SVG path, with the four-module quiet zone. */
export function qrPath(value: string): { size: number; d: string } {
  const modules = toQR(value, 0); // error correction M: survives a scratched screen
  const n = Math.round(Math.sqrt(modules.length));
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (modules[y * n + x] & 1) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    }
  }
  return { size: n + 8, d };
}
