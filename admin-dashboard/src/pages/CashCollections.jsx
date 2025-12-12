/**
 * Cash Collections Page
 * Displays all cash allocations from daily cash collections
 * Two views: Day-wise and Overall
 * Shows bill-level detail linking and denomination tracking
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  FaMoneyBillWave, FaCalendarDay, FaList, FaSearch, 
  FaFilter, FaDownload, FaFileInvoice, FaTimes,
  FaCheckCircle, FaCoins, FaHistory
} from 'react-icons/fa';
import api from '../services/api';

const CashCollections = () => {
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('daywise'); // daywise, overall
  const [cashData, setCashData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [summary, setSummary] = useState({
    totalCashAllocated: 0,
    totalItems: 0,
    segregatedCount: 0,
    pendingBifurcationCount: 0
  });
  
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

  useEffect(() => {
    fetchDrivers();
    fetchCashData();
  }, [filters.driverId, filters.startDate, filters.endDate]);

  useEffect(() => {
    applyFilters();
  }, [cashData, filters.customerSearch, filters.billNumber]);

  const fetchDrivers = async () => {
    try {
      const response = await api.get('/users?role=Driver');
      if (response.data.success) {
        setDrivers(response.data.data || []);
      }
    } catch (error) {
      console.error('Error fetching drivers:', error);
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
        const data = response.data.data;
        setCashData(data.items || []);
        setSummary(data.summary || summary);
      }
    } catch (error) {
      console.error('Error fetching cash data:', error);
      toast.error('Failed to load cash collections');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...cashData];
    
    // Customer search
    if (filters.customerSearch) {
      const search = filters.customerSearch.toLowerCase();
      filtered = filtered.filter(item => 
        item.customerName?.toLowerCase().includes(search) ||
        item.customerPhone?.includes(search)
      );
    }
    
    // Bill number search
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
      return <span className="px-2 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-full">Allocated</span>;
    }
    return <span className="px-2 py-1 bg-rose-100 text-rose-800 text-xs font-semibold rounded-full">Pending Bifurcation</span>;
  };

  const handleViewDetails = (cash) => {
    setSelectedCash(cash);
    setShowDetailsModal(true);
  };

  const getDenominationBreakdown = (denominations) => {
    if (!denominations || denominations.length === 0) return 'No breakdown';
    return denominations.map(d => `₹${d.noteValue}×${d.noteCount}`).join(', ');
  };

  const renderDayWiseView = () => {
    const groupedData = groupByDate(filteredData);
    
    return (
      <div className="space-y-6">
        {groupedData.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 rounded-xl">
            <FaMoneyBillWave className="mx-auto text-6xl text-slate-300 mb-4" />
            <p className="text-slate-500 text-lg">No cash records found</p>
            <p className="text-slate-400 text-sm mt-2">Try adjusting your filters</p>
          </div>
        ) : (
          groupedData.map((dayGroup) => (
            <div key={dayGroup.date} className="bg-white border-2 border-slate-200 rounded-xl overflow-hidden shadow-sm">
              {/* Date Header */}
              <div className="bg-slate-800 text-white px-6 py-3 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <FaCalendarDay className="text-lg" />
                  <h3 className="text-lg font-bold">{formatDate(dayGroup.date)}</h3>
                  <span className="text-sm opacity-80">({dayGroup.items.length} entries)</span>
                </div>
                <div className="flex gap-6 text-sm">
                  <div>
                    <span className="opacity-80">Total Cash:</span>{' '}
                    <span className="font-bold">{formatCurrency(dayGroup.totalCash)}</span>
                  </div>
                </div>
              </div>
              
              {/* Cash Items */}
              <div className="divide-y divide-slate-100">
                {dayGroup.items.map((cash, idx) => (
                  <div 
                    key={cash.id || idx} 
                    className="px-6 py-4 hover:bg-slate-50 cursor-pointer transition-colors"
                    onClick={() => handleViewDetails(cash)}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h4 className="text-[13px] font-bold text-slate-900">{cash.customerName}</h4>
                          {getStatusBadge(cash)}
                        </div>
                        <div className="grid grid-cols-3 gap-4 text-[13px]">
                          <div>
                            <span className="text-slate-500">Bill:</span>{' '}
                            <span className="font-semibold text-slate-900">
                              {cash.billNumber || cash.pickListNumber || 'N/A'}
                            </span>
                            {cash.billReference && (
                              <span className="ml-2 text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                                {cash.billReference.type}
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-slate-500">Load:</span>{' '}
                            <span className="font-semibold text-slate-900">{cash.loadNumber || 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Customer Type:</span>{' '}
                            <span className="font-semibold text-slate-900">{cash.customerType || 'N/A'}</span>
                          </div>
                        </div>
                        {cash.denominations && cash.denominations.length > 0 && (
                          <p className="text-xs text-slate-600 mt-2">
                            <FaCoins className="inline mr-1" />
                            {getDenominationBreakdown(cash.denominations)}
                            {cash.coins > 0 && ` + Coins: ₹${cash.coins}`}
                          </p>
                        )}
                        {cash.remarks && (
                          <p className="text-xs text-slate-600 mt-2 italic">"{cash.remarks}"</p>
                        )}
                      </div>
                      <div className="text-right ml-6">
                        <div className="text-[13px] text-slate-500 mb-1">Cash Amount</div>
                        <div className="text-lg font-bold text-emerald-900">{formatCurrency(cash.amount)}</div>
                      </div>
                    </div>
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
      <div className="bg-white border-2 border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {/* Table Header */}
        <div className="bg-slate-800 text-white">
          <div className="grid grid-cols-7 gap-4 px-6 py-3 text-[13px] font-bold">
            <div className="col-span-2">CUSTOMER</div>
            <div>DATE</div>
            <div>BILL / LOAD</div>
            <div>TYPE</div>
            <div>DENOMINATIONS</div>
            <div className="text-right">AMOUNT</div>
          </div>
        </div>
        
        {/* Table Body */}
        <div className="divide-y divide-slate-100 max-h-[calc(100vh-400px)] overflow-y-auto">
          {filteredData.length === 0 ? (
            <div className="text-center py-12">
              <FaMoneyBillWave className="mx-auto text-6xl text-slate-300 mb-4" />
              <p className="text-slate-500 text-lg">No cash records found</p>
              <p className="text-slate-400 text-sm mt-2">Try adjusting your filters</p>
            </div>
          ) : (
            filteredData.map((cash, idx) => (
              <div 
                key={cash.id || idx}
                className="grid grid-cols-7 gap-4 px-6 py-4 hover:bg-slate-50 cursor-pointer transition-colors text-[13px]"
                onClick={() => handleViewDetails(cash)}
              >
                <div className="col-span-2">
                  <div className="font-bold text-slate-900">{cash.customerName}</div>
                  {cash.customerPhone && (
                    <div className="text-xs text-slate-500">{cash.customerPhone}</div>
                  )}
                  <div className="mt-1">{getStatusBadge(cash)}</div>
                </div>
                <div className="text-slate-700">{formatDate(cash.date || cash.collectionDate)}</div>
                <div>
                  <div className="font-semibold text-slate-900">{cash.billNumber || 'N/A'}</div>
                  <div className="text-xs text-slate-500">{cash.loadNumber || 'N/A'}</div>
                  {cash.billReference && (
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded mt-1 inline-block">
                      {cash.billReference.type}
                    </span>
                  )}
                </div>
                <div className="text-slate-700">{cash.customerType || 'N/A'}</div>
                <div className="text-xs text-slate-600">
                  {cash.denominations && cash.denominations.length > 0 ? (
                    getDenominationBreakdown(cash.denominations)
                  ) : (
                    'No breakdown'
                  )}
                </div>
                <div className="text-right font-bold text-emerald-900">{formatCurrency(cash.amount)}</div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-white p-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-3 border-b-2 border-gray-800">
        <h1 className="text-xl font-bold text-gray-900 uppercase flex items-center gap-3">
          <FaMoneyBillWave />
          CASH COLLECTIONS
        </h1>
        <div className="text-sm text-gray-600">{new Date().toLocaleDateString('en-IN')}</div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl p-4">
          <div className="text-[13px] text-emerald-700 font-semibold mb-1">Total Cash Allocated</div>
          <div className="text-2xl font-bold text-emerald-900">{formatCurrency(summary.totalCashAllocated)}</div>
        </div>
        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
          <div className="text-[13px] text-blue-700 font-semibold mb-1">Total Allocations</div>
          <div className="text-2xl font-bold text-blue-900">{summary.totalItems || 0}</div>
        </div>
        <div className="bg-slate-50 border-2 border-slate-200 rounded-xl p-4">
          <div className="text-[13px] text-slate-700 font-semibold mb-1">Segregated</div>
          <div className="text-2xl font-bold text-slate-900">{summary.segregatedCount || 0}</div>
        </div>
        <div className="bg-rose-50 border-2 border-rose-200 rounded-xl p-4">
          <div className="text-[13px] text-rose-700 font-semibold mb-1">Pending Bifurcation</div>
          <div className="text-2xl font-bold text-rose-900">{summary.pendingBifurcationCount || 0}</div>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveView('daywise')}
          className={`px-6 py-2 rounded-xl font-semibold text-[13px] flex items-center gap-2 transition-all ${
            activeView === 'daywise'
              ? 'bg-slate-800 text-white shadow-lg'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <FaCalendarDay />
          DAY-WISE VIEW
        </button>
        <button
          onClick={() => setActiveView('overall')}
          className={`px-6 py-2 rounded-xl font-semibold text-[13px] flex items-center gap-2 transition-all ${
            activeView === 'overall'
              ? 'bg-slate-800 text-white shadow-lg'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <FaList />
          OVERALL VIEW
        </button>
      </div>

      {/* Filters */}
      <div className="bg-slate-50 border-2 border-slate-200 rounded-xl p-4 mb-6">
        <div className="grid grid-cols-5 gap-4">
          <div>
            <label className="block text-[13px] font-semibold text-slate-700 mb-2">Driver</label>
            <select
              value={filters.driverId}
              onChange={(e) => setFilters({ ...filters, driverId: e.target.value })}
              className="w-full border-2 border-slate-300 rounded-xl px-3 py-2 text-[13px] focus:ring-2 focus:ring-slate-500"
            >
              <option value="">All Drivers</option>
              {drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-slate-700 mb-2">Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full border-2 border-slate-300 rounded-xl px-3 py-2 text-[13px] focus:ring-2 focus:ring-slate-500"
            />
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-slate-700 mb-2">End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full border-2 border-slate-300 rounded-xl px-3 py-2 text-[13px] focus:ring-2 focus:ring-slate-500"
            />
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-slate-700 mb-2">Customer</label>
            <input
              type="text"
              value={filters.customerSearch}
              onChange={(e) => setFilters({ ...filters, customerSearch: e.target.value })}
              placeholder="Name or phone"
              className="w-full border-2 border-slate-300 rounded-xl px-3 py-2 text-[13px] focus:ring-2 focus:ring-slate-500"
            />
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-slate-700 mb-2">Bill Number</label>
            <input
              type="text"
              value={filters.billNumber}
              onChange={(e) => setFilters({ ...filters, billNumber: e.target.value })}
              placeholder="Search bill"
              className="w-full border-2 border-slate-300 rounded-xl px-3 py-2 text-[13px] focus:ring-2 focus:ring-slate-500"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-800"></div>
        </div>
      ) : (
        <>
          {activeView === 'daywise' ? renderDayWiseView() : renderOverallView()}
        </>
      )}

      {/* Details Modal */}
      {showDetailsModal && selectedCash && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FaFileInvoice />
                Cash Allocation Details
              </h3>
              <button 
                onClick={() => setShowDetailsModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-6">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Customer Name</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCash.customerName}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Customer Phone</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCash.customerPhone || 'N/A'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Customer Type</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCash.customerType || 'N/A'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Date</div>
                    <div className="text-[13px] font-bold text-slate-900">{formatDate(selectedCash.date || selectedCash.collectionDate)}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Bill Number</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCash.billNumber || 'N/A'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Load Number</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCash.loadNumber || 'N/A'}</div>
                  </div>
                  {selectedCash.billReference && (
                    <>
                      <div>
                        <div className="text-[13px] text-slate-500 font-semibold mb-1">Bill Type</div>
                        <div className="text-[13px] font-bold text-blue-700">{selectedCash.billReference.type}</div>
                      </div>
                      <div>
                        <div className="text-[13px] text-slate-500 font-semibold mb-1">Source Bill Number</div>
                        <div className="text-[13px] font-bold text-slate-900">{selectedCash.billReference.billNumber || 'N/A'}</div>
                      </div>
                    </>
                  )}
                </div>
                
                <div className="border-t-2 border-slate-200 pt-4 mt-4">
                  <h4 className="text-[13px] font-bold text-slate-900 mb-3">Cash Amount</h4>
                  <div className="bg-emerald-50 rounded-xl p-4">
                    <div className="text-2xl font-bold text-emerald-900">{formatCurrency(selectedCash.amount)}</div>
                  </div>
                </div>

                {selectedCash.denominations && selectedCash.denominations.length > 0 && (
                  <div className="border-t-2 border-slate-200 pt-4 mt-4">
                    <h4 className="text-[13px] font-bold text-slate-900 mb-3 flex items-center gap-2">
                      <FaCoins />
                      Denomination Breakdown
                    </h4>
                    <div className="bg-slate-50 rounded-xl p-4">
                      <div className="grid grid-cols-4 gap-2">
                        {selectedCash.denominations.map((denom, idx) => (
                          <div key={idx} className="text-[13px] bg-white rounded-lg p-2 border border-slate-200">
                            <div className="font-bold text-slate-900">₹{denom.noteValue}</div>
                            <div className="text-xs text-slate-600">×{denom.noteCount} = ₹{denom.totalValue}</div>
                          </div>
                        ))}
                        {selectedCash.coins > 0 && (
                          <div className="text-[13px] bg-white rounded-lg p-2 border border-slate-200">
                            <div className="font-bold text-slate-900">Coins</div>
                            <div className="text-xs text-slate-600">₹{selectedCash.coins}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {selectedCash.remarks && (
                  <div className="border-t-2 border-slate-200 pt-4 mt-4">
                    <h4 className="text-[13px] font-bold text-slate-900 mb-2">Remarks</h4>
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                      <p className="text-[13px] text-slate-700 italic">"{selectedCash.remarks}"</p>
                    </div>
                  </div>
                )}
                
                <div className="border-t-2 border-slate-200 pt-4 mt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[13px] font-bold text-slate-900">Status</h4>
                    {getStatusBadge(selectedCash)}
                  </div>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => navigate(`/collections/${selectedCash.collectionId}`)}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl font-semibold text-[13px] hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <FaHistory />
                View Full Collection
              </button>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="px-4 py-2 bg-slate-200 text-slate-700 rounded-xl font-semibold text-[13px] hover:bg-slate-300 transition-colors"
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
