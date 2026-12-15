import React from 'react';

export default function RiskDistributionChart({ distribution = [], total = 0 }) {
  const safeTotal = total > 0 ? total : 1;

  const low = distribution.find((d) => d.level === 'LOW')?.count || 0;
  const medium = distribution.find((d) => d.level === 'MEDIUM')?.count || 0;
  const high = distribution.find((d) => d.level === 'HIGH')?.count || 0;

  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  const lowLen = total > 0 ? (low / safeTotal) * circumference : 0;
  const medLen = total > 0 ? (medium / safeTotal) * circumference : 0;
  const highLen = total > 0 ? (high / safeTotal) * circumference : 0;

  const items = [
    {
      label: 'Low Risk (0–29)',
      count: low,
      pct: total > 0 ? Math.round((low / total) * 100) : 0,
      barClass: 'bg-emerald-500',
      dotClass: 'bg-emerald-500',
    },
    {
      label: 'Medium Risk (30–59)',
      count: medium,
      pct: total > 0 ? Math.round((medium / total) * 100) : 0,
      barClass: 'bg-amber-500',
      dotClass: 'bg-amber-500',
    },
    {
      label: 'High Risk (60–100)',
      count: high,
      pct: total > 0 ? Math.round((high / total) * 100) : 0,
      barClass: 'bg-rose-500',
      dotClass: 'bg-rose-500',
    },
  ];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="18"
          />
          {low > 0 && (
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="#10b981"
              strokeWidth="18"
              strokeDasharray={`${lowLen} ${circumference}`}
              strokeDashoffset={0}
            />
          )}
          {medium > 0 && (
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="18"
              strokeDasharray={`${medLen} ${circumference}`}
              strokeDashoffset={-lowLen}
            />
          )}
          {high > 0 && (
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="#f43f5e"
              strokeWidth="18"
              strokeDasharray={`${highLen} ${circumference}`}
              strokeDashoffset={-(lowLen + medLen)}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-slate-900">{total}</span>
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
            Suppliers
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-3.5">
        {items.map((item) => (
          <div key={item.label}>
            <div className="flex items-center justify-between text-xs mb-1">
              <div className="flex items-center gap-2 font-medium text-slate-700">
                <span className={`h-2.5 w-2.5 rounded-full ${item.dotClass}`} />
                {item.label}
              </div>
              <span className="font-semibold text-slate-900">
                {item.count} ({item.pct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${item.barClass}`}
                style={{ width: `${item.pct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
