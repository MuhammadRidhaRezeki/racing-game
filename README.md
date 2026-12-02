# EMBER CIRCUIT — Sunset Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/MuhammadRidhaRezeki/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/MuhammadRidhaRezeki/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete, original top-down racing game built for make.fun's
[Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000)
bounty. Six cars, three laps, one sunset circuit — drive it in any desktop
browser, offline, from the static files in `game/`.

## The game

- **A track you can recognise from one screenshot**: a Catmull-Rom spline
  circuit with a long start straight, a hairpin, fast top sweepers, an
  S-curve and a tight infield loop, with red/white curbs, a checkered
  start/finish line, grandstands, a lake and trees.
- **A car on it**: pick one of three cars — Comet GT (balanced), Vortex S
  (top speed) or Badger R (grip) — then fight five AI rivals through the
  field from the back of the grid.
- **Lap counter, speed readout, finish line that means something**: live
  position (P1–P6), lap 1–3, speed in km/h, race and best-lap times, a
  minimap, boost pads, and a results table with the full standings when
  the player crosses the line after lap 3.
- **Feel**: drift with the Space handbrake (smoke and skid marks),
  boost-pad chevrons, wall scrapes with sparks, speed streaks at full
  throttle, a 3-2-1-GO light start, and synthesised WebAudio engine,
  skid, beep and fanfare sounds — no audio files, no network requests.
- **Controls**: WASD or Arrow keys to drive, Space to drift, P to pause,
  M to mute, R to restart; mouse clicks the car cards, buttons and menus.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/` — the game: `index.html` plus `src/` modules
  (`config`, `track`, `input`, `audio`, `world`, `render`, `shots`, `main`).
- `screenshots/` — real renders of the game's own code, taken in a browser.
- `main.ts` — the entry program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's library, unchanged.

## License

MIT — see `LICENSE`.
