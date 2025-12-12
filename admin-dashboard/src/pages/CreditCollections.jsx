/**
 * Credit Collections Page
 * Displays all credit allocations from daily cash collections
 * Two views: Day-wise and Overall
 * Shows bill-level detail linking and transaction history
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  FaCreditCard, FaCalendarDay, FaList, FaSearch, 
  FaFilter, FaDownload, FaFileInvoice, FaTimes,
  FaCheckCircle, FaExclamationTriangle, FaHistory
} from 'react-icons/fa';
import api from '../services/api';

const CreditCollections = () => {
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('daywise'); // daywise, overall
  const [creditData, setCreditData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [summary, setSummary] = useState({
    totalCreditsGiven: 0,
    totalCreditsReceived: 0,
    netPending: 0,
    segregatedCount: 0,
    pendingBifurcationCount: 0,
    settledCount: 0
  });
  
  // Filters
  const [filters, setFilters] = useState({
    driverId: '',
    startDate: '',
    endDate: '',
    status: '', // Pending, Settled, All
    customerSearch: '',
    billNumber: ''
  });
  
  const [drivers, setDrivers] = useState([]);
  const [selectedCredit, setSelectedCredit] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  useEffect(() => {
    fetchDrivers();
    fetchCreditData();
  }, [filters.driverId, filters.startDate, filters.endDate]);

  useEffect(() => {
    applyFilters();
  }, [creditData, filters.status, filters.customerSearch, filters.billNumber]);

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

  const fetchCreditData = async () => {
    try {
      setLoading(true);
      
      const params = new URLSearchParams();
      if (filters.driverId) params.append('driverId', filters.driverId);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      
      const response = await api.get(`/cash-collections/credit-collections?${params}`);
      
      if (response.data.success) {
        const data = response.data.data;
        setCreditData(data.items || []);
        setSummary(data.summary || summary);
      }
    } catch (error) {
      console.error('Error fetching credit data:', error);
      toast.error('Failed to load credit collections');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...creditData];
    
    // Status filter
    if (filters.status && filters.status !== 'All') {
      filtered = filtered.filter(item => {
        if (filters.status === 'Pending') return item.pendingAmount > 0;
        if (filters.status === 'Settled') return item.pendingAmount <= 0;
        return true;
      });
    }
    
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
          totalCredit: 0,
          totalReceived: 0,
          netPending: 0
        };
      }
      grouped[date].items.push(item);
      grouped[date].totalCredit += item.creditAmount || 0;
      grouped[date].totalReceived += item.receivedAmount || 0;
      grouped[date].netPending += item.pendingAmount || 0;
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
    if (item.pendingAmount <= 0) {
      return <span className="px-2 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-full">Settled</span>;
    }
    if (item.isSegregated) {
      return <span className="px-2 py-1 bg-amber-100 text-amber-800 text-xs font-semibold rounded-full">Pending</span>;
    }
    return <span className="px-2 py-1 bg-rose-100 text-rose-800 text-xs font-semibold rounded-full">Awaiting Bifurcation</span>;
  };

  const handleViewDetails = (credit) => {
    setSelectedCredit(credit);
    setShowDetailsModal(true);
  };

  const renderDayWiseView = () => {
    const groupedData = groupByDate(filteredData);
    
    return (
      <div className="space-y-6">
        {groupedData.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 rounded-xl">
            <FaCreditCard className="mx-auto text-6xl text-slate-300 mb-4" />
            <p className="text-slate-500 text-lg">No credit records found</p>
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
                    <span className="opacity-80">Total Credit:</span>{' '}
                    <span className="font-bold">{formatCurrency(dayGroup.totalCredit)}</span>
                  </div>
                  <div>
                    <span className="opacity-80">Received:</span>{' '}
                    <span className="font-bold text-emerald-300">{formatCurrency(dayGroup.totalReceived)}</span>
                  </div>
                  <div>
                    <span className="opacity-80">Pending:</span>{' '}
                    <span className="font-bold text-amber-300">{formatCurrency(dayGroup.netPending)}</span>
                  </div>
                </div>
              </div>
              
              {/* Credit Items */}
              <div className="divide-y divide-slate-100">
                {dayGroup.items.map((credit, idx) => (
                  <div 
                    key={credit.id || idx} 
                    className="px-6 py-4 hover:bg-slate-50 cursor-pointer transition-colors"
                    onClick={() => handleViewDetails(credit)}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h4 className="text-[13px] font-bold text-slate-900">{credit.customerName}</h4>
                          {getStatusBadge(credit)}
                        </div>
                        <div className="grid grid-cols-3 gap-4 text-[13px]">
                          <div>
                            <span className="text-slate-500">Bill:</span>{' '}
                            <span className="font-semibold text-slate-900">
                              {credit.billNumber || credit.pickListNumber || 'N/A'}
                            </span>
                            {credit.billReference && (
                              <span className="ml-2 text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                                {credit.billReference.type}
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-slate-500">Load:</span>{' '}
                            <span className="font-semibold text-slate-900">{credit.loadNumber || 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Customer Type:</span>{' '}
                            <span className="font-semibold text-slate-900">{credit.customerType || 'N/A'}</span>
                          </div>
                        </div>
                        {credit.remarks && (
                          <p className="text-xs text-slate-600 mt-2 italic">"{credit.remarks}"</p>
                        )}
                      </div>
                      <div className="text-right ml-6">
                        <div className="text-[13px] text-slate-500 mb-1">Credit Amount</div>
                        <div className="text-lg font-bold text-slate-900">{formatCurrency(credit.creditAmount)}</div>
                        {credit.receivedAmount > 0 && (
                          <div className="text-xs text-emerald-600 mt-1">
                            Received: {formatCurrency(credit.receivedAmount)}
                          </div>
                        )}
                        {credit.pendingAmount > 0 && (
                          <div className="text-xs text-amber-600 font-semibold mt-1">
                            Pending: {formatCurrency(credit.pendingAmount)}
                          </div>
                        )}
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
          <div className="grid grid-cols-8 gap-4 px-6 py-3 text-[13px] font-bold">
            <div className="col-span-2">CUSTOMER</div>
            <div>DATE</div>
            <div>BILL / LOAD</div>
            <div>TYPE</div>
            <div className="text-right">CREDIT</div>
            <div className="text-right">RECEIVED</div>
            <div className="text-right">PENDING</div>
          </div>
        </div>
        
        {/* Table Body */}
        <div className="divide-y divide-slate-100 max-h-[calc(100vh-400px)] overflow-y-auto">
          {filteredData.length === 0 ? (
            <div className="text-center py-12">
              <FaCreditCard className="mx-auto text-6xl text-slate-300 mb-4" />
              <p className="text-slate-500 text-lg">No credit records found</p>
              <p className="text-slate-400 text-sm mt-2">Try adjusting your filters</p>
            </div>
          ) : (
            filteredData.map((credit, idx) => (
              <div 
                key={credit.id || idx}
                className="grid grid-cols-8 gap-4 px-6 py-4 hover:bg-slate-50 cursor-pointer transition-colors text-[13px]"
                onClick={() => handleViewDetails(credit)}
              >
                <div className="col-span-2">
                  <div className="font-bold text-slate-900">{credit.customerName}</div>
                  {credit.customerPhone && (
                    <div className="text-xs text-slate-500">{credit.customerPhone}</div>
                  )}
                  <div className="mt-1">{getStatusBadge(credit)}</div>
                </div>
                <div className="text-slate-700">{formatDate(credit.date || credit.collectionDate)}</div>
                <div>
                  <div className="font-semibold text-slate-900">{credit.billNumber || 'N/A'}</div>
                  <div className="text-xs text-slate-500">{credit.loadNumber || 'N/A'}</div>
                  {credit.billReference && (
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded mt-1 inline-block">
                      {credit.billReference.type}
                    </span>
                  )}
                </div>
                <div className="text-slate-700">{credit.customerType || 'N/A'}</div>
                <div className="text-right font-bold text-slate-900">{formatCurrency(credit.creditAmount)}</div>
                <div className="text-right font-semibold text-emerald-600">{formatCurrency(credit.receivedAmount || 0)}</div>
                <div className="text-right font-semibold text-amber-600">{formatCurrency(credit.pendingAmount)}</div>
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
          <FaCreditCard />
          CREDIT COLLECTIONS
        </h1>
        <div className="text-sm text-gray-600">{new Date().toLocaleDateString('en-IN')}</div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-5 gap-4 mb-6">
        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
          <div className="text-[13px] text-blue-700 font-semibold mb-1">Total Credits Given</div>
          <div className="text-2xl font-bold text-blue-900">{formatCurrency(summary.totalCreditsGiven)}</div>
        </div>
        <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl p-4">
          <div className="text-[13px] text-emerald-700 font-semibold mb-1">Total Received</div>
          <div className="text-2xl font-bold text-emerald-900">{formatCurrency(summary.totalCreditsReceived)}</div>
        </div>
        <div className="bg-amber-50 border-2 border-amber-200 rounded-xl p-4">
          <div className="text-[13px] text-amber-700 font-semibold mb-1">Net Pending</div>
          <div className="text-2xl font-bold text-amber-900">{formatCurrency(summary.netPending)}</div>
        </div>
        <div className="bg-slate-50 border-2 border-slate-200 rounded-xl p-4">
          <div className="text-[13px] text-slate-700 font-semibold mb-1">Assigned Credits</div>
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
        <div className="grid grid-cols-6 gap-4">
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
            <label className="block text-[13px] font-semibold text-slate-700 mb-2">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="w-full border-2 border-slate-300 rounded-xl px-3 py-2 text-[13px] focus:ring-2 focus:ring-slate-500"
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Settled">Settled</option>
            </select>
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
      {showDetailsModal && selectedCredit && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FaFileInvoice />
                Credit Details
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
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.customerName}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Customer Phone</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.customerPhone || 'N/A'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Customer Type</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.customerType || 'N/A'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Date</div>
                    <div className="text-[13px] font-bold text-slate-900">{formatDate(selectedCredit.date || selectedCredit.collectionDate)}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Bill Number</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.billNumber || 'N/A'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Load Number</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.loadNumber || 'N/A'}</div>
                  </div>
                  {selectedCredit.billReference && (
                    <>
                      <div>
                        <div className="text-[13px] text-slate-500 font-semibold mb-1">Bill Type</div>
                        <div className="text-[13px] font-bold text-blue-700">{selectedCredit.billReference.type}</div>
                      </div>
                      <div>
                        <div className="text-[13px] text-slate-500 font-semibold mb-1">Source Bill Number</div>
                        <div className="text-[13px] font-bold text-slate-900">{selectedCredit.billReference.billNumber || 'N/A'}</div>
                      </div>
                    </>
                  )}
                </div>
                
                <div className="border-t-2 border-slate-200 pt-4 mt-4">
                  <h4 className="text-[13px] font-bold text-slate-900 mb-3">Amount Details</h4>
                  <div className="bg-slate-50 rounded-xl p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-[13px] text-slate-600">Credit Amount</span>
                      <span className="text-[13px] font-bold text-slate-900">{formatCurrency(selectedCredit.creditAmount)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[13px] text-slate-600">Amount Received</span>
                      <span className="text-[13px] font-bold text-emerald-600">{formatCurrency(selectedCredit.receivedAmount || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center border-t pt-3">
                      <span className="text-[13px] font-semibold text-slate-700">Pending Amount</span>
                      <span className="text-lg font-bold text-amber-600">{formatCurrency(selectedCredit.pendingAmount)}</span>
                    </div>
                  </div>
                </div>

                {selectedCredit.remarks && (
                  <div className="border-t-2 border-slate-200 pt-4 mt-4">
                    <h4 className="text-[13px] font-bold text-slate-900 mb-2">Remarks</h4>
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                      <p className="text-[13px] text-slate-700 italic">"{selectedCredit.remarks}"</p>
                    </div>
                  </div>
                )}
                
                <div className="border-t-2 border-slate-200 pt-4 mt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[13px] font-bold text-slate-900">Status</h4>
                    {getStatusBadge(selectedCredit)}
                  </div>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => navigate(`/collections/${selectedCredit.collectionId}`)}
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

export default CreditCollections;
