'use client';
import { useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { useRouter } from 'next/navigation';

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending_payment: { label: 'Oczekuje na płatność', color: 'bg-amber-100 text-amber-800' },
  paid:            { label: 'Opłacone', color: 'bg-blue-100 text-blue-800' },
  assigned:        { label: 'Przypisane', color: 'bg-indigo-100 text-indigo-800' },
  confirmed:       { label: 'Potwierdzone', color: 'bg-purple-100 text-purple-800' },
  in_progress:     { label: 'W trakcie', color: 'bg-orange-100 text-orange-800' },
  completed:       { label: 'Ukończone', color: 'bg-green-100 text-green-800' },
  cancelled:       { label: 'Anulowane', color: 'bg-red-100 text-red-800' },
  refunded:        { label: 'Zwrócone', color: 'bg-slate-100 text-slate-800' },
};

const SERVICE_LABELS: Record<string, string> = {
  standard: '🧹 Standard',
  deep: '✨ Gruntowne',
  airbnb: '🏠 Airbnb',
  move_in_out: '🔑 Zdanie lokalu',
};

type Booking = any;
type Cleaner = any;

export default function BookingTable({ bookings, cleaners }: { bookings: Booking[]; cleaners: Cleaner[] }) {
  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assignModal, setAssignModal] = useState<string | null>(null);
  const [selectedCleaner, setSelectedCleaner] = useState('');
  const [loading, setLoading] = useState(false);

  const filtered = bookings.filter(b => {
    const matchStatus = statusFilter === 'all' || b.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !q ||
      b.profiles?.full_name?.toLowerCase().includes(q) ||
      b.profiles?.email?.toLowerCase().includes(q) ||
      b.client_addresses?.street?.toLowerCase().includes(q) ||
      b.client_addresses?.city?.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  async function handleAssign() {
    if (!assignModal || !selectedCleaner) return;
    setLoading(true);
    await supabase
      .from('bookings')
      .update({ cleaner_id: selectedCleaner, status: 'assigned' })
      .eq('id', assignModal);
    setLoading(false);
    setAssignModal(null);
    setSelectedCleaner('');
    router.refresh();
  }

  async function handleCancel(id: string) {
    if (!confirm('Na pewno anulować to zlecenie?')) return;
    await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', id);
    router.refresh();
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          placeholder="Szukaj klienta, e-mail, adres..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1 px-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">Wszystkie statusy</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <th className="text-left px-4 py-3 font-semibold">Klient</th>
              <th className="text-left px-4 py-3 font-semibold">Usługa</th>
              <th className="text-left px-4 py-3 font-semibold">Data</th>
              <th className="text-left px-4 py-3 font-semibold">Adres</th>
              <th className="text-left px-4 py-3 font-semibold">Sprzątaczka</th>
              <th className="text-right px-4 py-3 font-semibold">Kwota</th>
              <th className="text-left px-4 py-3 font-semibold">Status</th>
              <th className="text-right px-4 py-3 font-semibold">Akcje</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-12 text-slate-400">
                  Brak zleceń spełniających kryteria
                </td>
              </tr>
            ) : filtered.map(b => {
              const st = STATUS_LABELS[b.status] || { label: b.status, color: 'bg-slate-100 text-slate-700' };
              const cleanerName = b.cleaner_profiles?.profiles?.full_name;
              const addr = b.client_addresses;
              return (
                <tr key={b.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{b.profiles?.full_name || '—'}</div>
                    <div className="text-slate-400 text-xs">{b.profiles?.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{SERVICE_LABELS[b.service_type] || b.service_type}</td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {b.scheduled_date}<br />
                    <span className="text-slate-400 text-xs">{b.scheduled_time?.slice(0, 5)}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 text-xs">
                    {addr ? <>{addr.street}<br />{addr.postal_code} {addr.city}</> : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {cleanerName
                      ? <span className="text-slate-700">{cleanerName}</span>
                      : <span className="text-slate-400 italic">nieprzypisana</span>
                    }
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="font-semibold text-slate-800">{b.total_price} zł</div>
                    <div className="text-green-600 text-xs">+{b.platform_commission} zł</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${st.color}`}>
                      {st.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {['paid', 'assigned'].includes(b.status) && (
                        <button
                          onClick={() => { setAssignModal(b.id); setSelectedCleaner(b.cleaner_id || ''); }}
                          className="text-xs px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg transition-colors font-medium"
                        >
                          Przypisz
                        </button>
                      )}
                      {!['completed', 'cancelled', 'refunded'].includes(b.status) && (
                        <button
                          onClick={() => handleCancel(b.id)}
                          className="text-xs px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition-colors font-medium"
                        >
                          Anuluj
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-400">
        Wyświetlono {filtered.length} z {bookings.length} zleceń
      </div>

      {/* Assign modal */}
      {assignModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="font-bold text-slate-800 text-lg mb-4">Przypisz sprzątaczkę</h3>
            <select
              value={selectedCleaner}
              onChange={e => setSelectedCleaner(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-700 mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Wybierz sprzątaczkę...</option>
              {cleaners.map(c => (
                <option key={c.id} value={c.id}>
                  {c.profiles?.full_name} · ⭐ {Number(c.rating).toFixed(1)} · {c.total_jobs} zleceń
                </option>
              ))}
            </select>
            <div className="flex gap-3">
              <button
                onClick={() => { setAssignModal(null); setSelectedCleaner(''); }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50"
              >
                Anuluj
              </button>
              <button
                onClick={handleAssign}
                disabled={!selectedCleaner || loading}
                className="flex-2 flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:bg-slate-300 transition-colors"
              >
                {loading ? 'Przypisywanie...' : 'Przypisz'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
