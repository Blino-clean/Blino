'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { useLang } from '../../../lib/useLang';

function BookingStatusInner() {
  const { t } = useLang();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'paid' | 'cancelled' | 'delayed'>('loading');

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    const orderId = searchParams.get('orderId') || searchParams.get('sessionId');
    if (!orderId) {
      setStatus('cancelled');
      return;
    }

    let attempts = 0;
    const maxAttempts = 10;

    const check = async () => {
      attempts++;
      const { data } = await supabase
        .from('bookings')
        .select('payment_status')
        .eq('id', orderId)
        .single();

      if (data?.payment_status === 'paid') {
        setStatus('paid');
      } else if (data?.payment_status === 'cancelled') {
        setStatus('cancelled');
      } else if (attempts >= maxAttempts) {
        setStatus('delayed');
      } else {
        setTimeout(check, 2000);
      }
    };

    check();
  }, [searchParams]);

  const BackHeader = () => (
    <div className="bg-white border-b px-4 h-14 flex items-center">
      <button onClick={() => router.push('/dashboard')} className="text-slate-400 hover:text-slate-600 text-xl">←</button>
    </div>
  );

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-gray-50">
        <BackHeader />
        <div className="flex flex-col items-center justify-center px-4 py-24">
          <div className="text-center max-w-sm">
            <div className="text-5xl mb-4 animate-pulse">⏳</div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">{t('bstatus_confirming')}</h1>
            <p className="text-sm text-gray-500 mb-1">{t('bstatus_wait1')}</p>
            <p className="text-sm text-gray-400">{t('bstatus_wait2')}</p>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'paid') {
    return (
      <div className="min-h-screen bg-gray-50">
        <BackHeader />
        <div className="flex flex-col items-center justify-center px-4 py-24">
          <div className="text-center max-w-sm">
            <div className="text-5xl mb-4">✅</div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">{t('bstatus_paid_title')}</h1>
            <p className="text-sm text-gray-500 mb-6">{t('bstatus_paid_sub')}</p>
            <button
              onClick={() => router.push('/dashboard')}
              className="bg-gray-900 text-white px-6 py-3 rounded-xl font-semibold text-sm hover:bg-gray-700 transition"
            >
              {t('bstatus_paid_btn')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'cancelled') {
    return (
      <div className="min-h-screen bg-gray-50">
        <BackHeader />
        <div className="flex flex-col items-center justify-center px-4 py-24">
          <div className="text-center max-w-sm">
            <div className="text-5xl mb-4">❌</div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">{t('bstatus_cancelled_title')}</h1>
            <p className="text-sm text-gray-500 mb-6">{t('bstatus_cancelled_sub')}</p>
            <button
              onClick={() => router.push('/dashboard')}
              className="bg-gray-900 text-white px-6 py-3 rounded-xl font-semibold text-sm hover:bg-gray-700 transition"
            >
              {t('bstatus_cancelled_btn')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <BackHeader />
      <div className="flex flex-col items-center justify-center px-4 py-24">
        <div className="text-center max-w-sm">
          <div className="text-5xl mb-4">🕐</div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">{t('bstatus_delayed_title')}</h1>
          <p className="text-sm text-gray-500 mb-6">{t('bstatus_delayed_sub')}</p>
          <button
            onClick={() => router.push('/dashboard')}
            className="bg-gray-900 text-white px-6 py-3 rounded-xl font-semibold text-sm hover:bg-gray-700 transition"
          >
            {t('bstatus_delayed_btn')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BookingStatusPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-slate-200 border-t-[#0E9E7A] animate-spin" />
      </div>
    }>
      <BookingStatusInner />
    </Suspense>
  );
}
