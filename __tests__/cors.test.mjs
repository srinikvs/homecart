import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ALLOWED_HEADERS,
  DEV_WEB_ORIGIN,
  handlePreflight,
  isAllowedOrigin,
  parseExtraOrigins,
  serveWithCors,
  withCors,
} from '../supabase/functions/_shared/cors.ts';

const PROD = 'https://homecart.example.com';

function preflight(origin) {
  const headers = { 'Access-Control-Request-Method': 'POST' };
  if (origin) headers.Origin = origin;
  return new Request('https://x.supabase.co/functions/v1/notify', { method: 'OPTIONS', headers });
}

test('KAN-55: preflight from the dev web origin returns CORS headers', () => {
  const res = handlePreflight(preflight(DEV_WEB_ORIGIN));
  assert.ok(res);
  assert.ok(res.status === 200 || res.status === 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), DEV_WEB_ORIGIN);
  assert.equal(res.headers.get('Access-Control-Allow-Headers'), ALLOWED_HEADERS);
  assert.match(res.headers.get('Access-Control-Allow-Methods'), /POST/);
  assert.equal(res.headers.get('Vary'), 'Origin');
});

test('KAN-55: localhost on any port and the configured production origin are allowed', () => {
  assert.equal(isAllowedOrigin('http://localhost'), true);
  assert.equal(isAllowedOrigin('http://localhost:8081'), true);
  assert.equal(isAllowedOrigin(PROD, [PROD]), true);
  assert.equal(handlePreflight(preflight(PROD), [PROD]).headers.get('Access-Control-Allow-Origin'), PROD);
});

test('KAN-55: preflight from a disallowed origin is rejected without Allow-Origin', () => {
  for (const origin of ['https://evil.example', 'http://localhost.evil.com', 'https://localhost:3000', PROD]) {
    const res = handlePreflight(preflight(origin));
    assert.equal(res.status, 403, origin);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), null, origin);
    assert.equal(res.headers.get('Vary'), 'Origin');
  }
  assert.equal(handlePreflight(preflight(null)).status, 403);
});

test('KAN-55: never echoes a wildcard and drops wildcard config entries', () => {
  assert.deepEqual(parseExtraOrigins(` ${PROD}/ , *, https://*.example.com, ,`), [PROD]);
  assert.deepEqual(parseExtraOrigins(undefined), []);
  const res = handlePreflight(preflight(DEV_WEB_ORIGIN));
  assert.notEqual(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('KAN-55: non-OPTIONS requests are not treated as preflight', () => {
  assert.equal(handlePreflight(new Request('https://x.test/', { method: 'POST' })), null);
});

test('KAN-55: error responses carry CORS headers', async () => {
  const req = new Request('https://x.test/', { method: 'POST', headers: { Origin: DEV_WEB_ORIGIN } });
  const res = withCors(req, new Response('Unauthorized', { status: 401 }));
  assert.equal(res.status, 401);
  assert.equal(await res.text(), 'Unauthorized');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), DEV_WEB_ORIGIN);
  assert.equal(res.headers.get('Vary'), 'Origin');
});

test('KAN-55: serveWithCors answers OPTIONS first and adds CORS to errors and thrown failures', async () => {
  let calls = 0;
  const handler = serveWithCors((req) => {
    calls += 1;
    if (req.headers.get('x-boom')) throw new Error('boom');
    return new Response('Invalid request', { status: 400 });
  });
  const origin = { Origin: DEV_WEB_ORIGIN };

  const pre = await handler(new Request('https://x.test/', { method: 'OPTIONS', headers: origin }));
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), DEV_WEB_ORIGIN);
  assert.equal(calls, 0, 'preflight must not reach the handler');

  const bad = await handler(new Request('https://x.test/', { method: 'POST', headers: origin }));
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get('Access-Control-Allow-Origin'), DEV_WEB_ORIGIN);

  const boom = await handler(new Request('https://x.test/', { method: 'POST', headers: { ...origin, 'x-boom': '1' } }));
  assert.equal(boom.status, 500);
  assert.equal(boom.headers.get('Access-Control-Allow-Origin'), DEV_WEB_ORIGIN);
});

test('KAN-55: error response for a disallowed origin has no Allow-Origin', () => {
  const req = new Request('https://x.test/', { method: 'POST', headers: { Origin: 'https://evil.example' } });
  const res = withCors(req, new Response('nope', { status: 401 }));
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(res.headers.get('Vary'), 'Origin');
});
