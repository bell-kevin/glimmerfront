import { load, save } from './storage.ts';

export interface Settings {
  music: boolean;
  sounds: boolean;
  /** Fire all the time while playing. When off, hold Space, A or a finger. */
  autoFire: boolean;
  /** How far the Kite moves for each bit of finger movement. */
  touchSpeed: number;
  shake: boolean;
  flashes: boolean;
  vibration: boolean;
}

const KEY = 'glimmerfront.settings';

export const TOUCH_SPEEDS = [1, 1.25, 1.5, 2];

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export function defaultSettings(): Settings {
  const calm = prefersReducedMotion();
  return {
    music: true,
    sounds: true,
    autoFire: true,
    touchSpeed: 1.25,
    shake: !calm,
    flashes: !calm,
    vibration: true,
  };
}

export function loadSettings(): Settings {
  const base = defaultSettings();
  const raw = load(KEY);
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as Partial<Settings>;
    const out = { ...base };
    for (const k of ['music', 'sounds', 'autoFire', 'shake', 'flashes', 'vibration'] as const) {
      if (typeof data[k] === 'boolean') out[k] = data[k];
    }
    if (typeof data.touchSpeed === 'number' && TOUCH_SPEEDS.includes(data.touchSpeed)) out.touchSpeed = data.touchSpeed;
    return out;
  } catch {
    return base;
  }
}

export function saveSettings(s: Settings): void {
  save(KEY, JSON.stringify(s));
}
