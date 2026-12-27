// @ts-nocheck
import React from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

export function LockHeroArt({ theme, width = 310, height = 252 }) {
  const c = theme.colors;
  const planeMain = theme.dark ? '#f8f4ea' : '#ffffff';
  const planeFold = theme.dark ? '#8ae6f8' : '#8fe3f5';
  const orb = c.heroOrb;
  return (
    <Svg width={width} height={height} viewBox="0 0 344 280">
      <Defs>
        <RadialGradient id="feigeOrb" cx="50%" cy="45%" r="55%">
          <Stop offset="0" stopColor={orb[0]} />
          <Stop offset="0.38" stopColor={orb[1]} />
          <Stop offset="1" stopColor={orb[2]} />
        </RadialGradient>
        <LinearGradient id="feigeFlight" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={c.jade} stopOpacity={0.8} />
          <Stop offset="1" stopColor={c.teal} stopOpacity={0.2} />
        </LinearGradient>
      </Defs>
      <Circle cx="172" cy="138" r="108" fill="url(#feigeOrb)" opacity={theme.dark ? 0.9 : 0.82} />
      <Circle cx="172" cy="138" r="83" fill="none" stroke={c.jade} strokeOpacity={0.18} />
      <Circle cx="172" cy="138" r="113" fill="none" stroke={c.jade} strokeOpacity={0.13} strokeDasharray="2 7" />
      <Circle cx="172" cy="138" r="70" fill="none" stroke={c.jade} strokeOpacity={0.10} strokeDasharray="1 6" />
      <Path d="M32 210C75 196 91 121 139 104c39-14 69 8 104-15 31-20 43-49 74-63" fill="none" stroke="url(#feigeFlight)" strokeWidth={1.4} strokeDasharray="2 7" strokeLinecap="round" />
      <Path d="M27 92c39-31 84-38 122-23 24 10 41 4 55-16" fill="none" stroke={c.text} strokeOpacity={0.16} strokeWidth={1} strokeDasharray="1 6" strokeLinecap="round" />
      <Circle cx="32" cy="210" r="3" fill={c.jade} />
      <Circle cx="32" cy="210" r="8.5" fill="none" stroke={c.jade} strokeOpacity={0.3} />
      <Circle cx="243" cy="89" r="3.2" fill={c.teal} />
      <Circle cx="243" cy="89" r="9.5" fill="none" stroke={c.teal} strokeOpacity={0.26} />
      <Circle cx="77" cy="103" r="2" fill={c.jade} opacity={0.65} />
      <Circle cx="288" cy="44" r="2.1" fill={c.teal} opacity={0.55} />
      <G transform="translate(112 76) rotate(6)">
        <Path d="M120 8 16 68l44 14 22 44Z" fill={planeMain} />
        <Path d="M120 8 60 82l22 44Z" fill={planeFold} opacity={0.86} />
        <Path d="M16 68 60 82l-6 24Z" fill={planeMain} opacity={0.55} />
      </G>
      <G transform="translate(268 158) rotate(-13)" opacity={0.8}>
        <Circle cx="0" cy="0" r="24" fill="none" stroke={c.terracotta} strokeWidth={1.1} />
        <Circle cx="0" cy="0" r="18" fill="none" stroke={c.terracotta} strokeWidth={0.75} strokeDasharray="1 4" />
        <Path d="M-10 -5h20M-10 0h12M-10 5h17" fill="none" stroke={c.terracotta} strokeWidth={0.95} strokeLinecap="round" />
      </G>
      <Path d="M58 180c20 5 38 0 51-14" fill="none" stroke={c.text} strokeOpacity={0.16} strokeWidth={1} strokeDasharray="1 5" strokeLinecap="round" />
      <Circle cx="53" cy="179" r="1.7" fill={c.text} opacity={0.5} />
    </Svg>
  );
}

