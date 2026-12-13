# Saltmarsh Standard — 5 Wardens, 3 Causeways, 12 Rounds

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zicodrovic-sketch/saltmarsh-standard-5-wardens-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zicodrovic-sketch/saltmarsh-standard-5-wardens-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game for the [make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Command **5 named Wardens** across **3 tidal causeway maps**, one activation
at a time in **speed order**, and defeat the tide-foes before the **round-12
tide bell** — or the water takes the road.

## The Wardens

- **Fen the Scout** — fastest on the marsh, backstabs flanked foes, dashes.
- **Tova the Longbow** — range 2–3, piercing shots that ignore reed cover.
- **Maren the Spear Warden** — braces for +3 DEF and a guaranteed counter.
- **Alba the Standard-Bearer** — mends allies, banner grants +1 ATK nearby.
- **Brin the Alchemist** — splash flasks that soak, rooting resin that holds.

Against them: Mire Husks, Silt Slingers and Brine Brutes, who hunt your
wounded and use the reed beds for cover.

## How to play

- Units act in **speed order** — the TURN ORDER strip shows the whole round.
- **Click a blue tile** to move (terrain costs apply, path is previewed),
  **click a foe** in range to read the **forecast** (damage, hit %, counter),
  then confirm. **Undo** takes a move back before you act.
- Terrain matters: shallow water costs 2 move and Soaks, deep channels block,
  reeds give +2 DEF cover, the tide shrine heals, shell banks stretch archers.
- Keys: arrows/WASD cursor, Enter confirm, Esc cancel, Tab inspect next unit,
  Space wait, H help, M mute. Mouse works for everything.
- Win a map and the Wardens mend half their wounds; clear all 3 causeways
  to ring the bell at Bellwater Ford.

## Run it

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome — no network, no build step, all art and sound synthesized in code.
Deterministic screenshot staging: `game/index.html?shot=1..4&seed=7`.

Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/`
and `screenshots/` to `out/` and writes `out/dossier.json`.

## Layout

- `game/src/config.js` — terrain, 5 Warden classes, 3 enemy kinds, 3 maps
- `game/src/rng.js` — seeded RNG for deterministic battles and staging
- `game/src/grid.js` — Dijkstra movement range, paths, attack ranges
- `game/src/combat.js` — forecasts, counters, splash, status effects
- `game/src/ai.js` — enemy target selection and threat envelopes
- `game/src/render.js` — board, terrain and procedural unit art
- `game/src/ui.js` — turn-order queue, unit cards, forecast, log, overlays
- `game/src/audio.js` — synthesized steps, hits, heals, tide bell
- `game/src/shots.js` — deterministic screenshot staging (`?shot=1..4`)
- `game/src/main.js` — campaign/battle state machine and input
