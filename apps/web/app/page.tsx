'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { BlinoLogo } from '../components/BlinoLogo';
import { useRouter } from 'next/navigation';
import { getSupabaseClient } from '../lib/supabase-client';
import { useSettings } from '../lib/useSettings';
import { CITIES } from '../lib/cities';
import { LANGUAGES, setLang, type Lang } from '../lib/i18n';
import { useLang } from '../lib/useLang';
import { savePending } from '../lib/pendingBooking';
import { Turnstile, TURNSTILE_ENABLED, resetTurnstile } from '../components/Turnstile';

// Najbliższy termin na stronie głównej: jutro (czas lokalny). Zamówienie na dziś jest dostępne po zalogowaniu.
const MIN_DATE = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('sv-SE');
};

type BookStep = 'form' | 'auth' | 'done';

const T = {
  pl: {
    tagline: 'Sprzątanie na żądanie',
    headline1: 'Czyste mieszkanie',
    headline2: 'bez stresu.',
    sub: 'Sprawdzony zespół, elastyczne terminy.',
    login: 'Zaloguj się',
    orderTitle: 'Zamów sprzątanie',
    serviceLabel: 'Rodzaj sprzątania',
    services: ['Standardowe','Głębokie','Airbnb','Przeprowadzka'],
    dateLabel: 'Data',
    timeLabel: 'Godzina',
    timePlaceholder: 'Wybierz',
    hoursLabel: 'Liczba godzin',
    hintLabel: 'Nie wiesz na ile zamówić?',
    hoursHint: ['Kawalerka','1 sypialnia','2 sypialnie','3 sypialnie','4+ sypialni'],
    hoursHintH: [1, 2, 3, 4, 5],
    cityLabel: 'Miasto / dzielnica',
    cityPlaceholder: 'Wybierz miasto',
    districtLabel: 'Dzielnica',
    districtPlaceholder: 'Wybierz dzielnicę',
    cta: (p: number) => `Zamów za ${p} zł →`,
    note: 'Płatność z góry online: BLIK lub karta',
    how: 'Jak to działa?',
    steps: [
      { t: 'Wybierz termin', d: 'Podaj datę, godzinę i ile godzin potrzebujesz.' },
      { t: 'Utwórz konto', d: 'Rejestracja w 30 sekund. Możesz wybrać konkretną osobę ze zespołu.' },
      { t: 'Gotowe!', d: 'Zespół przyjedzie punktualnie. Oceń usługę po zakończeniu.' },
    ],
    stepLabel: 'Krok',
    err: 'Uzupełnij datę, godzinę, miasto i dzielnicę.',
    authTitle: (m: string) => `Ostatni krok — ${m === 'register' ? 'utwórz konto' : 'zaloguj się'}`,
    yourOrder: 'Twoje zamówienie',
    newAccount: 'Nowe konto',
    haveAccount: 'Mam już konto',
    nameLabel: 'Imię i nazwisko',
    namePlaceholder: 'Anna Kowalska',
    emailLabel: 'E-mail',
    emailPlaceholder: 'anna@kowalska.pl',
    passLabel: 'Hasło',
    authCta: (m: string) => m === 'register' ? 'Utwórz konto i zamów →' : 'Zaloguj się i zamów →',
    loading: 'Chwila...',
    back: '← Wróć',
    proof: ['Cena znana z góry','Weryfikowani specjaliści','Bezpieczna płatność online (Przelewy24)'],
  },
  en: {
    tagline: 'Cleaning on demand',
    headline1: 'Clean home,',
    headline2: 'zero stress.',
    sub: 'Vetted cleaning team, flexible scheduling.',
    login: 'Log in',
    orderTitle: 'Book cleaning',
    serviceLabel: 'Service type',
    services: ['Standard','Deep clean','Airbnb','Move-out'],
    dateLabel: 'Date',
    timeLabel: 'Time',
    timePlaceholder: 'Pick time',
    hoursLabel: 'Hours',
    hintLabel: 'Not sure how many hours?',
    hoursHint: ['Studio','1 bedroom','2 bedrooms','3 bedrooms','4+ bedrooms'],
    hoursHintH: [1, 2, 3, 4, 5],
    cityLabel: 'City / district',
    cityPlaceholder: 'Select city',
    districtLabel: 'District',
    districtPlaceholder: 'Select district',
    cta: (p: number) => `Book for ${p} zł →`,
    note: 'Pay online in advance: BLIK or card',
    how: 'How it works',
    steps: [
      { t: 'Pick a slot', d: 'Choose date, time and how many hours you need.' },
      { t: 'Create account', d: 'Sign up in 30 seconds. Pick your preferred cleaning specialist.' },
      { t: 'Done!', d: 'Your cleaning specialist arrives on time. Rate the job after.' },
    ],
    stepLabel: 'Step',
    err: 'Please fill in date, time and city.',
    authTitle: (m: string) => `Last step — ${m === 'register' ? 'create account' : 'log in'}`,
    yourOrder: 'Your order',
    newAccount: 'New account',
    haveAccount: 'I have an account',
    nameLabel: 'Full name',
    namePlaceholder: 'Jane Smith',
    emailLabel: 'E-mail',
    emailPlaceholder: 'jane@example.com',
    passLabel: 'Password',
    authCta: (m: string) => m === 'register' ? 'Create account & book →' : 'Log in & book →',
    loading: 'Just a sec...',
    back: '← Back',
    proof: ['Price known upfront','Verified professionals','Secure online payment (Przelewy24)'],
  },
  uk: {
    tagline: 'Прибирання на вимогу',
    headline1: 'Чиста квартира',
    headline2: 'без зайвого клопоту.',
    sub: 'Перевірена команда, зручний графік.',
    login: 'Увійти',
    orderTitle: 'Замовити прибирання',
    serviceLabel: 'Тип прибирання',
    services: ['Стандартне','Глибоке','Airbnb','Після переїзду'],
    dateLabel: 'Дата',
    timeLabel: 'Час',
    timePlaceholder: 'Оберіть',
    hoursLabel: 'Кількість годин',
    hintLabel: 'Не знаєте скільки часу?',
    hoursHint: ['Студія','1 кімната','2 кімнати','3 кімнати','4+ кімнати'],
    hoursHintH: [1, 2, 3, 4, 5],
    cityLabel: 'Місто / район',
    cityPlaceholder: 'Оберіть місто',
    districtLabel: 'Район',
    districtPlaceholder: 'Оберіть район',
    cta: (p: number) => `Замовити за ${p} zł →`,
    note: 'Оплата онлайн наперед: BLIK або картка',
    how: 'Як це працює?',
    steps: [
      { t: 'Оберіть термін', d: 'Вкажіть дату, час і скільки годин потрібно.' },
      { t: 'Створіть акаунт', d: 'Реєстрація за 30 секунд. Можна обрати конкретного фахівця.' },
      { t: 'Готово!', d: 'Фахівець приїде вчасно. Оцініть роботу після завершення.' },
    ],
    stepLabel: 'Крок',
    err: 'Заповніть дату, час і місто.',
    authTitle: (m: string) => `Останній крок — ${m === 'register' ? 'створіть акаунт' : 'увійдіть'}`,
    yourOrder: 'Ваше замовлення',
    newAccount: 'Новий акаунт',
    haveAccount: 'У мене є акаунт',
    nameLabel: "Ім'я та прізвище",
    namePlaceholder: 'Олена Іваненко',
    emailLabel: 'E-mail',
    emailPlaceholder: 'olena@example.com',
    passLabel: 'Пароль',
    authCta: (m: string) => m === 'register' ? 'Створити акаунт і замовити →' : 'Увійти і замовити →',
    loading: 'Зачекайте...',
    back: '← Назад',
    proof: ['Ціна відома заздалегідь','Перевірені фахівці','Безпечна оплата онлайн (Przelewy24)'],
  },
  ru: {
    tagline: 'Уборка по запросу',
    headline1: 'Чистая квартира',
    headline2: 'без лишних хлопот.',
    sub: 'Проверенная команда, удобное расписание.',
    login: 'Войти',
    orderTitle: 'Заказать уборку',
    serviceLabel: 'Тип уборки',
    services: ['Стандартная','Глубокая','Airbnb','После переезда'],
    dateLabel: 'Дата',
    timeLabel: 'Время',
    timePlaceholder: 'Выберите',
    hoursLabel: 'Количество часов',
    hintLabel: 'Не знаете сколько часов?',
    hoursHint: ['Студия','1 комната','2 комнаты','3 комнаты','4+ комнаты'],
    hoursHintH: [1, 2, 3, 4, 5],
    cityLabel: 'Город / район',
    cityPlaceholder: 'напр. Варшава, центр',
    districtLabel: 'Район',
    districtPlaceholder: 'Выберите район',
    cta: (p: number) => `Заказать за ${p} zł →`,
    note: 'Оплата онлайн заранее: BLIK или карта',
    how: 'Как это работает?',
    steps: [
      { t: 'Выберите время', d: 'Укажите дату, время и сколько часов нужно.' },
      { t: 'Создайте аккаунт', d: 'Регистрация за 30 секунд. Можно выбрать конкретного специалиста.' },
      { t: 'Готово!', d: 'Специалист приедет вовремя. Оцените работу после завершения.' },
    ],
    stepLabel: 'Шаг',
    err: 'Заполните дату, время и город.',
    authTitle: (m: string) => `Последний шаг — ${m === 'register' ? 'создайте аккаунт' : 'войдите'}`,
    yourOrder: 'Ваш заказ',
    newAccount: 'Новый аккаунт',
    haveAccount: 'У меня есть аккаунт',
    nameLabel: 'Имя и фамилия',
    namePlaceholder: 'Анна Иванова',
    emailLabel: 'E-mail',
    emailPlaceholder: 'anna@example.com',
    passLabel: 'Пароль',
    authCta: (m: string) => m === 'register' ? 'Создать аккаунт и заказать →' : 'Войти и заказать →',
    loading: 'Подождите...',
    back: '← Назад',
    proof: ['Цена известна заранее','Проверенные специалисты','Безопасная оплата (Przelewy24)'],
  },
  de: {
    tagline: 'Reinigung auf Abruf',
    headline1: 'Saubere Wohnung,',
    headline2: 'kein Stress.',
    sub: 'Geprüftes Reinigungsteam, flexible Termine.',
    login: 'Anmelden',
    orderTitle: 'Reinigung buchen',
    serviceLabel: 'Art der Reinigung',
    services: ['Standard','Grundreinigung','Airbnb','Umzug'],
    dateLabel: 'Datum',
    timeLabel: 'Uhrzeit',
    timePlaceholder: 'Auswählen',
    hoursLabel: 'Stunden',
    hintLabel: 'Wie viele Stunden brauche ich?',
    hoursHint: ['Studio','1 Zimmer','2 Zimmer','3 Zimmer','4+ Zimmer'],
    hoursHintH: [1, 2, 3, 4, 5],
    cityLabel: 'Stadt / Bezirk',
    cityPlaceholder: 'z.B. Warschau, Zentrum',
    districtLabel: 'Stadtteil',
    districtPlaceholder: 'Stadtteil wählen',
    cta: (p: number) => `Buchen für ${p} zł →`,
    note: 'Online-Vorauszahlung: BLIK oder Karte',
    how: 'Wie funktioniert es?',
    steps: [
      { t: 'Termin wählen', d: 'Datum, Uhrzeit und Stundenzahl angeben.' },
      { t: 'Konto erstellen', d: 'Registrierung in 30 Sekunden. Reinigungsspezialist wählbar.' },
      { t: 'Fertig!', d: 'Unser Spezialist kommt pünktlich. Bewertung nach Abschluss.' },
    ],
    stepLabel: 'Schritt',
    err: 'Bitte Datum, Uhrzeit und Stadt ausfüllen.',
    authTitle: (m: string) => `Letzter Schritt — ${m === 'register' ? 'Konto erstellen' : 'Anmelden'}`,
    yourOrder: 'Ihre Buchung',
    newAccount: 'Neues Konto',
    haveAccount: 'Ich habe ein Konto',
    nameLabel: 'Vor- und Nachname',
    namePlaceholder: 'Anna Müller',
    emailLabel: 'E-Mail',
    emailPlaceholder: 'anna@example.de',
    passLabel: 'Passwort',
    authCta: (m: string) => m === 'register' ? 'Konto erstellen & buchen →' : 'Anmelden & buchen →',
    loading: 'Moment...',
    back: '← Zurück',
    proof: ['Preis vorab bekannt','Geprüfte Fachleute','Sichere Zahlung (Przelewy24)'],
  },
  es: {
    tagline: 'Limpieza a demanda',
    headline1: 'Casa limpia,',
    headline2: 'sin estrés.',
    sub: 'Equipo verificado, horarios flexibles.',
    login: 'Iniciar sesión',
    orderTitle: 'Pedir limpieza',
    serviceLabel: 'Tipo de limpieza',
    services: ['Estándar','Profunda','Airbnb','Mudanza'],
    dateLabel: 'Fecha',
    timeLabel: 'Hora',
    timePlaceholder: 'Elegir',
    hoursLabel: 'Horas',
    hintLabel: '¿No sabes cuántas horas pedir?',
    hoursHint: ['Estudio','1 habitación','2 habitaciones','3 habitaciones','4+ habitaciones'],
    hoursHintH: [1, 2, 3, 4, 5],
    cityLabel: 'Ciudad / barrio',
    cityPlaceholder: 'ej. Varsovia, centro',
    districtLabel: 'Barrio',
    districtPlaceholder: 'Elegir barrio',
    cta: (p: number) => `Pedir por ${p} zł →`,
    note: 'Pago online por adelantado: BLIK o tarjeta',
    how: '¿Cómo funciona?',
    steps: [
      { t: 'Elige horario', d: 'Indica fecha, hora y cuántas horas necesitas.' },
      { t: 'Crea tu cuenta', d: 'Registro en 30 segundos. Puedes elegir a tu especialista.' },
      { t: '¡Listo!', d: 'Tu especialista llegará a tiempo. Valora el trabajo al final.' },
    ],
    stepLabel: 'Paso',
    err: 'Rellena fecha, hora y ciudad.',
    authTitle: (m: string) => `Último paso — ${m === 'register' ? 'crear cuenta' : 'iniciar sesión'}`,
    yourOrder: 'Tu pedido',
    newAccount: 'Nueva cuenta',
    haveAccount: 'Ya tengo cuenta',
    nameLabel: 'Nombre completo',
    namePlaceholder: 'Ana García',
    emailLabel: 'E-mail',
    emailPlaceholder: 'ana@example.es',
    passLabel: 'Contraseña',
    authCta: (m: string) => m === 'register' ? 'Crear cuenta y pedir →' : 'Entrar y pedir →',
    loading: 'Un momento...',
    back: '← Volver',
    proof: ['Precio conocido de antemano','Profesionales verificados','Pago seguro (Przelewy24)'],
  },
  fr: {
    tagline: 'Nettoyage à la demande',
    headline1: 'Appartement propre,',
    headline2: 'sans stress.',
    sub: 'Équipe vérifiée, horaires flexibles.',
    login: 'Se connecter',
    orderTitle: 'Réserver un nettoyage',
    serviceLabel: 'Type de nettoyage',
    services: ['Standard','En profondeur','Airbnb','Déménagement'],
    dateLabel: 'Date',
    timeLabel: 'Heure',
    timePlaceholder: 'Choisir',
    hoursLabel: 'Heures',
    hintLabel: 'Pas sûr du nombre d\'heures ?',
    hoursHint: ['Studio','1 pièce','2 pièces','3 pièces','4+ pièces'],
    hoursHintH: [1, 2, 3, 4, 5],
    cityLabel: 'Ville / quartier',
    cityPlaceholder: 'ex. Varsovie, centre',
    districtLabel: 'Quartier',
    districtPlaceholder: 'Choisir quartier',
    cta: (p: number) => `Réserver pour ${p} zł →`,
    note: 'Paiement en ligne à l’avance : BLIK ou carte',
    how: 'Comment ça marche ?',
    steps: [
      { t: 'Choisir un créneau', d: "Indiquez date, heure et nombre d'heures." },
      { t: 'Créer un compte', d: 'Inscription en 30 secondes. Choisissez votre spécialiste.' },
      { t: "C'est parti !", d: "Notre spécialiste arrive à l'heure. Notez le travail après." },
    ],
    stepLabel: 'Étape',
    err: 'Veuillez remplir date, heure et ville.',
    authTitle: (m: string) => `Dernière étape — ${m === 'register' ? 'créer un compte' : 'se connecter'}`,
    yourOrder: 'Votre commande',
    newAccount: 'Nouveau compte',
    haveAccount: "J'ai déjà un compte",
    nameLabel: 'Nom complet',
    namePlaceholder: 'Anne Dupont',
    emailLabel: 'E-mail',
    emailPlaceholder: 'anne@example.fr',
    passLabel: 'Mot de passe',
    authCta: (m: string) => m === 'register' ? 'Créer un compte et réserver →' : 'Se connecter et réserver →',
    loading: 'Un instant...',
    back: '← Retour',
    proof: ['Prix connu à l’avance','Professionnels vérifiés','Paiement sécurisé (Przelewy24)'],
  },
} as const;



