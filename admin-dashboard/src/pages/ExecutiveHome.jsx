import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import {
  FaArrowRight, FaBalanceScale, FaBoxOpen, FaCalendarAlt, FaCashRegister,
  FaChartLine, FaCheckCircle, FaClock, FaCreditCard, FaExchangeAlt,
  FaFileInvoiceDollar, FaMoneyBillWave, FaMoneyCheck, FaReceipt, FaRedo,
  FaStore, FaTruck, FaUndoAlt, FaUsers, FaWarehouse
} from 'react-icons/fa';
import { toast } from 'react-toastify';
import { getExecutiveOverview } from '../services/executiveAnalyticsService';
import {
  CurrencyTooltip, EmptyState, ErrorState, InfoNote, KpiCard, LoadingState, PALETTE,
  Panel, SimpleTable, formatCurrency, formatDate, formatDateLabel, formatNumber,
  formatPercent, localDateKey
} from '../components/ExecutiveAnalyticsUI';

const chartAxis = { tick: { fontSize: 10, fill: '#64748b' }, axisLine: false, tickLine: false };
const routeFor = section => `/home/analytics/${section}`;

const AnalyticsLaunchCard = ({ to, icon: Icon, title, description, primary, secondary, tone = 'indigo' }) => {
  const tones = {
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    sky: 'bg-sky-50 text-sky-600 border-sky-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
    violet: 'bg-violet-50 text-violet-600 border-violet-100'
  };
  return (
    <Link to={to} className="group border border-slate-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md" style={{ borderRadius: 14 }}>
      <div className="flex items-start justify-between gap-3">
        <div className={`flex h-10 w-10 items-center justify-center border ${tones[tone]}`} style={{ borderRadius: 11 }}><Icon size={16} /></div>
        <FaArrowRight className="mt-1 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500" />
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1 min-h-[34px] text-[11px] leading-4 text-slate-500">{description}</p>
      <div className="mt-3 flex items-end justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="text-base font-bold text-slate-900">{primary}</span>
        <span className="text-[10px] font-semibold text-slate-500">{secondary}</span>
      </div>
    </Link>
  );
};

