# Skylantern — Dawn Ring Run: 8 gold rings, gusting crosswind, stall warning and a graded runway landing over a dawn archipelago

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/muhammadthofikurrohman-cyber/skylantern-best-flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/muhammadthofikurrohman-cyber/skylantern-best-flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Entered in the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).

A cover-first flight game for the make.fun "best flight game" bounty.
Fly a hand-built prop plane over a procedural dawn island, thread 8 gold
rings in order, then land on the strip before the fuel runs dry.

- **Tech**: WebGL2 world (volcano island, patchwork farm fields, sailboats,
  striped hot-air balloons, bird flocks, village with lit windows,
  lighthouse, turquoise sea with sun glitter, dawn clouds and fog — all
  procedural, vertex-coloured) + Canvas2D instruments (speed and
  altitude tapes, heading compass, live wind chip, throttle/fuel bars,
  course minimap).
  No libraries, no network requests, no build step: static files in `game/`.
- **Flight model**: angular-rate inertia with aerodynamic damping, engine
  spool lag, induced drag in the bank, adverse yaw, a gusting dawn
  crosswind with altitude gradient (crab the ring approaches and the
  landing; live wind readout in knots), throttle discipline,
  banked turns, rudder, stall warning with sink, fuel burn that rises with
  throttle, sequential ring detection by plane-crossing (with a spark
  burst and score popup), and a judged landing (strip, sink rate, speed,
  wings level, alignment). Crash, ditch and rough-field outcomes differ.
- **Cameras**: chase (smoothed while playing) and cockpit (`C`), title
  attract flight on autopilot.
- **Controls**: arrows pitch/bank (stick-style), `A`/`D` rudder, `W`/`S`
  throttle, mouse drag steers, `R` restart, `P` pause, `M` mute,
  `-`/`+` volume, `H` help.
- **Sound**: procedural WebAudio engine, wind, ring chimes, touchdown thud.
- **Deterministic shots**: `?shot=cover|rings|cockpit|landing` renders a
  fixed autopilot preset frame; `shots.json` lists the screenshot set.
  Extra audit presets: `?shot=ringpass` and `?shot=result`.
- **Audit**: `node test-audit.mjs` flies the 8-point technical audit
  headlessly against the real physics (also `?audit=1` in the browser).

Run locally: `node serve.ts`, then open http://localhost:8080.
Hand in locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

Honest limits: arcade flight model (no torque/gyro effects), flat-shaded
low-poly art, one course, no multiplayer. Screenshots are real renders of
this code taken from the deterministic presets.
