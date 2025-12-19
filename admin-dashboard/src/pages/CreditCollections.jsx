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
      return <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold rounded">Settled</span>;
    }
    if (item.isSegregated) {
      return <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold rounded">Pending</span>;
    }
    return <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold rounded">Awaiting Bifurcation</span>;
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
          <div className="text-center py-12 bg-gray-50 border border-gray-300 rounded">
            <FaCreditCard className="mx-auto text-5xl text-gray-300 mb-3" />
            <p className="text-gray-600 text-sm font-bold">No credit records found</p>
            <p className="text-gray-500 text-xs mt-1">Try adjusting your filters</p>
          </div>
        ) : (
          groupedData.map((dayGroup) => (
            <div key={dayGroup.date} className="bg-white border border-gray-300 rounded overflow-hidden mb-3">
              {/* Date Header */}
              <div className="bg-blue-50 border-b border-gray-300 px-4 py-2 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <FaCalendarDay className="text-blue-600 text-sm" />
                  <h3 className="text-sm font-bold text-gray-900">{formatDate(dayGroup.date)}</h3>
                  <span className="text-xs text-gray-600">({dayGroup.items.length} entries)</span>
                </div>
                <div className="flex gap-4 text-xs">
                  <div>
                    <span className="text-gray-600">Credit:</span>{' '}
                    <span className="font-bold text-gray-900">{formatCurrency(dayGroup.totalCredit)}</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Received:</span>{' '}
                    <span className="font-bold text-emerald-600">{formatCurrency(dayGroup.totalReceived)}</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Pending:</span>{' '}
                    <span className="font-bold text-amber-600">{formatCurrency(dayGroup.netPending)}</span>
                  </div>
                </div>
              </div>
              
              {/* Credit Items */}
              <div className="divide-y divide-gray-200">
                {dayGroup.items.map((credit, idx) => (
                  <div 
                    key={credit.id || idx} 
                    className="px-4 py-3 hover:bg-blue-50 cursor-pointer transition-colors"
                    onClick={() => handleViewDetails(credit)}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="text-xs font-bold text-gray-900">{credit.customerName}</h4>
                          {getStatusBadge(credit)}
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div>
                            <span className="text-gray-600">Bill:</span>{' '}
                            <span className="font-bold text-gray-900">
                              {credit.billNumber || credit.pickListNumber || '-'}
                            </span>
                            {credit.billReference && (
                              <span className="ml-1 text-xs bg-blue-100 text-blue-800 border border-blue-300 px-1.5 py-0.5 rounded">
                                {credit.billReference.type}
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-gray-600">Load:</span>{' '}
                            <span className="font-bold text-gray-900">{credit.loadNumber || credit.driverLoadNumber || '-'}</span>
                          </div>
                          <div>
                            <span className="text-gray-600">Type:</span>{' '}
                            <span className="font-bold text-gray-900">{credit.customerType || credit.shopType || credit.billType || '-'}</span>
                          </div>
                        </div>
                        {credit.remarks && (
                          <p className="text-xs text-gray-600 mt-1 italic">"{credit.remarks}"</p>
                        )}
                      </div>
                      <div className="text-right ml-4">
                        <div className="text-xs text-gray-600 mb-1">Credit Amount</div>
                        <div className="text-sm font-bold text-gray-900">{formatCurrency(credit.creditAmount)}</div>
                        {credit.receivedAmount > 0 && (
                          <div className="text-xs text-emerald-600 font-bold mt-0.5">
                            Received: {formatCurrency(credit.receivedAmount)}
                          </div>
                        )}
                        {credit.pendingAmount > 0 && (
                          <div className="text-xs text-amber-600 font-bold mt-0.5">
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
      <div className="bg-white border border-gray-300 rounded overflow-hidden">
        {/* Table Header */}
        <div className="bg-blue-50 border-b border-gray-300">
          <div className="grid grid-cols-8 gap-3 px-3 py-2 text-xs font-bold text-gray-700">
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
        <div className="divide-y divide-gray-200 max-h-[calc(100vh-400px)] overflow-y-auto">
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
                className="grid grid-cols-8 gap-3 px-3 py-2 hover:bg-blue-50 cursor-pointer transition-colors text-xs border-b border-gray-200"
                onClick={() => handleViewDetails(credit)}
              >
                <div className="col-span-2">
                  <div className="font-bold text-gray-900">{credit.customerName || credit.shopName || '-'}</div>
                  {credit.customerPhone && (
                    <div className="text-xs text-gray-600">{credit.customerPhone}</div>
                  )}
                  <div className="mt-0.5">{getStatusBadge(credit)}</div>
                </div>
                <div className="text-gray-700">{formatDate(credit.date || credit.collectionDate)}</div>
                <div>
                  <div className="font-bold text-gray-900">{credit.billNumber || credit.pickListNumber || '-'}</div>
                  <div className="text-xs text-gray-600">{credit.loadNumber || credit.driverLoadNumber || '-'}</div>
                  {credit.billReference && (
                    <span className="text-xs bg-blue-100 text-blue-800 border border-blue-300 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                      {credit.billReference.type}
                    </span>
                  )}
                </div>
                <div className="text-gray-700">{credit.customerType || credit.shopType || credit.billType || '-'}</div>
                <div className="text-right font-bold text-gray-900">{formatCurrency(credit.creditAmount)}</div>
                <div className="text-right font-bold text-emerald-600">{formatCurrency(credit.receivedAmount || 0)}</div>
                <div className="text-right font-bold text-amber-600">{formatCurrency(credit.pendingAmount)}</div>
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
          <FaCreditCard className="text-blue-600" />
          CREDIT COLLECTIONS
        </h1>
        <div className="text-xs text-gray-600 bg-blue-50 px-3 py-1 rounded border border-blue-200">{new Date().toLocaleDateString('en-IN')}</div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Credits Given</div>
          <div className="text-xl font-bold text-blue-900">{formatCurrency(summary.totalCreditsGiven)}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
          <div className="text-xs text-emerald-700 font-bold mb-1">Received</div>
          <div className="text-xl font-bold text-emerald-900">{formatCurrency(summary.totalCreditsReceived)}</div>
        </div>
        <div className="bg-amber-50 border border-amber-300 rounded p-3">
          <div className="text-xs text-amber-700 font-bold mb-1">Net Pending</div>
          <div className="text-xl font-bold text-amber-900">{formatCurrency(summary.netPending)}</div>
        </div>
        <div className="bg-gray-50 border border-gray-300 rounded p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Assigned</div>
          <div className="text-xl font-bold text-gray-900">{summary.segregatedCount || 0}</div>
        </div>
        <div className="bg-rose-50 border border-rose-300 rounded p-3">
          <div className="text-xs text-rose-700 font-bold mb-1">Pending Bifurcation</div>
          <div className="text-xl font-bold text-rose-900">{summary.pendingBifurcationCount || 0}</div>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex gap-2 mb-3">
        <button
          onClick={() => setActiveView('daywise')}
          className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 transition-colors ${
            activeView === 'daywise'
              ? 'bg-blue-600 text-white border border-blue-700'
              : 'bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200'
          }`}
        >
          <FaCalendarDay />
          DAY-WISE
        </button>
        <button
          onClick={() => setActiveView('overall')}
          className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 transition-colors ${
            activeView === 'overall'
              ? 'bg-blue-600 text-white border border-blue-700'
              : 'bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200'
          }`}
        >
          <FaList />
          OVERALL
        </button>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 border border-gray-300 rounded p-3 mb-3">
        <div className="grid grid-cols-6 gap-2">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Driver</label>
            <select
              value={filters.driverId}
              onChange={(e) => setFilters({ ...filters, driverId: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Drivers</option>
              {drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Settled">Settled</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Customer</label>
            <input
              type="text"
              value={filters.customerSearch}
              onChange={(e) => setFilters({ ...filters, customerSearch: e.target.value })}
              placeholder="Name or phone"
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.customerName || selectedCredit.shopName || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Customer Phone</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.customerPhone || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Customer Type</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.customerType || selectedCredit.shopType || selectedCredit.billType || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Date</div>
                    <div className="text-[13px] font-bold text-slate-900">{formatDate(selectedCredit.date || selectedCredit.collectionDate)}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Bill Number</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.billNumber || selectedCredit.pickListNumber || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500 font-semibold mb-1">Load Number</div>
                    <div className="text-[13px] font-bold text-slate-900">{selectedCredit.loadNumber || selectedCredit.driverLoadNumber || '-'}</div>
                  </div>
                  {selectedCredit.billReference && (
                    <>
                      <div>
                        <div className="text-[13px] text-slate-500 font-semibold mb-1">Bill Type</div>
                        <div className="text-[13px] font-bold text-blue-700">{selectedCredit.billReference.type}</div>
                      </div>
                      <div>
                        <div className="text-[13px] text-slate-500 font-semibold mb-1">Source Bill Number</div>
                        <div className="text-[13px] font-bold text-slate-900">{selectedCredit.billReference.billNumber || '-'}</div>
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
