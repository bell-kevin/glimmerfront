// Shared shapes for the game world. The engine in this folder has no browser
// code, so the game, the renderer and the tests all run the same rules.

/** The playfield is always 360 by 640 units (portrait, 9:16). */
export const FIELD_W = 360;
export const FIELD_H = 640;

/** The engine always steps in fixed slices of time, in seconds. */
export const STEP = 1 / 60;

export type EnemyKind = 'mote' | 'spindle' | 'lancer' | 'splitter' | 'weaver' | 'bulwark';

/** How an enemy moves. Each one is a function of time since it spawned. */
export type Pattern =
  | { type: 'dive'; x: number; speed: number; wobble: number }
  | { type: 'sweep'; fromLeft: boolean; y: number; speed: number; wave: number }
  | { type: 'arc'; fromLeft: boolean; depth: number; duration: number }
  | { type: 'hover'; x: number; y: number; stay: number; exitDown: boolean }
  | { type: 'lance'; x: number; y: number; wait: number }
  | { type: 'drift'; x: number; y: number; vx: number; vy: number };

export interface Enemy {
  id: number;
  kind: EnemyKind;
  pattern: Pattern;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  /** Seconds since it spawned. */
  t: number;
  fireTimer: number;
  /** Seconds left of the white flash after a hit. */
  flash: number;
  /** For lancers: where the dash is aimed, fixed when the warning starts. */
  aimX: number;
  /** Lancer state: 0 entering, 1 warning, 2 dashing. */
  stage: number;
  dashY: number;
  score: number;
  dead: boolean;
}

export type BossKind = 'bloom' | 'tidecutter' | 'twinheart';

export interface Boss {
  kind: BossKind;
  name: string;
  tier: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  t: number;
  /** 0 entering, then 1 to 3 as its health drops. */
  phase: number;
  /** The attack running now, how long it has left, and its own clock. */
  attack: string;
  attackLeft: number;
  subTimer: number;
  /** Shots fired so far in the current attack. */
  ticks: number;
  attackIndex: number;
  /** Seconds of rest before the next attack. */
  rest: number;
  spin: number;
  flash: number;
  /** Vertical beams that warn first, then hurt. */
  beams: Beam[];
  /** Twin Heart's two orbiting eyes. */
  orbit: number;
  dead: boolean;
}

export interface Beam {
  x: number;
  width: number;
  /** Seconds of warning left; while above 0 the beam is harmless. */
  warn: number;
  /** Seconds the beam stays live once the warning ends. */
  live: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  /** Player bolts: 'bolt' or 'echo'. Enemy shots: 'orb', 'shard' or 'ring'. */
  kind: 'bolt' | 'echo' | 'orb' | 'shard' | 'ring';
  dead: boolean;
}

export type PickupKind = 'spread' | 'rapid' | 'echo' | 'shield' | 'nova' | 'life';

export interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  vy: number;
  t: number;
  dead: boolean;
}

/** Small score gems ("lumen") that every Hush drone leaves behind. */
export interface Gem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  value: number;
  dead: boolean;
}

export interface Player {
  x: number;
  y: number;
  /** Hitbox radius: small on purpose, just the glowing core. */
  r: number;
  alive: boolean;
  /** Seconds until the ship comes back after a hit. */
  respawn: number;
  /** Seconds of safety left after coming back. */
  invuln: number;
  fireCooldown: number;
  shotCount: number;
  spread: number;
  rapid: number;
  echo: number;
  shield: boolean;
  novas: number;
  /** -1 to 1, used to tilt the ship as it moves sideways. */
  bank: number;
}

/** What the controls ask for this step. */
export interface Input {
  /** Keyboard or stick direction, -1 to 1 on each axis. */
  moveX: number;
  moveY: number;
  /** A point the ship should fly to (touch and mouse), or null. */
  targetX: number | null;
  targetY: number | null;
  fire: boolean;
  /** True for one step when the nova is asked for. */
  nova: boolean;
}

/** Things that happened during a step, for sound, vibration and effects. */
export type GameEvent =
  | { type: 'shoot' }
  | { type: 'hit'; x: number; y: number }
  | { type: 'explode'; x: number; y: number; size: number; kind: EnemyKind | 'boss' | 'player' }
  | { type: 'gem' }
  | { type: 'pickup'; kind: PickupKind; x: number; y: number }
  | { type: 'shieldBreak'; x: number; y: number }
  | { type: 'playerHit'; x: number; y: number }
  | { type: 'nova'; x: number; y: number }
  | { type: 'extraLife' }
  | { type: 'waveStart'; wave: number; boss: boolean }
  | { type: 'bossWarning'; name: string }
  | { type: 'bossPhase'; phase: number }
  | { type: 'bossDown'; x: number; y: number; name: string }
  | { type: 'beamWarn' }
  | { type: 'enemyShot' }
  | { type: 'gameOver' };

export interface Spawn {
  /** Seconds after the wave starts. */
  at: number;
  kind: EnemyKind;
  pattern: Pattern;
}

export interface Game {
  seed: number;
  rngState: number;
  time: number;
  status: 'playing' | 'over';
  score: number;
  lives: number;
  wave: number;
  /** Seconds left of the banner between waves; spawning waits until it ends. */
  interlude: number;
  waveTime: number;
  spawns: Spawn[];
  nextSpawn: number;
  /** Lumen chain: every gem adds 1, a hit or 3 quiet seconds reset it. */
  chain: number;
  chainTimer: number;
  multiplier: number;
  nextLifeAt: number;
  kills: number;
  player: Player;
  enemies: Enemy[];
  boss: Boss | null;
  shots: Bullet[];
  enemyShots: Bullet[];
  pickups: Pickup[];
  gems: Gem[];
  events: GameEvent[];
  nextId: number;
  /** Seconds left before the game-over screen after the last ship is lost. */
  overDelay: number;
}
