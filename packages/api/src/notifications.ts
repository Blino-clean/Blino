import { supabase } from './client';

// ─── Push token storage ───────────────────────────────────────────────────────

export async function savePushToken(userId: string, token: string, platform: 'ios' | 'android') {
  // Store in a user metadata / separate table
  // We'll use profiles.avatar_url column trick — better: add push_token column to profiles
  // For now: upsert into a simple key-value via user metadata
  const { error } = await supabase
    .from('push_tokens')
    .upsert({ user_id: userId, token, platform, updated_at: new Date().toISOString() }, {
      onConflict: 'user_id,platform',
    });
  return { error };
}

export async function removePushToken(userId: string, platform: string) {
  const { error } = await supabase
    .from('push_tokens')
    .delete()
    .eq('user_id', userId)
    .eq('platform', platform);
  return { error };
}

// ─── Notifications list ───────────────────────────────────────────────────────

export async function getNotifications(userId: string) {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  return { data, error };
}

export async function markNotificationRead(notificationId: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId);
  return { error };
}

export async function markAllNotificationsRead(userId: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
  return { error };
}

export async function getUnreadCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  return count || 0;
}

// ─── Send notification (server-side / Edge Function) ─────────────────────────
// Called from admin or Supabase Edge Function — needs service role key
export async function createNotification(params: {
  userId: string;
  title: string;
  body: string;
  type: string;
  data?: Record<string, unknown>;
}) {
  const { error } = await supabase
    .from('notifications')
    .insert({
      user_id: params.userId,
      title: params.title,
      body: params.body,
      type: params.type,
      data: params.data || {},
    });
  return { error };
}
