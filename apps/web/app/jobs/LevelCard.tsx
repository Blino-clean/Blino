import Link from 'next/link';

// Poziomy sprzątaczek: liczone z liczby zakończonych zleceń i średniej oceny klientów.
// Na razie bez dodatkowych wypłat — nagrody zostaną dopisane po decyzji właściciela.
export const LEVELS = [
  { id: 'new',      name: 'Nowa',       emoji: '🌱', minJobs: 0,  minScore: 0 },
  { id: 'verified', name: 'Sprawdzona', emoji: '✅', minJobs: 10, minScore: 4.5 },
  { id: 'expert',   name: 'Ekspert',    emoji: '🏆', minJobs: 50, minScore: 4.8 },
] as const;

export function getLevelIndex(jobs: number, score: number | null): number {
  let idx = 0;
  LEVELS.forEach((l, i) => {
    if (jobs >= l.minJobs && (score ?? 0) >= l.minScore) idx = i;
  });
  return idx;
}

export default function LevelCard({ completedTotal, avgScore }: { completedTotal: number; avgScore: number | null }) {
  const idx = getLevelIndex(completedTotal, avgScore);
  const level = LEVELS[idx];
  const next = LEVELS[idx + 1];

  const jobsPct = next ? Math.min(100, Math.round((completedTotal / next.minJobs) * 100)) : 100;
  const scoreOk = next ? (avgScore ?? 0) >= next.minScore : true;

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{level.emoji}</span>
          <div>
            <p className="text-xs text-slate-400 leading-none">Twój poziom</p>
            <p className="font-bold text-slate-800">{level.name}</p>
          </div>
        </div>
        <Link href="/jobs/guide" className="text-xs font-semibold text-[#0E9E7A] hover:underline">
          Standardy blino →
        </Link>
      </div>

      {next ? (
        <>
          <div className="flex justify-between text-xs text-slate-500 mb-1">
            <span>Do poziomu „{next.name}"</span>
            <span>{completedTotal} / {next.minJobs} zleceń</span>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden mb-2">
            <div className="h-full bg-[#0E9E7A] rounded-full transition-all" style={{ width: `${jobsPct}%` }} />
          </div>
          <p className={`text-xs ${scoreOk ? 'text-green-600' : 'text-slate-500'}`}>
            {scoreOk ? '✓' : '○'} Średnia ocena min. {next.minScore.toFixed(1)}
            {avgScore !== null ? ` (u Ciebie ${avgScore.toFixed(1)})` : ' (brak jeszcze opinii)'}
          </p>
        </>
      ) : (
        <p className="text-xs text-slate-500">Najwyższy poziom. Dziękujemy, że sprzątasz z nami! 🎉</p>
      )}
    </div>
  );
}
