export type UserRole = 'client' | 'cleaner' | 'manager' | 'owner';

export type ServiceType = 'standard' | 'deep' | 'airbnb' | 'move_in_out';

export type BookingStatus =
  | 'pending_payment'
  | 'paid'
  | 'assigned'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'failed';
export type PayoutStatus = 'pending' | 'processing' | 'paid' | 'failed';

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface CleanerProfile {
  id: string;
  user_id: string;
  bio: string | null;
  experience_years: number;
  hourly_rate: number;
  languages: string[];
  is_active: boolean;
  is_verified: boolean;
  rating: number;
  total_jobs: number;
  created_at: string;
  updated_at: string;
}

export interface ClientAddress {
  id: string;
  client_id: string;
  label: string;
  street: string;
  city: string;
  postal_code: string;
  floor: string | null;
  access_notes: string | null;
  is_default: boolean;
}

export interface Booking {
  id: string;
  client_id: string;
  cleaner_id: string | null;
  address_id: string;
  service_type: ServiceType;
  status: BookingStatus;
  scheduled_date: string;
  scheduled_time: string;
  estimated_hours: number;
  actual_hours: number | null;
  base_price: number;
  total_price: number;
  platform_commission: number;
  cleaner_payout: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // joined
  client?: Profile;
  cleaner_profile?: CleanerProfile & { profile?: Profile };
  address?: ClientAddress;
}

export interface ChecklistItem {
  id: string;
  label: string;
  required: boolean;
  done: boolean;
}

export interface ChecklistTemplate {
  id: string;
  service_type: ServiceType;
  name: string;
  items: ChecklistItem[];
}

export interface PostJobSurvey {
  id: string;
  booking_id: string;
  cleaner_id: string;
  condition_on_arrival: number;
  duration_actual: number;
  client_present: boolean;
  issues_found: string | null;
  extra_work_done: string | null;
  notes: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  booking_id: string;
  client_id: string;
  cleaner_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface FinancialStats {
  month: string;
  completed_bookings: number;
  gross_revenue: number;
  blino_revenue: number;
  cleaner_payouts: number;
  avg_order_value: number;
  avg_rating: number;
  active_clients: number;
}
