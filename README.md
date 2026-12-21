# Glimmerfront

[Play Glimmerfront](https://bell-kevin.github.io/glimmerfront/) on a phone, tablet or desktop.

Fly the Kite through waves of crystal drones. Protect its bright white core, catch gold lumen and face a guardian every fifth wave. Hollow Bloom fires spirals, Tidecutter sweeps the field with beams and Twin Heart sends out a brood of motes. Beat all three and they return stronger.

## How to fly

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Steer | Arrows or WASD | Drag anywhere on the field. The Kite moves relative to where you start the drag. |
| Fire | Automatic by default. Hold Space for manual fire. | Drag to fire even with auto-fire off. |
| Nova | X | Press Nova or tap the field with a second finger while steering. |
| Pause or resume | P or Escape | Press Pause or Resume flight. |

You start with three ships and two novas. A nova clears hostile shots, briefly protects the Kite and damages foes on screen. Fly near lumen to attract it. Every 20 lumen in a chain raises the multiplier, up to ×8. Losing a ship or going three seconds without lumen resets it.

| Pickup | Effect |
| --- | --- |
| S | Spread your shots across more lanes |
| R | Fire faster |
| E | Add a pair of echo cannons |
| D | Block one hit with a shield |
| N | Recharge a nova |
| + | Gain an extra ship |

Open **Guide** before launch or while paused to switch sound or auto-fire on or off. Leaving the tab pauses the game. The browser's reduced-motion setting disables star movement, hit flashes and explosion pulses.

After a run, enter a pilot name and choose **Save score** to keep a qualifying score. The ten highest saved scores and your settings stay in this browser. When local storage is blocked, scores last only until the page closes or reloads.

## Run locally

Use a current Node.js 22 release (22.18 or later) or Node.js 24.

```sh
npm ci
npm run dev
```

## Verify and deploy

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

The fixed-step engine in `src/game/` runs independently of React, Canvas 2D and Web Audio. Vite writes a static site with relative asset paths to `dist/`.

For a fork, set **Settings → Pages → Source** to **GitHub Actions**. The Pages workflow checks and builds the game on pushes to `main` before deploying `dist/`.

Copyright (C) 2026 Kevin Bell. Free software under the [GNU Affero General Public License v3.0](LICENSE).
