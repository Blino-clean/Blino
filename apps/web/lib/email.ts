/** Wysyłka e-maili ze strony (Resend). Tylko po stronie serwera. */
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export type Mail = {
  subject: string;
  title: string;
  name?: string | null;
  text: string;
  rows?: [string, unknown][];
  button?: { href: string; label: string };
};

export async function sendEmail(to: string, m: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error('[email] brak RESEND_API_KEY'); return false; }
  const rows = (m.rows ?? []).filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:8px;color:#64748b">${esc(k)}</td><td style="padding:8px"><strong>${esc(v)}</strong></td></tr>`).join('');
  const html = `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#1e293b">
    <h2 style="color:#13274F">${esc(m.title)}</h2>
    <p>Cześć${m.name ? ` <strong>${esc(m.name)}</strong>` : ''},</p>
    <p>${esc(m.text)}</p>
    ${rows ? `<table style="width:100%;border-collapse:collapse;margin:20px 0">${rows}</table>` : ''}
    ${m.button ? `<a href="${m.button.href}" style="display:inline-block;background:#0E9E7A;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold;margin:12px 0">${esc(m.button.label)}</a>` : ''}
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/>
    <p style="color:#94a3b8;font-size:12px">Blino · <a href="https://blino.pl">blino.pl</a> · pytania: <a href="mailto:kontakt@blino.pl">kontakt@blino.pl</a></p>
  </div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Blino <powiadomienia@blino.pl>', to, subject: m.subject, html }),
    });
    if (!res.ok) console.error('[email]', res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error('[email]', e);
    return false;
  }
}
