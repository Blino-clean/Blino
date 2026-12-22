'use client';
import { includesNorm } from '../../lib/text';
import { useState, useEffect, Fragment } from 'react';
import { AlertsBar, LeaveTab, PayoutsTab, RefundsTab, VerifyTab, ComplaintsTab, SettingsTab, AuditTab, ExportCsv } from './AdminTools';
import { useRouter } from 'next/navigation';
import { CITIES as CITIES_DEF } from '../../lib/cities';
import { getSupabaseClient } from '../../lib/supabase-client';
import { SERVICE_LABELS } from '../../lib/services';

type Booking = {
  id: string;
  service_type: string;
  scheduled_date: string;
  scheduled_time: string;
  duration_hours: number;
  total_price: number;
  cleaner_price: number;
  status: string;
  created_at: string;
  address_snapshot: Record<string, string>;
  client: { id: string; full_name: string; phone: string } | null;
  cleaner: { id: string; full_name: string } | null;
  notes?: string | null;
};

type Cleaner = {
  id: string;
  full_name: string;
  phone: string;
  city: string;
  cities: string[];
  districts: string[];
  bio: string;
  rating: number;
  is_active: boolean;
  created_at: string;
};

type Stats = {
  monthRevenue: number;
  monthPayout: number;
  monthCommission: number;
  packagesSold: number;
  todayCount: number;
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending_payment: { label: 'Oczekuje płatności', color: 'bg-amber-100 text-amber-800' },
  paid:            { label: 'Opłacone',            color: 'bg-[#EDF6FF] text-[#13274F]' },
  assigned:        { label: 'Przypisane',           color: 'bg-[#EDF6FF] text-[#13274F]' },
  confirmed:       { label: 'Potwierdzone',         color: 'bg-green-100 text-green-800' },
  in_progress:     { label: 'W trakcie',            color: 'bg-purple-100 text-purple-800' },
  completed:       { label: 'Ukończone',            color: 'bg-slate-100 text-slate-700' },
  cancelled:       { label: 'Anulowane',            color: 'bg-red-100 text-red-700' },
  refunded:        { label: 'Zwrócone',             color: 'bg-slate-100 text-slate-500' },
};

function fmt(n: number) {
  return n.toFixed(2).replace('.', ',') + ' zł';
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: '2-digit' });
}

