import { BookOpen, Code, Crosshair, Gem, Keyboard, Music, Orbit, Pause, Play, Sparkles, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { randomSeed } from './game/rng';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { BOSS_NAMES, bossFor } from './game/boss';
import { addScore, NAME_MAX, parseScores, qualifies } from './game/scores';
import { FIELD_H, FIELD_W, STEP, type Game, type PickupKind } from './game/types';
import { CHAIN_TIME, createGame, step } from './game/world';
import { isBossWave } from './game/waves';
import { ArcadeAudio } from './ui/audio';
import { Gamepads } from './ui/gamepad';
import { PICKUP, PICKUP_NAMES, Renderer } from './ui/render';

type Mode = 'ready' | 'playing' | 'paused' | 'over';
type Drag = { id: number; x: number; y: number; originalX: number; originalY: number; targetX: number; targetY: number };
const SCORE_KEY = 'glimmerfront:scores:v1';
const SOUND_KEY = 'glimmerfront:sound:v1';
const FIRE_KEY = 'glimmerfront:auto-fire:v1';
const MUSIC_KEY = 'glimmerfront:music:v1';
const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyX', 'KeyP', 'Escape']);
const nf = new Intl.NumberFormat();

function readStorage(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key: string, value: string): boolean {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}

function summary(g: Game) {
  return {
    score: g.score, lives: g.lives, wave: g.wave, novas: g.player.novas, multiplier: g.multiplier,
    spread: g.player.spread, rapid: g.player.rapid, echo: g.player.echo, shield: g.player.shield,
    interlude: g.interlude > 0, chain: g.chain, timeLeft: Math.max(0, g.chainTimer / CHAIN_TIME),
    alive: g.player.alive,
    bossName: g.boss?.name ?? '', bossHp: g.boss ? Math.max(0, g.boss.hp / g.boss.maxHp * 100) : 0,
  };
}

export default function App() {
  const [mode, setMode] = useState<Mode>('ready');
  const [hud, setHud] = useState(() => summary(createGame(1)));
  const [scores, setScores] = useState(() => parseScores(readStorage(SCORE_KEY)));
  const [sound, setSound] = useState(() => readStorage(SOUND_KEY) === 'on');
  const [auto, setAuto] = useState(() => readStorage(FIRE_KEY) !== 'off');
  const [music, setMusic] = useState(() => readStorage(MUSIC_KEY) !== 'off');
  const [saved, setSaved] = useState(false);
  const [stored, setStored] = useState(true);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [noCanvas, setNoCanvas] = useState(false);
  const help = useRef<HTMLDialogElement>(null);
  const records = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const render = useRef<Renderer | null>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const scoreInput = useRef<HTMLInputElement>(null);
  const restartButton = useRef<HTMLButtonElement>(null);
  const active = useRef<Mode>('ready');
  const game = useRef<Game | null>(null);
  const drag = useRef<Drag | null>(null);
  const nova = useRef(false);
  const keys = useRef(new Set<string>());
  const audio = useRef<ArcadeAudio | null>(null);
  const settings = useRef({ sound, auto, music });
  const banner = useRef('');
  // The game loop is set up once, so it reaches the newest start and resume through this.
  const padActions = useRef({ start: () => {}, resume: () => {} });

  const clearInput = () => { keys.current.clear(); drag.current = null; nova.current = false; };

  function setGameMode(next: Mode) {
    active.current = next;
    if (next !== 'playing') clearInput();
    setMode(next);
  }

  function start() {
    game.current = createGame(randomSeed());
    clearInput();
    setHud(summary(game.current));
    banner.current = '';
    setNotice('');
    setSaved(false);
    setStored(true);
    render.current?.reset();
    if (settings.current.sound) audio.current?.enable();
    setGameMode('playing');
    canvas.current?.focus({ preventScroll: true });
  }

  function resume() {
    if (settings.current.sound) audio.current?.enable();
    setGameMode('playing');
    canvas.current?.focus({ preventScroll: true });
  }

  function saveScore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saved || active.current !== 'over') return;
    const run = game.current;
    if (!run || !qualifies(scores, run.score)) return;
    const { table } = addScore(scores, { name, score: run.score, wave: run.wave, date: new Date().toISOString() });
    setScores(table);
    setStored(writeStorage(SCORE_KEY, JSON.stringify(table)));
    setSaved(true);
    restartButton.current?.focus();
  }

  useEffect(() => {
    padActions.current = { start, resume };
  });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let renderer: Renderer;
    try { renderer = new Renderer(el); }
    catch {
      const pending = requestAnimationFrame(() => setNoCanvas(true));
      return () => cancelAnimationFrame(pending);
    }
    render.current = renderer;
    audio.current = new ArcadeAudio();
    game.current ??= createGame(1);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let elapsed = 0;
    let uiTime = 0;
    let before: number | null = null;
    let modeBefore: Mode = 'ready';
    let needsDraw = true;
    let clearNoticeAt = 0;
    const pads = new Gamepads();
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const { width } = el.getBoundingClientRect();
      const scale = Math.max(0.25, width / FIELD_W) * dpr;
      el.width = Math.round(FIELD_W * scale);
      el.height = Math.round(FIELD_H * scale);
      needsDraw = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    function tick(now: number) {
      const current = game.current!;
      const currentMode = active.current;
      const changedMode = modeBefore !== currentMode;
      const dt = !changedMode && before !== null ? Math.min(0.1, (now - before) / 1000) : 0;
      before = now;
      modeBefore = currentMode;
      const pad = pads.poll();
      if (pad?.start) {
        // Start pauses, resumes, or launches a new run.
        if (currentMode === 'playing') {
          clearInput();
          active.current = 'paused';
          setMode('paused');
        } else if (currentMode === 'paused') padActions.current.resume();
        else padActions.current.start();
      }
      if (pad?.nova && currentMode === 'playing') nova.current = true;
      if (currentMode === 'playing') {
        elapsed += dt;
        const pressed = keys.current;
        const isDown = (a: string, b: string) => Number(pressed.has(a) || pressed.has(b));
        while (elapsed >= STEP) {
          const pointer = drag.current;
          const clamp = (v: number) => Math.max(-1, Math.min(1, v));
          step(current, {
            moveX: clamp(isDown('ArrowRight', 'KeyD') - isDown('ArrowLeft', 'KeyA') + (pad?.x ?? 0)),
            moveY: clamp(isDown('ArrowDown', 'KeyS') - isDown('ArrowUp', 'KeyW') + (pad?.y ?? 0)),
            targetX: pointer?.targetX ?? null,
            targetY: pointer?.targetY ?? null,
            fire: settings.current.auto || pointer !== null || pressed.has('Space') || (pad?.fire ?? false),
            nova: nova.current,
          });
          nova.current = false;
          renderer.effects(current.events, STEP, motion.matches);
          if (settings.current.sound) audio.current?.play(current.events);
          for (const e of current.events) {
            if (e.type === 'pickup') banner.current = PICKUP_NAMES[e.kind];
            if (e.type === 'bossDown') banner.current = `${e.name} defeated`;
            if (e.type === 'extraLife') banner.current = 'Extra life';
            if (e.type === 'playerHit') banner.current = current.lives ? `Ship lost. ${current.lives} remaining.` : 'Last ship lost';
          }
          if (banner.current) {
            setNotice(banner.current);
            clearNoticeAt = current.time + 1.7;
            banner.current = '';
          }
          if (clearNoticeAt && current.time >= clearNoticeAt) {
            setNotice('');
            clearNoticeAt = 0;
          }
          elapsed -= STEP;
          if (current.status === 'over') {
            clearInput();
            active.current = 'over';
            setMode('over');
            setHud(summary(current));
            setNotice('');
            elapsed = 0;
            break;
          }
        }
        uiTime += dt;
        if (uiTime >= 0.10) {
          setHud(summary(current));
          uiTime = 0;
        }
      } else {
        elapsed = 0;
      }
      // Music follows the Sound and Music switches: a calm tune on the title,
      // the wave tune in flight, a faster one while a guardian is out, and
      // silence when paused or after a run.
      const tune = !settings.current.sound || !settings.current.music ? null
        : currentMode === 'ready' ? 'title'
        : currentMode !== 'playing' ? null
        : current.boss || (isBossWave(current.wave) && current.interlude > 0) ? 'guardian' : 'field';
      audio.current?.song(tune);
      if (needsDraw || changedMode || currentMode === 'playing') {
        renderer.draw(current, motion.matches, currentMode === 'ready');
        needsDraw = false;
      }
      frame = requestAnimationFrame(tick);
    }

    function pauseOnLeave() {
      clearInput();
      if (active.current === 'playing') {
        active.current = 'paused';
        setMode('paused');
      }
    }
    function onVisibility() { if (document.hidden) pauseOnLeave(); }
    function releaseKey(event: KeyboardEvent) { keys.current.delete(event.code); }

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', pauseOnLeave);
    window.addEventListener('keyup', releaseKey);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', pauseOnLeave);
      window.removeEventListener('keyup', releaseKey);
    };
  }, []);

  useEffect(() => {
    if (mode === 'paused' && !document.querySelector('dialog[open]')) resumeButton.current?.focus();
    if (mode === 'over') {
      const target = window.matchMedia('(pointer: fine)').matches ? scoreInput.current : null;
      (target ?? restartButton.current)?.focus();
    }
  }, [mode]);

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (active.current !== 'playing' || event.button !== 0 || !game.current) return;
    if (drag.current) {
      if (event.pointerType === 'touch') nova.current = true;
      return;
    }
    const { x, y } = game.current.player;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, originalX: x, originalY: y, targetX: x, targetY: y };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const p = drag.current;
    if (p?.id !== event.pointerId) return;
    const box = event.currentTarget.getBoundingClientRect();
    p.targetX = Math.min(FIELD_W, Math.max(0, p.originalX + (event.clientX - p.x) * FIELD_W / box.width));
    p.targetY = Math.min(FIELD_H, Math.max(0, p.originalY + (event.clientY - p.y) * FIELD_H / box.height));
  }

  function endPointer(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  function switchSound() {
    settings.current.sound = !sound;
    if (!sound) audio.current?.enable();
    writeStorage(SOUND_KEY, sound ? 'off' : 'on');
    setSound(!sound);
    if (mode === 'playing') canvas.current?.focus({ preventScroll: true });
  }
  function switchMusic() {
    settings.current.music = !music;
    if (!music && sound) audio.current?.enable();
    writeStorage(MUSIC_KEY, music ? 'off' : 'on');
    setMusic(!music);
    if (mode === 'playing') canvas.current?.focus({ preventScroll: true });
  }
  function switchAuto() {
    settings.current.auto = !auto;
    writeStorage(FIRE_KEY, auto ? 'off' : 'on');
    setAuto(!auto);
    if (mode === 'playing') canvas.current?.focus({ preventScroll: true });
  }

  const controls = <>
    <h2><Keyboard /> Controls</h2>
    <dl className="keys">
      <div><dt>Steer</dt><dd><kbd>WASD</kbd> or <kbd>← ↑ ↓ →</kbd></dd></div>
      <div><dt>Fire</dt><dd><kbd>Space</kbd></dd></div>
      <div><dt>Nova</dt><dd><kbd>X</kbd></dd></div>
      <div><dt>Pause</dt><dd><kbd>P</kbd> or <kbd>Esc</kbd></dd></div>
    </dl>
    <p>Drag anywhere to steer and fire. Tap with a second finger to clear enemy shots with a nova.</p>
    <p>With a game pad, steer with the stick or d-pad, fire with A, use a nova with B and pause with Start.</p>
    <div className="settings">
      <button aria-pressed={auto} onClick={switchAuto}><Crosshair /> Auto-fire <b>{auto ? 'On' : 'Off'}</b></button>
      <button aria-pressed={sound} onClick={switchSound}>{sound ? <Volume2 /> : <VolumeX />} Sound <b>{sound ? 'On' : 'Off'}</b></button>
      <button aria-pressed={sound && music} disabled={!sound} onClick={switchMusic}><Music /> Music <b>{sound && music ? 'On' : 'Off'}</b></button>
    </div>
    <a href="https://github.com/bell-kevin/glimmerfront" target="_blank" rel="noreferrer"><Code /> Source code · AGPL v3</a>
  </>;

  const guide = <>
    <h2><Gem /> Pickups</h2>
    <ul className="pickups">
      {(Object.keys(PICKUP) as PickupKind[]).map((kind) => <li key={kind}>
        <b style={{color: PICKUP[kind][1]}}>{PICKUP[kind][0]}</b>{PICKUP_NAMES[kind]}
      </li>)}
    </ul>
    <p>Collect gold lumen to build a chain. Every 20 adds a multiplier up to ×8. Lose a ship or go three seconds without lumen and the chain resets.</p>
  </>;

  const leaderboard = <>
    <h2><Trophy /> Flight records</h2>
    {scores.length ? (
      <div className="ranking">
        <table>
          <caption className="sr-only">Ten best scores on this device</caption>
          <thead><tr><th>Pilot</th><th>Wave</th><th>Score</th></tr></thead>
          <tbody>{scores.map((s, i) => (
            <tr key={i}><th scope="row">{s.name}</th><td>{s.wave}</td><td>{nf.format(s.score)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    ) : <p>Finish a run and save your score to claim the first spot on this device.</p>}
  </>;

  return (
    <main className="shell">
      <h1 className="sr-only">Glimmerfront</h1>
      <p id="flight-controls-heading" className="sr-only">Drag or use the arrow keys to steer. Space fires, X uses a nova, P pauses.</p>
      <aside className="left">
        <h2><Orbit /> The mission</h2>
        <p>Fly the Kite through the Hush. Dodge crystal drones, protect your glowing core and face a guardian every fifth wave.</p>
        {controls}
      </aside>
      <section className="cabinet" aria-label="Glimmerfront game">
        <div className="field">
          <canvas
            ref={canvas} width={FIELD_W} height={FIELD_H} tabIndex={mode === 'playing' ? 0 : -1} aria-label="Flight field" aria-describedby="flight-controls-heading"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove}
            onPointerUp={endPointer} onPointerCancel={endPointer} onLostPointerCapture={endPointer}
            onBlur={clearInput}
            onKeyDown={(event) => {
              if (active.current !== 'playing' || !KEYS.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
              event.preventDefault();
              if (event.code === 'KeyP' || event.code === 'Escape') {
                if (!event.repeat) setGameMode('paused');
              } else if (event.code === 'KeyX') {
                if (!event.repeat) nova.current = true;
              } else {
                keys.current.add(event.code);
              }
            }}
          >Glimmerfront uses a canvas to display the flight field.</canvas>

          {mode === 'playing' && <>
            <div className="hud" aria-label="Flight status">
              <div><span>Score</span><strong>{nf.format(hud.score)}</strong></div>
              <div><span>Wave</span><strong>{hud.wave}</strong></div>
              <div><span>Ships</span><strong>{hud.lives}</strong></div>
              <div><span>Chain</span><strong>×{hud.multiplier}</strong></div>
              <i style={{ transform: `scaleX(${hud.timeLeft})` }} />
            </div>
            <div className="wave-card" role="status" aria-atomic="true">
              {hud.interlude && <>
                <span>{isBossWave(hud.wave) ? `Wave ${hud.wave} · Guardian incoming` : 'Entering sector'}</span>
                <strong>{isBossWave(hud.wave) ? BOSS_NAMES[bossFor(hud.wave).kind] : `Wave ${hud.wave}`}</strong>
                {hud.wave === 1 && <p>Drag or use the arrow keys to steer</p>}
              </>}
            </div>
            {hud.bossName && <div className="boss-meter">
              <label htmlFor="boss-health">{hud.bossName}</label>
              <progress id="boss-health" max="100" value={hud.bossHp} />
            </div>}
            <p className="announcement" role="status">{notice}</p>
          </>}
          {mode === 'ready' && <div className="splash">
            <div className="title" aria-hidden="true">Glimmer<span>front</span></div>
            <div className="launch">
              <button className="primary" disabled={noCanvas} onClick={start}>
                <Play fill="currentColor" /> Launch Kite
              </button>
              {noCanvas ? <p role="alert">Canvas 2D is unavailable.</p> :
                <p>{scores.length ? `Best score · ${nf.format(scores[0].score)}` : 'Three ships · Two novas'}</p>}
            </div>
          </div>}
          {(mode === 'paused' || mode === 'over') && (
            <div className="overlay">
              {mode === 'paused' ? <>
                <p className="eyebrow">Wave {hud.wave} · {nf.format(hud.score)} pts</p>
                <h2>Paused</h2>
                <p className="loadout">Spread {hud.spread} · Rapid {hud.rapid} · Echo {hud.echo}<br />Shield {hud.shield ? 'on' : 'off'} · {hud.chain} lumen in chain</p>
                <button className="primary" ref={resumeButton} onClick={resume} onKeyDown={(e) => {
                  if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) resume();
                }}>Resume flight</button>
                <button onClick={() => setGameMode('ready')}>End run</button>
              </> : <>
                <p className="eyebrow">Run complete · Wave {hud.wave}</p>
                <h2>{nf.format(hud.score)} points</h2>
                {!saved && qualifies(scores, hud.score) && (
                  <form onSubmit={saveScore}>
                    <label htmlFor="pilot">Pilot name</label>
                    <input id="pilot" ref={scoreInput} maxLength={NAME_MAX * 2} placeholder="Pilot" value={name} onChange={(e) => setName(e.target.value)} />
                    <button type="submit">Save score</button>
                  </form>
                )}
                {saved && <p role="status">{stored ? 'Score saved on this device.' : 'Score saved for this visit only.'}</p>}
                <button className="primary" ref={restartButton} onClick={start}>Fly again</button>
              </>}
            </div>
          )}
        </div>
        <div className="flight-controls">
          {mode === 'playing' ? <>
            <button className="nova" onPointerDown={(e) => e.preventDefault()} disabled={!hud.alive || hud.novas === 0} onClick={() => {
              nova.current = true;
              canvas.current?.focus({ preventScroll: true });
            }}><Sparkles /> Nova · {hud.novas}</button>
            <button onClick={() => setGameMode('paused')}><Pause /> Pause</button>
          </> : <>
            <button onClick={() => help.current?.showModal()}><BookOpen /> Guide</button>
            <button onClick={() => records.current?.showModal()}><Trophy /> Scores</button>
          </>}
        </div>
      </section>

      <aside className="right">
        {mode === 'playing' || mode === 'paused' ? <>
          <h2><Crosshair /> Systems</h2>
          <div className="equipment">
            <span>Spread {hud.spread}</span><span>Rapid {hud.rapid}</span><span>Echo {hud.echo}</span><span>Shield {hud.shield ? 'On' : 'Off'}</span>
          </div>
          <p>{hud.chain} lumen in chain</p>
        </> : leaderboard}
        {guide}
      </aside>

      <dialog ref={help} aria-label="Flight guide" onClose={() => resumeButton.current?.focus()}>
        <button className="close" onClick={() => help.current?.close()} aria-label="Close guide"><X /></button>
        <h2><Orbit /> The mission</h2>
        <p>Avoid hits to your glowing core. Every fifth wave brings a guardian.</p>
        {controls}{guide}
      </dialog>
      <dialog ref={records} aria-label="High scores" onClose={() => resumeButton.current?.focus()}>
        <button className="close" onClick={() => records.current?.close()} aria-label="Close records"><X /></button>
        {leaderboard}
        {!scores.length && <div className="orbit" aria-hidden="true" />}
      </dialog>
    </main>
  );
}
