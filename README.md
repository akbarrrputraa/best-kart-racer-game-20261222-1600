# best-kart-racer-game-20261222-1600

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/akbarrrputraa/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/akbarrrputraa/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Turbo Tumble GP** — a sunset canyon kart racer in plain JavaScript and canvas,
no libraries and no image or audio assets. Eight karts, three laps of Cinder
Canyon, drift mini-turbos, and item boxes that hand the back of the pack a
comeback: Turbo Peppers, a Bubble Shield, a Slippery Peel and a Homing Comet
that spins the kart ahead exactly once. Entered in the make.fun bounty
[Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too; the game makes no network
requests. To produce the hand-in output the grader reads:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- **Drive** — W A S D or arrow keys; hold the mouse and move to steer.
- **Drift** — hold Shift while steering at speed, release for a mini-turbo;
  hold the drift longer for the big one. The meter above your kart shows the charge.
- **Item** — Space (or the Use item button) after grabbing a glowing `?` box.
  What you draw depends on your position: leaders get defence, the tail gets comebacks.
- **Rocket start** — press the throttle on the last countdown light; too early
  and you bog down in wheelspin.
- **Pause** P · **Restart** R · **Mute** M.

The HUD keeps the lap counter, position, race clock, best lap, item slot,
speedometer and a live minimap on screen at all times, and the results table
at the finish shows every kart's time.

## Layout

- `game/index.html` + `game/src/style.css` — page shell and toolbar.
- `game/src/config.js` — constants, the starting grid, the item table.
- `game/src/track.js` — the Cinder Canyon circuit: curves, hills, scenery, item rows, minimap outline.
- `game/src/race.js` — simulation: countdown, kart physics, drift, AI rivals, items, laps, finish.
- `game/src/render.js` — pseudo-3D road, procedural karts and scenery, HUD and screens.
- `game/src/input.js` / `game/src/audio.js` — keyboard + mouse; synthesized engine and effects.
- `game/src/main.js` — game loop and buttons; `?shot=grid|race|items|finish` stages the screenshot states.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
