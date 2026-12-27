// @ts-nocheck
import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export function BrandMark({ size = 56 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="feigeBrandGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#2ee6b8" />
          <Stop offset="0.52" stopColor="#35bdf7" />
          <Stop offset="1" stopColor="#7f90ff" />
        </LinearGradient>
      </Defs>
      <Rect width="64" height="64" rx="19" fill="url(#feigeBrandGrad)" />
      <Path d="M52 13 18.5 30.8l12.8 4.2L36 50.5Z" fill="#ffffff" />
      <Path d="M52 13 31.3 35 36 50.5Z" fill="#bff3ff" opacity={0.78} />
      <Path d="M10 23.5c7-6.7 15.8-9.2 25-8.6" fill="none" stroke="#ffffff" strokeOpacity={0.58} strokeWidth={1.5} strokeDasharray="1 4.2" strokeLinecap="round" />
      <Circle cx="9.4" cy="24.4" r="1.7" fill="#ffffff" opacity={0.85} />
    </Svg>
  );
}
