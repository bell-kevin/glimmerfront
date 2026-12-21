# Glimmerfront

[Play Glimmerfront](https://bell-kevin.github.io/glimmerfront/)

Glimmerfront is an original, endless arcade space shooter for phone, tablet and desktop. Pilot the Kite through waves of Hush drones, collect lumen to build your score multiplier, and challenge a guardian every fifth wave. A run ends when the last ship is lost; the best ten scores stay on your device.

## How to fly

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Steer | Arrow keys or WASD | Drag anywhere in the flight field; movement is relative to where you begin dragging |
| Fire | Automatic by default; hold Space when auto-fire is off | Automatic by default; drag to shoot when auto-fire is off |
| Use a nova | X | Nova button |
| Pause | P or Escape | Pause button |

Launch starts you with three ships and two novas. A nova clears hostile shots, briefly protects the Kite and damages foes on screen. Fly near lumen to attract it: a chain of 20 raises the multiplier, up to ×8, but a hit or three quiet seconds resets it. Pickups add spread (S), faster fire (R), echo wing shots (E), a one-hit shield (D), a nova (N), or an extra ship (+).

Auto-fire and sound are optional and saved locally. The game pauses when you leave the tab and respects your browser's reduced-motion setting. There is no account, install, server or online leaderboard.

## Run locally

Use Node.js 22.18 or later. On Node.js 22, make sure to use the latest patch release.

```sh
npm ci
npm run dev
```

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

The production site is written to `dist/`. It uses relative asset URLs and can be served from a subdirectory. The fixed-step game engine in `src/game/` runs independently of React, the canvas renderer and browser audio.

Copyright (C) 2026 Kevin Bell. Free software under the [GNU Affero General Public License v3.0](LICENSE).
