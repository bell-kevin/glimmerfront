import { useCallback, useEffect, useRef, useState } from 'react';
import { HelpCircle, Home, Pause, Play, RotateCcw, Settings as Gear, Trophy } from 'lucide-react';
import { Sound } from './audio/sound.ts';
import { HighScoreTable } from './components/HighScoreTable.tsx';
import { HowToPlay } from './components/HowToPlay.tsx';
import { SettingsPanel } from './components/SettingsPanel.tsx';
import { Button, Panel } from './components/ui.tsx';
import { randomSeed } from './game/rng.ts';
import { addScore, qualifies, type ScoreEntry } from './game/scores.ts';
import { STEP, type Game, type GameEvent } from './game/types.ts';
import { isBossWave } from './game/waves.ts';
import { createGame, step } from './game/world.ts';
import { Controls } from './input/controls.ts';
import { loadLastName, loadScores, saveLastName, saveScores } from './lib/highscores.ts';
import { loadSettings, prefersReducedMotion, saveSettings, type Settings } from './lib/settings.ts';
import { Effects } from './render/effects.ts';
import { Renderer, type FieldRect } from './render/renderer.ts';

type Screen = 'title' | 'playing' | 'paused' | 'over';
type Dialog = null | 'howto' | 'scores' | 'settings';

