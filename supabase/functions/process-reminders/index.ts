// Supabase Edge Function (Deno). Invoked by pg_cron (see 20251216120100_reminders_cron.sql).
// Adds due reminder products to their list unless already pending, advances next_run, and
// is safe to run repeatedly or concurrently: each reminder is claimed with a compare-and-set
// on next_run, and the pending-unique index rejects duplicate items.
//
// Secrets (Supabase function secrets, never committed): CRON_SECRET. SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
// Bare specifier is mapped to npm:@supabase/supabase-js@2 by ./deno.json.
import { createClient } from '@supabase/supabase-js';

import { parseExtraOrigins, serveWithCors } from '../_shared/cors.ts';
import { dispatchPush, ExpoPushProvider, planPush } from '../_shared/notifications.ts';
import { loadRecipients } from '../_shared/recipients.ts';
import { planReminderRun, type ReminderRecord } from '../_shared/reminders.ts';

const UNIQUE_VIOLATION = '23505';

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// WEB_ORIGINS (optional function secret): comma-separated extra web origins, e.g. production.
const extraOrigins = () => parseExtraOrigins(Deno.env.get('WEB_ORIGINS'));

async function handle(req: Request): Promise<Response> {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  const provided = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!secret || !timingSafeEqual(provided, secret)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const now = new Date();

  const { data: rows, error } = await admin
    .from('reminders')
    .select('*, households(timezone)')
    .eq('enabled', true)
    .lte('next_run', now.toISOString());
  if (error) return new Response(error.message, { status: 500 });

  const reminders: ReminderRecord[] = (rows ?? []).map((r) => ({
    id: r.id,
    householdId: r.household_id,
    listId: r.list_id,
    productName: r.product_name,
    quantity: Number(r.quantity),
    unit: r.unit ?? '',
    categoryId: r.category_id,
    enabled: r.enabled,
    nextRun: r.next_run,
    frequency: r.frequency,
    intervalDays: r.interval_days,
    startDate: r.start_date,
    dayOfWeek: r.day_of_week,
    dayOfMonth: r.day_of_month,
    timeOfDay: r.time_of_day,
    // Schedules are computed in the household's time zone (AC15).
    timezone: r.households?.timezone ?? 'UTC',
  }));

  const listIds = [...new Set(reminders.map((r) => r.listId))];
  const { data: pendingRows, error: pendingError } = listIds.length
    ? await admin.from('list_items').select('list_id, name, unit').eq('checked', false).in('list_id', listIds)
    : { data: [], error: null };
  if (pendingError) return new Response(pendingError.message, { status: 500 });

  const plan = planReminderRun(
    reminders,
    (pendingRows ?? []).map((i) => ({ listId: i.list_id, name: i.name, unit: i.unit })),
    now,
  );

  // Claim each reminder (compare-and-set on next_run). Only claimed reminders insert items,
  // so two overlapping runs cannot both act on the same occurrence.
  const claimed = new Set<string>();
  for (const u of plan.updates) {
    const { data, error: claimError } = await admin
      .from('reminders')
      .update({ next_run: u.nextRun, last_run: u.lastRun })
      .eq('id', u.reminderId)
      .eq('next_run', u.expectedNextRun)
      .select('id');
    if (claimError) return new Response(claimError.message, { status: 500 });
    if (data && data.length > 0) claimed.add(u.reminderId);
  }

  let added = 0;
  let pushed = 0;
  const provider = new ExpoPushProvider();
  for (const ins of plan.inserts.filter((i) => claimed.has(i.reminderId))) {
    const { error: insertError } = await admin.from('list_items').insert({
      list_id: ins.listId,
      name: ins.name,
      quantity: ins.quantity,
      qty: String(ins.quantity),
      unit: ins.unit,
      category_id: ins.categoryId,
      added_by: null,
    });
    if (insertError) {
      if (insertError.code === UNIQUE_VIOLATION) continue; // already pending
      return new Response(insertError.message, { status: 500 });
    }
    added += 1;

    try {
      const reminder = reminders.find((r) => r.id === ins.reminderId)!;
      const { data: list } = await admin.from('lists').select('name').eq('id', ins.listId).single();
      const recipients = await loadRecipients(admin, reminder.householdId);
      const messages = planPush('reminder_run', recipients, {
        actorId: null,
        actorName: 'Reminder',
        itemName: ins.name,
        listName: list?.name ?? 'HomeCart',
        listId: ins.listId,
      });
      pushed += await dispatchPush(provider, messages);
    } catch (e) {
      console.error('reminder push failed', e instanceof Error ? e.message : e);
    }
  }

  return Response.json({ due: plan.updates.length, claimed: claimed.size, added, pushed });
}

Deno.serve(serveWithCors(handle, extraOrigins));
