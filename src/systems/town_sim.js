// A living town, one day at a time: food and materials come in, people eat, newcomers arrive
// when there is food and a free bed (and leave when there is not), builders raise the town's
// plan piece by piece (town_plan.js), raiders from nearby camps test the walls, and a chronicle
// writes it all down. Pure and deterministic: the same record, plan and day give the same
// result. The towns system (towns.js) runs a day at dawn, and every day nobody was there to see.
//
// A record (saved): { id, name, faction, x0, y0, seed, first, founded, day, built, prog, paid,
//   budget, work, broken: [pieceId], rprog, stock: {food, wood, stone, metal}, people: [person],
//   hungry, log: [[day, text]], known, nextId, fest, raid }
// A person: { id, n: name, r: role, s: look seed, t: trait, d: day they came }
import { hash2, RNG } from '../util/rng.js';
import { FACTIONS, ROLE_ORDER, SIM, FESTIVALS } from '../data/towns.js';
import { SETTLER_NAMES, SETTLER_TRAITS } from '../data/lore.js';
import { CHRONICLE } from '../data/townlore.js';

// pieces worth a line in the chronicle when they are finished
const NOTABLE = new Set(['cabin', 'house', 'workshop', 'store', 'inn', 'special', 'lookout', 'fountain', 'statue', 'post', 'stall',
  'gates0', 'gates1', 'gates2', 'lamps1', 'lamps2', 'road2', 'road3', 'garden', 'orchard', 'benches', 'pave3']);
// pieces raiders can break (not roads, paving or the well)
const BREAKABLE = new Set(['house', 'field', 'wall', 'workshop', 'store', 'inn', 'special', 'lookout', 'garden', 'yard', 'lamps']);
const LOG_MAX = 40;
const BUDGET_MAX_DAYS = 2;

export const stage0Count = (plan) => { const i = plan.pieces.findIndex((p) => p.stage > 0); return i < 0 ? plan.pieces.length : i; };
// how old a town is when the player first comes near it (days)
export const townAge = (site) => (site.first ? 30 : 6 + (site.seed % 55));

// Does piece p stand when `built` pieces are done and the next one has (started) or has not begun?
export function isActive(p, built, started) {
  if (p.id >= built) return false;
  if (p.replacedBy >= 0 && (p.replacedBy < built || (p.replacedBy === built && started))) return false;
  return true;
}
// beds, food, defence and guest beds of everything standing (a broken piece half-works, no beds)
export function townStats(rec, plan) {
  let beds = 0, food = 0, def = 0, guest = 0;
  const broken = new Set(rec.broken);
  for (let i = 0; i < rec.built && i < plan.pieces.length; i++) {
    const p = plan.pieces[i];
    if (!isActive(p, rec.built, rec.paid)) continue;
    const b = broken.has(p.id);
    if (!b) { beds += p.beds; guest += p.guestBeds || 0; }
    food += p.food * (b ? 0.5 : 1); def += p.def * (b ? 0.5 : 1);
  }
  return { beds, food, def, guest };
}
export function countRoles(rec) { const c = {}; for (const p of rec.people) c[p.r] = (c[p.r] || 0) + 1; return c; }

// the job a newcomer takes: the first one the faction's order says is missing
export function nextRole(rec) {
  if (!rec.people.some((p) => p.r === 'elder')) return 'elder';
  const order = ROLE_ORDER[rec.faction] || ROLE_ORDER.caravan, have = countRoles(rec);
  for (let i = 0; i < 96; i++) { const role = order[i % order.length]; have[role] = (have[role] || 0) - 1; if (have[role] < 0) return role; }
  return 'gatherer';
}
export function addPerson(rec, r, day, role) {
  const used = new Set(rec.people.map((p) => p.n));
  let n = r.pick(SETTLER_NAMES);
  for (let t = 0; t < 40 && used.has(n); t++) n = r.pick(SETTLER_NAMES);
  const p = { id: rec.nextId++, n, r: role || nextRole(rec), s: r.int(1, 0x7ffffffe), t: r.pick(SETTLER_TRAITS).key, d: day };
  rec.people.push(p);
  return p;
}

// a chronicle line: template kind, filled in, kept in the town's log
export function chronicle(rec, d, kind, vars = {}) {
  const list = CHRONICLE[kind]; if (!list || !list.length) return null;
  const t = list[hash2(rec.seed, d, kind.length * 31 + rec.log.length) % list.length];
  const text = t.replace(/\{(\w+)\}/g, (m, k) => (k === 'town' ? rec.name : k === 'faction' ? FACTIONS[rec.faction].name : vars[k] !== undefined ? String(vars[k]) : m));
  rec.log.push([d, text]);
  if (rec.log.length > LOG_MAX) rec.log.splice(0, rec.log.length - LOG_MAX);
  return { k: kind, d, text };
}

