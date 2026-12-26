# Melimos — progress & handoff

Living status file. Updated at every checkpoint so work can resume after any interruption
(usage limits, container restarts). Spec: `DESIGN.md`. Checks: `npm test`, `node tools/check.mjs <entry...>`,
art preview: `node tools/sheet.mjs --scene keys|ground|blocks|objects|structures|belts|chars|items [--only <modules>]`.

## Resume procedure
1. `git pull`, `npm install` (node_modules is not committed).
2. `npm test` and `node tools/check.mjs src/art/index.js` must pass.
3. Read the "Next steps" below and the TODO headers at the top of unfinished modules.

## Status (checkpoint 19: living towns and people you get to know; artifact version 1798322788-5245)
The game boots, plays and saves. Build: `node tools/build.mjs [--dev]` → `dist/index.html` (one file, works offline).
Playtest: `node tools/smoke.mjs --steps=walk,menus,combat,factory,people,start,life,pay,fuel,storage,doors,power,lab,lights,jobs,npcs,builder,plans,mood,tame,weather,towns,bonds`
(Playwright; screenshots in `out/smoke`; `--dpr=1.25 --w=1280 --h=720` for other screens). It should end with
`no console errors`, `ALL OK` on every `... checks` line, `weather ... OK`, and no `START FAIL`.

Published as a private claude.ai artifact: slug `ac2720e5-d67d-42ac-92e0-ad1fd3f22c36`,
capabilities `{db:{}, user:{}, downloads:true, ui:{claims:"all"}}`. To update it: build, then
`publish_files` with `dist/index.html` as `index.html` (slug + base_version from `get_artifact`).
Saves there go to the viewer's private `data/users/<id>/` subtree (checked in the viewer: new world, save, list,
quit and load, and a full reload then load, all with no console errors).
Outside claude.ai the same file saves to IndexedDB (or localStorage).

| Area | Files | State |
|---|---|---|
| Data, lore, audio, save, world model, worldgen, renderer | `src/data`, `src/engine`, `src/save`, `src/world`, `src/render` | done |
| All art (terrain, objects, structures, machines, items, characters, UI icons) | `src/art/*` | done (3079 sprites, about 320 ms) |
| Engine core: actions, controller, build mode, crafting, player | `src/game/*`, `src/entities/*` | done |
| UI: title, worlds, settings, panels, HUD, stealth (panic notes page, mute, dim, auto-pause) | `src/ui/*`, `src/main.js` | done |
| Fonts: Galmuri (text, 12/15/10px only) and Pixelify Sans (logo) | `assets/fonts/`, `tools/build.mjs` | done |
| Survival (needs, temperature, sleep, campfires) | `src/systems/survival.js` | done |
| Weather (7 kinds, climates, lightning) | `src/systems/weather.js` | done |
| Terrain + farming (dig, fill, flood, till, water, plant, fertilize, fish, terraformer) | `src/systems/terrain.js` | done |
| Creatures + combat (wildlife, ghouls, raiders, pets, turrets, traps, raids) | `src/systems/creatures.js` | done |
| Factory + power (belts, sorters, tunnels, arms, drills, machines, grid, wires) | `src/systems/factory.js` | done |
| Research (terminals, research screen T, blueprints) | `src/systems/research.js` | done |
| People: settlers, trader caravans, radio, journal, colony, objectives + ending | `src/systems/people.js` | done |
| Rover vehicle | `src/systems/vehicle.js` | done |
| Towns: sites, plans, daily life, trust, market, board, caravans, raids, festivals, chronicle | `src/world/gen_towns.js`, `src/world/town_plan.js`, `src/systems/town_sim.js`, `src/systems/towns.js`, `src/ui/town_ui.js`, `src/data/towns.js`, `src/data/townlore.js` | done |
| People you get to know: stories, friendship, gifts, wishes, romance, moving in, settlers' social life | `src/data/bonds.js`, `src/game/bonds.js`, `src/ui/bond_ui.js`, `src/systems/people.js` | done |
| claude.ai artifact (cloud save, export through the downloads prompt) | `src/save/storage.js`, `src/main.js` | done |

## In progress: settlement update (asked for in play, 2026-12-17)
Done and reported (the scheduled task that resumed this work after a usage-limit reset was deleted).
- [x] Torches place as a standing torch (returns a torch when picked up); glowcaps plant as the glowing mushroom.
- [x] Settlers walk through doors and gates (`walkCost` + `opensDoors`, `Controller.openDoor`).
- [x] Power poles wire to generators and machines, reach 4 tiles, and show their area while placing.
- [x] Settler jobs (`src/systems/jobs.js`): Farmer (till, sow from crates, water daily, harvest, replant;
      scarecrows mark fields), Cook, Woodcutter, Miner, Hunter (bow), Crafter, Machinist, Scholar, plus Hauler,
      Guard (night watch) and Rest; idle settlers help haul; colony window: job menus, summary, hints.
