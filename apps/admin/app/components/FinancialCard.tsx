interface Props {
  label: string;
  value: string | number;
  sub?: string;
  accent?: boolean;
  warn?: boolean;
}

export default function FinancialCard({ label, value, sub, accent, warn }: Props) {
  return (
    <div className={`rounded-xl p-5 ${accent ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200'}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide mb-1 ${accent ? 'text-blue-200' : 'text-gray-500'}`}>
        {label}
      </p>
      <p className={`text-2xl font-bold ${warn ? 'text-amber-500' : accent ? 'text-white' : 'text-gray-900'}`}>
        {value}
      </p>
      {sub && (
        <p className={`text-xs mt-1 ${accent ? 'text-blue-200' : 'text-gray-500'}`}>{sub}</p>
      )}
    </div>
  );
}