const ExecutiveHome = () => {
  const navigate = useNavigate();
  const [asOf, setAsOf] = useState(localDateKey());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const result = await getExecutiveOverview(asOf);
      if (!result) throw new Error('The analytics API returned no data.');
      setData(result);
    } catch (requestError) {
      const message = requestError?.message || requestError?.response?.data?.message || 'Unable to load analytics.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [asOf]);

  useEffect(() => { load(); }, [load]);

  const chequeByStatus = useMemo(() => Object.fromEntries((data?.cheques?.statuses || []).map(row => [row.status, row])), [data]);
  const kpis = data?.kpis || {};
  const quality = data?.quality || {};

  if (loading && !data) return <LoadingState label="Building the live business overview…" />;
  if (error && !data) return <ErrorState message={error} onRetry={load} />;

  const variance = Number(kpis.variance || 0);
  const varianceState = variance > 0 ? 'Surplus' : variance < 0 ? 'Short' : 'Matched';
  const cashFlow = (data?.cashFlow || []).map(row => ({ ...row, label: formatDateLabel(row.date) }));
  const dispatchData = data?.dispatches?.byStatus || [];
  const expenseData = data?.expenses?.breakdown || [];
  const ageing = data?.credit?.ageing || [];
  const launch = data?.analyticsCards || {};

  return (
    <div className="mx-auto max-w-[1720px] space-y-5 pb-4">
      <header className="relative overflow-hidden border border-slate-200 bg-white px-5 py-5 shadow-sm" style={{ borderRadius: 16 }}>
        <div className="absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-indigo-50/80 to-transparent" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">
              <span className="h-2 w-2 animate-pulse bg-emerald-500" style={{ borderRadius: 99 }} /> Live business intelligence
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950">Executive Home</h1>
            <p className="mt-1 text-xs text-slate-500">One reconciled view of collections, sales, credit, stock, cheques, dispatches and expenses.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Business date</span>
              <span className="flex items-center gap-2 border border-slate-300 bg-white px-3 py-2" style={{ borderRadius: 9 }}>
                <FaCalendarAlt className="text-slate-400" size={12} />
                <input type="date" value={asOf} max={localDateKey()} onChange={event => setAsOf(event.target.value)} className="bg-transparent text-xs font-semibold text-slate-700 outline-none" />
              </span>
            </label>
            <button type="button" onClick={load} disabled={loading} className="inline-flex h-[35px] items-center gap-2 bg-slate-900 px-4 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60" style={{ borderRadius: 9 }}>
              <FaRedo className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap gap-2 text-[10px] font-semibold">
          <span className="border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-700" style={{ borderRadius: 99 }}>{quality.finalizedToday || 0} finalized today</span>
          <span className={`border px-2.5 py-1 ${quality.pendingToday ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`} style={{ borderRadius: 99 }}>{quality.pendingToday || 0} pending settlements</span>
          <span className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600" style={{ borderRadius: 99 }}>Updated {formatDate(data?.generatedAt, true)}</span>
        </div>
      </header>

      {quality.creditCachedBalanceMismatches > 0 && (
        <InfoNote tone="warning">
          <strong>{formatNumber(quality.creditCachedBalanceMismatches)} cached credit balances differ from their ledgers.</strong> Outstanding totals on this page are safely recomputed from Credit Ledger transactions and counter-customer links; stale cached totals are not used.
        </InfoNote>
      )}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
        <KpiCard title="Today's Collection" value={formatCurrency(kpis.todayCollection, true)} subtitle={`Efficiency ${formatPercent(kpis.collectionEfficiency)}`} icon={FaMoneyBillWave} tone="indigo" onClick={() => navigate(routeFor('sales'))} />
        <KpiCard title="Cash Collected" value={formatCurrency(kpis.cashCollected, true)} subtitle="Finalized settlement receipts" icon={FaCashRegister} tone="emerald" onClick={() => navigate(routeFor('sales'))} />
        <KpiCard title="Cheque Received" value={formatCurrency(kpis.chequeReceived, true)} subtitle={`${formatNumber(chequeByStatus.Pending?.count)} pending · ${formatNumber(kpis.chequeReceivedCount)} received today`} icon={FaMoneyCheck} tone="sky" onClick={() => navigate('/cheques')} />
        <KpiCard title="Credit Given" value={formatCurrency(kpis.creditGiven, true)} subtitle="From finalized settlements" icon={FaCreditCard} tone="violet" onClick={() => navigate(routeFor('credit'))} />
        <KpiCard title="Outstanding Credit" value={formatCurrency(kpis.outstandingCredit, true)} subtitle={`${formatNumber(data?.credit?.activeAccounts)} open · ${formatNumber(data?.credit?.overdueAccounts)} overdue`} icon={FaClock} tone="amber" onClick={() => navigate(routeFor('credit'))} />
        <KpiCard title="Settlement Variance" value={formatCurrency(variance, true)} subtitle={varianceState} icon={FaBalanceScale} tone={variance < 0 ? 'rose' : 'emerald'} warning={variance !== 0} onClick={() => navigate(routeFor('sales'))} />
        <KpiCard title="Stock Value" value={formatCurrency(kpis.stockValue, true)} subtitle={`${formatNumber(kpis.stockItems)} active SKUs`} icon={FaWarehouse} tone="indigo" onClick={() => navigate(routeFor('sku'))} />
        <KpiCard title="Low Stock Alert" value={formatNumber(kpis.lowStockCount)} subtitle={`Below ${formatNumber(kpis.lowStockThreshold)} stock units`} icon={FaBoxOpen} tone={kpis.lowStockCount ? 'rose' : 'emerald'} warning={kpis.lowStockCount > 0} onClick={() => navigate(routeFor('sku'))} />
        <KpiCard title="Active Dispatches" value={formatNumber(kpis.activeDispatches)} subtitle={`${formatNumber(kpis.completedDispatches)} completed today`} icon={FaTruck} tone="sky" onClick={() => navigate('/driver-loads')} />
        <KpiCard title="Counter Sales" value={formatCurrency(kpis.counterSales, true)} subtitle={`${formatNumber(kpis.pendingCounterOrders)} pending orders`} icon={FaStore} tone="violet" onClick={() => navigate(routeFor('contribution'))} />
        <KpiCard title="Today's Expenses" value={formatCurrency(kpis.todayExpenses, true)} subtitle="Non-rejected expense entries" icon={FaReceipt} tone="rose" onClick={() => navigate(routeFor('expenses'))} />
        <KpiCard title="Active Drivers" value={`${formatNumber(kpis.activeDrivers)}/${formatNumber(kpis.totalDrivers)}`} subtitle="Present or half-day attendance" icon={FaUsers} tone="emerald" onClick={() => navigate('/attendance')} />
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Deep analytics</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">Open a focused workspace with date filters, rankings and source-level definitions.</p>
          </div>
          <span className="hidden text-[10px] font-semibold text-slate-400 sm:block">No synthetic estimates</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <AnalyticsLaunchCard to={routeFor('contribution')} icon={FaExchangeAlt} title="Counter vs Retail" description="Contribution, daily share, customer types and driver attribution." primary={formatPercent(launch.contribution?.counterShare)} secondary="counter share" tone="indigo" />
          <AnalyticsLaunchCard to={routeFor('returns')} icon={FaUndoAlt} title="Returns & Bill Cancel" description="Return rate, products, drivers and crate/RGB adjustments." primary={formatCurrency(launch.returns?.value, true)} secondary={`${formatPercent(launch.returns?.rate)} of sales`} tone="rose" />
          <AnalyticsLaunchCard to={routeFor('sales')} icon={FaChartLine} title="Sales Performance" description="Daily and monthly sales, collection mix, variance and drivers." primary={formatCurrency(launch.sales?.net, true)} secondary={`${formatNumber(launch.sales?.records)} settlements`} tone="sky" />
          <AnalyticsLaunchCard to={routeFor('expenses')} icon={FaFileInvoiceDollar} title="Expense Intelligence" description="Employee, fine, miscellaneous, category and payee trends." primary={formatCurrency(launch.expenses?.total, true)} secondary={`${formatNumber(launch.expenses?.categories)} categories`} tone="amber" />
          <AnalyticsLaunchCard to={routeFor('credit')} icon={FaCreditCard} title="Credit Intelligence" description="Ageing, recovery, average days and customer drill-down." primary={formatCurrency(launch.credit?.outstanding, true)} secondary={`${formatNumber(launch.credit?.averageDaysToPay, 1)} avg days`} tone="violet" />
          <AnalyticsLaunchCard to={routeFor('sku')} icon={FaBoxOpen} title="SKU Performance" description="Top-to-bottom product revenue, returns and stock cover." primary={formatNumber(launch.sku?.activeProducts)} secondary={`${formatNumber(launch.sku?.lowStock)} low stock`} tone="emerald" />
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Panel title="7-Day Cash Flow" subtitle="Finalized collections by receipt and credit channel" className="xl:col-span-2">
          {cashFlow.some(row => row.cash || row.cheque || row.credit || row.online) ? (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={cashFlow} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#10b981" stopOpacity={0.28} /><stop offset="95%" stopColor="#10b981" stopOpacity={0.02} /></linearGradient>
                </defs>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...chartAxis} />
                <YAxis {...chartAxis} tickFormatter={value => formatCurrency(value, true)} width={62} />
                <Tooltip content={<CurrencyTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Area type="monotone" dataKey="cash" name="Cash" stroke="#10b981" fill="url(#cashFill)" strokeWidth={2.2} />
                <Line type="monotone" dataKey="cheque" name="Cheque" stroke="#0ea5e9" strokeWidth={2.1} dot={{ r: 2 }} />
                <Line type="monotone" dataKey="credit" name="Credit Given" stroke="#8b5cf6" strokeWidth={2.1} dot={{ r: 2 }} />
                <Line type="monotone" dataKey="online" name="Online" stroke="#f59e0b" strokeWidth={1.8} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState />}
        </Panel>

        <Panel title="Cheque Status" subtitle="Current status across all cheque records" action={<Link to="/cheques" className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800">Manage cheques →</Link>}>
          <div className="space-y-2.5">
            {['Pending', 'Deposited', 'Cleared', 'Bounced'].map((status, index) => {
              const row = chequeByStatus[status] || { count: 0, amount: 0 };
              const tone = ['bg-amber-500', 'bg-sky-500', 'bg-emerald-500', 'bg-rose-500'][index];
              return (
                <div key={status} className="flex items-center justify-between border border-slate-100 bg-slate-50/70 px-3 py-2.5" style={{ borderRadius: 10 }}>
                  <div className="flex items-center gap-2.5"><span className={`h-2.5 w-2.5 ${tone}`} style={{ borderRadius: 99 }} /><div><p className="text-xs font-bold text-slate-800">{status}</p><p className="text-[10px] text-slate-500">{formatNumber(row.count)} cheques</p></div></div>
                  <span className="text-xs font-bold text-slate-900">{formatCurrency(row.amount, true)}</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Panel title="Six-Month Sales Trend" subtitle="Net finalized retail and counter settlement sales" action={<Link to={routeFor('sales')} className="text-[11px] font-bold text-indigo-600">Full sales analysis →</Link>}>
          {(data?.monthlySales || []).some(row => row.total) ? (
            <ResponsiveContainer width="100%" height={290}>
              <BarChart data={data.monthlySales} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...chartAxis} />
                <YAxis {...chartAxis} tickFormatter={value => formatCurrency(value, true)} width={62} />
                <Tooltip content={<CurrencyTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="retail" name="Retail" stackId="sales" fill="#4f46e5" />
                <Bar dataKey="counter" name="Counter" stackId="sales" fill="#0ea5e9" />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyState />}
        </Panel>

        <Panel title="Monthly Bounced Cheques" subtitle="Count and amount by bounce event month">
          {(data?.cheques?.monthlyTrend || []).some(row => row.bounced || row.bouncedAmount) ? (
            <ResponsiveContainer width="100%" height={290}>
              <ComposedChart data={data.cheques.monthlyTrend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...chartAxis} />
                <YAxis yAxisId="amount" {...chartAxis} tickFormatter={value => formatCurrency(value, true)} width={62} />
                <YAxis yAxisId="count" orientation="right" {...chartAxis} allowDecimals={false} width={30} />
                <Tooltip formatter={(value, name) => [name === 'Cheque count' ? formatNumber(value) : formatCurrency(value), name]} />
                <Bar yAxisId="amount" dataKey="bouncedAmount" name="Bounced amount" fill="#e11d48" />
                <Line yAxisId="count" type="monotone" dataKey="bounced" name="Cheque count" stroke="#7f1d1d" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          ) : <EmptyState title="No bounced cheques in this trend" message="The live cheque register has no bounce events in the displayed six months." />}
        </Panel>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Panel title="Top Products by Stock Value" subtitle="Live stock quantity valued at recorded purchase rate" action={<Link to={routeFor('sku')} className="text-[11px] font-bold text-indigo-600">SKU analytics →</Link>} className="xl:col-span-2">
          {(data?.stock?.topByValue || []).length ? (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={data.stock.topByValue} layout="vertical" margin={{ top: 4, right: 18, left: 25, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" {...chartAxis} tickFormatter={value => formatCurrency(value, true)} />
                <YAxis type="category" dataKey="name" width={128} tick={{ fontSize: 9, fill: '#475569' }} axisLine={false} tickLine={false} tickFormatter={value => value.length > 20 ? `${value.slice(0, 19)}…` : value} />
                <Tooltip content={<CurrencyTooltip />} />
                <Bar dataKey="value" name="Stock value" fill="#4f46e5" />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyState />}
        </Panel>

        <Panel title="Dispatch Status" subtitle={`${formatNumber(data?.dispatches?.todayCount)} loads scheduled today`}>
          {dispatchData.length ? (
            <>
              <ResponsiveContainer width="100%" height={210}>
                <PieChart><Pie data={dispatchData} dataKey="count" nameKey="status" innerRadius={48} outerRadius={76} paddingAngle={2}>{dispatchData.map((row, index) => <Cell key={row.status} fill={PALETTE[index % PALETTE.length]} />)}</Pie><Tooltip /></PieChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-2 gap-2">
                {dispatchData.map((row, index) => <div key={row.status} className="flex items-center justify-between text-[11px]"><span className="flex items-center gap-1.5 text-slate-500"><span className="h-2 w-2" style={{ borderRadius: 99, backgroundColor: PALETTE[index % PALETTE.length] }} />{row.status}</span><strong>{row.count}</strong></div>)}
              </div>
            </>
          ) : <EmptyState title="No dispatches for this date" />}
        </Panel>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Panel title="Credit Ageing" subtitle={`${formatPercent(quality.creditAgeingCoverage)} of ledger outstanding classified`} action={<Link to={routeFor('credit')} className="text-[11px] font-bold text-indigo-600">Credit drill-down →</Link>}>
          {ageing.some(row => row.amount) ? (
            <>
              <ResponsiveContainer width="100%" height={215}>
                <PieChart><Pie data={ageing} dataKey="amount" nameKey="label" innerRadius={48} outerRadius={77} paddingAngle={2}>{ageing.map((row, index) => <Cell key={row.key} fill={PALETTE[index % PALETTE.length]} />)}</Pie><Tooltip formatter={value => formatCurrency(value)} /></PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">{ageing.map((row, index) => <div key={row.key} className="flex items-center justify-between text-[11px]"><span className="flex items-center gap-1.5 text-slate-500"><span className="h-2 w-2" style={{ borderRadius: 99, backgroundColor: PALETTE[index % PALETTE.length] }} />{row.label}</span><span className="font-semibold text-slate-800">{formatCurrency(row.amount, true)} · {formatPercent(row.percent)}</span></div>)}</div>
            </>
          ) : <EmptyState title="No outstanding credit" />}
        </Panel>

        <Panel title="Expense Breakdown" subtitle="Current month, excluding rejected entries" action={<Link to={routeFor('expenses')} className="text-[11px] font-bold text-indigo-600">Expense drill-down →</Link>}>
          {expenseData.length ? (
            <>
              <ResponsiveContainer width="100%" height={215}>
                <PieChart><Pie data={expenseData} dataKey="amount" nameKey="category" innerRadius={48} outerRadius={77} paddingAngle={2}>{expenseData.map((row, index) => <Cell key={row.category} fill={PALETTE[index % PALETTE.length]} />)}</Pie><Tooltip formatter={value => formatCurrency(value)} /></PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">{expenseData.slice(0, 6).map((row, index) => <div key={row.category} className="flex items-center justify-between text-[11px]"><span className="flex min-w-0 items-center gap-1.5 text-slate-500"><span className="h-2 w-2 flex-shrink-0" style={{ borderRadius: 99, backgroundColor: PALETTE[index % PALETTE.length] }} /><span className="truncate">{row.category}</span></span><span className="font-semibold text-slate-800">{formatCurrency(row.amount, true)} · {formatPercent(row.percent)}</span></div>)}</div>
            </>
          ) : <EmptyState title="No expenses this month" />}
        </Panel>

        <Panel title="Low Stock Alerts" subtitle={`Products below ${formatNumber(kpis.lowStockThreshold)} stock units`} action={<Link to="/products" className="text-[11px] font-bold text-indigo-600">Manage stock →</Link>}>
          {(data?.stock?.lowStock || []).length ? (
            <div className="space-y-2">{data.stock.lowStock.map(row => <div key={row.productId} className="flex items-center justify-between border border-rose-100 bg-rose-50/60 px-3 py-2.5" style={{ borderRadius: 9 }}><div className="min-w-0"><p className="truncate text-[11px] font-bold text-slate-800">{row.name}</p><p className="text-[10px] text-slate-500">{row.code || 'No code'}</p></div><div className="text-right"><p className="text-xs font-bold text-rose-700">{formatNumber(row.quantity, 2)}</p><p className="text-[10px] text-slate-500">{formatCurrency(row.value, true)}</p></div></div>)}</div>
          ) : (
            <div className="flex min-h-[245px] flex-col items-center justify-center text-center"><div className="flex h-11 w-11 items-center justify-center bg-emerald-50 text-emerald-600" style={{ borderRadius: 99 }}><FaCheckCircle size={20} /></div><p className="mt-3 text-sm font-bold text-slate-800">All stock levels OK</p><p className="mt-1 text-[11px] text-slate-500">No active product is below the configured threshold.</p></div>
          )}
        </Panel>
      </section>

      <Panel title="Top Outstanding Credits" subtitle="Largest positive balances recomputed from Credit Ledger transactions" action={<Link to={routeFor('credit')} className="text-[11px] font-bold text-indigo-600">View all credit analytics →</Link>} bodyClassName="p-0">
        <SimpleTable
          rows={data?.credit?.topOutstanding || []}
          emptyTitle="No outstanding customer balances"
          maxHeight={390}
          rowKey={row => row.partyId || row.creditId}
          columns={[
            { key: 'rank', label: '#', render: (_, index) => <span className="text-slate-400">{index + 1}</span> },
            { key: 'partyName', label: 'Customer', render: row => <div><p className="font-semibold text-slate-800">{row.partyName}</p><p className="text-[10px] text-slate-400">{row.partyType || 'Other'}</p></div> },
            { key: 'outstanding', label: 'Outstanding', align: 'right', render: row => <strong className="text-amber-700">{formatCurrency(row.outstanding)}</strong> },
            { key: 'creditLimit', label: 'Credit limit', align: 'right', render: row => formatCurrency(row.creditLimit) },
            { key: 'daysPastDue', label: 'Past due', align: 'right', render: row => row.daysPastDue > 0 ? <span className="font-semibold text-rose-600">{formatNumber(row.daysPastDue)} days</span> : <span className="text-emerald-600">Within terms</span> },
            { key: 'lastCreditDate', label: 'Last credit', render: row => formatDate(row.lastCreditDate) }
          ]}
        />
      </Panel>

      <InfoNote>
        Collection, sales and return figures use <strong>finalized driver settlements</strong>. Counter contribution uses approved counter-sale orders. Current credit is rebuilt from the ledger, while stock and cheque status use their live master records. Empty charts mean no qualifying source records—not generated placeholders.
      </InfoNote>
    </div>
  );
};

export default ExecutiveHome;
