'use client';
import { useEffect, useState } from 'react';
import { getFinancialOverview } from '@blino/api';
import type { FinancialStats } from '@blino/types';

export default function StatsChart() {
  const [stats, setStats] = useState<FinancialStats[]>([]);

  useEffect(() => {
    getFinancialOverview().then(d => setStats((d || []).slice(0, 6).reverse()));
  }, []);

  if (stats.length === 0) return null;

  const maxGross = Math.max(...stats.map(s => s.gross_revenue), 1);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h2 className="text-base font-bold text-gray-900 mb-6">Obroty miesięczne</h2>

      {/* Bar chart */}
      <div className="flex items-end gap-3 h-40 mb-6">
        {stats.map(s => {
          const grossH = (s.gross_revenue / maxGross) * 100;
          const blinoH = (s.blino_revenue / maxGross) * 100;
          const month = new Date(s.month + '-01').toLocaleDateString('pl-PL', { month: 'short' });
          return (
            <div key={s.month} className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full flex flex-col justify-end" style={{ height: '120px' }}>
                <div className="w-full relative rounded-t overflow-hidden" style={{ height: `${grossH}%`, minHeight: 4, backgroundColor: '#dbeafe' }}>
                  <div className="absolute bottom-0 left-0 right-0 rounded-t" style={{ height: `${(blinoH / grossH) * 100}%`, backgroundColor: '#2563EB' }} />
                </div>
              </div>
              <span className="text-xs text-gray-500 font-medium">{month}</span>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex gap-4 mb-4 text-xs">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-blue-600 inline-block" /> Prowizja Blino</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-blue-100 inline-block" /> Obrót brutto</span>
      </div>

      {/* Stats table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="text-left py-2 text-xs text-gray-500 font-semibold">Miesiąc</th>
              <th className="text-right py-2 text-xs text-gray-500 font-semibold">Zlecenia</th>
              <th className="text-right py-2 text-xs text-gray-500 font-semibold">Obrót</th>
              <th className="text-right py-2 text-xs text-gray-500 font-semibold">Prowizja</th>
              <th className="text-right py-2 text-xs text-gray-500 font-semibold">Śr. wartość</th>
              <th className="text-right py-2 text-xs text-gray-500 font-semibold">Ocena</th>
            </tr>
          </thead>
          <tbody>
            {[...stats].reverse().map(s => (
              <tr key={s.month} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2 font-medium">{new Date(s.month + '-01').toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}</td>
                <td className="py-2 text-right">{s.completed_bookings}</td>
                <td className="py-2 text-right">{s.gross_revenue.toFixed(0)} zł</td>
                <td className="py-2 text-right text-blue-600 font-semibold">{s.blino_revenue.toFixed(0)} zł</td>
                <td className="py-2 text-right">{s.avg_order_value.toFixed(0)} zł</td>
                <td className="py-2 text-right">⭐ {s.avg_rating?.toFixed(1) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
