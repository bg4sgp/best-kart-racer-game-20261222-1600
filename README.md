# Sunset Slipstream — Coral Coast Kart Cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

A complete pseudo-3D kart racer in plain canvas JavaScript: eight karts on a
starting grid, three laps, item crates, drift mini-turbos, boost pads on the
inside line, and a finish you can cross first. Everything — art, names, music,
sound effects — is original and drawn or synthesised in code; the game ships
no image or audio files and makes no network requests.

## How to play

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Pick a track (Coral Coast at sunset, Pinewood Ridge by day, Neon Harbor at
night) and a difficulty, then start the race.

- **← → / A D** steer (the mouse steers too)
- **↑ / W** accelerate, **↓ / S** brake and reverse
- **SHIFT / X + steer** drift — hold through a bend to charge a blue, then
  orange, mini-turbo; release to fire it
- **SPACE / E** use the item in your slot
- **P / ESC** pause, **R** reset to the track, **M** mute
- Touch works too: hold to accelerate, slide to steer

## The race

You start sixth of eight. The HUD shows your lap, race clock and best lap,
position, the full standings, a live minimap, your item slot, drift charge
and speed. Floating crates hand out items weighted by position, so the back
of the pack draws comebacks and the leader draws defence:

- **Chili Boost** — a peppery burst of speed
- **Bubble Guard** — blocks one hit, then pops
- **Peel Trap** — drop it; the next kart spins exactly once
- **Comet Shell** — homes in on the kart ahead (swerve hard or guard up)
- **Slip Magnet** — stronger slipstream while tucked behind a rival

Boost pads hide on the inside of fast corners, rivals rubber-band and use
items of their own, and going off-road costs real speed. Cross the line
first after three laps for the podium and the cup.

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` modules split
  by job: config, track building, race simulation, rendering, HUD, audio,
  input, seeded RNG)
- `screenshots/` — four renders of the game itself (`?shot=race|grid|drift|finish&seed=7`
  reproduces each scene deterministically)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — a tiny local static server for `game/`

Built for the make.fun kart racer bounty. New here? Start at https://make.fun/r/gxfzhvwe
