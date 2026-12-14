import { supabase } from '@/lib/supabase';
import type { ReminderRow } from '@/lib/types';

export async function fetchReminders(householdId: string): Promise<ReminderRow[]> {
  const { data, error } = await supabase
    .from('reminders')
    .select('*')
    .eq('household_id', householdId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ReminderRow[];
}

export async function fetchReminder(id: string): Promise<ReminderRow | null> {
  const { data, error } = await supabase.from('reminders').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as ReminderRow | null) ?? null;
}

export type ReminderPayload = Omit<ReminderRow, 'id' | 'last_run' | 'created_by'>;

export async function saveReminder(id: string | null, payload: ReminderPayload): Promise<void> {
  const query = id
    ? supabase.from('reminders').update(payload).eq('id', id)
    : supabase.from('reminders').insert(payload);
  const { error } = await query;
  if (error) throw error;
}

export async function patchReminder(id: string, patch: Partial<Pick<ReminderRow, 'enabled' | 'next_run'>>): Promise<void> {
  const { error } = await supabase.from('reminders').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteReminder(id: string): Promise<void> {
  const { error } = await supabase.from('reminders').delete().eq('id', id);
  if (error) throw error;
}