- [x] More people: wanderers' camps (96-tile grid), bigger survivor camps, homesteaders at farms, travellers
      met while exploring, gate visitors every 2-4 days.
- [x] Builder (mends walls and buildings, rebuilds walls enemies break, builds plans), plan mode (P in build
      mode; `People.plans`, `Build.buildPlan`), Scholar (research without disks), guards on night watch,
      idle settlers help haul, skills 1-5 per job (8% faster per level).
- [x] Mood: a proper bed, a floor, decor and furniture near the bed, varied cooked meals (window says why);
      hovering a settler shows name, job, stars and task.
- [ ] Ideas next: a market stall that sells surplus to the trader; settlers with several jobs by priority.

## Done: living towns and people you get to know (asked for in play, 2026-12-18)
Asked: "add other settlements with living people in them who are building their own cities and surviving,
add more lore and options to my npcs and the ones i meet, research the best games of this type and add the
best features". Chosen in the questions: towns struggle but never die; factions + trust; caravan rides
between visited friendly towns; extras: romance (cozy, PG, any adult, no gender rules), request boards,
settler social life, festivals. No children NPCs; lore text uses names or they/them.

As built (keep to it when changing things):
- Worldgen `src/world/gen_towns.js`: one town site per 384-tile cell (chance by biome) plus a guaranteed
  first town 200-290 tiles from spawn. Footprint 64x64, chunk aligned (2x2 chunks). The stamp only owns the
  land and adds a POI {kind:'town'}. Sites skip water, roads, cities and any land saved before towns existed
  (`meta.townBlock`, worked out once on the first load of an older save, `meta.townsV`).
- Plans `src/world/town_plan.js`: lots on a grid, the plaza in the middle (well, bonfire, request board,
  market stalls), houses (tent, cabin, brick house), fields, orchard, workshop, storehouse, inn, a faction
  building, lookouts, palisade. Pieces are built in order; upgrades replace earlier pieces.
- System `src/systems/towns.js`: town records (saved only once found), pieces drawn into loaded chunks
  quietly (structures tagged st.town) so town land stays as the plan says. No building, digging or breaking
  in a town; taking from their crates or fields is stealing (trust loss when seen). Townsfolk have a day plan
  (work, lunch, evening at the fire, bed), builders raise the current piece, raids are fought live.
- Daily sim `src/systems/town_sim.js` (pure, unit tested): food, wood, stone, metal, people (grow with food
  and beds, never below 3, never the elder or your friends leave), build points, raids from raider camps,
  repairs, festivals, a chronicle (journal "Towns" tab, radio news).
