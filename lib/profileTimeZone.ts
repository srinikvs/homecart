import type { SupabaseClient } from '@supabase/supabase-js';

import { normalizeTimeZone } from './timeZone.ts';

export type ProfileTimeZone = { supported: boolean; saved: string | null };

/** Postgres and PostgREST codes for a column that does not exist (migration not applied). */
const MISSING_COLUMN = new Set(['42703', 'PGRST204']);

/** Reads the user's zone and stores the detected one if none is saved yet. */
export async function loadProfileTimeZone(
  client: SupabaseClient,
  userId: string,
  detected: string | null,
): Promise<ProfileTimeZone> {
  const { data, error } = await client.from('profiles').select('timezone').eq('id', userId).maybeSingle();
  if (error && MISSING_COLUMN.has(error.code)) return { supported: false, saved: null };
  if (error) throw error;

  const saved = (data?.timezone as string | null | undefined) ?? null;
  const zone = normalizeTimeZone(detected);
  if (!data || saved || !zone) return { supported: true, saved };

  // "is null" keeps a choice saved meanwhile on another device.
  const { error: saveError } = await client.from('profiles').update({ timezone: zone }).eq('id', userId).is('timezone', null);
  if (saveError) throw saveError;
  return { supported: true, saved: zone };
}

/** Stores the user's own choice. Resolves false while the column does not exist. */
export async function saveProfileTimeZone(client: SupabaseClient, userId: string, zone: string): Promise<boolean> {
  const { data, error } = await client.from('profiles').update({ timezone: zone }).eq('id', userId).select('id');
  if (error && MISSING_COLUMN.has(error.code)) return false;
  if (error) throw error;
  if (Array.isArray(data) && data.length === 0) throw new Error('Could not save your time zone');
  return true;
}
