'use client';
import { useEffect, useState } from 'react';
import { getSupabaseClient } from './supabase-client';

// Ustawienia firmy edytowane w panelu admina (tabela app_settings).
// Wartości domyślne obowiązują, dopóki ustawienia się nie wczytają albo gdy tabeli jeszcze nie ma.
export const DEFAULT_SETTINGS = { rate: 75, sameDayFee: 30, sameDayLeadMin: 120, cleanerShare: 0.82, suppliesFee: 20 };

export function useSettings() {
  const [s, setS] = useState(DEFAULT_SETTINGS);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await getSupabaseClient().from('app_settings').select('key, value');
        if (!alive || !data) return;
        const m: Record<string, number> = {};
        data.forEach((r: any) => { m[r.key] = Number(r.value); });
        setS({
          rate: m.hourly_rate > 0 ? m.hourly_rate : DEFAULT_SETTINGS.rate,
          sameDayFee: m.same_day_fee >= 0 ? m.same_day_fee : DEFAULT_SETTINGS.sameDayFee,
          sameDayLeadMin: m.same_day_min_hours >= 0 ? Math.round(m.same_day_min_hours * 60) : DEFAULT_SETTINGS.sameDayLeadMin,
          cleanerShare: m.cleaner_share > 0 && m.cleaner_share <= 1 ? m.cleaner_share : DEFAULT_SETTINGS.cleanerShare,
          suppliesFee: m.supplies_fee >= 0 ? m.supplies_fee : DEFAULT_SETTINGS.suppliesFee,
        });
      } catch {}
    })();
    return () => { alive = false; };
  }, []);
  return s;
}
