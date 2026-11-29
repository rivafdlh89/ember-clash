# ember-clash

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/rivafdlh89/ember-clash/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/rivafdlh89/ember-clash/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Ember Clash** is a two-player 2D canvas fighting game built for the [make.fun bounty "Make the best two-player fighting game"](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200) ($100, 50 paid places). Two fighters share one screen and one keyboard: **Bruno**, the ember-orange brawler, versus **Kira**, the teal swift fighter. Each fighter has four moves with different reach and recovery — jab, sweep, heavy strike, and a projectile special (Ember Blast / Cyan Wave) — plus block and parry, hit-stop with hit sparks and damage numbers, best-of-3 rounds, and a 60-second round timer. All art is drawn in code (canvas shapes) and all sound is synthesized WebAudio; there are no external assets.

## Controls (two players, one keyboard)

| | Move | Jump | Block | Jab | Sweep | Heavy | Special |
|---|---|---|---|---|---|---|---|
| **Player 1 — Bruno** | A / D | W | S | F | G | H | T |
| **Player 2 — Kira** | ← / → | ↑ | ↓ | K | L | O | P |

Press Enter on the title screen to start; R rematches after the match ends. The on-screen HUD shows both health bars, fighter names, the round timer, round score pips, and the control hints.

## Screenshots

Four 1280×720 screenshots in `screenshots/`:

1. `1-cover.jpg` (54,455 bytes) — both fighters trading blows, health bars, names, timer.
2. `2-range.jpg` (53,424 bytes) — Kira's Cyan Wave mid-flight with the reach arc visible.
3. `3-ko.jpg` (64,887 bytes) — round end: "K.O.!", winner banner, score 1–0.
4. `4-block.jpg` (53,970 bytes) — Kira blocking Bruno's sweep, "BLOCK" spark and shield.

## Files

- `game/` — 12 files, 52,466 bytes total: `index.html` plus `src/` (`config`, `fighters`, `moves`, `combat`, `rounds`, `input`, `stage`, `audio`, `render`, `shots`, `boot` — one job per file, no monolith).
- `screenshots/` — 4 JPEGs, 1280×720, 54,455 / 53,424 / 64,887 / 53,970 bytes.
- `main.ts` — 11,260 bytes, the Node 22 entry program: copies `game/` and `screenshots/` and writes `dossier.json` (357,625 bytes, deterministic — two runs produce byte-identical output).
- `vendor/makefun-game.ts` — the kit's vendor file, unmodified.
- `LICENSE` — MIT.

## Run it

```sh
node main.ts
```

Requires Node 22. This copies `game/` and `screenshots/` into the output directory (default `/output`, or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` there. To play in a browser, serve `game/` over HTTP (for example `npx serve game` or any static server) and open `index.html`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
