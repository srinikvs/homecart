import { DEFAULT_PREFS, type NotificationPrefs } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';

export async function loadPrefs(): Promise<NotificationPrefs> {
  const { data, error } = await supabase.from('notification_preferences').select('*').maybeSingle();
  if (error) throw error;
  if (!data) return DEFAULT_PREFS;
  return {
    enabled: data.enabled,
    item_added: data.item_added,
    item_purchased: data.item_purchased,
    reminder_run: data.reminder_run,
  };
}

export async function savePrefs(prefs: NotificationPrefs): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');
  const { error } = await supabase
    .from('notification_preferences')
    .upsert({ user_id: user.id, ...prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}
