import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { BOSS_NAMES, bossFor } from './game/boss';
import { addScore, NAME_MAX, parseScores, qualifies } from './game/scores';
import { FIELD_H, FIELD_W, STEP, type Game } from './game/types';
import { createGame, step } from './game/world';
import { isBossWave } from './game/waves';
import { ArcadeAudio } from './ui/audio';
import { PICKUP_NAMES, Renderer } from './ui/render';

type Mode = 'ready' | 'playing' | 'paused' | 'over';
type Drag = { id: number; x: number; y: number; originalX: number; originalY: number; targetX: number; targetY: number };
const SCORE_KEY = 'glimmerfront:scores:v1';
const SOUND_KEY = 'glimmerfront:sound:v1';
const FIRE_KEY = 'glimmerfront:auto-fire:v1';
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
    interlude: g.interlude > 0,
    bossName: g.boss?.name ?? '', bossHp: g.boss ? Math.max(0, g.boss.hp / g.boss.maxHp * 100) : 0,
  };
}

export default function App() {
  const [mode, setMode] = useState<Mode>('ready');
  const [hud, setHud] = useState(() => summary(createGame(1)));
  const [scores, setScores] = useState(() => parseScores(readStorage(SCORE_KEY)));
  const [sound, setSound] = useState(() => readStorage(SOUND_KEY) === 'on');
  const [auto, setAuto] = useState(() => readStorage(FIRE_KEY) !== 'off');
  const [saved, setSaved] = useState(false);
  const [stored, setStored] = useState(true);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [noCanvas, setNoCanvas] = useState(false);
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
  const settings = useRef({ sound, auto });
  const banner = useRef('');

  const clearInput = () => { keys.current.clear(); drag.current = null; nova.current = false; };

  function setGameMode(next: Mode) {
    active.current = next;
    if (next !== 'playing') clearInput();
    setMode(next);
  }

  function start() {
    game.current = createGame(Math.floor(Math.random() * 0x1_0000_0000));
    clearInput();
    setHud(summary(game.current));
    banner.current = '';
    setNotice('Wave 1');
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
  }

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
      if (currentMode === 'playing') {
        elapsed += dt;
        const pressed = keys.current;
        const isDown = (a: string, b: string) => Number(pressed.has(a) || pressed.has(b));
        while (elapsed >= STEP) {
          const pointer = drag.current;
          step(current, {
            moveX: isDown('ArrowRight', 'KeyD') - isDown('ArrowLeft', 'KeyA'),
            moveY: isDown('ArrowDown', 'KeyS') - isDown('ArrowUp', 'KeyW'),
            targetX: pointer?.targetX ?? null,
            targetY: pointer?.targetY ?? null,
            fire: settings.current.auto || pointer !== null || pressed.has('Space'),
            nova: nova.current,
          });
          nova.current = false;
          renderer.effects(current.events, STEP, motion.matches);
          if (settings.current.sound) audio.current?.play(current.events);
          for (const e of current.events) {
            if (e.type === 'waveStart') banner.current = `Wave ${e.wave}`;
            if (e.type === 'pickup') banner.current = PICKUP_NAMES[e.kind];
            if (e.type === 'bossWarning') banner.current = `Incoming: ${e.name}`;
            if (e.type === 'bossDown') banner.current = `${e.name} defeated`;
            if (e.type === 'extraLife') banner.current = 'Extra life';
            if (e.type === 'playerHit') banner.current = current.lives ? `Ship lost. ${current.lives} remaining.` : 'Last ship lost';
          }
          if (banner.current) {
            setNotice(banner.current);
            banner.current = '';
          }
          elapsed -= STEP;
          if (current.status === 'over') {
            clearInput();
            active.current = 'over';
            setMode('over');
            setHud(summary(current));
            setNotice('Run complete');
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
      if (needsDraw || changedMode || currentMode === 'playing') {
        renderer.draw(current, motion.matches);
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
    if (mode === 'paused') resumeButton.current?.focus();
    if (mode === 'over') (scoreInput.current ?? restartButton.current)?.focus();
  }, [mode]);

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (active.current !== 'playing' || event.button !== 0 || drag.current || !game.current) return;
    const { x, y } = game.current.player;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, originalX: x, originalY: y, targetX: x, targetY: y };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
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

  return (
    <main className="shell">
      <section className="intro">
        <p className="eyebrow"><span className="dot" /> Free browser arcade</p>
        <h1>Glimmerfront<span>.</span></h1>
        <p>You fly the Kite, the last ship in a quiet stretch of space. Break through the Hush, gather its lumen and see how long your light holds.</p>
        <h2 id="flight-controls-heading">Flight controls</h2>
        <ul>
          <li>Drag anywhere in the field to steer without covering your ship.</li>
          <li><kbd>WASD</kbd> or <kbd>↑ ↓ ← →</kbd> to move. With auto-fire off, hold <kbd>Space</kbd> or drag to shoot.</li>
          <li><kbd>X</kbd> clears hostile shots with a nova. <kbd>P</kbd> or <kbd>Esc</kbd> pauses.</li>
        </ul>
        <div className="settings">
          <button type="button" aria-pressed={auto} onClick={() => {
            settings.current.auto = !auto;
            writeStorage(FIRE_KEY, auto ? 'off' : 'on'); setAuto(!auto);
            if (mode === 'playing') canvas.current?.focus();
          }}>Auto-fire: {auto ? 'On' : 'Off'}</button>
          <button type="button" aria-pressed={sound} onClick={() => {
            settings.current.sound = !sound;
            if (!sound) audio.current?.enable();
            writeStorage(SOUND_KEY, sound ? 'off' : 'on'); setSound(!sound);
            if (mode === 'playing') canvas.current?.focus();
          }}>Sound: {sound ? 'On' : 'Off'}</button>
        </div>
      </section>

      <section className="cabinet" aria-label="Glimmerfront game">
        <div className="hud" aria-label="Flight status">
          <div><span>Score</span><strong>{nf.format(hud.score)}</strong></div>
          <div><span>Wave</span><strong>{hud.wave}</strong></div>
          <div><span>Ships</span><strong>{hud.lives}</strong></div>
          <div><span>Chain</span><strong>×{hud.multiplier}</strong></div>
        </div>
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
          {mode === 'playing' && hud.interlude && (
            <div className="wave-card" aria-hidden="true">
              <span>{isBossWave(hud.wave) ? 'Guardian incoming' : 'Entering sector'}</span>
              <strong>{isBossWave(hud.wave) ? BOSS_NAMES[bossFor(hud.wave).kind] : `Wave ${hud.wave}`}</strong>
            </div>
          )}
          {mode === 'playing' && hud.bossName && <div className="boss-meter">
            <label htmlFor="boss-health">{hud.bossName}</label>
            <progress id="boss-health" max="100" value={hud.bossHp} />
          </div>}
          {mode !== 'playing' && (
            <div className={mode === 'ready' ? 'overlay ready' : 'overlay'}>
              <div className="dialog">
                {mode === 'ready' && <>
                  <div className="orbit" aria-hidden="true" />
                  <h2>Take flight</h2>
                  <p>Three ships. Two novas. One shot at the record.</p>
                  <button className="primary" type="button" disabled={noCanvas} onClick={start}>Launch Kite</button>
                  {noCanvas && <p role="alert">Canvas 2D isn’t available in this browser.</p>}
                </>}
                {mode === 'paused' && <>
                  <p className="eyebrow">Flight hold</p>
                  <h2>Paused</h2>
                  <button className="primary" type="button" ref={resumeButton} onClick={resume} onKeyDown={(e) => {
                    if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) resume();
                  }}>Resume flight</button>
                </>}
                {mode === 'over' && <>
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
                  <button className="primary" type="button" ref={restartButton} onClick={start}>Fly again</button>
                </>}
              </div>
            </div>
          )}
        </div>
        <div className="flight-controls">
          <button type="button" disabled={mode !== 'playing' || hud.novas === 0} onClick={() => {
            nova.current = true;
            canvas.current?.focus({ preventScroll: true });
          }}>Nova · {hud.novas}</button>
          <button type="button" disabled={mode === 'ready' || mode === 'over'} onClick={() => {
            if (active.current === 'paused') resume();
            else setGameMode('paused');
          }}>{mode === 'paused' ? 'Resume' : 'Pause'}</button>
        </div>
        <div className="equipment" aria-label="Equipment">
          <span>Spread {hud.spread}</span><span>Rapid {hud.rapid}</span><span>Echo {hud.echo}</span><span>Shield {hud.shield ? 'On' : 'Off'}</span>
        </div>
        <p className="announcement" role="status">{notice}</p>
      </section>

      <section className="scores" aria-labelledby="score-heading">
        <p className="eyebrow">This device</p>
        <h2 id="score-heading">Flight records</h2>
        {scores.length ? (
          <table>
            <caption className="sr-only">Ten best local runs</caption>
            <thead><tr><th>Rank</th><th>Pilot</th><th>Score</th><th>Wave</th></tr></thead>
            <tbody>{scores.map((s, i) => (
              <tr key={i}><td>{i + 1}</td><th scope="row">{s.name}</th><td>{nf.format(s.score)}</td><td>{s.wave}</td></tr>
            ))}</tbody>
          </table>
        ) : <p>No scores yet. Finish a run to claim the top spot.</p>}
        <p className="note">A guardian arrives every fifth wave. Collect 20 lumen in a chain for a multiplier boost, up to ×8.</p>
        <h2>Supply drops</h2>
        <dl className="drops">
          <dt>S</dt><dd>Spread shot</dd><dt>R</dt><dd>Rapid fire</dd>
          <dt>E</dt><dd>Echo wing</dd><dt>D</dt><dd>Shield</dd>
          <dt>N</dt><dd>Nova</dd><dt>+</dt><dd>Extra ship</dd>
        </dl>
        <a className="source" href="https://github.com/bell-kevin/glimmerfront">Source code · AGPL v3</a>
      </section>
    </main>
  );
}
