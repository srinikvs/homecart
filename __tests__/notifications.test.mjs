import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_PREFS,
  ExpoPushProvider,
  FakePushProvider,
  dispatchPush,
  planPush,
} from '../lib/notifications.ts';

const ctx = { actorId: 'alice', actorName: 'Alice', itemName: 'Milk', listName: 'Groceries', listId: 'l1' };
const recipients = [
  { userId: 'alice', tokens: ['ExponentPushToken[a]'], prefs: null },
  { userId: 'bob', tokens: ['ExponentPushToken[b1]', 'ExponentPushToken[b2]'], prefs: null },
  { userId: 'cara', tokens: ['ExponentPushToken[c]'], prefs: { ...DEFAULT_PREFS, item_added: false } },
  { userId: 'dan', tokens: ['ExponentPushToken[d]'], prefs: { ...DEFAULT_PREFS, enabled: false } },
  { userId: 'eve', tokens: [], prefs: null },
];

test('AC16: item_added notifies opted-in members on every device, never the actor', () => {
  const messages = planPush('item_added', recipients, ctx);
  assert.deepEqual(messages.map((m) => m.to), ['ExponentPushToken[b1]', 'ExponentPushToken[b2]']);
  assert.equal(messages[0].body, 'Alice added Milk');
  assert.equal(messages[0].title, 'Groceries');
  assert.deepEqual(messages[0].data, { event: 'item_added', listId: 'l1' });
});

test('AC16: per-event preference is respected (cara muted item_added, still gets purchases)', () => {
  assert.ok(!planPush('item_added', recipients, ctx).some((m) => m.to.includes('[c]')));
  assert.ok(planPush('item_purchased', recipients, ctx).some((m) => m.to.includes('[c]')));
});

test('AC16: the master switch silences every event', () => {
  for (const event of ['item_added', 'item_purchased', 'reminder_run']) {
    assert.ok(!planPush(event, recipients, ctx).some((m) => m.to.includes('[d]')), event);
  }
});

test('AC16: purchase and reminder messages read correctly; reminders have no actor to exclude', () => {
  assert.equal(planPush('item_purchased', recipients, ctx)[0].body, 'Alice marked Milk as purchased');
  const reminder = planPush('reminder_run', recipients, { ...ctx, actorId: null, actorName: 'Reminder' });
  assert.equal(reminder[0].body, 'Reminder: Milk was added to the list');
  assert.ok(reminder.some((m) => m.to.includes('[a]')));
});

test('AC16: the fake provider records what would be sent; empty plans send nothing', async () => {
  const provider = new FakePushProvider();
  assert.equal(await dispatchPush(provider, []), 0);
  const sent = await dispatchPush(provider, planPush('item_added', recipients, ctx));
  assert.equal(sent, 2);
  assert.equal(provider.sentMessages.length, 2);
});

test('AC16: the Expo provider batches requests and surfaces HTTP failures (injected fetch, no network)', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, size: JSON.parse(init.body).length });
    return { ok: true, status: 200 };
  };
  const provider = new ExpoPushProvider(fakeFetch);
  const messages = Array.from({ length: 250 }, (_, i) => ({ to: `t${i}`, title: 't', body: 'b', data: {} }));
  assert.deepEqual(await provider.send(messages), { sent: 250 });
  assert.deepEqual(calls.map((c) => c.size), [100, 100, 50]);

  const failing = new ExpoPushProvider(async () => ({ ok: false, status: 500 }));
  await assert.rejects(() => failing.send(messages.slice(0, 1)), /500/);
});
