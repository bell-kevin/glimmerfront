// Render the nebula once at full resolution, then blit it behind the star layers.
import { FIELD_H as H, FIELD_W as W } from '../game/types';
import { makeRng } from '../game/rng';

export function makeSky() {
  const sky = document.createElement('canvas');
  sky.width = W * 2;
  sky.height = H * 2;
  const c = sky.getContext('2d')!;
  c.scale(2, 2);
  c.fillStyle = '#070c22';
  c.fillRect(0, 0, W, H);
  const rng = makeRng(968);
  const glow = (x: number, y: number, r: number, color: string) => {
    const light = c.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color);
    light.addColorStop(1, 'transparent');
    c.fillStyle = light;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  c.globalCompositeOperation = 'lighter';
  glow(4, 9, 420, '#30378e');
  glow(300, 510, 270, '#115b7d');
  for (let i = 0; i < 340; i++) {
    const x = rng.range(-50, W + 50);
    const center = 358 - x * .62 + Math.sin(x / 45) * 24;
    glow(x, center + rng.range(-76, 76), rng.range(6, 95), x < W / 2 ? '#40246724' : '#21316626');
  }
  for (let i = 0; i < 1200; i++) {
    const x = rng.range(0, W);
    const y = rng.range(0, H);
    const size = rng.range(.24, 1);
    c.fillStyle = rng.chance(.6) ? '#b4c2ef5a' : '#fbd8f54d';
    c.fillRect(x, y, size, size);
    if (i % 42 === 0) {
      glow(x, y, 8, '#829dfdb0');
      c.fillStyle = '#fff';
      c.fillRect(x - 2, y, 5, .65);
      c.fillRect(x, y - 3, .65, 6);
    }
  }
  c.globalCompositeOperation = 'source-over';
  // A gas giant with a thin atmospheric rim and tilted rings.
  c.translate(315, 126);
  c.rotate(-.37);
  glow(-17, -24, 166, '#b0c7ffbb');
  const color = c.createRadialGradient(-34, -46, 0, -15, -36, 127);
  color.addColorStop(0, '#efb9de');
  color.addColorStop(.43, '#8c65cf');
  color.addColorStop(.8, '#2c2762');
  color.addColorStop(1, '#131735');
  const rings = (start: number) => {
    for (const [r, width] of [[127, 2], [139, 11], [153, 4], [165, 1]]) {
      c.beginPath();
      c.ellipse(0, 0, r, r * .195, 0, start, start + Math.PI);
      c.strokeStyle = '#c3c8ff95';
      c.lineWidth = width;
      c.stroke();
    }
  };
  rings(Math.PI);
  c.save();
  c.beginPath();
  c.arc(0, 0, 82, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.clip();
  for (let i = 0; i < 56; i++) {
    const y = rng.range(-96, 72);
    c.beginPath();
    c.moveTo(-105, y);
    c.quadraticCurveTo(0, y + 36, 105, y);
    c.strokeStyle = rng.chance(.6) ? '#eacbff20' : '#2e235827';
    c.lineWidth = rng.range(.3, 8);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = '#f9e4ffbc';
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(0, 0, 82, Math.PI, 1.63 * Math.PI);
  c.stroke();
  rings(0);
  return sky;
}
