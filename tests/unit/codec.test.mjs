import test from 'node:test';
import assert from 'node:assert/strict';
import { Chunk } from '../../src/world/chunk.js';
import { encodeChunkDoc, decodeChunkDoc, packLayers } from '../../src/save/codec.js';

test('chunk doc round-trips layers, structures and entities', async () => {
  const c = new Chunk(-3, 7);
  for (let i = 0; i < 1024; i++) { c.ground[i] = (i * 7) % 19; c.oreAmt[i] = i * 61 % 65535; c.odata[i] = i & 255; }
  const doc = await encodeChunkDoc(c, [{ i: 5, k: 'campfire', x: -90, y: 230 }], [{ t: 'drop', x: 1.5, y: 2 }], 42);
  assert.equal(doc.n, 42);
  assert.ok(doc.z.length < 20000, 'compressed size ' + doc.z.length);
  const back = await decodeChunkDoc(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(Array.from(back.layers.ground), Array.from(c.ground));
  assert.deepEqual(Array.from(back.layers.oreAmt), Array.from(c.oreAmt));
  assert.equal(back.structs[0].k, 'campfire');
  assert.equal(back.ents[0].t, 'drop');
  assert.equal(packLayers(c).length, 9 * 1024 + 2 * 2048 + 1024);
});
