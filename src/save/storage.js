// Storage backends with one async document interface:
//   getDoc(path) setDoc(path, obj) delDoc(path) listDocs(collectionPath) -> [{id, data}]
// Paths are relative ("worlds/w-abc", "worlds/w-abc/chunks/c1_2", "settings").
// - CloudBackend: claude.ai artifact `db` capability, private per-user subtree data/users/<uid>/...
// - IdbBackend: IndexedDB (standalone file / normal browsers)
// - LsBackend: localStorage
// - MemBackend: nothing persists (last resort; export still works)

const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout ' + label)), ms))]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- cloud (artifact db)
// Document paths must alternate collection/doc. Our relative paths map like this:
//   "settings"                      -> data/users/<uid>/settings
//   "notes"                         -> data/users/<uid>/notes
//   "worlds/w-ID"                   -> data/users/<uid>/w-ID                  (world meta)
//   "worlds/w-ID/chunks/cX_Y"       -> data/users/<uid>/w-ID/chunks/cX_Y      (chunk docs)
export class CloudBackend {
  constructor(db, uid) { this.db = db; this.uid = uid; this.name = 'cloud'; this.base = 'data/users/' + uid; this.writing = new Map(); }
  _abs(path) {
    if (path.startsWith('worlds/')) return this.base + '/' + path.slice(7);
    return this.base + '/' + path;
  }
  async _retry(fn) {
    for (let a = 0; ; a++) {
      try { return await fn(); } catch (e) {
        const code = e && e.code;
        if (a < 2 && (code === 'unavailable' || code === 'resource_exhausted' || !code)) { await sleep(400 + Math.random() * 600 * (a + 1)); continue; }
        throw e;
      }
    }
  }
  // A read may answer from a cached copy (metadata.fromCache) that the store has not confirmed.
  // Saving over the world after such a read could lose newer progress, so ask once more for a
  // confirmed answer before trusting it.
  async _get(make, ms, label) {
    const snap = await this._retry(() => withTimeout(make().get(), ms, label));
    if (snap && snap.metadata && snap.metadata.fromCache) {
      await sleep(1200);
      try { const again = await withTimeout(make().get(), ms, label); if (again) return again; } catch (e) { console.warn('[storage] confirm read', label, e); }
    }
    return snap;
  }
  async getDoc(path) {
    const snap = await this._get(() => this.db.doc(this._abs(path)), 15000, 'get');
    return snap && snap.exists ? JSON.parse(JSON.stringify(snap.data())) : null;
  }
  // One write at a time per document: chain writes to the same path.
  setDoc(path, obj) {
    const prev = this.writing.get(path) || Promise.resolve();
    const p = prev.catch(() => {}).then(() => this._retry(() => withTimeout(this.db.doc(this._abs(path)).set(obj), 20000, 'set')));
    this.writing.set(path, p);
    p.finally(() => { if (this.writing.get(path) === p) this.writing.delete(path); });
    return p;
  }
  async delDoc(path) { await this._retry(() => this.db.doc(this._abs(path)).delete()); }
  // Lists a collection; for chunk collections pages by the numeric field `n`.
  async listDocs(colPath, onPage) {
    let abs;
    if (colPath === 'worlds') abs = this.base;
    else abs = this._abs(colPath);
    const col = this.db.collection(abs);
    const out = [];
    if (colPath === 'worlds') {
      const snap = await this._get(() => col.limit(1000), 20000, 'list');
      for (const d of snap.docs) if (d.id.startsWith('w-')) out.push({ id: d.id, data: JSON.parse(JSON.stringify(d.data())) });
      return out;
    }
    let last = -1;
    for (let page = 0; page < 100; page++) {
      const from = last;
      const snap = await this._get(() => col.where('n', '>', from).orderBy('n').limit(400), 30000, 'page');
      for (const d of snap.docs) { const data = d.data(); out.push({ id: d.id, data }); if (data.n > last) last = data.n; }
      if (onPage) onPage(out.length);
      if (snap.size < 400) break;
    }
    return out;
  }
  async flush() { await Promise.allSettled([...this.writing.values()]); }
}