export default function AdminClient({
  profile, bookings, cleaners, users, stats,
}: {
  profile: { full_name: string; role: string } | null;
  bookings: Booking[];
  cleaners: Cleaner[];
  users: UserRow[];
  stats: Stats;
}) {
  const router = useRouter();
  const supabase = getSupabaseClient();
  const [tab, setTab] = useState<'bookings' | 'cleaners' | 'finance' | 'packages' | 'users' | 'refunds' | 'verify' | 'leave' | 'payouts' | 'complaints' | 'settings' | 'audit'>('bookings');
  const [grantSearch, setGrantSearch] = useState('');
  const [pkgList, setPkgList] = useState<any[]>([]);
  const [openPkg, setOpenPkg] = useState<string | null>(null);
  const [pkgUses, setPkgUses] = useState<Record<string, any[]>>({});
  async function togglePkg(id: string) {
    if (openPkg === id) { setOpenPkg(null); return; }
    setOpenPkg(id);
    const { data } = await supabase.from('bookings')
      .select('id, scheduled_date, scheduled_time, duration_hours, status, cleaner:profiles!bookings_cleaner_id_fkey(full_name)')
      .ilike('notes', `%[pakiet:${id}]%`)
      .order('scheduled_date', { ascending: true });
    setPkgUses(m => ({ ...m, [id]: data ?? [] }));
  }
  async function deletePkg(p: any, who: string) {
    if (!window.confirm(`Usunąć pakiet ${p.total_cleanings} × ${p.hours_per_cleaning ?? 3} h klienta ${who}? Tego nie da się cofnąć.`)) return;
    const { data, error } = await supabase.rpc('admin_delete_package', { p_id: p.id });
    if (error || !data?.ok) { setGrantPkgMsg(`❌ ${error?.message || data?.reason || 'Nie udało się usunąć'}`); return; }
    setGrantPkgMsg('✅ Pakiet usunięty.');
    loadPkgList();
  }
  async function loadPkgList() {
    const { data } = await supabase
      .from('client_packages')
      .select('id, client_id, package_def_id, total_cleanings, used_cleanings, hours_per_cleaning, status, purchased_at, notes')
      .order('purchased_at', { ascending: false });
    setPkgList(data ?? []);
  }
  useEffect(() => { if (tab === 'packages') loadPkgList(); }, [tab]);
  const [grantPkgClient, setGrantPkgClient] = useState('');
  const [grantPkgType, setGrantPkgType] = useState('5');
  const [grantHours, setGrantHours] = useState(2);
  const [grantPkgNote, setGrantPkgNote] = useState('');
  const [grantingPkg, setGrantingPkg] = useState(false);
  const [grantPkgMsg, setGrantPkgMsg] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  // Filtered bookings
  const filteredBookings = bookings.filter(b => {
    if (statusFilter && b.status !== statusFilter) return false;
    if (search) {
      return (
        includesNorm(b.client?.full_name, search) ||
        includesNorm(b.cleaner?.full_name, search) ||
        includesNorm(b.address_snapshot?.city, search) ||
        includesNorm(b.address_snapshot?.district, search) ||
        b.id.includes(search.trim())
      );
    }
    return true;
  });

  // Finance breakdown by cleaner
  const cleanerFinance = cleaners.map(c => {
    const done = bookings.filter(b => b.cleaner?.id === c.id && b.status === 'completed');
    return {
      ...c,
      completedCount: done.length,
      totalEarned: done.reduce((s, b) => s + (b.cleaner_price ?? 0), 0),
    };
  }).sort((a, b) => b.totalEarned - a.totalEarned);

  return (
    <div className="min-h-screen bg-slate-50">

      {/* Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-black text-[#13274F] text-lg tracking-tight">Blino</span>
            <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-semibold">
              {profile?.role === 'owner' ? 'Owner' : 'Manager'}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-500 hidden sm:block">{profile?.full_name}</span>
            <div className="relative">
              <button
                onClick={() => setMenuOpen(o => !o)}
                className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-bold text-sm flex items-center justify-center"
              >
                {profile?.full_name?.[0]?.toUpperCase() ?? 'A'}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-40 bg-white rounded-xl shadow-lg border border-slate-100 py-1 text-sm">
                  <button
                    onClick={handleLogout}
                    className="block w-full text-left px-4 py-2 text-red-600 hover:bg-red-50"
                  >
                    Wyloguj
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">

        {/* KPI cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <KpiCard label="Zlecenia dziś" value={String(stats.todayCount)} sub="zaplanowane" />
          <KpiCard label="Przychód (mies.)" value={fmt(stats.monthRevenue)} sub="opłacone + opłaty za odwołanie" color="blue" />
          <KpiCard label="Wypłaty (mies.)" value={fmt(stats.monthPayout)} sub="udział sprzątaczek" color="orange" />
          <KpiCard label="Prowizja (mies.)" value={fmt(stats.monthCommission)} sub="przychód minus wypłaty" color="green" />
        </div>

        <AlertsBar bookings={bookings} supabase={supabase} onSelectBooking={(b: any) => { setTab('bookings'); setSelectedBooking(b); }} onOpenTab={(t: string) => setTab(t as any)} />

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
          {(['bookings', 'refunds', 'verify', 'leave', 'payouts', 'complaints', 'cleaners', 'finance', 'packages', 'users', 'settings', 'audit'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-shrink-0 px-3 py-2 text-xs font-semibold rounded-lg transition-all ${
                tab === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'
              }`}
            >
              {t === 'bookings' ? '📋 Zlecenia' : t === 'cleaners' ? '🧹 Sprzątaczki' : t === 'finance' ? '💰 Finanse' : t === 'packages' ? '🎁 Pakiety' : t === 'users' ? '👥 Użytkownicy' : t === 'refunds' ? '💸 Zwroty' : t === 'verify' ? '✅ Weryfikacja' : t === 'leave' ? '🏖️ Urlopy' : t === 'payouts' ? '💳 Wypłaty' : t === 'complaints' ? '⚠️ Reklamacje' : t === 'settings' ? '⚙️ Ustawienia' : '📜 Dziennik'}
            </button>
          ))}
        </div>

        {/* BOOKINGS TAB */}
        {tab === 'bookings' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="search"
                placeholder="Szukaj klienta, sprzątaczki, miasto..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="input-field flex-1 text-sm"
              />
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="input-field sm:w-48 text-sm"
              >
                <option value="">Wszystkie statusy</option>
                {Object.entries(STATUS_LABELS).map(([v, { label }]) => (
                  <option key={v} value={v}>{label}</option>
                ))}
              </select>
            </div>

            <p className="text-xs text-slate-400">{filteredBookings.length} zleceń</p>

            {/* Table — desktop */}
            <div className="hidden sm:block card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    {['Data', 'Klient', 'Usługa', 'Sprzątaczka', 'Kwota', 'Status', ''].map(h => (
                      <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredBookings.map(b => {
                    const s = STATUS_LABELS[b.status] ?? { label: b.status, color: 'bg-slate-100 text-slate-600' };
                    return (
                      <tr key={b.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-medium text-slate-800">{fmtDate(b.scheduled_date)}</p>
                          <p className="text-xs text-slate-400">{String(b.scheduled_time ?? '').slice(0, 5)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-800">{b.client?.full_name ?? '—'}</p>
                          {b.client?.phone && <p className="text-xs text-slate-400">{b.client.phone}</p>}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {SERVICE_LABELS[b.service_type] ?? b.service_type}
                          <p className="text-xs text-slate-400">{b.duration_hours}h</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {b.cleaner?.full_name ?? <span className="text-slate-300 italic">nieprzypisana</span>}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800">
                          {fmt(b.total_price)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs font-semibold px-2 py-1 rounded-full ${s.color}`}>{s.label}</span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => setSelectedBooking(b)}
                            className="text-xs text-[#0E9E7A] font-semibold hover:text-[#13274F]"
                          >
                            Zarządzaj
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredBookings.length === 0 && (
                <div className="text-center py-10 text-slate-400 text-sm">Brak wyników.</div>
              )}
            </div>

            {/* Cards — mobile */}
            <div className="sm:hidden space-y-3">
              {filteredBookings.map(b => {
                const s = STATUS_LABELS[b.status] ?? { label: b.status, color: 'bg-slate-100 text-slate-600' };
                return (
                  <div key={b.id} className="card p-4" onClick={() => setSelectedBooking(b)}>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p className="font-semibold text-slate-800 text-sm">{b.client?.full_name}</p>
                        <p className="text-xs text-slate-400">{fmtDate(b.scheduled_date)} · {String(b.scheduled_time ?? '').slice(0, 5)}</p>
                      </div>
                      <span className={`text-xs font-semibold px-2 py-1 rounded-full ${s.color}`}>{s.label}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>{SERVICE_LABELS[b.service_type]} · {b.duration_hours}h</span>
                      <span className="font-bold text-slate-800">{fmt(b.total_price)}</span>
                    </div>
                    {b.cleaner && <p className="text-xs text-slate-400 mt-1">🧹 {b.cleaner.full_name}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CLEANERS TAB */}
        {tab === 'cleaners' && (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <p className="text-sm text-slate-500">{cleaners.length} sprzątaczek</p>
            </div>
            {cleaners.map(c => (
              <CleanerRow key={c.id} cleaner={c} bookings={bookings} supabase={supabase} onRefresh={() => router.refresh()} />
            ))}
          </div>
        )}

        {/* FINANCE TAB */}
        {tab === 'finance' && (
          <div className="space-y-5">
            {/* Monthly summary */}
            <div className="card p-5">
              <h3 className="font-bold text-slate-800 mb-4">Ten miesiąc — podsumowanie</h3>
              <div className="space-y-3">
                <FinRow label="Przychód brutto" value={fmt(stats.monthRevenue)} />
                <FinRow label="Wypłaty sprzątaczek" value={fmt(stats.monthPayout)} color="text-orange-600" />
                <FinRow label="Zostaje w Blino" value={fmt(stats.monthCommission)} color="text-green-600" bold />
                <FinRow label="Sprzedane pakiety (przedpłaty w tym miesiącu)" value={fmt(stats.packagesSold)} />
              </div>
            </div>

            {/* Per-cleaner breakdown */}
            <div className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="font-bold text-slate-800">Rozliczenie sprzątaczek</h3>
                <p className="text-xs text-slate-400 mt-0.5">tylko zlecenia ukończone</p>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    {['Sprzątaczka', 'Zlecenia', 'Zarobek'].map(h => (
                      <th key={h} className="text-left text-xs font-semibold text-slate-500 px-5 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {cleanerFinance.map(c => (
                    <tr key={c.id} className={!c.is_active ? 'opacity-40' : ''}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-800">{c.full_name}</p>
                        {!c.is_active && <span className="text-xs text-slate-400">nieaktywna</span>}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{c.completedCount}</td>
                      <td className="px-5 py-3 font-bold text-slate-800">{fmt(c.totalEarned)}</td>
                    </tr>
                  ))}
                  {cleanerFinance.length === 0 && (
                    <tr><td colSpan={3} className="px-5 py-6 text-center text-slate-400 text-sm">Brak danych.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PACKAGES TAB */}
        {tab === 'refunds' && <RefundsTab supabase={supabase} />}
        {tab === 'verify' && <VerifyTab supabase={supabase} />}
        {tab === 'leave' && <LeaveTab supabase={supabase} />}
        {tab === 'payouts' && <PayoutsTab supabase={supabase} />}
        {tab === 'complaints' && <ComplaintsTab supabase={supabase} />}
        {tab === 'settings' && <SettingsTab supabase={supabase} isOwner={profile?.role === 'owner'} />}
        {tab === 'audit' && <AuditTab supabase={supabase} />}
        {tab === 'finance' && <ExportCsv supabase={supabase} />}

        {tab === 'users' && (
          <UsersTab users={users} isOwner={profile?.role === 'owner'} supabase={supabase} onRefresh={() => router.refresh()} />
        )}

        {tab === 'packages' && (
          <div className="space-y-5">
            <div className="card p-5">
              <h3 className="font-bold text-slate-800 mb-1">Przyznaj pakiet klientowi</h3>
              <p className="text-xs text-slate-400 mb-4">
                Użyj do: darmowe sprzątanie jako rekompensata, nagroda lojalnościowa, pakiet testowy.
              </p>

              {grantPkgMsg && (
                <div className={`text-sm rounded-xl px-4 py-3 mb-4 ${
                  grantPkgMsg.startsWith('✅') ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'
                }`}>
                  {grantPkgMsg}
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Klient</label>
                  <input
                    type="text"
                    value={grantSearch}
                    onChange={e => setGrantSearch(e.target.value)}
                    placeholder="Szukaj po imieniu, nazwisku lub e-mailu…"
                    className="input-field text-sm mb-2"
                  />
                  <select
                    value={grantPkgClient}
                    onChange={e => setGrantPkgClient(e.target.value)}
                    className="input-field text-sm"
                  >
                    <option value="">— wybierz klienta —</option>
                    {users
                      .filter(u => u.role === 'client')
                      .filter(u => {
                        return includesNorm(u.full_name, grantSearch) || includesNorm(u.email, grantSearch);
                      })
                      .map(u => (
                        <option key={u.id} value={u.id}>
                          {(u.full_name || 'Bez nazwy')} — {u.email}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Pakiet</label>
                  <select
                    value={grantPkgType}
                    onChange={e => setGrantPkgType(e.target.value)}
                    className="input-field text-sm"
                  >
                    <option value="5">5 sprzątań</option>
                    <option value="10">10 sprzątań</option>
                    <option value="20">20 sprzątań</option>
                    <option value="free">1 darmowe sprzątanie (rekompensata)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Długość jednego sprzątania</label>
                  <select value={grantHours} onChange={e => setGrantHours(Number(e.target.value))} className="input-field text-sm">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(h => <option key={h} value={h}>{h} h</option>)}
                  </select>
                  <p className="text-xs text-slate-400 mt-1">
                    {grantPkgType === 'free' ? 'Klient nie płaci, sprzątaczka dostaje normalną stawkę (koszt Blino).' : 'Cena liczona z aktualnej stawki i rabatów w Ustawieniach.'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Notatka (opcjonalnie)</label>
                  <input
                    type="text"
                    value={grantPkgNote}
                    onChange={e => setGrantPkgNote(e.target.value)}
                    placeholder="np. rekompensata za opóźnienie"
                    className="input-field text-sm"
                  />
                </div>

                <button
                  disabled={grantingPkg || !grantPkgClient.trim()}
                  onClick={async () => {
                    setGrantingPkg(true);
                    setGrantPkgMsg('');

                    const free = grantPkgType === 'free';
                    const n = free ? 1 : Number(grantPkgType);
                    const { data, error } = await supabase.rpc('admin_grant_package', {
                      p_client_id: grantPkgClient.trim(), p_cleanings: n, p_hours: grantHours, p_free: free, p_note: grantPkgNote,
                    });
                    setGrantingPkg(false);
                    if (error || !data?.ok) {
                      setGrantPkgMsg(`❌ Błąd: ${data?.reason ?? error?.message ?? 'nieznany'}`);
                    } else {
                      setGrantPkgMsg(`✅ Pakiet przyznany: ${n} × ${grantHours} h.`);
                      setGrantPkgClient('');
                      loadPkgList();
                      setGrantPkgNote('');
                    }
                  }}
                  className="btn-primary disabled:opacity-50 text-sm"
                >
                  {grantingPkg ? 'Przyznawanie...' : 'Przyznaj pakiet'}
                </button>
              </div>
            </div>


            <div className="card p-5">
              <h3 className="font-bold text-slate-800 mb-3">Klienci z pakietami ({pkgList.length})</h3>
              {pkgList.length === 0 ? (
                <p className="text-sm text-slate-400">Brak przyznanych pakietów.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-400 border-b border-slate-100">
                        <th className="py-2 pr-3">Klient</th>
                        <th className="py-2 pr-3">Pakiet</th>
                        <th className="py-2 pr-3">Zużycie</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Data</th>
                        <th className="py-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {pkgList.map(p => {
                        const u = users.find(x => x.id === p.client_id);
                        const pct = p.total_cleanings ? Math.round((p.used_cleanings / p.total_cleanings) * 100) : 0;
                        return (
                          <Fragment key={p.id}>
                          <tr className="border-b border-slate-50 align-top">
                            <td className="py-2 pr-3">
                              <div className="font-semibold text-slate-800">{u?.full_name || 'Bez nazwy'}</div>
                              <div className="text-xs text-slate-400">{u?.email ?? p.client_id.substring(0, 8)}</div>
                            </td>
                            <td className="py-2 pr-3 text-slate-600">
                              {p.total_cleanings} × {p.hours_per_cleaning ?? 3} h
                              {p.notes && <div className="text-xs text-slate-400">{p.notes}</div>}
                            </td>
                            <td className="py-2 pr-3 min-w-[120px]">
                              <div className="text-slate-800 font-medium">{p.used_cleanings} / {p.total_cleanings}</div>
                              <div className="h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
                                <div className="h-full bg-[#0E9E7A]" style={{ width: `${pct}%` }} />
                              </div>
                              <div className="text-xs text-slate-400 mt-0.5">zostało {p.total_cleanings - p.used_cleanings}</div>
                            </td>
                            <td className="py-2 pr-3">
                              <span className={`text-xs px-2 py-0.5 rounded-full ${
                                p.status === 'active' ? 'bg-green-100 text-green-800'
                                : p.status === 'exhausted' ? 'bg-slate-100 text-slate-600'
                                : 'bg-red-100 text-red-700'}`}>
                                {p.status === 'active' ? 'aktywny' : p.status === 'exhausted' ? 'wykorzystany' : 'anulowany'}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-xs text-slate-400 whitespace-nowrap">
                              {p.purchased_at ? new Date(p.purchased_at).toLocaleDateString('pl-PL') : ''}
                            </td>
                            <td className="py-2 whitespace-nowrap text-right">
                              <button onClick={() => togglePkg(p.id)} className="text-xs text-[#0E9E7A] font-semibold mr-3">
                                {openPkg === p.id ? 'Ukryj' : 'Szczegóły'}
                              </button>
                              <button onClick={() => deletePkg(p, u?.full_name || u?.email || '')} className="text-xs text-red-600 font-semibold">Usuń</button>
                            </td>
                          </tr>
                          {openPkg === p.id && (
                            <tr className="bg-slate-50">
                              <td colSpan={6} className="px-3 py-3">
                                {(pkgUses[p.id] ?? []).length === 0 ? (
                                  <p className="text-xs text-slate-400">Pakiet nie był jeszcze użyty do żadnego zamówienia.</p>
                                ) : (
                                  <ul className="space-y-1">
                                    {(pkgUses[p.id] ?? []).map((b: any) => (
                                      <li key={b.id} className="text-xs text-slate-700 flex flex-wrap gap-x-3">
                                        <span className="font-semibold">{b.scheduled_date} {String(b.scheduled_time ?? '').slice(0, 5)}</span>
                                        <span>{b.duration_hours} h</span>
                                        <span>{b.status === 'completed' ? '✅ wykonane' : b.status === 'cancelled' ? '❌ anulowane' : b.status === 'in_progress' ? '🧹 w trakcie' : '📅 zaplanowane'}</span>
                                        <span className="text-slate-400">{(Array.isArray(b.cleaner) ? b.cleaner[0] : b.cleaner)?.full_name ?? 'bez sprzątaczki'}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </td>
                            </tr>
                          )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Booking management modal */}
      {selectedBooking && (
        <BookingModal
          booking={selectedBooking}
          cleaners={cleaners}
          supabase={supabase}
          onClose={() => setSelectedBooking(null)}
          onRefresh={() => { setSelectedBooking(null); router.refresh(); }}
        />
      )}
    </div>
  );
}

// ─────────────────────────── Sub-components ───────────────────────────

function KpiCard({ label, value, sub, color = 'default' }: {
  label: string; value: string; sub: string; color?: string;
}) {
  const colorMap: Record<string, string> = {
    default: 'text-slate-800',
    blue:    'text-blue-600',
    orange:  'text-orange-500',
    green:   'text-green-600',
  };
  return (
    <div className="card p-4">
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      <p className={`text-xl font-black ${colorMap[color]}`}>{value}</p>
      <p className="text-xs text-slate-400 mt-0.5">{sub}</p>
    </div>
  );
}

function FinRow({ label, value, color = 'text-slate-800', bold = false }: {
  label: string; value: string; color?: string; bold?: boolean;
}) {
  return (
    <div className={`flex justify-between items-center ${bold ? 'pt-3 border-t border-slate-100' : ''}`}>
      <span className={`text-sm ${bold ? 'font-bold text-slate-800' : 'text-slate-600'}`}>{label}</span>
      <span className={`font-bold ${bold ? 'text-lg' : 'text-sm'} ${color}`}>{value}</span>
    </div>
  );
}

const POLISH_DISTRICTS: Record<string, string[]> = Object.fromEntries(
  CITIES_DEF.map(c => [c.name, c.districts.map(d => d.name)])
);
const DEFAULT_DISTRICTS = ['Centrum','Śródmieście','Północ','Południe','Wschód','Zachód'];

function getDistricts(cities: string[]) {
  const all = new Set<string>();
  cities.forEach(city => {
    (POLISH_DISTRICTS[city] ?? DEFAULT_DISTRICTS).forEach(d => all.add(d));
  });
  return Array.from(all).sort();
}

function CleanerRow({ cleaner, bookings, supabase, onRefresh }: {
  cleaner: Cleaner;
  bookings: Booking[];
  supabase: ReturnType<typeof getSupabaseClient>;
  onRefresh: () => void;
}) {
  const [toggling, setToggling] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [cities, setCities] = useState<string[]>(cleaner.cities ?? []);
  const [districts, setDistricts] = useState<string[]>(cleaner.districts ?? []);
  const [bio, setBio] = useState(cleaner.bio ?? '');
  const [saving, setSaving] = useState(false);
  const count = bookings.filter(b => b.cleaner?.id === cleaner.id).length;
  const [profOpen, setProfOpen] = useState(false);
  const [prof, setProf] = useState<any>(null);
  const [profLoading, setProfLoading] = useState(false);
  const [vacOpen, setVacOpen] = useState(false);
  const [vacFrom, setVacFrom] = useState('');
  const [vacTo, setVacTo] = useState('');
  const [vacReason, setVacReason] = useState('urlop');
  const [vacList, setVacList] = useState<{ id: string; blocked_date: string; reason: string | null }[]>([]);
  const [vacMsg, setVacMsg] = useState('');
  const todayStr = new Date().toISOString().split('T')[0];

  useEffect(() => {
    if (!profOpen || prof) return;
    (async () => {
      setProfLoading(true);
      const [{ data: p }, { data: cp }, { data: rv }, { data: lv }] = await Promise.all([
        supabase.from('profiles').select('email, phone, city, created_at').eq('id', cleaner.id).maybeSingle(),
        supabase.from('cleaner_profiles').select('experience_years, languages, is_verified, total_jobs').eq('user_id', cleaner.id).maybeSingle(),
        supabase.from('reviews').select('score').eq('cleaner_id', cleaner.id),
        supabase.from('cleaner_leave_requests').select('id, date_from, date_to, status').eq('cleaner_id', cleaner.id)
          .gte('date_to', new Date().toISOString().split('T')[0]).order('date_from'),
      ]);
      const scores = (rv ?? []).map((r: any) => Number(r.score)).filter((n: number) => !isNaN(n));
      setProf({ p, cp, reviews: scores.length, avg: scores.length ? scores.reduce((a: number, b: number) => a + b, 0) / scores.length : null, leave: lv ?? [] });
      setProfLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profOpen]);

  const myBookings = bookings.filter(b => b.cleaner?.id === cleaner.id);
  const doneCount = myBookings.filter(b => b.status === 'completed').length;
  const upcomingJobs = myBookings
    .filter(b => ['assigned', 'confirmed', 'paid', 'in_progress'].includes(b.status) && b.scheduled_date >= todayStr)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date)).slice(0, 5);

  async function loadVac() {
    const { data } = await supabase.from('cleaner_unavailability')
      .select('id, blocked_date, reason').eq('cleaner_id', cleaner.id)
      .gte('blocked_date', todayStr).order('blocked_date');
    setVacList(data ?? []);
  }
  useEffect(() => { if (vacOpen) loadVac(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vacOpen]);

  async function addVac() {
    if (!vacFrom) return;
    const end = vacTo && vacTo >= vacFrom ? vacTo : vacFrom;
    const rows: { cleaner_id: string; blocked_date: string; reason: string | null }[] = [];
    const d = new Date(vacFrom + 'T00:00:00Z');
    const last = new Date(end + 'T00:00:00Z');
    while (d <= last && rows.length < 120) {
      rows.push({ cleaner_id: cleaner.id, blocked_date: d.toISOString().split('T')[0], reason: vacReason || null });
      d.setUTCDate(d.getUTCDate() + 1);
    }
    const { error } = await supabase.from('cleaner_unavailability')
      .upsert(rows, { onConflict: 'cleaner_id,blocked_date', ignoreDuplicates: true });
    if (error) { setVacMsg(`❌ ${error.message}`); return; }
    const clash = bookings.filter(b => b.cleaner?.id === cleaner.id
      && ['assigned', 'confirmed', 'paid'].includes(b.status)
      && b.scheduled_date >= vacFrom && b.scheduled_date <= end).length;
    setVacMsg(clash > 0
      ? `✅ Urlop zapisany. ⚠️ W tym czasie ma już ${clash} przypisanych zleceń — trzeba je przepisać ręcznie.`
      : '✅ Urlop zapisany. Algorytm nie przypisze jej zleceń w tych dniach.');
    setVacFrom(''); setVacTo('');
    loadVac();
  }

  async function removeVac(id: string) {
    await supabase.from('cleaner_unavailability').delete().eq('id', id);
    setVacList(prev => prev.filter(v => v.id !== id));
  }

  const availableDistricts = getDistricts(cities);

  async function toggleActive() {
    setToggling(true);
    const { data, error } = await supabase.from('profiles').update({ is_active: !cleaner.is_active }).eq('id', cleaner.id).select('id');
    setToggling(false);
    if (error || !data?.length) {
      alert(`Nie udało się zapisać zmiany. ${error?.message ?? 'Baza nie zezwoliła na zapis (brak uprawnień administratora do profili).'}`);
      return;
    }
    onRefresh();
  }

  async function saveProfile() {
    setSaving(true);
    const { data, error } = await supabase.from('profiles').update({ cities, districts, bio }).eq('id', cleaner.id).select('id');
    setSaving(false);
    if (error || !data?.length) {
      alert(`Nie udało się zapisać profilu. ${error?.message ?? 'Baza nie zezwoliła na zapis (brak uprawnień administratora do profili).'}`);
      return;
    }
    alert('Zapisano.');
    onRefresh();
  }

  function toggleCity(city: string) {
    setCities(prev => prev.includes(city) ? prev.filter(c => c !== city) : [...prev, city]);
  }
  function toggleDistrict(d: string) {
    setDistricts(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d]);
  }

  const CITIES = Object.keys(POLISH_DISTRICTS);

  return (
    <div className={`card overflow-hidden ${!cleaner.is_active ? 'opacity-60' : ''}`}>
      <div className="p-4 flex items-start gap-3">
        <div className="w-11 h-11 rounded-full bg-green-100 text-green-700 font-bold flex items-center justify-center flex-shrink-0 text-lg">
          {cleaner.full_name[0]}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-slate-800 text-sm">{cleaner.full_name}</p>
            <span className="text-yellow-400 text-xs">★ {cleaner.rating?.toFixed(1) ?? '5.0'}</span>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${cleaner.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
              {cleaner.is_active ? 'Aktywna' : 'Nieaktywna'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {count} zleceń · od {new Date(cleaner.created_at).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}
          </p>
          {cleaner.phone && <a href={`tel:${cleaner.phone}`} className="text-xs text-blue-500">{cleaner.phone}</a>}
          {cleaner.bio && <p className="text-xs text-slate-400 mt-1 italic line-clamp-1">"{cleaner.bio}"</p>}
          {cleaner.districts?.length > 0 && (
            <p className="text-xs text-slate-400 mt-0.5">📍 {cleaner.districts.slice(0,4).join(', ')}{cleaner.districts.length > 4 ? ` +${cleaner.districts.length - 4}` : ''}</p>
          )}
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button onClick={() => setExpanded(e => !e)}
            className="text-xs text-[#0E9E7A] font-medium border border-blue-200 px-2.5 py-1.5 rounded-lg hover:bg-[#EDF6FF]">
            {expanded ? 'Zwiń' : 'Edytuj'}
          </button>
          <button onClick={() => setProfOpen(v => !v)}
            className="text-xs text-slate-700 font-medium border border-slate-300 px-2.5 py-1.5 rounded-lg hover:bg-slate-50">
            Profil
          </button>
          <button onClick={() => setVacOpen(v => !v)}
            className="text-xs text-amber-700 font-medium border border-amber-200 px-2.5 py-1.5 rounded-lg hover:bg-amber-50">
            Urlop
          </button>
          <button onClick={toggleActive} disabled={toggling}
            className="text-xs text-slate-500 font-medium border border-slate-200 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 disabled:opacity-50">
            {cleaner.is_active ? 'Dezaktywuj' : 'Aktywuj'}
          </button>
        </div>
      </div>

      {profOpen && (
        <div className="border-t border-slate-100 p-4 bg-white space-y-3">
          <p className="text-xs font-semibold text-slate-700">👤 Profil — {cleaner.full_name}</p>
          {profLoading || !prof ? (
            <p className="text-xs text-slate-400">Ładowanie...</p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                <p><span className="text-slate-400">E-mail: </span>{prof.p?.email || '—'}</p>
                <p><span className="text-slate-400">Telefon: </span>{prof.p?.phone || cleaner.phone || '—'}</p>
                <p><span className="text-slate-400">Konto od: </span>{prof.p?.created_at ? new Date(prof.p.created_at).toLocaleDateString('pl-PL') : '—'}</p>
                <p><span className="text-slate-400">Zatwierdzona: </span>{prof.cp?.is_verified ? '✅ tak' : '❌ nie'}</p>
                <p><span className="text-slate-400">Doświadczenie: </span>{prof.cp?.experience_years ? `${prof.cp.experience_years} lat` : '—'}</p>
                <p><span className="text-slate-400">Języki: </span>{prof.cp?.languages?.length ? prof.cp.languages.join(', ') : '—'}</p>
                <p><span className="text-slate-400">Miasta: </span>{(cleaner.cities?.length ? cleaner.cities : [cleaner.city].filter(Boolean)).join(', ') || '—'}</p>
                <p><span className="text-slate-400">Dzielnice: </span>{cleaner.districts?.length ? cleaner.districts.join(', ') : '—'}</p>
                <p><span className="text-slate-400">Ocena: </span>{prof.avg != null ? `★ ${prof.avg.toFixed(1)} (${prof.reviews} opinii)` : 'brak opinii'}</p>
                <p><span className="text-slate-400">Wykonane zlecenia: </span>{Math.max(Number(prof.cp?.total_jobs || 0), doneCount)}</p>
              </div>
              {cleaner.bio && <p className="text-xs text-slate-500 italic">„{cleaner.bio}”</p>}
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-1">Najbliższe zlecenia</p>
                {upcomingJobs.length === 0 ? <p className="text-xs text-slate-400">Brak zaplanowanych.</p> : (
                  <ul className="text-xs text-slate-700 space-y-0.5">
                    {upcomingJobs.map(b => (
                      <li key={b.id}>{b.scheduled_date} {String(b.scheduled_time).slice(0, 5)} · {b.client?.full_name || 'klient'} · {STATUS_LABELS[b.status]?.label || b.status}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-1">Urlopy i wnioski</p>
                {prof.leave.length === 0 ? <p className="text-xs text-slate-400">Brak.</p> : (
                  <ul className="text-xs text-slate-700 space-y-0.5">
                    {prof.leave.map((l: any) => (
                      <li key={l.id}>{l.date_from === l.date_to ? l.date_from : `${l.date_from} – ${l.date_to}`} · {l.status === 'approved' ? 'zatwierdzony' : l.status === 'rejected' ? 'odrzucony' : 'czeka na decyzję'}</li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {vacOpen && (
        <div className="border-t border-amber-100 p-4 bg-amber-50/50 space-y-3">
          <p className="text-xs font-semibold text-slate-700">🏖️ Urlop / nieobecność — {cleaner.full_name}</p>
          <div className="flex flex-wrap gap-2">
            <input type="date" value={vacFrom} min={todayStr}
              onChange={e => { setVacFrom(e.target.value); if (vacTo && vacTo < e.target.value) setVacTo(''); }}
              className="flex-1 min-w-[130px] border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm bg-white" />
            <input type="date" value={vacTo} min={vacFrom || todayStr} onChange={e => setVacTo(e.target.value)}
              title="Do (opcjonalnie)"
              className="flex-1 min-w-[130px] border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm bg-white" />
            <input type="text" value={vacReason} onChange={e => setVacReason(e.target.value)} placeholder="Powód"
              className="flex-1 min-w-[110px] border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm bg-white" />
            <button onClick={addVac} disabled={!vacFrom}
              className="px-3 py-1.5 bg-slate-800 text-white text-sm font-semibold rounded-lg disabled:opacity-40">+ Dodaj</button>
          </div>
          <p className="text-xs text-slate-400">Pole „do” jest opcjonalne (jeden dzień, jeśli puste).</p>
          {vacMsg && <p className="text-xs text-slate-700">{vacMsg}</p>}
          {vacList.length === 0 ? (
            <p className="text-xs text-slate-400">Brak zaplanowanych nieobecności.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {vacList.map(v => (
                <span key={v.id} className="inline-flex items-center gap-1.5 bg-white border border-red-100 text-xs text-slate-700 rounded-full pl-2.5 pr-1.5 py-1">
                  {new Date(v.blocked_date + 'T00:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}
                  {v.reason ? ` · ${v.reason}` : ''}
                  <button onClick={() => removeVac(v.id)} className="text-red-400 hover:text-red-600 font-bold">✕</button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {expanded && (
        <div className="border-t border-slate-100 p-4 bg-slate-50 space-y-5">

          {/* Bio */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Bio (pokazywane klientom)</label>
            <textarea
              value={bio}
              onChange={e => setBio(e.target.value)}
              rows={3}
              placeholder="Cześć! Jestem Kasia, sprzątam od 3 lat..."
              className="input-field text-sm resize-none"
            />
          </div>

          {/* Cities */}
          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Obsługiwane miasta</p>
            <div className="flex flex-wrap gap-2">
              {CITIES.map(city => (
                <button key={city} onClick={() => toggleCity(city)}
                  className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${
                    cities.includes(city) ? 'bg-[#0E9E7A] text-white border-[#0E9E7A]' : 'bg-white text-slate-600 border-slate-200 hover:border-[#0E9E7A]'
                  }`}>{city}</button>
              ))}
            </div>
          </div>

          {/* Districts */}
          {availableDistricts.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">Obsługiwane dzielnice</p>
              <div className="flex flex-wrap gap-2">
                {availableDistricts.map(d => (
                  <button key={d} onClick={() => toggleDistrict(d)}
                    className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${
                      districts.includes(d) ? 'bg-green-600 text-white border-green-600' : 'bg-white text-slate-600 border-slate-200 hover:border-green-300'
                    }`}>{d}</button>
                ))}
              </div>
            </div>
          )}

          <button onClick={saveProfile} disabled={saving}
            className="btn-primary text-sm py-2 disabled:opacity-50">
            {saving ? 'Zapisywanie...' : 'Zapisz profil'}
          </button>
        </div>
      )}
    </div>
  );
}

function BookingModal({ booking: b, cleaners, supabase, onClose, onRefresh }: {
  booking: Booking;
  cleaners: Cleaner[];
  supabase: ReturnType<typeof getSupabaseClient>;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [assignId, setAssignId] = useState(b.cleaner?.id ?? '');
  const [status, setStatus] = useState(b.status);
  const [saving, setSaving] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState('');
  const [access, setAccess] = useState<string | null>(null); // kod do domofonu; null = ładuje się

  useEffect(() => {
    supabase.from('bookings').select('address:client_addresses(access_notes)').eq('id', b.id).maybeSingle()
      .then(({ data, error: err }) => { if (err) console.error('Adres:', err.message); setAccess((data as any)?.address?.access_notes ?? ''); });
  }, [supabase, b.id]);

  // Zapis zlecenia; błąd zostaje widoczny w okienku
  async function save(updates: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setError('');
    const { data, error: err } = await supabase.from('bookings').update(updates).eq('id', b.id).select('id');
    setSaving(false);
    if (err || !data?.length) { setError(`Nie udało się zapisać. ${err?.message ?? ''}`); return false; }
    return true;
  }

  async function handleSave() {
    const updates: Record<string, unknown> = { status };
    if (assignId !== (b.cleaner?.id ?? '')) {
      updates.cleaner_id = assignId || null;
      if (assignId && status === 'paid') updates.status = 'assigned';
      if (!assignId && ['assigned', 'confirmed'].includes(status)) updates.status = 'paid'; // wraca do szukania
    }
    if (await save(updates)) onRefresh();
  }

  async function handleCancel(noShow: boolean) {
    setSaving(true);
    setError('');
    const { data, error: err } = await supabase.rpc('admin_cancel_booking', { p_booking_id: b.id, p_no_show: noShow });
    setSaving(false);
    if (err || !data?.ok) { setError(data?.reason ?? err?.message ?? 'Nie udało się anulować.'); return; }
    onRefresh();
  }

  async function runAssign() {
    setSaving(true);
    setError('');
    const r = await fetch('/api/booking/assign', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingId: b.id }),
    }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setSaving(false);
    if (r?.ok && j?.ok !== false) { onRefresh(); return; }
    setError(j?.reason === 'no_candidates' ? 'Nikt nie jest dostępny w tym terminie i dzielnicy. Przypisz kogoś ręcznie.'
      : j?.reason === 'past' ? 'Termin tego zlecenia już minął.' : `Nie udało się uruchomić przydziału. ${j?.error ?? ''}`);
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
          <div>
            <p className="font-bold text-slate-800">Zarządzaj zleceniem</p>
            <p className="text-xs text-slate-400">#{b.id.slice(0, 8)}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>

        <div className="p-5 space-y-5">
          {/* Info */}
          <div className="bg-slate-50 rounded-xl p-4 space-y-2 text-sm">
            <Row label="Klient" value={b.client?.full_name ?? '—'} />
            <Row label="Telefon" value={b.client?.phone || 'nie podano'} />
            <Row label="Usługa" value={`${SERVICE_LABELS[b.service_type] ?? b.service_type} · ${b.duration_hours}h`} />
            <Row label="Data" value={`${new Date(b.scheduled_date).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })} · ${String(b.scheduled_time ?? '').slice(0, 5)}`} />
            <Row label="Adres" value={b.address_snapshot ? `${b.address_snapshot.street}, ${b.address_snapshot.city}` : '—'} />
            <Row label="Kod / wejście" value={access === null ? '…' : access || 'nie podano'} />
            {b.notes && <Row label="Notatki" value={b.notes} />}
            <Row label="Kwota" value={`${b.total_price?.toFixed(2)} zł (wypłata: ${b.cleaner_price?.toFixed(2)} zł)`} />
          </div>

          {/* Assign cleaner */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">Przypisz sprzątaczkę</label>
            <select
              value={assignId}
              onChange={e => setAssignId(e.target.value)}
              className="input-field text-sm"
            >
              <option value="">— nieprzypisana —</option>
              {cleaners.filter(c => c.is_active).map(c => (
                <option key={c.id} value={c.id}>{c.full_name}</option>
              ))}
            </select>
          </div>

          {/* Change status */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">Status</label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="input-field text-sm"
            >
              {Object.entries(STATUS_LABELS)
                .filter(([v]) => v === b.status || !['cancelled', 'refunded'].includes(v)) // anulowanie tylko przyciskiem: liczy zwrot i pakiet
                .map(([v, { label }]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </div>

          {/* ── Opłacone, ale bez sprzątaczki: ręczne uruchomienie przydziału ── */}
          {b.status === 'paid' && !b.cleaner && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <p className="text-sm font-bold text-blue-900 mb-1">🔄 Zlecenie opłacone, brak sprzątaczki</p>
              <p className="text-xs text-blue-700 mb-3">Uruchom przydział jeszcze raz — oferta pójdzie do najlepiej dopasowanej sprzątaczki.</p>
              <button
                onClick={runAssign}
                disabled={saving}
                className="w-full py-2.5 bg-blue-600 text-white font-bold rounded-xl text-sm hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Uruchamiam...' : 'Uruchom przydział sprzątaczki'}
              </button>
            </div>
          )}

          {/* ── Tymczasowy przycisk: potwierdź płatność BLIK ── */}
          {b.status === 'pending_payment' && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <p className="text-sm font-bold text-amber-900 mb-1">💰 Oczekuje na płatność BLIK</p>
              <p className="text-xs text-amber-700 mb-3">
                Sprawdź przelew na koncie, następnie potwierdź płatność — sprzątaczka zostanie automatycznie przypisana.
              </p>
              <button
                onClick={async () => { if (await save({ status: 'paid', paid_at: new Date().toISOString() })) await runAssign(); }}
                disabled={saving}
                className="w-full py-2.5 bg-green-600 text-white font-bold rounded-xl text-sm hover:bg-green-700 disabled:opacity-50"
              >
                {saving ? 'Zapisywanie...' : '✅ Potwierdź płatność BLIK'}
              </button>
            </div>
          )}

          {error && <p className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{error}</p>}

          {confirmCancel ? (
            <div className="border border-red-200 rounded-xl p-4 space-y-2">
              <p className="text-sm font-semibold text-slate-800">Dlaczego anulujesz?</p>
              <button onClick={() => handleCancel(false)} disabled={saving} className="w-full py-2.5 bg-red-600 text-white font-semibold rounded-xl text-sm disabled:opacity-50">
                Odwołuje Blino: pełny zwrot dla klienta
              </button>
              {!['pending_payment'].includes(b.status) && (
                <button onClick={() => handleCancel(true)} disabled={saving} className="w-full py-2.5 border border-red-200 text-red-700 font-semibold rounded-xl text-sm disabled:opacity-50">
                  Klient nieobecny: opłata 100%, sprzątaczka dostaje swoją część
                </button>
              )}
              <button onClick={() => setConfirmCancel(false)} className="w-full py-2 text-sm text-slate-500">Nie anuluj</button>
            </div>
          ) : (
            <div className="flex gap-3">
              <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 disabled:opacity-50">
                {saving ? 'Zapisywanie...' : 'Zapisz zmiany'}
              </button>
              {!['cancelled', 'refunded', 'completed'].includes(b.status) && (
                <button onClick={() => setConfirmCancel(true)} className="px-4 py-3 border border-red-200 text-red-600 font-semibold rounded-xl text-sm hover:bg-red-50">
                  Anuluj
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="text-slate-400 w-20 flex-shrink-0">{label}</span>
      <span className="text-slate-800 font-medium">{value}</span>
    </div>
  );
}


type UserRow = {
  id: string; full_name: string | null; email: string | null; phone: string | null;
  role: string; created_at: string;
};

const ROLE_LABEL: Record<string, string> = { client: 'Klient', cleaner: 'Sprzątaczka', manager: 'Manager', owner: 'Właściciel' };

function UsersTab({ users, isOwner, supabase, onRefresh }: {
  users: UserRow[]; isOwner: boolean; supabase: any; onRefresh: () => void;
}) {
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [target, setTarget] = useState<UserRow | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const list = users.filter(u => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (!q) return true;
    return includesNorm(u.full_name, q) || includesNorm(u.email, q) || (u.phone || '').includes(q.trim());
  });

  async function setRole(u: UserRow, role: string) {
    setMsg('');
    const { data, error } = await supabase.rpc('admin_set_role', { p_user_id: u.id, p_role: role });
    if (error || !data?.ok) { setMsg(data?.reason || 'Nie udało się zmienić roli.'); return; }
    onRefresh();
  }

  async function doDelete() {
    if (!target) return;
    setBusy(true); setMsg('');
    const { data, error } = await supabase.rpc('admin_delete_user', { p_user_id: target.id });
    setBusy(false);
    if (error || !data?.ok) { setMsg(data?.reason || 'Nie udało się usunąć konta.'); return; }
    setTarget(null); setTyped('');
    onRefresh();
  }

  const confirmWord = (target?.email || target?.full_name || '').trim();

  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Szukaj: imię, e-mail, telefon"
          className="input-field flex-1 min-w-[200px]" />
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="input-field w-auto">
          <option value="">Wszyscy ({users.length})</option>
          {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {msg && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{msg}</div>}
      <div className="card divide-y divide-slate-100">
        {list.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Brak użytkowników.</p>}
        {list.map(u => (
          <div key={u.id} className="p-4 flex flex-wrap items-center gap-3 justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-slate-800 truncate">{u.full_name || '—'}</p>
              <p className="text-xs text-slate-500 truncate">{u.email || '—'}{u.phone ? ` · ${u.phone}` : ''}</p>
              <p className="text-xs text-slate-400">Od {fmtDate(u.created_at)}</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {isOwner && u.role !== 'owner' ? (
                <select value={u.role} onChange={e => setRole(u, e.target.value)} className="input-field w-auto text-xs py-1.5">
                  <option value="client">Klient</option>
                  <option value="cleaner">Sprzątaczka</option>
                  <option value="manager">Manager</option>
                </select>
              ) : (
                <span className="text-xs font-semibold px-2 py-1 rounded-lg bg-slate-100 text-slate-600">{ROLE_LABEL[u.role] || u.role}</span>
              )}
              {isOwner && u.role !== 'owner' && (
                <button onClick={() => { setTarget(u); setTyped(''); setMsg(''); }} className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50">
                  Usuń
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {target && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-bold text-slate-800">Usunąć to konto?</h3>
            <p className="text-sm text-slate-600">
              <strong>{target.full_name || target.email}</strong> zostanie usunięty razem z zamówieniami, adresami,
              ocenami i pakietami. Tego nie można cofnąć.
            </p>
            <p className="text-xs text-slate-500">Dla potwierdzenia wpisz: <strong>{confirmWord}</strong></p>
            <input value={typed} onChange={e => setTyped(e.target.value)} className="input-field" autoFocus />
            {msg && <p className="text-sm text-red-600">{msg}</p>}
            <div className="flex gap-2 justify-end">
              <button onClick={() => setTarget(null)} className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200">Anuluj</button>
              <button onClick={doDelete} disabled={busy || typed.trim().toLowerCase() !== confirmWord.toLowerCase()}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-red-600 text-white disabled:opacity-40">
                {busy ? 'Usuwam...' : 'Usuń na zawsze'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
