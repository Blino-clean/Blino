import { NextRequest, NextResponse } from 'next/server';
import { emailRatelimit, getIp, tooManyRequests } from '../../../lib/ratelimit';

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = 'blino <powiadomienia@blino.pl>';

async function sendEmail(to: string, subject: string, html: string) {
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

export async function POST(req: NextRequest) {
  // Rate limit: 10 requests per minute per IP
  const { success } = await emailRatelimit.limit(getIp(req));
  if (!success) return tooManyRequests();

  const { type, data } = await req.json();

  if (!RESEND_API_KEY) {
    return NextResponse.json({ error: 'No API key' }, { status: 500 });
  }

  if (type === 'booking_confirmed') {
    const { email, name, date, time, address, price } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#2563eb">✅ Zamówienie potwierdzone</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Twoje zamówienie zostało przyjęte!</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0">
          <tr><td style="padding:8px;color:#64748b">📅 Data:</td><td style="padding:8px"><strong>${date}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">🕐 Godzina:</td><td style="padding:8px"><strong>${time}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">📍 Adres:</td><td style="padding:8px"><strong>${address}</strong></td></tr>
          <tr><td style="padding:8px;color:#64748b">💰 Kwota:</td><td style="padding:8px"><strong>${price} zł</strong></td></tr>
        </table>
        <p style="color:#64748b;font-size:14px">Wkrótce przydzielimy Ci sprzątaczkę i otrzymasz potwierdzenie.</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '✅ Zamówienie potwierdzone – blino', html);
  }

  if (type === 'cleaner_assigned') {
    const { email, name, cleanerName, cleanerPhone, date, time } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#2563eb">🧹 Sprzątaczka przydzielona</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Do Twojego zlecenia została przydzielona sprzątaczka:</p>
        <div style="background:#f0f9ff;border-radius:12px;padding:20px;margin:20px 0">
          <p style="margin:0;font-size:18px;font-weight:bold">${cleanerName}</p>
          <p style="margin:8px 0 0;color:#2563eb">📱 ${cleanerPhone}</p>
        </div>
        <p style="color:#64748b">📅 <strong>${date}</strong> o <strong>${time}</strong></p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '🧹 Sprzątaczka przydzielona – blino', html);
  }

  if (type === 'booking_reminder') {
    const { email, name, date, time, cleanerName } = data;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#2563eb">⏰ Przypomnienie o sprzątaniu</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Przypominamy o jutrzejszym sprzątaniu:</p>
        <p>📅 <strong>${date}</strong> o <strong>${time}</strong></p>
        ${cleanerName ? `<p>🧹 Sprzątaczka: <strong>${cleanerName}</strong></p>` : ''}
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
        <h2 style="color:#2563eb">👋 Witaj w blino!</h2>
        <p>Cześć <strong>${name}</strong>,</p>
        <p>Cieszmy się, że jesteś z nami! Twoje konto zostało założone i możesz już zamawiać sprzątanie.</p>
        <a href="https://blino.pl/booking/new" style="display:inline-block;background:#2563eb;color:white;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold;margin:16px 0">Zamów pierwsze sprzątanie →</a>
        <p style="color:#64748b;font-size:14px">Masz pytania? Napisz do nas na <a href="mailto:pomoc@blino.pl">pomoc@blino.pl</a></p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
        <p style="color:#94a3b8;font-size:12px">blino — czysto, szybko, pewnie | <a href="https://blino.pl">blino.pl</a></p>
      </div>`;
    await sendEmail(email, '👋 Witaj w blino!', html);
  }

  return NextResponse.json({ ok: true });
}
