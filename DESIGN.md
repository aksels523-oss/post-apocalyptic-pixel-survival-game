# MELIMOS — Design & Engineering Spec

Pixel-art, 3/4 top-down survival / building / automation game that runs in a laptop browser
(keyboard + trackpad), built to be played in short bursts during lectures.

## 1. Vision (what the player asked for)

* **Setting:** far future, centuries after "the Collapse". Nature has reclaimed the old world:
  overgrown city ruins and suburbs, cracked highways with trees through cars, mossy concrete,
  glowing old-world tech to salvage. Biomes: Overgrown City, Suburbs, Wild Meadows (start),
  Dusty Wasteland + Canyons (south), Dead Forest, Frozen North (north = negative y).
  Mood: **warm sun-bleached days, dark moody nights** lit by your own lamps/fires/machines.
  Restored land pops green. Original world: never copy Horizon, Factorio, Stardew etc.
* **Core loop:** explore → gather → craft → build a freeform base → automate production →
  research → defend lightly → restore the land → endgame **Terraformer** that turns the area green.
* **Terrain changes:** dig & fill (pits; pits next to water flood → moats/ponds/canals),
  mine & clear (rock masses, ruins, wrecks, trees), pave & floor (paths/roads are faster),
  restore the land (fertilizer + Terraformer raise "life" → grass, flowers, trees return).
* **Building:** completely freeform tile building (walls, doors, windows, fences, floors,
  furniture, decor, paint any wall/floor/machine/vehicle with 16 paint colours).
  Enclosed rooms = shelter (warmer, dry).
* **Automation (deep):** drills, conveyors (fast tier), splitters, filter splitters, junctions,
  belt tunnels, grabber arms, filter arms, smelters, fabricators (pick a recipe), refinery, mixer,
  auto-kitchen, purifier, bio-reactor, research terminals, power (burner generator, solar, wind,
  batteries, poles/towers), research tree with 4 data-disk tiers.
* **Survival:** health, hunger, thirst, stamina, energy (sleep), body temperature (weather:
  rain, storm, dust storm, snow, fog; cold north, hot south, cold nights).
* **Combat (trackpad-friendly):** NO aiming. Space / click attacks the nearest/targeted enemy
  with auto-aim. Defense: walls, doors, spikes, barbed wire, gun & arc turrets, floodlights.
* **Threats:** Ghouls (night, bash walls, attracted by machine NOISE), Raiders (camps + occasional
  base raids), wildlife to hunt (boar, buck, hare, crow, snow wolf), stray dogs (tameable).
* **People:** trader caravans (barter for scrip), settlers who join and work (farmer, hauler,
  guard, gatherer, cook), pet dog (customizable), lore notes + radio broadcasts.
* **Customization:** character creator (skin, hair, outfit colours, hat, face gear, backpack) +
  wardrobe; base paint & decor; gear tiers + mods; machine paint & storage names; rover vehicle.
