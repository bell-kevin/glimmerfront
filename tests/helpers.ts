import { STEP, type Game, type Input } from '../src/game/types.ts';
import { NO_INPUT, step } from '../src/game/world.ts';

export const input = (over: Partial<Input> = {}): Input => ({ ...NO_INPUT, ...over });

/** Runs the game for `seconds`, returning every event that happened. */
export function run(game: Game, seconds: number, controls: Partial<Input> | ((g: Game) => Partial<Input>) = {}) {
  const events: Game['events'] = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps && game.status === 'playing'; i++) {
    step(game, input(typeof controls === 'function' ? controls(game) : controls));
    events.push(...game.events);
  }
  return events;
}

/** Skips the banner at the start of the current wave. */
export function skipInterlude(game: Game) {
  run(game, game.interlude + 0.05);
}

/**
 * A simple pilot for long runs: fires all the time, lines up under the
 * nearest target, steps away from shots that come close, and sets off a nova
 * when things get crowded.
 */
export function bot(game: Game): Partial<Input> {
  const p = game.player;
  let goalX = game.boss ? game.boss.x : p.x;
  let best = Infinity;
  for (const e of game.enemies) {
    const d = Math.abs(e.x - p.x) + (p.y - e.y) * 0.2;
    if (e.y > 0 && e.y < p.y && d < best) {
      best = d;
      goalX = e.x;
    }
  }
  let push = 0;
  let close = 0;
  for (const s of game.enemyShots) {
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    if (dy > -10 && dy < 90 && Math.abs(dx) < 30) {
      push += dx >= 0 ? 1 : -1;
      close++;
    }
  }
  const moveX = push !== 0 ? Math.sign(push) : Math.max(-1, Math.min(1, (goalX - p.x) / 30));
  const moveY = p.y < 560 ? 1 : 0;
  return { moveX, moveY, fire: true, nova: close >= 4 && p.invuln <= 0 };
}
