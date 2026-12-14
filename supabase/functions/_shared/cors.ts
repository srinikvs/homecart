// CORS helper shared by the Edge Functions the browser may call (notify, process-reminders).
// An allowed Origin is echoed back (never "*", so it is safe alongside credentials) and
// `Vary: Origin` is always set so caches do not mix responses for different origins.

export const DEV_WEB_ORIGIN = 'https://homecart-dev.pages.dev';
export const ALLOWED_HEADERS = 'authorization, x-client-info, apikey, content-type';
export const ALLOWED_METHODS = 'POST, OPTIONS';
const PREFLIGHT_MAX_AGE_SECONDS = '86400';
const LOCALHOST_ORIGIN = /^http:\/\/localhost(:\d{1,5})?$/;

/**
 * Parse a comma-separated list of extra origins (e.g. the production web origin from the
 * `WEB_ORIGINS` function secret). Invalid or wildcard entries are dropped.
 */
export function parseExtraOrigins(raw: string | undefined | null): string[] {
  return (raw ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => /^https?:\/\/[^*\s]+$/.test(o));
}

export function isAllowedOrigin(origin: string | null | undefined, extraOrigins: readonly string[] = []): boolean {
  if (!origin) return false;
  return origin === DEV_WEB_ORIGIN || LOCALHOST_ORIGIN.test(origin) || extraOrigins.includes(origin);
}

/** CORS response headers for a request origin; the Allow-Origin header is present only if allowed. */
export function corsHeaders(origin: string | null | undefined, extraOrigins: readonly string[] = []): Headers {
  const headers = new Headers({ Vary: 'Origin' });
  if (origin && isAllowedOrigin(origin, extraOrigins)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Headers', ALLOWED_HEADERS);
    headers.set('Access-Control-Allow-Methods', ALLOWED_METHODS);
    headers.set('Access-Control-Max-Age', PREFLIGHT_MAX_AGE_SECONDS);
  }
  return headers;
}

/** Answer an OPTIONS preflight (204 for an allowed origin, 403 otherwise); null for other methods. */
export function handlePreflight(req: Request, extraOrigins: readonly string[] = []): Response | null {
  if (req.method !== 'OPTIONS') return null;
  const origin = req.headers.get('Origin');
  const status = isAllowedOrigin(origin, extraOrigins) ? 204 : 403;
  return new Response(null, { status, headers: corsHeaders(origin, extraOrigins) });
}

/** Copy of `res` with CORS headers added; use on every response, including errors. */
export function withCors(req: Request, res: Response, extraOrigins: readonly string[] = []): Response {
  const headers = new Headers(res.headers);
  corsHeaders(req.headers.get('Origin'), extraOrigins).forEach((value, key) => headers.set(key, value));
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/**
 * Wrap a handler: OPTIONS is answered first, every other response (and any thrown error,
 * as a 500) carries CORS headers.
 */
export function serveWithCors(
  handler: (req: Request) => Promise<Response> | Response,
  extraOrigins: () => readonly string[] = () => [],
): (req: Request) => Promise<Response> {
  return async (req) => {
    const extras = extraOrigins();
    const preflight = handlePreflight(req, extras);
    if (preflight) return preflight;
    try {
      return withCors(req, await handler(req), extras);
    } catch (e) {
      console.error('edge function error', e instanceof Error ? e.message : 'unknown');
      return withCors(req, new Response('Internal error', { status: 500 }), extras);
    }
  };
}
