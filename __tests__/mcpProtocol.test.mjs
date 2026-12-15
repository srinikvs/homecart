import assert from 'node:assert/strict';
import test from 'node:test';

import { serveMcpWithCors } from '../supabase/functions/mcp/cors.ts';
import { createMcpHandler, SERVER_INFO } from '../supabase/functions/mcp/protocol.ts';
import { createRateLimiter } from '../supabase/functions/mcp/rateLimit.ts';
import { TOOLS } from '../supabase/functions/mcp/tools.ts';
import { DEV_WEB_ORIGIN } from '../supabase/functions/_shared/cors.ts';
import { addRow, createFakeRepo, createStore, createTestServer, LIST_1, USER_A } from './helpers/mcpFakes.mjs';

const ALL_TOOL_ARGS = {
  list_households: {},
  get_list: { list_id: LIST_1 },
  add_item: { list_id: LIST_1, name: 'MCP milk' },
  remove_item: { list_id: LIST_1, name: 'MCP milk' },
  update_quantity: { list_id: LIST_1, name: 'MCP milk', quantity: 2 },
  checkout: { list_id: LIST_1 },
};

test('AC1: initialize, then tools/list shows exactly six tools with input and output schemas', async () => {
  const s = createTestServer(createStore());

  const init = await s.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
  assert.equal(init.res.status, 200);
  assert.equal(init.body.result.protocolVersion, '2025-06-18');
  assert.deepEqual(init.body.result.serverInfo, SERVER_INFO);
  assert.ok(init.body.result.capabilities.tools);

  const list = await s.rpc('tools/list');
  const tools = list.body.result.tools;
  assert.deepEqual(tools.map((t) => t.name).sort(), Object.keys(ALL_TOOL_ARGS).sort());
  for (const t of tools) {
    assert.equal(t.inputSchema.type, 'object', t.name);
    assert.equal(t.outputSchema.type, 'object', t.name);
    assert.ok(t.description.length > 10, t.name);
  }
});

test('initialize falls back to the newest supported protocol version for an unknown one', async () => {
  const s = createTestServer(createStore());
  const { body } = await s.rpc('initialize', { protocolVersion: '1999-01-01' });
  assert.equal(body.result.protocolVersion, '2025-06-18');
});

test('a tool result carries structuredContent plus a short text summary', async () => {
  const s = createTestServer(createStore());
  const { body } = await s.rpc('tools/call', { name: 'list_households', arguments: {} });
  assert.equal(body.result.content[0].type, 'text');
  assert.ok(body.result.structuredContent.households);
});

test('ping, notifications and unknown methods follow JSON-RPC', async () => {
  const s = createTestServer(createStore());
  assert.deepEqual((await s.rpc('ping')).body.result, {});

  const note = await s.request({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(note.status, 202);

  const unknown = await s.rpc('resources/list');
  assert.equal(unknown.body.error.code, -32601);
});

test('protocol failures are JSON-RPC errors: bad JSON, bad envelope, unknown tool', async () => {
  const s = createTestServer(createStore());

  const parse = await s.request('{not json');
  assert.equal(parse.status, 400);
  assert.equal((await parse.json()).error.code, -32700);

  const batch = await s.request([{ jsonrpc: '2.0', id: 1, method: 'ping' }]);
  assert.equal((await batch.json()).error.code, -32600);

  const noVersion = await s.request({ id: 1, method: 'ping' });
  assert.equal((await noVersion.json()).error.code, -32600);

  const unknownTool = await s.rpc('tools/call', { name: 'drop_database', arguments: {} });
  assert.equal(unknownTool.body.error.code, -32602);
  assert.equal(unknownTool.body.result, undefined);
});

test('only POST is accepted', async () => {
  const s = createTestServer(createStore());
  const res = await s.handler(new Request('https://example.test/mcp', { method: 'GET', headers: { Authorization: 'Bearer test-token-user-a' } }));
  assert.equal(res.status, 405);
});

// ---------------------------------------------------------------- AC2 authentication

test('AC2: no token, wrong scheme, unknown or tampered token all return 401 and run no tool', async () => {
  const store = createStore();
  const s = createTestServer(store);
  const addCall = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'add_item', arguments: ALL_TOOL_ARGS.add_item } };

  for (const [label, token, headers] of [
    ['no token', null, {}],
    ['wrong scheme', null, { Authorization: 'Basic dGVzdDp0ZXN0' }],
    ['unknown token', 'test-token-unknown', {}],
    ['tampered token', 'test-token-user-a.tampered', {}],
    ['empty bearer', null, { Authorization: 'Bearer ' }],
  ]) {
    const res = await s.request(addCall, token, headers);
    assert.equal(res.status, 401, label);
    assert.match(res.headers.get('WWW-Authenticate'), /^Bearer/, label);
    assert.equal((await res.json()).code, 'UNAUTHENTICATED', label);
  }
  assert.equal(store.items.length, 0);
});

test('AC2: a throwing authenticator is treated as unauthenticated, not as a server error', async () => {
  const handler = createMcpHandler({
    authenticate: async () => {
      throw new Error('auth backend down');
    },
    rateLimiter: createRateLimiter(),
    log: () => {},
  });
  const res = await handler(
    new Request('https://example.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer test-token-user-a' }, body: '{}' }),
  );
  assert.equal(res.status, 401);
});

