'use client';
import { getDistrictNames, canonicalDistricts } from '../../lib/cities';
import { useState, useEffect } from 'react';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';
import { BlinoLogo } from '../../components/BlinoLogo';
import { getSupabaseClient } from '../../lib/supabase-client';
import { CHECKLISTS, serviceLabel } from '../../lib/services';
import { validPhone } from '../../lib/phone';
import AvailabilityPanel from './AvailabilityPanel';
import ReviewsTab from './ReviewsTab';
import LevelCard from './LevelCard';

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  pending_payment: { label: 'Oczekuje płatności', color: 'bg-amber-100 text-amber-800' },
  paid:            { label: 'Opłacone', color: 'bg-[#EDF6FF] text-[#13274F]' },
  assigned:        { label: 'Przypisane', color: 'bg-indigo-100 text-indigo-800' },
  confirmed:       { label: 'Potwierdzone', color: 'bg-green-100 text-green-800' },
  in_progress:     { label: 'W toku', color: 'bg-purple-100 text-purple-800' },
  completed:       { label: 'Ukończone', color: 'bg-slate-100 text-slate-600' },
  cancelled:       { label: 'Anulowane', color: 'bg-red-100 text-red-700' },
};
const REPORT_TYPES = [
  { id: 'issue', label: '⚠️ Problem z klientem' },
  { id: 'damage', label: '💥 Uszkodzenie' },
  { id: 'absence', label: '🤒 Nieobecność' },
  { id: 'other', label: '📝 Inne' },
];
// Kalendarz to prywatne notatki. Nieobecności zgłasza się w zakładce Grafik (wniosek zatwierdza administrator).
const EVENT_TYPES = [
  { id: 'personal', label: '📅 Osobiste' },
  { id: 'note', label: '📝 Notatka' },
];

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
}
function formatShort(d: string) {
  return new Date(d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
}

const WARSAW_DISTRICTS = getDistrictNames('Warszawa');
const todayWarsaw = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
/** Termin minął, a sprzątanie nie zostało rozpoczęte. */
const isOverdue = (b: any) => ['paid', 'assigned', 'confirmed'].includes(b.status) && b.scheduled_date < todayWarsaw();

export default function CleanerClient({ profile, verified = true, bookings, calendarEvents: initEvents, reports: initReports, reviews }: any) {
  const supabase = getSupabaseClient();
  const [tab, setTab] = useState<'bookings'|'schedule'|'reviews'|'calendar'|'reports'|'earnings'|'settings'>('bookings');
  const [bookingTab, setBookingTab] = useState<'upcoming'|'history'>('upcoming');
  const [events, setEvents] = useState(initEvents);
  const [reports, setReports] = useState(initReports);
  const [actionLoading, setActionLoading] = useState<string|null>(null);
  const [actionError, setActionError] = useState('');
  const [districts, setDistricts] = useState<string[]>(canonicalDistricts(profile.districts));
  const [districtsSaving, setDistrictsSaving] = useState(false);
  const [districtsSaved, setDistrictsSaved] = useState(false);
  const [districtsError, setDistrictsError] = useState('');
  const [phone, setPhone] = useState<string>(profile.phone ?? '');
  const [phoneMsg, setPhoneMsg] = useState('');
  const { t } = useLang();

  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({ title:'', date:'', time_start:'', time_end:'', type:'note', notes:'' });
  const [eventSaving, setEventSaving] = useState(false);

  const [showReportForm, setShowReportForm] = useState(false);
  const [reportForm, setReportForm] = useState({ type:'other', description:'', booking_id:'' });
  const [reportSaving, setReportSaving] = useState(false);

  // Oferty Uber-style
  const [offers, setOffers] = useState<any[]>([]);
  const [offerLoading, setOfferLoading] = useState<string|null>(null);
  const [now2, setNow2] = useState(Date.now());

  useEffect(() => {
    // Sprawdź URL params (accept/reject kliknięte w emailu)
    const params = new URLSearchParams(window.location.search);
    const acceptId = params.get('accept');
    const rejectId = params.get('reject');
    if (acceptId || rejectId) {
      supabase.from('booking_offers')
        .select('id')
        .eq('booking_id', (acceptId || rejectId)!)
        .eq('cleaner_id', profile.id)
        .eq('status', 'pending')
        .maybeSingle()
        .then(({ data }) => {
          if (data) handleOffer(data.id, acceptId ? 'accept' : 'reject');
          else setActionError('Ta oferta już wygasła albo została rozpatrzona.');
        });
      window.history.replaceState({}, '', '/cleaner');
    }

    loadOffers();
    const interval = setInterval(() => { loadOffers(); setNow2(Date.now()); }, 30000);
    const tick = setInterval(() => setNow2(Date.now()), 1000);
    return () => { clearInterval(interval); clearInterval(tick); };
  }, []);

  async function loadOffers() {
    const { data } = await supabase
      .from('booking_offers')
      .select('id, booking_id, expires_at, bookings(service_type, scheduled_date, scheduled_time, duration_hours, address_snapshot)')
      .eq('cleaner_id', profile.id)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString());
    setOffers(data ?? []);
  }

  async function handleOffer(offerId: string, action: 'accept' | 'reject') {
    setOfferLoading(offerId);
    setActionError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/accept-offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ offerId, action }),
      });
      if (res.ok) {
        setOffers(o => o.filter(x => x.id !== offerId));
        if (action === 'accept') window.location.reload();
      } else {
        const out = await res.json().catch(() => ({}));
        setActionError(out.error || 'Nie udało się zapisać odpowiedzi. Spróbuj ponownie.');
        loadOffers();
      }
    } catch {
      setActionError('Brak połączenia. Sprawdź internet i spróbuj ponownie.');
    } finally {
      setOfferLoading(null);
    }
  }

  function timeLeft(expiresAt: string): string {
    const diff = new Date(expiresAt).getTime() - now2;
    if (diff <= 0) return 'Wygasła';
    const m = Math.floor(diff / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${m}:${s.toString().padStart(2,'0')}`;
  }

  // Kolejność: w toku, potem od najbliższego terminu; zaległe na końcu, żeby nikt nie zaczął ich przez pomyłkę
  const rank = (b: any) => b.status === 'in_progress' ? 0 : isOverdue(b) ? 2 : 1;
  const upcoming = bookings.filter(b => ['pending_payment','paid','assigned','confirmed','in_progress'].includes(b.status))
    .sort((x: any, y: any) => rank(x) - rank(y) || `${x.scheduled_date}${x.scheduled_time}`.localeCompare(`${y.scheduled_date}${y.scheduled_time}`));
  const history = bookings.filter(b => ['completed','cancelled'].includes(b.status));

  const now = new Date();
  // Zarobek ze zlecenia: ukończone = cleaner_price (awaryjnie 80% ceny); odwołane z opłatą = cleaner_price (część opłaty)
  const earnOf = (b: any) => b.status === 'completed'
    ? Number(b.cleaner_price ?? b.total_price * 0.80)
    : Number(b.cleaner_price ?? 0);
  const paidJobs = bookings
    .filter((b: any) => b.status === 'completed' || (b.status === 'cancelled' && Number(b.cleaner_price ?? 0) > 0))
    .sort((x: any, y: any) => String(y.scheduled_date).localeCompare(String(x.scheduled_date)));
  const thisMonth = paidJobs.filter((b: any) => {
    const d = new Date(b.scheduled_date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const monthEarnings = thisMonth.reduce((s: number, b: any) => s + earnOf(b), 0);
  const totalEarnings = paidJobs.reduce((s: number, b: any) => s + earnOf(b), 0);
  const pendingTotal = (paidJobs as any[]).filter(b => b.payout_status !== 'paid').reduce((sum: number, b: any) => sum + earnOf(b), 0);
  const byMonth: { key: string; label: string; sum: number; n: number }[] = [];
  for (const b of paidJobs as any[]) {
    const d = new Date(b.scheduled_date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    let row = byMonth.find(r => r.key === key);
    if (!row) { row = { key, label: d.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' }), sum: 0, n: 0 }; byMonth.push(row); }
    row.sum += earnOf(b); row.n += 1;
  }

  async function updateStatus(id: string, status: string) {
    setActionLoading(id);
    setActionError('');
    const { data, error } = await supabase.from('bookings').update({ status }).eq('id', id).select('id');
    if (error || !data?.length) {
      console.error('Status:', error?.message);
      setActionError('Nie udało się zmienić statusu. Odśwież stronę i spróbuj ponownie.');
      setActionLoading(null);
      return;
    }
    if (status === 'completed') {
      await fetch('/api/email/completed', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingId: id }),
      }).catch(() => {});
    }
    window.location.reload();
  }

  async function savePhone() {
    if (!validPhone(phone)) { setPhoneMsg('Podaj poprawny numer telefonu, np. 500 000 000.'); return; }
    const { error } = await supabase.from('profiles').update({ phone: phone.trim() }).eq('id', profile.id);
    if (error) console.error('Telefon:', error.message);
    setPhoneMsg(error ? 'Nie udało się zapisać. Spróbuj ponownie.' : '✓ Zapisano');
  }

  async function saveEvent() {
    if (!eventForm.title || !eventForm.date) return;
    setEventSaving(true);
    const { data } = await supabase.from('cleaner_calendar_events').insert({
      cleaner_id: profile.id, title: eventForm.title, date: eventForm.date,
      time_start: eventForm.time_start || null, time_end: eventForm.time_end || null,
      type: eventForm.type, notes: eventForm.notes || null,
    }).select().single();
    setEventSaving(false);
    if (data) {
      setEvents((e: any[]) => [...e, data].sort((a,b) => a.date.localeCompare(b.date)));
      setEventForm({ title:'', date:'', time_start:'', time_end:'', type:'note', notes:'' });
      setShowEventForm(false);
    }
  }

  async function deleteEvent(id: string) {
    await supabase.from('cleaner_calendar_events').delete().eq('id', id);
    setEvents((e: any[]) => e.filter(x => x.id !== id));
  }

  async function saveReport() {
    if (!reportForm.description) return;
    setReportSaving(true);
    const { data } = await supabase.from('cleaner_reports').insert({
      cleaner_id: profile.id, booking_id: reportForm.booking_id || null,
      type: reportForm.type, description: reportForm.description,
    }).select().single();
    setReportSaving(false);
    if (data) {
      setReports((r: any[]) => [data, ...r]);
      setReportForm({ type:'other', description:'', booking_id:'' });
      setShowReportForm(false);
    }
  }

  async function saveDistricts() {
    setDistrictsSaving(true);
    setDistrictsError('');
    const { data, error } = await supabase.from('profiles').update({ districts: canonicalDistricts(districts) }).eq('id', profile.id).select('id');
    setDistrictsSaving(false);
    if (error || !data?.length) { setDistrictsError('Nie udało się zapisać dzielnic. Spróbuj ponownie.'); return; }
    setDistrictsSaved(true);
    setTimeout(() => setDistrictsSaved(false), 2500);
  }

  const inp = "w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E9E7A] bg-white";

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0"><BlinoLogo size="sm" /><LangSwitcher /></div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-sm text-slate-600">{profile.full_name?.split(' ')[0]}</span>
            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-[#13274F] font-bold text-sm">
              {profile.full_name?.[0] ?? '?'}
            </div>
            <button
              onClick={async () => { await supabase.auth.signOut(); window.location.href = '/login'; }}
              className="ml-1 text-xs font-medium text-red-600 hover:bg-red-50 border border-red-100 rounded-lg px-2.5 py-1.5"
            >
              Wyloguj
            </button>
          </div>
        </div>
      </header>

      {!verified && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 text-sm px-4 py-3 text-center">
          Twój profil czeka na zatwierdzenie przez zespół Blino. Zlecenia zaczniesz dostawać po zatwierdzeniu.
        </div>
      )}

      <div className="bg-gradient-to-br from-blue-600 to-blue-700 text-white px-4 py-6">
        <div className="max-w-lg mx-auto">
          <p className="text-white/60 text-sm mb-1">Cześć, {profile.full_name?.split(' ')[0]}! 👋</p>
          <h1 className="text-2xl font-bold mb-4">{t('cleaner_panel')}</h1>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white/15 rounded-xl p-3 text-center">
              <p className="text-2xl font-bold">{upcoming.length}</p>
              <p className="text-xs text-white/60">nadchodzące</p>
            </div>
            <div className="bg-white/15 rounded-xl p-3 text-center">
              <p className="text-2xl font-bold">{monthEarnings.toFixed(0)} zł</p>
              <p className="text-xs text-white/60">ten miesiąc</p>
            </div>
            <div className="bg-white/15 rounded-xl p-3 text-center">
              <p className="text-2xl font-bold">{history.filter(b=>b.status==='completed').length}</p>
              <p className="text-xs text-white/60">ukończone</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border-b border-slate-100 sticky top-14 z-10">
        <div className="max-w-lg mx-auto px-4 flex gap-1 overflow-x-auto">
          {[{id:'bookings',label:'🧹 '+t('tab_bookings').replace('🧹 ','')},{id:'schedule',label:'🗓️ Grafik'},{id:'reviews',label:'⭐ Opinie'},{id:'calendar',label:'📝 '+t('tab_calendar').replace('📅 ','')},{id:'reports',label:'📋 '+t('tab_reports').replace('📋 ','')},{id:'earnings',label:'💰 '+t('tab_earnings').replace('💰 ','')},{id:'settings',label:'⚙️ '+t('tab_settings').replace('⚙️ ','')}].map(t => (
            <button key={t.id} onClick={() => setTab(t.id as any)}
              className={`px-4 py-3.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${tab===t.id?'border-[#0E9E7A] text-blue-600':'border-transparent text-slate-500 hover:text-slate-700'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-5 space-y-4">
        {actionError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 flex justify-between gap-3">
            <span>{actionError}</span>
            <button onClick={() => setActionError('')} aria-label="Zamknij">✕</button>
          </div>
        )}

        {tab === 'schedule' && <AvailabilityPanel cleanerId={profile.id} />}

        {tab === 'reviews' && (<>
          <LevelCard
            completedTotal={bookings.filter((b: any) => b.status === 'completed').length}
            avgScore={reviews.length ? reviews.reduce((s: number, r: any) => s + Number(r.score), 0) / reviews.length : null}
          />
          <ReviewsTab reviews={reviews} />
        </>)}

        {tab === 'bookings' && (<>

          {/* ── Nowe oferty Uber-style ── */}
          {offers.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"/>
                <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wide">Nowe oferty ({offers.length})</h2>
              </div>
              {offers.map((offer: any) => {
                const b = offer.bookings;
                const addr = b?.address_snapshot ?? {};
                const tl = timeLeft(offer.expires_at);
                const expiring = new Date(offer.expires_at).getTime() - now2 < 5 * 60 * 1000;
                return (
                  <div key={offer.id} className={`rounded-2xl border-2 p-4 space-y-3 ${expiring ? 'border-red-400 bg-red-50' : 'border-[#0E9E7A] bg-blue-50'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-800 text-base">{serviceLabel(b?.service_type)}</p>
                        <p className="text-sm text-slate-600">{b?.scheduled_date ? new Date(b.scheduled_date+'T00:00:00').toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long'}) : ''} · {(b?.scheduled_time??'').substring(0,5)} · {b?.duration_hours}h</p>
                      </div>
                      <div className={`text-right shrink-0 font-bold text-lg tabular-nums ${expiring ? 'text-red-600' : 'text-blue-600'}`}>
                        ⏱ {tl}
                      </div>
                    </div>
                    {addr.city && (
                      <div className="flex items-center gap-2 text-sm text-slate-700">
                        <span>📍</span>
                        <span>{addr.district ? `${addr.district}, ` : ''}{addr.city}</span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        onClick={() => handleOffer(offer.id, 'reject')}
                        disabled={offerLoading === offer.id}
                        className="py-3 rounded-xl text-sm font-bold border-2 border-red-400 text-red-600 bg-white hover:bg-red-50 disabled:opacity-50 transition-colors">
                        {offerLoading === offer.id ? '...' : '❌ Rezygnuję'}
                      </button>
                      <button
                        onClick={() => handleOffer(offer.id, 'accept')}
                        disabled={offerLoading === offer.id}
                        className="py-3 rounded-xl text-sm font-bold bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 transition-colors">
                        {offerLoading === offer.id ? '...' : '✅ Przyjmuję'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex gap-2">
            {[{id:'upcoming',label:`Nadchodzące${upcoming.length>0?` (${upcoming.length})`:''}`},{id:'history',label:'Historia'}].map(t=>(
              <button key={t.id} onClick={()=>setBookingTab(t.id as any)}
                className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${bookingTab===t.id?'bg-blue-600 border-[#0E9E7A] text-white':'bg-white border-slate-200 text-slate-600'}`}>
                {t.label}
              </button>
            ))}
          </div>
          {bookingTab==='upcoming' && (upcoming.length===0
            ? <div className="text-center py-16 text-slate-400"><p className="text-4xl mb-3">🧹</p><p className="font-medium">Brak nadchodzących zleceń</p></div>
            : upcoming.map((b: any)=><BookingCard key={b.id} booking={b} onAction={updateStatus} loading={actionLoading===b.id}/>)
          )}
          {bookingTab==='history' && (history.length===0
            ? <div className="text-center py-16 text-slate-400"><p className="text-4xl mb-3">📂</p><p className="font-medium">Brak historii</p></div>
            : history.map(b=><BookingCard key={b.id} booking={b} onAction={updateStatus} loading={actionLoading===b.id}/>)
          )}
        </>)}

        {tab === 'calendar' && (<>
          <button onClick={()=>setShowEventForm(true)} className="w-full bg-[#0E9E7A] text-white rounded-xl py-3 text-sm font-semibold hover:bg-[#0c8a6a]">
            + Dodaj wydarzenie
          </button>
          {showEventForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-semibold text-slate-800">Nowe wydarzenie</h3>
              <input value={eventForm.title} onChange={e=>setEventForm(f=>({...f,title:e.target.value}))} placeholder="Tytuł *" className={inp}/>
              <input type="date" value={eventForm.date} onChange={e=>setEventForm(f=>({...f,date:e.target.value}))} className={inp}/>
              <div className="grid grid-cols-2 gap-2">
                <input type="time" value={eventForm.time_start} onChange={e=>setEventForm(f=>({...f,time_start:e.target.value}))} className={inp}/>
                <input type="time" value={eventForm.time_end} onChange={e=>setEventForm(f=>({...f,time_end:e.target.value}))} className={inp}/>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {EVENT_TYPES.map(t=>(
                  <button key={t.id} type="button" onClick={()=>setEventForm(f=>({...f,type:t.id}))}
                    className={`py-2 px-2 rounded-xl text-xs font-medium border transition-all text-center ${eventForm.type===t.id?'bg-blue-600 border-[#0E9E7A] text-white':'bg-white border-slate-200 text-slate-700'}`}>
                    {t.label}
                  </button>
                ))}
              </div>
              <textarea value={eventForm.notes} onChange={e=>setEventForm(f=>({...f,notes:e.target.value}))} placeholder="Notatka (opcjonalnie)" rows={2} className={inp+' resize-none'}/>
              <div className="flex gap-2">
                <button onClick={()=>setShowEventForm(false)} className="flex-1 py-2 rounded-xl text-sm border border-slate-200 text-slate-600">Anuluj</button>
                <button onClick={saveEvent} disabled={eventSaving} className="flex-1 py-2 rounded-xl text-sm bg-[#0E9E7A] text-white font-semibold disabled:opacity-50">
                  {eventSaving?'Zapisuję...':'Zapisz'}
                </button>
              </div>
            </div>
          )}
          {events.length===0 && !showEventForm && (
            <div className="text-center py-16 text-slate-400"><p className="text-4xl mb-3">📅</p><p className="font-medium">Brak wydarzeń</p><p className="text-sm mt-1">Tu zapisujesz prywatne notatki. Urlop zgłosisz w zakładce Grafik.</p></div>
          )}
          {events.map((ev: any)=>(
            <div key={ev.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start gap-3">
              <div className="text-2xl">{EVENT_TYPES.find(t=>t.id===ev.type)?.label.split(' ')[0]??'🔴'}</div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-800">{ev.title}</p>
                <p className="text-sm text-slate-500">{formatShort(ev.date)}{ev.time_start?` · ${ev.time_start.substring(0,5)}`:''}{ev.time_end?`–${ev.time_end.substring(0,5)}`:''}</p>
                {ev.notes&&<p className="text-sm text-slate-400 mt-1">{ev.notes}</p>}
              </div>
              <button onClick={()=>deleteEvent(ev.id)} className="text-slate-300 hover:text-red-400 text-lg">✕</button>
            </div>
          ))}
        </>)}

        {tab === 'reports' && (<>
          <button onClick={()=>setShowReportForm(true)} className="w-full bg-[#0E9E7A] text-white rounded-xl py-3 text-sm font-semibold hover:bg-[#0c8a6a]">
            + Nowe zgłoszenie
          </button>
          {showReportForm && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-semibold text-slate-800">Nowe zgłoszenie</h3>
              <div className="space-y-2">
                {REPORT_TYPES.map(t=>(
                  <button key={t.id} type="button" onClick={()=>setReportForm(f=>({...f,type:t.id}))}
                    className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium border text-left transition-all ${reportForm.type===t.id?'bg-blue-600 border-[#0E9E7A] text-white':'bg-white border-slate-200 text-slate-700'}`}>
                    {t.label}
                  </button>
                ))}
              </div>
              <select value={reportForm.booking_id} onChange={e=>setReportForm(f=>({...f,booking_id:e.target.value}))} className={inp}>
                <option value="">Powiąż ze zleceniem (opcjonalnie)</option>
                {bookings.map((b:any)=>(
                  <option key={b.id} value={b.id}>{formatShort(b.scheduled_date)} · {serviceLabel(b.service_type)}</option>
                ))}
              </select>
              <textarea value={reportForm.description} onChange={e=>setReportForm(f=>({...f,description:e.target.value}))} placeholder="Opisz sytuację *" rows={4} className={inp+' resize-none'}/>
              <div className="flex gap-2">
                <button onClick={()=>setShowReportForm(false)} className="flex-1 py-2 rounded-xl text-sm border border-slate-200 text-slate-600">Anuluj</button>
                <button onClick={saveReport} disabled={reportSaving} className="flex-1 py-2 rounded-xl text-sm bg-[#0E9E7A] text-white font-semibold disabled:opacity-50">
                  {reportSaving?'Wysyłam...':'Wyślij'}
                </button>
              </div>
            </div>
          )}
          {reports.length===0 && !showReportForm && (
            <div className="text-center py-16 text-slate-400"><p className="text-4xl mb-3">✅</p><p className="font-medium">Brak zgłoszeń</p></div>
          )}
          {reports.map((r:any)=>(
            <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-slate-800">{REPORT_TYPES.find(t=>t.id===r.type)?.label??r.type}</span>
                <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${r.status==='resolved'?'bg-green-100 text-green-700':r.status==='reviewed'?'bg-[#EDF6FF] text-[#13274F]':'bg-amber-100 text-amber-700'}`}>
                  {r.status==='resolved'?'Rozwiązane':r.status==='reviewed'?'W trakcie':'Nowe'}
                </span>
              </div>
              <p className="text-sm text-slate-600">{r.description}</p>
              <p className="text-xs text-slate-400 mt-2">{new Date(r.created_at).toLocaleDateString('pl-PL')}</p>
            </div>
          ))}
        </>)}

        {tab === 'settings' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-800 mb-1">Mój telefon</h3>
              <p className="text-sm text-slate-500 mb-3">Na ten numer wysyłamy SMS-y o zleceniach. Klient go nie widzi.</p>
              <div className="flex gap-2">
                <input type="tel" autoComplete="tel" aria-label="Mój telefon" value={phone} maxLength={30} placeholder="+48 500 000 000"
                  onChange={e => { setPhone(e.target.value); setPhoneMsg(''); }} className={inp + ' min-w-0 flex-1'} />
                <button onClick={savePhone} className="px-4 rounded-xl bg-[#0E9E7A] text-white text-sm font-semibold">Zapisz</button>
              </div>
              {phoneMsg && <p className={`text-sm mt-2 ${phoneMsg.startsWith('✓') ? 'text-green-600' : 'text-red-600'}`}>{phoneMsg}</p>}
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-800 mb-1">Moje dzielnice</h3>
              <p className="text-sm text-slate-500 mb-4">Zaznacz dzielnice, w których chcesz pracować. Oferty dostaniesz tylko z tych dzielnic. Brak wyboru oznacza całą Warszawę.</p>
              {districtsError && <p className="text-sm text-red-600 mb-3">{districtsError}</p>}
              <div className="grid grid-cols-2 gap-2 mb-5">
                {WARSAW_DISTRICTS.map(d => {
                  const active = districts.includes(d);
                  return (
                    <button key={d} type="button"
                      onClick={() => setDistricts(arr => active ? arr.filter(x => x !== d) : [...arr, d])}
                      className={`py-2.5 px-3 rounded-xl text-sm font-medium border text-left transition-all ${active ? 'bg-blue-600 border-[#0E9E7A] text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-[#0E9E7A]'}`}>
                      {active ? '✓ ' : ''}{d}
                    </button>
                  );
                })}
              </div>
              <button onClick={saveDistricts} disabled={districtsSaving}
                className="w-full py-3 bg-[#0E9E7A] text-white rounded-xl text-sm font-semibold hover:bg-[#0c8a6a] disabled:opacity-50">
                {districtsSaved ? '✓ Zapisano!' : districtsSaving ? 'Zapisuję...' : 'Zapisz dzielnice'}
              </button>
            </div>
          </div>
        )}

        {tab === 'earnings' && (<>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center">
              <p className="text-xs text-slate-500 mb-1">Ten miesiąc</p>
              <p className="text-2xl font-bold text-green-600">{monthEarnings.toFixed(2)} zł</p>
              <p className="text-xs text-slate-400 mt-1">{thisMonth.length} zleceń</p>
            </div>
            <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4 text-center">
              <p className="text-xs text-amber-700 mb-1">Do wypłaty</p>
              <p className="text-2xl font-bold text-amber-700">{pendingTotal.toFixed(2)} zł</p>
              <p className="text-xs text-amber-600/70 mt-1">oczekuje</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center">
              <p className="text-xs text-slate-500 mb-1">Łącznie</p>
              <p className="text-2xl font-bold text-slate-800">{totalEarnings.toFixed(2)} zł</p>
              <p className="text-xs text-slate-400 mt-1">{paidJobs.length} zleceń</p>
            </div>
          </div>
          {byMonth.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100">
                <h3 className="font-semibold text-slate-800">Miesiąc po miesiącu</h3>
              </div>
              {byMonth.slice(0, 12).map(r => (
                <div key={r.key} className="px-4 py-2.5 border-b border-slate-50 last:border-0 flex items-center justify-between">
                  <p className="text-sm text-slate-700 capitalize">{r.label} <span className="text-xs text-slate-400">· {r.n} zleceń</span></p>
                  <p className="font-semibold text-slate-800">{r.sum.toFixed(2)} zł</p>
                </div>
              ))}
            </div>
          )}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-800">Historia zarobków</h3>
            </div>
            {paidJobs.length === 0
              ? <p className="text-center text-slate-400 text-sm py-8">Brak ukończonych zleceń</p>
              : paidJobs.map((b: any) => (
                <div key={b.id} className="px-4 py-3 border-b border-slate-50 last:border-0 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{formatShort(b.scheduled_date)} · {serviceLabel(b.service_type)}</p>
                    <p className="text-xs text-slate-400">{b.address_snapshot?.city}{b.status === 'cancelled' ? ' · odwołane (opłata za późne odwołanie)' : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-green-600">+{earnOf(b).toFixed(2)} zł</p>
                    <p className={`text-xs ${b.payout_status === 'paid' ? 'text-green-600' : 'text-amber-600'}`}>{b.payout_status === 'paid' ? 'Wypłacone' : 'Oczekuje na wypłatę'}</p>
                  </div>
                </div>
              ))
            }
          </div>
          <p className="text-xs text-slate-400 text-center px-4">„Do wypłaty” to zarobki, które jeszcze nie zostały Ci wypłacone. O terminach wypłat poinformuje Cię administrator.</p>
        </>)}
      </div>
    </div>
  );
}

function BookingCard({ booking: b, onAction, loading }: any) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const status = STATUS_CONFIG[b.status] ?? { label: b.status, color: 'bg-slate-100 text-slate-600' };
  const addr = b.address_snapshot;
  const active = ['assigned', 'confirmed', 'in_progress'].includes(b.status);
  const today = todayWarsaw();
  const overdue = isOverdue(b);
  const note = String(b.notes ?? '').replace(/\s*\[[^\]]*\]/g, '').trim(); // bez znaczników systemowych
  const items = CHECKLISTS[b.service_type] ?? CHECKLISTS.standard;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-800">{serviceLabel(b.service_type)}</p>
          <p className="text-sm text-slate-500">{b.scheduled_date === today && <b className="text-[#0E9E7A]">Dziś · </b>}{formatDate(b.scheduled_date)} · {b.scheduled_time?.substring(0,5)} · {b.duration_hours}h</p>
        </div>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${overdue ? 'bg-red-100 text-red-700' : status.color}`}>{overdue ? 'Termin minął' : status.label}</span>
      </div>
      {addr?.street && (
        <div className="flex items-start gap-2 text-sm text-slate-600">
          <span>📍</span>
          <span>
            {addr.street}{addr.floor ? `, p./m. ${addr.floor}` : ''}, {[addr.district, addr.city].filter(Boolean).join(', ')}
            {active && <a href={`https://maps.google.com/?q=${encodeURIComponent(`${addr.street}, ${addr.city}`)}`} target="_blank" rel="noopener noreferrer" className="block text-xs text-[#0E9E7A] font-semibold mt-0.5">Otwórz w Mapach →</a>}
          </span>
        </div>
      )}
      {active && b.details && (<>
        <div className="flex items-start gap-2 text-sm text-slate-600"><span>🔑</span>
          <span>Wejście: {b.details.access_notes || <span className="text-slate-400">klient nie podał kodu</span>}</span></div>
        <div className="flex items-start gap-2 text-sm text-slate-600"><span>👤</span>
          <span>{b.details.client_name || 'Klient'} · {b.details.client_phone
            ? <a href={`tel:${b.details.client_phone}`} className="text-blue-600 font-semibold">{b.details.client_phone}</a>
            : <span className="text-slate-400">klient nie podał telefonu</span>}</span></div>
      </>)}
      {note && <div className="flex items-start gap-2 text-sm text-slate-600"><span>💬</span><span>{note}</span></div>}
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-green-600">+{Number(b.cleaner_price ?? 0).toFixed(2)} zł</p>
        {b.supplies_by_cleaner && <span className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">Własne środki</span>}
      </div>
      {['assigned', 'confirmed'].includes(b.status) && (b.scheduled_date <= today
        ? <button onClick={() => onAction(b.id, 'in_progress')} disabled={loading} className="w-full py-2.5 bg-[#0E9E7A] text-white rounded-xl text-sm font-semibold hover:bg-[#0c8a6a] disabled:opacity-50">{loading ? '...' : '▶ Zacznij sprzątanie'}</button>
        : <p className="text-xs text-slate-400 text-center">Przycisk „Zacznij” pojawi się w dniu wizyty.</p>)}
      {b.status === 'in_progress' && (
        <>
          <div className="space-y-1.5">
            {items.map((item, i) => (
              <label key={item} className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input type="checkbox" checked={!!checked[i]} onChange={e => setChecked(c => ({ ...c, [i]: e.target.checked }))} className="w-4 h-4 accent-[#0E9E7A]" />
                <span className={checked[i] ? 'line-through text-slate-400' : ''}>{item}</span>
              </label>
            ))}
          </div>
          <button onClick={() => onAction(b.id, 'completed')} disabled={loading} className="w-full py-2.5 bg-slate-800 text-white rounded-xl text-sm font-semibold hover:bg-slate-900 disabled:opacity-50">{loading ? '...' : '✓ Oznacz jako ukończone'}</button>
        </>
      )}
    </div>
  );
}
