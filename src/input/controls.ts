// Turns touches, the mouse, the keyboard and game pads into the game's input.
//
// Touch and mouse: drag anywhere. The Kite moves by as much as your finger
// does (times the touch speed setting), so your finger never covers it.
// Keyboard: arrows or WASD to move, Space or Z to fire, X or Shift for a
// nova, P or Escape to pause. Game pad: stick or d-pad, A fires, B or X
// sets off a nova, Start pauses.

import type { FieldRect } from '../render/renderer.ts';
import type { Game, Input } from '../game/types.ts';

const MOVE_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

const FIRE_KEYS = new Set(['Space', 'KeyZ', 'KeyJ']);
const NOVA_KEYS = new Set(['KeyX', 'ShiftLeft', 'ShiftRight', 'KeyK']);
const PAUSE_KEYS = new Set(['Escape', 'KeyP']);

interface Drag {
  id: number;
  startX: number;
  startY: number;
  shipX: number;
  shipY: number;
}

export class Controls {
  private keys = new Set<string>();
  private drag: Drag | null = null;
  private pendingDrag: { id: number; x: number; y: number } | null = null;
  private novaQueued = false;
  private lastX = 0;
  private lastY = 0;
  private padPrev: boolean[] = [];
  /** True once touch has been used, so the on-screen nova button shows. */
  usedTouch = false;
  touchSpeed = 1.25;
  /** Keys only steer the Kite while a game is running. */
  enabled = false;
  autoFire = true;
  onPause: () => void = () => {};
  private field: () => FieldRect;
  private el: HTMLElement;

  constructor(el: HTMLElement, field: () => FieldRect) {
    this.el = el;
    this.field = field;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clear);
  }

  dispose(): void {
    const el = this.el;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clear);
  }

  /** Lets go of everything, for example when the game pauses. */
  clear = (): void => {
    this.keys.clear();
    this.drag = null;
    this.pendingDrag = null;
    this.novaQueued = false;
  };

  /** Watches the game pad's Start button while the game is paused. */
  pollPad(): void {
    this.readPad();
    this.novaQueued = false;
  }

  queueNova(): void {
    this.novaQueued = true;
  }

  get dragging(): boolean {
    return this.drag !== null || this.pendingDrag !== null;
  }

  private onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') this.usedTouch = true;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.drag) return;
    // The ship's position is read on the next step, when the game is at hand.
    this.pendingDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // Some browsers refuse capture for synthetic events; dragging still works.
    }
    e.preventDefault();
  };

  private onMove = (e: PointerEvent): void => {
    if (this.drag?.id === e.pointerId || this.pendingDrag?.id === e.pointerId) {
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }
  };

  private onUp = (e: PointerEvent): void => {
    if (this.drag?.id === e.pointerId || this.pendingDrag?.id === e.pointerId) {
      this.drag = null;
      this.pendingDrag = null;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (PAUSE_KEYS.has(e.code)) {
      if (!e.repeat) this.onPause();
      e.preventDefault();
      return;
    }
    if (NOVA_KEYS.has(e.code) && !e.repeat) this.novaQueued = true;
    if (MOVE_KEYS[e.code] || FIRE_KEYS.has(e.code) || NOVA_KEYS.has(e.code)) {
      this.keys.add(e.code);
      // Arrows and Space would otherwise scroll the page or press a button.
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  /** Reads the controls for one game step. */
  read(game: Game): Input {
    let moveX = 0;
    let moveY = 0;
    let fire = false;
    for (const k of this.keys) {
      const m = MOVE_KEYS[k];
      if (m) {
        moveX += m[0];
        moveY += m[1];
      }
      if (FIRE_KEYS.has(k)) fire = true;
    }

    const pad = this.readPad();
    if (pad) {
      moveX += pad.x;
      moveY += pad.y;
      fire = fire || pad.fire;
    }

    if (this.pendingDrag) {
      this.drag = {
        id: this.pendingDrag.id,
        startX: this.pendingDrag.x,
        startY: this.pendingDrag.y,
        shipX: game.player.x,
        shipY: game.player.y,
      };
      this.pendingDrag = null;
    }

    let targetX: number | null = null;
    let targetY: number | null = null;
    const d = this.drag;
    if (d) {
      if (!game.player.alive) {
        // Start the drag again from wherever the ship comes back.
        d.startX = this.lastX;
        d.startY = this.lastY;
        d.shipX = game.player.x;
        d.shipY = game.player.y;
      }
      const scale = this.field().scale || 1;
      targetX = d.shipX + ((this.lastX - d.startX) / scale) * this.touchSpeed;
      targetY = d.shipY + ((this.lastY - d.startY) / scale) * this.touchSpeed;
      // Keep the anchor inside the field so turning back responds at once.
      const cx = Math.min(346, Math.max(14, targetX));
      const cy = Math.min(614, Math.max(70, targetY));
      if (cx !== targetX) d.shipX += cx - targetX;
      if (cy !== targetY) d.shipY += cy - targetY;
      targetX = cx;
      targetY = cy;
      fire = true;
    }

    const nova = this.novaQueued;
    this.novaQueued = false;
    return { moveX, moveY, targetX, targetY, fire: fire || this.autoFire, nova };
  }

  private readPad(): { x: number; y: number; fire: boolean } | null {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const b = (i: number) => pad.buttons[i]?.pressed ?? false;
      const dead = (v: number) => (Math.abs(v) < 0.2 ? 0 : v);
      let x = dead(pad.axes[0] ?? 0);
      let y = dead(pad.axes[1] ?? 0);
      if (b(14)) x = -1;
      if (b(15)) x = 1;
      if (b(12)) y = -1;
      if (b(13)) y = 1;
      const pressed = (i: number) => b(i) && !this.padPrev[i];
      if (pressed(1) || pressed(2)) this.novaQueued = true;
      if (pressed(9)) this.onPause();
      this.padPrev = pad.buttons.map((btn) => btn.pressed);
      return { x, y, fire: b(0) || b(7) };
    }
    return null;
  }
}
