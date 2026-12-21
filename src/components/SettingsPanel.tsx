import { Panel } from './ui.tsx';
import { TOUCH_SPEEDS, type Settings } from '../lib/settings.ts';

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-white/5 px-4 py-3">
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-slate-400">{hint}</span>}
      </span>
      <input type="checkbox" className="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function SettingsPanel({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
}) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  return (
    <Panel title="Settings" onClose={onClose}>
      <div className="space-y-2 text-slate-100">
        <Toggle label="Music" value={settings.music} onChange={(v) => set('music', v)} />
        <Toggle label="Sound effects" value={settings.sounds} onChange={(v) => set('sounds', v)} />
        <Toggle
          label="Auto-fire"
          hint="When off, hold Space, Z or A to fire. Touch always fires while you drag."
          value={settings.autoFire}
          onChange={(v) => set('autoFire', v)}
        />
        <Toggle label="Screen shake" value={settings.shake} onChange={(v) => set('shake', v)} />
        <Toggle label="Bright flashes" hint="Nova, big explosions and hits" value={settings.flashes} onChange={(v) => set('flashes', v)} />
        <Toggle label="Vibration" hint="On phones that support it" value={settings.vibration} onChange={(v) => set('vibration', v)} />
        <fieldset className="rounded-xl bg-white/5 px-4 py-3">
          <legend className="sr-only">Touch speed</legend>
          <span className="block font-semibold">Touch speed</span>
          <span className="block text-sm text-slate-400">How far the Kite moves for each bit of finger movement.</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {TOUCH_SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={settings.touchSpeed === s}
                className={`chip ${settings.touchSpeed === s ? 'chip-on' : ''}`}
                onClick={() => set('touchSpeed', s)}
              >
                {s}x
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </Panel>
  );
}
