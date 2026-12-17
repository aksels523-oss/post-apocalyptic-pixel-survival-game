// Slot inventory. A slot is null or { id, n, d? } (d: per-item data such as mods or water level;
// only used by stack-1 items). Stack sizes come from the item registry.
import { ITEM } from '../data/items.js';

export const stackOf = (id) => (ITEM[id] ? ITEM[id].stack || 99 : 99);

export class Inventory {
  constructor(size, opts = {}) {
    this.size = size;
    this.slots = new Array(size).fill(null);
    this.filter = opts.filter || null;   // (id) => bool : which items may enter
    this.slotMax = opts.slotMax || 0;    // most items one slot holds, whatever the item's stack (gear: 1)
    this.rev = 0;                        // bumps on change (UI refresh)
    this.onChange = null;
  }
  changed() { this.rev++; if (this.onChange) this.onChange(this); }
  resize(n) {
    if (n === this.size) return [];
    const spill = [];
    if (n < this.size) { for (let i = n; i < this.size; i++) if (this.slots[i]) spill.push(this.slots[i]); this.slots.length = n; }
    else for (let i = this.size; i < n; i++) this.slots.push(null);
    this.size = n; this.changed();
    return spill; // caller drops these
  }
  get(i) { return this.slots[i]; }
  set(i, s) { this.slots[i] = s && s.n > 0 ? s : null; this.changed(); }
  accepts(id) { return !!ITEM[id] && (!this.filter || this.filter(id)); }
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.n; return n; }
  has(id, n = 1) { return this.count(id) >= n; }
  isEmpty() { return this.slots.every((s) => !s); }
  freeSlots() { let n = 0; for (const s of this.slots) if (!s) n++; return n; }
  // How many of id could be added.
  room(id) {
    if (!this.accepts(id)) return 0;
    const max = this.maxIn(id); let r = 0;
    for (const s of this.slots) { if (!s) r += max; else if (s.id === id && !s.d) r += Math.max(0, max - s.n); }
    return r;
  }
  canAdd(id, n = 1) { return this.room(id) >= n; }
  maxIn(id) { return this.slotMax ? Math.min(this.slotMax, stackOf(id)) : stackOf(id); }
  // Adds items; returns how many could NOT be added. d: item data (forces separate slot).
  add(id, n = 1, d = null) {
    if (n <= 0) return 0;
    if (!this.accepts(id)) return n;
    const max = this.maxIn(id);
    let left = n;
    if (!d && max > 1) {
      for (const s of this.slots) {
        if (left <= 0) break;
        if (s && s.id === id && !s.d && s.n < max) { const k = Math.min(max - s.n, left); s.n += k; left -= k; }
      }
    }
    for (let i = 0; i < this.size && left > 0; i++) {
      if (!this.slots[i]) {
        const k = Math.min(max, left);
        this.slots[i] = d ? { id, n: k, d: JSON.parse(JSON.stringify(d)) } : { id, n: k };
        left -= k;
      }
    }
    if (left !== n) this.changed();
    return left;
  }
  // Add a whole slot object (keeps d). Returns leftover count.
  addSlot(s) { return s ? this.add(s.id, s.n, s.d || null) : 0; }
  // Removes up to n of id (from the last slots first); returns removed count.
  remove(id, n = 1) {
    let left = n;
    for (let i = this.size - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) { const k = Math.min(s.n, left); s.n -= k; left -= k; if (s.n <= 0) this.slots[i] = null; }
    }
    if (left !== n) this.changed();
    return n - left;
  }
  // Uses up exactly n of id, or nothing when there are fewer. True when it took them.
  // (Use this to pay for something: remove() returns how many it took, not what is missing.)
  take(id, n = 1) { if (n <= 0 || this.count(id) < n) return false; this.remove(id, n); return true; }
  removeAt(i, n = 1) {
    const s = this.slots[i]; if (!s) return null;
    const k = Math.min(n, s.n);
    const out = { id: s.id, n: k, ...(s.d ? { d: s.d } : {}) };
    s.n -= k; if (s.n <= 0) this.slots[i] = null;
    this.changed();
    return out;
  }
  // First slot index holding id (or matching predicate).
  find(pred) { const f = typeof pred === 'string' ? (s) => s.id === pred : pred; for (let i = 0; i < this.size; i++) if (this.slots[i] && f(this.slots[i])) return i; return -1; }
  // All item ids with counts.
  totals() { const m = new Map(); for (const s of this.slots) if (s) m.set(s.id, (m.get(s.id) || 0) + s.n); return m; }
  // Takes everything out (for dropping on death etc.).
  takeAll() { const out = this.slots.filter(Boolean); this.slots.fill(null); this.changed(); return out; }
  sort(order) {
    const all = this.takeAll();
    const key = (s) => { const it = ITEM[s.id]; return (order ? order(it) : 0) + '|' + (it ? it.cat + '|' + it.name : s.id); };
    all.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    for (const s of all) this.addSlot(s);
  }
  toJSON() { return this.slots.map((s) => (s ? (s.d ? [s.id, s.n, s.d] : [s.id, s.n]) : 0)); }
  load(arr) {
    if (!Array.isArray(arr)) return this;
    for (let i = 0; i < this.size; i++) {
      const v = arr[i];
      this.slots[i] = v && ITEM[v[0]] ? (v[2] ? { id: v[0], n: v[1], d: v[2] } : { id: v[0], n: v[1] }) : null;
    }
    this.changed();
    return this;
  }
}

// Move as much as possible of slot i from inventory a into b. Returns moved count.
export function transferSlot(a, i, b) {
  const s = a.slots[i]; if (!s) return 0;
  const left = b.add(s.id, s.n, s.d || null);
  const moved = s.n - left;
  if (moved > 0) { s.n = left; if (s.n <= 0) a.slots[i] = null; a.changed(); }
  return moved;
}
// Total of an item across several inventories.
export function countIn(invs, id) { let n = 0; for (const v of invs) if (v) n += v.count(id); return n; }
// Remove n of id spread across several inventories (in order). Returns removed.
export function removeFrom(invs, id, n) { let left = n; for (const v of invs) { if (!v || left <= 0) continue; left -= v.remove(id, left); } return n - left; }
