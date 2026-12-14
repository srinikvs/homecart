import assert from 'node:assert/strict';
import test from 'node:test';

import { applyRealtimeChange, deleteOptimistic, removeById, upsertById } from '../lib/itemStore.ts';

const a = { id: 'a', name: 'Apples' };
const b = { id: 'b', name: 'Bread' };

function store(initial) {
  let items = initial;
  return { get: () => items, set: (next) => (items = next) };
}

test('KAN-54: deleting removes the item from state immediately, before the server answers', async () => {
  const s = store([a, b]);
  let release;
  const pending = new Promise((resolve) => (release = resolve));
  const done = deleteOptimistic({
    getItems: s.get,
    setItems: s.set,
    id: 'a',
    remoteDelete: () => pending,
  });
  assert.deepEqual(s.get().map((i) => i.id), ['b']);
  release({ error: null });
  assert.equal(await done, true);
  assert.deepEqual(s.get().map((i) => i.id), ['b']);
});

test('KAN-54: a failed delete restores the item and reports the error', async () => {
  const s = store([a, b]);
  const errors = [];
  const ok = await deleteOptimistic({
    getItems: s.get,
    setItems: s.set,
    id: 'a',
    remoteDelete: async () => ({ error: { message: 'permission denied' } }),
    onError: (m) => errors.push(m),
  });
  assert.equal(ok, false);
  assert.deepEqual(s.get().map((i) => i.id), ['a', 'b']);
  assert.deepEqual(errors, ['permission denied']);
});

test('KAN-54: a thrown network error also rolls back', async () => {
  const s = store([a]);
  const errors = [];
  await deleteOptimistic({
    getItems: s.get,
    setItems: s.set,
    id: 'a',
    remoteDelete: async () => {
      throw new Error('offline');
    },
    onError: (m) => errors.push(m),
  });
  assert.deepEqual(s.get(), [a]);
  assert.deepEqual(errors, ['offline']);
});

test('KAN-54: Realtime DELETE (primary key only) removes the item without a reload', () => {
  const next = applyRealtimeChange([a, b], { eventType: 'DELETE', new: {}, old: { id: 'b' } });
  assert.deepEqual(next.map((i) => i.id), ['a']);
});

test('KAN-54: a Realtime DELETE for an unknown id or without an id changes nothing', () => {
  assert.deepEqual(applyRealtimeChange([a], { eventType: 'DELETE', new: null, old: { id: 'zzz' } }), [a]);
  assert.deepEqual(applyRealtimeChange([a], { eventType: 'DELETE', new: null, old: {} }), [a]);
});

test('Realtime INSERT appends, UPDATE replaces, and a duplicate INSERT does not double up', () => {
  const inserted = applyRealtimeChange([a], { eventType: 'INSERT', new: b, old: null });
  assert.deepEqual(inserted.map((i) => i.id), ['a', 'b']);
  const again = applyRealtimeChange(inserted, { eventType: 'INSERT', new: b, old: null });
  assert.equal(again.length, 2);
  const updated = applyRealtimeChange(inserted, { eventType: 'UPDATE', new: { id: 'a', name: 'Green apples' }, old: null });
  assert.equal(updated[0].name, 'Green apples');
});

test('state helpers return new arrays and never mutate', () => {
  const list = [a, b];
  assert.notEqual(removeById(list, 'zzz'), list);
  assert.notEqual(upsertById(list, a), list);
  assert.deepEqual(list, [a, b]);
});
