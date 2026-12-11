'use client';
import { useState, useEffect } from 'react';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';
import { BlinoLogo } from '../../components/BlinoLogo';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getSupabaseClient } from '../../lib/supabase-client';

function ReviewModal({ booking, onClose, onDone }: {
  booking: Booking;
  onClose: () => void;
  onDone: () => void;
}) {
  const supabase = getSupabaseClient();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { t } = useLang();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!score) { setError(t('choose_rating')); return; }
    setSaving(true);
    const { data: userData } = await supabase.auth.getUser();
    const { error: err } = await supabase.from('reviews').insert({
      booking_id: booking.id,
      client_id: userData.user?.id,
      cleaner_id: (booking.cleaner as any)?.id ?? null,
      score,
      comment: comment.trim() || null,
    });
    setSaving(false);
    if (err) { setError(t('save_error')); return; }
    onDone();
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl p-6">
        <div className="flex justify-between items-start mb-5">
          <div>
            <h3 className="font-bold text-slate-800">{t('rate_cleaning')}</h3>
            {booking.cleaner && (
              <p className="text-sm text-slate-500 mt-0.5">{t('cleaner_label')} {booking.cleaner.full_name}</p>
            )}
          </div>
          <button onClick={onClose} className="text-slate-400 text-2xl leading-none">×</button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">{t('rating_label')}</p>
            <div className="flex gap-2">
              {[1,2,3,4,5].map(n => (
                <button
                  key={n} type="button"
                  onClick={() => setScore(n)}
                  className={`flex-1 py-3 rounded-xl text-2xl transition-all ${
                    score >= n ? 'bg-amber-50 text-amber-400' : 'bg-slate-100 text-slate-300'
                  }`}
                >★</button>
              ))}
            </div>
            {score > 0 && (
              <p className="text-xs text-slate-400 text-center mt-1">
                {['', 'Słabo', 'Przeciętnie', 'Dobrze', 'Bardzo dobrze', 'Rewelacja!'][score]}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {t('comment_label')} <span className="font-normal text-slate-400">{t('optional')}</span>
            </label>
            <textarea
              value={comment}
              onChange={e => setComment(e.target.value)}
              placeholder="Co Ci się podobało? Co można poprawić?"
              rows={3}
              className="input-field text-sm resize-none"
            />
          </div>

          <button type="submit" disabled={saving || !score} className="btn-primary disabled:opacity-50">
            {saving ? t('saving') : t('submit_review')}
          </button>
        </form>
      </div>
    </div>
  );
}

type Booking = {
  id: string;
  service_type: string;
  scheduled_date: string;
  scheduled_time: string;
  duration_hours: number;
  total_price: number;
  status: string;
  address_snapshot: Record<string, string>;
  created_at: string;
  cleaner?: { full_name: string; phone: string } | null;
};

type Address = {
  id: string;
  label: string;
  street: string;
  city: string;
  postal_code: string;
  floor?: string;
  notes?: string;
  is_default: boolean;
};

type Profile = {
  full_name: string;
  email?: string;
};

function getServiceLabel(type: string, t: (k: string) => string): string {
  const labels: Record<string, string> = {
    standard: '🧹 ' + t('service_standard'),
    deep: '✨ ' + t('service_deep'),
    airbnb: '🏠 ' + t('service_airbnb'),
    move_in_out: '📦 ' + t('service_move_in_out'),
  };
  return labels[type] ?? type;
}

function getStatusConfig(status: string, t: (k: string) => string): { label: string; color: string } {
  const cfg: Record<string, { label: string; color: string }> = {
    pending_payment: { label: t('status_pending_payment'), color: 'bg-amber-100 text-amber-800' },
    paid:            { label: t('status_paid'),            color: 'bg-[#EDF6FF] text-[#13274F]' },
    assigned:        { label: t('status_assigned'),        color: 'bg-[#EDF6FF] text-[#13274F]' },
    confirmed:       { label: t('status_confirmed'),       color: 'bg-green-100 text-green-800' },
    in_progress:     { label: t('status_in_progress'),     color: 'bg-purple-100 text-purple-800' },
    completed:       { label: t('status_completed'),       color: 'bg-slate-100 text-slate-700' },
    cancelled:       { label: t('status_cancelled'),       color: 'bg-red-100 text-red-700' },
    refunded:        { label: t('status_refunded'),        color: 'bg-slate-100 text-slate-500' },
  };
  return cfg[status] ?? { label: status, color: 'bg-slate-100 text-slate-600' };
}

