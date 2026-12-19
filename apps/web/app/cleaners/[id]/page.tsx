import { createSupabaseServer, getUser } from '../../../lib/supabase-server';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

const SERVICE_LABELS: Record<string, string> = {
  standard: '🧹 Standardowe',
  deep: '✨ Głębokie',
  airbnb: '🏠 Airbnb',
  move_in_out: '📦 Przeprowadzka',
};

function Stars({ score, size = 'sm' }: { score: number; size?: 'sm' | 'lg' }) {
  const cls = size === 'lg' ? 'text-2xl' : 'text-sm';
  return (
    <div className="flex gap-0.5">
      {[1,2,3,4,5].map(n => (
        <span key={n} className={`${cls} ${score >= n ? 'text-amber-400' : 'text-slate-200'}`}>★</span>
      ))}
    </div>
  );
}

export default async function CleanerProfilePage({ params }: { params: { id: string } }) {
  const { user, profile } = await getUser();
  if (!user) redirect('/login');
  if (profile?.role !== 'client') redirect('/');

  const supabase = createSupabaseServer();

  // Profil sprzątaczki
  const { data: cleaner } = await supabase
    .from('public_cleaners')
    .select('id, full_name, avatar_url, bio, city, cities, districts, created_at')
    .eq('id', params.id)
    .single();

  if (!cleaner) notFound();

  // Recenzje
  const { data: reviews } = await supabase
    .from('reviews')
    .select(`
      id, score, comment, reply, created_at,
      client:profiles!reviews_client_id_fkey(full_name),
      booking:bookings!reviews_booking_id_fkey(service_type, scheduled_date)
    `)
    .eq('cleaner_id', params.id)
    .order('created_at', { ascending: false });

  // Statystyki ukończonych zleceń
  const { count: completedCount } = await supabase
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .eq('cleaner_id', params.id)
    .eq('status', 'completed');

  const reviewList = reviews ?? [];
  const avg = reviewList.length
    ? reviewList.reduce((s, r) => s + r.score, 0) / reviewList.length
    : 0;

  const dist = [5, 4, 3, 2, 1].map(n => ({
    n,
    count: reviewList.filter(r => r.score === n).length,
    pct: reviewList.length
      ? Math.round((reviewList.filter(r => r.score === n).length / reviewList.length) * 100)
      : 0,
  }));

  const memberSince = new Date(cleaner.created_at).toLocaleDateString('pl-PL', {
    month: 'long', year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/cleaners" className="text-slate-400 hover:text-slate-600 text-lg">←</Link>
          <h1 className="font-bold text-slate-800">Profil sprzątaczki</h1>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">

        {/* Hero card */}
        <div className="card p-6">
          <div className="flex items-start gap-4">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#EDF6FF] to-[#e6f8f4] flex items-center justify-center text-3xl font-bold text-[#13274F] flex-shrink-0 overflow-hidden">
              {cleaner.avatar_url
                ? <Image src={cleaner.avatar_url} alt={cleaner.full_name} fill className="object-cover" sizes="96px" />
                : cleaner.full_name?.[0]?.toUpperCase()
              }
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold text-slate-800">{cleaner.full_name}</h2>
              {(cleaner.cities?.length || cleaner.city) && (
                <p className="text-sm text-slate-500 flex items-center gap-1 mt-0.5">
                  📍 {cleaner.cities?.length ? cleaner.cities.join(', ') : cleaner.city}
                </p>
              )}
              <p className="text-xs text-slate-400 mt-1">W zespole od {memberSince}</p>

              {/* Rating inline */}
              {reviewList.length > 0 && (
                <div className="flex items-center gap-2 mt-2">
                  <Stars score={avg} />
                  <span className="text-sm font-bold text-slate-700">{avg.toFixed(1)}</span>
                  <span className="text-xs text-slate-400">
                    ({reviewList.length} {reviewList.length === 1 ? 'opinia' : reviewList.length < 5 ? 'opinie' : 'opinii'})
                  </span>
                </div>
              )}
            </div>
          </div>

          {cleaner.districts?.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Obsługiwane dzielnice</p>
              <div className="flex flex-wrap gap-1.5">
                {cleaner.districts.map((d: string) => (
                  <span key={d} className="text-xs bg-slate-100 text-slate-700 rounded-full px-2.5 py-1">{d}</span>
                ))}
              </div>
            </div>
          )}

          {cleaner.bio && (
            <p className="mt-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-4">
              {cleaner.bio}
            </p>
          )}

          {/* CTA */}
          <Link
            href={`/booking/new?cleaner=${cleaner.id}`}
            className="mt-5 w-full btn-primary text-center block"
          >
            Zamów z {cleaner.full_name.split(' ')[0]}
          </Link>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-3">
          <div className="card p-4 text-center">
            <p className="text-2xl font-bold text-slate-800">{completedCount ?? 0}</p>
            <p className="text-xs text-slate-500 mt-0.5">zleceń</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-2xl font-bold text-slate-800">{reviewList.length}</p>
            <p className="text-xs text-slate-500 mt-0.5">opinii</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-2xl font-bold text-amber-500">
              {avg > 0 ? avg.toFixed(1) : '—'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">średnia</p>
          </div>
        </div>

        {/* Rating distribution */}
        {reviewList.length > 0 && (
          <div className="card p-5">
            <h3 className="font-bold text-slate-800 mb-4">Oceny</h3>
            <div className="flex items-center gap-6">
              <div className="text-center">
                <p className="text-5xl font-black text-slate-800">{avg.toFixed(1)}</p>
                <Stars score={avg} size="lg" />
                <p className="text-xs text-slate-400 mt-1">{reviewList.length} opinii</p>
              </div>
              <div className="flex-1 space-y-1.5">
                {dist.map(({ n, count, pct }) => (
                  <div key={n} className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 w-3">{n}</span>
                    <span className="text-amber-400">★</span>
                    <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-slate-400 w-5 text-right">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Reviews list */}
        <div>
          <h3 className="font-bold text-slate-800 mb-3">
            {reviewList.length > 0 ? `Opinie (${reviewList.length})` : 'Brak opinii'}
          </h3>

          {reviewList.length === 0 ? (
            <div className="card p-8 text-center">
              <div className="text-3xl mb-2">💬</div>
              <p className="text-slate-400 text-sm">Ta sprzątaczka nie ma jeszcze opinii.</p>
              <p className="text-xs text-slate-300 mt-1">Bądź pierwszy/a!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviewList.map(r => (
                <div key={r.id} className="card p-4">
                  {/* Review header */}
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Stars score={r.score} />
                        <span className="text-xs font-semibold text-slate-700">
                          {(r.client as any)?.full_name ?? 'Klient'}
                        </span>
                      </div>
                      {r.booking && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {SERVICE_LABELS[(r.booking as any).service_type] ?? (r.booking as any).service_type}
                          {' · '}
                          {new Date((r.booking as any).scheduled_date).toLocaleDateString('pl-PL', {
                            day: 'numeric', month: 'long', year: 'numeric',
                          })}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-slate-300">
                      {new Date(r.created_at).toLocaleDateString('pl-PL')}
                    </span>
                  </div>

                  {/* Comment */}
                  {r.comment && (
                    <p className="text-sm text-slate-700 leading-relaxed mt-2">
                      "{r.comment}"
                    </p>
                  )}

                  {/* Cleaner reply */}
                  {r.reply && (
                    <div className="mt-3 bg-green-50 border border-green-100 rounded-xl p-3">
                      <p className="text-xs font-semibold text-green-700 mb-1">
                        Odpowiedź {cleaner.full_name.split(' ')[0]}:
                      </p>
                      <p className="text-sm text-green-800">{r.reply}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom CTA */}
        <div className="pb-6">
          <Link
            href={`/booking/new?cleaner=${cleaner.id}`}
            className="btn-primary text-center block"
          >
            Zamów sprzątanie z {cleaner.full_name.split(' ')[0]}
          </Link>
        </div>
      </div>
    </div>
  );
}
