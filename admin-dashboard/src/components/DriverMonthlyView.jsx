/**
 * DriverMonthlyView — Monthly driver short/more table
 * Two tables (RGB + Cash) with rows = drivers, columns = days of month.
 * Mirrors the Excel report layout the user shared.
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';
import { FaSync, FaChartBar, FaExclamationTriangle } from 'react-icons/fa';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DriverMonthlyView = () => {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1); // 1-indexed
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const requestRef = useRef(0);

  const fetchData = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/cash-collections/rgb-stats/monthly', {
        params: { year: selectedYear, month: selectedMonth }
      });
      if (requestId !== requestRef.current) return;
      if (res.data.success) {
        setData(res.data.data);
      } else {
        setError('Failed to load monthly data');
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err.response?.data?.message || 'Failed to load monthly data');
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }, [selectedYear, selectedMonth]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const formatRGB = (val) => {
    if (val === 0 || val === null || val === undefined) return '0';
    return Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  };

  const formatCash = (val) => {
    if (val === 0 || val === null || val === undefined) return '0';
    return Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  };

  // Color class for a value: positive = short (red/yellow bg), negative = more (green bg), zero = neutral
  const rgbCellClass = (val) => {
    if (!val || val === 0) return 'text-slate-400';
    if (val > 0) return 'text-red-700 font-semibold';
    return 'text-green-700 font-semibold';
  };

  const cashCellClass = (val) => {
    if (!val || val === 0) return 'text-slate-400';
    if (val > 0) return 'text-red-700 font-semibold';
    return 'text-green-700 font-semibold';
  };

  const highlightCell = (val) => {
    if (!val || val === 0) return '';
    if (val > 0) return 'bg-red-50';
    return 'bg-green-50';
  };

  const daysInMonth = data?.daysInMonth || 31;
  const drivers = data?.drivers || [];

  // Build year options (current year and 3 years back)
  const yearOptions = [];
  for (let y = now.getFullYear() + 1; y >= now.getFullYear() - 3; y--) {
    yearOptions.push(y);
  }

  // Column header days
  const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Compute totals row
  const buildTotals = (field) => {
    const totals = {};
    for (let d = 1; d <= daysInMonth; d++) {
      totals[d] = drivers.reduce((sum, dr) => sum + (dr.days[d]?.[field] || 0), 0);
    }
    return totals;
  };
  const rgbDayTotals = buildTotals('rgb');
  const cashDayTotals = buildTotals('cash');

  const monthLabel = MONTHS[selectedMonth - 1] + '-' + String(selectedYear).slice(-2);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="animate-spin rounded-full h-8 w-8 border-4 border-indigo-600 border-t-transparent"></div>
        <span className="ml-3 text-slate-600 text-sm">Loading monthly data...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm px-4 py-2.5 flex items-center gap-3 flex-wrap">
        {/* Month selector */}
        <div className="flex items-center gap-1 flex-wrap">
          {MONTHS.map((m, idx) => (
            <button
              key={m}
              onClick={() => setSelectedMonth(idx + 1)}
              className={`px-2.5 py-1 text-xs font-bold rounded transition-colors ${
                selectedMonth === idx + 1
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Year selector */}
        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(parseInt(e.target.value))}
          className="px-2 py-1 border border-slate-200 rounded text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        >
          {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
        </select>

        <button
          onClick={fetchData}
          className="ml-auto px-3 py-1 bg-indigo-600 text-white text-xs font-bold rounded shadow-sm hover:bg-indigo-700 flex items-center gap-1"
        >
          <FaSync className="text-xs" /> Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-2 text-red-700 text-sm">
          <FaExclamationTriangle /> {error}
        </div>
      )}

      {drivers.length === 0 && !loading && !error && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-slate-500">
          <FaChartBar className="mx-auto text-3xl mb-2 text-slate-300" />
          <p className="font-semibold">No settled collections found for {MONTHS[selectedMonth - 1]} {selectedYear}</p>
          <p className="text-xs mt-1">Data appears after admin saves driver settlements</p>
        </div>
      )}

      {drivers.length > 0 && (
        <>
          {/* ===== TABLE 1: CLOSING SHORT CASH (RGB Short/More) ===== */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-slate-700 to-slate-800 px-4 py-2 flex items-center gap-2">
              <FaChartBar className="text-white text-xs" />
              <span className="text-white text-xs font-bold uppercase tracking-wider">
                RGB Short / More — {MONTHS[selectedMonth - 1]} {selectedYear}
              </span>
              <span className="ml-auto text-slate-400 text-[10px]">(Positive = Short | Negative = More)</span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-xs border-collapse">
                <thead>
                  {/* Header row */}
                  <tr className="bg-slate-100 border-b-2 border-slate-300">
                    <th className="sticky left-0 z-10 bg-slate-100 px-2 py-2 text-center text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[32px]">SR</th>
                    <th className="sticky left-8 z-10 bg-slate-100 px-3 py-2 text-left text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[120px]">Salesman</th>
                    <th className="px-2 py-2 text-center text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[70px] bg-yellow-50">
                      Closing Short
                      <div className="text-[9px] font-normal text-slate-400 normal-case">(Prev. Period)</div>
                    </th>
                    <th className="px-2 py-2 text-center text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[70px] bg-yellow-100">
                      Current Short
                      <div className="text-[9px] font-normal text-slate-400 normal-case">(Closing This Month)</div>
                    </th>
                    <th className="px-2 py-2 text-center text-[10px] font-bold text-slate-600 uppercase border-r border-slate-300 min-w-[60px] bg-blue-50">
                      Total
                      <div className="text-[9px] font-normal text-slate-400 normal-case">(Month)</div>
                    </th>
                    <th className="px-2 py-2 text-center text-[10px] font-bold text-indigo-700 uppercase border-r border-slate-300 min-w-[72px] bg-indigo-50">
                      Sales Total
                      <div className="text-[9px] font-normal text-indigo-400 normal-case">(Signed Qty)</div>
                    </th>
                    {dayHeaders.map(d => (
                      <th key={d} className="px-1 py-2 text-center text-[10px] font-bold text-slate-500 border-r border-slate-200 min-w-[38px]">
                        {String(d).padStart(2, '0')}-{MONTHS[selectedMonth - 1]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {drivers.map((driver, idx) => (
                    <tr key={driver.driverId} className="hover:bg-indigo-50/30">
                      <td className="sticky left-0 z-10 bg-white px-2 py-1.5 text-center text-[10px] text-slate-500 border-r border-slate-200">{idx + 1}</td>
                      <td className="sticky left-8 z-10 bg-white px-3 py-1.5 border-r border-slate-200">
                        <div className="font-bold text-slate-800 text-[11px]">{driver.driverName}</div>
                      </td>
                      {/* Closing (previous period) */}
                      <td className={`px-2 py-1.5 text-center border-r border-slate-200 bg-yellow-50 ${rgbCellClass(driver.openingRGBCumulative)}`}>
                        {formatRGB(driver.openingRGBCumulative)}
                      </td>
                      {/* Current (closing this month) */}
                      <td className={`px-2 py-1.5 text-center border-r border-slate-200 bg-yellow-100 font-bold ${rgbCellClass(driver.closingRGBCumulative)}`}>
                        {formatRGB(driver.closingRGBCumulative)}
                      </td>
                      {/* Monthly total */}
                      <td className={`px-2 py-1.5 text-center border-r border-slate-200 bg-blue-50 font-semibold ${rgbCellClass(driver.monthlyRGBTotal)}`}>
                        {formatRGB(driver.monthlyRGBTotal)}
                      </td>
                      <td className={`px-2 py-1.5 text-center border-r border-slate-200 bg-indigo-50 font-semibold ${rgbCellClass(driver.monthlySalesTotal)}`}>
                        {formatRGB(driver.monthlySalesTotal)}
                      </td>
                      {/* Daily values */}
                      {dayHeaders.map(d => {
                        const val = driver.days[d]?.rgb || 0;
                        return (
                          <td key={d} className={`px-1 py-1.5 text-center border-r border-slate-100 ${highlightCell(val)} ${rgbCellClass(val)}`}>
                            {val !== 0 ? formatRGB(val) : <span className="text-slate-300">0</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                  {/* Totals Row */}
                  <tr className="bg-slate-800 font-bold border-t-2 border-slate-400">
                    <td className="sticky left-0 z-10 bg-slate-800 px-2 py-2 text-center text-[10px] text-slate-300 border-r border-slate-600" colSpan={1}></td>
                    <td className="sticky left-8 z-10 bg-slate-800 px-3 py-2 text-[11px] text-white border-r border-slate-600">TOTAL</td>
                    <td className="px-2 py-2 text-center text-[10px] text-yellow-300 border-r border-slate-600 bg-slate-800">
                      {formatRGB(drivers.reduce((s, d) => s + d.openingRGBCumulative, 0))}
                    </td>
                    <td className="px-2 py-2 text-center text-[10px] text-yellow-200 border-r border-slate-600 bg-slate-800">
                      {formatRGB(drivers.reduce((s, d) => s + d.closingRGBCumulative, 0))}
                    </td>
                    <td className="px-2 py-2 text-center text-[10px] text-blue-300 border-r border-slate-600 bg-slate-800">
                      {formatRGB(drivers.reduce((s, d) => s + d.monthlyRGBTotal, 0))}
                    </td>
                    <td className="px-2 py-2 text-center text-[10px] text-indigo-300 border-r border-slate-600 bg-slate-800">
                      {formatRGB(drivers.reduce((s, d) => s + (d.monthlySalesTotal || 0), 0))}
                    </td>
                    {dayHeaders.map(d => {
                      const tot = rgbDayTotals[d] || 0;
                      return (
                        <td key={d} className={`px-1 py-2 text-center text-[10px] border-r border-slate-600 bg-slate-800 ${tot > 0 ? 'text-red-300' : tot < 0 ? 'text-green-300' : 'text-slate-500'}`}>
                          {tot !== 0 ? formatRGB(tot) : '0'}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* ===== TABLE 2: CASH SHORT / MORE ===== */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-700 to-emerald-800 px-4 py-2 flex items-center gap-2">
              <FaChartBar className="text-white text-xs" />
              <span className="text-white text-xs font-bold uppercase tracking-wider">
                Cash Short / More — {MONTHS[selectedMonth - 1]} {selectedYear}
              </span>
              <span className="ml-auto text-emerald-300 text-[10px]">(Positive = Short ₹ | Negative = More ₹)</span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b-2 border-slate-300">
                    <th className="sticky left-0 z-10 bg-slate-100 px-2 py-2 text-center text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[32px]">SR</th>
                    <th className="sticky left-8 z-10 bg-slate-100 px-3 py-2 text-left text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[120px]">Salesman</th>
                    <th className="px-2 py-2 text-center text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[72px] bg-yellow-50">
                      Closing Cash
                      <div className="text-[9px] font-normal text-slate-400 normal-case">(Prev. Period)</div>
                    </th>
                    <th className="px-2 py-2 text-center text-[10px] font-bold text-slate-500 uppercase border-r border-slate-300 min-w-[72px] bg-yellow-100">
                      Current Cash
                      <div className="text-[9px] font-normal text-slate-400 normal-case">(Closing This Month)</div>
                    </th>
                    <th className="px-2 py-2 text-center text-[10px] font-bold text-slate-600 uppercase border-r border-slate-300 min-w-[60px] bg-blue-50">
                      Total
                      <div className="text-[9px] font-normal text-slate-400 normal-case">(Month)</div>
                    </th>
                    {dayHeaders.map(d => (
                      <th key={d} className="px-1 py-2 text-center text-[10px] font-bold text-slate-500 border-r border-slate-200 min-w-[48px]">
                        {String(d).padStart(2, '0')}-{MONTHS[selectedMonth - 1]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {drivers.map((driver, idx) => (
                    <tr key={driver.driverId} className="hover:bg-indigo-50/30">
                      <td className="sticky left-0 z-10 bg-white px-2 py-1.5 text-center text-[10px] text-slate-500 border-r border-slate-200">{idx + 1}</td>
                      <td className="sticky left-8 z-10 bg-white px-3 py-1.5 border-r border-slate-200">
                        <div className="font-bold text-slate-800 text-[11px]">{driver.driverName}</div>
                      </td>
                      {/* Closing (previous period) */}
                      <td className={`px-2 py-1.5 text-center border-r border-slate-200 bg-yellow-50 ${cashCellClass(driver.openingCashCumulative)}`}>
                        {formatCash(driver.openingCashCumulative)}
                      </td>
                      {/* Current (closing this month) */}
                      <td className={`px-2 py-1.5 text-center border-r border-slate-200 bg-yellow-100 font-bold ${cashCellClass(driver.closingCashCumulative)}`}>
                        {formatCash(driver.closingCashCumulative)}
                      </td>
                      {/* Monthly total */}
                      <td className={`px-2 py-1.5 text-center border-r border-slate-200 bg-blue-50 font-semibold ${cashCellClass(driver.monthlyCashTotal)}`}>
                        {formatCash(driver.monthlyCashTotal)}
                      </td>
                      {/* Daily values */}
                      {dayHeaders.map(d => {
                        const val = driver.days[d]?.cash || 0;
                        return (
                          <td key={d} className={`px-1 py-1.5 text-center border-r border-slate-100 ${highlightCell(val)} ${cashCellClass(val)}`}>
                            {val !== 0 ? formatCash(val) : <span className="text-slate-300">0</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                  {/* Totals Row */}
                  <tr className="bg-slate-800 font-bold border-t-2 border-slate-400">
                    <td className="sticky left-0 z-10 bg-slate-800 px-2 py-2 border-r border-slate-600" colSpan={1}></td>
                    <td className="sticky left-8 z-10 bg-slate-800 px-3 py-2 text-[11px] text-white border-r border-slate-600">TOTAL</td>
                    <td className="px-2 py-2 text-center text-[10px] text-yellow-300 border-r border-slate-600 bg-slate-800">
                      {formatCash(drivers.reduce((s, d) => s + d.openingCashCumulative, 0))}
                    </td>
                    <td className="px-2 py-2 text-center text-[10px] text-yellow-200 border-r border-slate-600 bg-slate-800">
                      {formatCash(drivers.reduce((s, d) => s + d.closingCashCumulative, 0))}
                    </td>
                    <td className="px-2 py-2 text-center text-[10px] text-blue-300 border-r border-slate-600 bg-slate-800">
                      {formatCash(drivers.reduce((s, d) => s + d.monthlyCashTotal, 0))}
                    </td>
                    {dayHeaders.map(d => {
                      const tot = cashDayTotals[d] || 0;
                      return (
                        <td key={d} className={`px-1 py-2 text-center text-[10px] border-r border-slate-600 bg-slate-800 ${tot > 0 ? 'text-red-300' : tot < 0 ? 'text-green-300' : 'text-slate-500'}`}>
                          {tot !== 0 ? formatCash(tot) : '0'}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default DriverMonthlyView;
