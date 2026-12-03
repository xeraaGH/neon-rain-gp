# Neon Rain GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/xeraaGH/neon-rain-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/xeraaGH/neon-rain-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An entry for [Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000) on make.fun.

## The game

A night street circuit in the rain. Three laps around the Petir Loop, five rivals,
and one decision that wins or loses the race: the Gang Pintas, a narrow shortcut
alley that cuts the chicane — faster if you thread it, a spin into the wall if
you clip the puddle halfway down.

One rule, learned in ten seconds: brake early, then trust the grip. The depth
sits in the racing: tuck behind a rival for slipstream, drift the hairpin to
keep your speed, and read the puddles — the wet line is fast until it isn't.

- **Pick your car** on the title screen (mouse or keyboard): KOMET for top
  speed, BADAI for grip, PETIR for launch. Each has its own silhouette and
  handling, and the five rivals are all different too.
- **Corners that reward braking early**: a hairpin, a chicane and a long
  sweeper, each with its own braking point.
- **A field that stays close**: rubber-banding rivals, slipstream boosts, and
  AI that sometimes brakes too late and runs wide.
- **Feel you can see**: drift smoke and skid marks, wall-scrape sparks, speed
  lines, headlight cones in the rain, a countdown that feels like a start.
- **A finish line that means something**: chequered line, lap times, best lap,
  and a full standings board at the end.

## Controls

- ↑ / W accelerate · ↓ / S brake and reverse · ← → / A D steer
- Mouse: pick a car on the title screen, click START
- Enter: start race · R: race again after the finish

## Play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) — no build step, no network, no libraries. Plain canvas
and ES modules.

## Layout

- `game/index.html` — the page; `game/src/main.js` — boot, loop, state machine
- `game/src/track.js` — the Petir Loop, checkpoints, the shortcut alley, puddles
- `game/src/cars.js` — car definitions and driving physics
- `game/src/ai.js` — rival drivers: racing line, rubber banding, mistakes
- `game/src/render.js` — the night city, wet neon track, cars, rain, effects
- `game/src/hud.js` — HUD, menus, minimap, results
- `game/src/input.js` — keyboard + mouse · `game/src/audio.js` — synthesised sound
- `game/src/shots.js` — deterministic screenshot states (`?shot=`)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` and writes the dossier
