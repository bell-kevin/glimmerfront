// Explosions, sparks, rings, floating words and screen shake. These are only
// for show, so they live here and not in the game engine.

import type { Game, GameEvent } from '../game/types.ts';
import { BOSS, ENEMY, PICKUP } from './palette.ts';

export interface Particle {
  kind: 'spark' | 'debris' | 'puff' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  spin: number;
  angle: number;
}

export interface FloatText {
  text: string;
  x: number;
  y: number;
  life: number;
  color: string;
}

export interface FxOptions {
  shake: boolean;
  flashes: boolean;
  /** Fewer particles, for reduced motion or slow devices. */
  calm: boolean;
}

interface Pending {
  at: number;
  x: number;
  y: number;
  size: number;
  color: string;
}

export class Effects {
  particles: Particle[] = [];
  texts: FloatText[] = [];
  shake = 0;
  flash = 0;
  flashColor = '#ffffff';
  /** A short dimming of the screen when the Kite is hit. */
  hurt = 0;
  bannerText = '';
  bannerSub = '';
  bannerLife = 0;
  private pending: Pending[] = [];
  private clock = 0;
  opts: FxOptions;

  constructor(opts: FxOptions) {
    this.opts = opts;
  }

  reset(): void {
    this.particles = [];
    this.texts = [];
    this.pending = [];
    this.shake = 0;
    this.flash = 0;
    this.hurt = 0;
    this.bannerLife = 0;
  }

  private get cap(): number {
    return this.opts.calm ? 320 : 700;
  }

  private add(p: Omit<Particle, 'spin' | 'angle'> & Partial<Pick<Particle, 'spin' | 'angle'>>): void {
    if (this.particles.length >= this.cap) this.particles.shift();
    this.particles.push({ spin: 0, angle: 0, ...p });
  }

  private kick(amount: number): void {
    if (this.opts.shake) this.shake = Math.min(14, this.shake + amount);
  }

  private flashScreen(amount: number, color = '#ffffff'): void {
    if (!this.opts.flashes) return;
    this.flash = Math.max(this.flash, amount);
    this.flashColor = color;
  }

  burst(x: number, y: number, size: number, color: string): void {
    const n = Math.round((this.opts.calm ? 5 : 10) + size * (this.opts.calm ? 0.5 : 1));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * (120 + size * 8);
      this.add({ kind: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.35 + Math.random() * 0.35, size: 1.5, color });
    }
    const chunks = Math.round(size / 4) + 2;
    for (let i = 0; i < chunks; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 90;
      this.add({
        kind: 'debris',
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0,
        max: 0.6 + Math.random() * 0.5,
        size: 2 + Math.random() * (size / 5),
        color,
        spin: (Math.random() - 0.5) * 12,
        angle: Math.random() * 6,
      });
    }
    this.add({ kind: 'puff', x, y, vx: 0, vy: 0, life: 0, max: 0.4, size: size * 2.6, color });
    this.add({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.45, size: size * 2.2, color });
  }

  private say(text: string, x: number, y: number, color: string): void {
    this.texts.push({ text, x, y, life: 1.1, color });
  }

  banner(text: string, sub = '', life = 2): void {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerLife = life;
  }

  handle(events: GameEvent[], game: Game): void {
    for (const e of events) {
      switch (e.type) {
        case 'explode':
          if (e.kind === 'player') {
            this.burst(e.x, e.y, 22, '#bff6ff');
            this.burst(e.x, e.y, 14, '#ffd36b');
          } else if (e.kind === 'boss') {
            // Handled by bossDown.
          } else {
            this.burst(e.x, e.y, e.size, ENEMY[e.kind].glow);
            if (e.size >= 20) this.kick(5);
            else if (e.size >= 14) this.kick(2);
          }
          break;
        case 'hit':
          for (let i = 0; i < 2; i++) {
            const a = Math.PI + (Math.random() - 0.5) * 1.6;
            this.add({ kind: 'spark', x: e.x, y: e.y, vx: Math.sin(a) * 120, vy: Math.cos(a) * 120, life: 0, max: 0.15, size: 1.2, color: '#ffffff' });
          }
          break;
        case 'playerHit':
          this.kick(12);
          this.flashScreen(0.35, '#ff6b8f');
          this.hurt = 0.6;
          break;
        case 'shieldBreak':
          this.burst(e.x, e.y, 12, PICKUP.shield.color);
          this.add({ kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0, max: 0.5, size: 60, color: PICKUP.shield.color });
          this.kick(4);
          break;
        case 'nova':
          this.add({ kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0, max: 0.8, size: 700, color: '#ffffff' });
          this.add({ kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0, max: 0.6, size: 420, color: '#7cf4ff' });
          this.flashScreen(0.5);
          this.kick(6);
          break;
        case 'pickup': {
          const info = PICKUP[e.kind];
          this.add({ kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0, max: 0.4, size: 46, color: info.color });
          this.say(info.name, e.x, e.y - 18, info.color);
          break;
        }
        case 'extraLife':
          this.say('Extra ship!', game.player.x, game.player.y - 40, '#ff8fb1');
          break;
        case 'waveStart':
          if (e.boss) this.banner('Warning', 'A guardian approaches', 2.2);
          else this.banner(`Wave ${e.wave}`, e.wave === 1 ? 'Hold the Glimmerfront' : '', 2);
          break;
        case 'bossWarning':
          this.bannerSub = e.name;
          break;
        case 'bossDown': {
          const colors = Object.values(BOSS);
          const c = colors[Math.floor(Math.random() * colors.length)];
          for (let i = 0; i < 7; i++) {
            this.pending.push({
              at: this.clock + i * 0.16,
              x: e.x + (Math.random() - 0.5) * 80,
              y: e.y + (Math.random() - 0.5) * 50,
              size: 18 + Math.random() * 14,
              color: i % 2 ? c.glow : '#ffffff',
            });
          }
          this.pending.push({ at: this.clock + 1.2, x: e.x, y: e.y, size: 60, color: '#ffffff' });
          this.say(`${e.name} falls`, e.x, e.y + 40, '#ffe28a');
          this.kick(10);
          break;
        }
        default:
          break;
      }
    }
  }

  update(dt: number): void {
    this.clock += dt;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if (p.at <= this.clock) {
        this.burst(p.x, p.y, p.size, p.color);
        this.kick(p.size >= 50 ? 12 : 4);
        if (p.size >= 50) this.flashScreen(0.6);
        this.pending.splice(i, 1);
      }
    }
    let w = 0;
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.max) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark' || p.kind === 'debris') {
        p.vx *= 1 - Math.min(1, dt * 3);
        p.vy *= 1 - Math.min(1, dt * 3);
      }
      p.angle += p.spin * dt;
      this.particles[w++] = p;
    }
    this.particles.length = w;
    this.texts = this.texts.filter((t) => {
      t.life -= dt;
      t.y -= 30 * dt;
      return t.life > 0;
    });
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.hurt = Math.max(0, this.hurt - dt);
    this.bannerLife = Math.max(0, this.bannerLife - dt);
  }
}
