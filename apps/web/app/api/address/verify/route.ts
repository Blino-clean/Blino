export const dynamic = 'force-dynamic';
/**
 * POST /api/address/verify  { street, city, district }
 * Sprawdza w OpenStreetMap (Nominatim), czy ulica leży w wybranej dzielnicy.
 * Zwraca: { status: 'ok' | 'mismatch' | 'unknown', actual?: string }
 *  - ok       → ulica jest w tej dzielnicy
 *  - mismatch → ulica jest w innej dzielnicy (actual = nazwa znaleziona)
 *  - unknown  → nie udało się ustalić (nie blokujemy klienta)
 */
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

const norm = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
    .replace(/^dzielnica\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

export async function POST(req: NextRequest): Promise<NextResponse> {
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let street = '', city = '', district = '';
  try {
    const b = await req.json();
    street = String(b.street ?? '').slice(0, 120);
    city = String(b.city ?? '').slice(0, 60);
    district = String(b.district ?? '').slice(0, 60);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!street || !city || !district) return NextResponse.json({ status: 'unknown' });
  if (!/\d/.test(street)) return NextResponse.json({ status: 'nonumber' });

  try {
    const url =
      'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=pl&q=' +
      encodeURIComponent(`${street}, ${city}`);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Blino/1.0 (kontakt@blino.pl)', 'Accept-Language': 'pl' },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ status: 'unknown' });
    const results: any[] = await res.json();

    const want = norm(district);
    const found: string[] = [];
    for (const r of results) {
      const a = r.address ?? {};
      for (const key of ['city_district', 'suburb', 'borough', 'quarter', 'neighbourhood']) {
        if (a[key]) found.push(String(a[key]));
      }
    }
    if (found.length === 0) return NextResponse.json({ status: 'unknown' });
    for (const f of found) {
      const n = norm(f);
      if (n === want || n.includes(want) || want.includes(n)) return NextResponse.json({ status: 'ok' });
    }
    return NextResponse.json({ status: 'mismatch', actual: found[0] });
  } catch {
    return NextResponse.json({ status: 'unknown' });
  }
}
