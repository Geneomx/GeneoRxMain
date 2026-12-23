import React, { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { qrPath } from '@/maternity/qr';

/** Drawn on the phone, so an invite code never goes to a QR service. */
export const QrCode: React.FC<{ value: string; size?: number; label?: string }> = ({ value, size = 220, label }) => {
  const { size: n, d } = useMemo(() => qrPath(value), [value]);
  return <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityLabel={label}>
    <Rect x={0} y={0} width={n} height={n} fill="#FFFFFF" />
    <Path d={d} fill="#000000" />
  </Svg>;
};
