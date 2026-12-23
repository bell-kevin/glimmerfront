// Game pad support through the browser's Gamepad API, using the standard
// layout most pads report: left stick or d-pad steers, A (or the right
// trigger) fires, B or X sets off a nova, and Start pauses or resumes.

export interface PadState {
  x: number;
  y: number;
  fire: boolean;
  /** True only on the frame the button went down. */
  nova: boolean;
  start: boolean;
}

/** The small parts of a Gamepad this module reads, so tests can fake one. */
export interface PadLike {
  connected: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}

const DEAD_ZONE = 0.2;
const A = 0;
const B = 1;
const X = 2;
const RIGHT_TRIGGER = 7;
const START = 9;
const UP = 12;
const DOWN = 13;
const LEFT = 14;
const RIGHT = 15;

const deadZone = (v: number) => (Math.abs(v) < DEAD_ZONE ? 0 : v);

/** Reads one pad, given which buttons were down on the frame before. */
export function readPad(pad: PadLike, before: readonly boolean[]): PadState {
  const down = (i: number) => pad.buttons[i]?.pressed ?? false;
  const fresh = (i: number) => down(i) && !before[i];
  let x = deadZone(pad.axes[0] ?? 0);
  let y = deadZone(pad.axes[1] ?? 0);
  if (down(LEFT)) x = -1;
  if (down(RIGHT)) x = 1;
  if (down(UP)) y = -1;
  if (down(DOWN)) y = 1;
  return { x, y, fire: down(A) || down(RIGHT_TRIGGER), nova: fresh(B) || fresh(X), start: fresh(START) };
}

export class Gamepads {
  private before = new Map<number, boolean[]>();

  /** Combines every connected pad into one reading, or null if none is connected. */
  poll(): PadState | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    let out: PadState | null = null;
    for (const pad of navigator.getGamepads()) {
      if (!pad || !pad.connected) continue;
      const s = readPad(pad, this.before.get(pad.index) ?? []);
      this.before.set(pad.index, pad.buttons.map((b) => b.pressed));
      out = out
        ? { x: out.x || s.x, y: out.y || s.y, fire: out.fire || s.fire, nova: out.nova || s.nova, start: out.start || s.start }
        : s;
    }
    return out;
  }
}
