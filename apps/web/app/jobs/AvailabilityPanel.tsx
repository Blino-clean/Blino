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

const TIME_OPTIONS = Array.from({ length: 25 }, (_, i) => {
  const h = Math.floor(i / 2) + 6;
  const m = i % 2 === 0 ? '00' : '30';
  if (h > 22) return null;
  return `${String(h).padStart(2, '0')}:${m}`;
}).filter(Boolean) as string[];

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
  const [newReason, setNewReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [{ data: availRows }, { data: blockedRows }] = await Promise.all([
        supabase.from('cleaner_availability').select('*').eq('cleaner_id', cleanerId),
        supabase.from('cleaner_unavailability').select('*').eq('cleaner_id', cleanerId).gte('blocked_date', new Date().toISOString().split('T')[0]),
      ]);

      if (availRows?.length) {
        setAvail(DAYS.map(d => {
          const row = availRows.find((r: any) => r.day_of_week === d.id);
          return row
            ? { id: row.id, day_of_week: d.id, start_time: row.start_time, end_time: row.end_time, enabled: true }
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
    setSaving(true);
    // Usuń wszystkie stare wpisy i wstaw nowe
    await supabase.from('cleaner_availability').delete().eq('cleaner_id', cleanerId);
    const toInsert = avail
      .filter(a => a.enabled)
      .map(a => ({
        cleaner_id:  cleanerId,
        day_of_week: a.day_of_week,
        start_time:  a.start_time,
        end_time:    a.end_time,
      }));
    if (toInsert.length) {
      await supabase.from('cleaner_availability').insert(toInsert);
    }
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  async function addBlock() {
    if (!newBlock) return;
    const { data } = await supabase
      .from('cleaner_unavailability')
      .insert({ cleaner_id: cleanerId, blocked_date: newBlock, reason: newReason || null })
      .select('id, blocked_date, reason')
      .single();
    if (data) {
      setBlocked(prev => [...prev, data].sort((a, b) => a.blocked_date.localeCompare(b.blocked_date)));
    }
    setNewBlock('');
    setNewReason('');
  }

  async function removeBlock(id: string) {
    await supabase.from('cleaner_unavailability').delete().eq('id', id);
    setBlocked(prev => prev.filter(b => b.id !== id));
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
        <h3 className="font-bold text-slate-800 mb-1">Dni wolne / blokady</h3>
        <p className="text-xs text-slate-500 mb-4">Urlop, choroba lub inna nieobecność — algorytm nie przypisze Ci wtedy zlecenia</p>

        {/* Dodaj blokadę */}
        <div className="flex gap-2 mb-4">
          <input
            type="date"
            value={newBlock}
            min={new Date().toISOString().split('T')[0]}
            onChange={e => setNewBlock(e.target.value)}
            className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-green-400"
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
            + Dodaj
          </button>
        </div>

        {/* Lista blokad */}
        {blocked.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-4">Brak zaplanowanych nieobecności</p>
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
                <button
                  onClick={() => b.id && removeBlock(b.id)}
                  className="text-red-400 hover:text-red-600 text-sm font-bold"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Info o algorytmie */}
      <div className="bg-[#EDF6FF] border border-[#c8e6f5] rounded-xl p-4 text-sm text-[#13274F]">
        <p className="font-semibold mb-1">Jak działa algorytm?</p>
        <p className="text-xs text-[#13274F]">
          Zlecenia są przypisywane automatycznie po opłaceniu przez klienta. Algorytm bierze pod uwagę Twoją dostępność, miasto i ocenę klientów. Im wyższa ocena, tym więcej zleceń. 🌟
        </p>
      </div>
    </div>
  );
}
