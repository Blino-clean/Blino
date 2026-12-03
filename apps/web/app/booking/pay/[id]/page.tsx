// @ts-nocheck
'use client';
/**
 * /booking/pay/[id]
 * Generuje token płatniczy i pokazuje link do skopiowania/wysłania.
 * Jeśli klient ma aktywny pakiet → oferuje rozliczenie przez pakiet.
 *
 * Po rejestracji spółki: zamień na redirect do Przelewy24 (lib/przelewy24.ts gotowe).
 */
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getSupabaseClient } from '../../../../lib/supabase-client';
import Link from 'next/link';

const SERVICE_LABELS: Record<string, string> = {
  standard:    '🧹 Standardowe',
  deep:        '✨ Gruntowne',
  airbnb:      '🏠 Airbnb',
  move_in_out: '📦 Przeprowadzka',
};

export default function PayBookingPage() {
  const { id: bookingId } = useParams<{ id: string }>();
  const router   = useRouter();
  const supabase = getSupabaseClient();

  const [booking,          setBooking]          = useState<any>(null);
  const [loading,          setLoading]          = useState(true);
  const [paymentUrl,       setPaymentUrl]       = useState('');
  const [generating,       setGenerating]       = useState(false);
  const [copied,           setCopied]           = useState(false);
  const [error,            setError]            = useState('');
  const [packageBalance,   setPackageBalance]   = useState(0);
  const [usingPackage,     setUsingPackage]     = useState(false);
  const [packageSuccess,   setPackageSuccess]   = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { router.push('/login'); return; }

      const { data: b } = await supabase
        .from('bookings')
        .select('id, service_type, scheduled_date, scheduled_time, duration_hours, total_price, status, address_snapshot')
        .eq('id', bookingId)
        .eq('client_id', data.user.id)
        .single();

      if (!b) { router.push('/dashboard'); return; }
      if (b.status !== 'pending_payment') { router.push('/dashboard'); return; }
      setBooking(b);

      // Sprawdź saldo pakietów
      const { data: pkgs } = await supabase
        .from('v_client_package_summary')
        .select('remaining')
        .eq('client_id', data.user.id)
        .eq('status', 'active');

      const total = (pkgs ?? []).reduce((s: number, p: any) => s + (p.remaining ?? 0), 0);
      setPackageBalance(total);

      setLoading(false);

      // Auto-generuj link płatniczy
      generateToken(b.id);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  async function generateToken(id: string) {
    setGenerating(true);
    setError('');
    const res = await fetch('/api/payment/create-token', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ bookingId: id }),
    });
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? 'Błąd generowania linku.'); setGenerating(false); return; }
    setPaymentUrl(json.paymentUrl);
    setGenerating(false);
  }

  async function handleUsePackage() {
    if (!booking) return;
    setUsingPackage(true);
    setError('');

    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Brak sesji');

      // Wywołaj funkcję SQL use_package_cleaning przez RPC
      const { data, error: rpcErr } = await supabase.rpc('use_package_cleaning', {
        p_client_id:  userId,
        p_booking_id: booking.id,
      });

      if (rpcErr) throw rpcErr;

      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.ok) throw new Error('Brak dostępnych sprzątań w pakiecie');

      setPackageSuccess(true);
      setPackageBalance(result.remaining ?? 0);

      // Teraz trigger assign-cleaner (jeśli dostępny)
      try {
        await fetch('/api/booking/assign', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ bookingId: booking.id }),
        });
      } catch {
        // assign-cleaner wywoła się też przez inne triggery
      }

      setTimeout(() => router.push('/dashboard'), 2500);
    } catch (e: any) {
      setError(`Błąd: ${e.message}`);
    } finally {
      setUsingPackage(false);
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(paymentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" />
    </div>
  );

  if (packageSuccess) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full p-8 text-center">
        <div className="text-5xl mb-4">🎉</div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">Sprzątanie rozliczone z pakietu!</h2>
        <p className="text-slate-500 text-sm mb-2">
          Sprzątaczka zostanie przypisana automatycznie.
        </p>
        {packageBalance > 0 && (
          <p className="text-sm text-green-600 font-medium">
            Pozostało w pakiecie: {packageBalance} sprzątań
          </p>
        )}
        <p className="text-xs text-slate-400 mt-4">Przekierowanie na dashboard…</p>
      </div>
    </div>
  );

  const date = new Date(booking.scheduled_date).toLocaleDateString('pl-PL', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full overflow-hidden">

        {/* Header */}
        <div className="bg-blue-600 p-6 text-white text-center">
          <div className="text-4xl mb-2">💳</div>
          <h1 className="text-xl font-bold">Opłać zamówienie</h1>
          <p className="text-blue-100 text-sm mt-1">Sprzątaczka zostanie przypisana automatycznie po potwierdzeniu</p>
        </div>

        {/* Booking summary */}
        <div className="p-6 space-y-3 border-b border-slate-100">
          <Row label="Usługa"  value={SERVICE_LABELS[booking.service_type] ?? booking.service_type} />
          <Row label="Data"    value={`${date} · ${booking.scheduled_time}`} />
          <Row label="Czas"    value={`${booking.duration_hours} godz.`} />
          {booking.address_snapshot?.street && (
            <Row label="Adres" value={`${booking.address_snapshot.street}, ${booking.address_snapshot.city}`} />
          )}
        </div>

        {/* Amount */}
        <div className="px-6 py-4 flex items-center justify-between bg-slate-50 border-b border-slate-100">
          <span className="font-semibold text-slate-700">Do zapłaty</span>
          <span className="text-2xl font-black text-blue-600">
            {booking.total_price.toFixed(2)} zł
          </span>
        </div>

        <div className="p-6 space-y-4">

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{error}</div>
          )}

          {/* === OPCJA: Użyj pakietu === */}
          {packageBalance > 0 && (
            <div className="bg-green-50 border-2 border-green-300 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🌿</span>
                <div>
                  <p className="text-sm font-bold text-green-900">Masz aktywny pakiet!</p>
                  <p className="text-xs text-green-700">
                    Pozostało {packageBalance} sprzątań · cena z pakietu
                  </p>
                </div>
              </div>
              <button
                onClick={handleUsePackage}
                disabled={usingPackage}
                className="w-full py-3 bg-green-600 text-white font-bold rounded-xl text-sm hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                {usingPackage ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="animate-spin">⏳</span> Rozliczam…
                  </span>
                ) : (
                  '✓ Użyj sprzątania z pakietu (bez płatności)'
                )}
              </button>
            </div>
          )}

          {/* Separator */}
          {packageBalance > 0 && (
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-xs text-slate-400">lub zapłać kartą/BLIK</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
          )}

          {/* Payment link */}
          {generating ? (
            <div className="flex items-center justify-center gap-3 py-4">
              <div className="w-5 h-5 rounded-full border-2 border-blue-300 border-t-blue-600 animate-spin" />
              <span className="text-sm text-slate-500">Generuję link płatniczy…</span>
            </div>
          ) : paymentUrl ? (
            <>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-sm font-bold text-slate-900">Link płatniczy</p>
                <p className="text-xs text-slate-500">
                  Po potwierdzeniu płatności sprzątaczka zostanie automatycznie przypisana.
                </p>

                <a
                  href={paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-center py-3 bg-blue-600 text-white font-bold rounded-xl text-sm hover:bg-blue-700 transition-colors"
                >
                  Otwórz stronę płatności →
                </a>

                <button
                  onClick={copyLink}
                  className="block w-full text-center py-2.5 border border-slate-300 text-slate-600 font-semibold rounded-xl text-sm hover:bg-slate-100 transition-colors"
                >
                  {copied ? '✓ Skopiowano link!' : '📋 Kopiuj link'}
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-500 text-center">
                Link ważny 24h · jednorazowy · po potwierdzeniu wygasa automatycznie
              </div>

              <button
                onClick={() => generateToken(booking.id)}
                className="w-full text-xs text-slate-400 hover:text-slate-600 py-1"
              >
                Wygeneruj nowy link
              </button>
            </>
          ) : null}

          <Link href="/dashboard" className="block text-center text-sm text-slate-400 hover:text-slate-600 py-1">
            Wróć do zamówień
          </Link>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-800 text-right max-w-[65%]">{value}</span>
    </div>
  );
}