export function newTown(site, plan, today) {
  const age = townAge(site);
  const rec = {
    id: site.id, name: site.name, faction: site.faction, x0: site.x0, y0: site.y0, seed: site.seed, first: !!site.first,
    founded: today - age, day: today - age, built: stage0Count(plan), prog: 0, paid: false, budget: 0, work: 0,
    broken: [], rprog: 0, stock: { food: 24, wood: 30, stone: 12, metal: 2 },
    people: [], hungry: 0, log: [], known: false, nextId: 1, fest: -99, raid: null,
  };
  const r = new RNG(hash2(site.seed, 0xf0d, 1));
  for (let k = 0; k < 3; k++) addPerson(rec, r, rec.founded);
  chronicle(rec, rec.founded, 'founded', { n: 3 });
  return rec;
}

// the builders' work points for a day
export function workFor(rec) {
  const roles = countRoles(rec);
  return (SIM.workBase + SIM.workPer * rec.people.length * 0.5 + (roles.builder || 0) * 2) * (rec.hungry ? 0.5 : 1);
}
const canPay = (S, c) => S.wood >= c.wood && S.stone >= c.stone && S.metal >= c.metal;

// Spend up to `amount` of the day's work: repairs first, then the next pieces of the plan (paid for
// when they are started). Returns chronicle events for what got finished.
export function spendWork(rec, plan, amount, d, out = []) {
  amount = Math.max(0, Math.min(amount, rec.budget));
  rec.budget -= amount;
  // the day after a raid is for the hurt and the dead-tired: repairs start the day after that
  while (amount > 1e-9 && rec.broken.length && d > (rec.hitDay ?? -999) + 1) {
    const p = plan.pieces[rec.broken[0]];
    if (!p) { rec.broken.shift(); continue; }
    const need = Math.max(2, p.work * 0.5), use = Math.min(amount, need - rec.rprog);
    rec.rprog += use; amount -= use;
    if (rec.rprog >= need - 1e-6) { rec.broken.shift(); rec.rprog = 0; const e = chronicle(rec, d, 'repaired', { what: p.name }); if (e) out.push(e); }
  }
  while (amount > 1e-9 && rec.built < plan.pieces.length) {
    const p = plan.pieces[rec.built];
    if (!rec.paid) {
      if (!canPay(rec.stock, p.cost)) break;            // waiting for materials
      rec.stock.wood -= p.cost.wood; rec.stock.stone -= p.cost.stone; rec.stock.metal -= p.cost.metal;
      rec.paid = true;
    }
    const use = Math.min(amount, p.work - rec.prog);
    rec.prog += use; amount -= use;
    if (rec.prog >= p.work - 1e-6) {
      rec.built++; rec.prog = 0; rec.paid = false;
      out.push({ k: 'piece', d, id: p.id });
      if (NOTABLE.has(p.key)) { const e = chronicle(rec, d, 'built', { what: p.name }); if (e) out.push(e); }
    }
  }
  rec.budget += amount;   // what could not be used (no materials yet) waits
  return out;
}

// A raid comes to a head: the town's defence (walls, lookouts, guards, everyone else, and `help`
// from the player) against the raiders' strength. A lost fight breaks a piece or two and costs food.
export function resolveRaid(rec, plan, d, camp, strength, help = 0, out = []) {
  const st = townStats(rec, plan), roles = countRoles(rec);
  const r = new RNG(hash2(rec.seed, d, 0x4a1d));
  const defence = st.def + (roles.guard || 0) * 1.5 + rec.people.length * 0.15 + help;
  if (defence >= strength) {
    const e = chronicle(rec, d, help > 0 ? 'raid_helped' : 'raid_held', { camp }); if (e) out.push({ ...e, held: true, helped: help > 0 });
    return out;
  }
  const broken = new Set(rec.broken), cand = [];
  for (let i = 0; i < rec.built; i++) { const p = plan.pieces[i]; if (isActive(p, rec.built, rec.paid) && !broken.has(p.id) && BREAKABLE.has(p.kind)) cand.push(p); }
  const hit = [];
  for (let k = 1 + (r.next() < 0.45 ? 1 : 0); k > 0 && cand.length; k--) hit.push(cand.splice(r.int(0, cand.length - 1), 1)[0]);
  for (const p of hit) rec.broken.push(p.id);
  rec.hitDay = d;
  rec.stock.food = Math.round(rec.stock.food * 0.7); rec.stock.metal = Math.round(rec.stock.metal * 0.6 * 10) / 10;
  const e = chronicle(rec, d, 'raid_hit', { camp, what: hit.length ? hit[0].name : 'the gates' }); if (e) out.push({ ...e, held: false, broke: hit.map((p) => p.id) });
  if (rec.people.length > SIM.popMin && r.next() < 0.3) leave(rec, r, d, out);
  return out;
}
function leave(rec, r, d, out) {
  // never the elder, nor anyone you have become friends with (bonds.js); the newest arrivals give up first
  const cand = rec.people.filter((p) => p.r !== 'elder' && !p.stay && !(p.b && (p.b.rom || p.b.a >= 30))).sort((a, b) => b.d - a.d);
  if (!cand.length) return null;
  const p = cand[Math.min(cand.length - 1, r.int(0, 1))];
  rec.people.splice(rec.people.indexOf(p), 1);
  const e = chronicle(rec, d, 'leave', { name: p.n }); if (e) out.push({ ...e, person: p.id });
  return p;
}

