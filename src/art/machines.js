// Machine & automation sprites (logistics, production, power) + their icons.
// research_terminal belongs to the structures agent (not drawn here).
import { beltTile } from './machine_belts.js';
import { splitter, junction, tunnel, arm } from './machine_logi.js';
import * as P from './machine_prod.js';
import * as W from './machine_power.js';
export { WIRE } from './machine_power.js';
import { iconFrom } from './machine_icons.js';
import { Px } from './core.js';

// i:<key> icon sources: [sprite key, crop [x,y,w,h] or null]
const ICONS = {
  conveyor: ['s:conveyor:0:s:2', null], conveyor_fast: ['s:conveyor_fast:0:s:2', null],
  splitter: ['s:splitter:1:2', null], filter_splitter: ['s:filter_splitter:1:2', null], junction: ['s:junction:0:0', null],
  belt_tunnel: ['s:belt_tunnel:3:0', null], arm: ['s:arm:0:2', null], arm_fast: ['s:arm_fast:0:2', null], filter_arm: ['s:filter_arm:0:2', null],
  smelter: ['s:smelter:0:2', null], electric_smelter: ['s:electric_smelter:0:2', null], burner_drill: ['s:burner_drill:1:2', null],
  electric_drill: ['s:electric_drill:1:2', null], pumpjack: ['s:pumpjack:0:1', [0, 0, 32, 46]], fabricator: ['s:fabricator:0:2', null],
  fabricator_mk2: ['s:fabricator_mk2:0:2', null], refinery: ['s:refinery:0:2', null], mixer: ['s:mixer:0:0', null],
  auto_kitchen: ['s:auto_kitchen:0:2', null], bio_reactor: ['s:bio_reactor:0:2', null], burner_generator: ['s:burner_generator:0:2', null],
  solar_panel: ['s:solar_panel:0:0', [0, 0, 32, 30]], wind_turbine: ['s:wind_turbine:0:0', [0, 0, 16, 18]], battery_bank: ['s:battery_bank:0:0', null],
  power_pole: ['s:power_pole:0:0', [0, 0, 16, 16]], power_tower: ['s:power_tower:0:0', [0, 0, 16, 18]],
};

// Engine helpers: held-item position of an arm claw per `${kind}:${rot}:${frame}` (sprite px).
export const ARM_CLAW = {};

function addAlias(S, key, src) { const e = S.get(src); S.add(key, e.img, e.ax, e.ay); }

export function register(S) {
  for (const key of ['conveyor', 'conveyor_fast']) {
    for (let rot = 0; rot < 4; rot++) for (const sh of ['s', 'l', 'r']) for (let f = 0; f < 8; f++) {
      S.add(`s:${key}:${rot}:${sh}:${f}`, beltTile(key, rot, sh, f), 0, 0);
    }
    // generic s:key:rot:frame -> straight belt (ghost previews, generic structure drawing)
    for (let rot = 0; rot < 4; rot++) for (let f = 0; f < 8; f++) addAlias(S, `s:${key}:${rot}:${f}`, `s:${key}:${rot}:s:${f}`);
  }
  for (let rot = 0; rot < 4; rot++) {
    for (let f = 0; f < 4; f++) {
      S.add(`s:splitter:${rot}:${f}`, splitter(rot, f, false), 0, 4);
      S.add(`s:filter_splitter:${rot}:${f}`, splitter(rot, f, true), 0, 4);
      for (const k of ['arm', 'arm_fast', 'filter_arm']) {
        const a = arm(k, rot, f);
        S.add(`s:${k}:${rot}:${f}`, a.p, 0, 10);
        ARM_CLAW[`${k}:${rot}:${f}`] = a.claw;
      }
    }
    // belt tunnel: frame 0 = entrance, frame 1 = exit
    S.add(`s:belt_tunnel:${rot}:0`, tunnel(rot, false), 0, 6);
    S.add(`s:belt_tunnel:${rot}:1`, tunnel(rot, true), 0, 6);
  }
  S.add('s:junction:0:0', junction(), 0, 3);
  // production (fixed orientation)
  for (const [k, fn, top] of [['smelter', P.smelter, 12], ['electric_smelter', P.electricSmelter, 14], ['fabricator', P.fabricator, 14],
    ['fabricator_mk2', P.fabricatorMk2, 16], ['refinery', P.refinery, 26], ['mixer', P.mixer, 14], ['auto_kitchen', P.autoKitchen, 12], ['bio_reactor', P.bioReactor, 18]]) {
    for (let f = 0; f < 4; f++) S.add(`s:${k}:0:${f}`, fn(f), 0, top);
  }
  // production (rotating 2x2: output on the facing side)
  for (let rot = 0; rot < 4; rot++) {
    for (let f = 0; f < 4; f++) {
      S.add(`s:burner_drill:${rot}:${f}`, P.burnerDrill(rot, f), 0, 12);
      S.add(`s:electric_drill:${rot}:${f}`, P.electricDrill(rot, f), 0, 14);
    }
    for (let f = 0; f < 6; f++) S.add(`s:pumpjack:${rot}:${f}`, P.pumpjack(rot, f), 0, 22);
  }
  // power
  for (let f = 0; f < 4; f++) {
    S.add(`s:burner_generator:0:${f}`, W.burnerGenerator(f), 0, 14);
    S.add(`s:wind_turbine:0:${f}`, W.windTurbine(f), 0, 40);
  }
  S.add('s:solar_panel:0:0', W.solarPanel(), 0, 6);
  S.add('s:battery_bank:0:0', W.batteryBank(3), 0, 12);
  for (let c = 0; c <= 5; c++) S.add(`s:battery_bank:0:c${c}`, W.batteryBank(c), 0, 12); // charge levels
  S.add('s:power_pole:0:0', W.powerPole(), 0, 28);
  S.add('s:power_tower:0:0', W.powerTower(), 0, 44);
  // icons (from the not-yet-packed sprite canvases)
  for (const [k, [src, crop]] of Object.entries(ICONS)) {
    const e = S.get(src);
    S.add('i:' + k, iconFrom(Px.fromCanvas(e.img), crop), 0, 0);
  }
}
