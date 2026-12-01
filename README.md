# Ember Isle — Survive the Night

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/alucardjajang-droid/survival-game-20261130-v5/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/alucardjajang-droid/survival-game-20261130-v5/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A 2D canvas survival game built for the [make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200). You wake alone on a small island: gather wood, stone and berries by day, build a campfire and a shelter, eat to stay alive — and when night falls, the wolves come out. Explore the island for iron, flint and hardwood, forge a better axe, raise a sturdier shelter, and grow your own food. V3 restyles the whole island in a warm, cozy dusk-farm look: soft-shaded 2.5D sprites, dirt paths, fenced garden plots, rain, lamp-lit nights, and a parchment-and-wood HUD with a tool hotbar and a day-and-clock panel. V4 re-renders every sprite as original 3D-flat art in the reference's style: a winding river with a footbridge, a windmill on the rise, a tilted top-down 2.5D view with y-sorted depth, and a soft blur at the top and bottom of the screen. V5 adds torch crafting and a second threat: from the second night a bear prowls the dark — bigger, slower, tougher (4 HP, twice a wolf's bite) and unafraid of fire — and every night after the first sends one more wolf, faster after dark.

## How to play

- **WASD / arrow keys** — move
- **E or mouse click** — gather: chop trees, mine rocks, pick berries; plant and harvest in your garden
- **Click near a wolf** — swing your axe
- **1** — build a campfire (5 wood + 3 stone). Wolves keep their distance from its light, and it warms you at night.
- **2** — build a shelter (10 wood + 5 stone). Press **E** beside it at night to sleep till dawn and heal.
- **3** — eat berries (+25 hunger)
- **4** — forge a better axe at a campfire
- **5** — upgrade a shelter (stand beside it)
- **6** — till a garden plot (4 wood), then **E** to plant a berry and **E** again to harvest when ripe
- **7** — light a torch at a campfire (1 wood + 1 flint). A lit torch holds wolves 150 steps off while it burns (~90 s); you can carry up to 3.
- **P** — pause, **R** — restart after game over

Survive as many days as you can. Hunger drains constantly; starving drains health. Eating, daylight and campfire warmth restore you. Each dawn survived is +100 score, each wolf driven off +25.

## Upgrade materials — found by exploring

Upgrades are never bought with plain wood and stone. The island hides three materials, each in its own place:

- **Iron ore** — rust-veined boulders on the rocky north-west ridge.
- **Flint** — pale shards half-buried in the sand along the beach.
- **Hardwood** — golden-crowned ancient trees deep in the outer forest.

### Axe tiers (forge at a campfire, key 4)

- **Stone Axe** — you start with it: 1 damage, gathers 1x.
- **Iron Axe** — 3 iron, 2 flint, 4 wood: 2 damage, gathers 1.5x as fast.
- **Ember Axe** — 5 iron, 3 flint, 2 hardwood, 6 wood: 3 damage, gathers 2x as fast, and it glows.

### Shelter tiers (upgrade beside it, key 5)

- **Lean-to** — sleep heals +30 HP.
- **Cabin** — 4 iron, 2 hardwood, 8 wood, 4 stone: sleep heals +55 HP and wolves keep 120 steps away at night.
- **Fortified Lodge** — 6 iron, 4 hardwood, 12 wood, 6 stone: sleep heals +80 HP and wolves keep 200 steps away.

## Farming

Till a garden plot with **6** (4 wood) on dry ground, plant a berry with **E**, and watch it grow through seed, sprout and bush stages over a day and a night. A ripe plot yields **4 berries** when harvested with **E**, and can be planted again — a garden that feeds you for as long as you tend it.

## The game

- A living island: day/night cycle with amber dawns and violet dusks, drifting clouds, rain, a beach with lapping waves, pines and birches, mushrooms, starfish and shells.
- A threat that changes with the light: wolves stalk the island at night with glowing eyes and circle your campfire — and your upgraded shelter — instead of charging through. From night 2 a bear joins them, and each night sends one more wolf, faster after dark.
- Choices that spend one resource to save another: wood and stone become fire and shelter, rare materials become a better axe and a safer home, berries become health or seeds — and wood plus flint become a torch that buys you light and distance at night.
- Synthesised WebAudio sounds (chop, pickup, craft, forge, howl, hurt, plant, harvest) — the only media files are the original rendered sprites under `game/assets/`, no network.
- Deterministic: a seeded RNG drives the island, the weather and the wolves. `?seed=` picks the island; `?shot=start|play|farm|end&seed=1` renders deterministic title, mid-game, garden and game-over states for screenshots.

## Run it

Serve `game/` with any static server and open `index.html` in a desktop browser:

```sh
python3 -m http.server 8080 --directory game
```

## Layout

- `game/index.html` — the page
- `game/src/main.js` — bootstrap and game loop
- `game/src/game.js` — state, days, gathering, crafting, upgrades, farming, wolves, score
- `game/src/world.js` — island generation (seeded), including the iron, flint and hardwood spots
- `game/src/entities.js` — the survivor and the wolves
- `game/src/render.js` — canvas drawing, light, HUD, screens
- `game/src/sprites.js` — sprite loading and drawing from `game/assets/`
- `game/assets/` — 23 original rendered sprites (PNG) in the reference's 3D-flat style
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sounds
- `game/src/rng.js` — seeded RNG
- `game/src/shots.js` — deterministic screenshot states
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