// Is day d a festival day at this town?
export function festivalOn(rec, d) {
  const f = FESTIVALS[FACTIONS[rec.faction].festival];
  return !!f && (d - (rec.seed % f.every) + f.every * 1000) % f.every === 0;
}

// One day at the town (the day that starts at dawn of day d).
// ctx: { camps: [{ name }], live: true when the player is there to see it (the system then spends
// the work through the day and plays raids out at night) }
export function simDay(rec, plan, d, ctx = {}) {
  const r = new RNG(hash2(rec.seed, d, 0xda7)), F = FACTIONS[rec.faction], W = F.weights, out = [];
  // yesterday's leftover work first
  if (rec.budget > 0) spendWork(rec, plan, rec.budget, d - 1, out);
  const st = townStats(rec, plan), pop = rec.people.length, roles = countRoles(rec), S = rec.stock;
  // food and materials
  const blight = st.food > 0 && r.next() < 0.05;
  S.food += (st.food * (blight ? 0.35 : 1) + (roles.farmer || 0) * 0.8) * W.food + pop * 0.45;
  S.wood += (SIM.wood[0] + SIM.wood[1] * pop + (roles.gatherer || 0) * 1.5) * W.wood;
  S.stone += (SIM.stone[0] + SIM.stone[1] * pop + (roles.gatherer || 0)) * W.stone;
  S.metal += (SIM.metal[0] + SIM.metal[1] * pop + (roles.mechanic || 0) * 0.4) * W.metal;
  if (blight) { const e = chronicle(rec, d, 'blight'); if (e) out.push(e); }
  S.food -= pop * SIM.eat;
  if (S.food < 0) { S.food = 0; rec.hungry++; if (rec.hungry === 2) { const e = chronicle(rec, d, 'hungry'); if (e) out.push(e); } } else rec.hungry = 0;
  for (const k of Object.keys(SIM.stockCap)) S[k] = Math.round(Math.min(SIM.stockCap[k], Math.max(0, S[k])) * 10) / 10;
  // people come and go
  const fest = festivalOn(rec, d) && pop >= 5;
  if (rec.hungry >= 2 && pop > SIM.popMin) { if (r.next() < 0.5) leave(rec, r, d, out); }
  else if (S.food > pop * 2.5 && st.beds > pop && pop < SIM.popMax && r.next() < (fest ? 0.6 : 0.4)) {
    const p = addPerson(rec, r, d);
    const e = chronicle(rec, d, 'arrive', { name: p.n }); if (e) out.push({ ...e, person: p.id });
  }
  // the builders' day
  rec.work = workFor(rec);
  rec.budget = Math.min(rec.budget + rec.work, rec.work * BUDGET_MAX_DAYS);
  if (!ctx.live) spendWork(rec, plan, rec.budget, d, out);
  // raids
  const camps = ctx.camps || [];
  if (d - rec.founded > 3 && !rec.raid) {
    const n = Math.min(4, camps.length), chance = n ? 0.05 + 0.025 * n : 0.012;
    if (r.next() < chance) {
      const camp = n ? camps[r.int(0, camps.length - 1)].name : 'wandering raiders';
      const strength = 2 + 1.5 * n + r.next() * 4 + Math.min(4, (d - rec.founded) / 12);
      if (ctx.live) rec.raid = { d, camp, str: Math.round(strength * 10) / 10 };
      else resolveRaid(rec, plan, d, camp, strength, 0, out);
    }
  }
  if (fest) { rec.fest = d; const e = chronicle(rec, d, 'festival', { what: FESTIVALS[F.festival].name }); if (e) out.push(e); }
  rec.day = d;
  return out;
}

// Run every day from rec.day + 1 up to `today` (at most `cap` of them: a long absence is
// summed up by its last weeks). Returns the events of the days run.
export function catchUp(rec, plan, today, ctx = {}, cap = 60) {
  const out = [];
  if (today - rec.day > cap) rec.day = today - cap;
  for (let d = rec.day + 1; d <= today; d++) out.push(...simDay(rec, plan, d, d === today ? ctx : { ...ctx, live: false }));
  return out;
}
