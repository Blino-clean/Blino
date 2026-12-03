// @ts-nocheck
'use client';
/**
 * /booking/status?id=<bookingId>
 * P24 redirects here after the user completes (or cancels) payment.
 * We poll Supabase for up to 10s to confirm the webhook has fired.
 */
import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getSupabaseClient } from '../../../lib/supabase-client';
import Link from 'next/link';

type BookingStatus = 'pending_payment' | 'paid' | 'assigned' | 'confirmed' | 'cancelled' | string;

export default function BookingStatusPageWrapper() {
  return <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center"><div className="w-10 h-10 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" /></div>}><BookingStatusPage /></Suspense>;
}

function BookingStatusPage() {
  const router    = useRouter();
  const params    = useSearchParams();
  const bookingId = params.get('id') ?? '';
  const supabase  = getSupabaseClient();

  const [status, setStatus]   = useState<BookingStatus | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [gaveUp, setGaveUp]   = useState(false);

  useEffect(() => {
    if (!bookingId) return;

    let tries = 0;
    const MAX_TRIES = 10;

    async function poll() {
      const { data } = await supabase
        .from('bookings')
        .select('status')
        .eq('id', bookingId)
        .single();

      const s = data?.status as BookingStatus | undefined;
      setStatus(s ?? null);
      setAttempt(t => t + 1);
      tries++;

      if (s && s !== 'pending_payment') {
        // Payment confirmed (or cancelled)
        return;
      }

      if (tries >= MAX_TRIES) {
        setGaveUp(true);
        return;
      }

      setTimeout(poll, 1500);
    }

    poll();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  const isPaid = status && status !== 'pending_payment' && status !== 'cancelled';
  const isCancelled = status === 'cancelled';
  const isWaiting = !gaveUp && !isPaid && !isCancelled;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full p-8 text-center">

        {/* Loading */}
        {isWaiting && (
          <>
            <div className="w-16 h-16 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin mx-auto mb-5" />
            <h2 className="text-lg font-bold text-slate-800 mb-2">Potwierdzamy płatność…</h2>
            <p className="text-sm text-slate-500">
              {attempt < 3
                ? 'Czekamy na potwierdzenie od Przelewy24.'
                : 'Jeszcze chwila — weryfikujemy transakcję.'}
            </p>
          </>
        )}

        {/* Success */}
        {isPaid && (
          <>
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-5 text-3xl">
              ✅
            </div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">Płatność potwierdzona!</h2>
            <p className="text-sm text-slate-500 mb-6">
              Twoje zamówienie zostało opłacone. Przypisujemy sprzątaczkę — dostaniesz SMS z potwierdzeniem.
            </p>
            <Link href="/dashboard" className="btn-primary block">
              Przejdź do zamówień
            </Link>
          </>
        )}

        {/* Cancelled */}
        {isCancelled && (
          <>
            <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-5 text-3xl">
              ❌
            </div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">Płatność anulowana</h2>
            <p className="text-sm text-slate-500 mb-6">
              Płatność nie została zrealizowana. Możesz spróbować ponownie.
            </p>
            <Link href="/dashboard" className="btn-primary block">
              Wróć do zamówień
            </Link>
          </>
        )}

        {/* Gave up polling — webhook might be delayed */}
        {gaveUp && !isCancelled && (
          <>
            <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-5 text-3xl">
              ⏳
            </div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">Weryfikacja trwa dłużej niż zwykle</h2>
            <p className="text-sm text-slate-500 mb-6">
              Płatność jest weryfikowana przez Przelewy24. Sprawdź swoje zamówienia za chwilę — status zaktualizuje się automatycznie.
            </p>
            <Link href="/dashboard" className="btn-primary block">
              Moje zamówienia
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
