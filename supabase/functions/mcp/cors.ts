// CORS for the MCP endpoint: the shared helper plus the MCP session/protocol headers.
import { handlePreflight, isAllowedOrigin, withCors } from '../_shared/cors.ts';

export const MCP_HEADERS = ['mcp-session-id', 'mcp-protocol-version'];

function withMcpHeaders(req: Request, res: Response, extras: readonly string[]): Response {
  const origin = req.headers.get('Origin');
  if (!isAllowedOrigin(origin, extras)) return res;
  const headers = new Headers(res.headers);
  const allowed = headers.get('Access-Control-Allow-Headers');
  headers.set('Access-Control-Allow-Headers', [allowed, ...MCP_HEADERS].filter(Boolean).join(', '));
  headers.set('Access-Control-Expose-Headers', [...MCP_HEADERS, 'www-authenticate'].join(', '));
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** Like serveWithCors from _shared/cors.ts, with the MCP headers allowed and exposed. */
export function serveMcpWithCors(
  handler: (req: Request) => Promise<Response> | Response,
  extraOrigins: () => readonly string[] = () => [],
): (req: Request) => Promise<Response> {
  return async (req) => {
    const extras = extraOrigins();
    const preflight = handlePreflight(req, extras);
    if (preflight) return withMcpHeaders(req, preflight, extras);
    try {
      return withMcpHeaders(req, withCors(req, await handler(req), extras), extras);
    } catch (e) {
      console.error('mcp function error', e instanceof Error ? e.name : 'unknown');
      return withMcpHeaders(req, withCors(req, new Response('Internal error', { status: 500 }), extras), extras);
    }
  };
}