* **Difficulty presets:** Cozy / Balanced / Tough / Creative.
* **Lecture stealth:** muted by default, auto-pause on tab blur, PANIC key (`` ` ``) swaps to a
  plain notes page that really saves notes, low-brightness mode, no flashing, autosave always.
* **Persistent world:** one world grows across many short sessions; multiple save slots.

## 2. Tech stack & layout

* Vanilla ES modules, no runtime dependencies. Bundled by esbuild into ONE self-contained
  `dist/index.html` (inline JS/CSS + base64 pixel font *Pixelify Sans*, OFL).
* Rendering: Canvas 2D at low internal resolution, integer-scaled with nearest-neighbour.
  All sprites are generated at runtime by code (no image files).
* Hosted as a claude.ai artifact (sandboxed iframe, CSP: no network). Save backends:
  artifact `db` capability (per-user private docs) → IndexedDB → localStorage → memory.

```
src/
  config.js            constants
  util/                rng.js noise.js math.js binary.js
  data/                ground.js blocks.js objects.js ores.js floors.js items.js recipes.js
                       structures.js research.js mobs.js biomes.js loot.js lore.js registry.js
  art/                 core.js (sprite registry + helpers + palette) palette.js
                       terrain.js structures.js items.js characters.js (+ any helpers)
  engine/              loop.js input.js camera.js audio.js
  world/               chunk.js world.js worldgen.js terrain_ops.js rooms.js weather.js
  entities/            ...
  systems/             ...
  render/              renderer.js ground.js lighting.js particles.js font.js
  ui/                  ...
  save/                storage.js serialize.js
tools/                 build.mjs sheet.mjs mapview.mjs ...
tests/                 unit + e2e
```

### Conventions
* Coordinates: tile coords are integers; entity positions are floats **in tile units**
  (x=3.5 is the centre of tile 3). Pixel = tile × 16. World y grows **south**; north is −y.
* Directions / rotations: `0=E(+x) 1=S(+y) 2=W(−x) 3=N(−y)`; `DIRS=[[1,0],[0,1],[-1,0],[0,-1]]`.
* Never use `Math.random()` in world generation or simulation that must be deterministic;
  use `util/rng.js` (mulberry32, `hash2(x,y,seed)`). Visual-only jitter may use Math.random.
* Stable numeric ids for everything stored in typed arrays (ground, block, obj, ore, floor):
  they are written explicitly in the registry and must NEVER be renumbered (save compat).
  Items, structures, mobs, research are keyed by string id.
* Keep modules side-effect free on import except registries. No DOM access at import time.

## 3. World model

Chunk = 32×32 tiles. Layers (typed arrays, index `i = ly*32+lx`):

| layer | type | meaning |
|---|---|---|
| `ground` | Uint8 | ground type id (data/ground.js) |
| `life` | Uint8 | 0 dead/barren · 1 dry · 2 healthy · 3 lush (restoration) |
| `block` | Uint8 | solid block id (data/blocks.js) — natural rock/ruin walls AND built walls/doors/fences |
| `bhp` | Uint16 | block damage taken (0 = intact) |
| `bdata` | Uint8 | block paint (low 5 bits) / door open flag (bit 7) |
| `obj` | Uint8 | natural object id (data/objects.js) — trees, bushes, rocks, crops, loot |
| `odata` | Uint8 | object state (variant, growth stage, watered bit, ripeness...) |
| `floor` | Uint8 | built floor/path id (data/floors.js) |
| `fpaint` | Uint8 | floor paint index |
| `ore` | Uint8 | ore deposit id (data/ores.js) |
| `oreAmt` | Uint16 | remaining deposit amount |
| `sid` | Int32 | structure id occupying the tile (0 = none) |

Structures (machines, furniture, stations, belts...) live in `world.structures: Map<id, Structure>`,
with origin tile (top-left of footprint), rotation, footprint w×h (swapped for odd rot when not
square), hp, paint, name, inventory/state. Every footprint tile's `sid` points at it.

## 4. Projection & art specification (ALL art agents must follow)

**Tile = 16×16 px.** Camera looks from the south at ~3/4 ("oblique top-down"): we see the tops of
things and their south-facing fronts. Light comes from the **top-left** (shadows fall down-right,
highlights on top/left edges).

### 4.1 Ground (flat) — dual-grid autotiling
The ground is drawn on a grid offset by half a tile. Each 16×16 *display cell* sits between 4 world
tiles (corners TL, TR, BL, BR). For every terrain render-type present in the 4 corners, drawn in
precedence order (low → high), we draw that type's tile for the **corner mask**
`mask = TL*1 + TR*2 + BL*4 + BR*8` (bit set = that corner is this type). So each terrain type needs
**16 mask tiles** (mask 0 is never drawn; mask 15 = full) with organic, slightly ragged edges, plus
2–4 variants of mask 15 (and ideally 2 of each edge mask) for variety. Edges of a higher type over
a lower type should read nicely: small outline/shadow under raised types (grass over dirt gets a
1px darker lip; snow over things gets a soft blue shadow). Sprite key: `g:<type>:<mask>:<variant>`.
Water is drawn by the engine in a separate animated layer UNDER the ground cache (land masks leave
transparent holes where corners are water). Water keys use the 4th field as the animation FRAME
(0..3) instead of a variant: `g:water_deep:15:<f>` (deep is always lowest → only mask 15),
`g:water_shallow:<mask 1..15>:<f>` (shallow over deep needs all masks, so lakes get a soft
deep→shallow gradient), and `g:shore:<landMask 1..14>:<f>`: semi-transparent animated foam/ripple
lines drawn on top of the water where it meets land (landMask bit = that corner is land); the foam
hugs the land boundary and extends 2–4 px out into the water. Full water tiles must tile seamlessly.
Land tiles' edge pixels include a 1px darker "wet"/lip rim (works over water and over lower land).
Pits (dug holes) are low precedence; the *pit* mask tiles must show the hole's **north inner wall**
(a darker dirt face 4–6px tall just below the boundary where the north corners are not pit) so holes
read as depressions.

Render types (precedence low→high) are listed in `data/ground.js` (`GROUND_RENDER`).

### 4.2 Blocks (solid tiles with height)
Footprint = 1 tile. Sprite = **16×24**: a **top face 16×16 drawn exactly on the footprint** and a
**front face 16×8 drawn BELOW the footprint** (overlapping the tile to the south). The front face is
only present when the south neighbour is not a connected block. Variant by 4-neighbour connectivity
mask `n = N*1 + E*2 + S*4 + W*8` (same connect group): draw outlines/edge highlights on sides that are
NOT connected. Key: `b:<blockName>:<n>:<variant>` (anchor = top-left of footprint, i.e. sprite (0,0)
is drawn at the footprint's top-left). Rock masses look like plateaus/cliffs (top: rough rock,
maybe moss/grass tufts in overgrown biomes; face: cliff with strata). Ruin walls: cracked concrete
with moss and vines; brick ruins. Built walls: wood planks / brick / metal plates / concrete; their
**paintable** areas use the PAINT mask colours (see 4.6).
Doors: `b:door_wood:<orient>:<state>` orient `h` (door in an E–W wall: we see its front) or `v`
(N–S wall: we see it edge-on, thin), state `closed|open`. Fences/gates: thin (4px wide posts/rails),
connect like walls (16 masks), small 4px face. Windows: wall with glass in the face.
Ore rocks: rock with coloured ore specks (iron = rusty orange-brown, copper = teal/green-orange,
coal = black glints, relic = glowing cyan bits).

### 4.3 Objects (natural, 1×1 footprint, can be tall)
Key `o:<objName>:<variant>`; anchor = bottom-centre of the footprint (the sprite's anchor point is
placed at pixel `(x*16+8, y*16+16)`), so trees grow upward. Typical sizes: tree 32×48 (anchor 16,46),
bush 16×16, rock 16×16, crop stages 16×20. Biome variants via `:snow`, `:dry` suffixes where listed.
Every tall object should include a soft shadow ellipse at its base (darker, semi-transparent
`rgba(20,12,24,0.35)`).

### 4.4 Structures (built, footprint w×h, can be tall)
Key `s:<structId>:<rot>:<frame>` (rot 0..3 only if `rotates`, otherwise 0). Sprite width = w*16,
height = h*16 + `art.top` px (extra height above the footprint). Anchor = top-left of footprint at
sprite (0, top). Machines: chunky, readable silhouettes, old-tech salvage look (rusted plates,
rivets, cables, glowing cyan/amber indicator lights), 2–4 frame working animations (`frame` 0 = idle).
Paintable stripes/panels use PAINT mask colours. Conveyors are flat 16×16 with 8 animation frames
per shape: `s:conveyor:<rot>:<shape>:<frame>` where shape ∈ `s` (straight) `l` (turning left: input
comes from the left side) `r` (input from the right side).

### 4.5 Characters & creatures
Humans are **16×24** frames (feet at y=23, anchor (8,23)), chibi proportions (big head ~9px,
body ~8px, legs ~6px), 4 directions: `down, up, left, right`. Animations: `idle` (2 frames),
`walk` (4 frames), `use` (3 frames, swinging arm), `hurt` (1). Player/settlers/trader are composed
from layers (body/skin, legs, torso, hair, hat, face gear, backpack) recoloured from mask colours,
see `art/characters.js` contract. Creatures: boar 20×16, buck 24×24, hare 12×10, crow 12×12,
dog 18×16, wolf 22×16, ghoul 16×24 (hunched, pale grey-green, glowing eyes), brute ghoul 22×28,
raiders 16×24 (scrap armour, masks). Rover vehicle 32×24 per direction.

### 4.6 Palette & recolour masks
Use the named palette in `art/palette.js` (hue-shifted ramps: shadows lean purple/blue,
highlights lean yellow). Outlines use `ink1` (#241a22), never pure black. Max ~4–5 shades per
material. **Mask colours** (exact hex, replaced at runtime):
* PAINT (paintable regions): dark `#ff00ff`, mid `#ff55ff`, light `#ffaaff`.
* SKIN `#00ff00 #55ff55 #aaffaa`, HAIR `#00ffff #55ffff #aaffff`, CLOTH1 (top) `#0000ff #5555ff #aaaaff`,
  CLOTH2 (bottom) `#ffff00 #ffff55 #ffffaa`, ACC (hat/face/pack) `#ff0000 #ff5555 #ffaaaa`,
  FUR `#ff8000 #ffaa55 #ffd5aa`, EYES `#008080`.
`S.painted(key, idx)` / `S.recolored(key, map)` swap these for real ramps (cached).

### 4.7 Items
16×16 icons `i:<itemId>`, readable silhouettes, 1px ink outline, centred, content within ~13×13.
Mini 8×8 versions for belts: `im:<itemId>`.

## 5. Sprite registry API (`src/art/core.js`)
```js
import { S, Px, px, col, mix, fromRows, shadowEllipse, rand, bayer, PAL, PAINTS, MASKS, hash2 } from './core.js';
// Px = fast pixel buffer (Uint32Array, little-endian RGBA). Colours: '#rrggbb', '#rrggbbaa', 'rgba(..)',
// a PAL name ('ink1', 'grn3'...) or a packed uint32 from col(). Pre-pack colours with col() in hot loops.
const p = px(16, 24);
p.rect(x,y,w,h,c).hline(x0,x1,y,c).vline(x,y0,y1,c).line(x0,y0,x1,y1,c).set(x,y,c)   // alpha-blends
 .ellipse(cx,cy,rx,ry,c).disc(cx,cy,r,c).ring(cx,cy,rx,ry,c).poly([[x,y],...],c)
 .speckle(x,y,w,h,[c1,c2],seed,density,maskFn).dither(x,y,w,h,c1,c2,t,maskFn)
 .outline(c, diag).recolor({from:to}).blit(src,dx,dy,flipX);
p.get(x,y) p.opaque(x,y) p.clone() p.mirrorX() p.shifted(dx,dy) p.crop(x,y,w,h) p.erase(x,y)
fromRows(['..aa..', '.abba.'], { a: 'ink1', b: '#c08040' })  // pixel art from strings
shadowEllipse(p, cx, cy, rx, ry, alpha=0.32)

S.add(key, pxOrCanvas, ax=0, ay=0, { paint:[d,m,l] })  // anchor in sprite pixels; PAINT masks auto-detected
S.get(key) -> {img,sx,sy,w,h,ax,ay,hasPaint}           // magenta checker if unknown (warns once)
S.has(key)  S.keys()  S.count(prefix)                  // count: consecutive variants prefix0, prefix1...
S.draw(ctx, key, x, y, flip=false, paintIdx=0)         // anchor at (x,y); paintable sprites get repainted
S.painted(key, idx) -> key   S.recolored(key, map, tag) -> key   S.icon(key, paint, scale) -> dataURL
S.pack()                                               // atlas packing, called once by art/index.js
```
Art modules export `register(S)`; `art/index.js` calls them in order (timed) and packs.
**Startup budget:** all registration together must stay < ~1.2 s on a laptop (target per module
≤ 250 ms; characters/creature variants may be generated lazily on first use instead).

## 6. Module contracts for parallel work

* **Worldgen** (`src/world/worldgen.js`): `createWorldgen(seed)` →
  `{ generateChunk(chunk), biomeAt(x,y), baseTempAt(x,y), findSpawn() }`.
  `generateChunk` fills a fresh Chunk's layers deterministically (independent of generation order)
  and returns `{ structures:[{type,x,y,rot,data}], entities:[{type,x,y,data}], pois:[{kind,x,y,name}] }`.
* **Audio** (`src/engine/audio.js`): `Audio.init()` (call on first user gesture), `Audio.setMuted(b)`,
  `Audio.setVolumes({master,sfx,music})`, `Audio.play(name,{vol,pitch,x,y})`, `Audio.listener(x,y)`,
  `Audio.setMood(mood)`, `Audio.setWeather(kind,intensity)`. Pure WebAudio synthesis, no files.
* **Lore** (`src/data/lore.js`): `NOTES`, `RADIO`, `SETTLER_NAMES`, `SETTLER_TRAITS`, `TRADER_LINES`,
  `TIPS`, `DOG_NAMES`.

## 7. Gameplay numbers (initial balance)
* Day = 840 real seconds (1 game hour = 35 s). Night 21:00–05:00. Sleeping skips to 06:00.
* Player speed 4.2 tiles/s (sprint ×1.55), roads ×1.25, shallow water/mud ×0.6, snow ×0.85.
* Needs per game hour (Balanced): hunger −3.2, thirst −4.2, energy −3.0 (sleep restores),
  stamina regen 22/s. Difficulty multiplies.
* Machines run at 20 Hz; belts move 1.875 tiles/s (fast 3.75).

## 8. Sprite key catalogue & ownership (parallel art agents)

| owner (file) | keys |
|---|---|
| **terrain** `art/terrain.js` | `g:<renderType>:<mask 1..15>:<v>` all non-water ground · water `g:water_deep:15:<f0..3>` `g:water_shallow:<mask1..15>:<f0..3>` `g:shore:<landMask1..14>:<f0..3>` · `ore:<oreKey>:<v0..2>` deposit overlays · `f:<floorKey>:<n 0..15>` floors (4-neighbour mask) · `i:<floorKey>` floor icons · natural blocks `b:<rock|rock_iron|rock_copper|rock_coal|rock_relic|sandstone|ruin_concrete|ruin_brick|ice_block>:<n>:<v>` · `crack:<0..3>` damage overlays |
| **structures** `art/structures.js` | built blocks `b:<wall_*|window|fence_*|sandbags|hedge>:<n>:<v>`, doors `b:<door_wood|door_metal|gate_wood>:<h|v>:<closed|open>` · `s:<key>:<rot>:<frame>` for every structure in the categories basics, furniture, decor, farming, defense, special · icons `i:<key>` for those structures and all built blocks |
| **machines** `art/machines.js` | `s:<key>:<rot>:<frame>` for every structure in logistics, production, power (belts `s:<conveyor|conveyor_fast>:<rot>:<s|l|r>:<frame0..7>`) · icons `i:<key>` for those · item-on-belt is drawn by the engine with `im:` minis |
| **items** `art/items.js` | `i:<itemId>` + `im:<itemId>` (8×8) for every item whose cat is not `place` (and `im:` for placeables too, scaled from their icon is fine) |
| **objects** `art/objects.js` | world objects `o:<objKey>:<v>` (crops `o:crop_*:<stage0..4>`, `o:sapling:<type0..3>`, `o:flowers:<0..3>`, states `:picked` `:opened` `:off`, biome variants as listed in data/objects.js `variants`) · UI icons `ui:<name>` |
| **characters** `art/characters.js` | lazily composed humans via `characterSprite(spec,dir,anim,frame)`, `dogSprite(fur,collar,dir,anim,frame)`, `mobSprite(mob,dir,anim,frame,variant)` → keys `c:*`, `m:*`; rover `v:rover:<dir>:<frame>` + `i:rover`; effects `fx:<name>:<frame>` |

Directions in sprite keys are names: `down up left right`. Human anims: `idle`(2) `walk`(4) `use`(3) `hurt`(1) `sit`(1).
