import React from 'react';
import { FaArrowDown, FaArrowUp, FaChartLine, FaExclamationTriangle, FaInfoCircle, FaSync } from 'react-icons/fa';

export const PALETTE = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6', '#f97316', '#64748b'];

export const formatCurrency = (value, compact = false, decimals = 0) => {
  const amount = Number(value) || 0;
  const sign = amount < 0 ? '-' : '';
  const absolute = Math.abs(amount);
  if (compact) {
    if (absolute >= 10000000) return `${sign}₹${(absolute / 10000000).toFixed(2)}Cr`;
    if (absolute >= 100000) return `${sign}₹${(absolute / 100000).toFixed(2)}L`;
    if (absolute >= 1000) return `${sign}₹${(absolute / 1000).toFixed(1)}K`;
  }
  return `${sign}₹${absolute.toLocaleString('en-IN', { maximumFractionDigits: decimals, minimumFractionDigits: decimals })}`;
};

export const formatNumber = (value, decimals = 0) => Number(value || 0).toLocaleString('en-IN', {
  maximumFractionDigits: decimals,
  minimumFractionDigits: decimals
});

export const formatPercent = (value, decimals = 1) => `${Number(value || 0).toFixed(decimals)}%`;

export const formatDate = (value, includeTime = false) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {})
  }).format(date);
};

