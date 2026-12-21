import { makeSky } from './sky';
import { eyePositions } from '../game/boss';
import { FIELD_H as H, FIELD_W as W, type EnemyKind, type Game, type GameEvent, type PickupKind } from '../game/types';

const ENEMY: Record<EnemyKind, string> = {
  mote: '#faa3c4', spindle: '#fad397', lancer: '#f6829a',
  splitter: '#fed082', weaver: '#bda0ff', bulwark: '#f38db3',
};
export const PICKUP: Record<PickupKind, [string, string]> = {
  spread: ['S', '#97fff1'], rapid: ['R', '#ffdb86'], echo: ['E', '#caaaff'],
  shield: ['D', '#a9d9ff'], nova: ['N', '#ffb6ad'], life: ['+', '#abffad'],
};
export const PICKUP_NAMES: Record<PickupKind, string> = {
  spread: 'Spread shot', rapid: 'Rapid fire', echo: 'Echo wing', shield: 'Shield', nova: 'Nova', life: 'Extra life',
};
const STARS = Array.from({ length: 95 }, (_, i) => ({
  x: ((i * 193 + 23) % 373) % W, y: (i * 127 + 11) % H,
  r: i % 10 === 0 ? 1.25 : i % 3 === 0 ? 0.8 : 0.45, layer: 1 + i % 3,
}));

type Pulse = { x: number; y: number; age: number; ttl: number; radius: number; color: string };

const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
};
const polygon = (c: CanvasRenderingContext2D, points: number[]) => {
  c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
};

export class Renderer {
  private readonly c: CanvasRenderingContext2D;
  private readonly backdrop = makeSky();
  private pulses: Pulse[] = [];

  constructor(canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('A browser with Canvas 2D is required.');
    this.c = c;
  }

  reset(): void { this.pulses = []; }

  effects(events: GameEvent[], dt: number, reduced: boolean): void {
    if (reduced) { this.pulses = []; return; }
    this.pulses = this.pulses.map((p) => ({ ...p, age: p.age + dt })).filter((p) => p.age < p.ttl);
    for (const e of events) {
      if (e.type === 'explode') {
        this.pulses.push({ x: e.x, y: e.y, age: 0, ttl: 0.35, radius: e.size * 2.5, color: e.kind === 'player' ? '#78ffd5' : '#ff8fae' });
      } else if (e.type === 'nova') {
        this.pulses.push({ x: e.x, y: e.y, age: 0, ttl: 0.52, radius: H, color: '#a4ffef' });
      } else if (e.type === 'shieldBreak' || e.type === 'pickup') {
        this.pulses.push({ x: e.x, y: e.y, age: 0, ttl: 0.25, radius: 29, color: '#b4eafd' });
      }
    }
  }

