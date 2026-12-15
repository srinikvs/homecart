// Supabase Edge Function (Deno): HomeCart MCP server (KAN-57), Streamable HTTP.
// Acts as the signed-in user: every data call uses the anon key plus the caller's access
// token, so existing RLS decides access. The service role key is used only to read push
// tokens and preferences for notifications (same as `notify`).
// Bare specifier is mapped to npm:@supabase/supabase-js@2 by ./deno.json.
import { createClient } from '@supabase/supabase-js';

import { ExpoPushProvider } from '../_shared/notifications.ts';
import { parseExtraOrigins } from '../_shared/cors.ts';
import { serveMcpWithCors } from './cors.ts';
import { createNotifier } from './notifier.ts';
import { createMcpHandler, type Session } from './protocol.ts';
import { createRateLimiter } from './rateLimit.ts';
import { createRepo } from './repo.ts';

const extraOrigins = () => parseExtraOrigins(Deno.env.get('WEB_ORIGINS'));
const rateLimiter = createRateLimiter(); // 60 tool calls per minute per user

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing function secret: ${name}`);
  return value;
}

async function authenticate(token: string): Promise<Session | null> {
  const url = requireEnv('SUPABASE_URL');
  const asUser = createClient(url, requireEnv('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await asUser.auth.getUser(token);
  if (error || !data.user) return null;
  const userId = data.user.id;

  const admin = createClient(url, requireEnv('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  return {
    userId,
    repo: createRepo(asUser, userId),
    notify: createNotifier({
      actorId: userId,
      actorName: async () => {
        const { data: profile } = await asUser.from('profiles').select('display_name').eq('id', userId).maybeSingle();
        return profile?.display_name ?? 'Someone';
      },
      admin,
      provider: new ExpoPushProvider(),
    }),
  };
}

const handler = createMcpHandler({
  authenticate,
  rateLimiter,
  // Log lines carry a message and request/tool identifiers only: never tokens, keys or bodies.
  log: (message, fields) => console.log(JSON.stringify({ message, ...fields })),
});

Deno.serve(serveMcpWithCors(handler, extraOrigins));
