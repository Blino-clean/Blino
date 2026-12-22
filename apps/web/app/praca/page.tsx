import Link from 'next/link';

export const metadata = {
  title: 'Praca w Blino: sprzątanie w Warszawie',
  description: 'Dołącz do zespołu Blino. Sama wybierasz dzielnice i godziny, a zlecenia przychodzą do Ciebie.',
};

const STEPS = [
  ['📝', 'Załóż konto', 'Podaj imię, e-mail i telefon. Zajmie to dwie minuty.'],
  ['✅', 'Zatwierdzimy Cię', 'Sprawdzamy każde zgłoszenie. Możemy zadzwonić z kilkoma pytaniami.'],
  ['📅', 'Ustaw dzielnice i grafik', 'Dostajesz oferty tylko z wybranych dzielnic i godzin.'],
  ['🧹', 'Przyjmuj zlecenia', 'Przy każdej ofercie decydujesz: przyjmuję albo rezygnuję.'],
];

export default function JobsPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/" className="text-slate-400 hover:text-slate-600">←</Link>
          <span className="font-bold text-slate-800">Praca w Blino</span>
        </div>
      </header>
      <main className="max-w-lg mx-auto px-4 py-8 space-y-6">
        <div className="bg-[#13274F] rounded-2xl p-6 text-white">
          <h1 className="text-2xl font-bold mb-2">Sprzątaj z Blino w Warszawie</h1>
          <p className="text-white/80 text-sm leading-relaxed">
            Ty decydujesz gdzie i kiedy. Płatnościami klientów zajmujemy się my, a swoje zarobki widzisz w panelu.
          </p>
        </div>
        <div className="space-y-3">
          {STEPS.map(([icon, title, text], i) => (
            <div key={title} className="card p-4 flex gap-4">
              <span className="text-2xl">{icon}</span>
              <div>
                <h2 className="font-semibold text-slate-800">{i + 1}. {title}</h2>
                <p className="text-sm text-slate-500">{text}</p>
              </div>
            </div>
          ))}
        </div>
        <Link href="/register?role=cleaner" className="btn-primary block text-center">Załóż konto</Link>
        <p className="text-xs text-slate-400 text-center">Pytania? kontakt@blino.pl</p>
      </main>
    </div>
  );
}
