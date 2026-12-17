// Core click actions: attack, pick up, doors, open buildings, search loot, read datapads,
// harvest, chop/mine/clear with the best tool you carry (auto-tool), eat. Systems add more
// (dig, fill, till, plant, water, fish, talk, trade...) through game.actions.register.
import { ITEM } from '../data/items.js';
import { OBJ_BY_ID } from '../data/objects.js';
import { BLOCK_BY_ID } from '../data/blocks.js';
import { LOOT } from '../data/loot.js';
import { ORE_BY_ID } from '../data/ores.js';

const HIT_CD = 0.42;
const HAND_POWER = 5;
const TOOL_WORD = { axe: 'Chop', pick: 'Mine', shovel: 'Dig up', hand: 'Pick', any: 'Break' };

// Best tool of a type in the player's bag: { i, id, def, power } or null. 'multi' counts for all.
export function bestTool(game, type) {
  const inv = game.player.inv;
  let best = null;
  const held = game.player.held;
  for (let i = 0; i < inv.size; i++) {
    const s = inv.slots[i]; if (!s) continue;
    const d = ITEM[s.id]; if (!d || !d.tool) continue;
    const t = d.tool;
    const ok = t.type === type || (t.type === 'multi' && ['axe', 'pick', 'shovel', 'hoe'].includes(type));
    if (!ok) continue;
    let power = t.power;
    const mods = s.d && s.d.mods;
    if (mods) for (const m of mods) { const md = ITEM[m] && ITEM[m].mod; if (md && md.power) power *= 1 + md.power; }
    if (!best || power > best.power || (power === best.power && held === s)) best = { i, id: s.id, def: d, power };
  }
  return best;
}
// Best melee weapon (or null): prefers the held weapon.
export function bestWeapon(game) {
  const p = game.player, held = p.held;
  if (held && ITEM[held.id] && ITEM[held.id].weapon) return { id: held.id, w: ITEM[held.id].weapon, slot: held };
  let best = null;
  for (const s of p.inv.slots) {
    if (!s) continue;
    const w = ITEM[s.id] && ITEM[s.id].weapon; if (!w || w.ranged) continue;
    if (!best || w.dmg > best.w.dmg) best = { id: s.id, w, slot: s };
  }
  return best;
}
// Gathering power against something that wants `tool`.
export function gatherPower(game, tool) {
  if (tool === 'hand' || tool === 'any') { const t = bestTool(game, 'axe') || bestTool(game, 'pick'); return { power: Math.max(HAND_POWER, t ? t.power * 0.6 : 0), tool: t, word: TOOL_WORD[tool] }; }
  const t = bestTool(game, tool);
  if (t) return { power: t.power, tool: t, word: TOOL_WORD[tool] || 'Break' };
  return { power: HAND_POWER * 0.4, tool: null, word: TOOL_WORD[tool] || 'Break', weak: true };
}
export function rollLoot(game, name, mult = 1) {
  const L = LOOT[name]; if (!L) return [];
  const rng = game.rng, out = [];
  const rolls = L.rolls[0] + Math.floor(rng() * (L.rolls[1] - L.rolls[0] + 1));
  const total = L.entries.reduce((a, e) => a + e.w, 0);
  for (let r = 0; r < rolls; r++) {
    let x = rng() * total, e = L.entries[0];
    for (const en of L.entries) { x -= en.w; if (x <= 0) { e = en; break; } }
    if (!ITEM[e.item]) continue;
    const n = Math.max(1, Math.round((e.n[0] + Math.floor(rng() * (e.n[1] - e.n[0] + 1))) * mult));
    out.push([e.item, n]);
  }
  return out;
}
const hostileTeam = (e) => e.team === 'hostile' || e.team === 'raider' || e.team === 'wild';
const facePt = (game, x, y) => { const p = game.player, dx = x - p.x, dy = y - p.y; if (Math.abs(dx) + Math.abs(dy) > 0.01) p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3); };

