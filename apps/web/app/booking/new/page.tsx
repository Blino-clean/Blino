'use client';
import { useState, useEffect, Suspense } from 'react';
import { useLang } from '../../../lib/useLang';
import { validPhone } from '../../../lib/phone';
import { LOCALES } from '../../../lib/i18n';
import { LangSwitcher } from '../../../components/LangSwitcher';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSupabaseClient } from '../../../lib/supabase-client';
import Image from 'next/image';
import { CITIES, getDistrictsByCity, getDistrictNames } from '../../../lib/cities';
import { useSettings } from '../../../lib/useSettings';
import { norm } from '../../../lib/text';
import { readPending, clearPending } from '../../../lib/pendingBooking';

const TIME_SLOTS = ['07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00'];
// Stawka, dopłata za dziś i udział sprzątaczki pochodzą z ustawień (panel admina -> Ustawienia)

// Data lokalna jako YYYY-MM-DD (toISOString cofał dzień w strefach na wschód od UTC)
function toISODate(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// Dzisiejsza data i godzina wg czasu Warszawy
function nowWarsaw() {
  const now = new Date();
  const date = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
  const [h, m] = now.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  return { date, minutes: h * 60 + m };
}

function getCalendarDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDow = (firstDay.getDay() + 6) % 7;
  const days = [];
  for (let i = 0; i < startDow; i++) days.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++) days.push(new Date(year, month, d));
  return days;
}

export default function NewBookingPageWrapper() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-slate-200 border-t-[#0E9E7A] animate-spin" />
      </div>
    }>
      <NewBookingPage />
    </Suspense>
  );
}

type Step = 'service' | 'address' | 'datetime' | 'cleaner' | 'summary';

