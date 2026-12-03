'use client';

import { useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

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

// TEST MODE — symuluje zakup bez płatności
const TEST_MODE = true;

export default function PackagesClient({ userId, packageDefs, myPackages }: Props) {
  const [buying, setBuying] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localPackages, setLocalPackages] = useState<MyPackage[]>(myPackages);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const handleBuy = async (pkg: PackageDef) => {
    if (!TEST_MODE) {
      setError('Płatności będą dostępne po uruchomieniu. Skontaktuj się z nami.');
      return;
    }

    setBuying(pkg.id);
    setError(null);
    setSuccess(null);

    try {
      // TEST MODE: bezpośredni INSERT do client_packages
      const { data, error: insertErr } = await supabase
        .from('client_packages')
        .insert({
          client_id:       userId,
          package_def_id:  pkg.id,
          total_cleanings: pkg.cleanings,
          used_cleanings:  0,
          price_each:      pkg.price_each,
          total_paid:      pkg.total_price,
          status:          'active',
          notes:           '[TEST MODE] zakup bez płatności',
        })
        .select()
        .single();

      if (insertErr) throw insertErr;

      // Dodaj do lokalnej listy
      const newPkg: MyPackage = {
        package_id:      data.id,
        package_name:    pkg.name,
        total_cleanings: pkg.cleanings,
        used_cleanings:  0,
        remaining:       pkg.cleanings,
        price_each:      pkg.price_each,
        total_paid:      pkg.total_price,
        status:          'active',
        purchased_at:    data.purchased_at,
        remaining_value: pkg.cleanings * pkg.price_each,
      };
      setLocalPackages(prev => [newPkg, ...prev]);
      setSuccess(`✅ Pakiet "${pkg.name}" aktywowany! Masz ${pkg.cleanings} sprzątań do wykorzystania.`);
    } catch (e: any) {
      setError(`Błąd: ${e.message}`);
    } finally {
      setBuying(null);
    }
  };

  const activePackages = localPackages.filter(p => p.status === 'active');
  const totalRemaining = activePackages.reduce((sum, p) => sum + p.remaining, 0);

  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      {/* Header */}
      <div className="bg-white border-b px-4 py-4">
        <h1 className="text-xl font-bold text-gray-900">Pakiety sprzątań</h1>
        <p className="text-sm text-gray-500 mt-0.5">Kup z góry i oszczędź</p>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-5 space-y-5">

        {/* TEST MODE banner */}
        {TEST_MODE && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
            <span className="text-lg">🧪</span>
            <div>
              <p className="text-sm font-semibold text-amber-800">Tryb testowy</p>
              <p className="text-xs text-amber-700">Zakupy aktywowane natychmiast bez płatności. Płatności dostępne po uruchomieniu.</p>
            </div>
          </div>
        )}

        {/* Aktywne saldo */}
        {totalRemaining > 0 && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-800">Twoje saldo</p>
                <p className="text-3xl font-bold text-green-700 mt-0.5">{totalRemaining}</p>
                <p className="text-xs text-green-600">sprzątań do wykorzystania</p>
              </div>
              <div className="text-4xl">🌿</div>
            </div>
            {/* Pasek postępu dla każdego pakietu */}
            {activePackages.map(pkg => (
              <div key={pkg.package_id} className="mt-3">
                <div className="flex justify-between text-xs text-green-700 mb-1">
                  <span>{pkg.package_name}</span>
                  <span>{pkg.remaining} / {pkg.total_cleanings}</span>
                </div>
                <div className="h-2 bg-green-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-500 rounded-full transition-all"
                    style={{ width: `${(pkg.remaining / pkg.total_cleanings) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Komunikaty */}
        {success && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-800">
            {success}
          </div>
        )}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Karty pakietów */}
        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
            Dostępne pakiety
          </h2>
          <div className="space-y-3">
            {packageDefs.map((pkg, i) => {
              const isPopular = i === 1; // Pakiet 10 = najpopularniejszy
              const isBest = i === 2;    // Pakiet 20 = najlepsza cena

              return (
                <div
                  key={pkg.id}
                  className={`bg-white rounded-2xl border-2 p-5 relative overflow-hidden transition-shadow hover:shadow-md ${
                    isPopular ? 'border-blue-400' : isBest ? 'border-purple-400' : 'border-gray-200'
                  }`}
                >
                  {/* Etykieta */}
                  {isPopular && (
                    <div className="absolute top-0 right-0 bg-blue-500 text-white text-xs font-bold px-3 py-1 rounded-bl-xl">
                      Najpopularniejszy
                    </div>
                  )}
                  {isBest && (
                    <div className="absolute top-0 right-0 bg-purple-500 text-white text-xs font-bold px-3 py-1 rounded-bl-xl">
                      Najlepsza cena
                    </div>
                  )}

                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-lg font-bold text-gray-900">{pkg.name}</p>
                      <p className="text-sm text-gray-500 mt-0.5">
                        {pkg.price_each} zł / sprzątanie
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-gray-900">{pkg.total_price} zł</p>
                      <p className="text-xs text-green-600 font-medium">
                        Oszczędzasz {pkg.saving} zł
                      </p>
                    </div>
                  </div>

                  {/* Szczegóły */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">
                      🧹 {pkg.cleanings} sprzątań
                    </span>
                    <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">
                      📅 Bez terminu ważności
                    </span>
                    <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">
                      🎁 Zamiast zwrotu — darmowe sprzątanie
                    </span>
                  </div>

                  <button
                    onClick={() => handleBuy(pkg)}
                    disabled={buying === pkg.id}
                    className={`mt-4 w-full py-3 rounded-xl font-semibold text-sm transition-all ${
                      isPopular
                        ? 'bg-blue-500 text-white hover:bg-blue-600 active:scale-95'
                        : isBest
                        ? 'bg-purple-500 text-white hover:bg-purple-600 active:scale-95'
                        : 'bg-gray-900 text-white hover:bg-gray-700 active:scale-95'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {buying === pkg.id ? (
                      <span className="flex items-center justify-center gap-2">
                        <span className="animate-spin">⏳</span> Aktywuję...
                      </span>
                    ) : TEST_MODE ? (
                      `Aktywuj testowo — ${pkg.total_price} zł`
                    ) : (
                      `Kup pakiet — ${pkg.total_price} zł`
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Historia pakietów */}
        {localPackages.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
              Historia pakietów
            </h2>
            <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
              {localPackages.map(pkg => (
                <div key={pkg.package_id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{pkg.package_name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {new Date(pkg.purchased_at).toLocaleDateString('pl-PL')} · {pkg.price_each} zł/szt.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      pkg.status === 'active'
                        ? 'bg-green-100 text-green-700'
                        : pkg.status === 'exhausted'
                        ? 'bg-gray-100 text-gray-500'
                        : 'bg-red-100 text-red-600'
                    }`}>
                      {pkg.status === 'active' ? `${pkg.remaining} pozostało` : pkg.status === 'exhausted' ? 'Wyczerpany' : 'Anulowany'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Info o polityce */}
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-xs text-blue-700 space-y-1">
          <p className="font-semibold text-blue-800">Zasady pakietów</p>
          <p>• Sprzątania nie wygasają — możesz je wykorzystać w dowolnym czasie</p>
          <p>• Brak zwrotów pieniężnych — zamiast tego oferujemy darmowe sprzątanie</p>
          <p>• Pakiety można łączyć — system automatycznie rozlicza najstarszy pakiet</p>
          <p>• Stała cena przez cały czas trwania pakietu</p>
        </div>

      </div>
    </div>
  );
}