export default function LandingPage() {
  const { rate: RATE, minHours } = useSettings();
  const router = useRouter();
  const supabase = getSupabaseClient();

  // Formularz rezerwacji
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [hours, setHours] = useState(2);
  const [showHints, setShowHints] = useState(false);
  const [sqm, setSqm] = useState(50);
  const [airbnbReqs, setAirbnbReqs] = useState<string[]>([]);
  const [showServiceInfo, setShowServiceInfo] = useState(false);
  const [service, setService] = useState('standard');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');

  const CITIES_DATA: Record<string, string[]> = Object.fromEntries(
    CITIES.map(c => [c.name, c.districts.map(d => d.name)])
  );
  const CITIES_LIST = Object.keys(CITIES_DATA);

  // Auth
  const [bookStep, setBookStep] = useState<BookStep>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { lang, t: tr } = useLang();
  const [captchaToken, setCaptchaToken] = useState('');

  // Suwak: od minimum dla usługi do 12 godzin
  const minH = Math.ceil(minHours[service] ?? 1);
  const MAX_H = 12;
  useEffect(() => { setHours(h => Math.max(h, minH)); }, [minH]);
  function pickService(id: string) {
    setService(id);
    setHours(Math.max(id === 'standard' ? 2 : 1, Math.ceil(minHours[id] ?? 1)));
  }
  // Podpowiedź wg wielkości mieszkania: głębokie i przeprowadzka trwają mniej więcej dwa razy dłużej
  const hintHours = (h: number) => Math.min(MAX_H, Math.max(minH, ['deep', 'move_in_out'].includes(service) ? 2 * (h + 1) : h));
  const price = hours * RATE;

  const AIRBNB_REQS = [
    'Zmiana pościeli i poszewek',
    'Mycie naczyń / zmywarka',
    'Uzupełnienie środków czystości',
    'Uzupełnienie papieru toaletowego',
    'Wyrzucenie śmieci',
    'Czyszczenie lodówki z pozostałości',
    'Złożenie ręczników (origami)',
    'Sprawdzenie i zgłoszenie uszkodzeń',
  ];

  const SERVICE_INFO = {
    standard: { title: 'Sprzątanie standardowe', desc: 'Odkurzanie, mycie podłóg, czyszczenie łazienki i kuchni, wycieranie kurzu. Idealne do regularnego utrzymania porządku.' },
    deep:     { title: 'Sprzątanie głębokie', desc: 'Wszystko co w standardowym + mycie okien, kafelków, sprzętu AGD wewnątrz, szaf, listew. Dokładny reset mieszkania.' },
    airbnb:   { title: 'Sprzątanie Airbnb', desc: 'Szybki turnaround między gośćmi. Zmiana pościeli, uzupełnienie środków, przygotowanie mieszkania na nowych gości.' },
    move_in_out: { title: 'Sprzątanie po przeprowadzce', desc: 'Generalne czyszczenie pustego lub nowego mieszkania. Mycie wszystkich powierzchni, szaf, sprzętów, okien.' },
  };

  const services = [
    { id: 'standard', emoji: '🧹', label: 'Standardowe' },
    { id: 'deep',     emoji: '✨', label: 'Głębokie' },
    { id: 'airbnb',   emoji: '🏠', label: 'Airbnb' },
    { id: 'move_in_out', emoji: '📦', label: 'Przeprowadzka' },
  ];

  const timeSlots = ['07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00'];

  function handleBook() {
    if (!date || !time || !city || !district) { setError(T[lang].err); return; }
    setError('');
    setBookStep('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (TURNSTILE_ENABLED && !captchaToken) { setError('Potwierdź, że nie jesteś robotem.'); setLoading(false); return; }
    if (authMode === 'register' && password.length < 8) { setError(tr('error_password_short')); setLoading(false); return; }

    // Zamówienie czeka w przeglądarce, aż klient się zaloguje albo potwierdzi e-mail
    const extra = service === 'airbnb' && airbnbReqs.length ? `Do zrobienia: ${airbnbReqs.join(', ')}`
      : service === 'move_in_out' ? `Mieszkanie ok. ${sqm} m²` : '';
    savePending({ date, time, hours, service, city, district, notes: extra });

    const captcha = captchaToken ? { captchaToken } : {};
    const { data, error: authErr } = authMode === 'register'
      ? await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: { full_name: name, role: 'client' }, emailRedirectTo: `${window.location.origin}/auth/callback`, ...captcha },
        })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password, options: captcha });
    setLoading(false);

    if (authErr) {
      resetTurnstile(); setCaptchaToken('');
      setError(/captcha/i.test(authErr.message) ? 'Weryfikacja nie powiodła się. Spróbuj ponownie.'
        : authMode === 'login' ? tr('login_error')
        : /already registered/i.test(authErr.message) ? tr('error_email_exists') : authErr.message);
      return;
    }
    // Supabase nie zgłasza błędu dla zajętego adresu, tylko zwraca konto bez tożsamości
    if (authMode === 'register' && data.user?.identities?.length === 0) { setError(tr('error_email_exists')); setAuthMode('login'); return; }
    if (!data.session) { setBookStep('done'); return; } // trzeba potwierdzić e-mail
    router.push('/booking/new');
  }

  const t = T[lang];
  const LangBar = () => (
    <div className="relative">
      <select
        value={lang}
        onChange={e => { setLang(e.target.value as Lang); window.dispatchEvent(new Event('blino_lang_changed')); }}
        className="appearance-none px-3 pr-7 py-1.5 rounded-lg text-xs font-semibold border border-white/25 bg-white/10 text-white cursor-pointer hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/40"
      >
        {LANGUAGES.map(l => (
          <option key={l.code} value={l.code}>{l.flag} {l.label}</option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-white/60 text-xs">▾</span>
    </div>
  );

  if (bookStep === 'done') return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="card p-8 w-full max-w-md text-center">
        <div className="text-5xl mb-4">📧</div>
        <h1 className="text-xl font-bold text-slate-800 mb-2">{tr('check_email_title')}</h1>
        <p className="text-slate-500 text-sm">{tr('check_email_sub')} <strong>{email}</strong>. {tr('check_email_click')}</p>
        <p className="mt-4 bg-[#EDF6FF] text-[#13274F] text-sm rounded-xl p-3">{date} · {time} · {hours}h · {price} zł</p>
        <p className="text-xs text-slate-400 mt-3">Otwórz link w tej samej przeglądarce, a wrócisz prosto do tego zamówienia.</p>
        <Link href="/login" className="btn-primary inline-block w-auto px-8 mt-6">{tr('go_to_login')}</Link>
      </div>
    </div>
  );

  if (bookStep === 'auth') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="flex justify-between items-center mb-6">
          <button onClick={() => setBookStep('form')} className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1">
            {t.back}
          </button>
          <LangBar />
        </div>

          {/* Podsumowanie zamówienia */}
          <div className="bg-[#EDF6FF] border border-[#EDF6FF] rounded-2xl p-4 mb-6 text-sm">
            <div className="font-semibold text-[#13274F] mb-2">{t.yourOrder}</div>
            <div className="flex justify-between text-slate-700">
              <span>{date} o {time} · {hours}h · {t.services[services.findIndex(sv=>sv.id===service)]}</span>
              <span className="font-bold text-[#0E9E7A]">{price} zł</span>
            </div>
            <div className="text-slate-500 mt-1">{[city, district].filter(Boolean).join(', ')}</div>
          </div>

          <div className="text-center mb-6">
            <div className="flex justify-center mb-1"><BlinoLogo size="sm" /></div>
            <p className="text-slate-500 text-sm">{t.authTitle(authMode)}</p>
          </div>

          <div className="card p-7">
            <div className="flex gap-2 mb-6">
              <button
                onClick={() => setAuthMode('register')}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${authMode==='register' ? 'bg-[#0E9E7A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {t.newAccount}
              </button>
              <button
                onClick={() => setAuthMode('login')}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${authMode==='login' ? 'bg-[#0E9E7A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {t.haveAccount}
              </button>
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>}

            <form onSubmit={handleAuth} className="space-y-4">
              {authMode === 'register' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.nameLabel}</label>
                  <input
                    type="text" value={name} onChange={e => setName(e.target.value)}
                    placeholder={t.namePlaceholder} required className="input-field"
                    autoComplete="name"
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.emailLabel}</label>
                <input
                  type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder={t.emailPlaceholder} required className="input-field"
                  autoComplete="email"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.passLabel}</label>
                <input
                  type="password" value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••" required minLength={authMode === 'register' ? 8 : undefined} className="input-field"
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                />
              </div>
              <Turnstile onToken={setCaptchaToken} />
              <button type="submit" disabled={loading} className="btn-primary mt-2">
                {loading ? t.loading : t.authCta(authMode)}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-white">
      {/* NAV */}
      <nav className="sticky top-0 z-50 bg-[#13274F] border-b border-[#0d1f3c]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <BlinoLogo light size="sm" />
          <div className="flex items-center gap-4">
            <LangBar />
            <a href="mailto:kontakt@blino.pl" className="hidden sm:flex items-center gap-1.5 text-sm text-white/70 hover:text-white transition-colors">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              kontakt@blino.pl
            </a>
            <Link href="/login" className="text-sm font-medium text-white/80 hover:text-white transition-colors">
              {t.login}
            </Link>
          </div>
        </div>
      </nav>

      {/* HERO + FORMULARZ */}
      <section className="max-w-5xl mx-auto px-6 pt-14 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">

          {/* Lewa — copy */}
          <div className="pt-4">
            <div className="inline-flex items-center gap-2 bg-[#EDF6FF] text-[#13274F] text-sm font-medium px-4 py-1.5 rounded-full mb-6">
              <span className="w-2 h-2 bg-[#0E9E7A] rounded-full" />
              {t.tagline}
            </div>
            <h1 className="text-5xl font-black text-slate-900 leading-tight tracking-tight mb-5">
              {t.headline1}<br />
              <span className="text-[#0E9E7A]">{t.headline2}</span>
            </h1>
            <p className="text-lg text-slate-500 mb-8 leading-relaxed">
              {t.sub}<br />
              <strong className="text-slate-700">{RATE} zł/h</strong> · bez ukrytych kosztów.
            </p>

            {/* Trust badges */}
            <div className="flex flex-wrap gap-3 mb-6">
              <div className="relative group">
                <div className="inline-flex items-center gap-1.5 bg-[#EDF6FF] text-[#13274F] text-xs font-semibold px-3 py-1.5 rounded-full cursor-pointer">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  Zweryfikowany zespół
                </div>
                <div className="absolute bottom-full left-0 mb-2 w-56 bg-[#13274F] text-white text-xs rounded-xl px-3 py-2.5 shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 leading-relaxed">
                  Każdą osobę sprawdzamy i zatwierdzamy, zanim dostanie pierwsze zlecenie.
                  <div className="absolute top-full left-4 border-4 border-transparent border-t-[#13274F]" />
                </div>
              </div>
              <div className="relative group">
                <div className="inline-flex items-center gap-1.5 bg-[#EDF6FF] text-[#13274F] text-xs font-semibold px-3 py-1.5 rounded-full cursor-pointer">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                  Gwarancja satysfakcji
                </div>
                <div className="absolute bottom-full left-0 mb-2 w-56 bg-[#13274F] text-white text-xs rounded-xl px-3 py-2.5 shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 leading-relaxed">
                  Jeśli coś pójdzie nie tak, zgłoś to w aplikacji. Gdy zawiniliśmy, posprzątamy jeszcze raz za darmo.
                  <div className="absolute top-full left-4 border-4 border-transparent border-t-[#13274F]" />
                </div>
              </div>
            </div>

            {/* Social proof */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <div className="w-7 h-7 rounded-full bg-[#EDF6FF] flex items-center justify-center shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="#0E9E7A" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                </div>
                {t.proof[0]}
              </div>
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <div className="w-7 h-7 rounded-full bg-[#EDF6FF] flex items-center justify-center shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                </div>
                {t.proof[1]}
              </div>
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <div className="w-7 h-7 rounded-full bg-[#EDF6FF] flex items-center justify-center shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                {t.proof[2]}
              </div>

              {/* Phone CTA */}
              <a href="mailto:kontakt@blino.pl" className="flex items-center gap-3 text-sm text-[#0E9E7A] font-medium hover:text-[#0c8a6a] transition-colors mt-1">
                <div className="w-7 h-7 rounded-full bg-[#EDF6FF] flex items-center justify-center shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                </div>
                kontakt@blino.pl
              </a>
            </div>
          </div>

          {/* Prawa — FORMULARZ */}
          <div className="card p-7 shadow-xl shadow-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-5">{t.orderTitle}</h2>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">{error}</div>}

            {/* Typ sprzątania */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-slate-700">{t.serviceLabel}</label>
                <button type="button" onClick={() => setShowServiceInfo(v => !v)} className="text-xs text-slate-400 hover:text-[#0E9E7A] transition-colors flex items-center gap-1 underline underline-offset-2">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  czym się różnią?
                </button>
              </div>

              {/* Service explainer panel */}
              {showServiceInfo && (
                <div className="mb-3 bg-slate-50 rounded-xl border border-slate-100 overflow-hidden">
                  <div className="grid grid-cols-2 divide-x divide-y divide-slate-100">
                    {Object.entries(SERVICE_INFO).map(([id, info]) => (
                      <div key={id} onClick={() => { pickService(id); setShowServiceInfo(false); }}
                        className={`p-3 cursor-pointer hover:bg-[#EDF6FF] transition-colors ${service === id ? 'bg-[#EDF6FF]' : ''}`}>
                        <div className="text-xs font-bold text-[#13274F] mb-0.5">{info.title}</div>
                        <div className="text-xs text-slate-500 leading-relaxed mb-1.5">{info.desc}</div>
                        <div className="text-xs text-[#0E9E7A] font-semibold">⏱ od {(minHours[id] ?? 1).toLocaleString('pl-PL')} godz.</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {services.map(s => (
                  <button
                    key={s.id}
                    onClick={() => pickService(s.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                      service === s.id
                        ? 'border-[#0E9E7A] bg-[#EDF6FF] text-[#13274F] ring-1 ring-[#0E9E7A]'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span>{s.emoji}</span> {t.services[services.findIndex(sv=>sv.id===s.id)]}
                  </button>
                ))}
              </div>
            </div>

            {/* Airbnb requirements dropdown */}
            {service === 'airbnb' && (
              <div className="mb-5 bg-[#EDF6FF] rounded-xl border border-[#0E9E7A]/20 p-4">
                <div className="text-sm font-semibold text-[#13274F] mb-2 flex items-center gap-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                  Wymagania właściciela
                </div>
                <p className="text-xs text-slate-500 mb-3">Zaznacz co ma zrobić sprzątaczka:</p>
                <div className="space-y-2">
                  {AIRBNB_REQS.map(req => (
                    <label key={req} className="flex items-center gap-2.5 cursor-pointer group">
                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all shrink-0 ${airbnbReqs.includes(req) ? 'bg-[#0E9E7A] border-[#0E9E7A]' : 'border-slate-300 group-hover:border-[#0E9E7A]'}`}
                        onClick={() => setAirbnbReqs(v => v.includes(req) ? v.filter(r => r !== req) : [...v, req])}>
                        {airbnbReqs.includes(req) && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                      </div>
                      <span className="text-sm text-slate-600">{req}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Move-out size slider */}
            {service === 'move_in_out' && (
              <div className="mb-5 bg-[#EDF6FF] rounded-xl border border-[#0E9E7A]/20 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold text-[#13274F] flex items-center gap-2">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
                    Wielkość mieszkania
                  </div>
                  <span className="text-sm font-black text-[#0E9E7A]">{sqm} m²</span>
                </div>
                <input type="range" min={20} max={200} step={5} value={sqm}
                  onChange={e => setSqm(Number(e.target.value))}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer mb-3"
                  style={{ background: `linear-gradient(to right, #0E9E7A ${(sqm-20)/180*100}%, #cbd5e1 ${(sqm-20)/180*100}%)`, accentColor: '#0E9E7A' }}
                />
                <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                  <span>20 m²</span><span>100 m²</span><span>200 m²</span>
                </div>
              </div>
            )}

            {/* Data i godzina */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.dateLabel}</label>
                <input
                  type="date"
                  value={date}
                  min={MIN_DATE()}
                  onChange={e => setDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.timeLabel}</label>
                <select value={time} onChange={e => setTime(e.target.value)} className="input-field">
                  <option value="">{t.timePlaceholder}</option>
                  {timeSlots.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            {/* Liczba godzin — suwak */}
            <div className="mb-5">
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-medium text-slate-700">{t.hoursLabel}</label>
                <span className="text-base font-black text-[#0E9E7A]">{hours}h · {price} zł</span>
              </div>
              <input
                type="range"
                min={minH}
                max={MAX_H}
                step={1}
                value={hours}
                onChange={e => setHours(Number(e.target.value))}
                className="w-full h-2 rounded-full appearance-none cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #0E9E7A ${(hours-minH)/(MAX_H-minH)*100}%, #e2e8f0 ${(hours-minH)/(MAX_H-minH)*100}%)`,
                  accentColor: '#0E9E7A',
                }}
              />
              <div className="flex justify-between mt-1 mb-3">
                {Array.from({ length: MAX_H - minH + 1 }, (_, i) => minH + i).map(h => (
                  <span key={h} className={`text-xs font-semibold ${hours === h ? 'text-[#0E9E7A]' : 'text-slate-300'}`}>{h}</span>
                ))}
              </div>
              {/* Wskazówki — toggle */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowHints(v => !v)}
                  className="text-xs text-slate-400 hover:text-[#0E9E7A] transition-colors underline underline-offset-2 mt-1"
                >
                  {t.hintLabel}
                </button>
                {showHints && (
                  <div className="mt-2 bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {t.hoursHint.map((label, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => { setHours(hintHours(t.hoursHintH[i])); setShowHints(false); }}
                          className={`text-xs transition-colors ${hours === hintHours(t.hoursHintH[i]) ? 'text-[#0E9E7A] font-bold' : 'text-slate-500 hover:text-[#0E9E7A]'}`}
                        >
                          {hintHours(t.hoursHintH[i])}h — {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Miasto + dzielnica */}
            <div className="mb-6 flex gap-3">
              <div className="flex-1">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.cityLabel}</label>
                <select
                  value={city}
                  onChange={e => { setCity(e.target.value); setDistrict(''); }}
                  className="input-field"
                >
                  <option value="">{t.cityPlaceholder}</option>
                  {CITIES_LIST.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              {city && (
                <div className="flex-1">
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">{t.districtLabel}</label>
                  <select
                    value={district}
                    onChange={e => setDistrict(e.target.value)}
                    className="input-field"
                  >
                    <option value="">{t.districtPlaceholder}</option>
                    {(CITIES_DATA[city] ?? []).map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
              )}
            </div>

            {/* CTA */}
            <button onClick={handleBook} className="btn-primary text-base">
              {t.cta(price)}
            </button>
            <p className="text-center text-xs text-slate-400 mt-3">{t.note}</p>
          </div>
        </div>
      </section>

      {/* JAK TO DZIAŁA — skrócona wersja */}
      <section className="bg-slate-50 py-16">
        <div className="max-w-4xl mx-auto px-6">
          <h2 className="text-2xl font-black text-slate-900 text-center mb-10">{t.how}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              <svg key="s1" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
              <svg key="s2" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
              <svg key="s3" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0E9E7A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
            ].map((icon, i) => (
              <div key={i} className="text-center">
                <div className="w-12 h-12 bg-[#EDF6FF] rounded-2xl flex items-center justify-center mx-auto mb-3">{icon}</div>
                <div className="text-xs font-bold text-[#0E9E7A] uppercase tracking-wider mb-1">{t.stepLabel} {i+1}</div>
                <h3 className="font-bold text-slate-900 mb-1">{t.steps[i].t}</h3>
                <p className="text-slate-500 text-sm">{t.steps[i].d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MOBILE STICKY CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white border-t border-slate-200 px-4 py-3">
        <button onClick={handleBook} className="w-full btn-primary text-base">
          {t.cta(price)}
        </button>
        <p className="text-center text-xs text-slate-400 mt-1.5">{t.note}</p>
      </div>

      {/* FOOTER */}
      <footer className="border-t border-slate-100 py-8 pb-28 lg:pb-8">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-400">
          <BlinoLogo size="sm" />
          <div className="flex items-center gap-6">
            <Link href="/praca" className="hover:text-slate-600 transition-colors">Praca</Link>
            <Link href="/regulamin" className="hover:text-slate-600 transition-colors">Regulamin</Link>
            <Link href="/polityka-prywatnosci" className="hover:text-slate-600 transition-colors">Polityka prywatności</Link>
          </div>
          <span>© {new Date().getFullYear()} Blino</span>
        </div>
      </footer>
    </main>
  );
}
