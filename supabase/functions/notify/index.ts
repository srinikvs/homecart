// Supabase Edge Function (Deno): push notifications for item_added / item_purchased.
// The app calls it with the signed-in user's JWT after adding or purchasing an item. The
// item is read with that JWT (so RLS proves the caller can access it); tokens and
// preferences are read with the service role. Preferences are always respected.
// Bare specifier is mapped to npm:@supabase/supabase-js@2 by ./deno.json.
import { createClient } from '@supabase/supabase-js';

import { parseExtraOrigins, serveWithCors } from '../_shared/cors.ts';
import { dispatchPush, ExpoPushProvider, planPush, type NotificationEvent } from '../_shared/notifications.ts';
import { loadRecipients } from '../_shared/recipients.ts';

const EVENTS: readonly NotificationEvent[] = ['item_added', 'item_purchased'];

// WEB_ORIGINS (optional function secret): comma-separated extra web origins, e.g. production.
const extraOrigins = () => parseExtraOrigins(Deno.env.get('WEB_ORIGINS'));

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const authorization = req.headers.get('Authorization');
  if (!authorization) return new Response('Unauthorized', { status: 401 });

  let body: { event?: string; itemId?: string };
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const event = body.event as NotificationEvent;
  if (!EVENTS.includes(event) || typeof body.itemId !== 'string') {
    return new Response('Invalid request', { status: 400 });
  }

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await asUser.auth.getUser();
  if (userError || !userData.user) return new Response('Unauthorized', { status: 401 });
  const actorId = userData.user.id;

  const { data: item, error: itemError } = await asUser
    .from('list_items')
    .select('id, name, list_id, lists(name, household_id)')
    .eq('id', body.itemId)
    .single();
  if (itemError || !item) return new Response('Not found', { status: 404 });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: profile } = await admin.from('profiles').select('display_name').eq('id', actorId).maybeSingle();

  // deno-lint-ignore no-explicit-any
  const list = (item as any).lists as { name: string; household_id: string };
  const recipients = await loadRecipients(admin, list.household_id);
  const messages = planPush(event, recipients, {
    actorId,
    actorName: profile?.display_name ?? 'Someone',
    itemName: item.name,
    listName: list.name,
    listId: item.list_id,
  });
  const sent = await dispatchPush(new ExpoPushProvider(), messages);
  return Response.json({ sent });
}

Deno.serve(serveWithCors(handle, extraOrigins));
