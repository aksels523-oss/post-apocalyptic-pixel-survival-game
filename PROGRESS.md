# Melimos — progress & handoff

Living status file. Updated at every checkpoint so work can resume after any interruption
(usage limits, container restarts). Spec: `DESIGN.md`. Checks: `npm test`, `node tools/check.mjs <entry...>`,
art preview: `node tools/sheet.mjs --scene keys|ground|blocks|objects|structures|belts|chars|items [--only <modules>]`.

## Resume procedure
1. `git pull`, `npm install` (node_modules is not committed).
2. `npm test` and `node tools/check.mjs src/art/index.js` must pass.
3. Read the "Next steps" below and the TODO headers at the top of unfinished modules.

## Status (checkpoint 8: first playable published)
The game boots, plays and saves. Build: `node tools/build.mjs [--dev]` → `dist/index.html` (one file, works offline).
Playtest: `node tools/smoke.mjs --steps=walk,menus,combat,factory,people` (Playwright; screenshots in `out/smoke`).

Published as a private claude.ai artifact: slug `ac2720e5-d67d-42ac-92e0-ad1fd3f22c36`,
capabilities `{db:{}, user:{}, downloads:true, ui:{claims:"all"}}`. To update it: build, then
`publish_files` with `dist/index.html` as `index.html` (slug + base_version from `get_artifact`).
Saves there go to the viewer's private `data/users/<id>/` subtree (checked in the viewer: save, list, load, notes).
Outside claude.ai the same file saves to IndexedDB (or localStorage).

| Area | Files | State |
|---|---|---|
| Data, lore, audio, save, world model, worldgen, renderer | `src/data`, `src/engine`, `src/save`, `src/world`, `src/render` | done |
| All art (terrain, objects, structures, machines, items, characters, UI icons) | `src/art/*` | done (3079 sprites, about 320 ms) |
| Engine core: actions, controller, build mode, crafting, player | `src/game/*`, `src/entities/*` | done |
| UI: title, worlds, settings, panels, HUD, stealth (panic notes page, mute, dim, auto-pause) | `src/ui/*`, `src/main.js` | done |
| Survival (needs, temperature, sleep, campfires) | `src/systems/survival.js` | done |
| Weather (7 kinds, climates, lightning) | `src/systems/weather.js` | done |
| Terrain + farming (dig, fill, flood, till, water, plant, fertilize, fish, terraformer) | `src/systems/terrain.js` | done |
| Creatures + combat (wildlife, ghouls, raiders, pets, turrets, traps, raids) | `src/systems/creatures.js` | done |
| Factory + power (belts, sorters, tunnels, arms, drills, machines, grid, wires) | `src/systems/factory.js` | done |
| Research (terminals, research screen T, blueprints) | `src/systems/research.js` | done |
| People: settlers, trader caravans, radio, journal, colony, objectives + ending | `src/systems/people.js` | done |
| Rover vehicle | `src/systems/vehicle.js` | done |
| claude.ai artifact (cloud save, export through the downloads prompt) | `src/save/storage.js`, `src/main.js` | done |

## Next steps (in order)
1. Longer playtests: farming loop, sleep, a raid, save → quit → load round trip, death and respawn. Fix what breaks.
2. Tuning: night spawns (many stray dogs in meadows), early-game pacing.
3. UI/stealth polish pass (keyboard-only check of every panel, dim mode, panic page).
4. Republish the artifact after each batch of fixes.

## Working rules
* Commit + push a checkpoint after every milestone (and before starting agents).
* Agents never run git; the lead reviews (scan + `tools/check.mjs`) before committing.
* Every art module must stay importable at all times; unfinished parts are listed in a TODO header.
