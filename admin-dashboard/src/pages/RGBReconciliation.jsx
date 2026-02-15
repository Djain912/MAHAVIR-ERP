import React, { useState, useEffect, useMemo } from 'react';
import { getAllPickLists, getPickListById, getRGBTracking, getRGBItemsForReconciliation } from '../services/pickListExtractedService';
import api from '../services/api';
import { FaUser, FaRecycle, FaChartBar, FaExclamationTriangle, FaSearch, FaFilter, FaSync, FaTimes, FaSort, FaSortUp, FaSortDown, FaMoneyBillWave } from 'react-icons/fa';

const RGBReconciliation = () => {
  const [pickLists, setPickLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPickList, setSelectedPickList] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [rgbTracking, setRgbTracking] = useState(null);
  const [loadingRGB, setLoadingRGB] = useState(false);
  const [activeView, setActiveView] = useState('drivers');
  const [driverRGBStats, setDriverRGBStats] = useState(null);
  
  const [filters, setFilters] = useState({
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    driverId: '',
    driverSearch: ''
  });
  const [drivers, setDrivers] = useState([]);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  useEffect(() => {
    fetchPickLists();
    fetchDrivers();
    fetchDriverRGBStats();
  }, []);

  useEffect(() => {
    fetchDriverRGBStats();
  }, [filters.startDate, filters.endDate, filters.driverId]);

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
    try {
      const params = {};
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;
      if (filters.driverId) params.driverId = filters.driverId;
      
      const response = await api.get('/cash-collections/rgb-stats/driver-wise', { params });
      if (response.data.success) {
        setDriverRGBStats(response.data.data);
      }
    } catch (error) {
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
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-800 border border-gray-300">Approved</span>;
    }
    if (pickList.stockReduced) {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-800 border border-gray-300">Stock Reduced</span>;
    }
    if (pickList.rgbProcessed) {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-gray-200 text-gray-700 border border-gray-300">RGB Done</span>;
    }
    return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white text-gray-600 border border-gray-400">Pending</span>;
  };

  // Filtered driver stats
  const filteredDriverStats = useMemo(() => {
    if (!driverRGBStats?.drivers || !Array.isArray(driverRGBStats.drivers)) return [];
    
    let filtered = driverRGBStats.drivers.filter(d => {
      if (d.driverName?.toLowerCase() === 'admin user') return false;
      const hasActivity = 
        (d.totalLoaded || 0) !== 0 || (d.totalSold || 0) !== 0 || (d.totalReturned || 0) !== 0 ||
        (d.totalPicklistLoadedQty || 0) !== 0 || (d.totalPicklistSellQty || 0) !== 0 ||
        (d.totalCounterSaleItems || 0) !== 0 || (d.totalBillCancelItems || 0) !== 0 ||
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
      totalCounterSale: filteredDriverStats.reduce((s, d) => s + (d.totalCounterSale || 0), 0),
      totalPicklistLoadedQty: filteredDriverStats.reduce((s, d) => s + (d.totalPicklistLoadedQty || 0), 0),
      totalPicklistSellQty: filteredDriverStats.reduce((s, d) => s + (d.totalPicklistSellQty || 0), 0),
      totalPicklistReturnQty: filteredDriverStats.reduce((s, d) => s + (d.totalPicklistReturnQty || 0), 0),
      totalCounterSaleItems: filteredDriverStats.reduce((s, d) => s + (d.totalCounterSaleItems || 0), 0),
      totalBillCancelItems: filteredDriverStats.reduce((s, d) => s + (d.totalBillCancelItems || 0), 0),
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
    if (sortConfig.key !== columnKey) return <FaSort className="text-gray-400 inline ml-0.5" />;
    return sortConfig.direction === 'asc' ? <FaSortUp className="text-black inline ml-0.5" /> : <FaSortDown className="text-black inline ml-0.5" />;
  };

  const formatCurrency = (amount) => `₹${Math.abs(amount || 0).toLocaleString('en-IN')}`;
  const formatQty = (qty) => {
    if (qty === 0 || !qty) return '0';
    return Number.isInteger(qty) ? qty.toString() : qty.toFixed(2);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-white">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-gray-900 border-t-transparent mx-auto"></div>
          <p className="mt-3 text-gray-600 text-sm">Loading data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <FaChartBar className="text-black" />
          RGB RECONCILIATION
        </h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveView('drivers')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
              activeView === 'drivers' 
                ? 'bg-gray-900 text-white border-gray-900' 
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            Driver-wise
          </button>
          <button
            onClick={() => setActiveView('picklists')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
              activeView === 'picklists' 
                ? 'bg-gray-900 text-white border-gray-900' 
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            Pick Lists
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="border border-gray-300 bg-gray-50 px-4 py-2 mb-3 flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1.5">
          <FaFilter className="text-gray-500 text-xs" />
          <span className="text-xs font-bold text-gray-600">Filters:</span>
        </div>
        <div className="flex items-center gap-1">
          <label className="text-xs text-gray-500">From:</label>
          <input type="date" value={filters.startDate} onChange={(e) => setFilters(f => ({ ...f, startDate: e.target.value }))}
            className="px-2 py-1 border border-gray-300 text-xs" />
        </div>
        <div className="flex items-center gap-1">
          <label className="text-xs text-gray-500">To:</label>
          <input type="date" value={filters.endDate} onChange={(e) => setFilters(f => ({ ...f, endDate: e.target.value }))}
            className="px-2 py-1 border border-gray-300 text-xs" />
        </div>
        <select value={filters.driverId} onChange={(e) => setFilters(f => ({ ...f, driverId: e.target.value }))}
          className="px-2 py-1 border border-gray-300 text-xs min-w-[130px]">
          <option value="">All Drivers</option>
          {Array.isArray(drivers) && drivers.map(d => (
            <option key={d._id} value={d._id}>{d.name}</option>
          ))}
        </select>
        <div className="relative flex-1 max-w-[180px]">
          <FaSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs" />
          <input type="text" placeholder="Search driver..." value={filters.driverSearch}
            onChange={(e) => setFilters(f => ({ ...f, driverSearch: e.target.value }))}
            className="w-full pl-7 pr-2 py-1 border border-gray-300 text-xs" />
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <button onClick={() => setFilters({ startDate: '', endDate: '', driverId: '', driverSearch: '' })}
            className="px-2 py-1 text-xs text-gray-600 hover:text-gray-800 flex items-center gap-1">
            <FaTimes className="text-xs" /> Clear
          </button>
          <button onClick={() => { fetchPickLists(); fetchDriverRGBStats(); }}
            className="px-3 py-1 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 flex items-center gap-1">
            <FaSync className="text-xs" /> Refresh
          </button>
        </div>
      </div>

      {/* ========== DRIVER-WISE VIEW ========== */}
      {activeView === 'drivers' && (
        <>
          {/* Summary Cards */}
          {calculatedTotals && (
            <div className="grid grid-cols-5 gap-3 mb-3">
              <div className={`border-2 p-3 rounded ${calculatedTotals.totalDayWiseShort > 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                <div className="text-[10px] font-bold text-gray-600 uppercase">RGB Day Short</div>
                <div className={`text-xl font-bold ${calculatedTotals.totalDayWiseShort > 0 ? 'text-red-700' : 'text-green-700'}`}>
                  {formatQty(calculatedTotals.totalDayWiseShort)}
                </div>
              </div>
              <div className={`border-2 p-3 rounded ${calculatedTotals.totalCumulativeShort > 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                <div className="text-[10px] font-bold text-gray-600 uppercase">RGB Cumulative</div>
                <div className={`text-xl font-bold ${calculatedTotals.totalCumulativeShort > 0 ? 'text-red-700' : 'text-green-700'}`}>
                  {formatQty(calculatedTotals.totalCumulativeShort)}
                </div>
              </div>
              <div className={`border-2 p-3 rounded ${(calculatedTotals.totalCashShortMore || 0) > 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                <div className="text-[10px] font-bold text-gray-600 uppercase">Cash Short/More</div>
                <div className={`text-xl font-bold ${(calculatedTotals.totalCashShortMore || 0) > 0 ? 'text-red-700' : 'text-green-700'}`}>
                  {formatCurrency(calculatedTotals.totalCashShortMore)}
                  <span className="text-xs ml-1">{(calculatedTotals.totalCashShortMore || 0) > 0 ? 'S' : 'E'}</span>
                </div>
              </div>
              <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
                <div className="text-[10px] font-bold text-gray-600 uppercase">Picklist Loaded Qty</div>
                <div className="text-xl font-bold text-gray-900">{formatQty(calculatedTotals.totalPicklistLoadedQty)}</div>
              </div>
              <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
                <div className="text-[10px] font-bold text-gray-600 uppercase">Counter Sale Amt</div>
                <div className="text-xl font-bold text-gray-900">{formatCurrency(calculatedTotals.totalCounterSale)}</div>
              </div>
            </div>
          )}
          
          {/* Driver Table */}
          <div className="bg-white border border-gray-300">
            <div className="bg-gray-100 border-b border-gray-300 px-4 py-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FaUser className="text-black text-xs" />
                <span className="text-xs font-bold text-gray-900 uppercase">Driver-wise Reconciliation</span>
                <span className="text-xs text-gray-500">({filteredDriverStats.length} drivers)</span>
              </div>
            </div>
            
            {filteredDriverStats.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-100 border-b border-gray-300">
                      <th rowSpan="2" className="px-3 py-2 text-left font-bold text-gray-700 border-r border-gray-200 sticky left-0 bg-gray-100 cursor-pointer hover:bg-gray-200 min-w-[140px]"
                        onClick={() => handleSort('driverName')}>
                        Driver <SortIcon columnKey="driverName" />
                      </th>
                      <th colSpan="2" className="px-2 py-1.5 text-center font-bold text-gray-700 border-r border-gray-300 bg-gray-200">
                        RGB Short/More
                      </th>
                      <th colSpan="2" className="px-2 py-1.5 text-center font-bold text-gray-700 border-r border-gray-300 bg-gray-200">
                        Cash
                      </th>
                      <th colSpan="5" className="px-2 py-1.5 text-center font-bold text-gray-700 bg-gray-200">
                        Sale Details (Qty)
                      </th>
                    </tr>
                    <tr className="bg-gray-50 border-b border-gray-300">
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-200 cursor-pointer hover:bg-gray-100 whitespace-nowrap"
                        onClick={() => handleSort('totalDayWiseShort')}>Day <SortIcon columnKey="totalDayWiseShort" /></th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-300 cursor-pointer hover:bg-gray-100 whitespace-nowrap"
                        onClick={() => handleSort('latestCumulativeShort')}>Cumul <SortIcon columnKey="latestCumulativeShort" /></th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-200 whitespace-nowrap">Short/More</th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-300 whitespace-nowrap">Counter Sale</th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-200 cursor-pointer hover:bg-gray-100 whitespace-nowrap"
                        onClick={() => handleSort('totalPicklistLoadedQty')}>Loaded <SortIcon columnKey="totalPicklistLoadedQty" /></th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-200 whitespace-nowrap">Sold</th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-200 whitespace-nowrap">Return</th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 border-r border-gray-200 whitespace-nowrap">CS Items</th>
                      <th className="px-2 py-1.5 text-right font-bold text-gray-600 whitespace-nowrap">Cancel</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredDriverStats.map((driver) => {
                      const dayShort = driver.totalDayWiseShort || 0;
                      const cumShort = driver.latestCumulativeShort || 0;
                      const cashSM = driver.totalCashShortMore || 0;
                      return (
                        <tr key={driver.driverId} className="hover:bg-gray-50">
                          <td className="px-3 py-2 sticky left-0 bg-white border-r border-gray-200">
                            <div className="font-bold text-gray-900 text-[11px]">{driver.driverName}</div>
                            <div className="text-[9px] text-gray-500">{driver.driverPhone}</div>
                          </td>
                          <td className="px-2 py-1.5 text-right border-r border-gray-200">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              dayShort > 0 ? 'bg-red-100 text-red-700' : dayShort < 0 ? 'bg-green-100 text-green-700' : 'text-gray-500'
                            }`}>
                              {dayShort !== 0 ? formatQty(dayShort) : '0'}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right border-r border-gray-300">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              cumShort > 0 ? 'bg-red-100 text-red-700' : cumShort < 0 ? 'bg-green-100 text-green-700' : 'text-gray-500'
                            }`}>
                              {cumShort !== 0 ? formatQty(cumShort) : '0'}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right border-r border-gray-200">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              cashSM > 0 ? 'bg-red-100 text-red-700' : cashSM < 0 ? 'bg-green-100 text-green-700' : 'text-gray-500'
                            }`}>
                              {formatCurrency(cashSM)}
                              {cashSM > 0 && <span className="ml-0.5">S</span>}
                              {cashSM < 0 && <span className="ml-0.5">E</span>}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-right font-bold text-gray-900 border-r border-gray-300">
                            ₹{(driver.totalCounterSale || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-gray-800 border-r border-gray-200">
                            {formatQty(driver.totalPicklistLoadedQty || 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-gray-800 border-r border-gray-200">
                            {formatQty(driver.totalPicklistSellQty || 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-gray-800 border-r border-gray-200">
                            {formatQty(driver.totalPicklistReturnQty || 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-gray-800 border-r border-gray-200">
                            {driver.totalCounterSaleItems || 0}
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-gray-800">
                            {driver.totalBillCancelItems || 0}
                          </td>
                        </tr>
                      );
                    })}
                    
                    {/* Totals Row */}
                    {calculatedTotals && (
                      <tr className="bg-gray-100 font-bold border-t-2 border-gray-400">
                        <td className="px-3 py-2 sticky left-0 bg-gray-100 text-gray-900 border-r border-gray-200">TOTAL</td>
                        <td className="px-2 py-2 text-right border-r border-gray-200">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                            calculatedTotals.totalDayWiseShort > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>{formatQty(calculatedTotals.totalDayWiseShort)}</span>
                        </td>
                        <td className="px-2 py-2 text-right border-r border-gray-300">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                            calculatedTotals.totalCumulativeShort > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>{formatQty(calculatedTotals.totalCumulativeShort)}</span>
                        </td>
                        <td className="px-2 py-2 text-right border-r border-gray-200">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                            calculatedTotals.totalCashShortMore > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>
                            {formatCurrency(calculatedTotals.totalCashShortMore)}
                            {calculatedTotals.totalCashShortMore > 0 ? ' S' : ' E'}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right text-gray-900 border-r border-gray-300">₹{(calculatedTotals.totalCounterSale || 0).toLocaleString('en-IN')}</td>
                        <td className="px-2 py-2 text-right text-gray-900 border-r border-gray-200">{formatQty(calculatedTotals.totalPicklistLoadedQty)}</td>
                        <td className="px-2 py-2 text-right text-gray-900 border-r border-gray-200">{formatQty(calculatedTotals.totalPicklistSellQty)}</td>
                        <td className="px-2 py-2 text-right text-gray-900 border-r border-gray-200">{formatQty(calculatedTotals.totalPicklistReturnQty)}</td>
                        <td className="px-2 py-2 text-right text-gray-900 border-r border-gray-200">{calculatedTotals.totalCounterSaleItems}</td>
                        <td className="px-2 py-2 text-right text-gray-900">{calculatedTotals.totalBillCancelItems}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <FaExclamationTriangle className="mx-auto text-2xl mb-2 text-gray-400" />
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
            <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
              <div className="text-[10px] font-bold text-gray-600 uppercase">Pick Lists</div>
              <div className="text-xl font-bold text-gray-900">{stats.totalPickLists}</div>
            </div>
            <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
              <div className="text-[10px] font-bold text-gray-600 uppercase">RGB Items</div>
              <div className="text-xl font-bold text-gray-900">{stats.totalRgbItems}</div>
            </div>
            <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
              <div className="text-[10px] font-bold text-gray-600 uppercase">RGB LO Qty</div>
              <div className="text-xl font-bold text-gray-900">{stats.totalRgbLoQty}</div>
            </div>
            <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
              <div className="text-[10px] font-bold text-gray-600 uppercase">RGB Sell Qty</div>
              <div className="text-xl font-bold text-gray-900">{stats.totalRgbSellQty}</div>
            </div>
            <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
              <div className="text-[10px] font-bold text-gray-600 uppercase">RGB LI Qty</div>
              <div className="text-xl font-bold text-gray-900">{stats.totalRgbLiQty}</div>
            </div>
          </div>

          <div className="bg-white border border-gray-300">
            <div className="bg-gray-100 border-b border-gray-300 px-4 py-2">
              <span className="text-xs font-bold text-gray-900 uppercase">Approved Pick Lists with RGB Items</span>
              <span className="text-xs text-gray-500 ml-2">({pickLists.length} records)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs border-collapse">
                <thead className="bg-gray-50 border-b border-gray-300">
                  <tr>
                    <th className="px-3 py-2 text-left font-bold text-gray-600">Pick List #</th>
                    <th className="px-3 py-2 text-left font-bold text-gray-600">Vehicle</th>
                    <th className="px-3 py-2 text-right font-bold text-gray-600">RGB Items</th>
                    <th className="px-3 py-2 text-right font-bold text-gray-600">RGB Total Qty</th>
                    <th className="px-3 py-2 text-center font-bold text-gray-600">Status</th>
                    <th className="px-3 py-2 text-left font-bold text-gray-600">Date</th>
                    <th className="px-3 py-2 text-center font-bold text-gray-600">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {!Array.isArray(pickLists) || pickLists.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="px-3 py-8 text-center text-gray-500">
                        <p className="font-bold text-sm">No RGB items found</p>
                        <p className="text-xs mt-1">Approved pick lists with RGB products will appear here</p>
                      </td>
                    </tr>
                  ) : (
                    pickLists.map((pickList) => (
                      <tr key={pickList._id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-bold text-gray-900">{pickList.pickListNumber}</td>
                        <td className="px-3 py-2 text-gray-700">{pickList.vehicleNumber}</td>
                        <td className="px-3 py-2 text-right">
                          <span className="font-bold text-gray-900">{getRgbItemCount(pickList)}</span>
                          <span className="text-gray-400 ml-1">/ {pickList.items?.length || 0}</span>
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-gray-900">{getRgbTotalQty(pickList)}</td>
                        <td className="px-3 py-2 text-center">{getStatusBadge(pickList)}</td>
                        <td className="px-3 py-2 text-gray-700">
                          {new Date(pickList.loadOutDate || pickList.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button onClick={() => handleViewDetails(pickList)}
                            className="px-2 py-1 bg-gray-900 text-white text-[10px] font-bold hover:bg-gray-800">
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
          <div className="bg-white border border-gray-300 max-w-5xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-4 py-3 border-b border-gray-300 bg-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 uppercase">RGB Items: {selectedPickList.pickListNumber}</h3>
              <button onClick={() => setShowDetails(false)} className="text-gray-500 hover:text-gray-700">
                <FaTimes />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="grid grid-cols-4 gap-3">
                <div className="bg-gray-50 border border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">Vehicle</div>
                  <div className="text-sm font-bold text-gray-900">{selectedPickList.vehicleNumber}</div>
                </div>
                <div className="bg-gray-50 border border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">Driver / Salesman</div>
                  <div className="text-sm font-bold text-gray-900">{selectedPickList.salesMan || '-'}</div>
                </div>
                <div className="bg-gray-50 border border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">Load Out Date</div>
                  <div className="text-sm font-bold text-gray-900">
                    {new Date(selectedPickList.loadOutDate || selectedPickList.createdAt).toLocaleDateString('en-IN')}
                  </div>
                </div>
                <div className="bg-gray-50 border border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">RGB Items</div>
                  <div className="text-sm font-bold text-gray-900">{rgbItemsOnly.length}</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">Total RGB Items</div>
                  <div className="text-xl font-bold text-gray-900">{rgbItemsOnly.length}</div>
                </div>
                <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">RGB LO Qty</div>
                  <div className="text-xl font-bold text-gray-900">
                    {rgbItemsOnly.reduce((sum, item) => sum + (item.loQty || 0), 0)}
                  </div>
                </div>
                <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">RGB Sell Qty</div>
                  <div className="text-xl font-bold text-gray-900">
                    {rgbItemsOnly.reduce((sum, item) => sum + (item.sellQty || 0), 0)}
                  </div>
                </div>
                <div className="bg-gray-50 border-2 border-gray-300 p-3 rounded">
                  <div className="text-[10px] font-bold text-gray-500 uppercase">RGB LI Qty</div>
                  <div className="text-xl font-bold text-gray-900">
                    {rgbItemsOnly.reduce((sum, item) => sum + (item.liQty || 0), 0)}
                  </div>
                </div>
              </div>

              {loadingRGB ? (
                <div className="text-center py-4 text-gray-500 text-sm">Loading RGB tracking...</div>
              ) : rgbTracking ? (
                <div className="border border-gray-300 rounded">
                  <div className="bg-gray-100 border-b border-gray-300 px-3 py-2">
                    <span className="text-xs font-bold text-gray-900 uppercase">RGB Tracking Status</span>
                    <span className={`ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded border ${
                      rgbTracking.status === 'verified' ? 'bg-green-50 text-green-700 border-green-300' :
                      rgbTracking.status === 'disputed' ? 'bg-red-50 text-red-700 border-red-300' :
                      'bg-gray-50 text-gray-700 border-gray-300'
                    }`}>{rgbTracking.status?.toUpperCase()}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-3 p-3">
                    <div className="text-center">
                      <div className="text-[10px] font-bold text-gray-500">Loaded Crates</div>
                      <div className="text-lg font-bold text-gray-900">{rgbTracking.totalLoadedCrates}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-[10px] font-bold text-gray-500">Sold Crates</div>
                      <div className="text-lg font-bold text-gray-900">{rgbTracking.totalSoldCrates}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-[10px] font-bold text-gray-500">Returned Full</div>
                      <div className="text-lg font-bold text-gray-900">{rgbTracking.returnedFullCrates}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-[10px] font-bold text-gray-500">Missing Empty</div>
                      <div className="text-lg font-bold text-red-700">{rgbTracking.missingEmptyCrates}</div>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="border border-gray-300 rounded overflow-hidden">
                <div className="bg-gray-100 border-b border-gray-300 px-3 py-2">
                  <span className="text-xs font-bold text-gray-900 uppercase">RGB Items ({rgbItemsOnly.length})</span>
                </div>
                <div className="max-h-96 overflow-y-auto">
                  <table className="min-w-full text-xs border-collapse">
                    <thead className="bg-gray-50 sticky top-0 border-b border-gray-300">
                      <tr>
                        <th className="px-3 py-2 text-left font-bold text-gray-600">S.No</th>
                        <th className="px-3 py-2 text-left font-bold text-gray-600">Item Code</th>
                        <th className="px-3 py-2 text-left font-bold text-gray-600">Item Name</th>
                        <th className="px-3 py-2 text-right font-bold text-gray-600">MRP</th>
                        <th className="px-3 py-2 text-right font-bold text-gray-600">LO Qty</th>
                        <th className="px-3 py-2 text-right font-bold text-gray-600">Sell Qty</th>
                        <th className="px-3 py-2 text-right font-bold text-gray-600">LI Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {rgbItemsOnly.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="px-3 py-6 text-center text-gray-500">No RGB items</td>
                        </tr>
                      ) : (
                        rgbItemsOnly.map((item, index) => (
                          <tr key={index} className="hover:bg-gray-50">
                            <td className="px-3 py-2 text-gray-600">{index + 1}</td>
                            <td className="px-3 py-2 font-bold text-gray-900">{item.itemCode}</td>
                            <td className="px-3 py-2 text-gray-800">{item.itemName}</td>
                            <td className="px-3 py-2 text-right text-gray-800">₹{item.mrp || 0}</td>
                            <td className="px-3 py-2 text-right font-bold text-gray-900">{item.loQty || 0}</td>
                            <td className="px-3 py-2 text-right font-bold text-gray-900">{item.sellQty || 0}</td>
                            <td className="px-3 py-2 text-right font-bold text-gray-900">{item.liQty || 0}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-gray-50 border-t border-gray-300 flex justify-end">
              <button onClick={() => setShowDetails(false)}
                className="px-4 py-1.5 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RGBReconciliation;
