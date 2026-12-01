# NEON TIDE

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/yansz54/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/yansz54/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

An original neon arcade game for the [best-arcade-game-20261201-2000](https://make.fun/c/best-arcade-game-20261201-2000) bounty. Pilot a skiff through a glowing tide-field, dodge the swarm, and graze enemy bullets for bonus points. Pure vanilla canvas + WebAudio, no libraries, no network — it plays offline from static files.

## The game in numbers

- **8 enemy types** with distinct behaviour: Chaser, Weaver, Splitter, Sniper, Mine-layer, Dasher, Shielded, and the Tide King boss
- **6 power-ups**: Spread Shot, Shield, Tide Bomb, Magnet, Slow Tide, Rapid Fire
- **Combo multiplier up to x16**, with a near-miss **graze bonus** — risk pays
- **12+ waves** of readable escalation, boss wave every 5th wave
- **3 lives + 2 credits**, hi-score saved locally, instant restart
- Particles, screen shake, hit-stop, floating score text, and a death-cause banner ("CAUGHT BY SNIPER — WAVE 7") so every death explains itself

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Steer the skiff |
| Mouse | Aim |
| Space / click | Fire |
| Shift / right-click | Dash (brief invulnerability) |
| B | Detonate the Tide Bomb |
| P / Esc | Pause |
| M | Mute |
| R | Instant restart |

## Play it

Serve `game/` with any static server and open `game/index.html`, for example:

```sh
cd game && python3 -m http.server 8080
```

Then open http://localhost:8080 — no build step, no network requests.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/index.html` — the page; `game/src/` holds one file per job: `config.js` (all tuning), `random.js` (seeded RNG), `input.js` (keyboard + mouse), `audio.js` (synthesised WebAudio SFX), `enemies.js` (the 8 behaviours + boss), `bullets.js` (projectiles + pickups), `particles.js` (sparks, floating text, shake, hit-stop), `world.js` (rules, waves, collisions, scoring), `render.js` (canvas drawing + HUD), `shots.js` (deterministic screenshot staging), `main.js` (boot + loop)
- `screenshots/` — 4 real renders of the game's own code: the busiest wave-7 moment, a power-up frame, the Tide King boss fight, and game over with the final score
