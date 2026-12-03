// @ts-nocheck
'use client';
/**
 * /pay/[token]
 * Publiczna strona potwierdzenia płatności — nie wymaga logowania.
 * Klient dostaje link (SMS/email), otwiera, widzi szczegóły i klika "Potwierdzam".
 *
 * To zastępuje Przelewy24 do czasu rejestracji spółki.
 * Gdy Przelewy24/Stripe będą gotowe: ta strona zostaje jako fallback.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

const SERVICE_LABELS: Record<string, string> = {
  standard:    'Sprzątanie standardowe',
  deep:        'Sprzątanie gruntowne',
  airbnb:      'Sprzątanie Airbnb',
  move_in_out: 'Sprzątanie przeprowadzkowe',
};

type BookingInfo = {
  service_type: string;
  scheduled_date: string;
  scheduled_time: string;
  duration_hours: number;
  address_snapshot: Record<string, string>;
  client: { full_name: string } | null;
};

type TokenInfo = {
  amount: number;
  expires_at: string;
  booking: BookingInfo;
};

type State = 'loading' | 'ready' | 'confirming' | 'done' | 'used' | 'expired' | 'error';

export default function PayTokenPage() {
  const { token } = useParams<{ token: string }>();
  const [state, setState]       = useState<State>('loading');
  const [info, setInfo]         = useState<TokenInfo | null>(null);
  const [bookingId, setBookingId] = useState('');

  // Load token info from Supabase directly (public read policy)
  useEffect(() => {
    if (!token) return;

    async function load() {
      try {
        const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/payment_tokens?token=eq.${token}&select=amount,expires_at,used,booking:booking_id(service_type,scheduled_date,scheduled_time,duration_hours,address_snapshot,client:profiles!bookings_client_id_fkey(full_name))`;

        const res = await fetch(url, {
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!}`,
          },
        });

        const rows = await res.json();
        if (!rows?.length) { setState('error'); return; }

        const row = rows[0];

        if (row.used) { setState('used'); return; }
        if (new Date(row.expires_at) < new Date()) { setState('expired'); return; }

        setInfo({
          amount:     row.amount,
          expires_at: row.expires_at,
          booking:    row.booking,
        });
        setState('ready');
      } catch {
        setState('error');
      }
    }

    load();
  }, [token]);

  async function handleConfirm() {
    setState('confirming');
    try {
      const res = await fetch('/api/payment/confirm', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ token }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409) { setState('used'); return; }
        if (res.status === 410) { setState('expired'); return; }
        setState('error'); return;
      }
      setBookingId(json.bookingId ?? '');
      setState('done');
    } catch {
      setState('error');
    }
  }

  // ── Render states ──────────────────────────────────────────

  if (state === 'loading') return <Shell><Spinner /></Shell>;

  if (state === 'used') return (
    <Shell>
      <Icon>✅</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">Płatność już potwierdzona</h2>
      <p className="text-sm text-slate-500">Ten link był już użyty. Twoje zamówienie jest opłacone.</p>
    </Shell>
  );

  if (state === 'expired') return (
    <Shell>
      <Icon>⏰</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">Link wygasł</h2>
      <p className="text-sm text-slate-500">Ten link płatniczy jest nieważny (ważny 24h). Skontaktuj się z nami żeby otrzymać nowy.</p>
      <a href="mailto:kontakt@blino.pl" className="btn-primary mt-4 inline-block text-sm">Napisz do nas</a>
    </Shell>
  );

  if (state === 'error') return (
    <Shell>
      <Icon>❌</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">Nieprawidłowy link</h2>
      <p className="text-sm text-slate-500">Upewnij się że link jest kompletny lub skontaktuj się z nami.</p>
    </Shell>
  );

  if (state === 'done') return (
    <Shell>
      <Icon>🎉</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">Dziękujemy za płatność!</h2>
      <p className="text-sm text-slate-500 mb-4">
        Twoje zamówienie zostało opłacone. Przypisujemy sprzątaczkę — dostaniesz SMS z potwierdzeniem i danymi kontaktowymi.
      </p>
      <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-800">
        Sprzątaczka dotrze o umówionej godzinie. Miłego sprzątania! 🧹
      </div>
    </Shell>
  );

  // ── Ready — show booking details + confirm button ──────────

  const b = info!.booking;
  const date = b?.scheduled_date
    ? new Date(b.scheduled_date).toLocaleDateString('pl-PL', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      })
    : '—';

  const expiresIn = Math.round(
    (new Date(info!.expires_at).getTime() - Date.now()) / 1000 / 60 / 60
  );

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full overflow-hidden">

        {/* Header */}
        <div className="bg-blue-600 p-6 text-white text-center">
          <div className="text-4xl mb-2">🧹</div>
          <h1 className="text-xl font-bold">Blino — potwierdzenie płatności</h1>
          {b?.client?.full_name && (
            <p className="text-blue-100 text-sm mt-1">Cześć, {b.client.full_name.split(' ')[0]}!</p>
          )}
        </div>

        {/* Booking summary */}
        <div className="p-6 space-y-3 border-b border-slate-100">
          <SummaryRow label="Usługa"
            value={SERVICE_LABELS[b?.service_type] ?? b?.service_type ?? '—'} />
          <SummaryRow label="Data"
            value={`${date}${b?.scheduled_time ? ` · ${b.scheduled_time}` : ''}`} />
          <SummaryRow label="Czas"
            value={b?.duration_hours ? `${b.duration_hours} godz.` : '—'} />
          {b?.address_snapshot?.street && (
            <SummaryRow label="Adres"
              value={`${b.address_snapshot.street}, ${b.address_snapshot.city}`} />
          )}
        </div>

        {/* Amount */}
        <div className="px-6 py-5 flex items-center justify-between bg-slate-50 border-b border-slate-100">
          <span className="font-semibold text-slate-700 text-sm">Do zapłaty</span>
          <span className="text-3xl font-black text-blue-600">
            {Number(info!.amount).toFixed(2)} zł
          </span>
        </div>

        <div className="p-6 space-y-4">
          {/* Info box */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
            <p className="font-semibold mb-1">Jak potwierdzić płatność?</p>
            <p>Kliknij przycisk poniżej po wykonaniu przelewu lub BLIKa. Sprzątaczka zostanie automatycznie przypisana.</p>
          </div>

          {/* Confirm button */}
          <button
            onClick={handleConfirm}
            disabled={state === 'confirming'}
            className="btn-primary w-full disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {state === 'confirming' ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                Przetwarzamy…
              </>
            ) : (
              '✅ Potwierdzam płatność'
            )}
          </button>

          <p className="text-xs text-center text-slate-400">
            Link ważny jeszcze {expiresIn}h · jednorazowy
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Small helpers ──────────────────────────────────────────────────────────────

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full p-8 text-center space-y-3">
        {children}
      </div>
    </div>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return <div className="text-5xl mb-2">{children}</div>;
}

function Spinner() {
  return <div className="w-10 h-10 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin mx-auto" />;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500 flex-shrink-0">{label}</span>
      <span className="font-medium text-slate-800 text-right ml-4">{value}</span>
    </div>
  );
}
