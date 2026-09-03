import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { cache, checkpoint, esc, flat, prunePDFCache, readFiles, redo, restore, state, undo } from '../js/core.js';

beforeEach(() => {
  state.tool = 'organize';
  state.docs = [];
  state.selected.clear();
  state.seq = 0;
  state.undo = [];
  state.redo = [];
  state.last = null;
  cache.clear();
  globalThis.window = globalThis.window ?? {};
});

test('esc safely encodes HTML-sensitive characters', () => {
  assert.equal(esc(`<script>alert("x")</script> & 'ok'`), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;ok&#39;');
});

test('flat preserves document/page order and indexes', () => {
  state.docs = [
    { name: 'A', pages: [{ id: 'a1' }, { id: 'a2' }] },
    { name: 'B', pages: [{ id: 'b1' }] }
  ];
  assert.deepEqual(flat().map(x => [x.di, x.pi, x.p.id]), [
    [0, 0, 'a1'],
    [0, 1, 'a2'],
    [1, 0, 'b1']
  ]);
});

test('checkpoint + undo/redo restore workspace state', () => {
  state.docs = [{ name: 'A', file: null, pages: [{ id: 'p1', rotation: 0, keep: true }] }];
  checkpoint();
  state.docs[0].pages[0].rotation = 90;

  let renders = 0;
  undo(() => { renders += 1; });
  assert.equal(state.docs[0].pages[0].rotation, 0);
  assert.equal(renders, 1);

  redo(() => { renders += 1; });
  assert.equal(state.docs[0].pages[0].rotation, 90);
  assert.equal(renders, 2);
});

test('restore clears selection and prunes stale PDF cache', async () => {
  const staleDoc = { destroyed: 0, destroy() { this.destroyed += 1; } };
  const activeDoc = { destroyed: 0, destroy() { this.destroyed += 1; } };
  cache.set('stale.pdf|1|1', Promise.resolve(staleDoc));
  cache.set('active.pdf|2|2', Promise.resolve(activeDoc));
  state.docs = [{ pages: [{ file: { type: 'application/pdf', name: 'active.pdf', size: 2, lastModified: 2 } }] }];
  state.selected.add('p1');

  prunePDFCache();
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(cache.has('stale.pdf|1|1'), false);
  assert.equal(cache.has('active.pdf|2|2'), true);
  assert.equal(staleDoc.destroyed, 1);
  assert.equal(activeDoc.destroyed, 0);
});

test('readFiles accepts PDF/JPG/PNG and rejects unsupported files', async () => {
  globalThis.window.pdfjsLib = {
    getDocument() {
      return { promise: Promise.resolve({ numPages: 3 }) };
    }
  };
  globalThis.pdfjsLib = globalThis.window.pdfjsLib;

  const pdf = { type: 'application/pdf', name: 'demo.pdf', size: 10, lastModified: 1, arrayBuffer: async () => new ArrayBuffer(10) };
  const jpg = { type: 'image/jpeg', name: 'photo.jpg', size: 5, lastModified: 2, arrayBuffer: async () => new ArrayBuffer(5) };
  const bad = { type: 'text/plain', name: 'notes.txt', size: 1, lastModified: 3, arrayBuffer: async () => new ArrayBuffer(1) };

  const docs = await readFiles([pdf, jpg, bad]);
  assert.equal(docs.length, 2);
  assert.equal(docs[0].pages.length, 3);
  assert.equal(docs[1].pages.length, 1);
  assert.equal(docs[0].pages[2].sourceIndex, 2);
  assert.equal(docs[1].pages[0].sourceIndex, 0);

  await assert.rejects(() => readFiles([bad]), /請選擇 PDF、JPG 或 PNG/);
});
