export const dynamic = 'force-dynamic';
/**
 * POST /api/email
 * Wysyła emaile transakcyjne przez Resend.
 * Wymaga albo zalogowanego usera (sesja Supabase) albo klucza serwisowego
 * w nagłówku X-Service-Key — żeby zewnętrzny ruch nie mógł spamować maili.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { emailRatelimit, getIp, tooManyRequests } from '../../../lib/ratelimit';

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = 'blino <powiadomienia@blino.pl>';
const SERVICE_KEY = process.env.EMAIL_SERVICE_KEY; // wewnętrzny klucz dla server-to-server

async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: FROM_EMAIL, to, subject, html }),
  });
  return res.ok;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // Auth: zalogowany user LUB wewnętrzny klucz serwisowy
  const serviceKeyHeader = req.headers.get('x-service-key');
  const isServiceCall = !!SERVICE_KEY && serviceKeyHeader === SERVICE_KEY;

  // Rate limit tylko dla ruchu zewnętrznego (zadania serwerowe, np. przypomnienia, wysyłają wiele maili naraz)
  if (!isServiceCall) {
    const { success } = await emailRatelimit.limit(getIp(req));
    if (!success) return tooManyRequests();
  }

  if (!RESEND_API_KEY) {
    return NextResponse.json({ error: 'No API key' }, { status: 500 });
  }

  if (!isServiceCall) {
    const cookieStore = cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll() } }
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  let type: string;
  let data: Record<string, string>;
  try {
    const body = await req.json() as { type?: string; data?: Record<string, string> };
    type = body.type ?? '';
    data = body.data ?? {};
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (type === 'booking_confirmed') {
    const { email, name, date, time, address, price } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#13274F">✅ Zamówienie potwierdzone</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Twoje zamówienie zostało przyjęte!</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0">
          <tr><td style="padding:8px;color:#64748b">📅 Data:</td><td style="padding:8px"><strong>${date}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">🕐 Godzina:</td><td style="padding:8px"><strong>${time}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">📍 Adres:</td><td style="padding:8px"><strong>${address}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">💰 Kwota:</td><td style="padding:8px"><strong>${price} zł</strong></td></tr>
        </table>
        <p style="color:#64748b;font-size:14px">Wkrótce przydzielimy Ci zespół i otrzymasz potwierdzenie.</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '✅ Zamówienie potwierdzone – blino', html);
  }

  if (type === 'cleaner_assigned') {
    const { email, name, cleanerName, cleanerPhone, date, time } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#13274F">🧹 Zespół przydzielony</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Do Twojego zlecenia został przydzielony nasz zespół:</p>
        <div style="background:#EDF6FF;border-radius:12px;padding:20px;margin:20px 0">
          <p style="margin:0;font-size:18px;font-weight:bold">${cleanerName}</p>
          <p style="margin:8px 0 0;color:#0E9E7A">📱 ${cleanerPhone}</p>
        </div>
        <p style="color:#64748b">📅 <strong>${date}</strong> o <strong>${time}</strong></p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '🧹 Zespół przydzielony – blino', html);
  }

  if (type === 'booking_reminder') {
    const { email, name, date, time, cleanerName } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#13274F">⏰ Przypomnienie o sprzątaniu</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Przypominamy o jutrzejszym sprzątaniu:</p>
        <p>📅 <strong>${date}</strong> o <strong>${time}</strong></p>
        ${cleanerName ? `<p>🧹 Zespół: <strong>${cleanerName}</strong></p>` : ''}
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '⏰ Jutro masz sprzątanie – blino', html);
  }

  if (type === 'booking_cancelled') {
    const { email, name, date, time, address } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#dc2626">❌ Zamówienie anulowane</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Twoje zamówienie zostało anulowane.</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0">
          <tr><td style="padding:8px;color:#64748b">📅 Data:</td><td style="padding:8px"><strong>${date}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">🕐 Godzina:</td><td style="padding:8px"><strong>${time}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">📍 Adres:</td><td style="padding:8px"><strong>${address}</strong></td></tr>
        </table>
        <p style="color:#64748b;font-size:14px">Jeśli to pomyłka lub chcesz zamówić ponownie, zapraszamy na <a href="https://blino.pl">blino.pl</a>.</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '❌ Zamówienie anulowane – blino', html);
  }

  if (type === 'welcome') {
    const { email, name } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#13274F">👋 Witaj w blino!</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Cieszmy się, że jesteś z nami! Twoje konto zostało założone i możesz już zamawiać sprzątanie.</p>
        <a href="https://blino.pl/booking/new" style="display:inline-block;background:#0E9E7A;color:white;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold;margin:16px 0">Zamów pierwsze sprzątanie →</a>
        <p style="color:#64748b;font-size:14px">Masz pytania? Napisz do nas na <a href="mailto:pomoc@blino.pl">pomoc@blino.pl</a></p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '👋 Witaj w blino!', html);
  }

  return NextResponse.json({ ok: true });
}
