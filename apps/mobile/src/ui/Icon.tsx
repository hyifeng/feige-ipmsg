// @ts-nocheck
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export function Icon({ name, size = 20, color = '#000', strokeWidth = 1.8, style }) {
  const common = {
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  let children = null;
  switch (name) {
    case 'search':
      children = (<><Circle cx="11" cy="11" r="6.5" {...common} /><Path d="m16 16 4.2 4.2" {...common} /></>);
      break;
    case 'sliders':
      children = (<><Path d="M4 7h9M17 7h3M4 17h3M11 17h9" {...common} /><Circle cx="15" cy="7" r="2.2" {...common} /><Circle cx="9" cy="17" r="2.2" {...common} /></>);
      break;
    case 'chevron-left':
      children = <Path d="m14.5 18-6-6 6-6" {...common} />;
      break;
    case 'chevron-right':
      children = <Path d="m9.5 18 6-6-6-6" {...common} />;
      break;
    case 'more':
      children = (<><Circle cx="5" cy="12" r="1.2" fill={color} /><Circle cx="12" cy="12" r="1.2" fill={color} /><Circle cx="19" cy="12" r="1.2" fill={color} /></>);
      break;
    case 'shield':
      children = (<><Path d="M12 3.2 19 6v5.1c0 4.5-2.9 7.9-7 9.7-4.1-1.8-7-5.2-7-9.7V6l7-2.8Z" {...common} /><Path d="m9 12 2.1 2.1L15.4 10" {...common} /></>);
      break;
    case 'lock':
      children = (<><Rect x="5" y="10.5" width="14" height="10" rx="3" {...common} /><Path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" {...common} /><Circle cx="12" cy="15.6" r="1.1" fill={color} /></>);
      break;
    case 'eye':
      children = (<><Path d="M2.7 12s3.2-5.4 9.3-5.4S21.3 12 21.3 12s-3.2 5.4-9.3 5.4S2.7 12 2.7 12Z" {...common} /><Circle cx="12" cy="12" r="2.5" {...common} /></>);
      break;
    case 'eye-off':
      children = (<><Path d="M2.7 12s3.2-5.4 9.3-5.4S21.3 12 21.3 12s-3.2 5.4-9.3 5.4S2.7 12 2.7 12Z" {...common} /><Circle cx="12" cy="12" r="2.5" {...common} /><Path d="m4 4 16 16" {...common} /></>);
      break;
    case 'arrow-right':
      children = <Path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5" {...common} />;
      break;
    case 'settings':
      children = (<><Circle cx="12" cy="12" r="3.1" {...common} /><Path d="M12 3.3v2.1M12 18.6v2.1M3.3 12h2.1M18.6 12h2.1M5.9 5.9l1.5 1.5M16.6 16.6l1.5 1.5M18.1 5.9l-1.5 1.5M7.4 16.6l-1.5 1.5" {...common} /></>);
      break;
    case 'message':
      children = <Path d="M20 11.4a7.7 7.7 0 0 1-8 7.4 8.4 8.4 0 0 1-3.2-.6L4 20l1.7-4.6A7.4 7.4 0 0 1 4 11.4C4 7.3 7.6 4 12 4s8 3.3 8 7.4Z" {...common} />;
      break;
    case 'transfer':
      children = <Path d="M7 7h11M14.5 3.8 17.7 7l-3.2 3.2M17 17H6M9.5 20.2 6.3 17l3.2-3.2" {...common} />;
      break;
    case 'image':
      children = (<><Rect x="3" y="4" width="18" height="16" rx="4" {...common} /><Circle cx="8.6" cy="9.4" r="1.5" {...common} /><Path d="m4 17 4.6-4.2 3.5 3.1 3-2.8L20 17" {...common} /></>);
      break;
    case 'file':
      children = (<><Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" {...common} /><Path d="M14 3v5h5" {...common} /></>);
      break;
    case 'send':
      children = <Path d="M21 3 10.2 13.8M21 3l-6.9 18-3.9-7.2L3 10Z" {...common} />;
      break;
    case 'refresh':
      children = (<><Path d="M19 8a8 8 0 1 0 .6 7.5" {...common} /><Path d="M19 3v5h-5" {...common} /></>);
      break;
    case 'check':
      children = <Path d="m5 12.5 4.2 4.2L19 7" {...common} />;
      break;
    case 'sun':
      children = (<><Circle cx="12" cy="12" r="4" {...common} /><Path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" {...common} /></>);
      break;
    case 'moon':
      children = <Path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z" {...common} />;
      break;
    case 'auto':
      children = (<><Circle cx="12" cy="12" r="8.5" {...common} /><Path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill={color} stroke="none" /></>);
      break;
    case 'close':
      children = <Path d="m6 6 12 12M18 6 6 18" {...common} />;
      break;
    case 'download':
      children = (<><Path d="M12 3v11M7.5 10.5 12 15l4.5-4.5M5 20h14" {...common} /></>);
      break;
    default:
      children = <Circle cx="12" cy="12" r="8" {...common} />;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={style}>
      {children}
    </Svg>
  );
}