const REPO = 'https://github.com/bell-kevin/glimmerfront';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<Controls | null>(null);
  const soundRef = useRef<Sound>(new Sound());
  const fxRef = useRef<Effects>(new Effects({ shake: true, flashes: true, calm: false }));
  const gameRef = useRef<Game | null>(null);

  const [screen, setScreen] = useState<Screen>('title');
  const screenRef = useRef<Screen>('title');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const settingsRef = useRef(settings);
  const [field, setField] = useState<FieldRect>({ left: 0, top: 0, width: 360, height: 640, scale: 1 });
  const [scores, setScores] = useState<ScoreEntry[]>(loadScores);
  const scoresRef = useRef(scores);
  const [touch, setTouch] = useState(() => window.matchMedia?.('(pointer: coarse)').matches === true);
  const [result, setResult] = useState<{ score: number; wave: number; kills: number } | null>(null);
  const [rank, setRank] = useState(-1);
  const [saved, setSaved] = useState(false);
  const [name, setName] = useState(loadLastName);

  const go = useCallback((s: Screen) => {
    screenRef.current = s;
    setScreen(s);
    if (controlsRef.current) controlsRef.current.enabled = s === 'playing';
  }, []);

  // Keep the sound, effects and controls in step with the settings.
  useEffect(() => {
    settingsRef.current = settings;
    saveSettings(settings);
    fxRef.current.opts = { shake: settings.shake, flashes: settings.flashes, calm: prefersReducedMotion() };
    soundRef.current.setMusic(settings.music);
    soundRef.current.setSounds(settings.sounds);
    if (controlsRef.current) {
      controlsRef.current.autoFire = settings.autoFire;
      controlsRef.current.touchSpeed = settings.touchSpeed;
    }
  }, [settings]);

  useEffect(() => {
    scoresRef.current = scores;
  }, [scores]);

  const pause = useCallback(() => {
    if (screenRef.current !== 'playing') return;
    controlsRef.current?.clear();
    soundRef.current.suspend();
    go('paused');
  }, [go]);

  const resume = useCallback(() => {
    setDialog(null);
    controlsRef.current?.clear();
    soundRef.current.unlock();
    soundRef.current.resume();
    (document.activeElement as HTMLElement | null)?.blur();
    go('playing');
  }, [go]);

  const start = useCallback(() => {
    const sound = soundRef.current;
    sound.unlock();
    sound.resume();
    sound.ui();
    gameRef.current = createGame(randomSeed());
    fxRef.current.reset();
    fxRef.current.banner('Wave 1', 'Hold the Glimmerfront', 2);
    sound.waveStart();
    controlsRef.current?.clear();
    setDialog(null);
    setResult(null);
    setRank(-1);
    setSaved(false);
    (document.activeElement as HTMLElement | null)?.blur();
    go('playing');
  }, [go]);

  const toTitle = useCallback(() => {
    gameRef.current = null;
    fxRef.current.reset();
    setDialog(null);
    soundRef.current.unlock();
    soundRef.current.resume();
    go('title');
  }, [go]);

  // The canvas, the controls and the main loop.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const stage = stageRef.current!;
    const renderer = new Renderer(canvas);
    const controls = new Controls(stage, () => renderer.field);
    controlsRef.current = controls;
    controls.enabled = screenRef.current === 'playing';
    controls.autoFire = settingsRef.current.autoFire;
    controls.touchSpeed = settingsRef.current.touchSpeed;
    controls.onPause = () => {
      if (screenRef.current === 'playing') pause();
      else if (screenRef.current === 'paused') resume();
    };

    // Lets automated checks reach the running game during development.
    if (import.meta.env.DEV) (window as unknown as { glimmer: unknown }).glimmer = { gameRef, fx: fxRef.current };

    const fit = () => {
      const r = stage.getBoundingClientRect();
      setField({ ...renderer.resize(r.width, r.height, window.devicePixelRatio || 1) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);

    const onVisibility = () => {
      if (document.hidden) {
        if (screenRef.current === 'playing') pause();
        else soundRef.current.suspend();
      } else if (screenRef.current !== 'paused') {
        soundRef.current.resume();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const markTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setTouch(true);
    };
    window.addEventListener('pointerdown', markTouch);

    const sound = soundRef.current;
    const fx = fxRef.current;
    const vibrate = (ms: number) => {
      if (settingsRef.current.vibration && 'vibrate' in navigator) navigator.vibrate(ms);
    };
    const handle = (events: GameEvent[], game: Game) => {
      fx.handle(events, game);
      for (const e of events) {
        switch (e.type) {
          case 'shoot':
            sound.shoot();
            break;
          case 'enemyShot':
            sound.enemyShot();
            break;
          case 'hit':
            sound.hit();
            break;
          case 'explode':
            if (e.kind !== 'boss' && e.kind !== 'player') sound.explode(e.size);
            break;
          case 'bossDown':
            sound.bigBoom();
            vibrate(200);
            break;
          case 'gem':
            sound.gem(game.multiplier);
            break;
          case 'pickup':
            sound.pickup();
            break;
          case 'shieldBreak':
            sound.shieldBreak();
            vibrate(60);
            break;
          case 'playerHit':
            sound.playerHit();
            vibrate(180);
            break;
          case 'nova':
            sound.nova();
            vibrate(50);
            break;
          case 'extraLife':
            sound.extraLife();
            break;
          case 'waveStart':
            if (!e.boss) sound.waveStart();
            break;
          case 'bossWarning':
            sound.bossWarning();
            break;
          case 'beamWarn':
            sound.beamWarn();
            break;
          case 'gameOver':
            sound.gameOver();
            break;
          default:
            break;
        }
      }
    };

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const game = gameRef.current;
      const mode = screenRef.current;

      if (mode === 'playing' && game) {
        acc += dt;
        let steps = 0;
        while (acc >= STEP && steps < 6) {
          step(game, controls.read(game));
          handle(game.events, game);
          acc -= STEP;
          steps++;
        }
        if (steps >= 6) acc = 0;
        const guardian = game.boss !== null || (isBossWave(game.wave) && game.interlude > 0);
        sound.play(guardian ? 'guardian' : 'field');
        if (game.status === 'over') {
          sound.play(null);
          setResult({ score: game.score, wave: game.wave, kills: game.kills });
          go('over');
        }
      } else {
        acc = 0;
        if (mode === 'paused') controls.pollPad();
        if (mode === 'title') sound.play('title');
      }

      if (mode !== 'paused') fx.update(dt);
      const best = scoresRef.current[0]?.score ?? 0;
      renderer.draw(mode === 'title' ? null : game, fx, mode === 'paused' ? 0 : dt, { hiScore: best, hud: true });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', markTouch);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [go, pause, resume]);

  // Escape or P also resumes from the pause menu.
  useEffect(() => {
    if (screen !== 'paused' || dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyP') {
        e.preventDefault();
        resume();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, dialog, resume]);

  const canSave = result !== null && qualifies(scores, result.score) && !saved;

  const saveRun = () => {
    if (!result) return;
    const entry: ScoreEntry = { name, score: result.score, wave: result.wave, date: new Date().toISOString() };
    const next = addScore(scores, entry);
    setScores(next.table);
    saveScores(next.table);
    saveLastName(name);
    setRank(next.rank);
    setSaved(true);
    soundRef.current.ui();
  };

  const fieldStyle = { left: field.left, top: field.top, width: field.width, height: field.height };
  const novaSize = Math.round(Math.max(52, Math.min(72, field.width * 0.17)));

  return (
    <div className="app">
      <div ref={stageRef} className="stage">
        <canvas ref={canvasRef} className="block h-full w-full" aria-label="Glimmerfront playfield" role="img" />
      </div>

      {screen === 'playing' && (
        <div className="pointer-events-none absolute" style={fieldStyle}>
          <button type="button" className="hud-btn pointer-events-auto absolute right-1 top-1 h-11 w-11" onClick={pause} aria-label="Pause">
            <Pause size={20} aria-hidden="true" />
          </button>
          {touch && (
            <button
              type="button"
              className="hud-btn nova-btn pointer-events-auto absolute bottom-3 right-3"
              aria-label="Nova"
              style={{ width: novaSize, height: novaSize }}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                controlsRef.current?.queueNova();
              }}
              onClick={(e) => {
                // Keyboard users: Enter or Space on the focused button.
                if (e.detail === 0) controlsRef.current?.queueNova();
              }}
            >
              <svg viewBox="-10 -10 20 20" width="60%" height="60%" aria-hidden="true">
                <path d="M0 -9 L2.5 -2.5 L9 0 L2.5 2.5 L0 9 L-2.5 2.5 L-9 0 L-2.5 -2.5 Z" fill="currentColor" />
              </svg>
            </button>
          )}
        </div>
      )}

      {screen === 'title' && !dialog && (
        <div className="overlay">
          <div className="w-full max-w-md text-center">
            <KiteMark />
            <h1 className="logo">Glimmerfront</h1>
            <p className="mt-2 text-slate-300">An arcade shooter. Hold the light against the Hush.</p>
            <div className="mt-7 flex flex-col gap-3">
              <Button primary onClick={start}>
                <Play size={20} aria-hidden="true" /> Play
              </Button>
              <div className="flex flex-col gap-3">
                <Button onClick={() => setDialog('howto')}>
                  <HelpCircle size={18} aria-hidden="true" /> How to play
                </Button>
                <Button onClick={() => setDialog('scores')}>
                  <Trophy size={18} aria-hidden="true" /> Scores
                </Button>
                <Button onClick={() => setDialog('settings')}>
                  <Gear size={18} aria-hidden="true" /> Settings
                </Button>
              </div>
            </div>
            <p className="mt-6 text-sm text-slate-400">
              {touch ? 'Drag anywhere to fly. The Kite fires on its own.' : 'Arrows or WASD to fly, X for a nova, P to pause.'}
            </p>
            <p className="mt-3 text-xs text-slate-500">
              Free and open source.{' '}
              <a className="underline hover:text-slate-300" href={REPO}>
                Source code
              </a>
            </p>
          </div>
        </div>
      )}

      {screen === 'paused' && !dialog && (
        <Panel title="Paused" onClose={resume}>
          <div className="flex flex-col gap-3">
            <Button primary onClick={resume}>
              <Play size={20} aria-hidden="true" /> Resume
            </Button>
            <Button onClick={() => setDialog('howto')}>
              <HelpCircle size={18} aria-hidden="true" /> How to play
            </Button>
            <Button onClick={() => setDialog('settings')}>
              <Gear size={18} aria-hidden="true" /> Settings
            </Button>
            <Button onClick={start}>
              <RotateCcw size={18} aria-hidden="true" /> Start over
            </Button>
            <Button onClick={toTitle}>
              <Home size={18} aria-hidden="true" /> Quit to title
            </Button>
          </div>
        </Panel>
      )}

      {screen === 'over' && result && !dialog && (
        <Panel title="The light fades" wide>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="col-span-2">
              <Stat label="Score" value={result.score.toLocaleString('en-US')} big />
            </div>
            <Stat label="Wave reached" value={String(result.wave)} />
            <Stat label="Drones" value={result.kills.toLocaleString('en-US')} />
          </div>
          {canSave ? (
            <form
              className="mt-5"
              onSubmit={(e) => {
                e.preventDefault();
                saveRun();
              }}
            >
              <label className="block font-semibold text-amber-100" htmlFor="pilot-name">
                A new high score! Your name for the table:
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  id="pilot-name"
                  className="text-input min-w-0 flex-1 basis-40"
                  value={name}
                  maxLength={12}
                  autoComplete="nickname"
                  placeholder="Pilot"
                  onChange={(e) => setName(e.target.value)}
                />
                <button type="submit" className="btn btn-primary">
                  Save
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-5">
              <h3 className="h3">High scores</h3>
              <HighScoreTable table={scores} highlight={rank} />
            </div>
          )}
          <div className="mt-5 grid grid-cols-1 gap-3 min-[26rem]:grid-cols-2">
            <Button primary onClick={start}>
              <RotateCcw size={18} aria-hidden="true" /> Play again
            </Button>
            <Button onClick={toTitle}>
              <Home size={18} aria-hidden="true" /> Title
            </Button>
          </div>
        </Panel>
      )}

      {dialog === 'howto' && <HowToPlay onClose={() => setDialog(null)} />}
      {dialog === 'scores' && (
        <Panel title="High scores" onClose={() => setDialog(null)}>
          <HighScoreTable table={scores} />
          <p className="mt-3 text-sm text-slate-400">Scores are kept on this device only.</p>
        </Panel>
      )}
      {dialog === 'settings' && <SettingsPanel settings={settings} onChange={setSettings} onClose={() => setDialog(null)} />}
    </div>
  );
}

function Stat({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="rounded-xl bg-white/5 px-2 py-3">
      <div className="text-xs uppercase tracking-wider text-slate-400">{label}</div>
      <div className={`mt-1 font-extrabold tabular-nums ${big ? 'text-3xl text-amber-100' : 'text-xl text-white'}`}>{value}</div>
    </div>
  );
}

function KiteMark() {
  return (
    <svg viewBox="-24 -26 48 44" className="mx-auto mb-2 h-16 w-16 drop-shadow-[0_0_14px_rgba(111,227,255,0.8)]" aria-hidden="true">
      <path d="M0 -22 L6 -5 L19 8 L16 12 L5 6 L0 12 L-5 6 L-16 12 L-19 8 L-6 -5 Z" fill="#e9fbff" stroke="#6fe3ff" strokeWidth="1.6" />
      <circle cx="0" cy="0" r="3.4" fill="#ffd36b" />
    </svg>
  );
}
