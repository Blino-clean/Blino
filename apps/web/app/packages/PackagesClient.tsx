'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';
import { useSettings } from '../../lib/useSettings';

interface PackageDef {
  id: string;
  name: string;
  cleanings: number;
  total_price: number;
  price_each: number;
  saving: number;
}

interface MyPackage {
  package_id: string;
  package_name: string;
  total_cleanings: number;
  used_cleanings: number;
  remaining: number;
  price_each: number;
  total_paid: number;
  status: string;
  purchased_at: string;
  remaining_value: number;
  hours_per_cleaning?: number;
}

interface Props {
  userId: string;
  packageDefs: PackageDef[];
  myPackages: MyPackage[];
}

const TEST_MODE = true;

export default function PackagesClient({ userId, packageDefs, myPackages }: Props) {
  const { t, lang } = useLang();
  const router = useRouter();

  const pkgName = (cleanings: number) =>
    t('pkg_name').replace('{n}', String(cleanings));
  const [buying, setBuying] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localPackages, setLocalPackages] = useState<MyPackage[]>(myPackages);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { rate, disc5, disc10, disc20 } = useSettings();
  const [count, setCount] = useState(10);
  const [hours, setHours] = useState(2);
  const discount = count >= 20 ? disc20 : count >= 10 ? disc10 : count >= 5 ? disc5 : 0;
  const base = hours * rate;
  const each = Math.round(base * (1 - discount) * 100) / 100;
  const total = Math.round(each * count * 100) / 100;
  const saving = Math.round((base * count - total) * 100) / 100;

  const handleBuyCustom = async () => {
    setConfirming(false);
    setBuying('custom');
    setError(null);
    setSuccess(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('buy_package', { p_cleanings: count, p_hours: hours });
      if (rpcErr) throw rpcErr;
      setLocalPackages(prev => [{
        package_id: data.id, package_name: `Pakiet ${count} × ${hours} h`,
        total_cleanings: count, used_cleanings: 0, remaining: count,
        price_each: data.price_each, total_paid: data.total, status: 'active',
        purchased_at: new Date().toISOString(),
        remaining_value: count * data.price_each, hours_per_cleaning: hours,
      }, ...prev]);
      setSuccess(`✅ Pakiet ${count} × ${hours} h — ${count} ${t('cleanings_available')}`);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBuying(null);
    }
  };

  const activePackages = localPackages.filter(p => p.status === 'active');
  const totalRemaining = activePackages.reduce((sum, p) => sum + p.remaining, 0);
  const localeMap: Record<string, string> = {
    pl: 'pl-PL', en: 'en-GB', uk: 'uk-UA', ru: 'ru-RU',
    de: 'de-DE', es: 'es-ES', fr: 'fr-FR',
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      <div className="bg-white border-b px-4 py-4 flex items-center gap-3">
        <button onClick={() => router.push('/dashboard')} className="text-slate-400 hover:text-slate-600 text-xl flex-shrink-0">←</button>
        <div className="flex-1">
          <h1 className="text-xl font-bold text-gray-900">{t('packages_title')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{t('packages_subtitle')}</p>
        </div>
        <LangSwitcher />
      </div>

      <div className="max-w-lg mx-auto px-4 pt-5 space-y-5">

        {TEST_MODE && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
            <span className="text-lg">🧪</span>
            <div>
              <p className="text-sm font-semibold text-amber-800">{t('test_mode_title')}</p>
              <p className="text-xs text-amber-700">{t('test_mode_desc')}</p>
            </div>
          </div>
        )}

        {totalRemaining > 0 && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-800">{t('your_balance')}</p>
                <p className="text-3xl font-bold text-green-700 mt-0.5">{totalRemaining}</p>
                <p className="text-xs text-green-600">{t('cleanings_available')}</p>
              </div>
              <div className="text-4xl">🌿</div>
            </div>
            {activePackages.map(pkg => (
              <div key={pkg.package_id} className="mt-3">
                <div className="flex justify-between text-xs text-green-700 mb-1">
                  <span>{pkg.total_cleanings} × {pkg.hours_per_cleaning ?? 3} h</span>
                  <span>{pkg.remaining} / {pkg.total_cleanings}</span>
                </div>
                <div className="h-2 bg-green-200 rounded-full overflow-hidden">
                  <div className="h-full bg-green-500 rounded-full transition-all"
                    style={{ width: `${(pkg.remaining / pkg.total_cleanings) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {success && <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-800">{success}</div>}
        {error && <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800">{error}</div>}

        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
            {t('available_packages')}
          </h2>
          <div className="bg-white rounded-2xl border-2 border-[#0E9E7A] p-5 space-y-5">
            <div>
              <div className="flex justify-between items-baseline">
                <label className="text-sm font-semibold text-gray-800">Liczba sprzątań</label>
                <span className="text-2xl font-bold text-gray-900">{count}</span>
              </div>
              <input type="range" min={5} max={30} step={1} value={count}
                onChange={e => setCount(Number(e.target.value))} className="w-full accent-[#0E9E7A] mt-2" />
              <div className="flex justify-between text-xs text-gray-400"><span>5</span><span>30</span></div>
            </div>
            <div>
              <div className="flex justify-between items-baseline">
                <label className="text-sm font-semibold text-gray-800">Długość jednego sprzątania</label>
                <span className="text-2xl font-bold text-gray-900">{hours} h</span>
              </div>
              <input type="range" min={1} max={8} step={1} value={hours}
                onChange={e => setHours(Number(e.target.value))} className="w-full accent-[#0E9E7A] mt-2" />
              <div className="flex justify-between text-xs text-gray-400"><span>1 h</span><span>8 h</span></div>
            </div>
            <div className="bg-gray-50 rounded-xl p-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Jedno sprzątanie</span><span className="font-semibold text-gray-900">{each.toFixed(2)} zł</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Rabat za ilość</span><span className="font-semibold text-green-600">{Math.round(discount * 100)}%</span></div>
              {saving > 0 && <div className="flex justify-between"><span className="text-gray-500">Oszczędzasz</span><span className="font-semibold text-green-600">{saving.toFixed(2)} zł</span></div>}
              <div className="flex justify-between pt-2 border-t border-gray-200"><span className="font-semibold text-gray-800">Razem</span><span className="text-xl font-bold text-gray-900">{total.toFixed(2)} zł</span></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">🧹 {count} × {hours} h</span>
              <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">📅 {t('no_expiry')}</span>
              <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">🎁 {t('free_replace')}</span>
            </div>
            <p className="text-xs text-gray-400">Pakiet możesz wykorzystać na zamówienie trwające dokładnie {hours} {hours === 1 ? 'godzinę' : 'godz.'}</p>
            {confirming ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
                <p className="text-sm text-amber-900 font-medium">Czy na pewno kupić pakiet {count} × {hours} h za {total.toFixed(2)} zł?</p>
                <div className="flex gap-2">
                  <button onClick={() => setConfirming(false)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-300 text-gray-700 bg-white">Anuluj</button>
                  <button onClick={handleBuyCustom} disabled={buying === 'custom'}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-[#0E9E7A] text-white disabled:opacity-50">
                    {buying === 'custom' ? '⏳' : 'Tak, kupuję'}
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirming(true)} disabled={buying === 'custom'}
                className="w-full py-3 rounded-xl font-semibold text-sm bg-[#0E9E7A] text-white hover:bg-[#0c8a6a] active:scale-95 disabled:opacity-50">
                {TEST_MODE ? `${t('activate_test')} — ${total.toFixed(2)} zł` : `${t('buy_package')} — ${total.toFixed(2)} zł`}
              </button>
            )}
          </div>
        </div>

        {localPackages.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">{t('package_history')}</h2>
            <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
              {localPackages.map(pkg => (
                <div key={pkg.package_id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{pkg.total_cleanings} × {pkg.hours_per_cleaning ?? 3} h</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {new Date(pkg.purchased_at).toLocaleDateString(localeMap[lang] ?? 'pl-PL')} · {pkg.price_each} {t('pkg_per_cleaning')}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    pkg.status === 'active' ? 'bg-green-100 text-green-700'
                    : pkg.status === 'exhausted' ? 'bg-gray-100 text-gray-500'
                    : 'bg-red-100 text-red-600'}`}>
                    {pkg.status === 'active' ? `${pkg.remaining} ${t('pkg_remaining')}`
                      : pkg.status === 'exhausted' ? t('pkg_exhausted')
                      : t('pkg_cancelled')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-[#EDF6FF] border border-[#c8e6f5] rounded-xl p-4 text-xs text-[#13274F] space-y-1">
          <p className="font-semibold text-[#13274F]">{t('policy_title')}</p>
          <p>• {t('policy_no_expiry')}</p>
          <p>• {t('policy_no_refund')}</p>
          <p>• {t('policy_combine')}</p>
          <p>• {t('policy_fixed')}</p>
        </div>

      </div>
    </div>
  );
}
