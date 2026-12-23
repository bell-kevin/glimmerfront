import type { Boss } from '../game/types';

// Each guardian gets its own silhouette, in the same flat style as the drones:
// Hollow Bloom is a ring of petals, Tidecutter a swept blade, Twin Heart two
// lobes around a beating core. The glowing core at the centre is always where
// shots land.

const FILL = { bloom: '#ffc193', tidecutter: '#eba5ff', twinheart: '#ff9caf' } as const;
const SHADE = { bloom: '#e8946a', tidecutter: '#b77ae0', twinheart: '#d9708a' } as const;
const EDGE = '#ffebfead';
const DARK = '#3b183f';
const CORE = '#fff3dc';

const polygon = (c: CanvasRenderingContext2D, points: number[]) => {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
};

function hexagon(c: CanvasRenderingContext2D, r: number) {
  const points: number[] = [];
  for (let i = 0; i < 6; i++) points.push(Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r);
  polygon(c, points);
}

/** Draws a guardian at its position. `time` drives its motion unless `reduced`. */
export function drawGuardian(c: CanvasRenderingContext2D, boss: Boss, time: number, reduced: boolean): void {
  const flash = boss.flash > 0 && !reduced;
  const fill = flash ? '#fff' : FILL[boss.kind];
  const shade = flash ? '#fff' : SHADE[boss.kind];
  const t = reduced ? 0 : time;
  const s = boss.r / 34;

  c.save();
  c.translate(boss.x, boss.y);
  c.scale(s, s);
  c.strokeStyle = EDGE;
  c.lineWidth = 1.2;

  if (boss.kind === 'bloom') {
    // Eight petals turning slowly around a hexagonal heart.
    c.save();
    c.rotate(t * 0.5);
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i / 8) * Math.PI * 2);
      c.beginPath();
      c.ellipse(0, -38, 11, 25, 0, 0, Math.PI * 2);
      c.fillStyle = i % 2 ? fill : shade;
      c.fill();
      c.stroke();
      c.restore();
    }
    c.restore();
    c.save();
    c.rotate(-t * 0.8);
    hexagon(c, 25);
    c.fillStyle = DARK;
    c.fill();
    c.stroke();
    c.restore();
  } else if (boss.kind === 'tidecutter') {
    // A swept blade whose wing tips sway as it sweeps across the field.
    const sway = Math.sin(t * 2) * 4;
    polygon(c, [0, 34, 22, 10, 70, -6 + sway, 64, -16, 26, -14, 0, -30, -26, -14, -64, -16, -70, -6 - sway, -22, 10]);
    c.fillStyle = fill;
    c.fill();
    c.stroke();
    polygon(c, [-60, -10, -24, -4, -22, 4, -58, -3]);
    polygon(c, [60, -10, 24, -4, 22, 4, 58, -3]);
    c.fillStyle = shade;
    c.fill();
    polygon(c, [0, 20, 15, 2, 0, -17, -15, 2]);
    c.fillStyle = DARK;
    c.fill();
  } else {
    // Twin Heart: two lobes and a point, beating gently.
    const beat = 1 + Math.sin(t * 7) * 0.04;
    c.scale(beat, beat);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(side * 16, -6, 24, 0, Math.PI * 2);
      c.fillStyle = side < 0 ? fill : shade;
      c.fill();
      c.stroke();
    }
    polygon(c, [-38, 2, 0, 40, 38, 2]);
    c.fillStyle = fill;
    c.fill();
    c.beginPath();
    c.arc(0, 0, 17, 0, Math.PI * 2);
    c.fillStyle = DARK;
    c.fill();
  }

  // The core, the only part that takes damage.
  const pulse = reduced ? 1 : 0.85 + Math.sin(time * 8) * 0.15;
  c.beginPath();
  c.arc(0, 0, 8 * pulse, 0, Math.PI * 2);
  c.fillStyle = CORE;
  c.fill();
  c.restore();
}
