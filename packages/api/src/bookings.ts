import { supabase } from './supabase';
import type { Booking, BookingStatus, ServiceType } from '@blino/types';

export const BLINO_COMMISSION = 0.18;
export const HOURLY_RATE = 85; // PLN

export function calculatePrice(hours: number) {
  const base = hours * HOURLY_RATE;
  const commission = base * BLINO_COMMISSION;
  const payout = base - commission;
  return { base_price: base, total_price: base, platform_commission: commission, cleaner_payout: payout };
}

export async function createBooking(params: {
  clientId: string;
  addressId: string;
  serviceType: ServiceType;
  scheduledDate: string;
  scheduledTime: string;
  estimatedHours: number;
  notes?: string;
}) {
  const pricing = calculatePrice(params.estimatedHours);
  const { data, error } = await supabase
    .from('bookings')
    .insert({
      client_id: params.clientId,
      address_id: params.addressId,
      service_type: params.serviceType,
      scheduled_date: params.scheduledDate,
      scheduled_time: params.scheduledTime,
      estimated_hours: params.estimatedHours,
      notes: params.notes,
      status: 'pending_payment',
      ...pricing,
    })
    .select()
    .single();
  if (error) throw error;
  return data as Booking;
}

export async function getBookingsForClient(clientId: string) {
  const { data, error } = await supabase
    .from('bookings')
    .select('*, address:client_addresses(*), cleaner_profile:cleaner_profiles(*, profile:profiles(*))')
    .eq('client_id', clientId)
    .order('scheduled_date', { ascending: false });
  if (error) throw error;
  return data as Booking[];
}

export async function getBookingsForCleaner(cleanerProfileId: string) {
  const { data, error } = await supabase
    .from('bookings')
    .select('*, address:client_addresses(*), client:profiles!bookings_client_id_fkey(*)')
    .eq('cleaner_id', cleanerProfileId)
    .order('scheduled_date', { ascending: true });
  if (error) throw error;
  return data as Booking[];
}

export async function getAllBookings() {
  const { data, error } = await supabase
    .from('bookings')
    .select('*, address:client_addresses(*), client:profiles!bookings_client_id_fkey(*), cleaner_profile:cleaner_profiles(*, profile:profiles(*))')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Booking[];
}

export async function updateBookingStatus(bookingId: string, status: BookingStatus) {
  const { error } = await supabase
    .from('bookings')
    .update({ status })
    .eq('id', bookingId);
  if (error) throw error;
}

export async function assignCleaner(bookingId: string, cleanerProfileId: string, managerId: string) {
  const { error } = await supabase
    .from('bookings')
    .update({ cleaner_id: cleanerProfileId, status: 'assigned' })
    .eq('id', bookingId);
  if (error) throw error;
}

export async function getBookingById(bookingId: string) {
  const { data, error } = await supabase
    .from('bookings')
    .select('*, address:client_addresses(*), client:profiles!bookings_client_id_fkey(*), cleaner_profile:cleaner_profiles(*, profile:profiles(*))')
    .eq('id', bookingId)
    .single();
  if (error) throw error;
  return data as Booking;
}
