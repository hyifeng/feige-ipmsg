// @ts-nocheck
import React from 'react';
import { Platform } from 'react-native';

export const fonts = {
  serif: Platform.OS === 'ios' ? 'Songti SC' : 'serif',
  sans: Platform.OS === 'ios' ? 'PingFang SC' : 'sans-serif',
  mono: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
};

const darkColors = {
  bg: '#08110f',
  bg2: '#0a1311',
  text: '#f2ecdf',
  text2: '#d4cab7',
  muted: '#a59c8b',
  faint: '#8a8476',
  line: 'rgba(242,230,208,0.13)',
  lineStrong: 'rgba(242,230,208,0.22)',
  card: 'rgba(24,41,35,0.84)',
  cardSolid: '#12211c',
  cardBorder: 'rgba(242,230,208,0.12)',
  sheet: '#13231e',
  sheetBorder: 'rgba(242,230,208,0.14)',
  input: 'rgba(7,15,13,0.60)',
  inputBorder: 'rgba(242,230,208,0.14)',
  overlay: 'rgba(3,8,7,0.62)',
  jade: '#2ee6b8',
  teal: '#35bdf7',
  terracotta: '#e07452',
  gold: '#c8a46b',
  accent: '#2ee6b8',
  accent2: '#35bdf7',
  accentText: '#041310',
  gradient: ['#2ee6b8', '#35bdf7'],
  gradientFull: ['#2ee6b8', '#32c7ee', '#4cb6ff'],
  outgoing: ['#1e6a5f', '#154d46', '#123f3a'],
  outgoingBorder: 'rgba(120,220,195,0.22)',
  outgoingText: '#f7f1e4',
  tick: '#69e2c5',
  bubbleIn: 'rgba(30,47,41,0.84)',
  bubbleInBorder: 'rgba(242,230,208,0.12)',
  bubbleInText: '#e6dcc9',
  jadeSoft: 'rgba(46,230,184,0.12)',
  jadeLine: 'rgba(46,230,184,0.24)',
  terraSoft: 'rgba(224,116,82,0.12)',
  terraLine: 'rgba(224,116,82,0.26)',
  switchOff: 'rgba(242,230,208,0.16)',
  tabBar: 'rgba(18,32,28,0.94)',
  tabBarBorder: 'rgba(242,230,208,0.13)',
  tabActiveColors: ['rgba(46,230,184,0.18)', 'rgba(63,189,247,0.09)'],
  tabActiveBorder: 'rgba(46,230,184,0.22)',
  tabActiveText: '#eafffb',
  tabInactive: '#918a7b',
  iconBg: 'rgba(19,33,29,0.78)',
  iconBgBorder: 'rgba(242,230,208,0.13)',
  iconColor: '#c9beaa',
  searchBg: 'rgba(18,32,28,0.80)',
  searchPlaceholder: '#8e8779',
  chipBg: 'rgba(18,32,28,0.56)',
  chipBorder: 'rgba(242,230,208,0.11)',
  chipText: '#aaa18f',
  chipActiveText: '#071a17',
  chipActiveColors: ['rgba(46,230,184,0.88)', 'rgba(63,189,247,0.76)'],
  track: 'rgba(4,10,8,0.65)',
  progressWarm: ['#e07452', '#e6a15c'],
  progressJade: ['#2ee6b8', '#35bdf7'],
  danger: '#e07452',
  yellow: '#e6a15c',
  red: '#ff8a7a',
  green: '#2ee6b8',
  warnBannerBg: 'rgba(224,116,82,0.14)',
  warnBannerBorder: 'rgba(224,116,82,0.26)',
  errorBannerBg: 'rgba(224,116,82,0.18)',
  errorBannerBorder: 'rgba(224,116,82,0.32)',
  avatarGradients: [
    ['#3c9884', '#18544c'],
    ['#d98a5f', '#a04e35'],
    ['#7c8ca4', '#4d6079'],
    ['#3f9bb5', '#1c5d78'],
    ['#b67d5c', '#7c4531'],
  ],
  avatarText: '#f7f1e4',
  selfAvatar: ['#2ee6b8', '#35bdf7'],
  brandPlane: '#ffffff',
  brandPlaneFold: '#bff3ff',
  heroOrb: ['rgba(141,248,227,0.95)', 'rgba(57,201,245,0.55)', 'rgba(119,139,255,0)'],
  backdropGlows: [
    { size: 330, color: 'rgba(46,230,184,0.10)', top: -90, left: -120 },
    { size: 300, color: 'rgba(224,116,82,0.08)', top: 70, right: -150 },
    { size: 360, color: 'rgba(53,189,247,0.06)', bottom: -120, left: 40 },
  ],
  lockGlows: [
    { size: 360, color: 'rgba(40,187,168,0.20)', top: 60, left: 5 },
    { size: 250, color: 'rgba(224,116,82,0.11)', top: 110, right: -80 },
    { size: 280, color: 'rgba(53,189,247,0.07)', bottom: 80, left: -80 },
  ],
  shadow: '#000000',
  cardShadowOpacity: 0.24,
  surfaceElevation: 3,
};

