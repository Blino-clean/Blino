'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseClient } from '../../lib/supabase-client';
import { serviceTitle } from '../../lib/services';

type Review = {
  id: string;
  score: number;
  comment: string | null;
  reply: string | null;
  created_at: string;
  booking: { service_type: string; scheduled_date: string } | null;
};

const formatDate = (d: string) => new Date(d).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short' });

export default function ReviewsTab({ reviews }: { reviews: Review[] }) {
  const supabase = getSupabaseClient();
  const [error, setError] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  const avg = reviews.length
    ? (reviews.reduce((s, r) => s + r.score, 0) / reviews.length).toFixed(1)
    : null;

  const dist = [5, 4, 3, 2, 1].map(n => ({
    n,
    count: reviews.filter(r => r.score === n).length,
    pct: reviews.length ? Math.round((reviews.filter(r => r.score === n).length / reviews.length) * 100) : 0,
  }));

  async function saveReply(reviewId: string) {
    setSaving(true);
    setError('');
    const { data, error: err } = await supabase.from('reviews').update({ reply: replyText.trim() }).eq('id', reviewId).select('id');
    setSaving(false);
    if (err || !data?.length) { setError('Nie udało się zapisać odpowiedzi. Spróbuj ponownie.'); return; }
    setReplyingTo(null);
    setReplyText('');
    router.refresh();
  }

  if (reviews.length === 0) return (
    <div className="card p-10 text-center">
      <div className="text-4xl mb-3">⭐</div>
      <p className="text-slate-500 text-sm">Nie masz jeszcze żadnych opinii.</p>
      <p className="text-xs text-slate-400 mt-1">Opinie pojawiają się po zakończeniu zlecenia.</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Summary card */}
      <div className="card p-5">
        <div className="flex items-center gap-5">
          <div className="text-center">
            <p className="text-5xl font-black text-slate-800">{avg}</p>
            <div className="flex gap-0.5 mt-1 justify-center">
              {[1,2,3,4,5].map(n => (
                <span key={n} className={`text-lg ${parseFloat(avg!) >= n ? 'text-amber-400' : 'text-slate-200'}`}>★</span>
              ))}
            </div>
            <p className="text-xs text-slate-400 mt-1">{reviews.length} {reviews.length === 1 ? 'opinia' : reviews.length < 5 ? 'opinie' : 'opinii'}</p>
          </div>
          <div className="flex-1 space-y-1.5">
            {dist.map(({ n, count, pct }) => (
              <div key={n} className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 w-3">{n}</span>
                <span className="text-amber-400 text-xs">★</span>
                <div className="flex-1 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-slate-400 w-5 text-right">{count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{error}</p>}

      {/* Review cards */}
      {reviews.map(r => (
        <div key={r.id} className="card p-4 space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <div className="flex gap-0.5 mb-1">
                {[1,2,3,4,5].map(n => (
                  <span key={n} className={`text-sm ${r.score >= n ? 'text-amber-400' : 'text-slate-200'}`}>★</span>
                ))}
              </div>
              <p className="text-xs text-slate-400">
                Klient
                {r.booking && (
                  <> · {serviceTitle(r.booking.service_type)} · {formatDate(r.booking.scheduled_date)}</>
                )}
              </p>
            </div>
            <span className="text-xs text-slate-300">
              {new Date(r.created_at).toLocaleDateString('pl-PL')}
            </span>
          </div>

          {/* Comment */}
          {r.comment && (
            <p className="text-sm text-slate-700 leading-relaxed">"{r.comment}"</p>
          )}

          {/* Existing reply */}
          {r.reply && replyingTo !== r.id && (
            <div className="bg-green-50 border border-green-100 rounded-xl p-3">
              <p className="text-xs font-semibold text-green-700 mb-1">Twoja odpowiedź:</p>
              <p className="text-sm text-green-800">{r.reply}</p>
              <button
                onClick={() => { setReplyingTo(r.id); setReplyText(r.reply ?? ''); }}
                className="text-xs text-green-600 mt-2 hover:underline"
              >
                Edytuj
              </button>
            </div>
          )}

          {/* Reply form */}
          {replyingTo === r.id ? (
            <div className="space-y-2">
              <textarea
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                placeholder="Napisz odpowiedź dla klienta..."
                rows={3}
                className="input-field text-sm resize-none"
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  onClick={() => saveReply(r.id)}
                  disabled={saving || !replyText.trim()}
                  className="btn-primary text-sm py-2 flex-1 disabled:opacity-50"
                >
                  {saving ? 'Zapisywanie...' : 'Wyślij odpowiedź'}
                </button>
                <button
                  onClick={() => { setReplyingTo(null); setReplyText(''); }}
                  className="btn-secondary text-sm py-2 px-4"
                >
                  Anuluj
                </button>
              </div>
            </div>
          ) : !r.reply && (
            <button
              onClick={() => { setReplyingTo(r.id); setReplyText(''); }}
              className="text-xs text-[#0E9E7A] hover:text-[#0c8a6a] font-semibold"
            >
              + Odpowiedz na opinię
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
