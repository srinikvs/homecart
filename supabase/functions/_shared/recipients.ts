import { DEFAULT_PREFS, type NotificationPrefs, type Recipient } from './notifications.ts';

// Minimal structural type so this file needs no Supabase import (and typechecks in Node).
export type Db = { from: (table: string) => any };

/** Household members with their push tokens and notification preferences (service role). */
export async function loadRecipients(db: Db, householdId: string): Promise<Recipient[]> {
  const { data: members, error } = await db
    .from('household_members')
    .select('user_id')
    .eq('household_id', householdId);
  if (error) throw new Error(`members: ${error.message}`);

  const userIds: string[] = (members ?? []).map((m: { user_id: string }) => m.user_id);
  if (userIds.length === 0) return [];

  const [tokens, prefs] = await Promise.all([
    db.from('push_tokens').select('user_id, token').in('user_id', userIds),
    db.from('notification_preferences').select('*').in('user_id', userIds),
  ]);
  if (tokens.error) throw new Error(`tokens: ${tokens.error.message}`);
  if (prefs.error) throw new Error(`prefs: ${prefs.error.message}`);

  return userIds.map((userId) => {
    const row = (prefs.data ?? []).find((p: { user_id: string }) => p.user_id === userId);
    const merged: NotificationPrefs | null = row
      ? {
          enabled: row.enabled ?? DEFAULT_PREFS.enabled,
          item_added: row.item_added ?? DEFAULT_PREFS.item_added,
          item_purchased: row.item_purchased ?? DEFAULT_PREFS.item_purchased,
          reminder_run: row.reminder_run ?? DEFAULT_PREFS.reminder_run,
        }
      : null;
    return {
      userId,
      tokens: (tokens.data ?? [])
        .filter((t: { user_id: string }) => t.user_id === userId)
        .map((t: { token: string }) => t.token),
      prefs: merged,
    };
  });
}
