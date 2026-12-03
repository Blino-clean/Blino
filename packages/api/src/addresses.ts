import { supabase } from './supabase';
import type { ClientAddress } from '@blino/types';

export async function getAddresses(clientId: string) {
  const { data, error } = await supabase
    .from('client_addresses')
    .select('*')
    .eq('client_id', clientId)
    .order('is_default', { ascending: false });
  if (error) throw error;
  return data as ClientAddress[];
}

export async function createAddress(params: Omit<ClientAddress, 'id'>) {
  const { data, error } = await supabase
    .from('client_addresses')
    .insert(params)
    .select()
    .single();
  if (error) throw error;
  return data as ClientAddress;
}

export async function deleteAddress(id: string) {
  const { error } = await supabase.from('client_addresses').delete().eq('id', id);
  if (error) throw error;
}

export async function setDefaultAddress(id: string, clientId: string) {
  await supabase.from('client_addresses').update({ is_default: false }).eq('client_id', clientId);
  await supabase.from('client_addresses').update({ is_default: true }).eq('id', id);
}
