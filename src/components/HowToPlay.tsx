import { Panel } from './ui.tsx';
import { PICKUP } from '../render/palette.ts';
import type { PickupKind } from '../game/types.ts';

const POWERS: [PickupKind, string][] = [
  ['spread', 'More streams of fire, up to five.'],
  ['rapid', 'Fire faster, three steps.'],
  ['echo', 'A pair of echo drones fire beside you. Two pairs at most.'],
  ['shield', 'Takes one hit for you.'],
  ['nova', 'One more nova, up to five.'],
  ['life', 'An extra ship.'],
];

function Badge({ kind }: { kind: PickupKind }) {
  const info = PICKUP[kind];
  const mark = info.label || (kind === 'shield' ? '◇' : '▲');
  return (
    <span
      className="inline-grid h-7 w-7 shrink-0 place-items-center rounded-md border-2 bg-[#080c1e] text-sm font-extrabold"
      style={{ borderColor: info.color, color: info.color }}
      aria-hidden="true"
    >
      {mark}
    </span>
  );
}

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Panel title="How to play" onClose={onClose} wide>
      <div className="space-y-4 text-slate-200">
        <p>
          The Hush, a swarm of crystal drones, are dimming the Glimmerfront. Fly the Kite, clear each wave, and beat the
          guardian that arrives every fifth wave.
        </p>

        <section>
          <h3 className="h3">Moving and firing</h3>
          <ul className="list">
            <li>
              <b>Phone or tablet:</b> drag anywhere on the screen. The Kite moves as your finger moves, so your finger
              never hides it. It fires on its own.
            </li>
            <li>
              <b>Keyboard:</b> arrow keys or WASD to move. Fire is automatic; turn auto-fire off in Settings to fire with
              Space or Z.
            </li>
            <li>
              <b>Game pad:</b> stick or d-pad to move, A to fire, B or X for a nova, Start to pause.
            </li>
            <li>Only the Kite's glowing gold core can be hit. Its wings can brush past shots.</li>
          </ul>
        </section>

        <section>
          <h3 className="h3">Nova</h3>
          <p>
            Tap the star button, or press X or Shift. A nova turns every enemy shot on screen into gems and hurts every
            drone. You start with two, and a lost ship always leaves you at least two.
          </p>
        </section>

        <section>
          <h3 className="h3">Lumen and the multiplier</h3>
          <p>
            Drones leave gold lumen gems. Fly near them to collect. Every 20 in a row raises your multiplier, up to x8. It
            drops back to x1 after 3 seconds without a gem, or when you are hit. An extra ship comes at 40,000 points and
            every 60,000 after that.
          </p>
        </section>

        <section>
          <h3 className="h3">Power-ups</h3>
          <ul className="space-y-2">
            {POWERS.map(([kind, text]) => (
              <li key={kind} className="flex items-start gap-3">
                <Badge kind={kind} />
                <span>
                  <b>{PICKUP[kind].name}:</b> {text}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2">A hit costs one level of spread, rapid fire and echo drones. Spare power-ups are worth points.</p>
        </section>

        <section>
          <h3 className="h3">Read the warnings</h3>
          <ul className="list">
            <li>Lancers show a dashed line before they dash down it.</li>
            <li>The Tidecutter's beams flicker in place before they fire.</li>
            <li>Warm colours (pink, orange, violet) are enemy shots. Cool blue and green are yours.</li>
          </ul>
        </section>
      </div>
    </Panel>
  );
}
