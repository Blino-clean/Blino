'use client';
/**
 * /booking/pay/[id]
 * Generuje token płatniczy i pokazuje link do skopiowania/wysłania.
 */
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getSupabaseClient } from '../../../../lib/supabase-client';
import Link from 'next/link';
import { useLang } from '../../../../lib/useLang';
import { LOCALES } from '../../../../lib/i18n';
import { LangSwitcher } from '../../../../components/LangSwitcher';
import { useSettings } from '../../../../lib/useSettings';

export default function PayBookingPage() {
  const { t, lang } = useLang();
  const { id: bookingId } = useParams<{ id: string }>();
  const router   = useRouter();
  const supabase = getSupabaseClient();
  const { testPayments } = useSettings();

  const [booking,          setBooking]          = useState<any>(null);
  const [loading,          setLoading]          = useState(true);
  const [paymentUrl,       setPaymentUrl]       = useState('');
  const [generating,       setGenerating]       = useState(false);
  const [copied,           setCopied]           = useState(false);
  const [error,            setError]            = useState('');
  const [packageBalance,   setPackageBalance]   = useState(0);
  const [usingPackage,     setUsingPackage]     = useState(false);
  const [packageSuccess,   setPackageSuccess]   = useState(false);
  const [packageUsed,      setPackageUsed]      = useState(false);
  const [surchargeMsg,     setSurchargeMsg]     = useState('');
  const [autoDone,         setAutoDone]         = useState(false);

  function getServiceLabel(type: string) {
    const map: Record<string, string> = {
      standard:    t('book_service_standard_label'),
      deep:        t('book_service_deep_label'),
      airbnb:      t('book_service_airbnb_label'),
      move_in_out: t('book_service_move_label'),
    };
    return map[type] ?? type;
  }

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { router.push('/login'); return; }

      const { data: b } = await supabase
        .from('bookings')
        .select('id, service_type, scheduled_date, scheduled_time, duration_hours, total_price, status, address_snapshot, created_at, notes')
        .eq('id', bookingId)
        .eq('client_id', data.user.id)
        .single();

      if (!b) { router.push('/dashboard'); return; }
      if (b.status !== 'pending_payment') { router.push('/dashboard'); return; }
      setBooking(b);

      const { data: pkgs } = await supabase
        .from('v_client_package_summary')
        .select('remaining, hours_per_cleaning')
        .eq('client_id', data.user.id)
        .eq('status', 'active')
        .eq('hours_per_cleaning', b.duration_hours);

      setPackageUsed(String(b.notes ?? '').includes('[pakiet:'));
      const total = (pkgs ?? []).reduce((s: number, p: any) => s + (p.remaining ?? 0), 0);
      setPackageBalance(total);

      setLoading(false);
      generateToken(b.id);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  useEffect(() => {
    if (autoDone || !booking || packageBalance <= 0 || packageUsed) return;
    if (new URLSearchParams(window.location.search).get('auto') !== '1') return;
    setAutoDone(true);
    handleUsePackage();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking, packageBalance, packageUsed, autoDone]);

  async function generateToken(id: string) {
    setGenerating(true);
    setError('');
    const res = await fetch('/api/payment/create-token', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ bookingId: id }),
    });
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? t('bpay_err_gen')); setGenerating(false); return; }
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

      const { data, error: rpcErr } = await supabase.rpc('use_package_cleaning', {
        p_client_id:  userId,
        p_booking_id: booking.id,
      });

      if (rpcErr) throw rpcErr;

      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.ok) throw new Error('Brak dostępnych sprzątań w pakiecie');

      setPackageBalance(result.remaining ?? 0);

      if (Number(result.surcharge) > 0) {
        // Zamówienie na dziś: sprzątanie zeszło z pakietu, zostaje dopłata do zapłaty osobno
        setPackageUsed(true);
        setBooking((b: any) => ({ ...b, total_price: Number(result.surcharge) }));
        setSurchargeMsg(`Sprzątanie pobrano z pakietu. Pozostaje dopłata (zamówienie na dziś / środki czystości): ${Number(result.surcharge).toFixed(2)} zł.`);
        generateToken(booking.id);
        return;
      }

      setPackageSuccess(true);

      try {
        await fetch('/api/booking/assign', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ bookingId: booking.id }),
        });
      } catch {}

      setTimeout(() => router.push('/dashboard'), 2500);
    } catch (e: any) {
      setError(`Błąd: ${e.message}`);
    } finally {
      setUsingPackage(false);
    }
  }

  async function payOnline() {
    setGenerating(true);
    setError('');
    const res = await fetch('/api/payment/create', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingId }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (res?.ok && json?.redirectUrl) { window.location.href = json.redirectUrl; return; }
    setError('Płatność jest chwilowo niedostępna. Spróbuj za kilka minut albo napisz na kontakt@blino.pl.');
    setGenerating(false);
  }

  function copyLink() {
    navigator.clipboard.writeText(paymentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-4 border-slate-200 border-t-[#0E9E7A] animate-spin" />
    </div>
  );

  if (packageSuccess) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full p-8 text-center">
        <div className="text-5xl mb-4">🎉</div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">{t('bpay_pkg_success_title')}</h2>
        <p className="text-slate-500 text-sm mb-2">{t('bpay_pkg_success_sub')}</p>
        {packageBalance > 0 && (
          <p className="text-sm text-green-600 font-medium">
            {t('bpay_pkg_left')} {packageBalance} {t('bpay_pkg_cleanings_unit')}
          </p>
        )}
        <p className="text-xs text-slate-400 mt-4">{t('bpay_redirecting')}</p>
      </div>
    </div>
  );

  const locale = LOCALES[lang] ?? 'pl-PL';
  const date = new Date(booking.scheduled_date).toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full overflow-hidden">

        <div className="bg-[#13274F] p-4 text-white">
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => router.push('/dashboard')} className="text-white/60 hover:text-white text-xl leading-none">←</button>
            <LangSwitcher />
          </div>
          <div className="text-center">
            <div className="text-4xl mb-2">💳</div>
            <h1 className="text-xl font-bold">{t('bpay_header')}</h1>
            <p className="text-white/70 text-sm mt-1">{t('bpay_header_sub')}</p>
          </div>
        </div>

        <div className="p-6 space-y-3 border-b border-slate-100">
          <Row label={t('bpay_service')}  value={getServiceLabel(booking.service_type)} />
          <Row label={t('bpay_date')}    value={`${date} · ${booking.scheduled_time}`} />
          <Row label={t('bpay_duration')}    value={`${booking.duration_hours} ${t('bpay_hours')}`} />
          {booking.address_snapshot?.street && (
            <Row label={t('bpay_address')} value={`${booking.address_snapshot.street}, ${booking.address_snapshot.city}`} />
          )}
        </div>

        <div className="px-6 py-4 flex items-center justify-between bg-slate-50 border-b border-slate-100">
          <span className="font-semibold text-slate-700">{t('bpay_total')}</span>
          <span className="text-2xl font-black text-[#0E9E7A]">
            {booking.total_price.toFixed(2)} zł
          </span>
        </div>

        <div className="p-6 space-y-4">

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{error}</div>
          )}

          {surchargeMsg && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">{surchargeMsg}</div>
          )}

          {packageBalance > 0 && !packageUsed && (
            <div className="bg-green-50 border-2 border-green-300 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🌿</span>
                <div>
                  <p className="text-sm font-bold text-green-900">{t('bpay_pkg_title')}</p>
                  <p className="text-xs text-green-700">
                    {t('bpay_pkg_remaining')} {packageBalance} {t('bpay_pkg_cleanings')}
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
                    <span className="animate-spin">⏳</span> {t('bpay_pkg_processing')}
                  </span>
                ) : (
                  t('bpay_pkg_use')
                )}
              </button>
            </div>
          )}

          {packageBalance > 0 && !packageUsed && (
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-xs text-slate-400">{t('bpay_or_pay')}</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
          )}

          {generating ? (
            <div className="flex items-center justify-center gap-3 py-4">
              <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#0E9E7A] animate-spin" />
              <span className="text-sm text-slate-500">{t('bpay_generating')}</span>
            </div>
          ) : !testPayments ? (
            <button onClick={payOnline} className="w-full py-3 bg-[#0E9E7A] text-white font-bold rounded-xl text-sm hover:bg-[#0c8a6a] transition-colors">
              {t('pay_now')}
            </button>
          ) : paymentUrl ? (
            <>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-sm font-bold text-slate-900">{t('bpay_link_title')}</p>
                <p className="text-xs text-slate-500">{t('bpay_link_sub')}</p>

                <a
                  href={paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-center py-3 bg-[#0E9E7A] text-white font-bold rounded-xl text-sm hover:bg-[#0c8a6a] transition-colors"
                >
                  {t('bpay_open_link')}
                </a>

                <button
                  onClick={copyLink}
                  className="block w-full text-center py-2.5 border border-slate-300 text-slate-600 font-semibold rounded-xl text-sm hover:bg-slate-100 transition-colors"
                >
                  {copied ? t('bpay_copied') : t('bpay_copy_link')}
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-500 text-center">
                {t('bpay_link_info')}
              </div>

              <button
                onClick={() => generateToken(booking.id)}
                className="w-full text-xs text-slate-400 hover:text-slate-600 py-1"
              >
                {t('bpay_new_link')}
              </button>
            </>
          ) : null}

          <Link href="/dashboard" className="block text-center text-sm text-slate-400 hover:text-slate-600 py-1">
            {t('bpay_back')}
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