export const formatDateLabel = (value) => {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

export const localDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const shiftLocalDate = (key, days) => {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return localDateKey(date);
};

export const monthStartKey = (key) => `${key.slice(0, 7)}-01`;

export const rangeForPreset = (preset, todayKey = localDateKey()) => {
  const [year, month, day] = todayKey.split('-').map(Number);
  const today = new Date(year, month - 1, day);
  if (preset === 'today') return { startDate: todayKey, endDate: todayKey };
  if (preset === '7d') return { startDate: shiftLocalDate(todayKey, -6), endDate: todayKey };
  if (preset === '30d') return { startDate: shiftLocalDate(todayKey, -29), endDate: todayKey };
  if (preset === 'month') return { startDate: monthStartKey(todayKey), endDate: todayKey };
  if (preset === '3m') return { startDate: localDateKey(new Date(year, month - 3, 1)), endDate: todayKey };
  if (preset === '6m') return { startDate: localDateKey(new Date(year, month - 6, 1)), endDate: todayKey };
  if (preset === 'year') return { startDate: `${year}-01-01`, endDate: todayKey };
  return { startDate: monthStartKey(todayKey), endDate: todayKey };
};

export const Panel = ({ title, subtitle, action, children, className = '', bodyClassName = '' }) => (
  <section className={`bg-white border border-slate-200 shadow-sm overflow-hidden ${className}`} style={{ borderRadius: 14 }}>
    {(title || action) && (
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 border-b border-slate-100">
        <div>
          {title && <h2 className="text-sm font-bold text-slate-900">{title}</h2>}
          {subtitle && <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
    )}
    <div className={`p-4 ${bodyClassName}`}>{children}</div>
  </section>
);

const toneStyles = {
  indigo: { icon: 'bg-indigo-50 text-indigo-600', accent: '#4f46e5' },
  sky: { icon: 'bg-sky-50 text-sky-600', accent: '#0ea5e9' },
  emerald: { icon: 'bg-emerald-50 text-emerald-600', accent: '#10b981' },
  amber: { icon: 'bg-amber-50 text-amber-600', accent: '#f59e0b' },
  rose: { icon: 'bg-rose-50 text-rose-600', accent: '#e11d48' },
  violet: { icon: 'bg-violet-50 text-violet-600', accent: '#8b5cf6' },
  slate: { icon: 'bg-slate-100 text-slate-600', accent: '#64748b' }
};

export const KpiCard = ({ title, value, subtitle, icon: Icon, tone = 'indigo', trend, onClick, warning = false }) => {
  const styles = toneStyles[tone] || toneStyles.indigo;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative w-full text-left bg-white border p-4 shadow-sm transition-all ${onClick ? 'hover:-translate-y-0.5 hover:shadow-md cursor-pointer' : 'cursor-default'} ${warning ? 'border-amber-300' : 'border-slate-200'}`}
      style={{ borderRadius: 14 }}
    >
      <span className="absolute inset-x-0 top-0 h-0.5" style={{ backgroundColor: styles.accent }} />
      <div className="flex items-start justify-between gap-3">
        <div className={`w-9 h-9 flex items-center justify-center ${styles.icon}`} style={{ borderRadius: 10 }}>
          {Icon && <Icon size={15} />}
        </div>
        {trend !== null && trend !== undefined && (
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${Number(trend) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {Number(trend) >= 0 ? <FaArrowUp size={8} /> : <FaArrowDown size={8} />}
            {formatPercent(Math.abs(trend))}
          </span>
        )}
      </div>
      <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">{title}</p>
      <p className="mt-1 text-xl font-bold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 min-h-[16px] text-[11px] text-slate-500">{subtitle || ' '}</p>
    </button>
  );
};

export const Metric = ({ label, value, hint, tone = 'slate' }) => {
  const color = tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-rose-700' : 'text-slate-900';
  return (
    <div className="border border-slate-200 bg-slate-50/60 px-3.5 py-3" style={{ borderRadius: 10 }}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-slate-500">{hint}</p>}
    </div>
  );
};

export const EmptyState = ({ title = 'No data for this period', message = 'Try a wider date range or check that the source records have been finalized.' }) => (
  <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-5">
    <div className="w-10 h-10 bg-slate-100 text-slate-400 flex items-center justify-center" style={{ borderRadius: 12 }}><FaChartLine /></div>
    <p className="mt-3 text-sm font-semibold text-slate-700">{title}</p>
    <p className="mt-1 max-w-sm text-[11px] text-slate-500">{message}</p>
  </div>
);

export const LoadingState = ({ label = 'Loading live analytics…' }) => (
  <div className="min-h-[460px] flex flex-col items-center justify-center">
    <FaSync className="animate-spin text-indigo-600" size={24} />
    <p className="mt-3 text-sm font-semibold text-slate-700">{label}</p>
    <p className="mt-1 text-[11px] text-slate-500">Reconciling source records and finalized settlements</p>
  </div>
);

export const ErrorState = ({ message, onRetry }) => (
  <div className="min-h-[420px] flex items-center justify-center">
    <div className="max-w-md border border-rose-200 bg-white p-6 text-center shadow-sm" style={{ borderRadius: 14 }}>
      <FaExclamationTriangle className="mx-auto text-rose-500" size={24} />
      <p className="mt-3 text-sm font-bold text-slate-900">Analytics could not be loaded</p>
      <p className="mt-1 text-xs text-slate-500">{message || 'Please check the backend connection and try again.'}</p>
      {onRetry && <button type="button" onClick={onRetry} className="mt-4 inline-flex items-center gap-2 bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700" style={{ borderRadius: 8 }}><FaSync /> Retry</button>}
    </div>
  </div>
);

export const InfoNote = ({ children, tone = 'info' }) => (
  <div className={`flex gap-2.5 border px-3.5 py-3 text-xs ${tone === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-sky-200 bg-sky-50 text-sky-900'}`} style={{ borderRadius: 10 }}>
    {tone === 'warning' ? <FaExclamationTriangle className="mt-0.5 flex-shrink-0" /> : <FaInfoCircle className="mt-0.5 flex-shrink-0" />}
    <div>{children}</div>
  </div>
);

export const CurrencyTooltip = ({ active, payload, label, labelFormatter }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="border border-slate-200 bg-white px-3 py-2 shadow-lg" style={{ borderRadius: 9 }}>
      <p className="mb-1.5 text-[11px] font-bold text-slate-700">{labelFormatter ? labelFormatter(label) : label}</p>
      {payload.map(item => (
        <div key={`${item.dataKey}-${item.name}`} className="flex min-w-[150px] items-center justify-between gap-4 text-[11px]">
          <span className="flex items-center gap-1.5 text-slate-500"><span className="h-2 w-2" style={{ borderRadius: 99, backgroundColor: item.color }} />{item.name}</span>
          <span className="font-semibold text-slate-800">{formatCurrency(item.value, true)}</span>
        </div>
      ))}
    </div>
  );
};

export const SimpleTable = ({ columns, rows, emptyTitle, maxHeight = 360, rowKey }) => (
  <div className="overflow-auto" style={{ maxHeight }}>
    <table className="w-full min-w-[620px] border-collapse text-xs">
      <thead className="sticky top-0 z-[1] bg-slate-50">
        <tr>{columns.map(column => <th key={column.key} className={`border-b border-slate-200 px-3 py-2.5 font-bold uppercase tracking-wide text-slate-500 ${column.align === 'right' ? 'text-right' : 'text-left'}`}>{column.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows?.map((row, index) => (
          <tr key={rowKey ? rowKey(row, index) : row._id || row.id || row.key || index} className="border-b border-slate-100 hover:bg-slate-50/80">
            {columns.map(column => <td key={column.key} className={`px-3 py-2.5 text-slate-700 ${column.align === 'right' ? 'text-right tabular-nums' : 'text-left'}`}>{column.render ? column.render(row, index) : row[column.key]}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
    {!rows?.length && <EmptyState title={emptyTitle} />}
  </div>
);
