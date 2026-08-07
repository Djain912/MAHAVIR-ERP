import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import {
  FaArrowLeft, FaBoxOpen, FaCalendarAlt, FaChartLine, FaCreditCard,
  FaExchangeAlt, FaFileInvoiceDollar, FaFilter, FaRedo, FaSearch, FaUndoAlt
} from 'react-icons/fa';
import { toast } from 'react-toastify';
import { getExecutiveAnalyticsSection } from '../services/executiveAnalyticsService';
import {
  CurrencyTooltip, EmptyState, ErrorState, InfoNote, LoadingState, Metric, PALETTE,
  Panel, SimpleTable, formatCurrency, formatDate, formatDateLabel, formatNumber,
  formatPercent, localDateKey, rangeForPreset
} from '../components/ExecutiveAnalyticsUI';

const SECTIONS = {
  contribution: { title: 'Counter vs Retail Contribution', eyebrow: 'Channel performance', description: 'Compare approved counter-sale orders with finalized picklist and manual retail settlements.', icon: FaExchangeAlt },
  returns: { title: 'Returns & Bill Cancel Analytics', eyebrow: 'Return control', description: 'Track saleable-product returns separately from crate, RGB and signed stock adjustments.', icon: FaUndoAlt },
  sales: { title: 'Sales Performance Analytics', eyebrow: 'Sales intelligence', description: 'Analyze finalized sales, collection realization, payment mix, variance and driver contribution.', icon: FaChartLine },
  expenses: { title: 'Expense Intelligence', eyebrow: 'Spend control', description: 'Understand employee-related, fine, miscellaneous, category, payment and payee trends.', icon: FaFileInvoiceDollar },
  credit: { title: 'Credit Outstanding Intelligence', eyebrow: 'Receivables control', description: 'Inspect ledger-derived outstanding, ageing, recovery speed and individual customer history.', icon: FaCreditCard },
  sku: { title: 'SKU Performance', eyebrow: 'Product intelligence', description: 'Rank every SKU by attributed revenue, quantity, returns, channel mix and stock cover.', icon: FaBoxOpen }
};

