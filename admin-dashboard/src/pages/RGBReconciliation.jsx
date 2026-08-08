import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getAllPickLists, getPickListById, getRGBTracking, getRGBItemsForReconciliation } from '../services/pickListExtractedService';
import api from '../services/api';
import { FaUser, FaRecycle, FaChartBar, FaExclamationTriangle, FaSearch, FaFilter, FaSync, FaTimes, FaSort, FaSortUp, FaSortDown, FaMoneyBillWave, FaCalendarAlt } from 'react-icons/fa';
import DriverMonthlyView from '../components/DriverMonthlyView';

const RGBReconciliation = () => {
  const [pickLists, setPickLists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedPickList, setSelectedPickList] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [rgbTracking, setRgbTracking] = useState(null);
  const [loadingRGB, setLoadingRGB] = useState(false);
  const [activeView, setActiveView] = useState('monthly');
  const [driverRGBStats, setDriverRGBStats] = useState(null);
  
  const [filters, setFilters] = useState({
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    driverId: '',
    driverSearch: ''
  });
  const [drivers, setDrivers] = useState([]);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const statsRequestRef = useRef(0);

  useEffect(() => {
    fetchDrivers();
  }, []);

  useEffect(() => {
    if (activeView !== 'drivers') return undefined;
    const timer = setTimeout(fetchDriverRGBStats, 250);
    return () => clearTimeout(timer);
  }, [activeView, filters.startDate, filters.endDate, filters.driverId]);

  useEffect(() => {
    if (activeView === 'picklists' && pickLists.length === 0) {
      fetchPickLists();
    }
  }, [activeView]);

  const fetchDrivers = async () => {
    try {
      const response = await api.get('/drivers');
      if (response.data.success) {
        const driverList = Array.isArray(response.data.data) ? response.data.data : 
                          Array.isArray(response.data.drivers) ? response.data.drivers : [];
        setDrivers(driverList);
      }
    } catch (error) {
      console.error('Error fetching drivers:', error);
      setDrivers([]);
    }
  };

  const fetchDriverRGBStats = async () => {
    const requestId = ++statsRequestRef.current;
    try {
      const params = {};
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;
      if (filters.driverId) params.driverId = filters.driverId;
      
      const response = await api.get('/cash-collections/rgb-stats/driver-wise', { params });
      if (response.data.success && requestId === statsRequestRef.current) {
        setDriverRGBStats(response.data.data);
      }
    } catch (error) {
      if (requestId !== statsRequestRef.current) return;
      console.error('Error fetching driver RGB stats:', error);
    }
  };

  const fetchPickLists = async () => {
    try {
      setLoading(true);
      const response = await getRGBItemsForReconciliation();
      const pickListsArray = Array.isArray(response) ? response : response.data || [];
      const sorted = pickListsArray.sort((a, b) => 
        new Date(b.loadOutDate || b.createdAt) - new Date(a.loadOutDate || a.createdAt)
      );
      setPickLists(sorted);
    } catch (error) {
      console.error('Error fetching RGB pick lists:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const rgbItemsOnly = useMemo(() => {
    if (!selectedPickList?.items) return [];
    return selectedPickList.items;
  }, [selectedPickList]);

  const stats = useMemo(() => {
    let totalRgbItems = 0, totalRgbLoQty = 0, totalRgbSellQty = 0, totalRgbLiQty = 0;
    pickLists.forEach(pl => {
      const rgbItems = pl.items || [];
      totalRgbItems += rgbItems.length;
      rgbItems.forEach(item => {
        totalRgbLoQty += item.loQty || 0;
        totalRgbSellQty += item.sellQty || 0;
        totalRgbLiQty += item.liQty || 0;
      });
    });
    return { totalPickLists: pickLists.length, totalRgbItems, totalRgbLoQty, totalRgbSellQty, totalRgbLiQty };
  }, [pickLists]);
  
  const getRgbItemCount = (pickList) => pickList.items?.filter(item => item.isRgb === true).length || 0;
  const getRgbTotalQty = (pickList) => pickList.items?.filter(item => item.isRgb === true).reduce((sum, item) => sum + (item.loQty || 0), 0) || 0;

  const handleViewDetails = async (pickList) => {
    setSelectedPickList(pickList);
    setShowDetails(true);
    setRgbTracking(null);
    try {
      setLoadingRGB(true);
      const response = await getRGBTracking({ pickListId: pickList._id });
      if (response.data && response.data.length > 0) {
        setRgbTracking(response.data[0]);
      }
    } catch (error) {
      console.error('Error fetching RGB tracking:', error);
    } finally {
      setLoadingRGB(false);
    }
  };

  const getStatusBadge = (pickList) => {
    if (pickList.approvalStatus === 'approved') {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-800 border border-slate-200">Approved</span>;
    }
    if (pickList.stockReduced) {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-800 border border-slate-200">Stock Reduced</span>;
    }
    if (pickList.rgbProcessed) {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-200 text-slate-700 border border-slate-200">RGB Done</span>;
    }
    return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white text-slate-600 border border-slate-300">Pending</span>;
  };

  // Filtered driver stats
  const isSingleDayFilter = !!driverRGBStats?.isSingleDayFilter;

  const filteredDriverStats = useMemo(() => {
    if (!driverRGBStats?.drivers || !Array.isArray(driverRGBStats.drivers)) return [];
    
    let filtered = driverRGBStats.drivers.filter(d => {
      if (d.driverName?.toLowerCase() === 'admin user') return false;
      const hasActivity = 
        (d.totalLoaded || 0) !== 0 || (d.totalSold || 0) !== 0 || (d.totalReturned || 0) !== 0 ||
        (d.totalPicklistLoadedQty || 0) !== 0 || (d.totalPicklistSellQty || 0) !== 0 ||
        (d.totalCounterSaleItems || 0) !== 0 || (d.totalBillCancelItems || 0) !== 0 ||
        (d.picklistBillCancelItems || 0) !== 0 || (d.csBillCancelItems || 0) !== 0 ||
        (d.totalDayWiseShort || 0) !== 0 || (d.latestCumulativeShort || 0) !== 0;
      return hasActivity;
    });
    
    if (filters.driverSearch) {
      const search = filters.driverSearch.toLowerCase();
      filtered = filtered.filter(d => 
        d.driverName?.toLowerCase().includes(search) ||
        d.driverPhone?.includes(search)
      );
    }
    
    if (sortConfig.key) {
      filtered.sort((a, b) => {
        let aVal = a[sortConfig.key];
        let bVal = b[sortConfig.key];
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    
    return filtered;
  }, [driverRGBStats?.drivers, filters.driverSearch, sortConfig]);
  
  // Calculate totals
  const calculatedTotals = useMemo(() => {
    if (!filteredDriverStats || filteredDriverStats.length === 0) return null;
    return {
      totalDayWiseShort: filteredDriverStats.reduce((s, d) => s + (d.totalDayWiseShort || 0), 0),
      totalCumulativeShort: filteredDriverStats.reduce((s, d) => s + (d.latestCumulativeShort || 0), 0),
      totalCashShortMore: filteredDriverStats.reduce((s, d) => s + (d.totalCashShortMore || 0), 0),
      totalCumulativeCashShortMore: filteredDriverStats.reduce((s, d) => s + (d.cumulativeCashShortMore || 0), 0),
      totalCounterSale: filteredDriverStats.reduce((s, d) => s + (d.totalCounterSale || 0), 0),
      totalPicklistLoadedQty: filteredDriverStats.reduce((s, d) => s + (d.totalPicklistLoadedQty || 0), 0),
      totalPicklistSellQty: filteredDriverStats.reduce((s, d) => s + (d.totalPicklistSellQty || 0), 0),
      totalPicklistReturnQty: filteredDriverStats.reduce((s, d) => s + (d.totalPicklistReturnQty || 0), 0),
      totalCounterSaleItems: filteredDriverStats.reduce((s, d) => s + (d.totalCounterSaleItems || 0), 0),
      totalBillCancelItems: filteredDriverStats.reduce((s, d) => s + (d.totalBillCancelItems || 0), 0),
      picklistBillCancelItems: filteredDriverStats.reduce((s, d) => s + (d.picklistBillCancelItems || 0), 0),
      csBillCancelItems: filteredDriverStats.reduce((s, d) => s + (d.csBillCancelItems || 0), 0),
      totalLoaded: filteredDriverStats.reduce((s, d) => s + (d.totalLoaded || 0), 0),
      totalSold: filteredDriverStats.reduce((s, d) => s + (d.totalSold || 0), 0),
      totalReturned: filteredDriverStats.reduce((s, d) => s + (d.totalReturned || 0), 0),
    };
  }, [filteredDriverStats]);

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const SortIcon = ({ columnKey }) => {
    if (sortConfig.key !== columnKey) return <FaSort className="text-slate-400 inline ml-0.5" />;
    return sortConfig.direction === 'asc' ? <FaSortUp className="text-slate-800 inline ml-0.5" /> : <FaSortDown className="text-slate-800 inline ml-0.5" />;
  };

  const formatCurrency = (amount) => {
    const n = Number(amount || 0);
    const sign = n > 0 ? '+' : n < 0 ? '-' : '';
    return `${sign}₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  };
  const formatQty = (qty) => {
    if (qty === 0 || qty === null || qty === undefined) return '0';
    const n = Number(qty) || 0;
    const formatted = Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
    return n < 0 ? `-${formatted}` : formatted;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-indigo-600 border-t-transparent mx-auto"></div>
          <p className="mt-3 text-slate-600 text-sm">Loading data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <span className="text-indigo-600 mr-1.5">■</span>
          <FaChartBar className="text-slate-800" />
          RGB Reconciliation
        </h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveView('drivers')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
              activeView === 'drivers' 
                ? 'bg-indigo-600 text-white border-indigo-600 rounded-lg shadow-sm' 
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 rounded-lg'
            }`}
          >
            Driver-wise
          </button>
          <button
            onClick={() => setActiveView('monthly')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors flex items-center gap-1 ${
              activeView === 'monthly'
                ? 'bg-indigo-600 text-white border-indigo-600 rounded-lg shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 rounded-lg'
            }`}
          >
            <FaCalendarAlt className="text-xs" /> Monthly View
          </button>
          {/* <button
            onClick={() => setActiveView('picklists')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
              activeView === 'picklists' 
                ? 'bg-indigo-600 text-white border-indigo-600 rounded-lg shadow-sm' 
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 rounded-lg'
            }`}
          >
            Pick Lists
          </button> */}
        </div>
      </div>

      {/* Filters — hidden in Monthly View (which has its own month/year selector) */}
      {activeView !== 'monthly' && (
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm px-4 py-2 mb-3 flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1.5">
          <FaFilter className="text-slate-500 text-xs" />
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Filters:</span>
        </div>
        <div className="flex items-center gap-1">
          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">From:</label>
          <input type="date" value={filters.startDate} onChange={(e) => setFilters(f => ({ ...f, startDate: e.target.value }))}
            className="px-2 py-1 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs" />
        </div>
        <div className="flex items-center gap-1">
          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">To:</label>
          <input type="date" value={filters.endDate} onChange={(e) => setFilters(f => ({ ...f, endDate: e.target.value }))}
            className="px-2 py-1 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs" />
        </div>
        <select value={filters.driverId} onChange={(e) => setFilters(f => ({ ...f, driverId: e.target.value }))}
          className="px-2 py-1 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs min-w-[130px]">
          <option value="">All Drivers</option>
          {Array.isArray(drivers) && drivers.map(d => (
            <option key={d._id} value={d._id}>{d.name}</option>
          ))}
        </select>
        <div className="relative flex-1 max-w-[180px]">
          <FaSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
          <input type="text" placeholder="Search driver..." value={filters.driverSearch}
            onChange={(e) => setFilters(f => ({ ...f, driverSearch: e.target.value }))}
            className="w-full pl-7 pr-2 py-1 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs" />
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <button onClick={() => setFilters({ startDate: '', endDate: '', driverId: '', driverSearch: '' })}
            className="px-2 py-1 text-xs text-slate-600 hover:text-slate-800 flex items-center gap-1">
            <FaTimes className="text-xs" /> Clear
          </button>
          <button onClick={() => activeView === 'picklists' ? fetchPickLists() : fetchDriverRGBStats()}
            className="px-3 py-1 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 rounded-lg shadow-sm flex items-center gap-1">
            <FaSync className="text-xs" /> Refresh
          </button>
        </div>
      </div>
      )}

      {/* ========== DRIVER-WISE VIEW ========== */}
      {activeView === 'drivers' && (
        <>
          {/* Summary Cards */}
          {calculatedTotals && (
            <div className="grid grid-cols-5 gap-3 mb-3">
              <div className={`border p-3 rounded-lg shadow-sm ${calculatedTotals.totalDayWiseShort > 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Day Short</div>
                <div className={`text-xl font-bold ${calculatedTotals.totalDayWiseShort > 0 ? 'text-red-700' : 'text-green-700'}`}>
                  {formatQty(calculatedTotals.totalDayWiseShort)}
                </div>
              </div>
              <div className={`border p-3 rounded-lg shadow-sm ${calculatedTotals.totalCumulativeShort > 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Cumulative</div>
                <div className={`text-xl font-bold ${calculatedTotals.totalCumulativeShort > 0 ? 'text-red-700' : 'text-green-700'}`}>
                  {formatQty(calculatedTotals.totalCumulativeShort)}
                </div>
              </div>
              <div className={`border p-3 rounded-lg shadow-sm ${(calculatedTotals.totalCashShortMore || 0) > 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Cash Short/More</div>
                <div className={`text-xl font-bold ${(calculatedTotals.totalCashShortMore || 0) > 0 ? 'text-red-700' : 'text-green-700'}`}>
                  {formatCurrency(calculatedTotals.totalCashShortMore)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Picklist Loaded Qty</div>
                <div className="text-xl font-bold text-slate-800">{formatQty(calculatedTotals.totalPicklistLoadedQty)}</div>
              </div>
              <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Counter Sale Amt</div>
                <div className="text-xl font-bold text-slate-800">{formatCurrency(calculatedTotals.totalCounterSale)}</div>
              </div>
            </div>
          )}
          
          {/* Driver Table */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
            <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 flex items-center justify-between rounded-t-lg">
              <div className="flex items-center gap-2">
                <FaUser className="text-slate-800 text-xs" />
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver-wise Reconciliation</span>
                <span className="text-xs text-slate-500">({filteredDriverStats.length} drivers)</span>
              </div>
            </div>
            
            {filteredDriverStats.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <th rowSpan="2" className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 sticky left-0 bg-gradient-to-r from-slate-50 to-slate-100 cursor-pointer hover:bg-slate-100 min-w-[140px]"
                        onClick={() => handleSort('driverName')}>
                        Driver <SortIcon columnKey="driverName" />
                      </th>
                      <th colSpan="2" className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 bg-slate-100">
                        RGB Short/More
                      </th>
                      <th colSpan="2" className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 bg-slate-100">
                        Cash Short/More
                      </th>
                      <th colSpan="7" className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider bg-slate-100">
                        Sale Details (Qty)
                      </th>
                    </tr>
                    <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 cursor-pointer hover:bg-slate-100 whitespace-nowrap"
                        onClick={() => handleSort('totalDayWiseShort')}>Day <SortIcon columnKey="totalDayWiseShort" /></th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 cursor-pointer hover:bg-slate-100 whitespace-nowrap"
                        onClick={() => handleSort('latestCumulativeShort')}>Cumul <SortIcon columnKey="latestCumulativeShort" /></th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">Day </th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">Cumul </th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">Sold</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">BC (PL)</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">Sales PL</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">CS Items</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">BC (CS)</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 whitespace-nowrap">Sales CS</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Sale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDriverStats.map((driver) => {
                      const dayShort = driver.totalDayWiseShort || 0;
                      const cumShort = driver.latestCumulativeShort || 0;
                      const cashSM = driver.totalCashShortMore || 0;
                      return (
                        <tr key={driver.driverId} className="hover:bg-indigo-50/40">
                          <td className="px-3 py-2 sticky left-0 bg-white border-r border-slate-200">
                            <div className="font-bold text-slate-800 text-[11px]">{driver.driverName}</div>
                            <div className="text-[9px] text-slate-500">{driver.driverPhone}</div>
                          </td>
                          <td className="px-2 py-1.5 text-right border-r border-slate-200">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              dayShort > 0 ? 'bg-red-100 text-red-700' : dayShort < 0 ? 'bg-green-100 text-green-700' : 'text-slate-500'
                            }`}>
                              {dayShort !== 0 ? formatQty(dayShort) : '0'}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right border-r border-slate-200">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              cumShort > 0 ? 'bg-red-100 text-red-700' : cumShort < 0 ? 'bg-green-100 text-green-700' : 'text-slate-500'
                            }`}>
                              {cumShort !== 0 ? formatQty(cumShort) : '0'}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right border-r border-slate-200">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              cashSM > 0 ? 'bg-red-100 text-red-700' : cashSM < 0 ? 'bg-green-100 text-green-700' : 'text-slate-500'
                            }`}>
                              {formatCurrency(cashSM)}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right border-r border-slate-200">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              (driver.cumulativeCashShortMore || 0) > 0 ? 'bg-red-100 text-red-700' : (driver.cumulativeCashShortMore || 0) < 0 ? 'bg-green-100 text-green-700' : 'text-slate-500'
                            }`}>
                              {formatCurrency(driver.cumulativeCashShortMore || 0)}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-slate-700 border-r border-slate-200">
                            {formatQty(driver.totalPicklistSellQty || 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-slate-700 border-r border-slate-200">
                            {formatQty(driver.picklistBillCancelItems || 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-semibold text-blue-700 border-r border-slate-200">
                            {formatQty(Math.floor(driver.totalPicklistSellQty || 0) - Math.floor(driver.picklistBillCancelItems || 0))}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-slate-700 border-r border-slate-200">
                            {formatQty(driver.totalCounterSaleItems || 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-slate-700 border-r border-slate-200">
                            {formatQty(driver.csBillCancelItems || 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-semibold text-blue-700 border-r border-slate-200">
                            {formatQty(Math.floor(driver.totalCounterSaleItems || 0) - Math.floor(driver.csBillCancelItems || 0))}
                          </td>
                          <td className="px-2 py-1.5 text-right font-bold text-indigo-700">
                            {formatQty(Math.floor(driver.totalPicklistSellQty || 0) - Math.floor(driver.picklistBillCancelItems || 0) + Math.floor(driver.totalCounterSaleItems || 0) - Math.floor(driver.csBillCancelItems || 0))}
                          </td>
                        </tr>
                      );
                    })}
                    
                    {/* Totals Row */}
                    {calculatedTotals && (
                      <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                        <td className="px-3 py-2 sticky left-0 bg-slate-100 text-slate-800 border-r border-slate-200">TOTAL</td>
                        <td className="px-2 py-2 text-right border-r border-slate-200">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                            calculatedTotals.totalDayWiseShort > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>{formatQty(calculatedTotals.totalDayWiseShort)}</span>
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-200">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                            calculatedTotals.totalCumulativeShort > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>{formatQty(calculatedTotals.totalCumulativeShort)}</span>
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-200">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                            calculatedTotals.totalCashShortMore > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>
                            {formatCurrency(calculatedTotals.totalCashShortMore)}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-200">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                            calculatedTotals.totalCumulativeCashShortMore > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>{formatCurrency(calculatedTotals.totalCumulativeCashShortMore || 0)}</span>
                        </td>
                        <td className="px-2 py-2 text-right text-slate-800 border-r border-slate-200">{formatQty(calculatedTotals.totalPicklistSellQty)}</td>
                        <td className="px-2 py-2 text-right text-slate-800 border-r border-slate-200">{formatQty(calculatedTotals.picklistBillCancelItems)}</td>
                        <td className="px-2 py-2 text-right font-bold text-blue-700 border-r border-slate-200">{formatQty(Math.floor(calculatedTotals.totalPicklistSellQty || 0) - Math.floor(calculatedTotals.picklistBillCancelItems || 0))}</td>
                        <td className="px-2 py-2 text-right text-slate-800 border-r border-slate-200">{formatQty(calculatedTotals.totalCounterSaleItems)}</td>
                        <td className="px-2 py-2 text-right text-slate-800 border-r border-slate-200">{formatQty(calculatedTotals.csBillCancelItems)}</td>
                        <td className="px-2 py-2 text-right font-bold text-blue-700 border-r border-slate-200">{formatQty(Math.floor(calculatedTotals.totalCounterSaleItems || 0) - Math.floor(calculatedTotals.csBillCancelItems || 0))}</td>
                        <td className="px-2 py-2 text-right font-bold text-indigo-700">{formatQty(Math.floor(calculatedTotals.totalPicklistSellQty || 0) - Math.floor(calculatedTotals.picklistBillCancelItems || 0) + Math.floor(calculatedTotals.totalCounterSaleItems || 0) - Math.floor(calculatedTotals.csBillCancelItems || 0))}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-500">
                <FaExclamationTriangle className="mx-auto text-2xl mb-2 text-slate-400" />
                <p className="font-bold text-sm">No driver data found</p>
                <p className="text-xs mt-1">Data appears when drivers submit cash collections</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* ========== PICK LISTS VIEW ========== */}
      {activeView === 'picklists' && (
        <>
          <div className="grid grid-cols-5 gap-3 mb-3">
            <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pick Lists</div>
              <div className="text-xl font-bold text-slate-800">{stats.totalPickLists}</div>
            </div>
            <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Items</div>
              <div className="text-xl font-bold text-slate-800">{stats.totalRgbItems}</div>
            </div>
            <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB LO Qty</div>
              <div className="text-xl font-bold text-slate-800">{stats.totalRgbLoQty}</div>
            </div>
            <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Sell Qty</div>
              <div className="text-xl font-bold text-slate-800">{stats.totalRgbSellQty}</div>
            </div>
            <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB LI Qty</div>
              <div className="text-xl font-bold text-slate-800">{stats.totalRgbLiQty}</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
            <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 rounded-t-lg">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Approved Pick Lists with RGB Items</span>
              <span className="text-xs text-slate-500 ml-2">({pickLists.length} records)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs border-collapse">
                <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <tr>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pick List #</th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Vehicle</th>
                    <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Items</th>
                    <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Total Qty</th>
                    <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                    <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!Array.isArray(pickLists) || pickLists.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="px-3 py-8 text-center text-slate-500">
                        <p className="font-bold text-sm">No RGB items found</p>
                        <p className="text-xs mt-1">Approved pick lists with RGB products will appear here</p>
                      </td>
                    </tr>
                  ) : (
                    pickLists.map((pickList) => (
                      <tr key={pickList._id} className="hover:bg-indigo-50/40">
                        <td className="px-3 py-2 font-bold text-slate-800">{pickList.pickListNumber}</td>
                        <td className="px-3 py-2 text-slate-700">{pickList.vehicleNumber}</td>
                        <td className="px-3 py-2 text-right">
                          <span className="font-bold text-slate-800">{getRgbItemCount(pickList)}</span>
                          <span className="text-slate-400 ml-1">/ {pickList.items?.length || 0}</span>
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-slate-800">{getRgbTotalQty(pickList)}</td>
                        <td className="px-3 py-2 text-center">{getStatusBadge(pickList)}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {new Date(pickList.loadOutDate || pickList.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button onClick={() => handleViewDetails(pickList)}
                            className="px-2 py-1 bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-700 rounded-lg shadow-sm">
                            View RGB
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ========== DETAILS MODAL ========== */}
      {showDetails && selectedPickList && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm max-w-5xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-4 py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 flex items-center justify-between rounded-t-lg">
              <h3 className="text-sm font-bold text-white">RGB Items: {selectedPickList.pickListNumber}</h3>
              <button onClick={() => setShowDetails(false)} className="text-white/80 hover:text-white">
                <FaTimes />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="grid grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Vehicle</div>
                  <div className="text-sm font-bold text-slate-800">{selectedPickList.vehicleNumber}</div>
                </div>
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver / Salesman</div>
                  <div className="text-sm font-bold text-slate-800">{selectedPickList.salesMan || '-'}</div>
                </div>
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Load Out Date</div>
                  <div className="text-sm font-bold text-slate-800">
                    {new Date(selectedPickList.loadOutDate || selectedPickList.createdAt).toLocaleDateString('en-IN')}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Items</div>
                  <div className="text-sm font-bold text-slate-800">{rgbItemsOnly.length}</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total RGB Items</div>
                  <div className="text-xl font-bold text-slate-800">{rgbItemsOnly.length}</div>
                </div>
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB LO Qty</div>
                  <div className="text-xl font-bold text-slate-800">
                    {rgbItemsOnly.reduce((sum, item) => sum + (item.loQty || 0), 0)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Sell Qty</div>
                  <div className="text-xl font-bold text-slate-800">
                    {rgbItemsOnly.reduce((sum, item) => sum + (item.sellQty || 0), 0)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB LI Qty</div>
                  <div className="text-xl font-bold text-slate-800">
                    {rgbItemsOnly.reduce((sum, item) => sum + (item.liQty || 0), 0)}
                  </div>
                </div>
              </div>

              {loadingRGB ? (
                <div className="text-center py-4 text-slate-500 text-sm">Loading RGB tracking...</div>
              ) : rgbTracking ? (
                <div className="border border-slate-200 rounded-lg shadow-sm">
                  <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-3 py-2 rounded-t-lg">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Tracking Status</span>
                    <span className={`ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded border ${
                      rgbTracking.status === 'verified' ? 'bg-green-50 text-green-700 border-green-300' :
                      rgbTracking.status === 'disputed' ? 'bg-red-50 text-red-700 border-red-300' :
                      'bg-slate-50 text-slate-700 border-slate-200'
                    }`}>{rgbTracking.status?.toUpperCase()}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-3 p-3">
                    <div className="text-center">
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Loaded Crates</div>
                      <div className="text-lg font-bold text-slate-800">{rgbTracking.totalLoadedCrates}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Sold Crates</div>
                      <div className="text-lg font-bold text-slate-800">{rgbTracking.totalSoldCrates}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Returned Full</div>
                      <div className="text-lg font-bold text-slate-800">{rgbTracking.returnedFullCrates}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Missing Empty</div>
                      <div className="text-lg font-bold text-red-700">{rgbTracking.missingEmptyCrates}</div>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="border border-slate-200 rounded-lg shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-3 py-2">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB Items ({rgbItemsOnly.length})</span>
                </div>
                <div className="max-h-96 overflow-y-auto">
                  <table className="min-w-full text-xs border-collapse">
                    <thead className="bg-gradient-to-r from-slate-50 to-slate-100 sticky top-0 border-b-2 border-slate-200">
                      <tr>
                        <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">S.No</th>
                        <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Item Code</th>
                        <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Item Name</th>
                        <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">MRP</th>
                        <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">LO Qty</th>
                        <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Sell Qty</th>
                        <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">LI Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rgbItemsOnly.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="px-3 py-6 text-center text-slate-500">No RGB items</td>
                        </tr>
                      ) : (
                        rgbItemsOnly.map((item, index) => (
                          <tr key={index} className="hover:bg-indigo-50/40">
                            <td className="px-3 py-2 text-slate-600">{index + 1}</td>
                            <td className="px-3 py-2 font-bold text-slate-800">{item.itemCode}</td>
                            <td className="px-3 py-2 text-slate-700">{item.itemName}</td>
                            <td className="px-3 py-2 text-right text-slate-700">₹{item.mrp || 0}</td>
                            <td className="px-3 py-2 text-right font-bold text-slate-800">{item.loQty || 0}</td>
                            <td className="px-3 py-2 text-right font-bold text-slate-800">{item.sellQty || 0}</td>
                            <td className="px-3 py-2 text-right font-bold text-slate-800">{item.liQty || 0}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button onClick={() => setShowDetails(false)}
                className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 rounded-lg shadow-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========== MONTHLY VIEW ========== */}
      {activeView === 'monthly' && (
        <DriverMonthlyView />
      )}
    </div>
  );
};

export default RGBReconciliation;
