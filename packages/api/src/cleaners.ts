import { supabase } from './supabase';
import type { CleanerProfile } from '@blino/types';

export async function getCleanerProfile(userId: string) {
  const { data, error } = await supabase
    .from('cleaner_profiles')
    .select('*')
    .eq('user_id', userId)
    .single();
  if (error) return null;
  return data as CleanerProfile;
}

export async function updateCleanerProfile(userId: string, updates: Partial<CleanerProfile>) {
  const { error } = await supabase
    .from('cleaner_profiles')
    .update(updates)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function getVerifiedCleaners() {
  const { data, error } = await supabase
    .from('cleaner_profiles')
    .select('*, profile:profiles(*)')
    .eq('is_verified', true)
    .eq('is_active', true)
    .order('rating', { ascending: false });
  if (error) throw error;
  return data;
}

export async function getFinancialOverview() {
  const { data, error } = await supabase
    .from('financial_stats')
    .select('*')
    .order('month', { ascending: false })
    .limit(13);
  if (error) throw error;
  return data;
}
