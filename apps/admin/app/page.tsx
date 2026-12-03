import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import AdminHeader from './components/AdminHeader';
import FinancialCard from './components/FinancialCard';
import StatsChart from './components/StatsChart';
import BookingTable from './components/BookingTable';

async function getData() {
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  );

  const [bookingsRes, cleanersRes, statsRes] = await Promise.all([
    supabase.from('bookings').select(`
      *,
      profiles!client_id(full_name, email, phone),
      cleaner_profiles(user_id, profiles(full_name)),
      client_addresses(street, city, postal_code)
    `).order('created_at', { ascending: false }).limit(100),
    supabase.from('cleaner_profiles').select('*, profiles(full_name, email)').eq('is_verified', true),
    supabase.from('financial_stats').select('*').limit(6),
  ]);

  return {
    bookings: bookingsRes.data || [],
    cleaners: cleanersRes.data || [],
    stats: statsRes.data || [],
  };
}

export default async function DashboardPage() {
  const { bookings, cleaners, stats } = await getData();

  const thisMonth = stats[0] || {};
  const lastMonth = stats[1] || {};

  const activeBookings = bookings.filter(b =>
    ['paid', 'assigned', 'confirmed', 'in_progress'].includes(b.status)
  ).length;
  const pendingBookings = bookings.filter(b => b.status === 'pending_payment').length;

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader title="Dashboard" />

      <main className="p-6 max-w-7xl mx-auto">

        {/* KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <FinancialCard
            label="Przychód (ten miesiąc)"
            value={`${Number(thisMonth.blino_revenue || 0).toFixed(0)} zł`}
            sub={`poprzednio: ${Number(lastMonth.blino_revenue || 0).toFixed(0)} zł`}
            accent
          />
          <FinancialCard
            label="Zrealizowane zlecenia"
            value={String(thisMonth.completed_bookings || 0)}
            sub={`w tym miesiącu`}
          />
          <FinancialCard
            label="Aktywne zlecenia"
            value={String(activeBookings)}
            sub={`${pendingBookings} oczekuje na płatność`}
            warn={pendingBookings > 0}
          />
          <FinancialCard
            label="Średnia ocena"
            value={`${Number(thisMonth.avg_rating || 0).toFixed(1)} ⭐`}
            sub={`${cleaners.length} aktywnych sprzątaczek`}
          />
        </div>

        {/* Chart */}
        <div className="mb-6">
          <StatsChart stats={stats} />
        </div>

        {/* Bookings table */}
        <BookingTable bookings={bookings} cleaners={cleaners} />
      </main>
    </div>
  );
}
