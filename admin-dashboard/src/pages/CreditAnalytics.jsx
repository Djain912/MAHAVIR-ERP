import React, { useEffect, useMemo, useState } from 'react';
import { FaFileExcel, FaFilePdf, FaSync } from 'react-icons/fa';
import Button from '../components/Button';
import { getDayWiseInvoiceReport } from '../services/creditLedgerService';
import { buildCreditAnalytics, compareCreditBills, CREDIT_FOLLOW_UP_DAYS, creditDate, isInAgeBand } from '../utils/creditAnalytics';
import { formatDateDMY } from '../utils/excelDate';

const PAGE_SIZE = 50;
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const fmt = amount => currency.format(amount);
const fmtDate = date => formatDateDMY(creditDate(date), '—');
const count = value => value.toLocaleString('en-IN');
const lower = value => String(value || '').toLowerCase();
const field = 'mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900';
const numberCell = 'text-right tabular-nums whitespace-nowrap';
const ageColors = ['bg-indigo-500', 'bg-sky-500', 'bg-amber-500', 'bg-orange-500', 'bg-rose-600', 'bg-slate-500'];

function AnalyticsTable({ columns, rows, emptyMessage }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-600">
          <tr>
            {columns.map(([name, , numeric]) => (
              <th key={name} scope="col" className={`whitespace-nowrap px-4 py-3 font-semibold ${numeric ? 'text-right' : ''}`}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(row => (
            <tr key={row.key ?? row.partyKey} className="hover:bg-slate-50">
              {columns.map(([name, render, numeric]) => (
                <td key={name} className={`px-4 py-3 ${numeric ? numberCell : ''}`}>{render(row)}</td>
              ))}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-slate-600">{emptyMessage}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function AgingBreakdown({ aging, openBalance, activeBand, onSelect }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4" aria-labelledby="credit-aging-title">
      <h2 id="credit-aging-title" className="text-sm font-semibold text-slate-900">Outstanding by age</h2>
      <div className="my-3 flex h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        {aging.map((band, index) => (
          <div key={band.label} className={ageColors[index]} style={{ width: `${openBalance ? 100 * band.balance / openBalance : 0}%` }} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {aging.map((band, index) => {
          const className = 'rounded border border-slate-200 px-3 py-2 text-left text-xs';
          const contents = (
            <>
              <span className="flex items-center gap-2 text-slate-600">
                <span className={`h-2 w-2 rounded-full ${ageColors[index]}`} aria-hidden="true" />
                {band.label} · {count(band.count)}
              </span>
              <strong className="mt-1 block text-sm text-slate-900">{fmt(band.balance)}</strong>
            </>
          );
          return (
            <button key={band.label} type="button" aria-pressed={activeBand === band.label}
              onClick={() => onSelect(band.label)}
              className={`${className} hover:bg-slate-50 aria-pressed:border-indigo-400 aria-pressed:bg-indigo-50`}>
              {contents}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function CreditAnalytics() {
  const [report, setReport] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportingBill, setExportingBill] = useState(null);
  const [exportError, setExportError] = useState('');
  const [view, setView] = useState('bills');
  const [search, setSearch] = useState('');
  const [partyType, setPartyType] = useState('');
  const [route, setRoute] = useState('');
  const [ageBand, setAgeBand] = useState('');
  const [sortOrder, setSortOrder] = useState('oldest');
  const [partyKey, setPartyKey] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    getDayWiseInvoiceReport({}, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        if (!result.success || !Array.isArray(result.data?.invoices)) throw new Error('Credit invoice data is unavailable.');
        setReport({ invoices: result.data.invoices, asOf: creditDate(new Date()) });
      })
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(error.message || 'Could not load credit invoices. Try refreshing.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const analytics = useMemo(() => report && buildCreditAnalytics(report.invoices, report.asOf), [report]);
  const openBills = analytics?.openBills;
  const routes = useMemo(() => [...new Set((openBills || []).map(bill => bill.managerName)
    .filter(name => name && name !== '-'))].sort((a, b) => a.localeCompare(b)), [openBills]);
  const partyTypes = useMemo(() => [...new Set((analytics?.parties || []).map(party => party.customerType)
    .filter(Boolean))].sort(), [analytics]);
  const selectedParty = analytics?.parties.find(party => party.partyKey === partyKey);
  const rows = useMemo(() => {
    if (!analytics) return [];
    const term = lower(search.trim());
    const matchType = row => !partyType || row.customerType === partyType;
    if (view === 'parties') {
      return analytics.parties.filter(party => matchType(party) && lower(party.customerName).includes(term));
    }
    const band = analytics.aging.find(item => item.label === ageBand);
    return analytics.openBills.filter(bill => matchType(bill) &&
      (!partyKey || bill.partyKey === partyKey) && (!route || bill.managerName === route) &&
      (ageBand === 'all' || (band
        ? (band.min == null ? bill.age == null : isInAgeBand(bill.age, band))
        : bill.needsFollowUp)) &&
      [bill.customerName, bill.invoiceNumber, bill.salesmanName].some(value => lower(value).includes(term)))
      .sort((a, b) => compareCreditBills(a, b, sortOrder));
  }, [analytics, view, search, partyType, partyKey, route, ageBand, sortOrder]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(start, start + PAGE_SIZE);
  const filteredBalance = view === 'bills' ? rows.reduce((sum, row) => sum + row.balanceAmount, 0) : 0;

  const resetFilters = () => {
    setSearch('');
    setPartyType('');
    setRoute('');
    setAgeBand('');
    setPartyKey('');
    setPage(1);
  };

  const openParty = party => {
    resetFilters();
    setPartyKey(party.partyKey);
    setView('bills');
  };

  const exportExcel = async () => {
    setExportError('');
    setExporting(true);
    try {
      const { downloadCreditAnalytics } = await import('../utils/creditAnalyticsExcel');
      downloadCreditAnalytics(rows, view, report.asOf, ageBand);
    } catch {
      setExportError('The Excel download failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const exportBillPDF = async bill => {
    setExportError('');
    setExportingBill(bill.key);
    try {
      const { downloadCreditBillPDF } = await import('../utils/creditBillPDF');
      downloadCreditBillPDF(bill, report.asOf);
    } catch {
      setExportError(`Could not download the PDF for invoice ${bill.invoiceNumber}. Please try again.`);
    } finally {
      setExportingBill(null);
    }
  };

  const invoiceColumns = [
    ['Invoice / Credit date', bill => (
      <div className="whitespace-nowrap">
        <div className="font-semibold text-slate-900">{bill.invoiceNumber}</div>
        <div className="text-xs text-slate-500">{fmtDate(bill.date)}</div>
      </div>
    )],
    ['Party', bill => (
      <div className="min-w-40">
        <div className="font-medium">{bill.customerName}</div>
        <div className="text-xs text-slate-500">{bill.customerType || '—'}</div>
        {bill.partyConflict && <div className="text-xs font-medium text-amber-700">Review party assignment</div>}
      </div>
    )],
    ['Age', bill => <span className="whitespace-nowrap rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
      {bill.age == null ? '—' : `${bill.age} days`}
    </span>],
    ['Credit given', bill => fmt(bill.invoiceAmount), true],
    ['Received', bill => fmt(bill.receivedAmount), true],
    ['Balance due', bill => <strong className="text-rose-700">{fmt(bill.balanceAmount)}</strong>, true],
    ['Last received', bill => fmtDate(bill.creditReceivedDate)],
    ['Salesman / MGR', bill => (
      <div className="min-w-28">
        <div>{bill.salesmanName || '—'}</div>
        <div className="text-xs text-slate-500">{bill.managerName || '—'}</div>
      </div>
    )],
    ['Remarks', bill => <div className="min-w-40 max-w-64 break-words text-xs text-slate-600">{bill.remarks || '—'}</div>],
    ['Download', bill => (
      <button type="button" aria-label={`Download PDF for invoice ${bill.invoiceNumber}`}
        disabled={loading || !!loadError || exportingBill !== null} onClick={() => exportBillPDF(bill)}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">
        <FaFilePdf aria-hidden="true" /> {exportingBill === bill.key ? 'Preparing…' : 'Bill PDF'}
      </button>
    )]
  ];
  const partyColumns = [
    ['Party', party => (
      <div className="min-w-40">
        <div className="font-semibold">{party.customerName}</div>
        <div className="text-xs text-slate-500">{party.customerType || '—'}</div>
      </div>
    )],
    ['Bills', party => count(party.billCount), true],
    ['Credit given', party => fmt(party.creditGiven), true],
    ['Received', party => fmt(party.received), true],
    ['Open bill balance', party => fmt(party.openBalance), true],
    ['Balance over 7 days', party => <strong className="text-rose-700">{fmt(party.agedBalance)}</strong>, true],
    ['Follow-up', party => party.agedCount ? (
      <button type="button" className="whitespace-nowrap text-xs font-semibold text-indigo-700 hover:underline" onClick={() => openParty(party)}>
        View {count(party.agedCount)} {party.agedCount === 1 ? 'bill' : 'bills'}
      </button>
    ) : '—']
  ];

  return (
    <main className="space-y-4 text-slate-800">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Credit Analytics</h1>
          {report && <p className="mt-1 text-xs text-slate-500">Invoice balances as of {fmtDate(report.asOf)} (IST)</p>}
        </div>
        <Button variant="secondary" icon={FaSync} loading={loading} onClick={() => setRevision(value => value + 1)}>Refresh</Button>
      </header>
      {loadError && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadError}</p>}
      {!analytics && loading && <p role="status" className="p-4 text-sm text-slate-600">Loading credit invoices…</p>}
      {analytics && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Credit given', analytics.totals.creditGiven],
              ['Received on bills', analytics.totals.received],
              ['Open bill balance', analytics.totals.openBalance],
              ['Balance over 7 days', analytics.totals.agedBalance]
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-white p-4">
                <dt className="text-xs font-semibold text-slate-600">{label}</dt>
                <dd className="mt-1 break-words text-lg font-bold tabular-nums">{fmt(value)}</dd>
              </div>
            ))}
          </dl>
          <AgingBreakdown aging={analytics.aging} openBalance={analytics.totals.openBalance}
            activeBand={view === 'bills' ? ageBand : ''} onSelect={label => {
              setView('bills');
              setAgeBand(value => value === label ? '' : label);
              setPage(1);
            }} />
          <section className="rounded-lg border border-slate-200 bg-white" aria-label="Credit reports">
            <div className="space-y-3 border-b border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1 rounded bg-slate-100 p-1" aria-label="Credit report view">
                  {[['bills', 'Outstanding bills'], ['parties', 'By party']].map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); resetFilters(); }}
                      className="rounded px-3 py-1.5 text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-indigo-700 aria-pressed:shadow-sm">
                      {label}
                    </button>
                  ))}
                </div>
                <Button variant="success" icon={FaFileExcel} loading={exporting} disabled={loading || !!loadError || !rows.length}
                  onClick={exportExcel}>Download Excel</Button>
              </div>
              {view === 'bills' && <p className="text-xs text-slate-600">Includes unpaid and partially paid bills. Age starts on the credit date.</p>}
              <div className={`grid gap-3 sm:grid-cols-2 ${view === 'bills' ? 'xl:grid-cols-5' : ''}`}>
                <label className="text-xs font-semibold text-slate-700">
                  Search
                  <input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}
                    placeholder={view === 'bills' ? 'Party, invoice number or salesman' : 'Party name'} className={field} />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Party type
                  <select value={partyType} onChange={event => { setPartyType(event.target.value); setPage(1); }} className={field}>
                    <option value="">All party types</option>
                    {partyTypes.map(type => <option key={type}>{type}</option>)}
                  </select>
                </label>
                {view === 'bills' && (
                  <>
                    <label className="text-xs font-semibold text-slate-700">
                      MGR / Route
                      <select value={route} onChange={event => { setRoute(event.target.value); setPage(1); }} className={field}>
                        <option value="">All routes</option>
                        {routes.map(name => <option key={name}>{name}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-700">
                      Age
                      <select aria-label="Age" value={ageBand} onChange={event => { setAgeBand(event.target.value); setPage(1); }} className={field}>
                        <option value="">Over {CREDIT_FOLLOW_UP_DAYS} days</option>
                        <option value="all">All ages</option>
                        {analytics.aging.map(band => <option key={band.label}>{band.label}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-700">
                      Sort by date
                      <select aria-label="Sort by date" value={sortOrder} onChange={event => { setSortOrder(event.target.value); setPage(1); }} className={field}>
                        <option value="oldest">Oldest first</option>
                        <option value="newest">Newest first</option>
                      </select>
                    </label>
                  </>
                )}
              </div>
              {selectedParty && view === 'bills' && (
                <button type="button" onClick={() => { setPartyKey(''); setPage(1); }}
                  className="rounded bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700">
                  {selectedParty.customerName} × <span className="sr-only">Clear party filter</span>
                </button>
              )}
              {exportError && <p role="alert" className="text-xs text-red-700">{exportError}</p>}
              <p className="text-xs font-semibold text-slate-600" aria-live="polite">
                {count(rows.length)} {view === 'bills'
                  ? `${rows.length === 1 ? 'bill' : 'bills'} · ${fmt(filteredBalance)} due`
                  : rows.length === 1 ? 'party' : 'parties'}
              </p>
            </div>
            <AnalyticsTable columns={view === 'bills' ? invoiceColumns : partyColumns} rows={visibleRows}
              emptyMessage={view === 'bills' ? 'No outstanding bills match these filters.' : 'No parties match these filters.'} />
            {pageCount > 1 && (
              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
                <p className="text-xs text-slate-600">Showing {count(start + 1)}–{count(start + visibleRows.length)} of {count(rows.length)}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                  <Button size="sm" variant="secondary" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button>
                </div>
              </footer>
            )}
          </section>
        </>
      )}
    </main>
  );
}
