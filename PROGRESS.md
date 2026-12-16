# Melimos — progress & handoff

Living status file. Updated at every checkpoint so work can resume after any interruption
(usage limits, container restarts). Spec: `DESIGN.md`. Checks: `npm test`, `node tools/check.mjs <entry...>`,
art preview: `node tools/sheet.mjs --scene keys|ground|blocks|objects|structures|belts|chars|items [--only <modules>]`.

## Resume procedure
1. `git pull`, `npm install` (node_modules is not committed).
2. `npm test` and `node tools/check.mjs src/art/index.js` must pass.
3. Read the "Next steps" below and the TODO headers at the top of unfinished modules.

## Status (checkpoint 3)
| Area | Files | State |
|---|---|---|
| Data registries | `src/data/*` | done (items, recipes, structures, blocks, objects, ground, floors, ores, biomes, mobs, loot, research, difficulty) |
| Lore & writing | `src/data/lore.js` | done (notes, radio, settler names/traits/lines, trader, tips, dog names, intro/ending) |
| Engine basics | `src/engine/{events,loop,input,camera}.js` | done |
| Audio | `src/engine/audio*.js` | done: 55 synthesized sounds, music, ambience; muted by default (`Audio.init(); Audio.setMuted(false)` on a click); engine calls `update(dt)` + `listener(x,y)` per frame |
| Save | `src/save/{codec,storage,save}.js` | done (cloud db → IndexedDB → localStorage → memory; export/import) |
| World model | `src/world/{chunk,world,structure,path}.js` | done |
| Worldgen | `src/world/gen_*.js` | in progress (fields, water, names, buildings written; `worldgen.js` entry still missing) |
| Renderer | `src/render/{dualgrid,renderer}.js` | written, untested in game |
| Game hub | `src/game/{game,actions,fx,crafting,build,core_actions}.js`, `src/entities/player.js` | written, not yet run; controller next |
| Art: terrain | `src/art/terrain*.js` | nearly done |
| Art: structures | `src/art/struct_*.js` | basics/furniture/decor/farming done; defense + special left |
| Art: machines | `src/art/machine_*.js` | belts/logistics done; production + power left |
| Art: items | `src/art/item_*.js` | resources done; food, gear, intermediates, wear left |
| Art: objects/UI | `src/art/object_*.js`, `ui_icons.js` | plants done; rocks/ruins/props + UI icons in progress |
| Art: characters | `src/art/char_*.js` | done: `characterSprite(spec, dir, anim, frame)` (dir name or 0..3), `mobSprite`, `dogSprite`, rover, fx; no baked shadows |
| Gameplay systems | `src/systems/*` | not started (factory, creatures, people, nature) |
| UI, stealth, boot, build | `src/ui/{ui,hud}.js`, `style.css`; `src/main.js`, `tools/build.mjs` | framework + HUD written; panels, title, main, build tool next |

## Next steps (in order)
1. Finish art + worldgen + audio (agents, max 3 at a time).
2. Engine core: `actions.js`, `fx.js`, player entity, controller (click-to-act, auto-tool, click-to-walk),
   building/placement, crafting, `main.js`, `index.html`, UI framework + HUD + title + stealth, `tools/build.mjs`.
3. Systems (wave 2): factory+power+research, creatures+combat+raids, people (settlers, pet, trader, radio,
   goals), nature (weather, needs, farming, terrain ops, rooms).
4. Playtest with Playwright, fix, polish. 5. Publish the artifact + standalone HTML.

## Working rules
* Commit + push a checkpoint after every milestone (and before starting agents).
* Agents never run git; the lead reviews (scan + `tools/check.mjs`) before committing.
* Every art module must stay importable at all times; unfinished parts are listed in a TODO header.
