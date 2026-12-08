// @ts-nocheck
'use client';
/**
 * /pay/[token]
 * Publiczna strona potwierdzenia płatności — nie wymaga logowania.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useLang } from '../../../lib/useLang';
import { LangSwitcher } from '../../../components/LangSwitcher';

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

const localeMap: Record<string, string> = {
  pl: 'pl-PL', en: 'en-GB', uk: 'uk-UA', ru: 'ru-RU',
  de: 'de-DE', es: 'es-ES', fr: 'fr-FR',
};

export default function PayTokenPage() {
  const { t, lang } = useLang();
  const { token } = useParams<{ token: string }>();
  const [state, setState]       = useState<State>('loading');
  const [info, setInfo]         = useState<TokenInfo | null>(null);
  const [bookingId, setBookingId] = useState('');

  function getServiceLabel(type: string) {
    const map: Record<string, keyof ReturnType<typeof t extends (k: any) => any ? never : any>> = {
      standard:    'book_service_standard_label',
      deep:        'book_service_deep_label',
      airbnb:      'book_service_airbnb_label',
      move_in_out: 'book_service_move_label',
    };
    return t(map[type] as any) ?? type;
  }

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

        setInfo({ amount: row.amount, expires_at: row.expires_at, booking: row.booking });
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
      if (!res.ok) {
        if (res.status === 409) { setState('used'); return; }
        if (res.status === 410) { setState('expired'); return; }
        setState('error'); return;
      }
      const json = await res.json();
      setBookingId(json.bookingId ?? '');
      setState('done');
    } catch {
      setState('error');
    }
  }

  if (state === 'loading') return <Shell><Spinner /></Shell>;

  if (state === 'used') return (
    <Shell t={t}>
      <Icon>✅</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">{t('pay_already_confirmed')}</h2>
      <p className="text-sm text-slate-500">{t('pay_already_sub')}</p>
    </Shell>
  );

  if (state === 'expired') return (
    <Shell t={t}>
      <Icon>⏰</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">{t('pay_expired_title')}</h2>
      <p className="text-sm text-slate-500">{t('pay_expired_sub')}</p>
      <a href="mailto:kontakt@blino.pl" className="btn-primary mt-4 inline-block text-sm">{t('pay_contact')}</a>
    </Shell>
  );

  if (state === 'error') return (
    <Shell t={t}>
      <Icon>❌</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">{t('pay_invalid_title')}</h2>
      <p className="text-sm text-slate-500">{t('pay_invalid_sub')}</p>
    </Shell>
  );

  if (state === 'done') return (
    <Shell t={t}>
      <Icon>🎉</Icon>
      <h2 className="text-xl font-bold text-slate-800 mb-2">{t('pay_thanks_title')}</h2>
      <p className="text-sm text-slate-500 mb-4">{t('pay_thanks_sub')}</p>
      <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-800">
        {t('pay_cleaner_msg')}
      </div>
    </Shell>
  );

  const b = info!.booking;
  const locale = localeMap[lang] ?? 'pl-PL';
  const date = b?.scheduled_date
    ? new Date(b.scheduled_date).toLocaleDateString(locale, {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      })
    : '—';

  const expiresIn = Math.round(
    (new Date(info!.expires_at).getTime() - Date.now()) / 1000 / 60 / 60
  );

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full overflow-hidden">

        <div className="bg-[#13274F] p-4 text-white">
          <div className="flex items-center justify-between mb-3">
            <a href="/dashboard" className="text-white/60 hover:text-white text-xl leading-none">←</a>
            <LangSwitcher />
          </div>
          <div className="text-center">
            <div className="text-4xl mb-2">🧹</div>
            <h1 className="text-xl font-bold">{t('pay_header')}</h1>
            {b?.client?.full_name && (
              <p className="text-white/70 text-sm mt-1">{t('pay_hi')} {b.client.full_name.split(' ')[0]}!</p>
            )}
          </div>
        </div>

        <div className="p-6 space-y-3 border-b border-slate-100">
          <SummaryRow label={t('pay_service_label')}
            value={getServiceLabel(b?.service_type)} />
          <SummaryRow label={t('pay_date_label')}
            value={`${date}${b?.scheduled_time ? ` · ${b.scheduled_time}` : ''}`} />
          <SummaryRow label={t('pay_duration_label')}
            value={b?.duration_hours ? `${b.duration_hours} ${t('pay_hours')}` : '—'} />
          {b?.address_snapshot?.street && (
            <SummaryRow label={t('pay_address_label')}
              value={`${b.address_snapshot.street}, ${b.address_snapshot.city}`} />
          )}
        </div>

        <div className="px-6 py-5 flex items-center justify-between bg-slate-50 border-b border-slate-100">
          <span className="font-semibold text-slate-700 text-sm">{t('pay_total')}</span>
          <span className="text-3xl font-black text-[#13274F]">
            {Number(info!.amount).toFixed(2)} zł
          </span>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-[#EDF6FF] border border-[#c8e6f5] rounded-xl p-4 text-sm text-[#13274F]">
            <p className="font-semibold mb-1">{t('pay_how_title')}</p>
            <p>{t('pay_how_desc')}</p>
          </div>

          <button
            onClick={handleConfirm}
            disabled={state === 'confirming'}
            className="btn-primary w-full disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {state === 'confirming' ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                {t('pay_confirming')}
              </>
            ) : (
              t('pay_confirm_btn')
            )}
          </button>

          <p className="text-xs text-center text-slate-400">
            {t('pay_link_valid')} {expiresIn}{t('pay_link_hours')}
          </p>
        </div>
      </div>
    </div>
  );
}

function Shell({ children, t }: { children: React.ReactNode; t?: any }) {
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
  return <div className="w-10 h-10 rounded-full border-4 border-slate-200 border-t-[#0E9E7A] animate-spin mx-auto" />;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500 flex-shrink-0">{label}</span>
      <span className="font-medium text-slate-800 text-right ml-4">{value}</span>
    </div>
  );
}
