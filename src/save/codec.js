// Binary chunk encoding + compression helpers for saves.
import { LAYERS } from '../world/chunk.js';
import { CHUNK_AREA } from '../config.js';

const LAYER_BYTES = LAYERS.map(([, T]) => T.BYTES_PER_ELEMENT * CHUNK_AREA);
export const RAW_LAYER_SIZE = LAYER_BYTES.reduce((a, b) => a + b, 0);

// All layers of a chunk as one little-endian byte array.
export function packLayers(chunk) {
  const out = new Uint8Array(RAW_LAYER_SIZE);
  let o = 0;
  LAYERS.forEach(([name], i) => {
    const arr = chunk[name];
    out.set(new Uint8Array(arr.buffer, arr.byteOffset, LAYER_BYTES[i]), o);
    o += LAYER_BYTES[i];
  });
  return out;
}
export function unpackLayers(bytes) {
  const res = {};
  let o = 0;
  LAYERS.forEach(([name, T], i) => {
    const n = LAYER_BYTES[i];
    if (o + n <= bytes.length) {
      const copy = new Uint8Array(n); copy.set(bytes.subarray(o, o + n));
      res[name] = new T(copy.buffer);
    }
    o += n;
  });
  return res;
}

const te = new TextEncoder(), td = new TextDecoder();
export const utf8 = (s) => te.encode(s);
export const fromUtf8 = (b) => td.decode(b);

export function concatBytes(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toBase64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  if (typeof btoa === 'function') return btoa(s);
  // Node fallback (tests)
  return Buffer.from(bytes).toString('base64');
}
export function fromBase64(str) {
  if (typeof atob === 'function') {
    const s = atob(str); const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(str, 'base64'));
}
void B64;

export const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

async function pipeThrough(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}
export async function deflate(bytes) {
  if (!canCompress()) return null;
  try { return await pipeThrough(bytes, new CompressionStream('deflate-raw')); } catch (_) {
    try { return await pipeThrough(bytes, new CompressionStream('deflate')); } catch (e) { return null; }
  }
}
export async function inflate(bytes, fmt = 'deflate-raw') {
  return pipeThrough(bytes, new DecompressionStream(fmt));
}

// ---- chunk document (what storage backends persist) ----
// payload = [u32 layersLen][layers][utf8 json {s, e}] -> deflate -> base64
export async function encodeChunkDoc(chunk, structs, ents, seq) {
  const layers = packLayers(chunk);
  const json = utf8(JSON.stringify({ s: structs, e: ents }));
  const head = new Uint8Array(4); new DataView(head.buffer).setUint32(0, layers.length, true);
  const raw = concatBytes([head, layers, json]);
  const comp = await deflate(raw);
  return { v: 1, cx: chunk.cx, cy: chunk.cy, n: seq, t: Math.round(chunk.lastTick || 0), enc: comp ? 'dfr' : 'raw', z: toBase64(comp || raw) };
}
export async function decodeChunkDoc(doc) {
  let raw = fromBase64(doc.z);
  if (doc.enc === 'dfr') raw = await inflate(raw, 'deflate-raw');
  else if (doc.enc === 'dfl') raw = await inflate(raw, 'deflate');
  const n = new DataView(raw.buffer, raw.byteOffset, 4).getUint32(0, true);
  const layers = unpackLayers(raw.subarray(4, 4 + n));
  let extra = { s: [], e: [] };
  try { extra = JSON.parse(fromUtf8(raw.subarray(4 + n))); } catch (e) { console.warn('[save] chunk extras unreadable', e); }
  return { cx: doc.cx, cy: doc.cy, t: doc.t || 0, layers, structs: extra.s || [], ents: extra.e || [] };
}
