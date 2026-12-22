'use client';
/** Powrót z Przelewy24: czeka, aż powiadomienie o płatności dotrze do bazy. */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseClient } from '../../../lib/supabase-client';
import { useLang } from '../../../lib/useLang';

type State = 'loading' | 'paid' | 'cancelled' | 'delayed';
const ICON: Record<State, string> = { loading: '⏳', paid: '✅', cancelled: '❌', delayed: '🕐' };

export default function BookingStatusPage() {
  const { t } = useLang();
  const router = useRouter();
  const [state, setState] = useState<State>('loading');

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) { setState('cancelled'); return; }
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      attempts++;
      const { data } = await getSupabaseClient().from('bookings').select('status').eq('id', id).maybeSingle();
      if (data?.status === 'cancelled') setState('cancelled');
      else if (data && data.status !== 'pending_payment') setState('paid');
      else if (attempts >= 15) setState('delayed');
      else timer = setTimeout(check, 2000);
    };
    check();
    return () => clearTimeout(timer);
  }, []);

  const text = {
    loading:   [t('bstatus_confirming'), t('bstatus_wait1'), ''],
    paid:      [t('bstatus_paid_title'), t('bstatus_paid_sub'), t('bstatus_paid_btn')],
    cancelled: [t('bstatus_cancelled_title'), t('bstatus_cancelled_sub'), t('bstatus_cancelled_btn')],
    delayed:   [t('bstatus_delayed_title'), t('bstatus_delayed_sub'), t('bstatus_delayed_btn')],
  }[state];

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="text-center max-w-sm">
        <div className={`text-5xl mb-4 ${state === 'loading' ? 'animate-pulse' : ''}`}>{ICON[state]}</div>
        <h1 className="text-xl font-bold text-slate-900 mb-2">{text[0]}</h1>
        <p className="text-sm text-slate-500 mb-6">{text[1]}</p>
        {text[2] && <button onClick={() => router.push('/dashboard')} className="btn-primary">{text[2]}</button>}
      </div>
    </div>
  );
}