// ---------------------------------------------------------------- IndexedDB
export class IdbBackend {
  constructor(db) { this.db = db; this.name = 'idb'; }
  static async open() {
    if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
    const db = await withTimeout(new Promise((res, rej) => {
      const r = indexedDB.open('melimos', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('docs'); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    }), 4000, 'idb-open');
    const b = new IdbBackend(db);
    await b.setDoc('__probe', { t: Date.now() }); // throws if writes are not allowed
    return b;
  }
  _tx(mode) { return this.db.transaction('docs', mode).objectStore('docs'); }
  _req(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  async getDoc(path) { const v = await this._req(this._tx('readonly').get(path)); return v == null ? null : v; }
  async setDoc(path, obj) { await this._req(this._tx('readwrite').put(JSON.parse(JSON.stringify(obj)), path)); }
  async delDoc(path) { await this._req(this._tx('readwrite').delete(path)); }
  async listDocs(colPath) {
    const prefix = colPath + '/';
    const range = IDBKeyRange.bound(prefix, prefix + '￿');
    const store = this._tx('readonly');
    const [keys, vals] = await Promise.all([this._req(store.getAllKeys(range)), this._req(store.getAll(range))]);
    const out = [];
    keys.forEach((k, i) => { const rest = k.slice(prefix.length); if (!rest.includes('/')) out.push({ id: rest, data: vals[i] }); });
    return out;
  }
  async flush() {}
}

// ---------------------------------------------------------------- localStorage
export class LsBackend {
  constructor() { this.name = 'local'; this.p = 'melimos:'; }
  static probe() { const k = 'melimos:__probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return new LsBackend(); }
  async getDoc(path) { const s = localStorage.getItem(this.p + path); return s ? JSON.parse(s) : null; }
  async setDoc(path, obj) { localStorage.setItem(this.p + path, JSON.stringify(obj)); }
  async delDoc(path) { localStorage.removeItem(this.p + path); }
  async listDocs(colPath) {
    const prefix = this.p + colPath + '/', out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) out.push({ id: k.slice(prefix.length), data: JSON.parse(localStorage.getItem(k)) });
    }
    return out;
  }
  async flush() {}
}

// ---------------------------------------------------------------- memory
export class MemBackend {
  constructor() { this.name = 'memory'; this.m = new Map(); }
  async getDoc(path) { const v = this.m.get(path); return v ? JSON.parse(v) : null; }
  async setDoc(path, obj) { this.m.set(path, JSON.stringify(obj)); }
  async delDoc(path) { this.m.delete(path); }
  async listDocs(colPath) {
    const prefix = colPath + '/', out = [];
    for (const [k, v] of this.m) if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) out.push({ id: k.slice(prefix.length), data: JSON.parse(v) });
    return out;
  }
  async flush() {}
}

// Picks the best available backend. Inside the claude.ai artifact frame the `db` capability is the
// only storage that survives; a standalone copy of the game uses IndexedDB / localStorage.
export async function openStorage(onStatus = () => {}) {
  const claude = typeof window !== 'undefined' ? window.claude : null;
  if (claude && typeof claude.use === 'function') {
    onStatus('Connecting to your cloud save…');
    try {
      const [db, user] = await withTimeout(Promise.all([claude.use('db'), claude.use('user')]), 25000, 'capabilities');
      const uid = user ? await withTimeout(user.id(), 8000, 'uid') : null;
      if (db && uid) {
        const b = new CloudBackend(db, uid);
        // probe: a read must answer
        await withTimeout(b.getDoc('settings'), 12000, 'probe');
        return b;
      }
    } catch (e) { console.warn('[storage] cloud save unavailable', e); }
  }
  try { return await IdbBackend.open(); } catch (e) { console.warn('[storage] indexedDB unavailable', e && e.message); }
  try { return LsBackend.probe(); } catch (e) { console.warn('[storage] localStorage unavailable', e && e.message); }
  return new MemBackend();
}
