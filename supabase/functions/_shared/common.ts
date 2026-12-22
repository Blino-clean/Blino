/** Wspólne elementy funkcji Blino: odpowiedzi, autoryzacja, e-mail, czas warszawski. */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
export const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
export const APP_URL = Deno.env.get('APP_URL') ?? 'https://blino.pl';
const ADMIN_EMAIL = Deno.env.get('ADMIN_ALERT_EMAIL') ?? 'kontakt@blino.pl';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

export const adminDb = () => createClient(SUPABASE_URL, SERVICE_KEY);

// ── Autoryzacja ────────────────────────────────────────────────────────────
export type Caller = { server: true } | { server: false; id: string; isAdmin: boolean };

/** Kto woła: serwer (sekret cron albo klucz serwisowy), zalogowany użytkownik czy nikt (null). */
export async function getCaller(req: Request): Promise<Caller | null> {
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (cronSecret && req.headers.get('x-cron-secret') === cronSecret) return { server: true };

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  if (token === SERVICE_KEY) return { server: true };

  const db = adminDb();
  const { data } = await db.auth.getUser(token);
  if (data?.user) {
    const { data: prof } = await db.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
    return { server: false, id: data.user.id, isAdmin: ['manager', 'owner'].includes(prof?.role ?? '') };
  }
  // Strona (Vercel) może mieć inny, ale też prawdziwy klucz serwisowy: sprawdzamy, czy ma uprawnienia administracyjne.
  try {
    const { error } = await createClient(SUPABASE_URL, token).auth.admin.listUsers({ page: 1, perPage: 1 });
    if (!error) return { server: true };
  } catch { /* zły klucz */ }
  return null;
}

/** Wywołanie innej funkcji Blino z uprawnieniami serwera. */
export async function callFunction(name: string, body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

// ── Czas ───────────────────────────────────────────────────────────────────
/** Data i godzina wizyty (czas warszawski) jako znacznik czasu. */
export function warsawMs(date: string, time: string): number {
  const guess = Date.parse(`${date}T${String(time).slice(0, 5)}:00Z`);
  const shown = Date.parse(new Date(guess).toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' }).replace(' ', 'T') + 'Z');
  return guess - (shown - guess);
}
export const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' });
export const hourLabel = (iso: string | number) =>
  new Date(iso).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });

// ── E-mail ─────────────────────────────────────────────────────────────────
export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Tabelka szczegółów; wartości są zabezpieczane przed HTML. */
export const details = (rows: [string, unknown][]) =>
  `<div style="background:#f8fafc;border-radius:12px;padding:16px 20px;margin:20px 0">${rows
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `<p style="margin:4px 0;color:#334155"><strong>${k}:</strong> ${esc(v)}</p>`).join('')}</div>`;
export const button = (href: string, label: string, color = '#0E9E7A') =>
  `<a href="${href}" style="display:inline-block;background:${color};color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;margin:4px 8px 4px 0">${label}</a>`;

export async function sendEmail(to: string | null | undefined, subject: string, title: string, bodyHtml: string): Promise<boolean> {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key || !to) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Blino <powiadomienia@blino.pl>', to, subject,
        html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#1e293b">
          <h2 style="color:#13274F">${title}</h2>${bodyHtml}
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
          <p style="color:#94a3b8;font-size:12px">Blino · <a href="https://blino.pl">blino.pl</a> · pytania: <a href="mailto:kontakt@blino.pl">kontakt@blino.pl</a></p></div>`,
      }),
    });
    if (!res.ok) console.error('[email]', res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error('[email]', e);
    return false;
  }
}
export const alertAdmin = (subject: string, bodyHtml: string) => sendEmail(ADMIN_EMAIL, subject, subject, bodyHtml);

/** E-mail konta (z auth.users). */
export async function emailOf(db: ReturnType<typeof adminDb>, userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const { data } = await db.auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}
