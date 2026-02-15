/**
 * Cash Collections Page
 * Displays all cash allocations from daily cash collections
 * Two views: Day-wise and Overall
 * Shows bill-level detail linking and denomination tracking
 * UNDO
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  FaMoneyBillWave, FaCalendarDay, FaList, FaSearch, 
  FaFilter, FaDownload, FaFileInvoice, FaTimes,
  FaCheckCircle, FaCoins, FaHistory, FaSort,
  FaSortUp, FaSortDown
} from 'react-icons/fa';
import api from '../services/api';

const CashCollections = () => {
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('overall'); // daywise, overall - default to overall view
  const [cashData, setCashData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [summary, setSummary] = useState({
    totalCashAllocated: 0,
    totalItems: 0,
    segregatedCount: 0,
    pendingBifurcationCount: 0
  });
  const [expenseDeductions, setExpenseDeductions] = useState(null); // Track expense deductions
  
  // Filters
  const [filters, setFilters] = useState({
    driverId: '',
    startDate: '',
    endDate: '',
    customerSearch: '',
    billNumber: ''
  });
  
  const [drivers, setDrivers] = useState([]);
  const [selectedCash, setSelectedCash] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });

  useEffect(() => {
    fetchDrivers();
    fetchCashData();
    fetchExpenseDeductions();
  }, [filters.driverId, filters.startDate, filters.endDate]);

  useEffect(() => {
    applyFilters();
  }, [cashData, filters.customerSearch, filters.billNumber]);

  useEffect(() => {
    if (sortConfig.key) {
      const sorted = [...filteredData].sort((a, b) => {
        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];
        
        if (sortConfig.key === 'date' || sortConfig.key === 'collectionDate') {
          aValue = new Date(aValue || a.date || a.collectionDate);
          bValue = new Date(bValue || b.date || b.collectionDate);
        }
        
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
      setFilteredData(sorted);
    }
  }, [sortConfig]);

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

  const fetchCashData = async () => {
    try {
      setLoading(true);
      
      const params = new URLSearchParams();
      if (filters.driverId) params.append('driverId', filters.driverId);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      
      const response = await api.get(`/cash-collections/cash-allocations?${params}`);
      
      if (response.data.success) {
        const data = response.data.data || {};
        const items = Array.isArray(data.items) ? data.items : 
                      Array.isArray(data) ? data : [];
        setCashData(items);
        setSummary(data.summary || summary);
        setFilteredData(items);
      }
    } catch (error) {
      console.error('Error fetching cash data:', error);
      toast.error('Failed to load cash collections');
    } finally {
      setLoading(false);
    }
  };

  // Fetch expense deductions to show net denominations (ALL TIME, not just daily)
  const fetchExpenseDeductions = async () => {
    try {
      // Use available-denominations API which calculates ALL TIME expense deductions
      const response = await api.get('/expenses/available-denominations');
      
      if (response.data.success && response.data.data) {
        const data = response.data.data;
        // Convert 'used' counts to amounts for notes, and get coins total
        const denominationValues = {
          note2000: 2000, note500: 500, note200: 200, note100: 100,
          note50: 50, note20: 20, note10: 10
        };
        
        let totalExpenseAmount = 0;
        for (const key of Object.keys(denominationValues)) {
          totalExpenseAmount += (data.used[key] || 0) * denominationValues[key];
        }
        // Add coins used (already in amount form from coinsTotal)
        totalExpenseAmount += data.used.coinsTotal || 0;
        
        // Get cash expense count from a separate call
        const today = new Date().toISOString().split('T')[0];
        const dailyResponse = await api.get(`/expenses/summary/daily?date=${today}`);
        const cashExpenseCount = dailyResponse.data?.data?.cashExpenseCount || 0;
        
        setExpenseDeductions({
          totalAmount: data.totals.totalUsed || totalExpenseAmount,
          cashExpenseCount: cashExpenseCount,
          denominationsUsed: {
            ...data.used,
            coins: data.used.coinsTotal || 0  // Map coinsTotal to coins for display
          }
        });
      }
    } catch (error) {
      console.error('Error fetching expense deductions:', error);
      setExpenseDeductions(null);
    }
  };

  const applyFilters = () => {
    if (!Array.isArray(cashData)) {
      setFilteredData([]);
      return;
    }
    let filtered = [...cashData];
    
    if (filters.customerSearch) {
      const search = filters.customerSearch.toLowerCase();
      filtered = filtered.filter(item => 
        item.customerName?.toLowerCase().includes(search) ||
        item.customerPhone?.includes(search) ||
        item.driverName?.toLowerCase().includes(search)
      );
    }
    
    if (filters.billNumber) {
      const search = filters.billNumber.toLowerCase();
      filtered = filtered.filter(item => 
        item.billNumber?.toLowerCase().includes(search) ||
        item.pickListNumber?.toLowerCase().includes(search)
      );
    }
    
    setFilteredData(filtered);
  };

  const groupByDate = (items) => {
    if (!Array.isArray(items)) return [];
    const grouped = {};
    items.forEach(item => {
      const date = item.date || new Date(item.collectionDate).toISOString().split('T')[0];
      if (!grouped[date]) {
        grouped[date] = {
          date,
          items: [],
          totalCash: 0
        };
      }
      grouped[date].items.push(item);
      grouped[date].totalCash += item.amount || 0;
    });
    
    return Object.values(grouped).sort((a, b) => new Date(b.date) - new Date(a.date));
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN')}`;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const getStatusBadge = (item) => {
    if (item.isSegregated) {
      return <span className="px-2 py-0.5 bg-gray-100 text-black text-xs font-semibold border border-gray-300 rounded">Allocated</span>;
    }
    return <span className="px-2 py-0.5 bg-white text-gray-700 text-xs font-semibold border border-gray-400">Pending</span>;
  };

  const handleViewDetails = (cash) => {
    setSelectedCash(cash);
    setShowDetailsModal(true);
  };

  const getDenominationBreakdown = (denominations, coins = 0) => {
    if ((!denominations || denominations.length === 0) && !coins) return '-';
    let result = denominations ? denominations.map(d => `₹${d.noteValue}×${d.noteCount}`).join(', ') : '';
    if (coins > 0) {
      result += result ? `, Coins ₹${coins}` : `Coins ₹${coins}`;
    }
    return result || '-';
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const SortIcon = ({ columnKey }) => {
    if (sortConfig.key !== columnKey) return <FaSort className="text-gray-400" />;
    return sortConfig.direction === 'asc' ? 
      <FaSortUp className="text-black" /> : 
      <FaSortDown className="text-black" />;
  };

  const renderDayWiseView = () => {
    const groupedData = groupByDate(filteredData);
    
    return (
      <div className="space-y-2">
        {groupedData.length === 0 ? (
          <div className="text-center py-12 bg-white border border-gray-300">
            <FaMoneyBillWave className="mx-auto text-4xl text-gray-300 mb-4" />
            <p className="text-gray-500">No cash records found</p>
            <p className="text-gray-400 text-sm mt-1">Try adjusting your filters</p>
          </div>
        ) : (
          groupedData.map((dayGroup) => (
            <div key={dayGroup.date} className="bg-white border border-gray-300">
              <div className="bg-gray-100 border-b border-gray-300 px-4 py-2 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <FaCalendarDay className="text-sm text-black" />
                  <h3 className="text-sm font-bold text-gray-900">{formatDate(dayGroup.date)}</h3>
                  <span className="text-xs text-gray-600">({dayGroup.items.length} entries)</span>
                </div>
                <div className="text-xs font-bold text-black">
                  Total: {formatCurrency(dayGroup.totalCash)}
                </div>
              </div>
              
              <div className="divide-y divide-gray-200">
                {dayGroup.items.map((cash, idx) => (
                  <div 
                    key={cash.id || cash._id || idx} 
                    className="px-4 py-2 hover:bg-gray-100 cursor-pointer grid grid-cols-12 gap-2 items-center text-xs"
                    onClick={() => handleViewDetails(cash)}
                  >
                    <div className="col-span-3">
                      <div className="font-medium text-gray-900">{cash.customerName || cash.shopName || '-'}</div>
                      {cash.driverName && <div className="text-[10px] text-blue-600 font-semibold">Driver: {cash.driverName}</div>}
                      {cash.customerPhone && <div className="text-[10px] text-gray-500">{cash.customerPhone}</div>}
                    </div>
                    <div className="col-span-2 text-gray-700">{cash.billNumber || cash.pickListNumber || '-'}</div>
                    <div className="col-span-2 text-gray-700">{cash.loadNumber || '-'}</div>
                    <div className="col-span-2 text-gray-700">{cash.customerType || cash.shopType || cash.billType || '-'}</div>
                    <div className="col-span-2">{getStatusBadge(cash)}</div>
                    <div className="col-span-1 text-right font-bold text-black">{formatCurrency(cash.amount)}</div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    );
  };

  const renderOverallView = () => {
    return (
      <div className="bg-white border border-gray-300">
        <div className="bg-gray-100 border-b border-gray-300">
          <div className="grid grid-cols-12 gap-2 px-4 py-2 text-xs font-bold text-gray-700">
            <div className="col-span-3 flex items-center gap-1">
              <span>CUSTOMER / DRIVER</span>
              <button onClick={() => handleSort('customerName')}><SortIcon columnKey="customerName" /></button>
            </div>
            <div className="col-span-1 flex items-center gap-1">
              <span>DATE</span>
              <button onClick={() => handleSort('date')}><SortIcon columnKey="date" /></button>
            </div>
            <div className="col-span-2">BILL / LOAD</div>
            <div className="col-span-2">TYPE</div>
            <div className="col-span-2">SOURCE</div>
            <div className="col-span-1">DENOMS</div>
            <div className="col-span-1 flex items-center gap-1 justify-end">
              <span>AMOUNT</span>
              <button onClick={() => handleSort('amount')}><SortIcon columnKey="amount" /></button>
            </div>
          </div>
        </div>
        
        <div className="divide-y divide-gray-200 max-h-[calc(100vh-350px)] overflow-y-auto">
          {filteredData.length === 0 ? (
            <div className="text-center py-12">
              <FaMoneyBillWave className="mx-auto text-4xl text-gray-300 mb-4" />
              <p className="text-gray-500">No cash records found</p>
              <p className="text-gray-400 text-sm mt-1">Try adjusting your filters</p>
            </div>
          ) : (
            filteredData.map((cash, idx) => (
              <div 
                key={cash.id || cash._id || idx}
                className="grid grid-cols-12 gap-2 px-4 py-2 hover:bg-gray-100 cursor-pointer text-xs"
                onClick={() => handleViewDetails(cash)}
              >
                <div className="col-span-3">
                  <div className="font-medium text-gray-900">{cash.customerName || cash.shopName || '-'}</div>
                  {cash.driverName && <div className="text-[10px] text-blue-600 font-semibold">Driver: {cash.driverName}</div>}
                  {cash.customerPhone && <div className="text-[10px] text-gray-500">{cash.customerPhone}</div>}
                </div>
                <div className="col-span-1 text-gray-700">{formatDate(cash.date || cash.collectionDate)}</div>
                <div className="col-span-2">
                  {(cash.billNumber || cash.pickListNumber) ? (
                    <div className="font-medium text-gray-900 truncate" title={cash.billNumber || cash.pickListNumber}>{cash.billNumber || cash.pickListNumber}</div>
                  ) : null}
                  {cash.loadNumber && <div className="text-[10px] text-gray-500 truncate" title={cash.loadNumber}>Load: {cash.loadNumber}</div>}
                  {!cash.billNumber && !cash.pickListNumber && !cash.loadNumber && <span className="text-gray-400">-</span>}
                </div>
                <div className="col-span-2">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    cash.source === 'Picklist' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                    cash.source === 'Manual' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                    cash.source === 'CounterSale' ? 'bg-green-50 text-green-700 border border-green-200' :
                    cash.source === 'CreditReceived' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                    cash.source === 'BounceReceived' ? 'bg-red-50 text-red-700 border border-red-200' :
                    'bg-gray-50 text-gray-700 border border-gray-200'
                  }`}>{cash.customerType || cash.source || '-'}</span>
                </div>
                <div className="col-span-2 text-gray-700">{getStatusBadge(cash)}</div>
                <div className="col-span-1 text-[10px] text-gray-500">
                  {cash.denominations && cash.denominations.length > 0 || cash.coins > 0 ? (
                    getDenominationBreakdown(cash.denominations, cash.coins)
                  ) : (
                    '-'
                  )}
                </div>
                <div className="col-span-1 text-right font-bold text-black">{formatCurrency(cash.amount)}</div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <FaMoneyBillWave className="text-black" />
          CASH COLLECTIONS
        </h1>
        <div className="text-xs text-gray-600 bg-gray-100 px-3 py-1 border border-gray-300 rounded">
          {new Date().toLocaleDateString('en-IN')}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-6 gap-3 mb-4">
        <div className="bg-gray-100 border border-gray-300 rounded p-3">
          <div className="text-xs text-black font-bold mb-1">Total Cash Collected</div>
          <div className="text-xl font-bold text-black">{formatCurrency(summary.totalCashAllocated)}</div>
        </div>
        {expenseDeductions && expenseDeductions.totalAmount > 0 && (
          <div className="bg-white border border-gray-400 p-3">
            <div className="text-xs text-gray-700 font-bold mb-1">Expenses Deducted</div>
            <div className="text-xl font-bold text-gray-700">-{formatCurrency(expenseDeductions.totalAmount)}</div>
            <div className="text-[10px] text-gray-600">{expenseDeductions.cashExpenseCount} cash expenses</div>
          </div>
        )}
        <div className="bg-gray-100 border border-gray-200 rounded-lg p-3">
          <div className="text-xs text-black font-bold mb-1">Net Cash Available</div>
          <div className="text-xl font-bold text-black">{formatCurrency((summary.totalCashAllocated || 0) - (expenseDeductions?.totalAmount || 0))}</div>
        </div>
        <div className="bg-gray-50 border border-gray-300 p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Total Allocations</div>
          <div className="text-xl font-bold text-gray-900">{summary.totalItems || 0}</div>
        </div>
        <div className="bg-gray-100 border border-gray-300 rounded p-3">
          <div className="text-xs text-black font-bold mb-1">Segregated</div>
          <div className="text-xl font-bold text-black">{summary.segregatedCount || 0}</div>
        </div>
        <div className="bg-white border border-gray-400 p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Pending</div>
          <div className="text-xl font-bold text-gray-700">{summary.pendingBifurcationCount || 0}</div>
        </div>
        <div className="bg-gray-50 border border-gray-400 p-3">
          <div className="text-xs text-gray-700 font-bold mb-1 flex items-center gap-1">
            <FaCoins className="text-gray-600" /> Coins
          </div>
          <div className="text-xl font-bold text-gray-900">{formatCurrency(summary.totalCoins || 0)}</div>
        </div>
      </div>

      {/* Denomination Breakdown with Expense Deductions */}
      {summary.denominationBreakdown && Array.isArray(summary.denominationBreakdown) && summary.denominationBreakdown.length > 0 && (
        <div className="bg-gray-100 border border-gray-200 rounded-lg p-3 mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs text-black font-bold flex items-center gap-1">
              <FaMoneyBillWave className="text-gray-700" />
              DENOMINATION BREAKDOWN
              {expenseDeductions && expenseDeductions.totalAmount > 0 && (
                <span className="ml-2 text-gray-600">(After expense deductions: -₹{expenseDeductions.totalAmount.toLocaleString('en-IN')})</span>
              )}
            </div>
            <div className="text-xs text-black">
              Net Available: <span className="font-bold">{formatCurrency((summary.totalFromDenominations || 0) - (expenseDeductions?.totalAmount || 0))}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {summary.denominationBreakdown.map((denom) => {
              // Map noteValue to expense denomination key
              const expenseKeyMap = {
                2000: 'note2000', 500: 'note500', 200: 'note200', 100: 'note100',
                50: 'note50', 20: 'note20', 10: 'note10'
              };
              const expenseKey = expenseKeyMap[denom.noteValue];
              const expenseCount = expenseDeductions?.denominationsUsed?.[expenseKey] || 0;
              const netCount = denom.noteCount - expenseCount;
              const netAmount = netCount * denom.noteValue;
              
              return (
                <div key={denom.noteValue} className="bg-white border border-gray-300 rounded px-3 py-1.5 text-center min-w-[70px]">
                  <div className="text-[10px] text-gray-500">₹{denom.noteValue}</div>
                  {expenseCount > 0 ? (
                    <>
                      <div className="text-[9px] text-gray-400 line-through">{denom.noteCount} pcs</div>
                      <div className="text-sm font-bold text-black">{netCount} pcs</div>
                      <div className="text-[9px] text-gray-500">-{expenseCount}</div>
                    </>
                  ) : (
                    <div className="text-sm font-bold text-black">{denom.noteCount} pcs</div>
                  )}
                  <div className="text-[10px] text-gray-600">{formatCurrency(netAmount)}</div>
                </div>
              );
            })}
            {summary.totalCoins > 0 && (() => {
              // Calculate coins expense deduction - denominationsUsed.coins is total amount used
              const coinsExpenseUsed = expenseDeductions?.denominationsUsed?.coins || 0;
              const netCoins = Math.max(0, summary.totalCoins - coinsExpenseUsed);
              
              return (
                <div className="bg-gray-200 border border-gray-300 rounded px-3 py-1.5 text-center min-w-[70px]">
                  <div className="text-[10px] text-gray-700">Coins</div>
                  {coinsExpenseUsed > 0 ? (
                    <>
                      <div className="text-[9px] text-gray-400 line-through">{formatCurrency(summary.totalCoins)}</div>
                      <div className="text-sm font-bold text-black">{formatCurrency(netCoins)}</div>
                      <div className="text-[9px] text-gray-500">-{formatCurrency(coinsExpenseUsed)}</div>
                    </>
                  ) : (
                    <div className="text-sm font-bold text-black">{formatCurrency(summary.totalCoins)}</div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* View Tabs and Filters */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex gap-1">
          <button
            onClick={() => setActiveView('daywise')}
            className={`px-4 py-1.5 text-xs font-bold flex items-center gap-1 border ${
              activeView === 'daywise'
                ? 'bg-gray-900 text-white border-gray-900'
                : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'
            }`}
          >
            <FaCalendarDay className="text-xs" />
            DAY-WISE
          </button>
          <button
            onClick={() => setActiveView('overall')}
            className={`px-4 py-1.5 text-xs font-bold flex items-center gap-1 border ${
              activeView === 'overall'
                ? 'bg-gray-900 text-white border-gray-900'
                : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'
            }`}
          >
            <FaList className="text-xs" />
            OVERALL
          </button>
        </div>
        
        <div className="flex gap-2">
          <button
            onClick={fetchCashData}
            className="px-3 py-1.5 bg-gray-100 border border-gray-300 rounded text-xs font-bold text-gray-700 hover:bg-gray-200 flex items-center gap-1"
          >
            <FaDownload className="text-xs" />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 border border-gray-300 p-3 mb-3">
        <div className="grid grid-cols-5 gap-2">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Driver</label>
            <select
              value={filters.driverId}
              onChange={(e) => setFilters({ ...filters, driverId: e.target.value })}
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            >
              <option value="">All Drivers</option>
              {Array.isArray(drivers) && drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">From</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">To</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Customer</label>
            <input
              type="text"
              value={filters.customerSearch}
              onChange={(e) => setFilters({ ...filters, customerSearch: e.target.value })}
              placeholder="Search..."
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Bill Number</label>
            <input
              type="text"
              value={filters.billNumber}
              onChange={(e) => setFilters({ ...filters, billNumber: e.target.value })}
              placeholder="Search..."
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center items-center py-8">
          <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full"></div>
        </div>
      ) : (
        <>
          {activeView === 'daywise' ? renderDayWiseView() : renderOverallView()}
        </>
      )}

      {/* Details Modal */}
      {showDetailsModal && selectedCash && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-300 rounded max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-4 py-3 border-b border-gray-300 flex items-center justify-between bg-gray-100">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <FaFileInvoice className="text-black" />
                Cash Allocation Details
              </h3>
              <button 
                onClick={() => setShowDetailsModal(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-4">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-gray-500 font-bold mb-1">Description</div>
                    <div className="text-sm font-bold text-gray-900">{selectedCash.customerName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 font-bold mb-1">Driver</div>
                    <div className="text-sm font-bold text-blue-700">{selectedCash.driverName || '-'}</div>
                  </div>
                  {selectedCash.customerPhone && (
                  <div>
                    <div className="text-xs text-gray-500 font-bold mb-1">Customer Phone</div>
                    <div className="text-sm font-bold text-gray-900">{selectedCash.customerPhone}</div>
                  </div>
                  )}
                  <div>
                    <div className="text-xs text-gray-500 font-bold mb-1">Type</div>
                    <div className="text-sm font-bold text-gray-900">{selectedCash.customerType || '-'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 font-bold mb-1">Date</div>
                    <div className="text-sm font-bold text-gray-900">{formatDate(selectedCash.date || selectedCash.collectionDate)}</div>
                  </div>
                  {selectedCash.billNumber && (
                  <div>
                    <div className="text-xs text-gray-500 font-bold mb-1">Bill / Picklist Number</div>
                    <div className="text-sm font-bold text-gray-900">{selectedCash.billNumber}</div>
                  </div>
                  )}
                  {selectedCash.loadNumber && (
                  <div>
                    <div className="text-xs text-gray-500 font-bold mb-1">Load Number</div>
                    <div className="text-sm font-bold text-gray-900">{selectedCash.loadNumber}</div>
                  </div>
                  )}
                </div>
                
                <div className="border-t border-gray-300 pt-3">
                  <h4 className="text-xs font-bold text-gray-900 mb-2">Cash Amount</h4>
                  <div className="bg-gray-100 border border-gray-300 rounded p-3">
                    <div className="text-xl font-bold text-black">{formatCurrency(selectedCash.amount)}</div>
                  </div>
                </div>

                {(selectedCash.denominations && selectedCash.denominations.length > 0) || selectedCash.coins > 0 ? (
                  <div className="border-t border-gray-300 pt-3">
                    <h4 className="text-xs font-bold text-gray-900 mb-2 flex items-center gap-1">
                      <FaCoins />
                      Denomination Breakdown
                    </h4>
                    <div className="bg-gray-50 border border-gray-300 rounded p-3">
                      <div className="grid grid-cols-4 gap-2">
                        {selectedCash.denominations && selectedCash.denominations.map((denom, idx) => (
                          <div key={idx} className="bg-white rounded border border-gray-300 p-2">
                            <div className="font-bold text-gray-900">₹{denom.noteValue}</div>
                            <div className="text-xs text-gray-600">×{denom.noteCount} = ₹{denom.totalValue}</div>
                          </div>
                        ))}
                        {selectedCash.coins > 0 && (
                          <div className="bg-white rounded border border-gray-300 p-2">
                            <div className="font-bold text-gray-900">Coins</div>
                            <div className="text-xs text-gray-600">₹{selectedCash.coins}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* {selectedCash.remarks && (
                  <div className="border-t border-gray-300 pt-3">
                    <h4 className="text-xs font-bold text-gray-900 mb-2">Remarks</h4>
                    <div className="bg-gray-50 border border-gray-400 p-3">
                      <p className="text-xs text-gray-700 italic">"{selectedCash.remarks}"</p>
                    </div>
                  </div>
                )} */}
                
                {/* <div className="border-t border-gray-300 pt-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-900">Status</h4>
                    {getStatusBadge(selectedCash)}
                  </div>
                </div> */}
              </div>
            </div>
            <div className="px-4 py-3 bg-gray-50 border-t border-gray-300 flex justify-end gap-2">
              <button
                onClick={() => navigate(`/collections/${selectedCash.collectionId}`)}
                className="px-3 py-1.5 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 transition-colors flex items-center gap-1 border border-gray-300 rounded"
              >
                <FaHistory />
                View Collection
              </button>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="px-3 py-1.5 bg-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-300 transition-colors border border-gray-400"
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

export default CashCollections;