function formatDate(dateStr: string, lang: string = 'pl') {
  const localeMap: Record<string, string> = {
    pl: 'pl-PL', en: 'en-GB', uk: 'uk-UA', ru: 'ru-RU',
    de: 'de-DE', es: 'es-ES', fr: 'fr-FR',
  };
  return new Date(dateStr).toLocaleDateString(localeMap[lang] ?? 'pl-PL', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

export default function DashboardClient({
  profile, bookings, addresses, packageCleaningsLeft = 0,
}: {
  profile: Profile | null;
  bookings: Booking[];
  addresses: Address[];
  packageCleaningsLeft?: number;
}) {
  const router = useRouter();
  const supabase = getSupabaseClient();
  const [tab, setTab] = useState<'upcoming' | 'packages' | 'history'>('upcoming');
  const [menuOpen, setMenuOpen] = useState(false);
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());
  const [cancelledIds, setCancelledIds] = useState<Set<string>>(new Set());
  const { lang, t } = useLang();

  const upcoming = bookings.filter(b =>
    ['pending_payment', 'paid', 'assigned', 'confirmed', 'in_progress'].includes(b.status) && !cancelledIds.has(b.id)
  );
  const history = bookings.filter(b =>
    ['completed', 'cancelled', 'refunded'].includes(b.status)
  );

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  const firstName = profile?.full_name?.split(' ')[0] ?? 'Kliencie';

  return (
    <div className="min-h-screen bg-slate-50">

      {/* Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3"><BlinoLogo size="sm" /><LangSwitcher /></div>
          <div className="relative">
            <button
              onClick={() => setMenuOpen(o => !o)}
              className="w-9 h-9 rounded-full bg-[#EDF6FF] text-[#13274F] font-bold text-sm flex items-center justify-center"
            >
              {profile?.full_name?.[0]?.toUpperCase() ?? 'K'}
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded-xl shadow-lg border border-slate-100 py-1 text-sm">
                <div className="px-4 py-2 font-semibold text-slate-800 border-b border-slate-100">
                  {profile?.full_name}
                </div>
                <Link href="/addresses" className="block px-4 py-2 text-slate-600 hover:bg-slate-50">
                  {t('my_addresses')}
                </Link>
                <button
                  onClick={handleLogout}
                  className="block w-full text-left px-4 py-2 text-red-600 hover:bg-red-50"
                >
                  {t('logout')}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">

        {/* Hero CTA */}
        <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl p-6 text-white">
          <p className="text-white/70 text-sm mb-1">{t('hello')}, {firstName}! 👋</p>
          <h1 className="text-2xl font-bold mb-4">{t('order_cleaning')}</h1>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/booking/new"
              className="inline-flex items-center gap-2 bg-white text-[#13274F] font-bold px-5 py-2.5 rounded-xl hover:bg-[#EDF6FF] transition-colors text-sm"
            >
              {t('new_order')}
            </Link>
            <Link
              href="/packages"
              className="inline-flex items-center gap-2 bg-white/15 text-white font-semibold px-5 py-2.5 rounded-xl hover:bg-white/25 transition-colors text-sm border border-white/30"
            >
              🎁 {t('packages_btn')}
            </Link>
          </div>
        </div>

        {/* Package badge — pokazuje się gdy klient ma aktywny pakiet */}
        {packageCleaningsLeft > 0 && (
          <Link href="/packages" className="block">
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-center justify-between hover:border-green-400 transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-xl">🌿</div>
                <div>
                  <p className="text-sm font-semibold text-green-800">{t('packages')}</p>
                  <p className="text-xs text-green-600">{t('prepaid_cleanings')}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-green-700">{packageCleaningsLeft}</p>
                <p className="text-xs text-green-600">{t('cleanings_left')}</p>
              </div>
            </div>
          </Link>
        )}

        {/* Quick stats */}
        {bookings.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            <div className="card p-4 text-center">
              <p className="text-2xl font-bold text-slate-800">{upcoming.length}</p>
              <p className="text-xs text-slate-500 mt-0.5">{t('upcoming')}</p>
            </div>
            <div className="card p-4 text-center">
              <p className="text-2xl font-bold text-slate-800">
                {bookings.filter(b => b.status === 'completed').length}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{t('completed_count')}</p>
            </div>
            <div className="card p-4 text-center">
              <p className="text-2xl font-bold text-slate-800">
                {bookings
                  .filter(b => b.status === 'completed')
                  .reduce((s, b) => s + b.total_price, 0)
                  .toFixed(0)}
                <span className="text-sm font-normal text-slate-500"> zł</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{t('spent')}</p>
            </div>
          </div>
        )}

        {/* Bookings */}
        <div>
          {/* Tabs */}
          <div className="flex gap-1 bg-slate-100 rounded-xl p-1 mb-4">
            <button
              onClick={() => setTab('upcoming')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                tab === 'upcoming'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {t('upcoming')} {upcoming.length > 0 && `(${upcoming.length})`}
            </button>
            <button
              onClick={() => setTab('packages')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                tab === 'packages'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Pakiety
            </button>
            <button
              onClick={() => setTab('history')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                tab === 'history'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {t('history')}
            </button>
          </div>

          {/* Booking list */}
          {tab === 'upcoming' && (
            upcoming.length === 0 ? (
              <div className="card p-10 text-center">
                <div className="text-4xl mb-3">🧹</div>
                <p className="text-slate-500 text-sm mb-4">{t('no_upcoming')}</p>
                <Link href="/booking/new" className="btn-primary inline-block w-auto px-6 text-sm">
                  {t('book_now')}
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {upcoming.map(b => <BookingCard key={b.id} booking={b} canReview={false} onCancel={() => setCancelledIds(s => new Set(s).add(b.id))} />)}
              </div>
            )
          )}

          {tab === 'packages' && <MyPackagesTab />}

          {tab === 'history' && (
            history.length === 0 ? (
              <div className="card p-8 text-center">
                <p className="text-slate-400 text-sm">{t('no_history')}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map(b => (
                  <BookingCard
                    key={b.id}
                    booking={b}
                    canReview={b.status === 'completed' && !reviewed.has(b.id)}
                    onReview={() => setReviewBooking(b)}
                  />
                ))}
              </div>
            )
          )}
        </div>

        {/* Review modal */}
        {reviewBooking && (
          <ReviewModal
            booking={reviewBooking}
            onClose={() => setReviewBooking(null)}
            onDone={() => {
              setReviewed(s => new Set(s).add(reviewBooking.id));
              setReviewBooking(null);
            }}
          />
        )}

        {/* Quick links */}
        <div className="space-y-3">
          <div className="card p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-xl">🧹</div>
              <div>
                <p className="font-semibold text-slate-800 text-sm">{t('our_team')}</p>
                <p className="text-xs text-slate-500">{t('prepaid_cleanings')}</p>
              </div>
            </div>
            <Link href="/cleaners" className="text-blue-600 text-sm font-semibold hover:text-[#13274F]">
              {t('see')} →
            </Link>
          </div>

          <div className="card p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-xl">📍</div>
              <div>
                <p className="font-semibold text-slate-800 text-sm">{t('my_addresses')}</p>
                <p className="text-xs text-slate-500">
                  {addresses.length === 0
                    ? t('add_address_first')
                    : `${addresses.length} ${t('address_row')}`}
                </p>
              </div>
            </div>
            <Link href="/addresses" className="text-blue-600 text-sm font-semibold hover:text-[#13274F]">
              {t('manage')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function buildCalendarTimes(date: string, time: string, durationHours: number) {
  // date = "2026-12-08", time = "12:00" or "12:00:00"
  const normalizedTime = time.substring(0, 5);
  const start = new Date(`${date}T${normalizedTime}:00`);
  const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  return { start: fmt(start), end: fmt(end) };
}

function AddToCalendar({ booking: b }: { booking: Booking }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const hours = b.duration_hours ?? 1;
  const { start, end } = buildCalendarTimes(b.scheduled_date, b.scheduled_time, hours);
  const title = encodeURIComponent(`Sprzątanie blino — ${getServiceLabel(b.service_type, t)}`);
  const addr = b.address_snapshot ? `${b.address_snapshot.street}, ${b.address_snapshot.city}` : '';
  const details = encodeURIComponent(`Rezerwacja blino\nAdres: ${addr}\nCena: ${b.total_price?.toFixed(2)} zł`);
  const location = encodeURIComponent(addr);

  const googleUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${start}/${end}&details=${details}&location=${location}`;

  function downloadIcs() {
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//blino//PL',
      'BEGIN:VEVENT',
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:Sprzątanie blino — ${decodeURIComponent(title.replace(/\+/g,' '))}`,
      `DESCRIPTION:Rezerwacja blino\\nAdres: ${addr}\\nCena: ${b.total_price?.toFixed(2)} zł`,
      `LOCATION:${addr}`,
      `UID:blino-${b.id}@blino.pl`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blino-sprzatanie.ics`;
    a.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="text-xs text-slate-500 font-medium hover:text-slate-700 flex items-center gap-1"
      >
        {t('add_to_calendar')}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 bottom-6 z-20 w-44 bg-white rounded-xl shadow-lg border border-slate-100 py-1 text-sm overflow-hidden">
            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50 text-slate-700"
              onClick={() => setOpen(false)}
            >
              <span>🗓️</span> Google Calendar
            </a>
            <button
              onClick={downloadIcs}
              className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50 text-slate-700 w-full text-left"
            >
              <span>📥</span> Apple / Outlook
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function BookingCard({ booking: b, canReview, onReview, onCancel }: {
  booking: Booking;
  canReview?: boolean;
  onReview?: () => void;
  onCancel?: () => void;
}) {
  const supabase = getSupabaseClient();
  const router = useRouter();
  const { t, lang } = useLang();
  const [cancelling, setCancelling] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [cancelError, setCancelError] = useState(false);
  const [showComplaint, setShowComplaint] = useState(false);
  const [cCategory, setCCategory] = useState('quality');
  const [cText, setCText] = useState('');
  const [cBusy, setCBusy] = useState(false);
  const [cMsg, setCMsg] = useState('');
  const [cDone, setCDone] = useState(false);
  const [quote, setQuote] = useState<{ fee: number; refund: number; packageBack: boolean; isPackage: boolean } | null>(null);

  // Podglad oplaty przed potwierdzeniem (dry run - nic nie zmienia)
  async function openConfirm() {
    setCancelError(false);
    setQuote(null);
    setShowConfirm(true);
    const { data } = await supabase.rpc('cancel_booking', { p_booking_id: b.id, p_dry_run: true });
    const r = Array.isArray(data) ? data[0] : data;
    if (r?.ok) setQuote({ fee: Number(r.fee), refund: Number(r.refund), packageBack: !!r.package_back, isPackage: !!r.package_booking });
  }

  async function handleCancel() {
    setCancelling(true);
    setCancelError(false);
    // Anulowanie po stronie bazy: pilnuje wlasciciela, statusu, limitu godzin i oplaty
    const { data, error } = await supabase.rpc('cancel_booking', { p_booking_id: b.id });
    setCancelling(false);
    const res = Array.isArray(data) ? data[0] : data;
    if (error || !res?.ok) {
      console.error('Cancel error:', error ?? res?.reason);
      setCancelError(true);
      return;
    }
    setShowConfirm(false);
    // Send cancellation email
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) {
        const addr = b.address_snapshot
          ? `${b.address_snapshot.street}, ${b.address_snapshot.city}`
          : '';
        await fetch('/api/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'booking_cancelled',
            data: {
              email: user.email,
              name: user.user_metadata?.full_name?.split(' ')[0] ?? 'Kliencie',
              date: b.scheduled_date,
              time: b.scheduled_time?.substring(0, 5),
              address: addr,
            },
          }),
        });
      }
    } catch (e) {
      console.error('Email error:', e);
    }
    onCancel?.();
    router.refresh();
  }

  const status = getStatusConfig(b.status, t);
  const isUpcoming = ['pending_payment', 'paid', 'assigned', 'confirmed', 'in_progress'].includes(b.status);
  const { canCancel, tooLate } = (() => {
    if (!['pending_payment', 'paid', 'assigned', 'confirmed'].includes(b.status))
      return { canCancel: false, tooLate: false };
    if (!b.scheduled_date || !b.scheduled_time)
      return { canCancel: true, tooLate: false };
    // Anulowac mozna do startu wizyty; po 12h przed wizyta obowiazuje oplata (liczy ja baza)
    const bookingDateTime = new Date(`${b.scheduled_date}T${b.scheduled_time}`);
    const hoursUntil = (bookingDateTime.getTime() - Date.now()) / 36e5;
    if (hoursUntil > 0) return { canCancel: true, tooLate: false };
    return { canCancel: false, tooLate: true };
  })();

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="font-semibold text-slate-800 text-sm">
            {getServiceLabel(b.service_type, t)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {formatDate(b.scheduled_date, lang)} · {b.scheduled_time} · {b.duration_hours}h
          </p>
        </div>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${status.color}`}>
          {status.label}
        </span>
      </div>

      {b.address_snapshot && (
        <p className="text-xs text-slate-500 flex items-center gap-1">
          📍 {b.address_snapshot.street}, {b.address_snapshot.city}
        </p>
      )}

      {b.cleaner && (
        <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
          👤 {b.cleaner.full_name}
        </p>
      )}

      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
        <span className="text-sm font-bold text-slate-800">{b.total_price?.toFixed(2)} zł</span>
        <div className="flex gap-3 items-center">
          {isUpcoming && <AddToCalendar booking={b} />}
          {canReview && onReview && (
            <button
              onClick={onReview}
              className="text-xs text-amber-600 font-semibold hover:text-amber-700 flex items-center gap-1"
            >
              ★ {t('rate')}
            </button>
          )}
          {['completed', 'in_progress', 'confirmed', 'assigned', 'paid'].includes(b.status) && (
            <button onClick={() => { setShowComplaint(true); setCDone(false); setCMsg(''); }} className="text-xs text-slate-500 font-semibold hover:text-slate-700">
              Zgłoś problem
            </button>
          )}
          {b.status === 'completed' && (
            <button className="text-xs text-[#0E9E7A] font-semibold hover:text-[#13274F]">
              {t('reorder')}
            </button>
          )}
          {canCancel && (
            <button
              onClick={openConfirm}
              className="text-xs text-red-500 font-semibold hover:text-red-700"
            >
              {t('cancel')}
            </button>
          )}
          {tooLate && (
            <span className="text-xs text-slate-400 italic">
              {t('cancel_too_late')}
            </span>
          )}
        </div>
      </div>

      {showComplaint && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-sm sm:rounded-2xl rounded-t-2xl p-6">
            <h3 className="font-bold text-slate-800 mb-3">Zgłoś problem</h3>
            {cDone ? (
              <>
                <p className="text-sm text-slate-600 mb-5">Dziękujemy. Zgłoszenie dotarło do nas i odezwiemy się najszybciej, jak to możliwe.</p>
                <button onClick={() => { setShowComplaint(false); setCText(''); }} className="btn-primary">Zamknij</button>
              </>
            ) : (
              <>
                <select value={cCategory} onChange={e => setCCategory(e.target.value)} className="input-field mb-3">
                  <option value="quality">Jakość sprzątania</option>
                  <option value="damage">Uszkodzenie</option>
                  <option value="late">Spóźnienie lub nieobecność</option>
                  <option value="billing">Płatność</option>
                  <option value="other">Inne</option>
                </select>
                <textarea value={cText} onChange={e => setCText(e.target.value)} rows={4} maxLength={2000}
                  placeholder="Opisz, co się stało (min. 5 znaków)" className="input-field mb-3" />
                {cMsg && <p className="text-sm text-red-600 mb-3">{cMsg}</p>}
                <div className="flex gap-2">
                  <button onClick={() => setShowComplaint(false)} className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">Anuluj</button>
                  <button disabled={cBusy || cText.trim().length < 5} onClick={async () => {
                    setCBusy(true); setCMsg('');
                    const { error } = await supabase.from('complaints').insert({ booking_id: b.id, category: cCategory, message: cText.trim() });
                    setCBusy(false);
                    if (error) { setCMsg('Nie udało się wysłać zgłoszenia. Spróbuj ponownie.'); return; }
                    setCDone(true);
                  }} className="flex-1 py-3 rounded-xl bg-[#0E9E7A] text-white text-sm font-semibold disabled:opacity-40">{cBusy ? 'Wysyłam...' : 'Wyślij'}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-sm sm:rounded-2xl rounded-t-2xl p-6">
            <h3 className="font-bold text-slate-800 mb-2">{t('cancel_booking_q')}</h3>
            {b.status === 'pending_payment' || !quote ? (
              <p className="text-sm text-slate-500 mb-5">
                {t('cancel_free_info')}
              </p>
            ) : quote.fee > 0 ? (
              <div className="text-sm text-slate-600 mb-5 space-y-2 bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="font-semibold text-amber-800">
                  {t('cancel_fee_info').replace('{fee}', quote.fee.toFixed(2))}
                </p>
                {quote.isPackage ? <p>{t('cancel_pkg_lost')}</p> : quote.refund > 0 ? <p>{t('cancel_refund_info').replace('{refund}', quote.refund.toFixed(2))}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-slate-500 mb-5">
                {quote.packageBack ? t('cancel_pkg_back') : t('cancel_paid_info')}
              </p>
            )}
            {cancelError && (
              <p className="text-sm text-red-600 mb-4">{t('cancel_error')}</p>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
              >
                {t('keep')}
              </button>
              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {cancelling ? t('cancelling') : t('yes_cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


/* ---------- Karta: aktywne pakiety klienta ---------- */
function MyPackagesTab() {
  const supabase = getSupabaseClient();
  const [pkgs, setPkgs] = useState<any[] | null>(null);
  const [uses, setUses] = useState<Record<string, any[]>>({});

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('client_packages')
        .select('id, total_cleanings, used_cleanings, hours_per_cleaning, status, purchased_at')
        .eq('status', 'active')
        .order('purchased_at', { ascending: true });
      const list = data ?? [];
      setPkgs(list);
      const m: Record<string, any[]> = {};
      for (const p of list) {
        const { data: b } = await supabase.from('bookings')
          .select('id, scheduled_date, scheduled_time, status')
          .ilike('notes', `%[pakiet:${p.id}]%`)
          .order('scheduled_date', { ascending: true });
        m[p.id] = b ?? [];
      }
      setUses(m);
    })();
  }, []);

  if (pkgs === null) return <div className="card p-8 text-center text-sm text-slate-400">Ładowanie…</div>;
  if (pkgs.length === 0) return (
    <div className="card p-8 text-center">
      <p className="text-slate-500 text-sm mb-4">Nie masz aktywnych pakietów.</p>
      <Link href="/packages" className="btn-primary inline-block w-auto px-6 text-sm">Kup pakiet</Link>
    </div>
  );

  const label = (st: string) =>
    st === 'completed' ? '✅ wykonane' : st === 'cancelled' ? '❌ anulowane' : st === 'in_progress' ? '🧹 w trakcie' : '📅 zaplanowane';

  return (
    <div className="space-y-3">
      {pkgs.map(p => {
        const left = p.total_cleanings - p.used_cleanings;
        const hrs = p.hours_per_cleaning ?? 3;
        return (
          <div key={p.id} className="card p-4">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-800">{p.total_cleanings} × {hrs} h</p>
              <p className="text-sm text-green-700 font-semibold">zostało {left}</p>
            </div>
            <div className="h-2 bg-green-100 rounded-full overflow-hidden mt-2">
              <div className="h-full bg-green-500" style={{ width: `${(left / p.total_cleanings) * 100}%` }} />
            </div>
            {(uses[p.id] ?? []).length > 0 && (
              <ul className="mt-3 space-y-1">
                {(uses[p.id] ?? []).map((b: any) => (
                  <li key={b.id} className="text-xs text-slate-600 flex gap-3">
                    <span className="font-semibold">{b.scheduled_date} {String(b.scheduled_time ?? '').slice(0, 5)}</span>
                    <span>{label(b.status)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={`/booking/new?pkg_hours=${hrs}`}
              className="mt-4 block text-center bg-[#0E9E7A] text-white font-semibold py-2.5 rounded-xl text-sm hover:bg-[#0c8a6a]"
            >
              Zamów z tego pakietu
            </Link>
          </div>
        );
      })}
    </div>
  );
}