function NewBookingPage() {
  const { rate: RATE, sameDayFee: SAME_DAY_FEE, sameDayLeadMin: SAME_DAY_LEAD_MIN, cleanerShare, suppliesFee: SUPPLIES_FEE, minHours } = useSettings();
  const router = useRouter();
  const params = useSearchParams();
  const supabase = getSupabaseClient();
  const preferredCleanerIdFromUrl = params.get('cleaner') ?? '';
  const pkgHours = Number(params.get('pkg_hours') ?? 0);
  const fromPackage = pkgHours > 0;

  const { lang, t } = useLang();

  const [step, setStep] = useState<Step>('service');
  const [service, setService] = useState('standard');
  const [addresses, setAddresses] = useState<any[]>([]);
  const [addressId, setAddressId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [hours, setHours] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suppliesOption, setSuppliesOption] = useState<'client' | 'cleaner'>('client');
  const [cleaners, setCleaners] = useState<any[]>([]);
  const [cleanersLoading, setCleanersLoading] = useState(false);
  const [selectedCleanerId, setSelectedCleanerId] = useState(preferredCleanerIdFromUrl);
  const [district, setDistrict] = useState('');
  const [notes, setNotes] = useState('');
  const [phone, setPhone] = useState('');
  const [savedPhone, setSavedPhone] = useState('');
  const [phoneError, setPhoneError] = useState(false);
  const [accessEdits, setAccessEdits] = useState<Record<string, string>>({}); // kod do domofonu, osobno dla każdego adresu
  const [withdrawalConsent, setWithdrawalConsent] = useState(false);
  // Inline formularz adresu dla nowych klientów
  const [addrForm, setAddrForm] = useState({ label: 'Dom', street: '', city: 'Warszawa', district: '', floor: '', access_notes: '' });
  const [addrSaving, setAddrSaving] = useState(false);
  const [addrError, setAddrError] = useState('');

  const todayDate = new Date();
  todayDate.setHours(0,0,0,0);
  const [calYear, setCalYear] = useState(todayDate.getFullYear());
  const [calMonth, setCalMonth] = useState(todayDate.getMonth());
  const calDays = getCalendarDays(calYear, calMonth);
  const canPrevMonth = calYear > todayDate.getFullYear() || calMonth > todayDate.getMonth();

  // Weekday names from i18n
  const weekdays = [
    t('cal_mon'), t('cal_tue'), t('cal_wed'), t('cal_thu'),
    t('cal_fri'), t('cal_sat'), t('cal_sun'),
  ];

  function getServices() {
    return [
      { id: 'standard',    label: t('book_service_standard_label'), emoji: '🧹', desc: t('book_service_standard_desc') },
      { id: 'deep',        label: t('book_service_deep_label'),     emoji: '✨', desc: t('book_service_deep_desc') },
      { id: 'airbnb',      label: t('book_service_airbnb_label'),   emoji: '🏠', desc: t('book_service_airbnb_desc') },
      { id: 'move_in_out', label: t('book_service_move_label'),     emoji: '📦', desc: t('book_service_move_desc') },
    ];
  }

  // Minimalny czas usługi (Ustawienia w panelu admina); dotyczy też zamówień ze strony głównej i „Zamów ponownie”
  const minH = minHours[service] ?? 1;
  useEffect(() => {
    if (!fromPackage) setHours(h => Math.max(h, minH));
  }, [minH, fromPackage]);

  useEffect(() => {
    if (pkgHours > 0) setHours(pkgHours);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkgHours]);

  useEffect(() => {
    // Zamówienie zaczęte na stronie głównej (przed założeniem konta)
    const p = readPending();
    clearPending();
    const fromLanding = !!p && !fromPackage;
    if (p && fromLanding) {
      setDate(p.date); setTime(p.time); setHours(Number(p.hours) || 1); setService(p.service);
      setDistrict(p.district ?? ''); setNotes(p.notes ?? '');
      setAddrForm(f => ({ ...f, city: p.city || f.city, district: p.district ?? '' }));
      setStep('datetime');
    }
    // "Zamów ponownie" z panelu klienta
    const again = params.get('service');
    if (again) { setService(again); setHours(Math.min(12, Math.max(1, Number(params.get('hours')) || 1))); }

    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { router.push('/login'); return; }
      supabase.from('profiles').select('phone').eq('id', data.user.id).maybeSingle()
        .then(({ data: p }) => { setPhone(p?.phone ?? ''); setSavedPhone(p?.phone ?? ''); });
      const { data: addrs } = await supabase
        .from('client_addresses')
        .select('*')
        .eq('client_id', data.user.id)
        .order('is_default', { ascending: false });
      setAddresses(addrs ?? []);
      // Adres z dzielnicy wybranej na stronie głównej ma pierwszeństwo przed domyślnym
      const match = p?.district ? addrs?.find((a: any) => norm(a.district) === norm(p.district)) : null;
      if (addrs?.length) setAddressId((match ?? addrs[0]).id);
      if (fromLanding && p?.district && addrs?.length && !match) setStep('address');
      // Z landing page przeskakujemy krok adresu; bez zapisanego adresu trzeba go dodać
      else if (fromLanding) setStep('address');
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, router]);

  async function loadCleaners() {
    setCleanersLoading(true);
    const { data } = await supabase
      .from('public_cleaners')
      .select('id, full_name, avatar_url, bio, rating, districts, reviews_count')
      .order('rating', { ascending: false });
    setCleaners(data ?? []);
    setCleanersLoading(false);
  }

  const selectedAddr = addresses.find(a => a.id === addressId);
  const effDistrict: string = selectedAddr?.district || district;
  const access: string = accessEdits[addressId] ?? selectedAddr?.access_notes ?? '';
  // Tylko osoby, które obsługują dzielnicę klienta (bez wybranych dzielnic = cała Warszawa)
  const localCleaners = cleaners.filter(c => !c.districts?.length || c.districts.some((d: string) => norm(d) === norm(effDistrict)));

  function goToStep(next: Step) {
    if (next === 'cleaner' && cleaners.length === 0) loadCleaners();
    setStep(next);
  }

  const suppliesTotal = suppliesOption === 'cleaner' ? SUPPLIES_FEE : 0;
  const isSameDay = !!date && date === nowWarsaw().date;
  const sameDayFee = isSameDay ? SAME_DAY_FEE : 0;
  const price = hours * RATE + suppliesTotal + sameDayFee;
  // Dla rezerwacji na dziś pokazujemy tylko godziny z min. 2h wyprzedzeniem
  const slotAvailable = (slot: string) => {
    if (!isSameDay) return true;
    const [h, m] = slot.split(':').map(Number);
    return h * 60 + m >= nowWarsaw().minutes + SAME_DAY_LEAD_MIN;
  };
  const stepN = { service: 1, address: 2, datetime: 3, cleaner: 4, summary: 5 }[step];

  function goBack() {
    if (step === 'service') router.back();
    else if (step === 'address') setStep('service');
    else if (step === 'datetime') setStep('address');
    else if (step === 'cleaner') setStep('datetime');
    else if (step === 'summary') setStep('cleaner');
  }

  async function handleSubmit() {
    setError('');
    if (!addressId) { setAddrError(''); setStep('address'); return; }
    if (!date || !time) { setError(t('book_error')); return; }
    if (!validPhone(phone)) { setPhoneError(true); document.getElementById('phone')?.focus(); return; }

    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();

    // Telefon i kod do domofonu zobaczy tylko przydzielona sprzątaczka
    if (phone.trim() !== savedPhone) {
      const { error: phErr } = await supabase.from('profiles').update({ phone: phone.trim() }).eq('id', userData.user?.id);
      if (phErr) { console.error('Telefon:', phErr.message); setError(t('book_error')); setLoading(false); return; }
      setSavedPhone(phone.trim());
    }
    if (access.trim() !== (selectedAddr?.access_notes ?? '')) {
      const { error: acErr } = await supabase.from('client_addresses').update({ access_notes: access.trim() || null }).eq('id', addressId);
      if (acErr) { console.error('Kod do domofonu:', acErr.message); setError(t('book_error')); setLoading(false); return; }
    }

    const addr = addresses.find(a => a.id === addressId);

    // Cenę, adres i status ustala baza (guard_booking_insert); przeglądarka tylko pokazuje klientowi tę samą kwotę
    const { data: created, error: err } = await supabase.from('bookings').insert({
      client_id: userData.user?.id,
      service_type: service,
      scheduled_date: date,
      scheduled_time: time,
      duration_hours: hours,
      total_price: price,
      cleaner_price: price * cleanerShare,
      status: 'pending_payment',
      supplies_by_cleaner: suppliesOption === 'cleaner',
      preferred_cleaner_id: localCleaners.some(c => c.id === selectedCleanerId) ? selectedCleanerId : null,
      address_id: addressId,
      address_snapshot: { street: addr?.street, city: addr?.city, district: effDistrict },
      notes: notes.trim() || null,
    }).select('id').single();

    if (err || !created) {
      console.error('Booking insert error:', err);
      const m = err?.message ?? '';
      setError(m.includes('price_changed') ? t('book_price_changed') : m.includes('too_short') ? t('book_too_short') : /too_late|past_date/.test(m) ? t('book_time_gone') : t('book_error'));
      setLoading(false);
      return;
    }

    // Klient z pakietem o tej długości wybiera na stronie płatności, czy go użyć
    const { data: pk } = await supabase.from('v_client_package_summary').select('remaining')
      .eq('client_id', userData.user?.id).eq('status', 'active').eq('hours_per_cleaning', hours);
    const hasPackage = (pk ?? []).some((x: any) => x.remaining > 0);

    // Tryb testowy: zamówienie bez zapłaty. Po jego wyłączeniu baza odmówi i klient trafi na stronę płatności.
    const { data: test } = hasPackage ? { data: null } : await supabase.rpc('confirm_test_payment', { p_booking_id: created.id });
    if (!test?.ok) {
      router.push(`/booking/pay/${created.id}${hasPackage && fromPackage ? '?auto=1' : ''}`);
      return;
    }

    const post = (url: string, body: unknown) =>
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
    post('/api/email', { type: 'booking_confirmed', bookingId: created.id });
    post('/api/booking/assign', { bookingId: created.id });
    router.push('/dashboard');
    router.refresh();
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!addrForm.street || !addrForm.city || !addrForm.district) { setAddrError("Podaj ulicę, miasto i dzielnicę."); return; }
    setAddrSaving(true);
    try {
      const vr = await fetch('/api/address/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ street: addrForm.street, city: addrForm.city, district: addrForm.district }),
      });
      const v = await vr.json();
      if (v.status === 'nonumber') {
        setAddrError('Podaj ulicę razem z numerem domu, np. Puławska 12.');
        setAddrSaving(false);
        return;
      }
      if (v.status === 'mismatch') {
        setAddrError(`Ta ulica leży w dzielnicy: ${v.actual}, a wybrano: ${addrForm.district}. Popraw dzielnicę lub ulicę.`);
        setAddrSaving(false);
        return;
      }
    } catch {}
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error: err } = await supabase.from("client_addresses").insert({
      client_id: user.id,
      label: addrForm.label || "Dom",
      street: addrForm.street,
      city: addrForm.city,
      district: addrForm.district,
      floor: addrForm.floor,
      access_notes: addrForm.access_notes,
      is_default: true,
    });
    setAddrSaving(false);
    if (err) { setAddrError("Błąd zapisu adresu."); return; }
    // Przeładuj adresy
    const { data: addrs } = await supabase.from("client_addresses").select("*").eq("client_id", user.id).order("is_default", { ascending: false });
    setAddresses(addrs ?? []);
    if (addrs?.length) setAddressId(addrs[0].id);
    setAddrError("");
    setStep("datetime");
  }

  const selectedCleaner = cleaners.find(c => c.id === selectedCleanerId) ?? null;
  const locale = LOCALES[lang] ?? 'pl-PL';
  const SERVICES = getServices();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={goBack} className="text-slate-400 hover:text-slate-600 text-xl">←</button>
          <div className="flex-1">
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-[#0E9E7A] rounded-full transition-all" style={{ width: `${stepN * 20}%` }} />
            </div>
          </div>
          <span className="text-xs text-slate-400">{stepN}/5</span>
          <LangSwitcher />
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 py-6">

        {/* Step 1 — Service */}
        {step === 'service' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('book_choose_service')}</h2>
            <div className="space-y-3">
              {SERVICES.map(s => (
                <button key={s.id} disabled={fromPackage && minHours[s.id] > pkgHours}
                  onClick={() => { setService(s.id); if (!fromPackage) setHours(minHours[s.id] ?? 1); }}
                  className={`disabled:opacity-40 disabled:cursor-not-allowed w-full card p-4 text-left flex items-center gap-4 transition-all ${service === s.id ? 'ring-2 ring-[#0E9E7A]' : ''}`}>
                  <span className="text-3xl">{s.emoji}</span>
                  <div className="flex-1">
                    <p className="font-semibold text-slate-800">{s.label}</p>
                    <p className="text-sm text-slate-500">{s.desc} · {t('from_hours').replace('{h}', (minHours[s.id] ?? 1).toLocaleString(locale))}</p>
                  </div>
                  {service === s.id && <span className="text-[#0E9E7A]">✓</span>}
                </button>
              ))}
            </div>
            <button onClick={() => setStep('address')} className="btn-primary mt-6">{t('book_next')}</button>
          </div>
        )}

        {/* Step 2 — Address */}
        {step === 'address' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('book_choose_address')}</h2>
            {addresses.length === 0 ? (
              <form onSubmit={handleSaveAddress} className="card p-6 space-y-4">
                <div className="text-center mb-2">
                  <div className="text-3xl mb-2">🏠</div>
                  <p className="font-semibold text-slate-800">Gdzie mamy posprzątać?</p>
                  <p className="text-sm text-slate-500">Dodaj adres — zajmie to 30 sekund</p>
                </div>
                {addrError && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{addrError}</div>}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Ulica i numer</label>
                  <input type="text" required value={addrForm.street} onChange={e => setAddrForm(f => ({...f, street: e.target.value}))} placeholder="np. ul. Mariacka 5/3" className="input-field" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Miasto</label>
                    <select value={addrForm.city} onChange={e => setAddrForm(f => ({...f, city: e.target.value, district: ''}))} className="input-field">
                      {CITIES.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Dzielnica</label>
                    <select required value={addrForm.district} onChange={e => setAddrForm(f => ({...f, district: e.target.value}))} className="input-field">
                      <option value="">Wybierz dzielnicę</option>
                      {getDistrictsByCity(addrForm.city).map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Piętro / mieszkanie</label>
                    <input type="text" value={addrForm.floor} onChange={e => setAddrForm(f => ({...f, floor: e.target.value}))} placeholder="np. 3 / m. 12" className="input-field" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Kod dostępu / domofon (opcjonalnie)</label>
                  <input type="text" value={addrForm.access_notes} onChange={e => setAddrForm(f => ({...f, access_notes: e.target.value}))} placeholder="np. domofon #42" className="input-field" />
                </div>
                <button type="submit" disabled={addrSaving} className="btn-primary">
                  {addrSaving ? 'Zapisuję...' : 'Zapisz adres i dalej →'}
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                {addresses.map(addr => (
                  <button key={addr.id} onClick={() => setAddressId(addr.id)}
                    className={`w-full card p-4 text-left transition-all ${addressId === addr.id ? 'ring-2 ring-[#0E9E7A]' : ''}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold text-slate-800 text-sm">{addr.label}</p>
                        <p className="text-sm text-slate-500">{addr.street}</p>
                        <p className="text-sm text-slate-500">{addr.postal_code} {addr.city}</p>
                        {addr.floor && <p className="text-xs text-slate-400">{t('addr_floor')} {addr.floor}</p>}
                      </div>
                      {addressId === addr.id && <span className="text-[#0E9E7A]">✓</span>}
                    </div>
                  </button>
                ))}
                <a href="/addresses" className="text-sm text-[#0E9E7A] font-medium block text-center pt-2">+ {t('book_add_address')}</a>
              </div>
            )}
            {addresses.length > 0 && (
              <div className="mt-5 space-y-4">
                {selectedAddr?.district ? (
                  <p className="text-sm text-slate-600">📍 {t('book_district_label')}: <strong className="text-slate-800">{selectedAddr.district}</strong>, {selectedAddr.city}</p>
                ) : (
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                      {t('book_district_label')}
                    </label>
                    <select value={district} onChange={e => setDistrict(e.target.value)} className="input-field text-sm">
                      <option value="">{t('book_district_placeholder')}</option>
                      {getDistrictNames(selectedAddr?.city || 'Warszawa').map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <p className="text-xs text-slate-400 mt-1">{t('book_district_hint')}</p>
                  </div>
                )}
                <button onClick={() => setStep('datetime')} disabled={!effDistrict} className="btn-primary disabled:opacity-50">{t('book_next')}</button>
              </div>
            )}
          </div>
        )}

        {/* Step 3 — Date & Time */}
        {step === 'datetime' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('book_choose_date')}</h2>

            <div className="card p-4 mb-5">
              <div className="flex items-center justify-between mb-3">
                <button
                  onClick={() => { if (!canPrevMonth) return; if (calMonth === 0) { setCalMonth(11); setCalYear(y => y-1); } else setCalMonth(m => m-1); }}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-lg ${canPrevMonth ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-200 cursor-default'}`}
                >‹</button>
                <span className="font-semibold text-slate-800 text-sm">
                  {new Date(calYear, calMonth).toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
                </span>
                <button
                  onClick={() => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y+1); } else setCalMonth(m => m+1); }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-lg text-slate-600 hover:bg-slate-100"
                >›</button>
              </div>
              <div className="grid grid-cols-7 mb-1">
                {weekdays.map(d => (
                  <div key={d} className="text-center text-xs font-semibold text-slate-400 py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-1">
                {calDays.map((d, i) => {
                  if (!d) return <div key={i} />;
                  const str = toISODate(d);
                  const isPast = d < todayDate;
                  const isToday = d.getTime() === todayDate.getTime();
                  const isSelected = date === str;
                  return (
                    <button key={str} disabled={isPast} onClick={() => !isPast && setDate(str)}
                      className={`mx-auto w-9 h-9 rounded-xl text-sm font-medium transition-all flex items-center justify-center
                        ${isSelected ? 'bg-[#0E9E7A] text-white' :
                          isPast ? 'text-slate-200 cursor-default' :
                          isToday ? 'border-2 border-[#0E9E7A] text-[#0E9E7A] font-bold' :
                          'text-slate-700 hover:bg-[#EDF6FF]'}`}>
                      {d.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-sm font-semibold text-slate-700 mb-3">{t('book_choose_time')}</p>
            <div className="grid grid-cols-4 gap-2 mb-6">
              {TIME_SLOTS.map(slot => (
                <button key={slot} onClick={() => slotAvailable(slot) && setTime(slot)} disabled={!slotAvailable(slot)}
                  className={`py-2.5 rounded-xl text-sm font-medium border transition-all ${
                    !slotAvailable(slot) ? 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed' :
                    time === slot ? 'bg-blue-600 border-[#0E9E7A] text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-[#0E9E7A]'
                  }`}>{slot}</button>
              ))}
            </div>
            {isSameDay && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-6 -mt-3">
                ⚡ {t('same_day_note').replace('{fee}', String(SAME_DAY_FEE))}
              </p>
            )}

            <p className="text-sm font-semibold text-slate-700 mb-3">{t('supplies')}</p>
            <div className="grid grid-cols-2 gap-3 mb-6">
              <button onClick={() => setSuppliesOption('client')}
                className={`card p-4 text-left transition-all ${suppliesOption === 'client' ? 'ring-2 ring-[#0E9E7A]' : ''}`}>
                <span className="text-2xl">🧴</span>
                <p className="font-semibold text-slate-800 text-sm mt-2">{t('my_supplies')}</p>
                <p className="text-xs text-slate-500 mt-0.5">{t('no_extra_charge')}</p>
              </button>
              <button onClick={() => setSuppliesOption('cleaner')}
                className={`card p-4 text-left transition-all ${suppliesOption === 'cleaner' ? 'ring-2 ring-[#0E9E7A]' : ''}`}>
                <span className="text-2xl">🛒</span>
                <p className="font-semibold text-slate-800 text-sm mt-2">{t('cleaner_brings')}</p>
                <p className="text-xs text-[#0E9E7A] font-semibold mt-0.5">+{SUPPLIES_FEE} zł</p>
              </button>
            </div>

            <p className="text-sm font-semibold text-slate-700 mb-3">{t('hours_label')}</p>
            <div className="card p-4 flex items-center justify-between mb-6">
              <button disabled={fromPackage || hours <= minH} onClick={() => setHours(h => Math.max(minH, h - 0.5))}
                className="disabled:opacity-30 w-10 h-10 rounded-xl bg-slate-100 text-slate-700 font-bold text-xl flex items-center justify-center hover:bg-slate-200">−</button>
              <div className="text-center">
                <span className="text-2xl font-bold text-slate-800">{hours.toLocaleString(locale)} {t('book_summary_hours')}</span>
                {!fromPackage && minH > 1 && <p className="text-xs text-slate-400">{t('from_hours').replace('{h}', minH.toLocaleString(locale))}</p>}
                <p className="text-sm text-[#0E9E7A] font-semibold mt-0.5">{fromPackage ? 'z pakietu (długość ustalona w pakiecie)' : `${price} zł`}</p>
              </div>
              <button disabled={fromPackage} onClick={() => setHours(h => Math.min(12, h + 0.5))}
                className="disabled:opacity-30 w-10 h-10 rounded-xl bg-slate-100 text-slate-700 font-bold text-xl flex items-center justify-center hover:bg-slate-200">+</button>
            </div>

            <button onClick={() => { if (date && time && slotAvailable(time)) goToStep('cleaner'); }}
              disabled={!date || !time || !slotAvailable(time)}
              className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              {t('book_next')}
            </button>
          </div>
        )}

        {/* Step 4 — Cleaner */}
        {step === 'cleaner' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">{t('book_choose_cleaner')}</h2>
            <p className="text-sm text-slate-500 mb-5">{t('book_any_cleaner_sub')}</p>

            {cleanersLoading ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-[#0E9E7A] animate-spin" />
              </div>
            ) : (
              <div className="space-y-3">
                <button onClick={() => setSelectedCleanerId('')}
                  className={`w-full card p-4 text-left flex items-center gap-4 transition-all ${selectedCleanerId === '' ? 'ring-2 ring-[#0E9E7A]' : ''}`}>
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-2xl flex-shrink-0">🎲</div>
                  <div className="flex-1">
                    <p className="font-semibold text-slate-800">{t('book_any_cleaner')}</p>
                    <p className="text-xs text-slate-500">{t('book_any_cleaner_sub')}</p>
                  </div>
                  {selectedCleanerId === '' && <span className="text-[#0E9E7A]">✓</span>}
                </button>

                {localCleaners.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-4">{t('book_no_cleaners')}</p>
                ) : localCleaners.map(cl => (
                  <button key={cl.id} onClick={() => setSelectedCleanerId(cl.id)}
                    className={`w-full card p-4 text-left transition-all ${selectedCleanerId === cl.id ? 'ring-2 ring-[#0E9E7A]' : ''}`}>
                    <div className="flex items-start gap-4">
                      <div className="relative w-14 h-14 rounded-full bg-slate-200 flex items-center justify-center text-xl font-bold text-slate-600 flex-shrink-0 overflow-hidden">
                        {cl.avatar_url
                          ? <Image src={cl.avatar_url} alt={cl.full_name} fill className="object-cover" sizes="40px" />
                          : cl.full_name?.[0]?.toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-slate-800">{cl.full_name}</p>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {cl.reviews_count > 0
                              ? <span className="text-sm font-bold text-slate-700"><span className="text-yellow-400">★</span> {Number(cl.rating).toFixed(1)} <span className="font-normal text-slate-400">({cl.reviews_count})</span></span>
                              : <span className="text-xs text-slate-400">{t('cleaner_new')}</span>}
                          </div>
                        </div>
                        {cl.bio && (
                          <p className="text-sm text-slate-500 mt-1 leading-snug line-clamp-2">{cl.bio}</p>
                        )}
                        {cl.districts?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {cl.districts.map((d: string) => (
                              <span key={d} className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                norm(d) === norm(effDistrict)
                                  ? 'bg-[#EDF6FF] text-[#13274F]'
                                  : 'bg-slate-100 text-slate-500'
                              }`}>{d}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      {selectedCleanerId === cl.id && <span className="text-[#13274F] flex-shrink-0 mt-1">✓</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}

            <button onClick={() => goToStep('summary')} className="btn-primary mt-6">
              {t('book_next')}
            </button>
          </div>
        )}

        {/* Step 5 — Summary */}
        {step === 'summary' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('book_summary')}</h2>

            <div className="card p-5 space-y-4 mb-6">
              <Row label={t('book_summary_service')} value={SERVICES.find(s => s.id === service)?.label ?? service} />
              <Row label={t('book_summary_address')} value={(() => { const a = addresses.find(a => a.id === addressId); return a ? `${a.street}, ${a.city}` : '—'; })()} />
              <Row label={t('book_summary_date')} value={date ? new Date(date + 'T12:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) : '—'} />
              <Row label={t('book_summary_time')} value={time} />
              <Row label={t('book_summary_duration')} value={`${hours} ${t('book_summary_hours')}`} />
              <Row label={t('supplies_row')} value={suppliesOption === 'cleaner' ? (t('cleaner_brings') + ' (+' + SUPPLIES_FEE + ' zł)') : t('own_supplies')} />
              {sameDayFee > 0 && <Row label={t('same_day_row')} value={`+${sameDayFee} zł`} />}
              <Row label={t('book_summary_cleaner')} value={selectedCleaner ? selectedCleaner.full_name : t('book_any_cleaner')} />
              {fromPackage ? (
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Sprzątanie z pakietu ({hours} h)</span>
                    <span className="font-medium text-slate-800">1 sprzątanie · 0 zł</span>
                  </div>
                  {sameDayFee > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">{t('same_day_row')}</span>
                      <span className="font-medium text-slate-800">+{sameDayFee} zł</span>
                    </div>
                  )}
                  {suppliesTotal > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">{t('supplies_row')}</span>
                      <span className="font-medium text-slate-800">+{suppliesTotal} zł</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                    <span className="font-bold text-slate-800">Do zapłaty</span>
                    <span className="text-xl font-bold text-[#0E9E7A]">{(sameDayFee + suppliesTotal).toFixed(2)} zł</span>
                  </div>
                </div>
              ) : (
              <div className="border-t border-slate-100 pt-4">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-800">{t('book_summary_price')}</span>
                  <span className="text-xl font-bold text-[#0E9E7A]">{price.toFixed(2)} zł</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 text-right">
                  ({RATE} zł/h × {hours.toLocaleString(locale)} {t('book_summary_hours')}{suppliesOption === 'cleaner' ? ` + ${SUPPLIES_FEE} zł` : ''}{sameDayFee > 0 ? ` + ${sameDayFee} zł` : ''})
                </p>
              </div>
              )}
            </div>

            <label htmlFor="phone" className="block text-sm font-semibold text-slate-700 mb-2">{t('field_phone')}</label>
            <input id="phone" type="tel" autoComplete="tel" value={phone} maxLength={30} placeholder="+48 500 000 000"
              onChange={e => { setPhone(e.target.value); setPhoneError(false); }} className="input-field text-sm" />
            <p className={`text-xs mt-1 mb-4 ${phoneError ? 'text-red-600' : 'text-slate-400'}`}>{phoneError ? t('phone_invalid') : t('phone_hint')}</p>

            <label htmlFor="access" className="block text-sm font-semibold text-slate-700 mb-2">{t('access_label')}</label>
            <input id="access" type="text" autoComplete="off" value={access} maxLength={300}
              onChange={e => setAccessEdits(a => ({ ...a, [addressId]: e.target.value }))} className="input-field text-sm mb-4" />

            <label className="block text-sm font-semibold text-slate-700 mb-2">{t('book_notes_label')}</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={1000} className="input-field text-sm resize-none mb-6" />

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-sm text-amber-800">
              💳 {t('book_payment_info')}
            </div>

            {/* Zgoda na wykonanie usługi — art. 38 ust. 1 pkt 1 ustawy o prawach konsumenta */}
            <label className="flex items-start gap-3 mb-4 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={withdrawalConsent}
                onChange={e => setWithdrawalConsent(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#0E9E7A] shrink-0"
              />
              <span className="text-xs text-slate-500 leading-relaxed">
                Wyrażam zgodę na rozpoczęcie świadczenia usługi przed upływem 14-dniowego terminu na odstąpienie od umowy i przyjmuję do wiadomości, że po jej pełnym wykonaniu utracę prawo do odstąpienia (art. 38 ust. 1 pkt 1 ustawy o prawach konsumenta).
              </span>
            </label>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>
            )}
            <button onClick={handleSubmit} disabled={loading || !withdrawalConsent} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? t('book_confirming') : t('book_confirm')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-800 text-right max-w-[60%]">{value}</span>
    </div>
  );
}