// ---------------------------------------------------------------- rate limit

test('every tool returns RATE_LIMITED once the per-user limit is used up, and other users are unaffected', async () => {
  for (const [name, args] of Object.entries(ALL_TOOL_ARGS)) {
    const store = createStore();
    addRow(store, LIST_1, { name: 'MCP milk' });
    const s = createTestServer(store, { limit: 1 });

    await s.call('list_households', {}); // uses the single allowed call
    const limited = await s.call(name, args);
    assert.equal(limited.isError, true, name);
    assert.equal(limited.structuredContent.code, 'RATE_LIMITED', name);

    const other = await s.call('list_households', {}, 'test-token-user-b');
    assert.equal(other.isError, undefined, `${name}: another user is not limited`);
  }
});

test('rate limited calls change nothing', async () => {
  const store = createStore();
  const s = createTestServer(store, { limit: 1 });
  await s.call('list_households', {});
  await s.call('add_item', ALL_TOOL_ARGS.add_item);
  assert.equal(store.items.length, 0);
});

test('the default limit is 60 tool calls per minute per user, counted per sliding window', () => {
  let now = 0;
  const limiter = createRateLimiter({ now: () => now });
  for (let i = 0; i < 60; i += 1) assert.equal(limiter.allow('user-1'), true, `call ${i + 1}`);
  assert.equal(limiter.allow('user-1'), false);
  assert.equal(limiter.allow('user-2'), true);
  now = 60_001;
  assert.equal(limiter.allow('user-1'), true);
});

test('protocol requests that are not tool calls do not use the rate limit', async () => {
  const s = createTestServer(createStore(), { limit: 1 });
  for (let i = 0; i < 5; i += 1) await s.rpc('tools/list');
  assert.equal((await s.call('list_households', {})).isError, undefined);
});

// ---------------------------------------------------------------- AC18 no secrets

test('AC18: an unexpected failure returns INTERNAL_ERROR with a request id and leaks nothing', async () => {
  const logs = [];
  const handler = createMcpHandler({
    authenticate: async () => ({
      userId: USER_A,
      repo: {
        ...createFakeRepo(createStore(), USER_A),
        getList: async () => {
          throw new Error('select * from lists where token = test-token-user-a at /srv/secret/path.ts:12');
        },
      },
      notify: async () => {},
    }),
    rateLimiter: createRateLimiter(),
    log: (message, fields) => logs.push({ message, ...fields }),
    newRequestId: () => 'req-test-1',
  });
  const res = await handler(
    new Request('https://example.test/mcp', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token-user-a' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_list', arguments: { list_id: LIST_1 } } }),
    }),
  );
  const body = await res.json();

  assert.equal(body.result.isError, true);
  assert.equal(body.result.structuredContent.code, 'INTERNAL_ERROR');
  assert.match(body.result.structuredContent.message, /req-test-1/);
  for (const text of [JSON.stringify(body), JSON.stringify(logs)]) {
    assert.ok(!text.includes('test-token-user-a'));
    assert.ok(!text.includes('select *'));
    assert.ok(!text.includes('/srv/'));
  }
  assert.equal(logs[0].requestId, 'req-test-1');
});

test('AC18: tool output never contains the bearer token', async () => {
  const store = createStore();
  const s = createTestServer(store);
  const outputs = await Promise.all(
    Object.entries(ALL_TOOL_ARGS).map(async ([name, args]) => JSON.stringify(await s.call(name, args, 'test-token-user-b'))),
  );
  assert.ok(outputs.every((o) => !o.includes('test-token-user-b')));
  assert.ok(s.logs.every((l) => !JSON.stringify(l).includes('test-token')));
});

test('tools/list only advertises tools that exist', () => {
  assert.equal(TOOLS.length, 6);
});

// ---------------------------------------------------------------- CORS

test('CORS: an allowed origin gets the MCP headers allowed and exposed; others get none', async () => {
  const handler = serveMcpWithCors(async () => new Response('{}', { status: 200 }));

  const preflight = await handler(new Request('https://x.test/mcp', { method: 'OPTIONS', headers: { Origin: DEV_WEB_ORIGIN } }));
  assert.equal(preflight.status, 204);
  const allowed = preflight.headers.get('Access-Control-Allow-Headers');
  assert.ok(allowed.includes('mcp-session-id') && allowed.includes('mcp-protocol-version') && allowed.includes('authorization'));

  const res = await handler(new Request('https://x.test/mcp', { method: 'POST', headers: { Origin: DEV_WEB_ORIGIN } }));
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), DEV_WEB_ORIGIN);
  assert.ok(res.headers.get('Access-Control-Expose-Headers').includes('mcp-session-id'));

  const evil = await handler(new Request('https://x.test/mcp', { method: 'POST', headers: { Origin: 'https://evil.example' } }));
  assert.equal(evil.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(evil.headers.get('Access-Control-Expose-Headers'), null);
});

test('CORS: a handler that throws answers 500 without details', async () => {
  const handler = serveMcpWithCors(async () => {
    throw new Error('secret detail');
  });
  const res = await handler(new Request('https://x.test/mcp', { method: 'POST' }));
  assert.equal(res.status, 500);
  assert.equal(await res.text(), 'Internal error');
});
