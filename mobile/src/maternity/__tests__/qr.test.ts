import { qrPath } from '../qr';

describe('qrPath', () => {
  it('encodes an invite link with a quiet zone and three finder patterns', () => {
    const { size, d } = qrPath('geneorx://join?code=ZAGT3DHF');
    expect(size).toBe(29 + 8); // version 3 at level M, plus 4 modules each side
    expect(d.startsWith('M4 4h1v1h-1z')).toBe(true);
    expect(d).toContain(`M${size - 5} 4h1v1h-1z`);
    expect(d).toContain(`M4 ${size - 5}h1v1h-1z`);
  });
});
