import React, { useState, useEffect, useMemo } from 'react';
import { getAllPickLists, getPickListById, getRGBTracking, getRGBItemsForReconciliation } from '../services/pickListExtractedService';
import api from '../services/api';
import { FaUser, FaRecycle, FaChartBar, FaExclamationTriangle, FaSearch, FaFilter, FaSync, FaTimes, FaSort, FaSortUp, FaSortDown } from 'react-icons/fa';

const RGBReconciliation = () => {
  const [pickLists, setPickLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPickList, setSelectedPickList] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [rgbTracking, setRgbTracking] = useState(null);
  const [loadingRGB, setLoadingRGB] = useState(false);
  const [activeView, setActiveView] = useState('drivers'); // 'drivers' or 'picklists'
  const [driverRGBStats, setDriverRGBStats] = useState(null);
  
  // Filters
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
      console.log('[RGB] Fetching driver RGB stats for date:', filters.startDate, '-', filters.endDate);
      const params = {};
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;
      if (filters.driverId) params.driverId = filters.driverId;
      
      const response = await api.get('/cash-collections/rgb-stats/driver-wise', { params });
      
      console.log('[RGB] Driver stats response:', response.data);

      if (response.data.success) {
        setDriverRGBStats(response.data.data);
        console.log('[RGB] Driver stats set:', response.data.data);
      }
    } catch (error) {
      console.error('Error fetching driver RGB stats:', error);
    }
  };

  const fetchPickLists = async () => {
    try {
      setLoading(true);
      // Fetch pick lists with RGB items (category1 === 'RGB' from PDF)
      const response = await getRGBItemsForReconciliation();
      const pickListsArray = Array.isArray(response) ? response : response.data || [];
      
      console.log('RGB Reconciliation - Response:', pickListsArray);
      console.log('RGB Reconciliation - Pick lists with RGB items:', pickListsArray.length);
      
      if (pickListsArray.length > 0) {
        console.log('RGB Reconciliation - First pick list RGB items:', 
          pickListsArray[0].items?.map(i => `${i.itemCode} (${i.category1})`));
      }
      
      // Sort by most recent first
      const sorted = pickListsArray.sort((a, b) => 
        new Date(b.loadOutDate || b.createdAt) - new Date(a.loadOutDate || a.createdAt)
      );
      setPickLists(sorted);
    } catch (error) {
      console.error('Error fetching RGB pick lists:', error);
      alert('Failed to load RGB pick lists');
    } finally {
      setLoading(false);
    }
  };
  
  // All items from selected pick list are RGB (backend already filtered)
  const rgbItemsOnly = useMemo(() => {
    if (!selectedPickList?.items) return [];
    return selectedPickList.items; // All items are already RGB
  }, [selectedPickList]);

  // Calculate RGB-specific stats
  const stats = useMemo(() => {
    let totalRgbItems = 0;
    let totalRgbLoQty = 0;
    let totalRgbSellQty = 0;
    let totalRgbLiQty = 0;

    pickLists.forEach(pl => {
      const rgbItems = pl.items || []; // All items are RGB
      totalRgbItems += rgbItems.length;
      rgbItems.forEach(item => {
        totalRgbLoQty += item.loQty || 0;
        totalRgbSellQty += item.sellQty || 0;
        totalRgbLiQty += item.liQty || 0;
      });
    });

    return {
      totalPickLists: pickLists.length,
      totalRgbItems,
      totalRgbLoQty,
      totalRgbSellQty,
      totalRgbLiQty
    };
  }, [pickLists]);
  
  // Count RGB items in a pick list
  const getRgbItemCount = (pickList) => {
    return pickList.items?.filter(item => item.isRgb === true).length || 0;
  };

  // Get total RGB LO Qty for a pick list
  const getRgbTotalQty = (pickList) => {
    return pickList.items
      ?.filter(item => item.isRgb === true)
      .reduce((sum, item) => sum + (item.loQty || 0), 0) || 0;
  };

  const handleViewDetails = async (pickList) => {
    setSelectedPickList(pickList);
    setShowDetails(true);
    setRgbTracking(null);
    
    // Fetch RGB tracking data for this pick list
    try {
      setLoadingRGB(true);
      const response = await getRGBTracking({ pickListId: pickList._id });
      if (response.data && response.data.length > 0) {
        setRgbTracking(response.data[0]); // Get the first (most recent) RGB tracking record
      }
    } catch (error) {
      console.error('Error fetching RGB tracking:', error);
    } finally {
      setLoadingRGB(false);
    }
  };

  const getStatusBadge = (pickList) => {
    if (pickList.approvalStatus === 'approved') {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-800">Approved</span>;
    }
    if (pickList.stockReduced) {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-800">Stock Reduced</span>;
    }
    if (pickList.rgbProcessed) {
      return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-purple-100 text-purple-800">RGB Processed</span>;
    }
    return <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800">Pending</span>;
  };

  // Filtered driver stats based on search
  const filteredDriverStats = useMemo(() => {
    if (!driverRGBStats?.drivers || !Array.isArray(driverRGBStats.drivers)) return [];
    let filtered = [...driverRGBStats.drivers];
    
    if (filters.driverSearch) {
      const search = filters.driverSearch.toLowerCase();
      filtered = filtered.filter(d => 
        d.driverName?.toLowerCase().includes(search) ||
        d.driverPhone?.includes(search)
      );
    }
    
    // Apply sorting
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

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return <FaSort className="text-gray-400" />;
    return sortConfig.direction === 'asc' ? <FaSortUp className="text-blue-600" /> : <FaSortDown className="text-blue-600" />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-purple-600 mx-auto"></div>
          <p className="mt-3 text-slate-600 text-sm">Loading RGB data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 p-4">
      {/* Header */}
      {/* <div className="bg-white border border-slate-300 rounded px-4 py-3 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <span className="text-purple-600">🔮</span> RGB Reconciliation
            </h1>
            <p className="text-xs text-slate-500">Track Returnable Glass Bottles - Driver Collections & Pick Lists</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveView('drivers')}
              className={`px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
                activeView === 'drivers' 
                  ? 'bg-purple-600 text-white' 
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300'
              }`}
            >
              <FaUser className="text-xs" /> Driver-wise
            </button>
            <button
              onClick={() => setActiveView('picklists')}
              className={`px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
                activeView === 'picklists' 
                  ? 'bg-purple-600 text-white' 
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300'
              }`}
            >
              <FaRecycle className="text-xs" /> Pick Lists
            </button>
          </div>
        </div>
      </div> */}

      {/* Filters Row */}
      <div className="bg-white border border-slate-300 rounded px-4 py-3 mb-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            <FaFilter className="text-gray-400 text-xs" />
            <span className="text-xs font-medium text-gray-600">Filters:</span>
          </div>
          
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">From:</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters(f => ({ ...f, startDate: e.target.value }))}
              className="px-2 py-1 border border-gray-300 rounded text-xs"
            />
          </div>
          
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">To:</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters(f => ({ ...f, endDate: e.target.value }))}
              className="px-2 py-1 border border-gray-300 rounded text-xs"
            />
          </div>
          
          <select
            value={filters.driverId}
            onChange={(e) => setFilters(f => ({ ...f, driverId: e.target.value }))}
            className="px-2 py-1 border border-gray-300 rounded text-xs min-w-[140px]"
          >
            <option value="">All Drivers</option>
            {Array.isArray(drivers) && drivers.map(d => (
              <option key={d._id} value={d._id}>{d.name}</option>
            ))}
          </select>
          
          <div className="relative flex-1 max-w-[200px]">
            <FaSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs" />
            <input
              type="text"
              placeholder="Search driver..."
              value={filters.driverSearch}
              onChange={(e) => setFilters(f => ({ ...f, driverSearch: e.target.value }))}
              className="w-full pl-7 pr-2 py-1 border border-gray-300 rounded text-xs"
            />
          </div>
          
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={() => setFilters({ startDate: '', endDate: '', driverId: '', driverSearch: '' })}
              className="px-2 py-1 text-xs text-gray-600 hover:text-gray-800 flex items-center gap-1"
            >
              <FaTimes className="text-xs" /> Clear
            </button>
            <button
              onClick={() => { fetchPickLists(); fetchDriverRGBStats(); }}
              className="px-3 py-1 bg-purple-600 text-white rounded text-xs hover:bg-purple-700 flex items-center gap-1"
            >
              <FaSync className="text-xs" /> Refresh
            </button>
          </div>
        </div>
      </div>

        {/* Driver-wise RGB Stats Section */}
        {activeView === 'drivers' && (
          <>
            {/* Summary Cards - RGB Section */}
            {driverRGBStats?.totals && (
              <>
                <div className="mb-2 text-xs font-bold text-gray-600 uppercase tracking-wide">🔮 RGB (Returnable Glass Bottles)</div>
                <div className="grid grid-cols-5 gap-3 mb-4">
                  <div className="bg-blue-50 border border-blue-300 rounded p-3">
                    <div className="text-xs text-blue-700 font-bold mb-1">Total Loaded</div>
                    <div className="text-xl font-bold text-blue-900">{driverRGBStats.totals.totalLoaded}</div>
                  </div>
                  <div className="bg-green-50 border border-green-300 rounded p-3">
                    <div className="text-xs text-green-700 font-bold mb-1">Total Sold</div>
                    <div className="text-xl font-bold text-green-900">{driverRGBStats.totals.totalSold}</div>
                  </div>
                  <div className="bg-purple-50 border border-purple-300 rounded p-3">
                    <div className="text-xs text-purple-700 font-bold mb-1">Total Returned</div>
                    <div className="text-xl font-bold text-purple-900">{driverRGBStats.totals.totalReturned}</div>
                  </div>
                  <div className={`rounded p-3 border ${driverRGBStats.totals.totalDayWiseShort > 0 ? 'bg-red-50 border-red-300' : 'bg-emerald-50 border-emerald-300'}`}>
                    <div className={`text-xs font-bold mb-1 ${driverRGBStats.totals.totalDayWiseShort > 0 ? 'text-red-700' : 'text-emerald-700'}`}>Day-wise Short</div>
                    <div className={`text-xl font-bold ${driverRGBStats.totals.totalDayWiseShort > 0 ? 'text-red-900' : 'text-emerald-900'}`}>
                      {driverRGBStats.totals.totalDayWiseShort > 0 ? '+' : ''}{driverRGBStats.totals.totalDayWiseShort}
                    </div>
                  </div>
                  <div className={`rounded p-3 border ${driverRGBStats.totals.totalCumulativeShort > 0 ? 'bg-red-50 border-red-300' : 'bg-emerald-50 border-emerald-300'}`}>
                    <div className={`text-xs font-bold mb-1 ${driverRGBStats.totals.totalCumulativeShort > 0 ? 'text-red-700' : 'text-emerald-700'}`}>Cumulative Short</div>
                    <div className={`text-xl font-bold ${driverRGBStats.totals.totalCumulativeShort > 0 ? 'text-red-900' : 'text-emerald-900'}`}>
                      {driverRGBStats.totals.totalCumulativeShort > 0 ? '+' : ''}{driverRGBStats.totals.totalCumulativeShort}
                    </div>
                  </div>
                </div>

                {/* Summary Cards - Cash Section */}
                <div className="mb-2 text-xs font-bold text-gray-600 uppercase tracking-wide">💰 Cash Short/More</div>
                <div className="grid grid-cols-6 gap-3 mb-4">
                  <div className="bg-slate-50 border border-slate-300 rounded p-3">
                    <div className="text-xs text-slate-700 font-bold mb-1">Expected</div>
                    <div className="text-lg font-bold text-slate-900">₹{(driverRGBStats.totals.totalExpectedCash || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-green-50 border border-green-300 rounded p-3">
                    <div className="text-xs text-green-700 font-bold mb-1">Cash Collected</div>
                    <div className="text-lg font-bold text-green-900">₹{(driverRGBStats.totals.totalCashCollected || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-blue-50 border border-blue-300 rounded p-3">
                    <div className="text-xs text-blue-700 font-bold mb-1">Cheque</div>
                    <div className="text-lg font-bold text-blue-900">₹{(driverRGBStats.totals.totalChequeCollected || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-amber-50 border border-amber-300 rounded p-3">
                    <div className="text-xs text-amber-700 font-bold mb-1">Credit Given</div>
                    <div className="text-lg font-bold text-amber-900">₹{(driverRGBStats.totals.totalCreditGiven || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-orange-50 border border-orange-300 rounded p-3">
                    <div className="text-xs text-orange-700 font-bold mb-1">Bill Cancel</div>
                    <div className="text-lg font-bold text-orange-900">₹{(driverRGBStats.totals.totalBillCancel || 0).toLocaleString()}</div>
                  </div>
                  <div className={`rounded p-3 border ${(driverRGBStats.totals.totalCashShortMore || 0) > 0 ? 'bg-red-50 border-red-300' : (driverRGBStats.totals.totalCashShortMore || 0) < 0 ? 'bg-emerald-50 border-emerald-300' : 'bg-gray-50 border-gray-300'}`}>
                    <div className={`text-xs font-bold mb-1 ${(driverRGBStats.totals.totalCashShortMore || 0) > 0 ? 'text-red-700' : (driverRGBStats.totals.totalCashShortMore || 0) < 0 ? 'text-emerald-700' : 'text-gray-700'}`}>Cash Short/More</div>
                    <div className={`text-lg font-bold ${(driverRGBStats.totals.totalCashShortMore || 0) > 0 ? 'text-red-900' : (driverRGBStats.totals.totalCashShortMore || 0) < 0 ? 'text-emerald-900' : 'text-gray-900'}`}>
                      ₹{Math.abs(driverRGBStats.totals.totalCashShortMore || 0).toLocaleString()}
                      <span className="text-xs ml-1">{(driverRGBStats.totals.totalCashShortMore || 0) > 0 ? 'SHORT' : (driverRGBStats.totals.totalCashShortMore || 0) < 0 ? 'EXTRA' : 'OK'}</span>
                    </div>
                  </div>
                </div>

                {/* Summary Cards - Sale Details Section */}
                <div className="mb-2 text-xs font-bold text-gray-600 uppercase tracking-wide">📊 Sale Details</div>
                <div className="grid grid-cols-6 gap-3 mb-4">
                  <div className="bg-indigo-50 border border-indigo-300 rounded p-3">
                    <div className="text-xs text-indigo-700 font-bold mb-1">Picklist Sale</div>
                    <div className="text-lg font-bold text-indigo-900">₹{(driverRGBStats.totals.totalPicklistSale || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-teal-50 border border-teal-300 rounded p-3">
                    <div className="text-xs text-teal-700 font-bold mb-1">Counter Sale</div>
                    <div className="text-lg font-bold text-teal-900">₹{(driverRGBStats.totals.totalCounterSale || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-orange-50 border border-orange-300 rounded p-3">
                    <div className="text-xs text-orange-700 font-bold mb-1">Bill Cancel</div>
                    <div className="text-lg font-bold text-orange-900">₹{(driverRGBStats.totals.totalBillCancel || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-indigo-100 border border-indigo-400 rounded p-3">
                    <div className="text-xs text-indigo-800 font-bold mb-1">Net Picklist</div>
                    <div className="text-lg font-bold text-indigo-900">₹{(driverRGBStats.totals.netPicklistSale || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-teal-100 border border-teal-400 rounded p-3">
                    <div className="text-xs text-teal-800 font-bold mb-1">Net Counter</div>
                    <div className="text-lg font-bold text-teal-900">₹{(driverRGBStats.totals.netCounterSale || 0).toLocaleString()}</div>
                  </div>
                  <div className="bg-slate-100 border border-slate-400 rounded p-3">
                    <div className="text-xs text-slate-800 font-bold mb-1">Net Total Sale</div>
                    <div className="text-lg font-bold text-slate-900">₹{(driverRGBStats.totals.netTotalSale || 0).toLocaleString()}</div>
                  </div>
                </div>
              </>
            )}
            
            {/* Driver Table */}
            <div className="bg-white border border-slate-300 rounded overflow-hidden">
              <div className="bg-slate-50 px-4 py-2 border-b border-slate-300 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FaChartBar className="text-purple-600 text-sm" />
                  <span className="text-sm font-bold text-slate-700">Driver-wise Reconciliation</span>
                  <span className="text-xs text-slate-500">({filteredDriverStats.length} drivers)</span>
                </div>
              </div>
              
              {filteredDriverStats.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-100 border-b border-slate-300">
                      <tr>
                        {/* Driver Info */}
                        <th className="px-2 py-2 text-left font-bold text-slate-600 sticky left-0 bg-slate-100 cursor-pointer hover:bg-slate-200" onClick={() => handleSort('driverName')}>
                          <div className="flex items-center gap-1">Driver {getSortIcon('driverName')}</div>
                        </th>
                        
                        {/* RGB Section */}
                        <th colSpan="5" className="px-2 py-1 text-center font-bold text-purple-700 bg-purple-50 border-x border-purple-200">
                          🔮 RGB
                        </th>
                        
                        {/* Cash Section */}
                        <th colSpan="6" className="px-2 py-1 text-center font-bold text-green-700 bg-green-50 border-x border-green-200">
                          💰 Cash
                        </th>
                        
                        {/* Sale Details Section */}
                        <th colSpan="4" className="px-2 py-1 text-center font-bold text-indigo-700 bg-indigo-50 border-x border-indigo-200">
                          📊 Sale Details
                        </th>
                      </tr>
                      <tr className="bg-slate-50">
                        {/* Driver */}
                        <th className="px-2 py-1 text-left font-bold text-slate-600 sticky left-0 bg-slate-50"></th>
                        
                        {/* RGB Columns */}
                        <th className="px-2 py-1 text-right font-bold text-purple-600 bg-purple-50/50 cursor-pointer hover:bg-purple-100" onClick={() => handleSort('totalLoaded')}>
                          Loaded {getSortIcon('totalLoaded')}
                        </th>
                        <th className="px-2 py-1 text-right font-bold text-purple-600 bg-purple-50/50 cursor-pointer hover:bg-purple-100" onClick={() => handleSort('totalSold')}>
                          Sold {getSortIcon('totalSold')}
                        </th>
                        <th className="px-2 py-1 text-right font-bold text-purple-600 bg-purple-50/50 cursor-pointer hover:bg-purple-100" onClick={() => handleSort('totalReturned')}>
                          Ret {getSortIcon('totalReturned')}
                        </th>
                        <th className="px-2 py-1 text-right font-bold text-purple-600 bg-purple-50/50 cursor-pointer hover:bg-purple-100" onClick={() => handleSort('totalDayWiseShort')}>
                          Day {getSortIcon('totalDayWiseShort')}
                        </th>
                        <th className="px-2 py-1 text-right font-bold text-purple-600 bg-purple-50/50 cursor-pointer hover:bg-purple-100" onClick={() => handleSort('latestCumulativeShort')}>
                          Cum {getSortIcon('latestCumulativeShort')}
                        </th>
                        
                        {/* Cash Columns */}
                        <th className="px-2 py-1 text-right font-bold text-green-600 bg-green-50/50">Expected</th>
                        <th className="px-2 py-1 text-right font-bold text-green-600 bg-green-50/50">Cash</th>
                        <th className="px-2 py-1 text-right font-bold text-green-600 bg-green-50/50">Cheque</th>
                        <th className="px-2 py-1 text-right font-bold text-green-600 bg-green-50/50">Credit</th>
                        <th className="px-2 py-1 text-right font-bold text-green-600 bg-green-50/50">Cancel</th>
                        <th className="px-2 py-1 text-right font-bold text-green-600 bg-green-50/50">Short/More</th>
                        
                        {/* Sale Details Columns */}
                        <th className="px-2 py-1 text-right font-bold text-indigo-600 bg-indigo-50/50">Picklist</th>
                        <th className="px-2 py-1 text-right font-bold text-indigo-600 bg-indigo-50/50">Counter</th>
                        <th className="px-2 py-1 text-right font-bold text-indigo-600 bg-indigo-50/50">Cancel</th>
                        <th className="px-2 py-1 text-right font-bold text-indigo-600 bg-indigo-50/50">Net Sale</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {Array.isArray(filteredDriverStats) && filteredDriverStats.map((driver) => (
                        <tr key={driver.driverId} className="hover:bg-purple-50">
                          {/* Driver Info */}
                          <td className="px-2 py-2 sticky left-0 bg-white">
                            <div className="font-medium text-slate-800 text-[11px]">{driver.driverName}</div>
                            <div className="text-[9px] text-slate-500">{driver.driverPhone}</div>
                          </td>
                          
                          {/* RGB Data */}
                          <td className="px-2 py-1 text-right font-medium text-blue-600">{driver.totalLoaded}</td>
                          <td className="px-2 py-1 text-right font-medium text-green-600">{driver.totalSold}</td>
                          <td className="px-2 py-1 text-right font-medium text-purple-600">{driver.totalReturned}</td>
                          <td className="px-2 py-1 text-right">
                            <span className={`inline-block px-1 py-0.5 rounded text-[9px] font-bold ${
                              driver.totalDayWiseShort > 0 
                                ? 'bg-red-100 text-red-700' 
                                : driver.totalDayWiseShort < 0 
                                  ? 'bg-blue-100 text-blue-700' 
                                  : 'bg-green-100 text-green-700'
                            }`}>
                              {driver.totalDayWiseShort > 0 ? '+' : ''}{driver.totalDayWiseShort}
                            </span>
                          </td>
                          <td className="px-2 py-1 text-right">
                            <span className={`inline-block px-1 py-0.5 rounded text-[9px] font-bold ${
                              driver.latestCumulativeShort > 0 
                                ? 'bg-red-100 text-red-700' 
                                : driver.latestCumulativeShort < 0 
                                  ? 'bg-blue-100 text-blue-700' 
                                  : 'bg-green-100 text-green-700'
                            }`}>
                              {driver.latestCumulativeShort > 0 ? '+' : ''}{driver.latestCumulativeShort}
                            </span>
                          </td>
                          
                          {/* Cash Data */}
                          <td className="px-2 py-1 text-right font-medium text-slate-700">₹{(driver.totalExpectedCash || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right font-medium text-green-600">₹{(driver.totalCashCollected || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right font-medium text-blue-600">₹{(driver.totalChequeCollected || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right font-medium text-amber-600">₹{(driver.totalCreditGiven || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right font-medium text-orange-600">₹{(driver.totalBillCancel || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              (driver.totalCashShortMore || 0) > 0 
                                ? 'bg-red-100 text-red-700' 
                                : (driver.totalCashShortMore || 0) < 0 
                                  ? 'bg-emerald-100 text-emerald-700' 
                                  : 'bg-gray-100 text-gray-700'
                            }`}>
                              ₹{Math.abs(driver.totalCashShortMore || 0).toLocaleString()}
                              <span className="ml-0.5">{(driver.totalCashShortMore || 0) > 0 ? 'S' : (driver.totalCashShortMore || 0) < 0 ? 'E' : ''}</span>
                            </span>
                          </td>
                          
                          {/* Sale Details Data */}
                          <td className="px-2 py-1 text-right font-medium text-indigo-600">₹{(driver.totalPicklistSale || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right font-medium text-teal-600">₹{(driver.totalCounterSale || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right font-medium text-orange-600">₹{(driver.totalBillCancel || 0).toLocaleString()}</td>
                          <td className="px-2 py-1 text-right">
                            <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-200 text-slate-800">
                              ₹{(driver.netTotalSale || 0).toLocaleString()}
                            </span>
                          </td>
                        </tr>
                      ))}
                      
                      {/* Totals Row */}
                      <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                        <td className="px-2 py-2 sticky left-0 bg-slate-100 text-slate-800">TOTAL</td>
                        
                        {/* RGB Totals */}
                        <td className="px-2 py-2 text-right text-blue-700">{driverRGBStats?.totals?.totalLoaded || 0}</td>
                        <td className="px-2 py-2 text-right text-green-700">{driverRGBStats?.totals?.totalSold || 0}</td>
                        <td className="px-2 py-2 text-right text-purple-700">{driverRGBStats?.totals?.totalReturned || 0}</td>
                        <td className="px-2 py-2 text-right">
                          <span className={`inline-block px-1.5 py-0.5 rounded ${
                            (driverRGBStats?.totals?.totalDayWiseShort || 0) > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>
                            {(driverRGBStats?.totals?.totalDayWiseShort || 0) > 0 ? '+' : ''}{driverRGBStats?.totals?.totalDayWiseShort || 0}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right">
                          <span className={`inline-block px-1.5 py-0.5 rounded ${
                            (driverRGBStats?.totals?.totalCumulativeShort || 0) > 0 ? 'bg-red-200 text-red-800' : 'bg-green-200 text-green-800'
                          }`}>
                            {(driverRGBStats?.totals?.totalCumulativeShort || 0) > 0 ? '+' : ''}{driverRGBStats?.totals?.totalCumulativeShort || 0}
                          </span>
                        </td>
                        
                        {/* Cash Totals */}
                        <td className="px-2 py-2 text-right text-slate-700">₹{(driverRGBStats?.totals?.totalExpectedCash || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right text-green-700">₹{(driverRGBStats?.totals?.totalCashCollected || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right text-blue-700">₹{(driverRGBStats?.totals?.totalChequeCollected || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right text-amber-700">₹{(driverRGBStats?.totals?.totalCreditGiven || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right text-orange-700">₹{(driverRGBStats?.totals?.totalBillCancel || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right">
                          <span className={`inline-block px-1.5 py-0.5 rounded ${
                            (driverRGBStats?.totals?.totalCashShortMore || 0) > 0 ? 'bg-red-200 text-red-800' : (driverRGBStats?.totals?.totalCashShortMore || 0) < 0 ? 'bg-emerald-200 text-emerald-800' : 'bg-gray-200 text-gray-800'
                          }`}>
                            ₹{Math.abs(driverRGBStats?.totals?.totalCashShortMore || 0).toLocaleString()}
                            <span className="ml-0.5">{(driverRGBStats?.totals?.totalCashShortMore || 0) > 0 ? 'S' : (driverRGBStats?.totals?.totalCashShortMore || 0) < 0 ? 'E' : ''}</span>
                          </span>
                        </td>
                        
                        {/* Sale Details Totals */}
                        <td className="px-2 py-2 text-right text-indigo-700">₹{(driverRGBStats?.totals?.totalPicklistSale || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right text-teal-700">₹{(driverRGBStats?.totals?.totalCounterSale || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right text-orange-700">₹{(driverRGBStats?.totals?.totalBillCancel || 0).toLocaleString()}</td>
                        <td className="px-2 py-2 text-right">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-slate-300 text-slate-900">
                            ₹{(driverRGBStats?.totals?.netTotalSale || 0).toLocaleString()}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <FaExclamationTriangle className="mx-auto text-3xl mb-2 text-amber-400" />
                  <p className="font-medium text-sm">No driver RGB data found</p>
                  <p className="text-xs mt-1">RGB data is calculated when drivers submit their cash collections</p>
                </div>
              )}
            </div>
          </>
        )}

        {/* Pick Lists View */}
        {activeView === 'picklists' && (
          <>
            {/* RGB Stats Summary */}
            <div className="grid grid-cols-5 gap-3 mb-4">
              <div className="bg-purple-50 border border-purple-300 rounded p-3">
                <div className="text-xs text-purple-700 font-bold mb-1">Pick Lists with RGB</div>
                <div className="text-xl font-bold text-purple-900">{stats.totalPickLists}</div>
              </div>
              <div className="bg-slate-50 border border-slate-300 rounded p-3">
                <div className="text-xs text-slate-700 font-bold mb-1">Total RGB Items</div>
                <div className="text-xl font-bold text-slate-900">{stats.totalRgbItems}</div>
              </div>
              <div className="bg-sky-50 border border-sky-300 rounded p-3">
                <div className="text-xs text-sky-700 font-bold mb-1">Total RGB LO Qty</div>
                <div className="text-xl font-bold text-sky-900">{stats.totalRgbLoQty}</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
                <div className="text-xs text-emerald-700 font-bold mb-1">Total RGB Sell Qty</div>
                <div className="text-xl font-bold text-emerald-900">{stats.totalRgbSellQty}</div>
              </div>
              <div className="bg-amber-50 border border-amber-300 rounded p-3">
                <div className="text-xs text-amber-700 font-bold mb-1">Total RGB LI Qty</div>
                <div className="text-xl font-bold text-amber-900">{stats.totalRgbLiQty}</div>
              </div>
            </div>

            {/* Pick Lists Table */}
            <div className="bg-white border border-slate-300 rounded overflow-hidden">
              <div className="bg-purple-50 px-4 py-2 border-b border-purple-300">
                <span className="text-sm font-bold text-purple-800">📦 Approved Pick Lists with RGB Items</span>
                <span className="text-xs text-purple-600 ml-2">({pickLists.length} records)</span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-100 border-b border-slate-300">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold text-slate-600">Pick List #</th>
                      <th className="px-3 py-2 text-left font-bold text-slate-600">Vehicle</th>
                      <th className="px-3 py-2 text-right font-bold text-slate-600">RGB Items</th>
                      <th className="px-3 py-2 text-right font-bold text-slate-600">RGB Total Qty</th>
                      <th className="px-3 py-2 text-center font-bold text-slate-600">Status</th>
                      <th className="px-3 py-2 text-left font-bold text-slate-600">Date</th>
                      <th className="px-3 py-2 text-center font-bold text-slate-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {!Array.isArray(pickLists) || pickLists.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="px-3 py-6 text-center">
                          <div className="text-slate-500">
                            <span className="text-2xl">🔮</span>
                            <p className="mt-1 font-medium text-sm">No RGB items found</p>
                            <p className="text-xs">Approved pick lists with RGB products will appear here</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      pickLists.map((pickList) => (
                        <tr key={pickList._id} className="hover:bg-purple-50">
                          <td className="px-3 py-2 font-medium text-slate-800">{pickList.pickListNumber}</td>
                          <td className="px-3 py-2 text-slate-700">{pickList.vehicleNumber}</td>
                          <td className="px-3 py-2 text-right">
                            <span className="font-bold text-purple-600">{getRgbItemCount(pickList)}</span>
                            <span className="text-slate-400 ml-1">/ {pickList.items?.length || 0}</span>
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-purple-600">{getRgbTotalQty(pickList)}</td>
                          <td className="px-3 py-2 text-center">{getStatusBadge(pickList)}</td>
                          <td className="px-3 py-2 text-slate-700">
                            {new Date(pickList.loadOutDate || pickList.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              onClick={() => handleViewDetails(pickList)}
                              className="px-2 py-1 bg-purple-600 text-white rounded text-[10px] hover:bg-purple-700"
                            >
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

      {/* Details Modal - Shows ONLY RGB items */}
      {showDetails && selectedPickList && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-purple-200 bg-purple-50">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-purple-800 flex items-center gap-2">
                  <span>🔮</span> RGB Items: {selectedPickList.pickListNumber}
                </h2>
                <button
                  onClick={() => setShowDetails(false)}
                  className="text-slate-400 hover:text-slate-600 text-2xl"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="p-6">
              {/* Basic Info */}
              <div className="grid grid-cols-4 gap-4 mb-6">
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <p className="text-sm text-slate-600">Vehicle Number</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedPickList.vehicleNumber}</p>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <p className="text-sm text-slate-600">Driver / Salesman</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedPickList.salesMan || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <p className="text-sm text-slate-600">Load Out Date</p>
                  <p className="text-lg font-semibold text-slate-800">
                    {new Date(selectedPickList.loadOutDate || selectedPickList.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="bg-purple-50 rounded-xl p-3 border border-purple-200">
                  <p className="text-sm text-purple-600">RGB Items Count</p>
                  <p className="text-lg font-bold text-purple-800">{rgbItemsOnly.length}</p>
                </div>
              </div>

              {/* RGB Summary */}
              <div className="bg-purple-50 rounded-xl p-4 mb-6 border border-purple-200">
                <h3 className="text-lg font-semibold text-purple-800 mb-3">🔮 RGB Summary</h3>
                <div className="grid grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl p-3 border border-purple-200">
                    <p className="text-xs text-purple-600 uppercase">Total RGB Items</p>
                    <p className="text-2xl font-bold text-purple-800">{rgbItemsOnly.length}</p>
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-purple-200">
                    <p className="text-xs text-sky-600 uppercase">Total RGB LO Qty</p>
                    <p className="text-2xl font-bold text-sky-700">
                      {rgbItemsOnly.reduce((sum, item) => sum + (item.loQty || 0), 0)}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-purple-200">
                    <p className="text-xs text-emerald-600 uppercase">Total RGB Sell Qty</p>
                    <p className="text-2xl font-bold text-emerald-700">
                      {rgbItemsOnly.reduce((sum, item) => sum + (item.sellQty || 0), 0)}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-purple-200">
                    <p className="text-xs text-amber-600 uppercase">Total RGB LI Qty</p>
                    <p className="text-2xl font-bold text-amber-700">
                      {rgbItemsOnly.reduce((sum, item) => sum + (item.liQty || 0), 0)}
                    </p>
                  </div>
                </div>
              </div>

              {/* RGB Tracking Section */}
              {loadingRGB ? (
                <div className="bg-slate-50 rounded-xl p-4 mb-6">
                  <p className="text-slate-600">Loading RGB tracking data...</p>
                </div>
              ) : rgbTracking ? (
                <div className="bg-slate-50 rounded-xl p-4 space-y-4 border border-slate-200 mb-6">
                  <h3 className="font-semibold text-slate-800">📊 RGB Tracking Status</h3>
                  {/* RGB Status */}
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-600">Status</p>
                      <span className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${
                        rgbTracking.status === 'verified' ? 'bg-emerald-100 text-emerald-800' :
                        rgbTracking.status === 'submitted' ? 'bg-slate-100 text-slate-800' :
                        rgbTracking.status === 'settled' ? 'bg-slate-100 text-slate-800' :
                        rgbTracking.status === 'disputed' ? 'bg-rose-100 text-rose-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {rgbTracking.status?.toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Submitted</p>
                      <p className="text-sm font-semibold text-slate-800">
                        {rgbTracking.submittedAt ? new Date(rgbTracking.submittedAt).toLocaleString() : 'Not yet'}
                      </p>
                    </div>
                  </div>

                  {/* RGB Crates Info */}
                  <div className="grid grid-cols-4 gap-4">
                    <div className="bg-white rounded-xl p-3 border border-slate-200">
                      <p className="text-xs text-slate-600">Loaded Crates</p>
                      <p className="text-2xl font-bold text-slate-700">{rgbTracking.totalLoadedCrates}</p>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-slate-200">
                      <p className="text-xs text-slate-600">Sold Crates</p>
                      <p className="text-2xl font-bold text-emerald-600">{rgbTracking.totalSoldCrates}</p>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-slate-200">
                      <p className="text-xs text-slate-600">Returned Full</p>
                      <p className="text-2xl font-bold text-purple-600">{rgbTracking.returnedFullCrates}</p>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-slate-200">
                      <p className="text-xs text-slate-600">Missing Empty</p>
                      <p className="text-2xl font-bold text-rose-600">{rgbTracking.missingEmptyCrates}</p>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* RGB Items List - ONLY RGB items */}
              <div>
                <h3 className="text-lg font-semibold text-purple-800 mb-2 flex items-center gap-2">
                  🔮 RGB Items Only ({rgbItemsOnly.length})
                </h3>
                <div className="max-h-96 overflow-y-auto border border-purple-200 rounded-xl">
                  <table className="min-w-full divide-y divide-purple-200">
                    <thead className="bg-purple-50 sticky top-0">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-purple-600 uppercase">S.No</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-purple-600 uppercase">Item Code</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-purple-600 uppercase">Item Name</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-purple-600 uppercase">MRP</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-purple-600 uppercase">LO Qty</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-purple-600 uppercase">Sell Qty</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-purple-600 uppercase">LI Qty</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                      {!Array.isArray(rgbItemsOnly) || rgbItemsOnly.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="px-4 py-8 text-center text-slate-500">
                            No RGB items in this pick list
                          </td>
                        </tr>
                      ) : (
                        rgbItemsOnly.map((item, index) => (
                          <tr key={index} className="hover:bg-purple-50">
                            <td className="px-4 py-2 text-sm text-slate-600">{index + 1}</td>
                            <td className="px-4 py-2 text-sm font-medium text-purple-700">{item.itemCode}</td>
                            <td className="px-4 py-2 text-sm text-slate-800">{item.itemName}</td>
                            <td className="px-4 py-2 text-sm text-slate-800">₹{item.mrp || 0}</td>
                            <td className="px-4 py-2 text-sm font-medium text-sky-700">{item.loQty || 0}</td>
                            <td className="px-4 py-2 text-sm font-medium text-emerald-700">{item.sellQty || 0}</td>
                            <td className="px-4 py-2 text-sm font-medium text-amber-700">{item.liQty || 0}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowDetails(false)}
                className="px-6 py-2 bg-purple-600 text-white rounded-xl hover:bg-purple-700"
              >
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