const PRESETS = [
  ['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['month', 'This month'],
  ['3m', '3 months'], ['6m', '6 months'], ['year', 'This year']
];

const axis = { tick: { fontSize: 10, fill: '#64748b' }, axisLine: false, tickLine: false };
const amountAxis = { ...axis, tickFormatter: value => formatCurrency(value, true), width: 65 };

const MetricGrid = ({ children }) => <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{children}</div>;

const Doughnut = ({ data, dataKey = 'amount', nameKey, height = 250 }) => data?.some(row => Number(row[dataKey])) ? (
  <ResponsiveContainer width="100%" height={height}>
    <PieChart>
      <Pie data={data} dataKey={dataKey} nameKey={nameKey} innerRadius={54} outerRadius={86} paddingAngle={2}>
        {data.map((row, index) => <Cell key={row[nameKey] || index} fill={PALETTE[index % PALETTE.length]} />)}
      </Pie>
      <Tooltip formatter={value => formatCurrency(value)} />
      <Legend wrapperStyle={{ fontSize: 10 }} />
    </PieChart>
  </ResponsiveContainer>
) : <EmptyState />;

const ContributionView = ({ data }) => {
  const summary = data.summary || {};
  return (
    <>
      <MetricGrid>
        <Metric label="Combined Sales" value={formatCurrency(summary.totalSales, true)} />
        <Metric label="Retail Sales" value={formatCurrency(summary.retailSales, true)} hint={`${formatPercent(summary.retailShare)} share`} />
        <Metric label="Counter Sales" value={formatCurrency(summary.counterSales, true)} hint={`${formatPercent(summary.counterShare)} share`} />
        <Metric label="Avg Counter Order" value={formatCurrency(summary.counterAverageOrder, true)} />
        <Metric label="Counter Collected" value={formatCurrency(summary.counterPaid, true)} tone="good" />
        <Metric label="Counter Outstanding" value={formatCurrency(summary.counterOutstanding, true)} tone={summary.counterOutstanding > 0 ? 'bad' : 'good'} />
      </MetricGrid>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Daily Channel Contribution" subtitle="Retail settlement net sales and approved counter orders" className="xl:col-span-2">
          {data.daily?.some(row => row.total) ? <ResponsiveContainer width="100%" height={330}><AreaChart data={data.daily}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={formatDateLabel} {...axis} /><YAxis {...amountAxis} /><Tooltip content={<CurrencyTooltip labelFormatter={formatDateLabel} />} /><Legend wrapperStyle={{ fontSize: 11 }} /><Area type="monotone" stackId="source" dataKey="retail" name="Retail" stroke="#4f46e5" fill="#c7d2fe" /><Area type="monotone" stackId="source" dataKey="counter" name="Counter" stroke="#0ea5e9" fill="#bae6fd" /></AreaChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Sales Mix" subtitle="Share of selected-period sales"><Doughnut data={data.sourceMix || []} nameKey="source" /></Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Counter Customer Mix" subtitle="Approved orders grouped by customer type">
          {data.counterCustomerMix?.length ? <ResponsiveContainer width="100%" height={300}><BarChart data={data.counterCustomerMix} layout="vertical" margin={{ left: 28, right: 18 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" {...amountAxis} /><YAxis type="category" dataKey="type" width={105} {...axis} /><Tooltip content={<CurrencyTooltip />} /><Bar dataKey="amount" name="Sales" fill="#0ea5e9" /></BarChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Source Adjustments" subtitle="Gross amounts and finalized bill-cancel/product-added effects">
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Retail Gross" value={formatCurrency(summary.retailGross, true)} />
            <Metric label="Counter Gross" value={formatCurrency(summary.counterGross, true)} />
            <Metric label="Retail Adjustments" value={formatCurrency(summary.retailAdjustments, true)} />
            <Metric label="Counter Adjustments" value={formatCurrency(summary.counterAdjustments, true)} />
          </div>
          <InfoNote><strong>Basis:</strong> {data.basis?.retail}. Counter uses {String(data.basis?.counter || '').toLowerCase()}.</InfoNote>
        </Panel>
      </div>

      <Panel title="Driver Channel Contribution" subtitle="Sales attributed to settlement drivers and assigned counter orders" bodyClassName="p-0">
        <SimpleTable rows={data.drivers || []} rowKey={row => row.driverId} columns={[
          { key: 'rank', label: '#', render: (_, index) => index + 1 },
          { key: 'driverName', label: 'Driver', render: row => <strong>{row.driverName}</strong> },
          { key: 'retail', label: 'Retail', align: 'right', render: row => formatCurrency(row.retail) },
          { key: 'counter', label: 'Counter', align: 'right', render: row => formatCurrency(row.counter) },
          { key: 'total', label: 'Total', align: 'right', render: row => <strong>{formatCurrency(row.total)}</strong> },
          { key: 'counterShare', label: 'Counter share', align: 'right', render: row => formatPercent(row.counterShare) }
        ]} />
      </Panel>
    </>
  );
};

const ReturnsView = ({ data }) => {
  const summary = data.summary || {};
  const trend = data.range?.dayCount > 100 ? data.monthly : data.daily;
  const xKey = data.range?.dayCount > 100 ? 'label' : 'date';
  return (
    <>
      {data.quality?.unmatchedProducts > 0 && <InfoNote tone="warning"><strong>{formatNumber(data.quality.unmatchedProducts)} bill-cancel rows could not be matched to a product master record.</strong> Their values remain included; their names come from the saved settlement rows.</InfoNote>}
      <MetricGrid>
        <Metric label="Return Value" value={formatCurrency(summary.returnValue, true)} />
        <Metric label="Return Rate" value={formatPercent(summary.returnRate)} tone={summary.returnRate > 2 ? 'bad' : 'good'} />
        <Metric label="Returned Quantity" value={formatNumber(summary.returnQuantity, 2)} />
        <Metric label="Affected Settlements" value={formatNumber(summary.affectedSettlements)} />
        <Metric label="Affected Drivers" value={formatNumber(summary.affectedDrivers)} />
        <Metric label="Signed Adjustments" value={formatCurrency(summary.signedAdjustmentValue, true)} hint={`${formatNumber(summary.specialAdjustmentCount)} crate/RGB or signed rows`} />
      </MetricGrid>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Return Trend" subtitle="Saleable-product returns against gross finalized sales" className="xl:col-span-2">
          {trend?.some(row => row.grossSales || row.returnValue) ? <ResponsiveContainer width="100%" height={330}><ComposedChart data={trend}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey={xKey} tickFormatter={xKey === 'date' ? formatDateLabel : undefined} {...axis} /><YAxis yAxisId="amount" {...amountAxis} /><YAxis yAxisId="rate" orientation="right" {...axis} tickFormatter={value => `${value}%`} width={38} /><Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar yAxisId="amount" dataKey="returnValue" name="Return value" fill="#fb7185" /><Line yAxisId="rate" type="monotone" dataKey="returnRate" name="Return rate %" stroke="#be123c" strokeWidth={2.2} dot={{ r: 2 }} /></ComposedChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Return Control" subtitle="How this section is calculated">
          <div className="space-y-3">
            <Metric label="Gross Sales Base" value={formatCurrency(summary.grossSales, true)} />
            <Metric label="Average / Settlement" value={formatCurrency(summary.averageReturnPerSettlement, true)} />
            <InfoNote>Only positive, saleable-product bill-cancel rows count as returns. Crate/RGB and negative rows are reported separately so they do not distort product return percentage.</InfoNote>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Most Returned Products" subtitle="Ranked by return value">
          {data.products?.length ? <ResponsiveContainer width="100%" height={360}><BarChart data={data.products.slice(0, 12)} layout="vertical" margin={{ left: 45, right: 16 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" {...amountAxis} /><YAxis type="category" dataKey="productName" width={130} tick={{ fontSize: 9, fill: '#475569' }} axisLine={false} tickLine={false} tickFormatter={value => value.length > 19 ? `${value.slice(0, 18)}…` : value} /><Tooltip content={<CurrencyTooltip />} /><Bar dataKey="returnValue" name="Return value" fill="#e11d48" /></BarChart></ResponsiveContainer> : <EmptyState title="No product returns" />}
        </Panel>
        <Panel title="Driver Return Rate" subtitle="Driver return value divided by their gross settlement sales" bodyClassName="p-0">
          <SimpleTable rows={data.drivers || []} rowKey={row => row.driverId} columns={[
            { key: 'driverName', label: 'Driver', render: row => <strong>{row.driverName}</strong> },
            { key: 'grossSales', label: 'Gross sales', align: 'right', render: row => formatCurrency(row.grossSales) },
            { key: 'returnValue', label: 'Returns', align: 'right', render: row => formatCurrency(row.returnValue) },
            { key: 'returnRate', label: 'Rate', align: 'right', render: row => <span className={row.returnRate > 2 ? 'font-bold text-rose-600' : 'font-semibold text-slate-700'}>{formatPercent(row.returnRate)}</span> },
            { key: 'affectedSettlements', label: 'Settlements', align: 'right' }
          ]} />
        </Panel>
      </div>

      <Panel title="Crate, RGB & Signed Adjustments" subtitle="Kept outside saleable-product return percentage" bodyClassName="p-0">
        <SimpleTable rows={data.specialAdjustments || []} emptyTitle="No special adjustments in this period" rowKey={(row, index) => `${row.date}-${row.driverName}-${row.productName}-${index}`} columns={[
          { key: 'date', label: 'Date', render: row => formatDate(row.date) },
          { key: 'driverName', label: 'Driver', render: row => <strong>{row.driverName}</strong> },
          { key: 'section', label: 'Source' },
          { key: 'productName', label: 'Item' },
          { key: 'quantity', label: 'Qty', align: 'right', render: row => formatNumber(row.quantity, 2) },
          { key: 'value', label: 'Signed value', align: 'right', render: row => <strong className={row.value < 0 ? 'text-rose-600' : 'text-slate-800'}>{formatCurrency(row.value)}</strong> }
        ]} />
      </Panel>
    </>
  );
};

const SalesView = ({ data }) => {
  const summary = data.summary || {};
  return (
    <>
      {data.quality?.pendingRecords > 0 && <InfoNote tone="warning"><strong>{formatNumber(data.quality.pendingRecords)} settlement records are not finalized.</strong> They are intentionally excluded until segregation is complete.</InfoNote>}
      <MetricGrid>
        <Metric label="Net Sales" value={formatCurrency(summary.netSales, true)} />
        <Metric label="Gross Sales" value={formatCurrency(summary.grossSales, true)} />
        <Metric label="Receipts" value={formatCurrency(summary.receipts, true)} tone="good" />
        <Metric label="Credit Given" value={formatCurrency(summary.creditGiven, true)} />
        <Metric label="Realization" value={formatPercent(summary.realizationRate)} />
        <Metric label="Period Change" value={summary.salesChange === null ? 'No prior base' : `${summary.salesChange >= 0 ? '+' : ''}${formatPercent(summary.salesChange)}`} tone={summary.salesChange >= 0 ? 'good' : 'bad'} />
      </MetricGrid>

      <Panel title="Daily Sales & Collections" subtitle="Net sales, receipts and credit from finalized settlements">
        {data.daily?.some(row => row.netSales || row.receipts || row.credit) ? <ResponsiveContainer width="100%" height={350}><ComposedChart data={data.daily}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={formatDateLabel} {...axis} /><YAxis {...amountAxis} /><Tooltip content={<CurrencyTooltip labelFormatter={formatDateLabel} />} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="netSales" name="Net sales" fill="#c7d2fe" /><Line type="monotone" dataKey="receipts" name="Receipts" stroke="#059669" strokeWidth={2.4} dot={false} /><Line type="monotone" dataKey="credit" name="Credit given" stroke="#8b5cf6" strokeWidth={2} dot={false} /></ComposedChart></ResponsiveContainer> : <EmptyState />}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Monthly Sales Mix" subtitle="Retail and counter net sales" className="xl:col-span-2">
          {data.monthly?.some(row => row.total) ? <ResponsiveContainer width="100%" height={300}><BarChart data={data.monthly}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...amountAxis} /><Tooltip content={<CurrencyTooltip />} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="retail" name="Retail" stackId="sales" fill="#4f46e5" /><Bar dataKey="counter" name="Counter" stackId="sales" fill="#0ea5e9" /></BarChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Payment Mix" subtitle="Settlement receipt and credit channels"><Doughnut data={data.paymentMix || []} nameKey="method" /></Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Sales Controls" subtitle="Selected-period adjustments and settlement balance">
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Bill Cancel" value={formatCurrency(summary.billCancelAdjustments, true)} />
            <Metric label="Products Added" value={formatCurrency(summary.productsAdded, true)} />
            <Metric label="Variance" value={formatCurrency(summary.variance, true)} tone={summary.variance < 0 ? 'bad' : 'good'} />
            <Metric label="Average Active Day" value={formatCurrency(summary.averageDailySales, true)} />
          </div>
          {summary.bestDay && <p className="mt-3 text-[11px] text-slate-500">Best day: <strong className="text-slate-800">{formatDate(summary.bestDay.date)}</strong> · {formatCurrency(summary.bestDay.netSales)}</p>}
        </Panel>
        <Panel title="Driver Sales Performance" subtitle="Finalized settlements only" bodyClassName="p-0" className="xl:col-span-2">
          <SimpleTable rows={data.drivers || []} rowKey={row => row.driverId} columns={[
            { key: 'driverName', label: 'Driver', render: row => <strong>{row.driverName}</strong> },
            { key: 'settlements', label: 'Settlements', align: 'right' },
            { key: 'sales', label: 'Sales', align: 'right', render: row => formatCurrency(row.sales) },
            { key: 'receipts', label: 'Receipts', align: 'right', render: row => formatCurrency(row.receipts) },
            { key: 'credit', label: 'Credit', align: 'right', render: row => formatCurrency(row.credit) },
            { key: 'realizationRate', label: 'Realization', align: 'right', render: row => formatPercent(row.realizationRate) },
            { key: 'variance', label: 'Variance', align: 'right', render: row => <span className={row.variance < 0 ? 'font-semibold text-rose-600' : 'text-emerald-600'}>{formatCurrency(row.variance)}</span> }
          ]} />
        </Panel>
      </div>
    </>
  );
};

const ExpensesView = ({ data }) => {
  const summary = data.summary || {};
  const categoryKeys = (data.byCategory || []).slice(0, 7).map(row => row.category);
  const monthlyChart = (data.monthly || []).map(row => ({
    ...row,
    ...Object.fromEntries(categoryKeys.map((category, index) => [`category${index}`, Number(row.categories?.[category]) || 0]))
  }));
  return (
    <>
      <MetricGrid>
        <Metric label="Total Expense" value={formatCurrency(summary.total, true)} />
        <Metric label="Employee Related" value={formatCurrency(summary.employeeRelated, true)} />
        <Metric label="RTO Fines" value={formatCurrency(summary.fines, true)} tone={summary.fines > 0 ? 'bad' : 'good'} />
        <Metric label="Miscellaneous" value={formatCurrency(summary.miscellaneous, true)} />
        <Metric label="Average Expense" value={formatCurrency(summary.averageExpense, true)} />
        <Metric label="Pending Approval" value={formatCurrency(summary.pendingApproval, true)} tone={summary.pendingApproval > 0 ? 'bad' : 'good'} />
      </MetricGrid>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Expense Trend" subtitle="Daily non-rejected spend" className="xl:col-span-2">
          {data.daily?.some(row => row.amount) ? <ResponsiveContainer width="100%" height={315}><AreaChart data={data.daily}><defs><linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#e11d48" stopOpacity={0.28} /><stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={formatDateLabel} {...axis} /><YAxis {...amountAxis} /><Tooltip content={<CurrencyTooltip labelFormatter={formatDateLabel} />} /><Area type="monotone" dataKey="amount" name="Expense" stroke="#e11d48" fill="url(#expenseFill)" strokeWidth={2.2} /></AreaChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Category Share" subtitle="All saved expense categories"><Doughnut data={data.byCategory || []} nameKey="category" /></Panel>
      </div>

      <Panel title="Month-wise Category Expenses" subtitle="Top categories stacked by month; all categories remain in the table below">
          {monthlyChart.some(row => row.amount) ? <ResponsiveContainer width="100%" height={340}><BarChart data={monthlyChart}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...amountAxis} /><Tooltip /><Legend wrapperStyle={{ fontSize: 10 }} />{categoryKeys.map((category, index) => <Bar key={category} dataKey={`category${index}`} name={category} stackId="expense" fill={PALETTE[index % PALETTE.length]} />)}</BarChart></ResponsiveContainer> : <EmptyState />}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Payment Modes" subtitle="How expenses were paid">
          {data.byPaymentMode?.length ? <ResponsiveContainer width="100%" height={300}><BarChart data={data.byPaymentMode} layout="vertical" margin={{ left: 25, right: 16 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" {...amountAxis} /><YAxis type="category" dataKey="mode" width={105} {...axis} /><Tooltip content={<CurrencyTooltip />} /><Bar dataKey="amount" name="Expense" fill="#8b5cf6" /></BarChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Top Payees" subtitle="Highest spend recipients" bodyClassName="p-0">
          <SimpleTable rows={data.topPayees || []} rowKey={row => row.payee} columns={[
            { key: 'payee', label: 'Payee', render: row => <div><strong>{row.payee}</strong><p className="text-[10px] text-slate-400">{row.categories?.join(', ')}</p></div> },
            { key: 'count', label: 'Entries', align: 'right' },
            { key: 'amount', label: 'Amount', align: 'right', render: row => <strong>{formatCurrency(row.amount)}</strong> }
          ]} />
        </Panel>
      </div>
      {summary.highestExpense && <InfoNote>Largest saved expense: <strong>{formatCurrency(summary.highestExpense.amount)}</strong> in {summary.highestExpense.category} on {formatDate(summary.highestExpense.date)}{summary.highestExpense.description ? ` — ${summary.highestExpense.description}` : ''}.</InfoNote>}
    </>
  );
};

const CreditView = ({ data, customerId, setCustomerId, customerSearch, setCustomerSearch }) => {
  const summary = data.summary || {};
  const customers = useMemo(() => {
    const needle = customerSearch.trim().toLowerCase();
    return (data.customers || []).filter(row => !needle || row.partyName?.toLowerCase().includes(needle)).slice(0, 150);
  }, [data.customers, customerSearch]);
  const selected = data.selectedCustomer;
  return (
    <>
      {summary.cachedBalanceMismatchCount > 0 && <InfoNote tone="warning"><strong>{formatNumber(summary.cachedBalanceMismatchCount)} Credit Management cache rows disagree with the ledger.</strong> This analysis uses canonicalized Credit Ledger balances; the stale cache is shown only as a data-quality warning.</InfoNote>}
      <MetricGrid>
        <Metric label="Outstanding" value={formatCurrency(summary.outstanding, true)} />
        <Metric label="Credit Given" value={formatCurrency(summary.creditGiven, true)} />
        <Metric label="Recovered" value={formatCurrency(summary.paymentsReceived, true)} tone="good" />
        <Metric label="Net Movement" value={formatCurrency(summary.netMovement, true)} tone={summary.netMovement > 0 ? 'bad' : 'good'} />
        <Metric label="Avg Days to Pay" value={summary.averageDaysToPay === null ? 'Not available' : `${formatNumber(summary.averageDaysToPay, 1)} days`} />
        <Metric label="Avg Open Age" value={summary.averageOpenAgeDays === null ? 'Not available' : `${formatNumber(summary.averageOpenAgeDays, 1)} days`} />
      </MetricGrid>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Credit Movement by Month" subtitle="Credit given, recovered and net balance movement" className="xl:col-span-2">
          {data.monthly?.some(row => row.given || row.received || row.netMovement) ? <ResponsiveContainer width="100%" height={330}><ComposedChart data={data.monthly}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...amountAxis} /><Tooltip content={<CurrencyTooltip />} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="given" name="Credit given" fill="#8b5cf6" /><Bar dataKey="received" name="Recovered" fill="#10b981" /><Line type="monotone" dataKey="netMovement" name="Net movement" stroke="#e11d48" strokeWidth={2.3} /></ComposedChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Outstanding Ageing" subtitle={`${formatPercent(data.basis?.ageingCoverage)} ledger amount classified`}><Doughnut data={data.ageing || []} nameKey="label" /></Panel>
      </div>

      <Panel title="Top Outstanding Customers" subtitle="Ledger-derived positive balances" bodyClassName="p-0">
        <SimpleTable rows={data.topOutstanding || []} rowKey={row => row.partyId || row.creditId} columns={[
          { key: 'rank', label: '#', render: (_, index) => index + 1 },
          { key: 'partyName', label: 'Customer', render: row => <div><strong>{row.partyName}</strong><p className="text-[10px] text-slate-400">{row.partyType}</p></div> },
          { key: 'outstanding', label: 'Outstanding', align: 'right', render: row => <strong className="text-amber-700">{formatCurrency(row.outstanding)}</strong> },
          { key: 'creditLimit', label: 'Limit', align: 'right', render: row => formatCurrency(row.creditLimit) },
          { key: 'daysPastDue', label: 'Past due', align: 'right', render: row => row.daysPastDue ? <span className="font-semibold text-rose-600">{row.daysPastDue} days</span> : 'Within terms' },
          { key: 'lastPaymentDate', label: 'Last payment', render: row => formatDate(row.lastPaymentDate) }
        ]} />
      </Panel>

      <Panel title="Individual Customer Analysis" subtitle="Search and select a customer to inspect average credit days and invoice history">
        <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_minmax(280px,2fr)]">
          <label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Find customer</span><span className="flex items-center gap-2 border border-slate-300 bg-white px-3 py-2" style={{ borderRadius: 8 }}><FaSearch className="text-slate-400" /><input value={customerSearch} onChange={event => setCustomerSearch(event.target.value)} placeholder="Type customer name…" className="w-full bg-transparent text-xs outline-none" /></span></label>
          <label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Customer</span><select value={customerId} onChange={event => setCustomerId(event.target.value)} className="w-full border border-slate-300 bg-white px-3 py-2 text-xs" style={{ borderRadius: 8 }}><option value="">Select a customer</option>{customers.map(row => <option key={row.creditId} value={row.creditId}>{row.partyName} · {row.partyType} · {formatCurrency(row.outstanding)}</option>)}</select></label>
        </div>
        {!customerId && <div className="mt-4"><EmptyState title="Select a customer for drill-down" message="The summary above remains portfolio-wide; selecting a customer loads only that customer's reconciled ledger history." /></div>}
        {customerId && !selected && <div className="mt-4"><EmptyState title="No matching customer detail" /></div>}
        {selected && (
          <div className="mt-5 space-y-4 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-bold text-slate-900">{selected.partyName}</h3><p className="text-[11px] text-slate-500">{selected.partyType} · {selected.contactNumber || 'No contact number'}</p></div><span className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-600" style={{ borderRadius: 99 }}>{selected.creditStatus || 'Active'}</span></div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5"><Metric label="Outstanding" value={formatCurrency(selected.outstanding, true)} /><Metric label="Advance" value={formatCurrency(selected.advanceBalance, true)} /><Metric label="Limit" value={formatCurrency(selected.creditLimit, true)} /><Metric label="Terms" value={`${formatNumber(selected.paymentTermsDays)} days`} /><Metric label="Avg Pay Time" value={selected.averageDaysToPay === null ? 'Not available' : `${formatNumber(selected.averageDaysToPay, 1)} days`} /></div>
            {selected.monthly?.some(row => row.given || row.received) && <ResponsiveContainer width="100%" height={285}><BarChart data={selected.monthly}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...amountAxis} /><Tooltip content={<CurrencyTooltip />} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="given" name="Credit given" fill="#8b5cf6" /><Bar dataKey="received" name="Received" fill="#10b981" /></BarChart></ResponsiveContainer>}
            <SimpleTable rows={selected.openInvoices || []} emptyTitle="No open invoices" rowKey={row => row.key || row.invoiceNumber} maxHeight={320} columns={[
              { key: 'invoiceNumber', label: 'Open invoice', render: row => <strong>{row.invoiceNumber}</strong> },
              { key: 'openedAt', label: 'Opened', render: row => formatDate(row.openedAt) },
              { key: 'ageDays', label: 'Age', align: 'right', render: row => `${row.ageDays} days` },
              { key: 'paymentTermsDays', label: 'Terms', align: 'right', render: row => `${row.paymentTermsDays} days` },
              { key: 'overdueDays', label: 'Overdue', align: 'right', render: row => row.overdueDays ? <span className="font-semibold text-rose-600">{row.overdueDays} days</span> : 'No' },
              { key: 'outstanding', label: 'Outstanding', align: 'right', render: row => <strong>{formatCurrency(row.outstanding)}</strong> }
            ]} />
          </div>
        )}
      </Panel>
    </>
  );
};

const quantityLabel = value => {
  const quantity = Number(value) || 0;
  const sign = quantity < 0 ? '-' : '';
  const absolute = Math.abs(quantity);
  const boxes = Math.floor(absolute);
  const pieces = Math.round((absolute - boxes) * 100);
  return `${sign}${formatNumber(boxes)} box${boxes === 1 ? '' : 'es'}${pieces ? ` ${pieces} pc` : ''}`;
};

const SkuView = ({ data, productKey, setProductKey }) => {
  const summary = data.summary || {};
  const selected = (data.products || []).find(row => row.key === productKey) || null;
  return (
    <>
      {(data.quality?.unmatchedItems > 0 || data.quality?.unattributedRevenue) && <InfoNote tone="warning"><strong>Attribution coverage: {formatPercent(data.quality?.attributionCoverage)}.</strong> {formatNumber(data.quality?.unmatchedItems)} item references are unmatched and {formatCurrency(data.quality?.unattributedRevenue)} could not be allocated to a saved item row.</InfoNote>}
      <MetricGrid>
        <Metric label="Net Revenue" value={formatCurrency(summary.netRevenue, true)} />
        <Metric label="Retail Revenue" value={formatCurrency(summary.retailRevenue, true)} />
        <Metric label="Counter Revenue" value={formatCurrency(summary.counterRevenue, true)} />
        <Metric label="Selling SKUs" value={formatNumber(summary.sellingSkus)} hint={`${formatNumber(summary.totalActiveSkus)} active master SKUs`} />
        <Metric label="Adjustments" value={formatCurrency(summary.adjustmentValue, true)} />
        <Metric label="Live Stock Value" value={formatCurrency(summary.stockValue, true)} />
      </MetricGrid>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Top SKU Revenue" subtitle="Highest attributed net revenue" className="xl:col-span-2">
          {data.top?.length ? <ResponsiveContainer width="100%" height={390}><BarChart data={data.top.slice(0, 12)} layout="vertical" margin={{ left: 52, right: 18 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" {...amountAxis} /><YAxis type="category" dataKey="productName" width={145} tick={{ fontSize: 9, fill: '#475569' }} axisLine={false} tickLine={false} tickFormatter={value => value.length > 21 ? `${value.slice(0, 20)}…` : value} /><Tooltip content={<CurrencyTooltip />} /><Bar dataKey="netRevenue" name="Net revenue" fill="#4f46e5" /></BarChart></ResponsiveContainer> : <EmptyState />}
        </Panel>
        <Panel title="Channel Revenue" subtitle="SKU-attributed retail vs counter"><Doughnut data={[{ source: 'Retail', amount: summary.retailRevenue }, { source: 'Counter', amount: summary.counterRevenue }]} nameKey="source" /></Panel>
      </div>

      <Panel title="Individual SKU Trend" subtitle="Select a product to view its month-wise retail, counter and adjustment performance">
        <select value={productKey} onChange={event => setProductKey(event.target.value)} className="w-full max-w-xl border border-slate-300 bg-white px-3 py-2 text-xs" style={{ borderRadius: 8 }}><option value="">Select an SKU</option>{(data.products || []).map(row => <option key={row.key} value={row.key}>#{row.rank} · {row.productName} · {formatCurrency(row.netRevenue)}</option>)}</select>
        {!selected && <EmptyState title="Select an SKU for its monthly trend" />}
        {selected && <div className="mt-4 space-y-4"><div className="grid grid-cols-2 gap-3 md:grid-cols-5"><Metric label="Rank" value={`#${selected.rank}`} /><Metric label="Net Revenue" value={formatCurrency(selected.netRevenue, true)} /><Metric label="Net Quantity" value={quantityLabel(selected.netQuantity)} /><Metric label="Return Rate" value={formatPercent(selected.returnRate)} /><Metric label="Stock Cover" value={selected.stockCoverDays === null ? 'No sales rate' : `${formatNumber(selected.stockCoverDays, 1)} days`} /></div>{selected.monthly?.length ? <ResponsiveContainer width="100%" height={300}><ComposedChart data={selected.monthly}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...amountAxis} /><Tooltip content={<CurrencyTooltip />} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="retailRevenue" name="Retail" fill="#4f46e5" /><Bar dataKey="counterRevenue" name="Counter" fill="#0ea5e9" /><Line type="monotone" dataKey="netRevenue" name="Net revenue" stroke="#10b981" strokeWidth={2.4} /></ComposedChart></ResponsiveContainer> : <EmptyState title="No monthly transactions for this SKU" />}</div>}
      </Panel>

      <Panel title="All SKU Ranking" subtitle="Top-to-bottom performance with live stock and return signals" bodyClassName="p-0">
        <SimpleTable rows={data.products || []} rowKey={row => row.key} maxHeight={580} columns={[
          { key: 'rank', label: 'Rank', align: 'right', render: row => `#${row.rank}` },
          { key: 'productName', label: 'Product', render: row => <div><strong>{row.productName}</strong><p className="text-[10px] text-slate-400">{row.productCode || 'No code'} · {row.type || 'Unclassified'}</p></div> },
          { key: 'netRevenue', label: 'Net revenue', align: 'right', render: row => <strong>{formatCurrency(row.netRevenue)}</strong> },
          { key: 'retailRevenue', label: 'Retail', align: 'right', render: row => formatCurrency(row.retailRevenue) },
          { key: 'counterRevenue', label: 'Counter', align: 'right', render: row => formatCurrency(row.counterRevenue) },
          { key: 'netQuantity', label: 'Net qty', align: 'right', render: row => quantityLabel(row.netQuantity) },
          { key: 'returnRate', label: 'Return rate', align: 'right', render: row => <span className={row.returnRate > 2 ? 'font-semibold text-rose-600' : ''}>{formatPercent(row.returnRate)}</span> },
          { key: 'currentStock', label: 'Stock', align: 'right', render: row => quantityLabel(row.currentStock) },
          { key: 'stockCoverDays', label: 'Cover', align: 'right', render: row => row.stockCoverDays === null ? '—' : `${formatNumber(row.stockCoverDays, 1)} d` }
        ]} />
      </Panel>
    </>
  );
};

const ExecutiveAnalyticsDetail = () => {
  const { section } = useParams();
  const config = SECTIONS[section];
  const today = localDateKey();
  const initialRange = rangeForPreset('month', today);
  const [range, setRange] = useState(initialRange);
  const [draftRange, setDraftRange] = useState(initialRange);
  const [preset, setPreset] = useState('month');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [productKey, setProductKey] = useState('');

  useEffect(() => {
    setCustomerId('');
    setCustomerSearch('');
    setProductKey('');
    setData(null);
  }, [section]);

  const load = useCallback(async () => {
    if (!config) return;
    try {
      setLoading(true);
      setError('');
      const result = await getExecutiveAnalyticsSection(section, {
        startDate: range.startDate,
        endDate: range.endDate,
        ...(section === 'credit' && customerId ? { customerId } : {})
      });
      if (!result) throw new Error('The analytics API returned no data.');
      setData(result);
    } catch (requestError) {
      const message = requestError?.message || requestError?.response?.data?.message || 'Unable to load analytics.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [config, customerId, range.endDate, range.startDate, section]);

  useEffect(() => { load(); }, [load]);

  if (!config) return <ErrorState message="This analytics section does not exist." />;
  const HeaderIcon = config.icon;

  const applyPreset = key => {
    const next = rangeForPreset(key, today);
    setPreset(key);
    setDraftRange(next);
    setRange(next);
  };

  const applyCustomRange = () => {
    if (!draftRange.startDate || !draftRange.endDate || draftRange.startDate > draftRange.endDate) {
      toast.error('Choose a valid start and end date.');
      return;
    }
    setPreset('custom');
    setRange(draftRange);
  };

  let content = null;
  if (data) {
    if (section === 'contribution') content = <ContributionView data={data} />;
    else if (section === 'returns') content = <ReturnsView data={data} />;
    else if (section === 'sales') content = <SalesView data={data} />;
    else if (section === 'expenses') content = <ExpensesView data={data} />;
    else if (section === 'credit') content = <CreditView data={data} customerId={customerId} setCustomerId={setCustomerId} customerSearch={customerSearch} setCustomerSearch={setCustomerSearch} />;
    else if (section === 'sku') content = <SkuView data={data} productKey={productKey} setProductKey={setProductKey} />;
  }

  return (
    <div className="mx-auto max-w-[1720px] space-y-4 pb-4">
      <header className="border border-slate-200 bg-white p-5 shadow-sm" style={{ borderRadius: 16 }}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Link to="/home" className="mt-0.5 flex h-9 w-9 items-center justify-center border border-slate-200 bg-slate-50 text-slate-500 hover:border-indigo-200 hover:text-indigo-600" style={{ borderRadius: 10 }} title="Back to Executive Home"><FaArrowLeft /></Link>
            <div><p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600"><HeaderIcon /> {config.eyebrow}</p><h1 className="mt-1 text-xl font-bold text-slate-950">{config.title}</h1><p className="mt-1 max-w-3xl text-xs text-slate-500">{config.description}</p></div>
          </div>
          <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60" style={{ borderRadius: 9 }}><FaRedo className={loading ? 'animate-spin' : ''} />Refresh data</button>
        </div>
      </header>

      <Panel title="Date Filter" subtitle="All figures and rankings below use this selected period" bodyClassName="p-3.5">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-wrap gap-1.5">{PRESETS.map(([key, label]) => <button key={key} type="button" onClick={() => applyPreset(key)} className={`px-3 py-2 text-[11px] font-bold transition-colors ${preset === key ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-indigo-600'}`} style={{ borderRadius: 8 }}>{label}</button>)}</div>
          <div className="ml-auto flex flex-wrap items-end gap-2">
            <label><span className="mb-1 block text-[9px] font-bold uppercase text-slate-500">From</span><input type="date" value={draftRange.startDate} max={today} onChange={event => { setDraftRange(current => ({ ...current, startDate: event.target.value })); setPreset('custom'); }} className="border border-slate-300 bg-white px-2.5 py-2 text-[11px]" style={{ borderRadius: 8 }} /></label>
            <label><span className="mb-1 block text-[9px] font-bold uppercase text-slate-500">To</span><input type="date" value={draftRange.endDate} max={today} onChange={event => { setDraftRange(current => ({ ...current, endDate: event.target.value })); setPreset('custom'); }} className="border border-slate-300 bg-white px-2.5 py-2 text-[11px]" style={{ borderRadius: 8 }} /></label>
            <button type="button" onClick={applyCustomRange} className="inline-flex h-[35px] items-center gap-1.5 bg-indigo-600 px-3 text-[11px] font-bold text-white hover:bg-indigo-700" style={{ borderRadius: 8 }}><FaFilter />Apply</button>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500"><FaCalendarAlt /> Showing {formatDate(range.startDate)} to {formatDate(range.endDate)}{data?.range?.dayCount ? ` · ${formatNumber(data.range.dayCount)} days` : ''}</div>
      </Panel>

      {loading && !data ? <LoadingState /> : error && !data ? <ErrorState message={error} onRetry={load} /> : (
        <div className={`space-y-4 transition-opacity ${loading ? 'pointer-events-none opacity-60' : 'opacity-100'}`}>
          {content}
          <InfoNote><strong>Data basis:</strong> {typeof data?.basis === 'string' ? data.basis : Object.entries(data?.basis || {}).map(([key, value]) => `${key}: ${value}`).join(' · ')}. Generated {formatDate(data?.generatedAt, true)}.</InfoNote>
        </div>
      )}
    </div>
  );
};

export default ExecutiveAnalyticsDetail;
