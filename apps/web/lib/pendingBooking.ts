/** Zamówienie zaczęte na stronie głównej: czeka w przeglądarce, aż klient założy konto i potwierdzi e-mail (maks. 24 h). */
const KEY = 'blino_pending_booking';
export type PendingBooking = { date: string; time: string; hours: number; service: string; city: string; district: string; notes?: string };

export function savePending(b: PendingBooking) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...b, savedAt: Date.now() })); } catch {}
}
export function readPending(): PendingBooking | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const b = JSON.parse(raw);
    if (Date.now() - b.savedAt < 24 * 3600 * 1000) return b;
    localStorage.removeItem(KEY);
  } catch {}
  return null;
}
export function clearPending() {
  try { localStorage.removeItem(KEY); } catch {}
}