- Factions and trust (`src/data/towns.js`): Green-tenders, Rootline mechanics, Lamp-keepers, Caravan clans.
  Trust Hostile < -30 < Wary < 0 < Neutral < 20 < Friendly < 50 < Trusted < 80 < Kin changes prices, the inn,
  healing, caravans and who will move in. Market stalls, the request board (builders' needs first), caravan
  rides between visited towns (Friendly+), a fine to make amends when hostile.
- People (`src/game/bonds.js`, data `src/data/bonds.js`, window parts `src/ui/bond_ui.js`): everyone has a
  story from their seed in five parts (where from, what they love, something that happened, a hope, a secret),
  unlocked at friendship 0/10/30/50/70. Friendship 0-100: first talk of the day +4, a story +2, gifts once a
  day (a wish +15, something they love +9, disliked -4), festivals. Romance: ask out at 50 (one at a time,
  `flags.rom` holds the key), spend an evening together once a day, partners at 80, part ways (-20).
  A partner, or a friend (40) in a town that trusts you (50), can move to your outpost
  (`People.adopt`), arriving as a settler who keeps the bond. Settlers: Work and Talk tabs. Settlers make
  friends when near each other (faster in the evening or sitting), become couples at 75, talk in little
  exchanges (`Talks`), and it shows in their mood. Townsfolk talk with each other at the fire.
- Tests: `tests/unit/towns.test.mjs` (plans, sim, text rules, bonds), smoke steps `towns` and `bonds`.
- [x] M1  - [x] M2  - [x] M3  - [x] M4  - [x] M5  - [x] M6
- Ideas next: rivals among settlers; a partner sharing your bed; gifts from friends in towns by caravan.

## Next steps (in order)
Done since checkpoint 8: long-session playtest (`--steps=life`), first-minutes playtest (`--steps=start`),
kill count, wolf cap, crafting while a menu is open, starter rocks, ore look, real notes pages.
Done in checkpoint 9: `Inventory.remove()` returns the count taken, and eight callers read it backwards
(turrets, guns, crossbow, arc lance, rover, blueprints, selling, bloom emitter, Terraformer). They now
pay through `inv.take(id, n)`; `tests/unit/inventory.test.mjs` forbids comparing `remove()` with a number.
Also: turret line of sight and leading, raider pathing past the 24-tile window (partial paths head
for its edge), raids use the oldest flag, hand ore mining, drills mine their tiles in turn.
Done in checkpoint 10: weather never started at normal speed (a snap to zero ate each 60 Hz step;
only sleeping got past it); weather sounds asked the wrong hook; the 'danger' music now plays in raids
and when hunted; the font's fi/fl ligatures drew as "A" (now off everywhere, `tests/unit/ui.test.mjs`);
the research panel fits 720 px tall screens (`cls: 'fit'`). Static scans found no other broken
hook names, cross-system calls or bad item/structure ids. Every panel fits at 1280x720 and 1366x768.
Done in checkpoint 11: radio lines stack with toasts instead of hiding under them. Text was hard to read on
1x screens: Pixelify Sans draws C as an O with a one-pixel notch ("Click" read "Olick") and its 13-15px sizes
fell between pixels. Text now uses Galmuri at the sizes it is drawn for (Galmuri11 12px, Galmuri14 15px for
titles, Galmuri9 10px for slot numbers); Pixelify Sans stays for the logo and the paused tag. `tests/unit/ui.test.mjs`
fails on any other font size, on inline font sizes in code, and on letter spacing that is not whole pixels.
Checked by playing: the Terraformer end to end (radius 4 to 40 in about 10 game minutes, about one bio-gel per
90 s, the ending opens); two settlers over 3 game days (beds every night, eating, farming); rover drives of
170 tiles (chunks stay near 40, 60 fps); every panel at 1280x720, 1366x768 and 1.25x density; dim mode.
Done in checkpoint 12 (reported by the player: "I can't add fuel to a campfire even with wood"): the campfire's
window showed its fuel slot but not the bag, and the hotbar sits under the window, so nothing could go in.
Every fuel slot (campfire, rover, smelter, burner drill, generator) now has an "Add 5 wood" button
(`src/game/fuel.js`: wood, then coal, planks, fibre; never fuel cells or crude oil), clicking an empty fuel
slot adds fuel, and a campfire lights as soon as it has fuel. Shift-click from the bag now goes where the item
is used (`factory.slotFor`): before, coal went into a smelter's ore slot and blocked it, and any item went into
turrets, bloom emitters and the Terraformer. The world hover hint no longer stays over a window opened by
walking to something. `--steps=fuel` clicks through all of it; `tests/unit/fuel.test.mjs`.
Done in checkpoint 13 (asked for by the player): crafting and building use what is in crates and shelves within
6 tiles, the bag first, then the nearest storage (`Crafting.nearStorage/sources/takeFrom`; the craft and build
menus say how many containers are in use). `tests/unit/crafting.test.mjs`, `--steps=storage`. The build banner
no longer reads "null". The first-minutes step moves to untouched land (with starter rocks, as a new world
has) when other steps ran first, then back.
Done in checkpoint 17 (reported by the player: "I only have the option of attacking dogs"): the attack action
(prio 90) outranked taming (was 88), so a click on a calm stray dog always attacked. Taming is now prio 91;
without meat the hover says to hold raw meat, grilled meat or jerky (3 bites); an angry dog still gets
"Attack". A long hover hint puts its note on the line below. `--steps=tame` (feeds, names, attacks).
Done in checkpoint 18 (reported by the player: "the generator has coal and is connected, but it doesn't power
the research machine"): the grid was fine; the terminal was waiting for Circuit data (Electric industry is tier 2)
and drew nothing. But clicking it opened the generic machine window (`Factory.openStruct` answered for kind 'lab'
before `Research.openStruct`), which only said "0 kW used · 0% satisfied". Now: its own window again (what it
needs, how to make it, the grid line); idle machines on a grid with power count as powered (standby, screen lit);
the generator says "Ready" and lists what is on its grid and why; the hover names what the terminal waits for;
machinists load each disk the chosen research uses (even into a terminal full of other disks); crafters keep
those disks stocked; new goal "Finish a tier 2 research" before Bio-engineering. `--steps=lab`.
Done in checkpoint 19: towns and people (section above). Loaded a copy of the player's world ("1st try", day 14,
8 settlers) in the new build: towns appear outside the land already explored (the nearest about 234 tiles away),
settlers keep their ids and friendships through a save and reload, no console errors. Friendships and town building
counted game speed twice (system `update` gets game time already); fixed.
Known: the `jobs` step's `hunted` check can miss when it runs after other steps (the game set out for the hunter
gets taken by the others); it passes on its own.
1. More playtests where bugs are likely: research tiers past mechanization, trader buy/sell edge cases.
2. Hover hints still show while driving the rover ("Pick up Tall grass"); the hauler idles when there is
   nothing to haul; toasts briefly cover panel titles.
3. Republish the artifact after each batch of fixes (`publish_files`, see above).

## Working rules
* Commit + push a checkpoint after every milestone (and before starting agents).
* Agents never run git; the lead reviews (scan + `tools/check.mjs`) before committing.
* Every art module must stay importable at all times; unfinished parts are listed in a TODO header.
