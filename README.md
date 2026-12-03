# Ember Ridge GP

[![competition](https://make.fun/badge/best-racing-game-20261202-2000/competition.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/nninhao174-cloud/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/nninhao174-cloud/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A racing game for make.fun's **Make the best racing game** bounty
($100, 50 places). Three laps round the Ember Ridge circuit, six cars,
one hairpin that punishes late braking.

## How to play

- **Drive** — WASD / arrow keys, or hold the mouse on the road to steer
- **Accelerate** — W / Up · **Brake / reverse** — S / Down
- **Pick a car** — 1 / 2 / 3 on the title screen, or click a card
- **Pause** — P · **Restart** — R · **Start** — Enter
- Comet is balanced, Falcon is fastest on the straight, Badger grips and
  turns tightest. Corners reward braking early: carry too much speed into
  the hairpin and you slide wide onto the grass.
- Cyan nitro pads sit on the racing line twice a lap — drive over one for
  a 2-second boost. Drafting the car ahead keeps the field close.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

The game is plain static files under `game/` — no build step, no network
request, no library, no audio, no localStorage. It plays offline in a
desktop browser.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the vendored
make.fun library (`vendor/makefun-game.ts`, copied unchanged from the kit).

## Screenshots

`1-play.png` (cover — lap 2, bunched field, nitro boost lit),
`2-title.png` (car select), `3-drift.png` (hairpin, sliding with smoke and
tyre marks), `4-finish.png` (results table, P2). All are real renders of the
game's own code at 1280×800, taken with headless Chrome.
