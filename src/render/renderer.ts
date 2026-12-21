// Draws the game on a canvas. All the art is made here in code: the Kite,
// the Hush drones, the guardians, shots, gems and the starfield.

import { eyePositions } from '../game/boss.ts';
import { FIELD_H, FIELD_W, type Boss, type Bullet, type Enemy, type Game, type Pickup } from '../game/types.ts';
import type { Effects } from './effects.ts';
import {
  BEAM,
  BOLT,
  BOSS,
  ECHO,
  ENEMY,
  GEM,
  GEM_EDGE,
  KITE,
  KITE_CORE,
  KITE_EDGE,
  PICKUP,
  SHOT,
  SKY_BOTTOM,
  SKY_TOP,
} from './palette.ts';

export interface FieldRect {
  /** Where the playfield sits on the page, in CSS pixels. */
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
}

export interface DrawOptions {
  hiScore: number;
  /** Show the nova count at the bottom (hidden on the title screen). */
  hud: boolean;
}

const TAU = Math.PI * 2;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private glows = new Map<string, HTMLCanvasElement>();
  private sky: HTMLCanvasElement | null = null;
  private stars: Star[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  field: FieldRect = { left: 0, top: 0, width: FIELD_W, height: FIELD_H, scale: 1 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas is not available');
    this.ctx = ctx;
  }

  resize(cssW: number, cssH: number, dpr: number): FieldRect {
    this.w = Math.max(1, cssW);
    this.h = Math.max(1, cssH);
    this.dpr = Math.min(2, Math.max(1, dpr));
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const scale = Math.min(this.w / FIELD_W, this.h / FIELD_H);
    const width = FIELD_W * scale;
    const height = FIELD_H * scale;
    this.field = { left: (this.w - width) / 2, top: (this.h - height) / 2, width, height, scale };
    this.buildSky();
    this.buildStars();
    return this.field;
  }

  /** A soft glow dot of one colour, drawn once and reused. */
  private glow(color: string): HTMLCanvasElement {
    let c = this.glows.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.25, color + 'aa');
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.glows.set(color, c);
    return c;
  }

  private buildSky(): void {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(this.w / 2));
    c.height = Math.max(1, Math.round(this.h / 2));
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, SKY_TOP);
    grad.addColorStop(1, SKY_BOTTOM);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    // A few soft clouds of nebula light.
    const clouds: [number, number, number, string][] = [
      [0.2, 0.25, 0.5, 'rgba(90, 60, 200, 0.22)'],
      [0.85, 0.4, 0.45, 'rgba(30, 140, 200, 0.16)'],
      [0.5, 0.8, 0.6, 'rgba(200, 60, 160, 0.12)'],
    ];
    for (const [fx, fy, fr, col] of clouds) {
      const r = Math.max(c.width, c.height) * fr;
      const rg = g.createRadialGradient(c.width * fx, c.height * fy, 0, c.width * fx, c.height * fy, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, c.width, c.height);
    }
    this.sky = c;
  }

  private buildStars(): void {
    const count = Math.min(260, Math.round((this.w * this.h) / 4200));
    this.stars = Array.from({ length: count }, () => {
      const layer = Math.random();
      return {
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        size: layer > 0.9 ? 1.8 : layer > 0.6 ? 1.2 : 0.8,
        speed: layer > 0.9 ? 60 : layer > 0.6 ? 28 : 12,
        alpha: 0.35 + Math.random() * 0.6,
      };
    });
  }

  private drawBackground(dt: number, calm: boolean): void {
    const { ctx } = this;
    if (this.sky) ctx.drawImage(this.sky, 0, 0, this.w, this.h);
    ctx.fillStyle = '#ffffff';
    const drift = calm ? 0.3 : 1;
    for (const s of this.stars) {
      s.y += s.speed * dt * drift;
      if (s.y > this.h) {
        s.y -= this.h;
        s.x = Math.random() * this.w;
      }
      ctx.globalAlpha = s.alpha;
      ctx.fillRect(s.x, s.y, s.size, s.size * (calm ? 1 : 1 + s.speed / 40));
    }
    ctx.globalAlpha = 1;
  }

  draw(game: Game | null, fx: Effects, dt: number, opts: DrawOptions): void {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawBackground(dt, fx.opts.calm);

    const f = this.field;
    // Thin edges where the field meets the side margins on wide screens.
    if (f.left > 2) {
      ctx.fillStyle = 'rgba(3, 4, 12, 0.55)';
      ctx.fillRect(0, 0, f.left, this.h);
      ctx.fillRect(f.left + f.width, 0, this.w - f.left - f.width, this.h);
      ctx.strokeStyle = 'rgba(124, 244, 255, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(f.left - 0.5, 0);
      ctx.lineTo(f.left - 0.5, this.h);
      ctx.moveTo(f.left + f.width + 0.5, 0);
      ctx.lineTo(f.left + f.width + 0.5, this.h);
      ctx.stroke();
    }

    const sx = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
    const sy = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
    ctx.setTransform(this.dpr * f.scale, 0, 0, this.dpr * f.scale, this.dpr * (f.left + sx), this.dpr * (f.top + sy));
    ctx.save();
    ctx.beginPath();
    ctx.rect(-20, -20, FIELD_W + 40, FIELD_H + 40);
    ctx.clip();

    if (game) {
      const t = game.time;
      if (game.boss) this.drawBeams(game.boss, t);
      this.drawGems(game, t);
      for (const k of game.pickups) this.drawPickup(k, t);
      for (const e of game.enemies) this.drawEnemy(e, t);
      if (game.boss) this.drawBoss(game.boss, t);
      this.drawShots(game.shots);
      this.drawPlayer(game, t);
      this.drawEnemyShots(game.enemyShots);
    }
    this.drawParticles(fx);
    ctx.restore();

    if (fx.hurt > 0) {
      ctx.fillStyle = `rgba(80, 0, 30, ${fx.hurt * 0.35})`;
      ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    }
    if (fx.flash > 0) {
      ctx.globalAlpha = Math.min(0.7, fx.flash);
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(-20, -20, FIELD_W + 40, FIELD_H + 40);
      ctx.globalAlpha = 1;
    }

    // The words and numbers never shake.
    ctx.setTransform(this.dpr * f.scale, 0, 0, this.dpr * f.scale, this.dpr * f.left, this.dpr * f.top);
    if (game) {
      this.drawTexts(fx);
      this.drawHud(game, opts);
      this.drawBanner(fx);
    }
  }

  // ---------- The Kite ----------

  private drawPlayer(game: Game, t: number): void {
    const p = game.player;
    if (!p.alive) return;
    const { ctx } = this;
    if (p.invuln > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;

    // Echo drones ride alongside.
    for (let i = 0; i < p.echo; i++) {
      const off = i === 0 ? 24 : 36;
      const dy = i === 0 ? 4 : 12;
      for (const side of [-1, 1]) {
        const ex = p.x + side * off;
        const ey = p.y + dy + Math.sin(t * 5 + side + i) * 2;
        this.glowAt(ex, ey, 12, ECHO, 0.6);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(t * 3 * side);
        ctx.fillStyle = ECHO;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(4, 0);
        ctx.lineTo(0, 5);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Engine flame.
    const flick = 0.7 + Math.random() * 0.5;
    this.glowAt(p.x, p.y + 12, 18 * flick, '#ff9b2f', 0.5);
    ctx.fillStyle = '#ffe2a8';
    ctx.beginPath();
    ctx.moveTo(p.x - 3, p.y + 5);
    ctx.lineTo(p.x, p.y + 10 + 9 * flick);
    ctx.lineTo(p.x + 3, p.y + 5);
    ctx.closePath();
    ctx.fill();

    this.glowAt(p.x, p.y, 34, KITE_EDGE, 0.35);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1 - Math.abs(p.bank) * 0.28, 1);
    // A kite-shaped hull with swept wings and a notched tail.
    const hull = ctx.createLinearGradient(0, -18, 0, 10);
    hull.addColorStop(0, '#ffffff');
    hull.addColorStop(1, KITE);
    ctx.fillStyle = hull;
    ctx.strokeStyle = KITE_EDGE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(5, -4);
    ctx.lineTo(15, 6);
    ctx.lineTo(13, 9);
    ctx.lineTo(4, 5);
    ctx.lineTo(0, 9);
    ctx.lineTo(-4, 5);
    ctx.lineTo(-13, 9);
    ctx.lineTo(-15, 6);
    ctx.lineTo(-5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wing stripes.
    ctx.strokeStyle = 'rgba(40, 130, 180, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, -1);
    ctx.lineTo(-11, 6);
    ctx.moveTo(4, -1);
    ctx.lineTo(11, 6);
    ctx.stroke();
    ctx.restore();

    // The glowing core is the only part that can be hit.
    this.glowAt(p.x, p.y, 10, KITE_CORE, 0.9);
    ctx.fillStyle = '#fff8e0';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.6, 0, TAU);
    ctx.fill();

    if (p.shield) {
      const pulse = 0.5 + Math.sin(t * 6) * 0.15;
      ctx.strokeStyle = PICKUP.shield.color;
      ctx.globalAlpha = Math.min(ctx.globalAlpha, pulse + 0.2);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2, 22, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      this.glowAt(p.x, p.y - 2, 50, PICKUP.shield.color, 0.12);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- The Hush ----------

  private drawEnemy(e: Enemy, t: number): void {
    const { ctx } = this;
    const c = ENEMY[e.kind];
    const flash = e.flash > 0;
    const fill = flash ? '#ffffff' : c.fill;

    if (e.kind === 'lancer' && e.stage === 1) {
      // The warning line where it will dash.
      const a = 0.25 + 0.25 * Math.sin(t * 30);
      ctx.strokeStyle = c.glow;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(e.aimX, e.y + 14);
      ctx.lineTo(e.aimX, FIELD_H);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    this.glowAt(e.x, e.y, e.r * 3.2, c.glow, 0.45);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.fillStyle = fill;
    ctx.strokeStyle = c.edge;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    switch (e.kind) {
      case 'mote': {
        ctx.rotate(t * 2 + e.id);
        poly(ctx, [[0, -9], [6, 0], [0, 9], [-6, 0]]);
        break;
      }
      case 'spindle': {
        ctx.rotate(t * 5 + e.id);
        poly(ctx, [[0, -13], [11, 7], [-11, 7]]);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = c.edge;
        ctx.arc(0, 0, 3, 0, TAU);
        break;
      }
      case 'lancer': {
        const stretch = e.stage === 2 ? 1.35 : 1;
        ctx.scale(1, stretch);
        poly(ctx, [[0, 16], [6, -2], [3, -12], [-3, -12], [-6, -2]]);
        break;
      }
      case 'splitter': {
        ctx.rotate(Math.sin(t * 2 + e.id) * 0.4);
        poly(ctx, [[-6, -12], [2, -2], [-6, 8], [-14, -2]]);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        poly(ctx, [[6, -8], [14, 2], [6, 12], [-2, 2]]);
        break;
      }
      case 'weaver': {
        const flap = Math.sin(t * 6 + e.id) * 4;
        poly(ctx, [[0, -8], [16, -4 + flap], [9, 4], [0, 10], [-9, 4], [-16, -4 + flap]]);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = c.edge;
        ctx.arc(0, 1, 3.2, 0, TAU);
        break;
      }
      case 'bulwark': {
        ctx.rotate(t * 0.6);
        hexagon(ctx, 22);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = flash ? '#ffffff' : '#2c3f7a';
        hexagon(ctx, 13);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = c.edge;
        hexagon(ctx, 6);
        break;
      }
    }
    ctx.fill();
    if (e.kind !== 'bulwark' && e.kind !== 'spindle' && e.kind !== 'weaver') ctx.stroke();
    ctx.restore();

    if (e.kind === 'bulwark' && e.hp < e.maxHp) {
      ctx.strokeStyle = c.edge;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 28, -Math.PI / 2, -Math.PI / 2 + TAU * (e.hp / e.maxHp));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ---------- Guardians ----------

  private drawBeams(boss: Boss, t: number): void {
    const { ctx } = this;
    for (const b of boss.beams) {
      if (b.warn > 0) {
        const a = 0.2 + 0.2 * Math.sin(t * 25);
        ctx.fillStyle = BEAM;
        ctx.globalAlpha = 0.08;
        ctx.fillRect(b.x - b.width / 2, boss.y, b.width, FIELD_H);
        ctx.globalAlpha = a + 0.2;
        ctx.fillRect(b.x - 1, boss.y, 2, FIELD_H);
        ctx.globalAlpha = 1;
      } else {
        const grad = ctx.createLinearGradient(b.x - b.width / 2, 0, b.x + b.width / 2, 0);
        grad.addColorStop(0, 'rgba(127,233,255,0)');
        grad.addColorStop(0.3, 'rgba(127,233,255,0.75)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
        grad.addColorStop(0.7, 'rgba(127,233,255,0.75)');
        grad.addColorStop(1, 'rgba(127,233,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(b.x - b.width / 2, boss.y, b.width, FIELD_H);
      }
    }
  }

  private drawBoss(boss: Boss, t: number): void {
    const { ctx } = this;
    const c = BOSS[boss.kind];
    const fill = boss.flash > 0 ? '#ffffff' : c.fill;
    this.glowAt(boss.x, boss.y, 130, c.glow, 0.35);
    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.strokeStyle = c.edge;
    ctx.lineWidth = 1.6;

    if (boss.kind === 'bloom') {
      const petals = 8;
      ctx.rotate(t * 0.5);
      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i / petals) * TAU);
        ctx.fillStyle = i % 2 ? fill : shade(fill);
        ctx.beginPath();
        ctx.ellipse(0, -38, 11, 26, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.rotate(-t);
      ctx.fillStyle = '#3a1a5c';
      ctx.beginPath();
      hexagon(ctx, 26);
      ctx.fill();
      ctx.stroke();
    } else if (boss.kind === 'tidecutter') {
      ctx.fillStyle = fill;
      const sway = Math.sin(t * 2) * 4;
      ctx.beginPath();
      poly(ctx, [[0, 34], [22, 10], [70, -6 + sway], [64, -16], [26, -14], [0, -30], [-26, -14], [-64, -16], [-70, -6 - sway], [-22, 10]]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f3550';
      ctx.beginPath();
      poly(ctx, [[0, 20], [14, 2], [0, -16], [-14, 2]]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(214, 246, 255, 0.6)';
      ctx.beginPath();
      ctx.moveTo(-60, -10);
      ctx.lineTo(-24, -4);
      ctx.moveTo(60, -10);
      ctx.lineTo(24, -4);
      ctx.stroke();
    } else {
      // Twin Heart: two lobes around a core.
      const beat = 1 + Math.sin(t * 7) * 0.04;
      ctx.scale(beat, beat);
      ctx.fillStyle = fill;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * 16, -6, 24, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      poly(ctx, [[-38, 2], [0, 40], [38, 2]]);
      ctx.fill();
      ctx.fillStyle = '#4a1022';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // The core: where it takes damage.
    const pulse = 0.85 + Math.sin(t * 8) * 0.15;
    this.glowAt(boss.x, boss.y, 40 * pulse, c.core, 0.8);
    ctx.fillStyle = c.core;
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, 8 * pulse, 0, TAU);
    ctx.fill();

    if (boss.kind === 'twinheart' && boss.phase > 0) {
      for (const [ex, ey] of eyePositions(boss)) {
        this.glowAt(ex, ey, 30, c.glow, 0.7);
        ctx.fillStyle = c.edge;
        ctx.beginPath();
        ctx.arc(ex, ey, 7, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#4a1022';
        ctx.beginPath();
        ctx.arc(ex, ey + 1, 3.2, 0, TAU);
        ctx.fill();
      }
    }
  }

  // ---------- Shots and loot ----------

  private drawShots(shots: Bullet[]): void {
    const { ctx } = this;
    for (const s of shots) {
      const color = s.kind === 'echo' ? ECHO : BOLT;
      this.glowAt(s.x, s.y, 14, color, 0.5);
    }
    ctx.lineCap = 'round';
    for (const s of shots) {
      ctx.strokeStyle = s.kind === 'echo' ? ECHO : '#e9fdff';
      ctx.lineWidth = s.kind === 'echo' ? 2.4 : 3;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.014, s.y - s.vy * 0.014);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  private drawEnemyShots(shots: Bullet[]): void {
    const { ctx } = this;
    for (const s of shots) {
      const color = s.kind === 'shard' ? SHOT.shard : s.kind === 'ring' ? SHOT.ring : SHOT.orb;
      this.glowAt(s.x, s.y, s.r * 5, color, 0.75);
    }
    // A bright core and a dark outline so shots stand out on any background.
    for (const s of shots) {
      if (s.kind === 'shard') {
        const a = Math.atan2(s.vy, s.vx);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(a);
        ctx.fillStyle = '#fff4e0';
        ctx.strokeStyle = '#5a2000';
        ctx.lineWidth = 1;
        ctx.beginPath();
        poly(ctx, [[7, 0], [0, 3], [-6, 0], [0, -3]]);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#fff2f8';
        ctx.strokeStyle = s.kind === 'ring' ? '#3a0a5c' : '#5c0a2e';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 0.7, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  private drawGems(game: Game, t: number): void {
    const { ctx } = this;
    for (const g of game.gems) {
      this.glowAt(g.x, g.y, 12, GEM, 0.5);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(t * 4 + g.x * 0.1);
      ctx.fillStyle = GEM;
      ctx.strokeStyle = GEM_EDGE;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      poly(ctx, [[0, -4], [3, 0], [0, 4], [-3, 0]]);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPickup(k: Pickup, t: number): void {
    const { ctx } = this;
    const info = PICKUP[k.kind];
    const bob = Math.sin(t * 4 + k.x) * 1.5;
    const y = k.y + bob;
    this.glowAt(k.x, y, 40, info.color, 0.45);
    ctx.save();
    ctx.translate(k.x, y);
    ctx.fillStyle = 'rgba(8, 12, 30, 0.85)';
    ctx.strokeStyle = info.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    roundRect(ctx, -11, -11, 22, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = info.color;
    ctx.strokeStyle = info.color;
    if (k.kind === 'shield') {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6, -4);
      ctx.lineTo(5, 3);
      ctx.lineTo(0, 7);
      ctx.lineTo(-5, 3);
      ctx.lineTo(-6, -4);
      ctx.closePath();
      ctx.stroke();
    } else if (k.kind === 'life') {
      ctx.beginPath();
      poly(ctx, [[0, -7], [3, -1], [7, 4], [0, 2], [-7, 4], [-3, -1]]);
      ctx.fill();
    } else if (k.kind === 'nova') {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 3 : 8;
        const a = (i / 8) * TAU + t;
        ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.font = `800 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(info.label, 0, 1);
    }
    ctx.restore();
  }

  private drawParticles(fx: Effects): void {
    const { ctx } = this;
    for (const p of fx.particles) {
      const k = 1 - p.life / p.max;
      switch (p.kind) {
        case 'spark':
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = k;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
          break;
        case 'debris':
          ctx.fillStyle = p.color;
          ctx.globalAlpha = k;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.beginPath();
          poly(ctx, [[0, -p.size], [p.size * 0.8, p.size * 0.6], [-p.size * 0.8, p.size * 0.6]]);
          ctx.fill();
          ctx.restore();
          break;
        case 'puff':
          this.glowAt(p.x, p.y, p.size * (1.2 - k * 0.4), p.color, k * 0.8);
          break;
        case 'ring':
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = k * 0.8;
          ctx.lineWidth = 2 + k * 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - k) * 0.5 + 4, 0, TAU);
          ctx.stroke();
          break;
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawTexts(fx: Effects): void {
    const { ctx } = this;
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of fx.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.fillStyle = '#000000';
      ctx.fillText(t.text, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Score, ships, novas, boss health ----------

  private drawHud(game: Game, opts: DrawOptions): void {
    const { ctx } = this;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = `800 18px ${FONT}`;
    outlined(ctx, game.score.toLocaleString('en-US'), 12, 26, '#ffffff');

    ctx.font = `600 10px ${FONT}`;
    outlined(ctx, `Best ${Math.max(opts.hiScore, game.score).toLocaleString('en-US')}`, 12, 40, '#9fb0d8');

    if (game.multiplier > 1 || game.chain > 0) {
      const into = (game.chain % 20) / 20;
      ctx.font = `800 13px ${FONT}`;
      outlined(ctx, `x${game.multiplier}`, 12, 57, GEM);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(38, 50, 44, 4);
      ctx.fillStyle = GEM;
      ctx.fillRect(38, 50, game.multiplier >= 8 ? 44 : 44 * into, 4);
    }

    ctx.textAlign = 'center';
    ctx.font = `700 11px ${FONT}`;
    outlined(ctx, `Wave ${game.wave}`, FIELD_W / 2, 22, '#cfe2ff');

    // Spare ships, top right (leaving room for the pause button).
    for (let i = 0; i < game.lives - (game.player.alive ? 1 : 0) && i < 6; i++) {
      miniKite(ctx, FIELD_W - 58 - i * 15, 20, 0.55);
    }

    if (opts.hud) {
      for (let i = 0; i < game.player.novas; i++) {
        const x = 18 + i * 18;
        const y = FIELD_H - 18;
        this.glowAt(x, y, 16, '#ffffff', 0.25);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        for (let j = 0; j < 8; j++) {
          const r = j % 2 ? 2.5 : 6.5;
          const a = (j / 8) * TAU;
          ctx.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    const boss = game.boss;
    if (boss && boss.phase > 0) {
      const w = FIELD_W - 40;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(20, 66, w, 6);
      ctx.fillStyle = BOSS[boss.kind].fill;
      ctx.fillRect(20, 66, w * Math.max(0, boss.hp / boss.maxHp), 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(20, 66, w, 6);
      ctx.font = `700 10px ${FONT}`;
      outlined(ctx, boss.name, FIELD_W / 2, 84, '#ffffff');
    }
  }

  private drawBanner(fx: Effects): void {
    if (fx.bannerLife <= 0) return;
    const { ctx } = this;
    const a = Math.min(1, fx.bannerLife * 2, (2.2 - fx.bannerLife) * 4 + 0.2);
    ctx.globalAlpha = Math.max(0, a);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const warning = fx.bannerText === 'Warning';
    ctx.font = `900 34px ${FONT}`;
    outlined(ctx, fx.bannerText, FIELD_W / 2, FIELD_H * 0.42, warning ? '#ff6b8f' : '#ffffff');
    if (fx.bannerSub) {
      ctx.font = `600 14px ${FONT}`;
      outlined(ctx, fx.bannerSub, FIELD_W / 2, FIELD_H * 0.42 + 32, warning ? '#ffd3dd' : '#bfe9ff');
    }
    ctx.globalAlpha = 1;
  }

  private glowAt(x: number, y: number, size: number, color: string, alpha: number): void {
    const { ctx } = this;
    const prevOp = ctx.globalCompositeOperation;
    const prevA = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = prevA * alpha;
    ctx.drawImage(this.glow(color), x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = prevA;
    ctx.globalCompositeOperation = prevOp;
  }
}

function poly(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function hexagon(ctx: CanvasRenderingContext2D, r: number): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function outlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string): void {
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 0, 10, 0.85)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function miniKite(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = KITE;
  ctx.strokeStyle = KITE_EDGE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  poly(ctx, [[0, -14], [12, 6], [0, 2], [-12, 6]]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** A slightly darker version of a #rrggbb colour. */
function shade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.75);
  const g = Math.round(((n >> 8) & 255) * 0.75);
  const b = Math.round((n & 255) * 0.75);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}
