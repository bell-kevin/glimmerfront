// Colours for everything drawn on the playfield. Enemy shots are warm (pink,
// orange, violet) and the Kite's are cool (cyan, mint), so they never mix up.

import type { EnemyKind, PickupKind } from '../game/types.ts';

export const SKY_TOP = '#0b1030';
export const SKY_BOTTOM = '#05060f';

export const KITE = '#bff6ff';
export const KITE_EDGE = '#6fe3ff';
export const KITE_CORE = '#ffd36b';
export const BOLT = '#7cf4ff';
export const ECHO = '#8dffc8';

export const ENEMY: Record<EnemyKind, { fill: string; edge: string; glow: string }> = {
  mote: { fill: '#b79bff', edge: '#e6dbff', glow: '#9f7bff' },
  spindle: { fill: '#ff7f94', edge: '#ffd0d8', glow: '#ff5a78' },
  lancer: { fill: '#ffb24d', edge: '#ffe3b8', glow: '#ff9a1f' },
  splitter: { fill: '#4fe0b5', edge: '#c9fff0', glow: '#21c995' },
  weaver: { fill: '#ff79dd', edge: '#ffd3f4', glow: '#ff3fcf' },
  bulwark: { fill: '#7fa8ff', edge: '#dbe6ff', glow: '#4d84ff' },
};

export const SHOT = {
  orb: '#ff4f9a',
  shard: '#ff9b2f',
  ring: '#c77dff',
};

export const BOSS = {
  bloom: { fill: '#d36bff', edge: '#f6dcff', glow: '#b23bff', core: '#fff0a8' },
  tidecutter: { fill: '#3fd0ff', edge: '#d6f6ff', glow: '#1aa6ff', core: '#ffefb3' },
  twinheart: { fill: '#ff6b8f', edge: '#ffe0e8', glow: '#ff335f', core: '#fff3c4' },
};

export const PICKUP: Record<PickupKind, { color: string; label: string; name: string }> = {
  spread: { color: '#7cf4ff', label: 'S', name: 'Spread' },
  rapid: { color: '#ffd36b', label: 'R', name: 'Rapid fire' },
  echo: { color: '#8dffc8', label: 'E', name: 'Echo drone' },
  shield: { color: '#9fb6ff', label: '', name: 'Shield' },
  nova: { color: '#ffffff', label: 'N', name: 'Nova' },
  life: { color: '#ff8fb1', label: '', name: 'Extra ship' },
};

export const GEM = '#ffe28a';
export const GEM_EDGE = '#fff7d6';
export const BEAM = '#7fe9ff';