export function registerCoreActions(game) {
  const A = game.actions;
  const objDmg = new Map(); // "x,y" -> { d, t }
  const dmgOf = (x, y) => { const e = objDmg.get(x + ',' + y); return e && game.world.t - e.t < 30 ? e.d : 0; };

  // ---------------- attack (melee; ranged weapons are handled by the combat system if present)
  A.register({
    id: 'attack', prio: 90,
    test(g, t) {
      const e = t.ent;
      if (!e || e.dead || e.removed || !hostileTeam(e)) return null;
      const w = bestWeapon(g);
      return { label: 'Attack', icon: w ? 'i:' + w.id : 'ui:hand', reach: (w ? w.w.range : 1.1) + e.r + 0.2, repeat: true, cd: w ? w.w.cd : 0.55, entity: true, kind: 'attack' };
    },
    run(g, t) {
      if (g.ask('playerAttack', t.ent) === true) return true; // combat system handled it
      const w = bestWeapon(g), p = g.player;
      facePt(g, t.ent.x, t.ent.y);
      p.swing(0.25);
      g.sfxAt('swing', p.x, p.y);
      const dmg = (w ? w.w.dmg : 4) * (p.effects.well_fed ? 1.1 : 1);
      g.hurt(t.ent, dmg, p, { knock: w && w.w.knock ? 6 * w.w.knock : 5 });
      g.sfxAt('hit', t.ent.x, t.ent.y);
      g.noise(p.x, p.y, 4);
      return !t.ent.dead;
    },
  });
  // ---------------- pick up a drop (walking onto it picks it up)
  A.register({
    id: 'pickup', prio: 85,
    test(g, t) { const e = t.ent; if (!e || e.kind !== 'drop' || e.removed) return null; return { label: e.bag ? 'Pick up your backpack' : 'Pick up ' + (ITEM[e.item.id] ? ITEM[e.item.id].name : ''), reach: 0.9, entity: true, kind: 'interact', icon: 'ui:hand' }; },
    run(g, t) { t.ent.pickDelay = 0; return false; },
  });
  // ---------------- doors
  A.register({
    id: 'door', prio: 70,
    test(g, t) { const d = BLOCK_BY_ID[t.block]; if (!d || !d.door) return null; return { label: g.world.doorOpen(t.x, t.y) ? 'Close door' : 'Open door', reach: 2.4, kind: 'interact', icon: 'ui:hand' }; },
    run(g, t) {
      const w = g.world, open = w.doorOpen(t.x, t.y);
      if (open && g.world.near(t.x + 0.5, t.y + 0.5, 0.8, (e) => !e.removed && e.kind !== 'drop').length) { g.toast('Someone is in the doorway'); return false; }
      w.set('bdata', t.x, t.y, w.bdata(t.x, t.y) ^ 128);
      w.chunkOf(t.x, t.y).rev++;
      if (g.controller) g.controller.doors.delete(t.x + ',' + t.y);
      g.sfxAt(open ? 'door_close' : 'door_open', t.x + 0.5, t.y + 0.5);
      return false;
    },
  });
  // ---------------- buildings: storage, stations, beds... (systems can override with structAction)
  A.register({
    id: 'struct', prio: 60,
    test(g, t) {
      const s = t.struct; if (!s) return null;
      const custom = g.ask('structAction', s, t);
      if (custom !== undefined) return custom ? { reach: 2.6, kind: 'interact', ...custom } : null;
      const k = s.def.kind;
      if (s.inv) return { label: 'Open ' + (s.name || s.def.name), reach: 2.6, kind: 'interact', icon: 'ui:bag' };
      if (k === 'station') return { label: 'Craft at ' + s.def.name, reach: 2.6, kind: 'interact', icon: 'ui:craft' };
      if (k === 'wardrobe') return { label: 'Change your look', reach: 2.6, kind: 'interact', icon: 'ui:person' };
      if (k === 'sign') return { label: s.name ? `“${s.name}” (edit)` : 'Write on sign', reach: 2.6, kind: 'interact', icon: 'ui:notes' };
      if (s.ins || s.outs || s.fuel) return { label: 'Open ' + s.def.name, reach: 2.6, kind: 'interact', icon: 'ui:settings' };
      return null;
    },
    run(g, t) { g.openStruct(t.struct); return false; },
  });
  // ---------------- loot containers in ruins
  A.register({
    id: 'loot', prio: 55,
    test(g, t) {
      const od = OBJ_BY_ID[t.obj]; if (!od || od.interact !== 'loot' || (t.odata & 128)) return null;
      if (od.tool === 'shovel' && !bestTool(g, 'shovel')) return { label: 'Needs a shovel to dig up', reach: 2.2, disabled: 'You need a shovel', kind: 'interact' };
      return { label: 'Search ' + od.name, reach: 2.2, kind: 'interact', icon: 'ui:hand', anim: 'use' };
    },
    run(g, t) {
      const od = OBJ_BY_ID[t.obj], w = g.world;
      w.setOdata(t.x, t.y, t.odata | 128);
      g.player.swing(0.3);
      const got = rollLoot(g, od.loot);
      if (!got.length) g.toast('Nothing useful left here');
      for (const [id, n] of got) g.giveItem(id, n);
      if (got.length) g.toast('Found: ' + got.map(([id, n]) => `${n} ${ITEM[id].name}`).join(', '), { kind: 'good', icon: 'i:' + got[0][0] });
      g.sfxAt('pickup', t.x + 0.5, t.y + 0.5);
      g.events.emit('looted', od, t.x, t.y);
      if (od.tool === 'shovel') w.setObj(t.x, t.y, 0);
      return false;
    },
  });
  // ---------------- datapads / old terminals (lore)
  A.register({
    id: 'lore', prio: 54,
    test(g, t) { const od = OBJ_BY_ID[t.obj]; if (!od || (od.interact !== 'lore' && od.interact !== 'terminal')) return null; if (od.interact === 'terminal' && (t.odata & 128)) return null; return { label: od.interact === 'lore' ? 'Read datapad' : 'Use old terminal', reach: 2.2, kind: 'interact', icon: 'ui:journal' }; },
    run(g, t) {
      const od = OBJ_BY_ID[t.obj], w = g.world;
      if (od.interact === 'lore') w.setObj(t.x, t.y, 0); else w.setOdata(t.x, t.y, t.odata | 128);
      if (od.loot) for (const [id, n] of rollLoot(g, od.loot)) g.giveItem(id, n);
      g.events.emit('loreFound', { x: t.x, y: t.y, kind: od.interact });
      if (!g.sys.people) g.toast('You found an old record. (Journal)', { kind: 'lore', icon: 'ui:journal' });
      g.sfx('notify');
      return false;
    },
  });
  // ---------------- harvest bushes, fruit trees and ripe crops
  A.register({
    id: 'harvest', prio: 50,
    test(g, t) {
      const od = OBJ_BY_ID[t.obj]; if (!od) return null;
      if (od.harvest && !(t.odata & 128)) return { label: 'Pick ' + ITEM[od.harvest.item].name, reach: 2.2, kind: 'interact', icon: 'i:' + od.harvest.item, anim: 'use' };
      if (od.crop && (t.odata & 7) >= 4) return { label: 'Harvest ' + od.name, reach: 2.2, kind: 'interact', icon: 'i:' + od.crop.item, anim: 'use' };
      return null;
    },
    run(g, t) {
      const od = OBJ_BY_ID[t.obj], w = g.world, rng = g.rng;
      const roll = (a) => a[0] + Math.floor(rng() * (a[1] - a[0] + 1));
      g.player.swing(0.3);
      if (od.harvest) {
        g.giveItem(od.harvest.item, roll(od.harvest.n));
        w.setOdata(t.x, t.y, t.odata | 128);
      } else {
        const bonus = t.odata & 16 ? 1 : 0;
        g.giveItem(od.crop.item, roll(od.crop.n) + bonus);
        const sb = roll(od.crop.seedBack || [0, 0]); if (sb > 0) g.giveItem(od.crop.seed, sb);
        w.setObj(t.x, t.y, 0);
        g.events.emit('cropHarvested', od, t.x, t.y);
      }
      g.sfxAt('harvest', t.x + 0.5, t.y + 0.5);
      g.renderer.shakeTile(t.x, t.y);
      return false;
    },
  });
  // ---------------- chop / mine / clear natural objects
  A.register({
    id: 'gather', prio: 40,
    test(g, t) {
      const od = OBJ_BY_ID[t.obj]; if (!od || od.crop || od.interact === 'loot' && !(t.odata & 128) && od.tool === 'shovel') return null;
      const gp = gatherPower(g, od.tool);
      const word = od.tool === 'axe' ? 'Chop' : od.tool === 'pick' ? 'Mine' : od.tool === 'shovel' ? 'Dig' : od.solid ? 'Break' : 'Pick up';
      return { label: `${word} ${od.name}` + (gp.tool ? '' : gp.weak ? ' (slow by hand)' : ''), icon: gp.tool ? 'i:' + gp.tool.id : 'ui:hand', reach: 2.2, repeat: true, cd: HIT_CD, kind: 'gather', anim: 'use' };
    },
    run(g, t) {
      const w = g.world, od = OBJ_BY_ID[w.obj(t.x, t.y)];
      if (!od) return false;
      const gp = gatherPower(g, od.tool), p = g.player;
      facePt(g, t.x + 0.5, t.y + 0.5);
      p.swing(0.3);
      const k = t.x + ',' + t.y;
      const d = dmgOf(t.x, t.y) + gp.power;
      g.renderer.shakeTile(t.x, t.y);
      g.sfxAt(od.tool === 'axe' ? 'chop' : od.tool === 'pick' ? 'mine' : 'harvest', t.x + 0.5, t.y + 0.5, { pitch: 0.9 + g.rng() * 0.2 });
      g.fx.burst(t.x + 0.5, t.y + 0.7, od.color || '#8a6a4a', 3, { speed: 1.4 });
      if (d >= (od.hp || 1)) {
        objDmg.delete(k);
        w.setObj(t.x, t.y, 0);
        g.rollDrops(t.x + 0.5, t.y + 0.5, od.drops, 1);
        g.stats.mined++;
        g.events.emit('objBroken', od, t.x, t.y);
        g.fx.burst(t.x + 0.5, t.y + 0.6, od.color || '#8a6a4a', 10);
        if (od.tall) g.sfxAt('chop', t.x + 0.5, t.y + 0.5, { pitch: 0.6 });
        g.noise(t.x + 0.5, t.y + 0.5, 2);
        return false;
      }
      objDmg.set(k, { d, t: w.t });
      if (objDmg.size > 200) for (const [kk, v] of objDmg) if (w.t - v.t > 30) objDmg.delete(kk);
      return true;
    },
  });
  // ---------------- mine rock & walls
  A.register({
    id: 'mineBlock', prio: 38,
    test(g, t) {
      const d = BLOCK_BY_ID[t.block]; if (!d || d.door) return null;
      const gp = gatherPower(g, d.tool);
      if (!gp.tool && d.tool === 'pick') return { label: `${d.name}: needs a pickaxe`, disabled: 'Craft a stone pickaxe first (C)', reach: 2.4, kind: 'gather' };
      return { label: (d.tool === 'pick' ? 'Mine ' : 'Break ') + d.name, icon: gp.tool ? 'i:' + gp.tool.id : 'ui:hand', reach: 2.4, repeat: true, cd: HIT_CD, kind: 'gather', anim: 'use' };
    },
    run(g, t) {
      const d = BLOCK_BY_ID[g.world.block(t.x, t.y)]; if (!d) return false;
      const gp = gatherPower(g, d.tool), p = g.player;
      facePt(g, t.x + 0.5, t.y + 0.5);
      p.swing(0.3);
      g.sfxAt('mine', t.x + 0.5, t.y + 0.5, { pitch: 0.9 + g.rng() * 0.2 });
      g.fx.burst(t.x + 0.5, t.y + 0.9, d.color || '#8a8a8a', 3, { speed: 1.4 });
      const broke = g.damageBlock(t.x, t.y, d.built && d.tool !== gp.tool?.def?.tool?.type ? gp.power * 0.5 : gp.power, p);
      if (broke) { g.stats.mined++; g.noise(t.x + 0.5, t.y + 0.5, 2); }
      return !broke;
    },
  });
  // ---------------- surface ore deposits by hand (drills take over later). Oil needs a pumpjack.
  const ORE_HP = 36;
  A.register({
    id: 'mineOre', prio: 36,
    test(g, t) {
      if (!t.ore || t.struct || t.block || t.obj) return null;
      const od = ORE_BY_ID[t.ore]; if (!od || od.drill) return null;
      const gp = gatherPower(g, 'pick');
      if (!gp.tool) return { label: `${od.name}: needs a pickaxe`, disabled: 'Craft a stone pickaxe first (C)', reach: 2.4, kind: 'gather' };
      return { label: `Mine ${od.name}`, icon: 'i:' + gp.tool.id, reach: 2.4, repeat: true, cd: HIT_CD, kind: 'gather', anim: 'use' };
    },
    run(g, t) {
      const w = g.world, od = ORE_BY_ID[w.ore(t.x, t.y)];
      if (!od || od.drill || !g.player.inv.canAdd(od.item, 1)) return false;
      const gp = gatherPower(g, 'pick'); if (!gp.tool) return false;
      facePt(g, t.x + 0.5, t.y + 0.5);
      g.player.swing(0.3);
      g.renderer.shakeTile(t.x, t.y);
      g.sfxAt('mine', t.x + 0.5, t.y + 0.5, { pitch: 0.9 + g.rng() * 0.2 });
      g.fx.burst(t.x + 0.5, t.y + 0.7, od.color || '#8a8a8a', 3, { speed: 1.4 });
      const k = 'ore' + t.x + ',' + t.y, e = objDmg.get(k);
      const d = (e && w.t - e.t < 30 ? e.d : 0) + gp.power;
      if (d < ORE_HP * (od.slow || 1)) { objDmg.set(k, { d, t: w.t }); return true; }
      objDmg.delete(k);
      const amt = w.get('oreAmt', t.x, t.y), n = Math.min(amt, 1 + (g.rng() < 0.35 ? 1 : 0));
      if (n > 0) { g.giveItem(od.item, n); g.sfx('pickup', { vol: 0.5 }); }
      w.setOre(t.x, t.y, amt - n > 0 ? od.id : 0, Math.max(0, amt - n));
      g.stats.mined++;
      g.noise(t.x + 0.5, t.y + 0.5, 2);
      return amt - n > 0;   // keeps going while the deposit lasts and the bag has room
    },
  });
  // ---------------- eat / drink what you hold (when nothing else applies)
  A.register({
    id: 'eatHeld', prio: 1,
    test(g, t) { const s = t.slot, d = s && ITEM[s.id]; if (!d || !d.food || t.dist > 1.3) return null; return { label: (d.food.thirst && !d.food.hunger ? 'Drink ' : d.cat === 'med' ? 'Use ' : 'Eat ') + d.name, icon: 'i:' + s.id, reach: 99, kind: 'self' }; },
    run(g, t) { g.consume(t.hot); return false; },
  });
}
