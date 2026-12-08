'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';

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
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localPackages, setLocalPackages] = useState<MyPackage[]>(myPackages);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const handleBuy = async (pkg: PackageDef) => {
    setBuying(pkg.id);
    setError(null);
    setSuccess(null);
    try {
      const { data, error: insertErr } = await supabase
        .from('client_packages')
        .insert({
          client_id: userId, package_def_id: pkg.id,
          total_cleanings: pkg.cleanings, used_cleanings: 0,
          price_each: pkg.price_each, total_paid: pkg.total_price,
          status: 'active', notes: '[TEST MODE] zakup bez platnosci',
        })
        .select().single();
      if (insertErr) throw insertErr;
      setLocalPackages(prev => [{
        package_id: data.id, package_name: pkg.name,
        total_cleanings: pkg.cleanings, used_cleanings: 0,
        remaining: pkg.cleanings, price_each: pkg.price_each,
        total_paid: pkg.total_price, status: 'active',
        purchased_at: data.purchased_at,
        remaining_value: pkg.cleanings * pkg.price_each,
      }, ...prev]);
      setSuccess(`✅ ${pkgName(pkg.cleanings)} — ${pkg.cleanings} ${t('cleanings_available')}`);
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
                  <span>{pkgName(pkg.total_cleanings)}</span>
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
          <div className="space-y-3">
            {packageDefs.map((pkg, i) => {
              const isPopular = i === 1;
              const isBest = i === 2;
              return (
                <div key={pkg.id} className={`bg-white rounded-2xl border-2 p-5 relative overflow-hidden transition-shadow hover:shadow-md ${
                  isPopular ? 'border-[#0E9E7A]' : isBest ? 'border-purple-400' : 'border-gray-200'}`}>
                  {isPopular && <div className="absolute top-0 right-0 bg-[#0E9E7A] text-white text-xs font-bold px-3 py-1 rounded-bl-xl">{t('most_popular')}</div>}
                  {isBest && <div className="absolute top-0 right-0 bg-purple-500 text-white text-xs font-bold px-3 py-1 rounded-bl-xl">{t('best_price')}</div>}
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-lg font-bold text-gray-900">{pkgName(pkg.cleanings)}</p>
                      <p className="text-sm text-gray-500 mt-0.5">{pkg.price_each} {t('per_cleaning')}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-gray-900">{pkg.total_price} zł</p>
                      <p className="text-xs text-green-600 font-medium">{t('you_save')} {pkg.saving} zł</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">🧹 {pkg.cleanings}x</span>
                    <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">📅 {t('no_expiry')}</span>
                    <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">🎁 {t('free_replace')}</span>
                  </div>
                  <button onClick={() => handleBuy(pkg)} disabled={buying === pkg.id}
                    className={`mt-4 w-full py-3 rounded-xl font-semibold text-sm transition-all ${
                      isPopular ? 'bg-[#0E9E7A] text-white hover:bg-[#0E9E7A] active:scale-95'
                      : isBest ? 'bg-purple-500 text-white hover:bg-purple-600 active:scale-95'
                      : 'bg-gray-900 text-white hover:bg-gray-700 active:scale-95'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}>
                    {buying === pkg.id ? (
                      <span className="flex items-center justify-center gap-2"><span className="animate-spin">⏳</span> {t('activating')}</span>
                    ) : TEST_MODE ? `${t('activate_test')} — ${pkg.total_price} zł`
                      : `${t('buy_package')} — ${pkg.total_price} zł`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {localPackages.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">{t('package_history')}</h2>
            <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
              {localPackages.map(pkg => (
                <div key={pkg.package_id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{pkgName(pkg.total_cleanings)}</p>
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
