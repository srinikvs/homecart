// MCP Streamable HTTP, stateless JSON mode: one endpoint, JSON-RPC 2.0 over POST, JSON replies.
// Authentication and rate limiting happen here, before any tool runs.
import { ToolError } from './errors.ts';
import type { RateLimiter } from './rateLimit.ts';
import { TOOLS } from './tools.ts';
import type { NotifyEvent, NotifyInfo, Repo, ToolContext } from './types.ts';

export const SERVER_INFO = { name: 'homecart-mcp', version: '1.0.0' };
export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'] as const;
export const WWW_AUTHENTICATE = 'Bearer realm="homecart-mcp"';

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

export type Session = {
  userId: string;
  repo: Repo;
  notify: (event: NotifyEvent, info: NotifyInfo) => Promise<void>;
};

export type McpDeps = {
  /** Validate a bearer token; null when missing, expired or invalid. Must not throw secrets. */
  authenticate: (token: string) => Promise<Session | null>;
  rateLimiter: RateLimiter;
  log: (message: string, fields?: Record<string, string | number>) => void;
  newRequestId?: () => string;
};

type JsonRpcId = string | number | null;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

const rpcError = (id: JsonRpcId, code: number, message: string, status = 200) =>
  json({ jsonrpc: '2.0', id, error: { code, message } }, status);

const rpcResult = (id: JsonRpcId, result: unknown) => json({ jsonrpc: '2.0', id, result });

function unauthenticated(): Response {
  return json(
    { code: 'UNAUTHENTICATED', message: 'Missing, expired or invalid access token.' },
    401,
    { 'WWW-Authenticate': WWW_AUTHENTICATE },
  );
}

function bearerToken(req: Request): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '');
  return match ? match[1] : null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function toolError(code: string, message: string) {
  return { content: [{ type: 'text', text: message }], structuredContent: { code, message }, isError: true };
}

async function callTool(params: unknown, session: Session, deps: McpDeps, requestId: string) {
  const p = isObject(params) ? params : {};
  const tool = TOOLS.find((t) => t.name === p.name);
  if (!tool) return null;

  if (!deps.rateLimiter.allow(session.userId)) {
    return toolError('RATE_LIMITED', 'Too many tool calls. The limit is 60 per minute; try again shortly.');
  }
  const ctx: ToolContext = {
    userId: session.userId,
    repo: session.repo,
    notify: session.notify,
    log: (message, fields) => deps.log(message, { requestId, tool: tool.name, ...fields }),
  };
  try {
    const { structured, text } = await tool.run(p.arguments, ctx);
    return { content: [{ type: 'text', text }], structuredContent: structured };
  } catch (e) {
    if (e instanceof ToolError) return toolError(e.code, e.message);
    // Never return or log stack traces, SQL or tokens: only the request id and the tool.
    deps.log('tool failed', { requestId, tool: tool.name, error: e instanceof Error ? e.name : 'unknown' });
    return toolError('INTERNAL_ERROR', `Unexpected error (request ${requestId}).`);
  }
}

function initializeResult(params: unknown) {
  const requested = isObject(params) && typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
  const supported = SUPPORTED_PROTOCOL_VERSIONS as readonly string[];
  return {
    protocolVersion: supported.includes(requested) ? requested : SUPPORTED_PROTOCOL_VERSIONS[0],
    capabilities: { tools: { listChanged: false } },
    serverInfo: SERVER_INFO,
  };
}

async function dispatch(message: Record<string, unknown>, session: Session, deps: McpDeps, requestId: string) {
  const id = (message.id ?? null) as JsonRpcId;
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(id, INVALID_REQUEST, 'Invalid JSON-RPC request.');
  }
  if (message.id === undefined) return new Response(null, { status: 202 }); // notification

  switch (message.method) {
    case 'initialize':
      return rpcResult(id, initializeResult(message.params));
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, {
        tools: TOOLS.map(({ name, description, inputSchema, outputSchema, annotations }) => ({
          name, description, inputSchema, outputSchema, annotations,
        })),
      });
    case 'tools/call': {
      const result = await callTool(message.params, session, deps, requestId);
      return result ? rpcResult(id, result) : rpcError(id, INVALID_PARAMS, 'Unknown tool.');
    }
    default:
      return rpcError(id, METHOD_NOT_FOUND, 'Method not found.');
  }
}

export function createMcpHandler(deps: McpDeps): (req: Request) => Promise<Response> {
  const newRequestId = deps.newRequestId ?? (() => crypto.randomUUID());

  return async (req) => {
    if (req.method !== 'POST') {
      return json({ code: 'INVALID_ARGUMENTS', message: 'Use POST.' }, 405, { Allow: 'POST' });
    }
    const token = bearerToken(req);
    if (!token) return unauthenticated();

    let session: Session | null = null;
    try {
      session = await deps.authenticate(token);
    } catch {
      session = null;
    }
    if (!session) return unauthenticated();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return rpcError(null, PARSE_ERROR, 'Parse error.', 400);
    }
    if (!isObject(body)) return rpcError(null, INVALID_REQUEST, 'Send a single JSON-RPC request object.', 400);
    return dispatch(body, session, deps, newRequestId());
  };
}
