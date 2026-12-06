// @ts-nocheck
'use client';
import { useState, useEffect, Suspense } from 'react';
import { useLang } from '../../../lib/useLang';
import { LangSwitcher } from '../../../components/LangSwitcher';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSupabaseClient } from '../../../lib/supabase-client';

const SERVICES = [
  { id: 'standard',    label: 'Standardowe',   emoji: '🧹', desc: 'Regularne sprzątanie', baseHours: 1 },
  { id: 'deep',        label: 'Głębokie',       emoji: '✨', desc: 'Dokładne czyszczenie',  baseHours: 5 },
  { id: 'airbnb',      label: 'Airbnb',          emoji: '🏠', desc: 'Zmiana gości',          baseHours: 3 },
  { id: 'move_in_out', label: 'Przeprowadzka',  emoji: '📦', desc: 'Po/przed przeprowadzką', baseHours: 6 },
];

const TIME_SLOTS = ['07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00'];
const RATE = 65;
const SUPPLIES_FEE = 20;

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
  return <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center"><div className="w-10 h-10 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" /></div>}><NewBookingPage /></Suspense>;
}

type Step = 'service' | 'address' | 'datetime' | 'cleaner' | 'summary';

function NewBookingPage() {
  const router = useRouter();
  const params = useSearchParams();
  const supabase = getSupabaseClient();

  const preferredCleanerIdFromUrl = params.get('cleaner') ?? '';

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

  // Cleaner selection
  const [cleaners, setCleaners] = useState<any[]>([]);
  const [cleanersLoading, setCleanersLoading] = useState(false);
  const [selectedCleanerId, setSelectedCleanerId] = useState(preferredCleanerIdFromUrl);

  const todayDate = new Date();
  todayDate.setHours(0,0,0,0);
  const [calYear, setCalYear] = useState(todayDate.getFullYear());
  const [calMonth, setCalMonth] = useState(todayDate.getMonth());
  const calDays = getCalendarDays(calYear, calMonth);
  const canPrevMonth = calYear > todayDate.getFullYear() || calMonth > todayDate.getMonth();

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { router.push('/login'); return; }
      const { data: addrs } = await supabase
        .from('client_addresses')
        .select('*')
        .eq('client_id', data.user.id)
        .order('is_default', { ascending: false });
      setAddresses(addrs ?? []);
      if (addrs?.length) setAddressId(addrs[0].id);
    });
  }, [supabase, router]);

  // Load cleaners when entering cleaner step
  async function loadCleaners() {
    setCleanersLoading(true);
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, phone, avatar_url')
      .eq('role', 'cleaner')
      .order('full_name');
    setCleaners(data ?? []);
    setCleanersLoading(false);
  }

  function goToStep(next: Step) {
    if (next === 'cleaner' && cleaners.length === 0) loadCleaners();
    setStep(next);
  }

  const suppliesTotal = suppliesOption === 'cleaner' ? SUPPLIES_FEE : 0;
  const price = hours * RATE + suppliesTotal;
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
    if (!addressId) { setError('Wybierz adres.'); return; }
    if (!date) { setError('Wybierz datę.'); return; }
    if (!time) { setError('Wybierz godzinę.'); return; }

    setLoading(true);
    const { data: user{t('date_row')} } = await supabase.auth.getUser();
    const addr = addresses.find(a => a.id === addressId);

    const { error: err } = await supabase.from('bookings').insert({
      client_id: userData.user?.id,
      service_type: service,
      scheduled_date: date,
      scheduled_time: time,
      duration_hours: hours,
      total_price: price,
      cleaner_price: price * 0.82,
      status: 'pending_payment',
      supplies_by_cleaner: suppliesOption === 'cleaner',
      preferred_cleaner_id: selectedCleanerId || null,
      address_id: addressId,
      address_snapshot: addr ? {
        street: addr.street, city: addr.city,
        postal_code: addr.postal_code, floor: addr.floor,
      } : {},
    });

    if (err) { setLoading(false); setError('{t('order_error')}'); return; }

    // Pobierz ID nowego zamówienia
    const { data: newBooking } = await supabase
      .from('bookings')
      .select('id')
      .eq('client_id', userData.user?.id)
      .eq('scheduled_date', date)
      .eq('scheduled_time', time)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (newBooking?.id) {
      await supabase.from('bookings')
        .update({ status: 'paid', paid_at: new Date().toISOString() })
        .eq('id', newBooking.id);

      fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'booking_confirmed',
          data: {
            email: userData.user?.email,
            name: userData.user?.user_metadata?.full_name?.split(' ')[0] || 'Kliencie',
            date, time,
            address: addr ? `${addr.street}, ${addr.city}` : '',
            price,
          },
        }),
      }).catch(() => {});

      fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/assign-cleaner`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId: newBooking.id }),
      }).catch(() => {});
    }

    setLoading(false);
    router.push('/dashboard');
  }

  const selectedCleaner = cleaners.find(c => c.id === selectedCleanerId) ?? null;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={goBack} className="text-slate-400 hover:text-slate-600 text-xl">←</button>
          <div className="flex-1">
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${stepN * 20}%` }} />
            </div>
          </div>
          <span className="text-xs text-slate-400">{stepN}/5</span>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 py-6">

        {/* Step 1 — Service */}
        {step === 'service' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('choose_service')}</h2>
            <div className="space-y-3">
              {SERVICES.map(s => (
                <button key={s.id} onClick={() => setService(s.id)}
                  className={`w-full card p-4 text-left flex items-center gap-4 transition-all ${service === s.id ? 'ring-2 ring-blue-500' : ''}`}>
                  <span className="text-3xl">{s.emoji}</span>
                  <div className="flex-1">
                    <p className="font-semibold text-slate-800">{s.label}</p>
                    <p className="text-sm text-slate-500">{s.desc} · od {s.baseHours}h</p>
                  </div>
                  {service === s.id && <span className="text-blue-600">✓</span>}
                </button>
              ))}
            </div>
            <button onClick={() => setStep('address')} className="btn-primary mt-6">{t('next')}</button>
          </div>
        )}

        {/* Step 2 — Address */}
        {step === 'address' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('address_step')}</h2>
            {addresses.length === 0 ? (
              <div className="card p-6 text-center">
                <p className="text-slate-500 mb-4">Nie masz jeszcze zapisanych adresów.</p>
                <a href="/addresses" className="btn-primary inline-block w-auto px-6">Dodaj adres</a>
              </div>
            ) : (
              <div className="space-y-3">
                {addresses.map(addr => (
                  <button key={addr.id} onClick={() => setAddressId(addr.id)}
                    className={`w-full card p-4 text-left transition-all ${addressId === addr.id ? 'ring-2 ring-blue-500' : ''}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold text-slate-800 text-sm">{addr.label}</p>
                        <p className="text-sm text-slate-500">{addr.street}</p>
                        <p className="text-sm text-slate-500">{addr.postal_code} {addr.city}</p>
                        {addr.floor && <p className="text-xs text-slate-400">Piętro: {addr.floor}</p>}
                      </div>
                      {addressId === addr.id && <span className="text-blue-600">✓</span>}
                    </div>
                  </button>
                ))}
                <a href="/addresses" className="text-sm text-blue-600 font-medium block text-center pt-2">+ Dodaj nowy adres</a>
              </div>
            )}
            {addresses.length > 0 && (
              <button onClick={() => setStep('datetime')} className="btn-primary mt-6">Dalej →</button>
            )}
          </div>
        )}

        {/* Step 3 — Date & Time */}
        {step === 'datetime' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('datetime_step')}</h2>

            <p className="text-sm font-semibold text-slate-700 mb-3">Wybierz dzień</p>
            <div className="card p-4 mb-5">
              <div className="flex items-center justify-between mb-3">
                <button
                  onClick={() => { if (!canPrevMonth) return; if (calMonth === 0) { setCalMonth(11); setCalYear(y => y-1); } else setCalMonth(m => m-1); }}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-lg ${canPrevMonth ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-200 cursor-default'}`}
                >‹</button>
                <span className="font-semibold text-slate-800 text-sm">
                  {new Date(calYear, calMonth).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}
                </span>
                <button
                  onClick={() => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y+1); } else setCalMonth(m => m+1); }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-lg text-slate-600 hover:bg-slate-100"
                >›</button>
              </div>
              <div className="grid grid-cols-7 mb-1">
                {['Pn','Wt','Śr','Cz','Pt','So','Nd'].map(d => (
                  <div key={d} className="text-center text-xs font-semibold text-slate-400 py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-1">
                {calDays.map((d, i) => {
                  if (!d) return <div key={i} />;
                  const str = d.toISOString().split('T')[0];
                  const isPast = d < todayDate;
                  const isToday = d.getTime() === todayDate.getTime();
                  const isSelected = date === str;
                  return (
                    <button key={str} disabled={isPast} onClick={() => !isPast && setDate(str)}
                      className={`mx-auto w-9 h-9 rounded-xl text-sm font-medium transition-all flex items-center justify-center
                        ${isSelected ? 'bg-blue-600 text-white' :
                          isPast ? 'text-slate-200 cursor-default' :
                          isToday ? 'border-2 border-blue-400 text-blue-600 font-bold' :
                          'text-slate-700 hover:bg-blue-50'}`}>
                      {d.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-sm font-semibold text-slate-700 mb-3">{t('time_row')} rozpoczęcia</p>
            <div className="grid grid-cols-4 gap-2 mb-6">
              {TIME_SLOTS.map(t => (
                <button key={t} onClick={() => setTime(t)}
                  className={`py-2.5 rounded-xl text-sm font-medium border transition-all ${
                    time === t ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300'
                  }`}>{t}</button>
              ))}
            </div>

            <p className="text-sm font-semibold text-slate-700 mb-3">{t('supplies')}</p>
            <div className="grid grid-cols-2 gap-3 mb-6">
              <button onClick={() => setSuppliesOption('client')}
                className={`card p-4 text-left transition-all ${suppliesOption === 'client' ? 'ring-2 ring-blue-500' : ''}`}>
                <span className="text-2xl">🧴</span>
                <p className="font-semibold text-slate-800 text-sm mt-2">{t('my_supplies')}</p>
                <p className="text-xs text-slate-500 mt-0.5">{t('no_extra_charge')}</p>
              </button>
              <button onClick={() => setSuppliesOption('cleaner')}
                className={`card p-4 text-left transition-all ${suppliesOption === 'cleaner' ? 'ring-2 ring-blue-500' : ''}`}>
                <span className="text-2xl">🛒</span>
                <p className="font-semibold text-slate-800 text-sm mt-2">{t('cleaner_brings')}</p>
                <p className="text-xs text-blue-600 font-semibold mt-0.5">+{SUPPLIES_FEE} zł</p>
              </button>
            </div>

            <p className="text-sm font-semibold text-slate-700 mb-3">{t('hours_label')}</p>
            <div className="card p-4 flex items-center justify-between mb-6">
              <button onClick={() => setHours(h => Math.max(1, h - 0.5))}
                className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 font-bold text-xl flex items-center justify-center hover:bg-slate-200">−</button>
              <div className="text-center">
                <span className="text-2xl font-bold text-slate-800">{hours}h</span>
                <p className="text-sm text-blue-600 font-semibold mt-0.5">{price} zł</p>
              </div>
              <button onClick={() => setHours(h => Math.min(12, h + 0.5))}
                className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 font-bold text-xl flex items-center justify-center hover:bg-slate-200">+</button>
            </div>

            <button onClick={() => { if (date && time) goToStep('cleaner'); }}
              disabled={!date || !time}
              className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              Dalej →
            </button>
          </div>
        )}

        {/* Step 4 — Cleaner */}
        {step === 'cleaner' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">{t('cleaner_step')}</h2>
            <p className="text-sm text-slate-500 mb-5">{t('cleaner_step_sub')}</p>

            {cleanersLoading ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" />
              </div>
            ) : (
              <div className="space-y-3">
                {/* Opcja "dowolna" */}
                <button onClick={() => setSelectedCleanerId('')}
                  className={`w-full card p-4 text-left flex items-center gap-4 transition-all ${selectedCleanerId === '' ? 'ring-2 ring-blue-500' : ''}`}>
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-2xl flex-shrink-0">🎲</div>
                  <div className="flex-1">
                    <p className="font-semibold text-slate-800">{t('any_cleaner')}</p>
                    <p className="text-xs text-slate-500">{t('any_cleaner_sub')}</p>
                  </div>
                  {selectedCleanerId === '' && <span className="text-blue-600">✓</span>}
                </button>

                {cleaners.map(c => (
                  <button key={c.id} onClick={() => setSelectedCleanerId(c.id)}
                    className={`w-full card p-4 text-left flex items-center gap-4 transition-all ${selectedCleanerId === c.id ? 'ring-2 ring-blue-500' : ''}`}>
                    <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center text-xl font-bold text-slate-600 flex-shrink-0 overflow-hidden">
                      {c.avatar_url
                        ? <img src={c.avatar_url} alt={c.full_name} className="w-full h-full object-cover" />
                        : c.full_name?.[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold text-slate-800">{c.full_name}</p>
                      {c.phone && <p className="text-xs text-slate-500">{c.phone}</p>}
                    </div>
                    {selectedCleanerId === c.id && <span className="text-blue-600">✓</span>}
                  </button>
                ))}
              </div>
            )}

            <button onClick={() => goToStep('summary')} className="btn-primary mt-6">
              Dalej →
            </button>
          </div>
        )}

        {/* Step 5 — Summary */}
        {step === 'summary' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800 mb-5">{t('summary_step')}</h2>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>
            )}

            <div className="card p-5 space-y-4 mb-6">
              <Row label="{t('service_row')}" value={SERVICES.find(s => s.id === service)?.label ?? service} />
              <Row label="{t('address_row')}" value={(() => { const a = addresses.find(a => a.id === addressId); return a ? `${a.street}, ${a.city}` : '—'; })()} />
              <Row label="Data" value={date ? new Date(date).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }) : '—'} />
              <Row label="Godzina" value={time} />
              <Row label="{t('duration_row')}" value={`${hours} godz.`} />
              <Row label="{t('supplies_row')}" value={suppliesOption === 'cleaner' ? `{t('cleaner_row')} przynosi (+${SUPPLIES_FEE} zł)` : 'Własne środki'} />
              <Row label="Sprzątaczka" value={selectedCleaner ? selectedCleaner.full_name : '{t('auto_assign')}'} />
              <div className="border-t border-slate-100 pt-4">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-800">{t('total')}</span>
                  <span className="text-xl font-bold text-blue-600">{price.toFixed(2)} zł</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 text-right">
                  ({RATE} zł/h × {hours}h{suppliesOption === 'cleaner' ? ` + ${SUPPLIES_FEE} zł środki` : ''})
                </p>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-sm text-amber-800">
              💳 <strong>Płatność:</strong> Po złożeniu zamówienia skontaktujemy się z Tobą w celu potwierdzenia i opłacenia rezerwacji.
            </div>

            <button onClick={handleSubmit} disabled={loading} className="btn-primary">
              {loading ? '{t('placing_order')}' : '{t('place_order')}'}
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
