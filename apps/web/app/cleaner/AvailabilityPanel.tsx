'use client';
/**
 * Panel dostępności sprzątaczki.
 * Pozwala ustawić dni tygodnia i godziny pracy,
 * oraz dodać jednorazowe blokady (urlop, choroba).
 */
import { useState, useEffect } from 'react';
import { getSupabaseClient } from '../../lib/supabase-client';

const DAYS = [
  { id: 1, label: 'Poniedziałek', short: 'Pn' },
  { id: 2, label: 'Wtorek',       short: 'Wt' },
  { id: 3, label: 'Środa',        short: 'Śr' },
  { id: 4, label: 'Czwartek',     short: 'Cz' },
  { id: 5, label: 'Piątek',       short: 'Pt' },
  { id: 6, label: 'Sobota',       short: 'So' },
  { id: 0, label: 'Niedziela',    short: 'Nd' },
];

const TIME_OPTIONS = Array.from({ length: 33 }, (_, i) => // 06:00–22:00 co pół godziny
  `${String(Math.floor(i / 2) + 6).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

type Avail = {
  id?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  enabled: boolean;
};

type BlockedDate = {
  id?: string;
  blocked_date: string;
  reason?: string;
};

export default function AvailabilityPanel({ cleanerId }: { cleanerId: string }) {
  const supabase = getSupabaseClient();
  const [avail, setAvail] = useState<Avail[]>(
    DAYS.map(d => ({ day_of_week: d.id, start_time: '08:00', end_time: '18:00', enabled: false }))
  );
  const [blocked, setBlocked] = useState<BlockedDate[]>([]);
  const [newBlock, setNewBlock] = useState('');
  const [newBlockTo, setNewBlockTo] = useState('');
  const [requests, setRequests] = useState<{ id: string; date_from: string; date_to: string; reason: string | null; status: string }[]>([]);
  const [reqMsg, setReqMsg] = useState('');
  const [newReason, setNewReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data: reqRows } = await supabase.from('cleaner_leave_requests')
        .select('id, date_from, date_to, reason, status').eq('cleaner_id', cleanerId)
        .order('created_at', { ascending: false }).limit(20);
      setRequests(reqRows ?? []);
      const [{ data: availRows }, { data: blockedRows }] = await Promise.all([
        supabase.from('cleaner_availability').select('*').eq('cleaner_id', cleanerId),
        supabase.from('cleaner_unavailability').select('*').eq('cleaner_id', cleanerId).gte('blocked_date', new Date().toISOString().split('T')[0]),
      ]);

      if (availRows?.length) {
        setAvail(DAYS.map(d => {
          const row = availRows.find((r: any) => r.day_of_week === d.id);
          return row
            ? { id: row.id, day_of_week: d.id, start_time: row.start_time.slice(0, 5), end_time: row.end_time.slice(0, 5), enabled: true }
            : { day_of_week: d.id, start_time: '08:00', end_time: '18:00', enabled: false };
        }));
      }
      setBlocked((blockedRows ?? []).map((r: any) => ({
        id: r.id,
        blocked_date: r.blocked_date,
        reason: r.reason,
      })));
      setLoading(false);
    }
    load();
  }, [cleanerId, supabase]);

  function toggleDay(dayId: number) {
    setAvail(prev => prev.map(a =>
      a.day_of_week === dayId ? { ...a, enabled: !a.enabled } : a
    ));
  }

  function updateTime(dayId: number, field: 'start_time' | 'end_time', val: string) {
    setAvail(prev => prev.map(a =>
      a.day_of_week === dayId ? { ...a, [field]: val } : a
    ));
  }

  async function saveAvailability() {
    setSaveError('');
    const days = avail.filter(a => a.enabled);
    if (days.some(a => a.end_time <= a.start_time)) { setSaveError('Godzina końca musi być późniejsza niż początku.'); return; }
    setSaving(true);
    // Najpierw zapis zaznaczonych dni, potem usunięcie odznaczonych: błąd w połowie nie kasuje całego grafiku
    let error = days.length ? (await supabase.from('cleaner_availability').upsert(
      days.map(a => ({ cleaner_id: cleanerId, day_of_week: a.day_of_week, start_time: a.start_time, end_time: a.end_time })),
      { onConflict: 'cleaner_id,day_of_week' })).error : null;
    const off = avail.filter(a => !a.enabled).map(a => a.day_of_week);
    if (!error && off.length) {
      error = (await supabase.from('cleaner_availability').delete().eq('cleaner_id', cleanerId).in('day_of_week', off)).error;
    }
    setSaving(false);
    if (error) { setSaveError('Nie udało się zapisać grafiku. Spróbuj ponownie.'); return; }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  async function addBlock() {
    if (!newBlock) return;
    const end = newBlockTo && newBlockTo >= newBlock ? newBlockTo : newBlock;
    setReqMsg('');
    const { data, error } = await supabase
      .from('cleaner_leave_requests')
      .insert({ cleaner_id: cleanerId, date_from: newBlock, date_to: end, reason: newReason || null })
      .select('id, date_from, date_to, reason, status')
      .single();
    if (error) { setReqMsg('Nie udało się wysłać wniosku. Sprawdź daty (max 60 dni).'); return; }
    if (data) setRequests(prev => [data, ...prev]);
    setReqMsg('Wniosek wysłany. Urlop zacznie obowiązywać po zatwierdzeniu przez administratora.');
    setNewBlock(''); setNewBlockTo(''); setNewReason('');
  }

  async function cancelRequest(id: string) {
    await supabase.from('cleaner_leave_requests').delete().eq('id', id);
    setRequests(prev => prev.filter(r => r.id !== id));
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-8 h-8 rounded-full border-4 border-green-100 border-t-green-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* Tygodniowy grafik */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-800">Mój grafik tygodniowy</h3>
            <p className="text-xs text-slate-500 mt-0.5">Zaznacz dni i godziny w których jesteś dostępna</p>
          </div>
          <button
            onClick={saveAvailability}
            disabled={saving}
            className="px-4 py-2 bg-green-600 text-white text-sm font-bold rounded-xl disabled:opacity-60"
          >
            {saved ? '✓ Zapisano' : saving ? 'Zapisuję…' : 'Zapisz'}
          </button>
        </div>

        {saveError && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3">{saveError}</p>}
        <p className="text-xs text-slate-500 mb-3">
          {avail.some(a => a.enabled) ? 'Dostajesz oferty tylko w zaznaczonych dniach i godzinach.' : 'Nic nie zaznaczono: traktujemy Cię jako dostępną codziennie.'}
        </p>
        <div className="space-y-2">
          {DAYS.map(d => {
            const a = avail.find(a => a.day_of_week === d.id)!;
            return (
              <div key={d.id} className={`rounded-xl border transition-all ${
                a.enabled ? 'border-green-200 bg-green-50' : 'border-slate-100 bg-slate-50'
              }`}>
                <div className="flex items-center gap-3 p-3">
                  {/* Toggle */}
                  <button
                    onClick={() => toggleDay(d.id)}
                    className={`w-10 h-5 rounded-full transition-colors relative flex-shrink-0 ${
                      a.enabled ? 'bg-green-500' : 'bg-slate-200'
                    }`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${
                      a.enabled ? 'left-5' : 'left-0.5'
                    }`} />
                  </button>

                  {/* Nazwa dnia */}
                  <span className={`w-24 text-sm font-semibold ${a.enabled ? 'text-slate-800' : 'text-slate-400'}`}>
                    {d.label}
                  </span>

                  {/* Godziny */}
                  {a.enabled ? (
                    <div className="flex items-center gap-2 flex-1">
                      <select
                        value={a.start_time}
                        onChange={e => updateTime(d.id, 'start_time', e.target.value)}
                        className="text-xs border border-green-200 rounded-lg px-2 py-1 bg-white text-slate-700"
                      >
                        {TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <span className="text-xs text-slate-400">–</span>
                      <select
                        value={a.end_time}
                        onChange={e => updateTime(d.id, 'end_time', e.target.value)}
                        className="text-xs border border-green-200 rounded-lg px-2 py-1 bg-white text-slate-700"
                      >
                        {TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 flex-1">niedostępna</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Blokady jednorazowe */}
      <div className="card p-5">
        <h3 className="font-bold text-slate-800 mb-1">Urlop / dni wolne</h3>
        <p className="text-xs text-slate-500 mb-4">Złóż wniosek o urlop. Po zatwierdzeniu przez administratora algorytm nie przypisze Ci wtedy zleceń.</p>

        {/* Dodaj blokadę */}
        <div className="flex flex-wrap gap-2 mb-1">
          <input
            type="date"
            value={newBlock}
            min={new Date().toISOString().split('T')[0]}
            onChange={e => { setNewBlock(e.target.value); if (newBlockTo && newBlockTo < e.target.value) setNewBlockTo(''); }}
            className="flex-1 min-w-[130px] border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-green-400"
          />
          <input
            type="date"
            value={newBlockTo}
            min={newBlock || new Date().toISOString().split('T')[0]}
            onChange={e => setNewBlockTo(e.target.value)}
            title="Do (opcjonalnie)"
            className="flex-1 min-w-[130px] border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-green-400"
          />
          <input
            type="text"
            placeholder="Powód (opcjonalnie)"
            value={newReason}
            onChange={e => setNewReason(e.target.value)}
            className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-green-400"
          />
          <button
            onClick={addBlock}
            disabled={!newBlock}
            className="px-4 py-2 bg-slate-800 text-white text-sm font-bold rounded-xl disabled:opacity-40"
          >
            Wyślij wniosek
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-4">Pole „do” jest opcjonalne — wypełnij je, jeśli to urlop na kilka dni.</p>

        {reqMsg && <p className="text-xs text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2 mb-3">{reqMsg}</p>}
        {requests.length > 0 && (
          <div className="space-y-2 mb-4">
            <p className="text-xs font-semibold text-slate-600">Twoje wnioski</p>
            {requests.map(r => (
              <div key={r.id} className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5 gap-2">
                <span className="text-sm text-slate-800">
                  {r.date_from === r.date_to ? r.date_from : `${r.date_from} – ${r.date_to}`}{r.reason ? ` · ${r.reason}` : ''}
                </span>
                <span className="flex items-center gap-2 flex-shrink-0">
                  <span className={`text-xs font-semibold ${r.status === 'approved' ? 'text-green-700' : r.status === 'rejected' ? 'text-red-600' : 'text-amber-600'}`}>
                    {r.status === 'approved' ? 'Zatwierdzony' : r.status === 'rejected' ? 'Odrzucony' : 'Oczekuje'}
                  </span>
                  {r.status === 'pending' && <button onClick={() => cancelRequest(r.id)} className="text-red-400 hover:text-red-600 text-sm font-bold">✕</button>}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Lista zatwierdzonych blokad */}
        {blocked.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-4">Brak zatwierdzonych nieobecności</p>
        ) : (
          <div className="space-y-2">
            {blocked.map(b => (
              <div key={b.id} className="flex items-center justify-between bg-red-50 border border-red-100 rounded-xl px-4 py-2.5">
                <div>
                  <span className="text-sm font-semibold text-slate-800">
                    {new Date(b.blocked_date).toLocaleDateString('pl-PL', {
                      weekday: 'long', day: 'numeric', month: 'long'
                    })}
                  </span>
                  {b.reason && (
                    <span className="text-xs text-slate-500 ml-2">· {b.reason}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Info o algorytmie */}
      <div className="bg-[#EDF6FF] border border-[#c8e6f5] rounded-xl p-4 text-sm text-[#13274F]">
        <p className="font-semibold mb-1">Skąd biorą się oferty?</p>
        <p className="text-xs text-[#13274F]">
          Gdy klient opłaci zlecenie, oferta trafia do osoby, która obsługuje jego dzielnicę, pracuje w tych godzinach i ma najwyższą ocenę. Masz 15–30 minut na odpowiedź.
        </p>
      </div>
    </div>
  );
}
