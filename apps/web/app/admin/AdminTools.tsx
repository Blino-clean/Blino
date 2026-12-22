'use client';
import { useEffect, useState, useCallback } from 'react';
import { SERVICE_LABELS } from '../../lib/services';

const fmtZl = (n: number | null | undefined) => (Number(n || 0)).toFixed(2).replace('.', ',') + ' zł';
const fmtDay = (d: string) => new Date(d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtStamp = (d: string) => new Date(d).toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

function useLoad<T>(load: () => Promise<T>, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await load()); } catch (e: any) { setError(e?.message || 'Błąd ładowania danych.'); }
    setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, loading, error, reload };
}

function Empty({ text }: { text: string }) {
  return <p className="p-8 text-center text-sm text-slate-400">{text}</p>;
}
function Err({ text }: { text: string }) {
  return text ? <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{text}</div> : null;
}

/* ---------- Alerty na górze panelu ---------- */
function warsawNowMs() {
  const s = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' }); // "YYYY-MM-DD HH:MM:SS"
  return Date.parse(s.replace(' ', 'T') + 'Z');
}

export function AlertsBar({ bookings, supabase, onSelectBooking, onOpenTab }: {
  bookings: any[]; supabase: any; onSelectBooking: (b: any) => void; onOpenTab: (t: string) => void;
}) {
  const [counts, setCounts] = useState({ refunds: 0, verify: 0, complaints: 0, leave: 0 });
  useEffect(() => {
    (async () => {
      try {
        const [r, c] = await Promise.all([
          supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('refund_status', 'pending'),
          supabase.from('complaints').select('id', { count: 'exact', head: true }).eq('status', 'new'),
        ]);
        const { data: cl } = await supabase.from('profiles')
          .select('id, cleaner_profiles(is_verified)').eq('role', 'cleaner');
        const verify = (cl || []).filter((p: any) => !one<any>(p.cleaner_profiles)?.is_verified).length;
        const lv = await supabase.from('cleaner_leave_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending');
        setCounts({ refunds: r.count || 0, complaints: c.count || 0, verify, leave: lv.count || 0 });
      } catch {}
    })();
  }, [supabase]);

  const now = warsawNowMs();
  const unassigned = bookings
    .filter(b => !b.cleaner && ['paid', 'assigned'].includes(b.status) && b.scheduled_date)
    .map(b => ({ b, h: (Date.parse(`${b.scheduled_date}T${String(b.scheduled_time).slice(0, 5)}:00Z`) - now) / 3.6e6 }))
    .filter(x => x.h > -1 && x.h < 24)
    .sort((a, z) => a.h - z.h);

  if (!unassigned.length && !counts.refunds && !counts.verify && !counts.complaints && !counts.leave) return null;

  return (
    <div className="space-y-2">
      {unassigned.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-sm font-bold text-red-800 mb-2">🚨 Bez sprzątaczki, a wizyta w ciągu 24 godzin ({unassigned.length})</p>
          <div className="space-y-1.5">
            {unassigned.map(({ b, h }) => (
              <button key={b.id} onClick={() => onSelectBooking(b)}
                className="w-full text-left text-sm bg-white border border-red-100 rounded-lg px-3 py-2 hover:bg-red-50 flex justify-between gap-2">
                <span className="truncate">{b.client?.full_name || 'Klient'} · {b.scheduled_date} {String(b.scheduled_time).slice(0, 5)}</span>
                <span className="font-semibold text-red-700 flex-shrink-0">{h <= 0 ? 'trwa' : `za ${Math.max(1, Math.round(h))} h`} · Przydziel</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2 flex-wrap">
        {counts.refunds > 0 && <button onClick={() => onOpenTab('refunds')} className="text-xs font-semibold px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">💸 Zwroty do wykonania: {counts.refunds}</button>}
        {counts.verify > 0 && <button onClick={() => onOpenTab('verify')} className="text-xs font-semibold px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">✅ Sprzątaczki do weryfikacji: {counts.verify}</button>}
        {counts.leave > 0 && <button onClick={() => onOpenTab('leave')} className="text-xs font-semibold px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">🏖️ Wnioski urlopowe: {counts.leave}</button>}
        {counts.complaints > 0 && <button onClick={() => onOpenTab('complaints')} className="text-xs font-semibold px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">⚠️ Nowe reklamacje: {counts.complaints}</button>}
      </div>
    </div>
  );
}

/* ---------- Wypłaty ---------- */
export function PayoutsTab({ supabase }: { supabase: any }) {
  const { data, loading, error, reload } = useLoad<any>(async () => {
    const { data: rows, error } = await supabase.from('bookings')
      .select('id, cleaner_id, scheduled_date, status, cleaner_price, payout_status, payout_paid_at')
      .in('status', ['completed', 'cancelled']).gt('cleaner_price', 0)
      .order('scheduled_date', { ascending: false }).limit(1000);
    if (error) throw error;
    const ids = Array.from(new Set((rows || []).map((r: any) => r.cleaner_id).filter(Boolean)));
    let names: Record<string, any> = {};
    if (ids.length) {
      const { data: ppl } = await supabase.from('profiles').select('id, full_name, phone').in('id', ids);
      (ppl || []).forEach((p: any) => { names[p.id] = p; });
    }
    return { rows: rows || [], names };
  });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState('');

  async function pay(id: string) {
    setBusy(id); setMsg('');
    const { data: r, error } = await supabase.rpc('admin_mark_payout', { p_cleaner_id: id });
    setBusy('');
    if (error || !r?.ok) { setMsg(r?.reason || error?.message || 'Nie udało się zapisać.'); return; }
    setMsg(`✅ Oznaczono jako wypłacone: ${fmtZl(r.amount)} (zleceń: ${r.jobs}).`);
    reload();
  }

  const rows: any[] = data?.rows || [];
  const names = data?.names || {};
  const groups: Record<string, { pending: any[]; paidSum: number }> = {};
  rows.forEach(r => {
    if (!r.cleaner_id) return;
    const g = (groups[r.cleaner_id] ||= { pending: [], paidSum: 0 });
    if (r.payout_status === 'paid') g.paidSum += Number(r.cleaner_price || 0);
    else g.pending.push(r);
  });
  const list = Object.entries(groups).map(([id, g]) => ({
    id, who: names[id], pending: g.pending, paidSum: g.paidSum,
    sum: g.pending.reduce((s, r) => s + Number(r.cleaner_price || 0), 0),
  })).sort((a, b) => b.sum - a.sum);
  const totalPending = list.reduce((s, x) => s + x.sum, 0);

  return (
    <div className="space-y-3">
      <Err text={error || msg} />
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-600">
        Do wypłaty łącznie: <strong className="text-slate-800">{fmtZl(totalPending)}</strong>. Wypłaty wykonujesz przelewem poza aplikacją, a tu klikasz „Wypłacone”. Sprzątaczka od razu widzi zmianę u siebie.
      </div>
      <div className="card divide-y divide-slate-100">
        {loading && <Empty text="Ładowanie..." />}
        {!loading && list.length === 0 && <Empty text="Brak zarobków do rozliczenia." />}
        {list.map(x => (
          <div key={x.id} className="p-4">
            <div className="flex flex-wrap gap-3 items-center justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-slate-800">{x.who?.full_name || '—'}</p>
                <p className="text-xs text-slate-500">{x.who?.phone ? `tel. ${x.who.phone} · ` : ''}wypłacono dotychczas: {fmtZl(x.paidSum)}</p>
                <p className="text-sm mt-1">Do wypłaty: <strong className={x.sum > 0 ? 'text-amber-700' : 'text-slate-400'}>{fmtZl(x.sum)}</strong> <span className="text-xs text-slate-400">({x.pending.length} zleceń)</span></p>
              </div>
              <div className="flex gap-2">
                {x.pending.length > 0 && (
                  <button onClick={() => setOpen(open === x.id ? '' : x.id)} className="text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 text-slate-600">{open === x.id ? 'Zwiń' : 'Zlecenia'}</button>
                )}
                <button onClick={() => pay(x.id)} disabled={busy === x.id || x.sum <= 0}
                  className="text-xs font-semibold px-3 py-2 rounded-lg bg-[#0E9E7A] text-white disabled:opacity-40">Wypłacone</button>
              </div>
            </div>
            {open === x.id && (
              <ul className="mt-3 text-xs text-slate-600 space-y-0.5">
                {x.pending.map((r: any) => (
                  <li key={r.id}>{r.scheduled_date} · {fmtZl(r.cleaner_price)}{r.status === 'cancelled' ? ' · odwołane (opłata)' : ''}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Urlopy ---------- */
export function LeaveTab({ supabase }: { supabase: any }) {
  const { data, loading, error, reload } = useLoad<any[]>(async () => {
    const { data: rows, error } = await supabase.from('cleaner_leave_requests')
      .select('*').order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    const ids = Array.from(new Set((rows || []).map((r: any) => r.cleaner_id)));
    let names: Record<string, any> = {};
    if (ids.length) {
      const { data: ppl } = await supabase.from('profiles').select('id, full_name, phone').in('id', ids);
      (ppl || []).forEach((p: any) => { names[p.id] = p; });
    }
    return (rows || []).map((r: any) => ({ ...r, who: names[r.cleaner_id] || null }));
  });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  async function decide(id: string, approve: boolean) {
    setBusy(id); setMsg('');
    const { data, error } = await supabase.rpc('admin_decide_leave', { p_id: id, p_approve: approve });
    setBusy('');
    if (error || !data?.ok) { setMsg(data?.reason || error?.message || 'Nie udało się zapisać.'); return; }
    if (approve && data.clash > 0) setMsg(`⚠️ Zatwierdzono, ale sprzątaczka ma w tym czasie ${data.clash} przypisanych zleceń — przepisz je ręcznie.`);
    reload();
  }

  const pending = (data || []).filter(r => r.status === 'pending');
  const done = (data || []).filter(r => r.status !== 'pending');
  const range = (r: any) => r.date_from === r.date_to ? fmtDay(r.date_from) : `${fmtDay(r.date_from)} – ${fmtDay(r.date_to)}`;

  return (
    <div className="space-y-3">
      <Err text={error || msg} />
      <h3 className="text-sm font-bold text-slate-700">Do zatwierdzenia ({pending.length})</h3>
      <div className="card divide-y divide-slate-100">
        {loading && <Empty text="Ładowanie..." />}
        {!loading && pending.length === 0 && <Empty text="Brak wniosków urlopowych." />}
        {pending.map(r => (
          <div key={r.id} className="p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-slate-800">{r.who?.full_name || '—'}</p>
              <p className="text-sm text-slate-700">🏖️ {range(r)}</p>
              {r.reason && <p className="text-xs text-slate-500">Powód: {r.reason}</p>}
              <p className="text-xs text-slate-400">Złożono {fmtStamp(r.created_at)}{r.who?.phone ? ` · tel. ${r.who.phone}` : ''}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => decide(r.id, true)} disabled={busy === r.id} className="text-xs font-semibold px-3 py-2 rounded-lg bg-[#0E9E7A] text-white disabled:opacity-50">Zatwierdź</button>
              <button onClick={() => decide(r.id, false)} disabled={busy === r.id} className="text-xs font-semibold px-3 py-2 rounded-lg border border-red-200 text-red-600 disabled:opacity-50">Odrzuć</button>
            </div>
          </div>
        ))}
      </div>
      {done.length > 0 && (
        <>
          <h3 className="text-sm font-bold text-slate-700 pt-2">Rozpatrzone</h3>
          <div className="card divide-y divide-slate-100">
            {done.slice(0, 30).map(r => (
              <div key={r.id} className="p-3 flex justify-between gap-3 text-sm">
                <span className="truncate">{r.who?.full_name || '—'} · {range(r)}{r.reason ? ` · ${r.reason}` : ''}</span>
                <span className={r.status === 'approved' ? 'text-green-700 font-semibold' : 'text-red-600 font-semibold'}>{r.status === 'approved' ? 'Zatwierdzony' : 'Odrzucony'}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Zwroty ---------- */
export function RefundsTab({ supabase }: { supabase: any }) {
  const { data, loading, error, reload } = useLoad<any[]>(async () => {
    const { data, error } = await supabase.from('bookings')
      .select('id, scheduled_date, total_price, cancel_fee, refund_amount, refund_status, cancelled_at, client:profiles!bookings_client_id_fkey(full_name,email,phone)')
      .in('refund_status', ['pending', 'done']).order('cancelled_at', { ascending: false }).limit(100);
    if (error) throw error;
    return data || [];
  });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  async function done(id: string) {
    setBusy(id); setMsg('');
    const { data, error } = await supabase.rpc('admin_mark_refunded', { p_booking_id: id });
    setBusy('');
    if (error || !data?.ok) { setMsg(data?.reason || 'Nie udało się zapisać.'); return; }
    reload();
  }

  const pending = (data || []).filter(b => b.refund_status === 'pending');
  const finished = (data || []).filter(b => b.refund_status === 'done');
  const sum = pending.reduce((s, b) => s + Number(b.refund_amount || 0), 0);

  return (
    <div className="space-y-3">
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-600">
        Zwrot wykonujesz ręcznie u operatora płatności (BLIK / karta), a tutaj tylko zaznaczasz, że jest zrobiony.
        {pending.length > 0 && <> Do zwrotu: <strong>{pending.length}</strong> zleceń, łącznie <strong>{fmtZl(sum)}</strong>.</>}
      </div>
      <Err text={error || msg} />
      <div className="card divide-y divide-slate-100">
        {loading && <Empty text="Ładowanie..." />}
        {!loading && pending.length === 0 && <Empty text="Brak zwrotów do wykonania. 🎉" />}
        {pending.map(b => {
          const c = one<any>(b.client);
          return (
            <div key={b.id} className="p-4 flex flex-wrap gap-3 items-center justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-slate-800">{fmtZl(b.refund_amount)} <span className="font-normal text-slate-500">dla {c?.full_name || 'klienta'}</span></p>
                <p className="text-xs text-slate-500 truncate">{c?.email || ''}{c?.phone ? ` · ${c.phone}` : ''}</p>
                <p className="text-xs text-slate-400">Zlecenie z {fmtDay(b.scheduled_date)} · cena {fmtZl(b.total_price)} · opłata za anulowanie {fmtZl(b.cancel_fee)}</p>
              </div>
              <button onClick={() => done(b.id)} disabled={busy === b.id}
                className="text-xs font-semibold px-3 py-2 rounded-lg bg-[#0E9E7A] text-white disabled:opacity-50">
                {busy === b.id ? 'Zapisuję...' : 'Zwrócono'}
              </button>
            </div>
          );
        })}
      </div>
      {finished.length > 0 && (
        <details className="card p-4">
          <summary className="text-sm font-semibold text-slate-600 cursor-pointer">Wykonane zwroty ({finished.length})</summary>
          <div className="mt-3 divide-y divide-slate-100">
            {finished.slice(0, 30).map(b => (
              <p key={b.id} className="py-2 text-xs text-slate-500">{fmtZl(b.refund_amount)} · {one<any>(b.client)?.full_name || 'klient'} · zlecenie z {fmtDay(b.scheduled_date)}</p>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/* ---------- Weryfikacja sprzątaczek ---------- */
export function VerifyTab({ supabase }: { supabase: any }) {
  const { data, loading, error, reload } = useLoad<any[]>(async () => {
    const { data, error } = await supabase.from('profiles')
      .select('id, full_name, email, phone, created_at, cleaner_profiles(is_verified, is_active, experience_years, bio)')
      .eq('role', 'cleaner').order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return data || [];
  });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  async function review(id: string, approve: boolean) {
    setBusy(id); setMsg('');
    const { data, error } = await supabase.rpc('admin_review_cleaner', { p_user_id: id, p_approve: approve });
    setBusy('');
    if (error || !data?.ok) { setMsg(data?.reason || 'Nie udało się zapisać.'); return; }
    reload();
  }

  const rows = (data || []).map(p => ({ p, cp: one<any>(p.cleaner_profiles) }));
  const waiting = rows.filter(r => !r.cp?.is_verified);
  const verified = rows.filter(r => r.cp?.is_verified);

  return (
    <div className="space-y-3">
      <Err text={error || msg} />
      <h3 className="text-sm font-bold text-slate-700">Do weryfikacji ({waiting.length})</h3>
      <div className="card divide-y divide-slate-100">
        {loading && <Empty text="Ładowanie..." />}
        {!loading && waiting.length === 0 && <Empty text="Nikt nie czeka na weryfikację." />}
        {waiting.map(({ p, cp }) => (
          <div key={p.id} className="p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-slate-800">{p.full_name || '—'}</p>
              <p className="text-xs text-slate-500 truncate">{p.email}{p.phone ? ` · ${p.phone}` : ''}</p>
              <p className="text-xs text-slate-400">Zarejestrowana {fmtDay(p.created_at)}{cp?.experience_years ? ` · doświadczenie: ${cp.experience_years} lat` : ''}</p>
              {cp?.bio && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{cp.bio}</p>}
              {cp && cp.is_active === false && <p className="text-xs text-red-500 mt-1">Odrzucona / nieaktywna</p>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => review(p.id, true)} disabled={busy === p.id} className="text-xs font-semibold px-3 py-2 rounded-lg bg-[#0E9E7A] text-white disabled:opacity-50">Zatwierdź</button>
              <button onClick={() => review(p.id, false)} disabled={busy === p.id} className="text-xs font-semibold px-3 py-2 rounded-lg border border-red-200 text-red-600 disabled:opacity-50">Odrzuć</button>
            </div>
          </div>
        ))}
      </div>
      <h3 className="text-sm font-bold text-slate-700 pt-2">Zweryfikowane ({verified.length})</h3>
      <div className="card divide-y divide-slate-100">
        {verified.length === 0 && <Empty text="Brak zweryfikowanych sprzątaczek." />}
        {verified.map(({ p }) => (
          <div key={p.id} className="p-3 flex items-center justify-between gap-2">
            <span className="text-sm text-slate-700 truncate">{p.full_name || p.email}</span>
            <button onClick={() => review(p.id, false)} disabled={busy === p.id} className="text-xs text-slate-400 hover:text-red-600">Cofnij weryfikację</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Reklamacje ---------- */
const CAT: Record<string, string> = { quality: 'Jakość sprzątania', damage: 'Uszkodzenie', late: 'Spóźnienie / nieobecność', billing: 'Płatność', other: 'Inne' };
const CSTATUS: Record<string, string> = { new: 'Nowe', in_progress: 'W trakcie', closed: 'Zamknięte' };

export function ComplaintsTab({ supabase }: { supabase: any }) {
  const { data, loading, error, reload } = useLoad<any[]>(async () => {
    const { data, error } = await supabase.from('complaints')
      .select('id, created_at, category, message, status, admin_note, booking_id, author:profiles!complaints_author_id_fkey(full_name,email,phone)')
      .order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return data || [];
  });
  const [filter, setFilter] = useState('open');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  async function save(c: any, status: string) {
    setMsg('');
    const note = notes[c.id] ?? c.admin_note ?? '';
    const { data, error } = await supabase.rpc('admin_set_complaint', { p_id: c.id, p_status: status, p_note: note });
    if (error || !data?.ok) { setMsg(data?.reason || 'Nie udało się zapisać.'); return; }
    reload();
  }

  const list = (data || []).filter(c => filter === 'all' ? true : filter === 'open' ? c.status !== 'closed' : c.status === filter);

  return (
    <div className="space-y-3">
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 w-fit">
        {[['open', 'Otwarte'], ['closed', 'Zamknięte'], ['all', 'Wszystkie']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${filter === k ? 'bg-white shadow-sm text-slate-800' : 'text-slate-500'}`}>{l}</button>
        ))}
      </div>
      <Err text={error || msg} />
      <div className="space-y-3">
        {loading && <div className="card"><Empty text="Ładowanie..." /></div>}
        {!loading && list.length === 0 && <div className="card"><Empty text="Brak reklamacji." /></div>}
        {list.map(c => {
          const a = one<any>(c.author);
          return (
            <div key={c.id} className="card p-4 space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-semibold text-slate-800 text-sm">{CAT[c.category] || c.category} · {a?.full_name || 'użytkownik'}</p>
                <span className="text-xs font-semibold px-2 py-1 rounded-lg bg-slate-100 text-slate-600">{CSTATUS[c.status]}</span>
              </div>
              <p className="text-xs text-slate-400">{fmtStamp(c.created_at)}{a?.email ? ` · ${a.email}` : ''}{a?.phone ? ` · ${a.phone}` : ''}</p>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{c.message}</p>
              <textarea value={notes[c.id] ?? c.admin_note ?? ''} onChange={e => setNotes({ ...notes, [c.id]: e.target.value })}
                placeholder="Notatka wewnętrzna (widoczna tylko dla administracji)" rows={2} className="input-field text-sm" />
              <div className="flex gap-2 flex-wrap">
                {c.status !== 'in_progress' && <button onClick={() => save(c, 'in_progress')} className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600">W trakcie</button>}
                {c.status !== 'closed' && <button onClick={() => save(c, 'closed')} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0E9E7A] text-white">Zamknij</button>}
                {c.status === 'closed' && <button onClick={() => save(c, 'new')} className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600">Otwórz ponownie</button>}
                <button onClick={() => save(c, c.status)} className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600">Zapisz notatkę</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Ustawienia ---------- */
export function SettingsTab({ supabase, isOwner }: { supabase: any; isOwner: boolean }) {
  const { data, loading, error, reload } = useLoad<any[]>(async () => {
    const { data, error } = await supabase.from('app_settings').select('key, value, label').order('key');
    if (error) throw error;
    return data || [];
  });
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');

  async function save(key: string) {
    setMsg(''); setOk('');
    const raw = (vals[key] ?? '').replace(',', '.');
    const n = Number(raw);
    if (raw === '' || Number.isNaN(n)) { setMsg('Wpisz liczbę.'); return; }
    const { data, error } = await supabase.rpc('admin_update_setting', { p_key: key, p_value: n });
    if (error || !data?.ok) { setMsg(data?.reason || 'Nie udało się zapisać.'); return; }
    setOk('Zapisano. Nowe wartości działają od następnego zamówienia.');
    setVals(v => { const c = { ...v }; delete c[key]; return c; });
    reload();
  }

  return (
    <div className="space-y-3">
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-600">
        Te wartości sterują kalkulatorem cen, opłatami za anulowanie i podziałem zarobków. Zmiana nie wpływa na już złożone zamówienia.
        {!isOwner && ' Zmieniać je może tylko właściciel.'}
      </div>
      <Err text={error || msg} />
      {ok && <div className="bg-green-50 border border-green-200 text-green-700 text-sm rounded-xl px-4 py-3">{ok}</div>}
      <div className="card divide-y divide-slate-100">
        {loading && <Empty text="Ładowanie..." />}
        {(data || []).map(s => (
          <div key={s.key} className="p-4 flex flex-wrap gap-3 items-center justify-between">
            <p className="text-sm text-slate-700 flex-1 min-w-[200px]">{s.label}</p>
            <div className="flex gap-2 items-center">
              <input value={vals[s.key] ?? String(s.value)} onChange={e => setVals({ ...vals, [s.key]: e.target.value })}
                disabled={!isOwner} inputMode="decimal" className="input-field w-24 text-right" />
              {isOwner && vals[s.key] !== undefined && vals[s.key] !== String(s.value) && (
                <button onClick={() => save(s.key)} className="text-xs font-semibold px-3 py-2 rounded-lg bg-[#0E9E7A] text-white">Zapisz</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Dziennik zdarzeń ---------- */
const ACTION_LABEL: Record<string, string> = {
  user_deleted: 'Usunięto konto', role_changed: 'Zmieniono rolę', setting_changed: 'Zmieniono ustawienie',
  refund_done: 'Wykonano zwrot', cleaner_approved: 'Zatwierdzono sprzątaczkę', cleaner_rejected: 'Odrzucono sprzątaczkę',
  package_granted: 'Przyznano pakiet', booking_cancelled: 'Anulowano zlecenie (firma)', booking_no_show: 'Klient nieobecny (opłata 100%)',
  package_deleted: 'Usunięto pakiet', payout_done: 'Oznaczono wypłatę', leave_approved: 'Zatwierdzono urlop', leave_rejected: 'Odrzucono urlop', complaint_new: 'Reklamacja: otwarta ponownie', complaint_in_progress: 'Reklamacja: w trakcie', complaint_closed: 'Reklamacja: zamknięta',
};

const ROLE_PL: Record<string, string> = { owner: 'właściciel', manager: 'administrator', cleaner: 'sprzątaczka', client: 'klient' };
const CAT_PL: Record<string, string> = { other: 'inne', quality: 'jakość sprzątania', late: 'spóźnienie', damage: 'szkoda', payment: 'płatność' };

function auditLines(l: any): string[] {
  const d = l.details || {};
  const out: string[] = [];
  if (d.target_name || d.target_email) {
    const who = [d.target_name || 'bez imienia', d.target_role ? `(${ROLE_PL[d.target_role] || d.target_role})` : ''].filter(Boolean).join(' ');
    out.push(`Dotyczy: ${who}${d.target_email ? ` · ${d.target_email}` : ''}${d.target_phone ? ` · tel. ${d.target_phone}` : ''}`);
  }
  if (d.email && !d.target_email) out.push(`Konto: ${d.email}${d.role ? ` (${ROLE_PL[d.role] || d.role})` : ''}`);
  if (d.from && d.to) out.push(`Rola: ${ROLE_PL[d.from] || d.from} → ${ROLE_PL[d.to] || d.to}`);
  if (d.booking_date) out.push(`Zlecenie: ${d.booking_date} ${String(d.booking_time || '').slice(0, 5)} · ${SERVICE_LABELS[d.booking_service] || d.booking_service || ''} · klient: ${d.booking_client || '—'}`);
  if (d.package) out.push(`Pakiet: ${d.package}${d.total != null ? ` · wykorzystano ${d.used}/${d.total}` : ''}`);
  if (d.fee != null) out.push(`Opłata: ${d.fee} zł · zwrot: ${d.refund} zł`);
  if (d.payout_amount != null) out.push(`Wypłata: ${d.payout_amount} zł · zleceń: ${d.payout_jobs}`);
  if (d.leave_from) out.push(`Urlop: ${d.leave_from} – ${d.leave_to}${d.leave_reason ? ` · ${d.leave_reason}` : ''}`);
  if (d.amount != null) out.push(`Kwota zwrotu: ${d.amount} zł`);
  if (d.complaint_author || d.complaint_category) out.push(`Reklamacja od: ${d.complaint_author || '—'}${d.complaint_author_email ? ` · ${d.complaint_author_email}` : ''} · kategoria: ${CAT_PL[d.complaint_category] || d.complaint_category || '—'}`);
  if (d.setting_label || (d.old != null && d.new != null)) out.push(`${d.setting_label || l.target}: ${d.old} → ${d.new}`);
  if (out.length === 0 && l.target) out.push(`ID: ${l.target}`);
  return out;
}

export function AuditTab({ supabase }: { supabase: any }) {
  const { data, loading, error } = useLoad<any[]>(async () => {
    const { data, error } = await supabase.from('admin_audit_log')
      .select('id, created_at, actor_name, action, target, details').order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return data || [];
  });
  return (
    <div className="space-y-3">
      <Err text={error} />
      <div className="card divide-y divide-slate-100">
        {loading && <Empty text="Ładowanie..." />}
        {!loading && (data || []).length === 0 && <Empty text="Brak wpisów." />}
        {(data || []).map(l => (
          <div key={l.id} className="p-3 text-sm">
            <p className="text-slate-800">
              <strong>{ACTION_LABEL[l.action] || l.action}</strong>
              {' · wykonał: '}{l.actor_name || 'system'}{l.details?.actor_role ? ` (${ROLE_PL[l.details.actor_role] || l.details.actor_role})` : ''}
            </p>
            {auditLines(l).map((t, i) => <p key={i} className="text-xs text-slate-600 break-words">{t}</p>)}
            <p className="text-xs text-slate-400">{fmtStamp(l.created_at)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Eksport do Excela (CSV) ---------- */
function csvCell(v: any) {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const STATUS: Record<string, string> = { completed: 'Ukończone', cancelled: 'Anulowane', paid: 'Opłacone', confirmed: 'Potwierdzone', assigned: 'Przypisane', in_progress: 'W trakcie', pending_payment: 'Oczekuje płatności', refunded: 'Zwrócone' };

export function ExportCsv({ supabase }: { supabase: any }) {
  const [month, setMonth] = useState(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' }).slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function run() {
    setBusy(true); setMsg('');
    try {
      const [y, m] = month.split('-').map(Number);
      const start = `${month}-01`;
      const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
      const { data, error } = await supabase.from('bookings')
        .select('scheduled_date, scheduled_time, service_type, status, total_price, cleaner_price, cancel_fee, refund_amount, client:profiles!bookings_client_id_fkey(full_name), cleaner:profiles!bookings_cleaner_id_fkey(full_name)')
        .gte('scheduled_date', start).lt('scheduled_date', next).in('status', ['completed', 'cancelled'])
        .order('scheduled_date').limit(5000);
      if (error) throw error;
      const rows = data || [];
      if (!rows.length) { setMsg('Brak ukończonych i anulowanych zleceń w tym miesiącu.'); setBusy(false); return; }
      const head = ['Data', 'Godzina', 'Usługa', 'Status', 'Klient', 'Sprzątaczka', 'Cena brutto (zł)', 'Wypłata sprzątaczki (zł)', 'Przychód Blino (zł)', 'Opłata za anulowanie (zł)', 'Zwrot dla klienta (zł)'];
      const num = (n: any) => Number(n || 0).toFixed(2).replace('.', ',');
      const lines = rows.map((b: any) => {
        const done = b.status === 'completed';
        const revenue = done ? Number(b.total_price || 0) : Number(b.cancel_fee || 0);
        const payout = Number(b.cleaner_price || 0);
        return [b.scheduled_date, String(b.scheduled_time).slice(0, 5), SERVICE_LABELS[b.service_type] || b.service_type, STATUS[b.status] || b.status,
          one<any>(b.client)?.full_name, one<any>(b.cleaner)?.full_name,
          num(revenue), num(payout), num(revenue - payout), num(b.cancel_fee), num(b.refund_amount)].map(csvCell).join(';');
      });
      const csv = '﻿' + [head.join(';'), ...lines].join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `blino-zlecenia-${month}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg(`Pobrano ${rows.length} wierszy.`);
    } catch (e: any) { setMsg(e?.message || 'Nie udało się pobrać danych.'); }
    setBusy(false);
  }

  return (
    <div className="card p-4 flex flex-wrap items-center gap-3 justify-between">
      <div>
        <p className="text-sm font-semibold text-slate-800">📥 Eksport do Excela</p>
        <p className="text-xs text-slate-500">Ukończone i anulowane zlecenia z wybranego miesiąca (plik CSV, otwiera się w Excelu).</p>
        {msg && <p className="text-xs text-slate-600 mt-1">{msg}</p>}
      </div>
      <div className="flex gap-2 items-center">
        <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="input-field w-auto" />
        <button onClick={run} disabled={busy} className="text-xs font-semibold px-3 py-2.5 rounded-lg bg-[#13274F] text-white disabled:opacity-50">{busy ? 'Pobieram...' : 'Pobierz'}</button>
      </div>
    </div>
  );
}