  draw(g: Game, reduced: boolean, title: boolean): void {
    const c = this.c;
    c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
    c.drawImage(this.backdrop, 0, 0, W, H);
    if (title) return;
    c.fillStyle = '#060d24c9';
    c.fillRect(0, 0, W, H);
    for (const star of STARS) {
      c.fillStyle = star.layer === 3 ? '#b2d8ed8c' : '#aeb7f25c';
      circle(c, star.x, (star.y + (reduced ? 0 : g.time * star.layer * 13)) % H, star.r);
      c.fill();
    }
    const boss = g.boss;
    for (const b of boss?.beams ?? []) {
      if (b.warn > 0) {
        c.fillStyle = '#ff7da236';
        c.fillRect(b.x - b.width / 2, boss!.y, b.width, H);
        c.setLineDash([5, 6]); c.strokeStyle = '#ffb3c6'; c.lineWidth = 1;
        c.strokeRect(b.x - b.width / 2, boss!.y, b.width, H);
        c.setLineDash([]);
      } else if (b.live > 0) {
        c.fillStyle = '#ff6289b8'; c.fillRect(b.x - b.width / 2, boss!.y, b.width, H);
        c.fillStyle = '#ffedeb'; c.fillRect(b.x - 2, boss!.y, 4, H);
      }
    }
    for (const e of g.enemies) {
      if (e.kind === 'lancer' && e.stage === 1) {
        c.strokeStyle = '#ff9aab'; c.lineWidth = 1.25; c.setLineDash([6, 7]);
        c.beginPath(); c.moveTo(e.aimX, e.y); c.lineTo(e.aimX, H); c.stroke();
        c.setLineDash([]);
      }
      c.save(); c.translate(e.x, e.y); c.scale(e.r / 12, e.r / 12);
      c.fillStyle = e.flash > 0 && !reduced ? '#fff' : ENEMY[e.kind];
      if (e.kind === 'bulwark') polygon(c, [-12, -7, -8, -12, 8, -12, 12, -7, 12, 7, 8, 12, -8, 12, -12, 7]);
      else if (e.kind === 'weaver') polygon(c, [-14, -9, -5, -4, 0, -12, 5, -4, 14, -9, 10, 7, 0, 12, -10, 7]);
      else if (e.kind === 'lancer') polygon(c, [-9, -10, 9, -10, 0, 15]);
      else if (e.kind === 'splitter') polygon(c, [-13, 0, -7, -10, 0, -4, 7, -10, 13, 0, 7, 10, 0, 4, -7, 10]);
      else if (e.kind === 'spindle') polygon(c, [-12, 0, 0, -13, 12, 0, 0, 13]);
      else polygon(c, [-11, -6, 0, -9, 11, -6, 8, 4, 0, 11, -8, 4]);
      c.fill();
      c.strokeStyle = '#ffebfead'; c.lineWidth = .8; c.stroke();
      c.fillStyle = '#4510365a'; polygon(c, [-10, 0, 0, 4, 10, 0, 0, 10]); c.fill();
      c.fillStyle = '#331328'; circle(c, 0, 0, 4); c.fill();
      c.fillStyle = '#fff0f2'; circle(c, 0, 0, 1.6); c.fill();
      c.restore();
    }
    if (boss) {
      if (boss.kind === 'twinheart') {
        for (const [x, y] of eyePositions(boss)) {
          c.beginPath(); c.moveTo(boss.x, boss.y); c.lineTo(x, y);
          c.lineWidth = 1; c.strokeStyle = '#ff9caf99'; c.stroke();
          circle(c, x, y, 8); c.fillStyle = '#ff9caf'; c.fill();
          circle(c, x, y, 6); c.fillStyle = '#381841'; c.fill();
          circle(c, x, y, 3); c.fillStyle = '#fff1ef'; c.fill();
        }
      }
      c.save(); c.translate(boss.x, boss.y);
      const fill = boss.kind === 'bloom' ? '#ffc193' : boss.kind === 'tidecutter' ? '#eba5ff' : '#ff9caf';
      c.fillStyle = boss.flash > 0 && !reduced ? '#fff' : fill;
      const petals = boss.kind === 'bloom' ? 8 : boss.kind === 'tidecutter' ? 4 : 6;
      const points: number[] = [];
      for (let i = 0; i < petals * 2; i++) {
        const a = i * Math.PI / petals + (reduced ? 0 : g.time * 0.18);
        const r = boss.r * (i % 2 === 0 ? 1.16 : 0.63);
        points.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      polygon(c, points); c.fill();
      circle(c, 0, 0, boss.r * 0.61); c.fillStyle = '#3b183f'; c.fill();
      circle(c, 0, 0, boss.r * 0.23); c.fillStyle = '#fff3dc'; c.fill();
      c.restore();
    }
    for (const gem of g.gems) {
      c.fillStyle = '#f8db8e'; polygon(c, [gem.x, gem.y - 3.5, gem.x + 2.5, gem.y, gem.x, gem.y + 3.5, gem.x - 2.5, gem.y]); c.fill();
    }
    c.font = 'bold 12px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const p of g.pickups) {
      const [label, color] = PICKUP[p.kind];
      circle(c, p.x, p.y, 10); c.fillStyle = '#162443'; c.fill();
      c.strokeStyle = color; c.lineWidth = 1.5; c.stroke(); c.fillStyle = color; c.fillText(label, p.x, p.y);
    }
    for (const b of g.shots) {
      c.save(); c.translate(b.x, b.y); c.rotate(Math.atan2(b.vx, -b.vy));
      c.fillStyle = b.kind === 'echo' ? '#9170ffaa' : '#4cfdddaa';
      c.fillRect(-2, -5, 4, 14);
      c.fillStyle = '#fff'; c.fillRect(-.8, -5, 1.6, 8); c.restore();
    }
    for (const b of g.enemyShots) {
      circle(c, b.x, b.y, b.r); c.fillStyle = b.kind === 'ring' ? '#ffe28b' : '#ff8eab'; c.fill();
      if (b.r > 2) { circle(c, b.x, b.y, b.r * 0.45); c.fillStyle = '#fff5ee'; c.fill(); }
    }
    for (const p of this.pulses) {
      const progress = p.age / p.ttl;
      c.globalAlpha = (1 - progress) * 0.75;
      c.strokeStyle = p.color; c.lineWidth = 2;
      circle(c, p.x, p.y, Math.max(4, p.radius * progress)); c.stroke();
    }
    c.globalAlpha = 1;
    const p = g.player;
    if (p.alive) {
      c.save(); c.translate(p.x, p.y); c.scale(1 - Math.abs(p.bank) * 0.1, 1); c.rotate(p.bank * 0.13);
      if (p.invuln > 0 || p.shield) {
        c.strokeStyle = p.shield ? '#80bdff' : '#82ebd2ab'; c.lineWidth = 1.5;
        if (!p.shield) c.setLineDash([3, 4]);
        circle(c, 0, 0, p.shield ? 21 : 18); c.stroke(); c.setLineDash([]);
      }
      const thrust = reduced ? 17 : 17 + Math.sin(g.time * 29) * 4;
      c.fillStyle = '#648afe'; polygon(c, [-4, 8, 0, thrust, 4, 8]); c.fill();
      c.fillStyle = '#e6fdff'; polygon(c, [0, -17, 15, 11, 3, 7, 0, 10, -3, 7, -15, 11]); c.fill();
      c.fillStyle = '#49dcca'; polygon(c, [0, -12, 15, 11, 3, 7, 0, 10, -3, 7, -15, 11]); c.fill();
      c.fillStyle = '#195199'; polygon(c, [0, -12, 7, 7, 0, 9, -7, 7]); c.fill();
      for (let i = 0; i < p.echo; i++) {
        for (const side of [-1, 1]) {
          const x = side * (24 + i * 12);
          const y = 4 + 8 * i;
          c.fillStyle = '#cdb8ff'; polygon(c, [x, y - 5, x + 3, y + 4, x - 3, y + 4]); c.fill();
        }
      }
      c.fillStyle = '#f3fffb'; circle(c, 0, 0, p.r); c.fill();
      c.restore();
    }
  }
}
