import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Line icons for GeneoRx Maternal, drawn to match the client's mockup (24×24, round caps). */
export type MaternalIconName =
  | 'home' | 'mother' | 'pill' | 'message' | 'more' | 'bell' | 'check' | 'chevron' | 'back'
  | 'clipboard' | 'calendar' | 'mail' | 'pulse' | 'team' | 'shield' | 'heart' | 'qr' | 'plus'
  | 'warning' | 'phone' | 'user' | 'swap' | 'logout' | 'drop' | 'scale' | 'book' | 'close';

interface Props { name: MaternalIconName; size?: number; color: string; strokeWidth?: number }

export const MaternalIcon: React.FC<Props> = ({ name, size = 22, color, strokeWidth = 1.8 }) => {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {draw(name, p)}
  </Svg>;
};

function draw(name: MaternalIconName, p: Record<string, unknown>) {
  switch (name) {
    case 'home': return <Path {...p} d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />;
    case 'mother': return <><Circle {...p} cx={12} cy={5} r={2.5} /><Path {...p} d="M10 21v-6l-1-4a4 4 0 0 1 7 1c0 2-1 3-3 3M14 21v-5" /></>;
    case 'pill': return <><Rect {...p} x={3} y={9} width={18} height={7} rx={3.5} transform="rotate(-45 12 12.5)" /><Path {...p} d="M9.5 9.5l5 5" /></>;
    case 'message': return <Path {...p} d="M4 5h16v11H9l-5 4z" />;
    case 'more': return <><Circle {...p} cx={6} cy={6} r={2} /><Circle {...p} cx={18} cy={6} r={2} /><Circle {...p} cx={6} cy={18} r={2} /><Circle {...p} cx={18} cy={18} r={2} /></>;
    case 'bell': return <Path {...p} d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />;
    case 'check': return <Path {...p} d="M5 12l5 5 9-10" />;
    case 'chevron': return <Path {...p} d="M9 6l6 6-6 6" />;
    case 'back': return <Path {...p} d="M15 6l-6 6 6 6" />;
    case 'clipboard': return <><Rect {...p} x={5} y={4} width={14} height={17} rx={2} /><Path {...p} d="M9 4h6v3H9zM9 13l2 2 4-4" /></>;
    case 'calendar': return <><Rect {...p} x={4} y={5} width={16} height={15} rx={2} /><Path {...p} d="M4 10h16M9 3v4M15 3v4" /></>;
    case 'mail': return <><Rect {...p} x={3} y={5} width={18} height={14} rx={2} /><Path {...p} d="M3 7l9 6 9-6" /></>;
    case 'pulse': return <Path {...p} d="M3 12h4l2-5 4 10 2-5h6" />;
    case 'team': return <><Circle {...p} cx={8} cy={8} r={3} /><Circle {...p} cx={16} cy={8} r={3} /><Path {...p} d="M3 19c0-3 2-5 5-5s5 2 5 5M11 19c0-3 2-5 5-5s5 2 5 5" /></>;
    case 'shield': return <Path {...p} d="M12 3l8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7z" />;
    case 'heart': return <Path {...p} d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />;
    case 'qr': return <Path {...p} d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8" />;
    case 'plus': return <Path {...p} d="M12 5v14M5 12h14" />;
    case 'warning': return <Path {...p} d="M12 4L2 20h20zM12 10v4M12 17v.5" />;
    case 'phone': return <Path {...p} d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />;
    case 'user': return <><Circle {...p} cx={12} cy={8} r={4} /><Path {...p} d="M5 20c1-4 3.5-6 7-6s6 2 7 6" /></>;
    case 'swap': return <Path {...p} d="M7 7h12l-3-3M17 17H5l3 3" />;
    case 'logout': return <Path {...p} d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />;
    case 'drop': return <Path {...p} d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" />;
    case 'scale': return <><Rect {...p} x={4} y={4} width={16} height={16} rx={3} /><Path {...p} d="M9 9a3 3 0 0 1 6 0M12 9l1.5-1.5" /></>;
    case 'book': return <Path {...p} d="M4 6l8-2 8 2v13l-8-2-8 2zM12 4v13" />;
    case 'close': return <Path {...p} d="M6 6l12 12M18 6L6 18" />;
  }
}