const lightColors = {
  bg: '#f5f0e5',
  bg2: '#f0ebdf',
  text: '#1d2b28',
  text2: '#3f4d46',
  muted: '#72786f',
  faint: '#969588',
  line: 'rgba(70,65,48,0.14)',
  lineStrong: 'rgba(70,65,48,0.22)',
  card: 'rgba(255,253,247,0.90)',
  cardSolid: '#fffdf8',
  cardBorder: 'rgba(70,65,48,0.12)',
  sheet: '#fffdf8',
  sheetBorder: 'rgba(70,65,48,0.14)',
  input: '#f4eee2',
  inputBorder: '#ded5c4',
  overlay: 'rgba(30,25,18,0.38)',
  jade: '#0fa99b',
  teal: '#149fd6',
  terracotta: '#d95c3c',
  gold: '#b88b47',
  accent: '#0fa99b',
  accent2: '#149fd6',
  accentText: '#ffffff',
  gradient: ['#0fb49f', '#0e98c4', '#4d7fdd'],
  gradientFull: ['#0fb49f', '#0e98c4', '#4d7fdd'],
  outgoing: ['#1e6a5f', '#154d46', '#123f3a'],
  outgoingBorder: 'rgba(20,80,70,0.25)',
  outgoingText: '#f7f1e4',
  tick: '#0b9487',
  bubbleIn: 'rgba(255,253,248,0.95)',
  bubbleInBorder: '#ddd4c3',
  bubbleInText: '#33433c',
  jadeSoft: '#e2f6f2',
  jadeLine: 'rgba(8,126,115,0.20)',
  terraSoft: '#f9ebe2',
  terraLine: 'rgba(180,90,53,0.22)',
  switchOff: '#d9d0bf',
  tabBar: 'rgba(255,253,247,0.95)',
  tabBarBorder: 'rgba(70,65,48,0.14)',
  tabActiveColors: ['rgba(46,230,184,0.18)', 'rgba(63,189,247,0.12)'],
  tabActiveBorder: 'rgba(18,160,175,0.22)',
  tabActiveText: '#0b5d56',
  tabInactive: '#8a8b7e',
  iconBg: 'rgba(255,253,247,0.84)',
  iconBgBorder: 'rgba(70,65,48,0.13)',
  iconColor: '#52615a',
  searchBg: 'rgba(255,253,247,0.86)',
  searchPlaceholder: '#8f8e81',
  chipBg: 'rgba(255,253,247,0.58)',
  chipBorder: '#ddd4c3',
  chipText: '#75796f',
  chipActiveText: '#063b37',
  chipActiveColors: ['rgba(46,230,184,0.88)', 'rgba(63,189,247,0.76)'],
  track: '#eee6d7',
  progressWarm: ['#d95c3c', '#e5a25c'],
  progressJade: ['#0fb49f', '#0e98c4'],
  danger: '#d95c3c',
  yellow: '#b88b47',
  red: '#c94e30',
  green: '#2f9f7d',
  warnBannerBg: '#f9ebe2',
  warnBannerBorder: 'rgba(180,90,53,0.22)',
  errorBannerBg: '#f9ebe2',
  errorBannerBorder: 'rgba(180,90,53,0.3)',
  avatarGradients: [
    ['#3c9884', '#18544c'],
    ['#d98a5f', '#a04e35'],
    ['#7c8ca4', '#4d6079'],
    ['#3f9bb5', '#1c5d78'],
    ['#b67d5c', '#7c4531'],
  ],
  avatarText: '#fbf6ea',
  selfAvatar: ['#0fb49f', '#0e98c4'],
  brandPlane: '#ffffff',
  brandPlaneFold: '#bff3ff',
  heroOrb: ['rgba(141,248,227,0.85)', 'rgba(57,201,245,0.45)', 'rgba(119,139,255,0)'],
  backdropGlows: [
    { size: 330, color: 'rgba(46,230,184,0.13)', top: -100, left: -130 },
    { size: 300, color: 'rgba(224,116,82,0.10)', top: 70, right: -150 },
    { size: 360, color: 'rgba(53,189,247,0.09)', bottom: -120, left: 40 },
  ],
  lockGlows: [
    { size: 360, color: 'rgba(40,187,168,0.13)', top: 60, left: 5 },
    { size: 250, color: 'rgba(224,116,82,0.13)', top: 110, right: -80 },
    { size: 280, color: 'rgba(53,189,247,0.08)', bottom: 80, left: -80 },
  ],
  shadow: '#54412a',
  cardShadowOpacity: 0.12,
  surfaceElevation: 1,
};

export const palettes = {
  dark: { mode: 'dark', dark: true, colors: darkColors, fonts },
  light: { mode: 'light', dark: false, colors: lightColors, fonts },
};

export const ThemeContext = React.createContext(palettes.dark);

export function resolveTheme(mode, systemScheme) {
  if (mode === 'dark' || mode === 'light') return palettes[mode];
  return systemScheme === 'light' ? palettes.light : palettes.dark;
}

export function useTheme() {
  return React.useContext(ThemeContext);
}

export function paletteForIndex(index) {
  const list = palettes.dark.colors.avatarGradients;
  return list[Math.abs(Number(index) || 0) % list.length];
}

export function colorIndexFor(seed) {
  const value = String(seed || '');
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

export function formatBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function formatSpeed(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${Math.round(bytes)} B/s`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB/s`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB/s`;
}

export function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  return `${date.getMonth() + 1}/${date.getDate()} ${hh}:${mm}`;
}

export function dayLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return '今天';
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (date.toDateString() === yesterday.toDateString()) return '昨天';
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function greetingForNow() {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 12) return '早上好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export function statusText(status) {
  switch (status) {
    case 'waiting': return '等待对方接收';
    case 'active': return '传输中';
    case 'done': return '已完成';
    case 'declined': return '已拒绝';
    case 'canceled': return '已取消';
    case 'error': return '失败';
    case 'pending': return '待接收';
    default: return status || '';
  }
}