export function EmptyRadarArt({ theme, width = 268, height = 232 }) {
  const c = theme.colors;
  const planeMain = c.text;
  const planeFold = c.jade;
  const planeTail = c.terracotta;
  return (
    <Svg width={width} height={height} viewBox="0 0 276 240">
      <Defs>
        <RadialGradient id="feigeRadarOrb" cx="50%" cy="47%" r="55%">
          <Stop offset="0" stopColor={c.heroOrb[0]} />
          <Stop offset="0.4" stopColor={c.heroOrb[1]} />
          <Stop offset="1" stopColor={c.heroOrb[2]} />
        </RadialGradient>
      </Defs>
      <Circle cx="138" cy="112" r="86" fill="url(#feigeRadarOrb)" opacity={theme.dark ? 0.74 : 0.7} />
      <Circle cx="138" cy="112" r="76" fill="none" stroke={c.jadeLine} />
      <Circle cx="138" cy="112" r="98" fill="none" stroke={c.line} strokeDasharray="1 7" />
      <Circle cx="138" cy="112" r="56" fill="none" stroke={c.terraLine} opacity={0.6} />
      <Path d="M24 184C75 174 92 112 134 92c35-17 61 3 94-25 15-13 24-29 37-38" fill="none" stroke={c.muted} strokeOpacity={0.55} strokeWidth={1.3} strokeDasharray="2 7" strokeLinecap="round" />
      <Circle cx="26" cy="183" r="3" fill={c.terracotta} />
      <Circle cx="26" cy="183" r="9" fill="none" stroke={c.terracotta} strokeOpacity={0.5} />
      <Circle cx="216" cy="62" r="2.7" fill={c.jade} />
      <Circle cx="216" cy="62" r="8" fill="none" stroke={c.jade} strokeOpacity={0.3} />
      <Circle cx="76" cy="132" r="2" fill={c.jade} opacity={0.7} />
      <Circle cx="182" cy="170" r="1.8" fill={c.terracotta} opacity={0.65} />
      <G transform="translate(66 56) rotate(8)">
        <Path d="M108 8 8 58l42 13 21 40Z" fill={planeMain} opacity={0.94} />
        <Path d="M108 8 50 71l21 40Z" fill={planeFold} opacity={0.88} />
        <Path d="M8 58 50 71l-6 22Z" fill={planeTail} opacity={0.88} />
      </G>
      <G transform="translate(205 132) rotate(-12)">
        <Circle cx="0" cy="0" r="22" fill="none" stroke={c.terracotta} strokeWidth={1} opacity={0.78} />
        <Circle cx="0" cy="0" r="16" fill="none" stroke={c.terracotta} strokeWidth={0.7} strokeDasharray="1 4" opacity={0.78} />
        <Path d="M-9 -5h18M-9 0h11M-9 5h15" fill="none" stroke={c.terracotta} strokeWidth={0.9} strokeLinecap="round" opacity={0.75} />
      </G>
      <G fill="none" stroke={c.muted} strokeWidth={1} opacity={0.45}>
        <Path d="M40 52c3-5 7-5 10 0M44 61c4-6 9-6 13 0" />
        <Path d="M202 196c3-5 7-5 10 0M206 205c4-6 9-6 13 0" />
      </G>
    </Svg>
  );
}

export function ImagePlaceholderArt({ theme, width = 200, height = 112 }) {
  const c = theme.colors;
  return (
    <Svg width={width} height={height} viewBox="0 0 226 116">
      <Defs>
        <LinearGradient id="feigeImgArt" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={c.jade} />
          <Stop offset="0.52" stopColor={c.teal} />
          <Stop offset="1" stopColor={theme.dark ? '#7f90ff' : '#6d8fe8'} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="226" height="116" rx="12" fill="url(#feigeImgArt)" />
      <Circle cx="52" cy="122" r="92" fill="none" stroke="#ffffff" strokeOpacity={0.35} />
      <Circle cx="52" cy="122" r="68" fill="none" stroke="#ffffff" strokeOpacity={0.12} strokeWidth={16} />
      <Circle cx="190" cy="10" r="55" fill="#ffffff" opacity={0.12} />
      <G transform="translate(142 29) rotate(-8)">
        <Circle cx="28" cy="28" r="24" fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeDasharray="2 6" />
        <Path d="M50 8 12 28l13 4.5L31 50Z" fill="#ffffff" opacity={0.95} />
        <Path d="M50 8 25 32.5 31 50Z" fill="#d8f6ff" opacity={0.85} />
      </G>
    </Svg>
  );
}
