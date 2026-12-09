'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseClient } from '../../lib/supabase-client';
import AvailabilityPanel from './AvailabilityPanel';
import LevelCard from './LevelCard';

type Job = {
  id: string;
  service_type: string;
  scheduled_date: string;
  scheduled_time: string;
  duration_hours: number;
  total_price: number;
  cleaner_price: number;
  status: string;
  address_snapshot: Record<string, string>;
  client?: { full_name: string; phone: string } | null;
};

type HistoryJob = {
  id: string;
  service_type: string;
  scheduled_date: string;
  duration_hours: number;
  cleaner_price: number;
  status: string;
};

type Review = {
  id: string;
  score: number;
  comment: string | null;
  reply: string | null;
  created_at: string;
  client: { full_name: string } | null;
  booking: { service_type: string; scheduled_date: string } | null;
};

const SERVICE_LABELS: Record<string, string> = {
  standard: '🧹 Standardowe',
  deep: '✨ Głębokie',
  airbnb: '🏠 Airbnb',
  move_in_out: '📦 Przeprowadzka',
};

const STATUS_NEXT: Record<string, { label: string; next: string; color: string }> = {
  assigned:    { label: 'Zaakceptuj zlecenie', next: 'confirmed',    color: 'bg-blue-600' },
  confirmed:   { label: 'Zacznij sprzątanie',  next: 'in_progress',  color: 'bg-green-600' },
  in_progress: { label: 'Zakończ sprzątanie',  next: 'completed',    color: 'bg-purple-600' },
};

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function JobsClient({
  profile, cleanerId, todayJobs, upcomingJobs, historyJobs, earnedThisMonth, reviews, completedTotal, avgScore,
}: {
  profile: { full_name: string } | null;
  cleanerId: string;
  todayJobs: Job[];
  upcomingJobs: Job[];
  historyJobs: HistoryJob[];
  earnedThisMonth: number;
  reviews: Review[];
  completedTotal: number;
  avgScore: number | null;
}) {
  const router = useRouter();
  const supabase = getSupabaseClient();
  const [tab, setTab] = useState<'today' | 'upcoming' | 'history' | 'reviews' | 'schedule'>('today');
  const [activeJob, setActiveJob] = useState<Job | null>(null);
  const [updating, setUpdating] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  async function updateStatus(jobId: string, newStatus: string) {
    setUpdating(jobId);
    await supabase.from('bookings').update({ status: newStatus }).eq('id', jobId);
    setUpdating('');
    router.refresh();
    if (newStatus === 'completed') setActiveJob(null);
  }

  const firstName = profile?.full_name?.split(' ')[0] ?? 'Sprzątaczko';

  return (
    <div className="min-h-screen bg-slate-50">

      {/* Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <span className="text-2xl font-black text-green-600 tracking-tight">blino</span>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">Sprzątaczka</span>
            <div className="relative">
              <button
                onClick={() => setMenuOpen(o => !o)}
                className="w-9 h-9 rounded-full bg-green-100 text-green-700 font-bold text-sm flex items-center justify-center"
              >
                {profile?.full_name?.[0]?.toUpperCase() ?? 'S'}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-44 bg-white rounded-xl shadow-lg border border-slate-100 py-1 text-sm">
                  <div className="px-4 py-2 font-semibold text-slate-800 border-b border-slate-100">
                    {profile?.full_name}
                  </div>
                  <button
                    onClick={handleLogout}
                    className="block w-full text-left px-4 py-2 text-red-600 hover:bg-red-50"
                  >
                    Wyloguj
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Active job banner */}
      {todayJobs.some(j => j.status === 'in_progress') && (
        <div className="bg-purple-600 text-white">
          <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="animate-pulse">🟣</span>
              <span className="text-sm font-semibold">Sprzątanie w toku</span>
            </div>
            <button
              onClick={() => {
                const j = todayJobs.find(j => j.status === 'in_progress');
                if (j) setActiveJob(j);
              }}
              className="text-sm font-bold underline"
            >
              Pokaż →
            </button>
          </div>
        </div>
      )}

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="card p-4 text-center">
            <p className="text-2xl font-bold text-slate-800">{todayJobs.length}</p>
            <p className="text-xs text-slate-500 mt-0.5">dziś</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-2xl font-bold text-slate-800">{upcomingJobs.length}</p>
            <p className="text-xs text-slate-500 mt-0.5">nadchodzące</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-2xl font-bold text-green-600">
              {earnedThisMonth.toFixed(0)}
              <span className="text-sm font-normal text-slate-400"> zł</span>
            </p>
            <p className="text-xs text-slate-500 mt-0.5">ten miesiąc</p>
          </div>
        </div>

        <LevelCard completedTotal={completedTotal} avgScore={avgScore} />

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1 flex-wrap">
          {(['today', 'upcoming', 'history', 'reviews', 'schedule'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all min-w-[55px] ${
                tab === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'
              }`}
            >
              {t === 'today' ? 'Dziś'
                : t === 'upcoming' ? 'Wkrótce'
                : t === 'history' ? 'Historia'
                : t === 'reviews' ? '⭐ Opinie'
                : '📅 Grafik'}
            </button>
          ))}
        </div>

        {/* Today */}
        {tab === 'today' && (
          todayJobs.length === 0 ? (
            <div className="card p-10 text-center">
              <div className="text-4xl mb-3">☀️</div>
              <p className="text-slate-500 text-sm">Brak zleceń na dziś. Miłego dnia!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {todayJobs.map(job => (
                <JobCard
                  key={job.id}
                  job={job}
                  onAction={() => setActiveJob(job)}
                  onUpdateStatus={updateStatus}
                  updating={updating === job.id}
                />
              ))}
            </div>
          )
        )}

        {/* Upcoming */}
        {tab === 'upcoming' && (
          upcomingJobs.length === 0 ? (
            <div className="card p-8 text-center">
              <p className="text-slate-400 text-sm">Brak nadchodzących zleceń.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingJobs.map(job => (
                <JobCard
                  key={job.id}
                  job={job}
                  onAction={() => setActiveJob(job)}
                  onUpdateStatus={updateStatus}
                  updating={updating === job.id}
                />
              ))}
            </div>
          )
        )}

        {/* History */}
        {tab === 'history' && (
          historyJobs.length === 0 ? (
            <div className="card p-8 text-center">
              <p className="text-slate-400 text-sm">Brak ukończonych zleceń w ostatnich 30 dniach.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {historyJobs.map(job => (
                <div key={job.id} className="card p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {SERVICE_LABELS[job.service_type] ?? job.service_type}
                    </p>
                    <p className="text-xs text-slate-500">{formatDate(job.scheduled_date)} · {job.duration_hours}h</p>
                  </div>
                  <span className="text-sm font-bold text-green-600">+{job.cleaner_price?.toFixed(2)} zł</span>
                </div>
              ))}
            </div>
          )
        )}

        {/* Reviews */}
        {tab === 'reviews' && (
          <ReviewsTab reviews={reviews} cleanerId={cleanerId} supabase={supabase} />
        )}

        {/* Grafik dostępności */}
        {tab === 'schedule' && (
          <AvailabilityPanel cleanerId={cleanerId} />
        )}
      </div>

      {/* Job detail modal */}
      {activeJob && (
        <JobModal
          job={activeJob}
          onClose={() => setActiveJob(null)}
          onUpdateStatus={updateStatus}
          updating={updating === activeJob.id}
        />
      )}
    </div>
  );
}

function ReviewsTab({ reviews, supabase }: { reviews: Review[]; cleanerId: string; supabase: ReturnType<typeof getSupabaseClient> }) {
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
    await supabase.from('reviews').update({ reply: replyText }).eq('id', reviewId);
    setSaving(false);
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
                {r.client?.full_name ?? 'Anonimowy klient'}
                {r.booking && (
                  <> · {SERVICE_LABELS[r.booking.service_type] ?? r.booking.service_type} · {formatDate(r.booking.scheduled_date)}</>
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

function JobCard({ job, onAction, onUpdateStatus, updating }: {
  job: Job;
  onAction: () => void;
  onUpdateStatus: (id: string, status: string) => void;
  updating: boolean;
}) {
  const nextAction = STATUS_NEXT[job.status];
  const isCompleted = job.status === 'completed';

  return (
    <div className={`card p-4 ${job.status === 'in_progress' ? 'ring-2 ring-purple-400' : ''}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="font-semibold text-slate-800 text-sm">
            {SERVICE_LABELS[job.service_type] ?? job.service_type}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {job.scheduled_time} · {job.duration_hours}h
          </p>
        </div>
        <span className="text-sm font-bold text-green-600">{job.cleaner_price?.toFixed(2)} zł</span>
      </div>

      {job.address_snapshot && (
        <p className="text-xs text-slate-500 flex items-center gap-1 mb-2">
          📍 {job.address_snapshot.street}, {job.address_snapshot.city}
          {job.address_snapshot.floor && ` · ${job.address_snapshot.floor}`}
        </p>
      )}

      {job.client && (
        <p className="text-xs text-slate-500 flex items-center gap-1 mb-3">
          👤 {job.client.full_name}
          {job.client.phone && (
            <a href={`tel:${job.client.phone}`} className="text-blue-500 ml-1">· {job.client.phone}</a>
          )}
        </p>
      )}

      <div className="flex gap-2">
        {nextAction && !isCompleted && (
          <button
            onClick={() => onUpdateStatus(job.id, nextAction.next)}
            disabled={updating}
            className={`flex-1 py-2 text-white text-xs font-bold rounded-xl ${nextAction.color} disabled:opacity-50`}
          >
            {updating ? '...' : nextAction.label}
          </button>
        )}
        <button
          onClick={onAction}
          className="px-3 py-2 bg-slate-100 text-slate-600 text-xs font-semibold rounded-xl hover:bg-slate-200"
        >
          Szczegóły
        </button>
      </div>
    </div>
  );
}

function JobModal({ job, onClose, onUpdateStatus, updating }: {
  job: Job;
  onClose: () => void;
  onUpdateStatus: (id: string, status: string) => void;
  updating: boolean;
}) {
  const nextAction = STATUS_NEXT[job.status];
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [surveyScore, setSurveyScore] = useState(0);
  const [surveyNote, setSurveyNote] = useState('');
  const [surveyDone, setSurveyDone] = useState(false);

  const CHECKLIST_ITEMS: Record<string, string[]> = {
    standard: [
      'Odkurzanie wszystkich pokoi',
      'Mycie podłóg',
      'Czyszczenie łazienki',
      'Czyszczenie kuchni i zlewu',
      'Wycieranie kurzu z mebli',
      'Mycie luster',
      'Wyniesienie śmieci',
    ],
    deep: [
      'Wszystkie pozycje ze standardowego',
      'Czyszczenie w środku szafek kuchennych',
      'Mycie piekarnika i lodówki w środku',
      'Mycie okien od wewnątrz',
      'Czyszczenie listew i grzejników',
      'Pranie firan / zasłon (jeśli dostępna pralka)',
      'Czyszczenie futryn i włączników',
    ],
    airbnb: [
      'Zmiana pościeli na świeżą',
      'Zmiana ręczników',
      'Uzupełnienie środków czystości',
      'Sprawdzenie braków i uszkodzeń',
      'Odkurzanie i mycie podłóg',
      'Czyszczenie łazienki',
      'Fotka wysprzątanego mieszkania',
    ],
    move_in_out: [
      'Mycie wszystkich szafek wewnątrz i na zewnątrz',
      'Mycie okien obustronnie',
      'Czyszczenie sprzętów AGD',
      'Mycie balkonów i tarasów',
      'Czyszczenie wszystkich futryn',
      'Odkurzanie i mycie wszystkich podłóg',
      'Czyszczenie łazienki i WC gruntowne',
      'Fotodokumentacja stanu lokalu',
    ],
  };

  const items = CHECKLIST_ITEMS[job.service_type] ?? CHECKLIST_ITEMS.standard;
  const allChecked = items.every((_, i) => checklist[i]);

  async function handleComplete() {
    await onUpdateStatus(job.id, 'completed');
    setSurveyDone(true);
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[90vh] overflow-y-auto">

        {/* Modal header */}
        <div className="sticky top-0 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
          <div>
            <p className="font-bold text-slate-800">{SERVICE_LABELS[job.service_type] ?? job.service_type}</p>
            <p className="text-xs text-slate-500">{job.scheduled_time} · {job.duration_hours}h · {job.cleaner_price?.toFixed(2)} zł</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>

        <div className="p-5 space-y-5">

          {/* Address */}
          {job.address_snapshot && (
            <div className="bg-slate-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-slate-500 mb-1">ADRES</p>
              <p className="text-sm font-semibold text-slate-800">{job.address_snapshot.street}</p>
              <p className="text-sm text-slate-600">{job.address_snapshot.postal_code} {job.address_snapshot.city}</p>
              {job.address_snapshot.floor && (
                <p className="text-xs text-slate-500 mt-1">Piętro: {job.address_snapshot.floor}</p>
              )}
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(
                  `${job.address_snapshot.street}, ${job.address_snapshot.city}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[#0E9E7A] font-semibold mt-2 inline-block"
              >
                Otwórz w Mapach →
              </a>
            </div>
          )}

          {/* Client */}
          {job.client && (
            <div className="bg-slate-50 rounded-xl p-4">
              <p className="text-xs font-semibold text-slate-500 mb-1">KLIENT</p>
              <p className="text-sm font-semibold text-slate-800">{job.client.full_name}</p>
              {job.client.phone && (
                <a href={`tel:${job.client.phone}`} className="text-sm text-blue-600 mt-1 inline-block">
                  📞 {job.client.phone}
                </a>
              )}
            </div>
          )}

          {/* Checklist — only for in_progress */}
          {job.status === 'in_progress' && !surveyDone && (
            <div>
              <p className="text-sm font-bold text-slate-800 mb-3">Lista kontrolna</p>
              <div className="space-y-2">
                {items.map((item, i) => (
                  <label key={i} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!checklist[i]}
                      onChange={e => setChecklist(c => ({ ...c, [i]: e.target.checked }))}
                      className="w-5 h-5 rounded accent-green-600"
                    />
                    <span className={`text-sm ${checklist[i] ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                      {item}
                    </span>
                  </label>
                ))}
              </div>

              {allChecked && (
                <div className="mt-5 space-y-3">
                  <p className="text-sm font-bold text-slate-800">Jak oceniasz zlecenie?</p>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button
                        key={n}
                        onClick={() => setSurveyScore(n)}
                        className={`flex-1 py-2.5 rounded-xl text-lg transition-all ${
                          surveyScore >= n ? 'bg-amber-400 text-white' : 'bg-slate-100 text-slate-400'
                        }`}
                      >★</button>
                    ))}
                  </div>
                  <textarea
                    value={surveyNote}
                    onChange={e => setSurveyNote(e.target.value)}
                    placeholder="Uwagi (opcjonalne) — trudny dostęp, specjalne życzenia klienta..."
                    rows={2}
                    className="input-field text-sm resize-none"
                  />
                  <button
                    onClick={handleComplete}
                    disabled={updating || surveyScore === 0}
                    className="btn-primary bg-green-600 hover:bg-green-700 disabled:opacity-50"
                  >
                    {updating ? 'Zapisywanie...' : '✓ Zakończ i zapisz'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Survey done */}
          {surveyDone && (
            <div className="text-center py-6">
              <div className="text-5xl mb-3">🎉</div>
              <p className="font-bold text-slate-800 text-lg mb-1">Świetna robota!</p>
              <p className="text-slate-500 text-sm">Zlecenie zakończone. Zarobek: <strong className="text-green-600">{job.cleaner_price?.toFixed(2)} zł</strong></p>
            </div>
          )}

          {/* Action button for other statuses */}
          {nextAction && job.status !== 'in_progress' && (
            <button
              onClick={() => onUpdateStatus(job.id, nextAction.next)}
              disabled={updating}
              className={`w-full py-3 text-white font-bold rounded-xl ${nextAction.color} disabled:opacity-50`}
            >
              {updating ? '...' : nextAction.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
