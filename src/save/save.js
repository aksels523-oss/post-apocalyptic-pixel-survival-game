// Save manager: world list, load/save of world meta + modified chunks, export/import, settings, notes.
import { openStorage } from './storage.js';
import { encodeChunkDoc, decodeChunkDoc } from './codec.js';
import { ckey, ckeyX, ckeyY } from '../world/world.js';
import { SAVE_VERSION } from '../config.js';

const chunkId = (cx, cy) => `c${cx}_${cy}`;
export const newWorldId = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

export class SaveManager {
  constructor(backend) {
    this.b = backend;
    this.saving = null; this.again = false;
    this.lastSaveAt = 0; this.lastError = null;
    this.onStatus = null; // (state: 'saving'|'saved'|'error', info)
  }
  static async open(onStatus) { return new SaveManager(await openStorage(onStatus)); }
  get kind() { return this.b.name; }
  get persistent() { return this.b.name !== 'memory'; }

  async listWorlds() {
    const docs = await this.b.listDocs('worlds');
    return docs.map((d) => ({ id: d.id.replace(/^w-/, ''), name: d.data.name, day: d.data.day, played: d.data.played, difficulty: d.data.difficulty, savedAt: d.data.savedAt || 0, seed: d.data.seed, look: d.data.look || null }))
      .filter((w) => w.name).sort((a, b) => b.savedAt - a.savedAt);
  }
  async loadWorld(id, onProgress = () => {}) {
    const meta = await this.b.getDoc(`worlds/w-${id}`);
    if (!meta) throw new Error('World not found');
    onProgress('Reading land…', 0);
    const docs = await this.b.listDocs(`worlds/w-${id}/chunks`, (n) => onProgress(`Reading land… ${n}`, 0));
    const chunks = new Map();
    let i = 0;
    // decode in parallel batches
    for (let at = 0; at < docs.length; at += 24) {
      const batch = docs.slice(at, at + 24);
      const dec = await Promise.all(batch.map((d) => decodeChunkDoc(d.data).then((r) => ({ r, n: d.data.n })).catch((e) => { console.warn('[save] bad chunk', d.id, e); return null; })));
      for (const x of dec) if (x) { x.r.seq = x.n; chunks.set(ckey(x.r.cx, x.r.cy), x.r); }
      i += batch.length;
      onProgress('Unpacking land…', i / Math.max(1, docs.length));
    }
    return { meta, chunks };
  }
  async createWorld(meta) {
    await this.b.setDoc(`worlds/w-${meta.id}`, meta);
  }
  async deleteWorld(id) {
    const docs = await this.b.listDocs(`worlds/w-${id}/chunks`);
    for (const d of docs) { try { await this.b.delDoc(`worlds/w-${id}/chunks/${d.id}`); } catch (e) { console.warn(e); } }
    await this.b.delDoc(`worlds/w-${id}`);
  }
  async renameWorld(id, name) {
    const meta = await this.b.getDoc(`worlds/w-${id}`); if (!meta) return;
    meta.name = name; await this.b.setDoc(`worlds/w-${id}`, meta);
  }

  // Serialise everything that changed. game must provide worldId, world, serializeMeta(), chunkExtras(k).
  async save(game, reason = '') {
    if (this.saving) { this.again = true; return this.saving; }
    this.saving = this._save(game, reason).finally(() => {
      this.saving = null;
      if (this.again) { this.again = false; this.save(game, 'again'); }
    });
    return this.saving;
  }
  async _save(game, reason) {
    const w = game.world, id = game.worldId;
    if (!w || !id) return;
    if (this.onStatus) this.onStatus('saving', reason);
    const keys = [...w.dirty]; w.dirty.clear();
    const failed = [];
    try {
      const work = keys.map((k) => async () => {
        const c = w.chunks.get(k); if (!c || !c.modified) return;
        c.dirty = false;
        if (!c.seq) c.seq = game.nextChunkSeq();
        const extras = game.chunkExtras(k);
        const doc = await encodeChunkDoc(c, extras.structs, extras.ents, c.seq);
        try { await this.b.setDoc(`worlds/w-${id}/chunks/${chunkId(ckeyX(k), ckeyY(k))}`, doc); } catch (e) { failed.push(k); throw e; }
      });
      // at most 3 writes in flight
      let next = 0; const errs = [];
      await Promise.all([0, 1, 2].map(async () => { while (next < work.length) { const job = work[next++]; try { await job(); } catch (e) { errs.push(e); } } }));
      const meta = game.serializeMeta();
      meta.savedAt = Date.now(); meta.v = SAVE_VERSION;
      const size = JSON.stringify(meta).length;
      if (size > 230000) console.warn('[save] world meta is large', size);
      await this.b.setDoc(`worlds/w-${id}`, meta);
      if (errs.length) throw errs[0];
      this.lastSaveAt = Date.now(); this.lastError = null;
      if (this.onStatus) this.onStatus('saved', reason);
    } catch (e) {
      for (const k of failed.length ? failed : keys) w.dirty.add(k);
      this.lastError = e;
      console.error('[save] failed', e);
      if (this.onStatus) this.onStatus('error', (e && (e.code || e.message)) || 'unknown');
    }
  }
  async flush() { if (this.saving) await this.saving; await this.b.flush(); }

  // ---- export / import (whole world as one JSON file) ----
  async exportWorld(game) {
    await this.save(game, 'export');
    const id = game.worldId;
    const meta = await this.b.getDoc(`worlds/w-${id}`);
    const docs = await this.b.listDocs(`worlds/w-${id}/chunks`);
    return JSON.stringify({ format: 'melimos-world', v: SAVE_VERSION, exportedAt: Date.now(), meta, chunks: docs.map((d) => d.data) });
  }
  async exportWorldById(id) {
    const meta = await this.b.getDoc(`worlds/w-${id}`);
    const docs = await this.b.listDocs(`worlds/w-${id}/chunks`);
    return JSON.stringify({ format: 'melimos-world', v: SAVE_VERSION, exportedAt: Date.now(), meta, chunks: docs.map((d) => d.data) });
  }
  async importWorld(text) {
    const o = JSON.parse(text);
    if (!o || o.format !== 'melimos-world' || !o.meta) throw new Error('Not a Melimos world file');
    const id = newWorldId();
    const meta = { ...o.meta, id, name: (o.meta.name || 'Imported world').slice(0, 40), savedAt: Date.now() };
    for (const doc of o.chunks || []) {
      if (typeof doc.cx !== 'number' || typeof doc.cy !== 'number' || typeof doc.z !== 'string') continue;
      await this.b.setDoc(`worlds/w-${id}/chunks/${chunkId(doc.cx, doc.cy)}`, doc);
    }
    await this.b.setDoc(`worlds/w-${id}`, meta);
    return id;
  }

  // ---- small per-player docs ----
  async getDoc(name) { try { return await this.b.getDoc(name); } catch (e) { console.warn('[save] read', name, e); return null; } }
  async setDoc(name, obj) { try { await this.b.setDoc(name, obj); return true; } catch (e) { console.warn('[save] write', name, e); return false; } }
}
