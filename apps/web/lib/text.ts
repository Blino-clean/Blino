/**
 * Normalizacja tekstu do porównań i wyszukiwania: małe litery, bez polskich znaków
 * (ą→a, ć→c, ę→e, ł→l, ń→n, ó→o, ś→s, ź/ż→z) i bez diakrytyków w ogóle,
 * myślnik i wielokrotne spacje traktowane jak jedna spacja.
 * Dzięki temu "polnoc" znajduje "Północ", "Praga-Polnoc" = "Praga Północ".
 */
export function norm(v: unknown): string {
  return String(v ?? '')
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-_\s]+/g, ' ')
    .trim();
}

/** Czy tekst zawiera frazę, ignorując wielkość liter i polskie znaki. */
export function includesNorm(text: unknown, query: unknown): boolean {
  const q = norm(query);
  return q === '' || norm(text).includes(q);
}
