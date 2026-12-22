import { createSupabaseServer, getUser } from '../../lib/supabase-server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

export default async function CleanersPage() {
  const { user, profile } = await getUser();
  if (!user) redirect('/login');
  if (profile?.role !== 'client') redirect('/');

  const supabase = createSupabaseServer();

  // Oceny i liczby pochodzą z widoku (tylko prawdziwe opinie); bez opinii na końcu
  const { data } = await supabase.from('public_cleaners')
    .select('id, full_name, avatar_url, bio, city, districts, rating, reviews_count').order('full_name');
  const cleaners = (data ?? [])
    .map(c => ({ ...c, count: c.reviews_count ?? 0, avg: Number(c.rating ?? 0) }))
    .sort((a, b) => (b.count ? b.avg : 0) - (a.count ? a.avg : 0));

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/dashboard" className="text-slate-400 hover:text-slate-600 text-lg">←</Link>
          <h1 className="font-bold text-slate-800">Nasze sprzątaczki</h1>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-6">
        <p className="text-sm text-slate-500 mb-5">
          Poznaj nasz zespół. Możesz wybrać ulubioną sprzątaczkę podczas składania zamówienia.
        </p>

        {cleaners.length === 0 ? (
          <div className="card p-10 text-center">
            <div className="text-4xl mb-3">🧹</div>
            <p className="text-slate-500 text-sm">Brak dostępnych sprzątaczek.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {cleaners.map(c => (
              <Link
                key={c.id}
                href={`/cleaners/${c.id}`}
                className="card p-5 hover:shadow-md transition-shadow flex flex-col"
              >
                {/* Avatar + name */}
                <div className="flex items-center gap-3 mb-3">
                  <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-[#EDF6FF] to-[#e6f8f4] flex items-center justify-center text-2xl font-bold text-[#13274F] flex-shrink-0 overflow-hidden">
                    {c.avatar_url
                      ? <Image src={c.avatar_url} alt={c.full_name} fill className="object-cover" sizes="48px" />
                      : c.full_name?.[0]?.toUpperCase()
                    }
                  </div>
                  <div>
                    <p className="font-bold text-slate-800">{c.full_name}</p>
                    {c.city && <p className="text-xs text-slate-400">{c.city}</p>}
                    {c.districts?.length > 0 && (
                      <p className="text-xs text-slate-400 line-clamp-1">
                        {c.districts.slice(0, 3).join(', ')}{c.districts.length > 3 ? ` +${c.districts.length - 3}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* Rating */}
                <div className="flex items-center gap-2 mb-3">
                  {c.count > 0 ? (
                    <>
                      <div className="flex gap-0.5">
                        {[1,2,3,4,5].map(n => (
                          <span key={n} className={`text-sm ${c.avg >= n ? 'text-amber-400' : 'text-slate-200'}`}>★</span>
                        ))}
                      </div>
                      <span className="text-sm font-bold text-slate-700">{c.avg.toFixed(1)}</span>
                      <span className="text-xs text-slate-400">({c.count} {c.count === 1 ? 'opinia' : c.count < 5 ? 'opinie' : 'opinii'})</span>
                    </>
                  ) : (
                    <span className="text-xs text-slate-400 italic">Brak opinii</span>
                  )}
                </div>

                {/* Bio */}
                {c.bio && (
                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 flex-1">{c.bio}</p>
                )}

                <p className="text-xs text-[#0E9E7A] font-semibold mt-3">Zobacz profil →</p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
