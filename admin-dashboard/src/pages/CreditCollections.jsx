/**
 * Credit Collections Page
 * Displays all credit allocations from daily cash collections
 * Two views: Day-wise and Overall
 * Shows bill-level detail linking and transaction history
 */

import React, { useState, useEffect, useRef } from 'react';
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
    startDate: new Date().toLocaleDateString('en-CA'),
    endDate: new Date().toLocaleDateString('en-CA'),
    status: '', // Pending, Settled, All
    customerSearch: '',
    billNumber: ''
  });
  
  const [drivers, setDrivers] = useState([]);
  const [selectedCredit, setSelectedCredit] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const creditRequestRef = useRef(0);

  useEffect(() => {
    fetchDrivers();
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchCreditData, 250);
    return () => clearTimeout(timer);
  }, [filters.driverId, filters.startDate, filters.endDate]);

  useEffect(() => {
    applyFilters();
  }, [creditData, filters.status, filters.customerSearch, filters.billNumber]);

  const fetchDrivers = async () => {
    try {
      const response = await api.get('/drivers');
      if (response.data.success) {
        setDrivers(response.data.data || []);
      }
    } catch (error) {
      console.error('Error fetching drivers:', error);
    }
  };

  const fetchCreditData = async () => {
    const requestId = ++creditRequestRef.current;
    try {
      setLoading(true);
      
      const params = new URLSearchParams();
      if (filters.driverId) params.append('driverId', filters.driverId);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      
      const response = await api.get(`/cash-collections/credit-collections?${params}`);
      if (requestId !== creditRequestRef.current) return;
      
      if (response.data.success) {
        const data = response.data.data;
        setCreditData(data.items || []);
        setSummary(current => data.summary || current);
      }
    } catch (error) {
      if (requestId !== creditRequestRef.current) return;
      console.error('Error fetching credit data:', error);
      toast.error('Failed to load credit collections');
    } finally {
      if (requestId === creditRequestRef.current) {
        setLoading(false);
      }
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
      return <span className="px-2 py-0.5 bg-slate-100 text-slate-800 border border-slate-200 rounded text-xs font-bold">Settled</span>;
    }
    if (item.isSegregated) {
      return <span className="px-2 py-0.5 bg-white text-slate-600 border border-slate-200 text-xs font-bold">Pending</span>;
    }
    return <span className="px-2 py-0.5 bg-slate-50 text-slate-500 border border-slate-200 text-xs font-bold">Awaiting Bifurcation</span>;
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
          <div className="text-center py-12 bg-white border border-slate-200 rounded-lg shadow-sm">
            <FaCreditCard className="mx-auto text-5xl text-slate-400 mb-3" />
            <p className="text-slate-600 text-sm font-bold">No credit records found</p>
            <p className="text-slate-500 text-xs mt-1">Try adjusting your filters</p>
          </div>
        ) : (
          groupedData.map((dayGroup) => (
            <div key={dayGroup.date} className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden mb-3">
              {/* Date Header */}
              <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <FaCalendarDay className="text-indigo-600 text-sm" />
                  <h3 className="text-sm font-bold text-slate-800">{formatDate(dayGroup.date)}</h3>
                  <span className="text-xs text-slate-500">({dayGroup.items.length} entries)</span>
                </div>
                <div className="flex gap-4 text-xs">
                  <div>
                    <span className="text-slate-500">Credit:</span>{' '}
                    <span className="font-bold text-slate-800">{formatCurrency(dayGroup.totalCredit)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Received:</span>{' '}
                    <span className="font-bold text-slate-800">{formatCurrency(dayGroup.totalReceived)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Pending:</span>{' '}
                    <span className="font-bold text-slate-600">{formatCurrency(dayGroup.netPending)}</span>
                  </div>
                </div>
              </div>
              
              {/* Credit Items */}
              <div className="divide-y divide-slate-200">
                {dayGroup.items.map((credit, idx) => (
                  <div 
                    key={credit.id || idx} 
                    className="px-4 py-3 hover:bg-indigo-50/40 cursor-pointer transition-colors"
                    onClick={() => handleViewDetails(credit)}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="text-xs font-bold text-slate-800">{credit.customerName}</h4>
                          {getStatusBadge(credit)}
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div>
                            <span className="text-slate-500">Bill:</span>{' '}
                            <span className="font-bold text-slate-800">
                              {credit.billNumber || credit.pickListNumber || '-'}
                            </span>
                            {credit.billReference && (
                              <span className="ml-1 text-xs bg-slate-100 text-slate-700 border border-slate-200 px-1.5 py-0.5">
                                {credit.billReference.type}
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-slate-500">Load:</span>{' '}
                            <span className="font-bold text-slate-800">{credit.loadNumber || credit.driverLoadNumber || '-'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Type:</span>{' '}
                            <span className="font-bold text-slate-800">{credit.customerType || credit.shopType || credit.billType || '-'}</span>
                          </div>
                        </div>
                        {credit.remarks && (
                          <p className="text-xs text-slate-500 mt-1 italic">"{credit.remarks}"</p>
                        )}
                      </div>
                      <div className="text-right ml-4">
                        <div className="text-xs text-slate-500 mb-1">Credit Amount</div>
                        <div className="text-sm font-bold text-slate-800">{formatCurrency(credit.creditAmount)}</div>
                        {credit.receivedAmount > 0 && (
                          <div className="text-xs text-slate-800 font-bold mt-0.5">
                            Received: {formatCurrency(credit.receivedAmount)}
                          </div>
                        )}
                        {credit.pendingAmount > 0 && (
                          <div className="text-xs text-slate-500 font-bold mt-0.5">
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
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        {/* Table Header */}
        <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
          <div className="grid grid-cols-8 gap-3 px-3 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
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
        <div className="divide-y divide-slate-200 max-h-[calc(100vh-400px)] overflow-y-auto">
          {filteredData.length === 0 ? (
            <div className="text-center py-12">
              <FaCreditCard className="mx-auto text-6xl text-slate-400 mb-4" />
              <p className="text-slate-600 text-lg">No credit records found</p>
              <p className="text-slate-500 text-sm mt-2">Try adjusting your filters</p>
            </div>
          ) : (
            filteredData.map((credit, idx) => (
              <div 
                key={credit.id || idx}
                className="grid grid-cols-8 gap-3 px-3 py-2 hover:bg-indigo-50/40 cursor-pointer transition-colors text-xs border-b border-slate-200"
                onClick={() => handleViewDetails(credit)}
              >
                <div className="col-span-2">
                  <div className="font-bold text-slate-800">{credit.customerName || credit.shopName || '-'}</div>
                  {credit.customerPhone && (
                    <div className="text-xs text-slate-500">{credit.customerPhone}</div>
                  )}
                  <div className="mt-0.5">{getStatusBadge(credit)}</div>
                </div>
                <div className="text-slate-600">{formatDate(credit.date || credit.collectionDate)}</div>
                <div>
                  <div className="font-bold text-slate-800">{credit.billNumber || credit.pickListNumber || '-'}</div>
                  <div className="text-xs text-slate-500">{credit.loadNumber || credit.driverLoadNumber || '-'}</div>
                  {credit.billReference && (
                    <span className="text-xs bg-slate-100 text-slate-700 border border-slate-200 px-1.5 py-0.5 mt-0.5 inline-block">
                      {credit.billReference.type}
                    </span>
                  )}
                </div>
                <div className="text-slate-600">{credit.customerType || credit.shopType || credit.billType || '-'}</div>
                <div className="text-right font-bold text-slate-800">{formatCurrency(credit.creditAmount)}</div>
                <div className="text-right font-bold text-slate-800">{formatCurrency(credit.receivedAmount || 0)}</div>
                <div className="text-right font-bold text-slate-500">{formatCurrency(credit.pendingAmount)}</div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <span className="text-indigo-600 mr-1.5">■</span>
          <FaCreditCard className="text-indigo-600" />
          Credit Collections
        </h1>
        <div className="text-xs text-slate-500 bg-white px-3 py-1 border border-slate-200 rounded-lg">{new Date().toLocaleDateString('en-IN')}</div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Credits Given</div>
          <div className="text-xl font-bold text-slate-800">{formatCurrency(summary.totalCreditsGiven)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Received</div>
          <div className="text-xl font-bold text-slate-800">{formatCurrency(summary.totalCreditsReceived)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Net Pending</div>
          <div className="text-xl font-bold text-slate-600">{formatCurrency(summary.netPending)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Assigned</div>
          <div className="text-xl font-bold text-slate-800">{summary.segregatedCount || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Pending Bifurcation</div>
          <div className="text-xl font-bold text-slate-600">{summary.pendingBifurcationCount || 0}</div>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex gap-2 mb-3">
        <button
          onClick={() => setActiveView('daywise')}
          className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1 transition-colors ${
            activeView === 'daywise'
              ? 'bg-indigo-600 text-white border border-indigo-600 rounded-lg shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 rounded-lg hover:bg-indigo-50/40'
          }`}
        >
          <FaCalendarDay />
          Day-wise
        </button>
        <button
          onClick={() => setActiveView('overall')}
          className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1 transition-colors ${
            activeView === 'overall'
              ? 'bg-indigo-600 text-white border border-indigo-600 rounded-lg shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 rounded-lg hover:bg-indigo-50/40'
          }`}
        >
          <FaList />
          Overall
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 mb-3">
        <div className="grid grid-cols-6 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver</label>
            <select
              value={filters.driverId}
              onChange={(e) => setFilters({ ...filters, driverId: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">All Drivers</option>
              {drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Settled">Settled</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer</label>
            <input
              type="text"
              value={filters.customerSearch}
              onChange={(e) => setFilters({ ...filters, customerSearch: e.target.value })}
              placeholder="Name or phone"
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Number</label>
            <input
              type="text"
              value={filters.billNumber}
              onChange={(e) => setFilters({ ...filters, billNumber: e.target.value })}
              placeholder="Search bill"
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin h-12 w-12 border-4 border-slate-200 border-t-indigo-600 rounded-full"></div>
        </div>
      ) : (
        <>
          {activeView === 'daywise' ? renderDayWiseView() : renderOverallView()}
        </>
      )}

      {/* Details Modal */}
      {showDetailsModal && selectedCredit && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <span className="text-indigo-600 mr-1.5">■</span>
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
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer Name</div>
                    <div className="text-xs font-bold text-slate-800">{selectedCredit.customerName || selectedCredit.shopName || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer Phone</div>
                    <div className="text-xs font-bold text-slate-800">{selectedCredit.customerPhone || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer Type</div>
                    <div className="text-xs font-bold text-slate-800">{selectedCredit.customerType || selectedCredit.shopType || selectedCredit.billType || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date</div>
                    <div className="text-xs font-bold text-slate-800">{formatDate(selectedCredit.date || selectedCredit.collectionDate)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Number</div>
                    <div className="text-xs font-bold text-slate-800">{selectedCredit.billNumber || selectedCredit.pickListNumber || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Load Number</div>
                    <div className="text-xs font-bold text-slate-800">{selectedCredit.loadNumber || selectedCredit.driverLoadNumber || '-'}</div>
                  </div>
                  {selectedCredit.billReference && (
                    <>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Type</div>
                        <div className="text-xs font-bold text-slate-800">{selectedCredit.billReference.type}</div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Source Bill Number</div>
                        <div className="text-xs font-bold text-slate-800">{selectedCredit.billReference.billNumber || '-'}</div>
                      </div>
                    </>
                  )}
                </div>
                
                <div className="border-t-2 border-slate-200 pt-4 mt-4">
                  <h4 className="text-xs font-bold text-slate-800 mb-3">Amount Details</h4>
                  <div className="bg-slate-50 p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-500">Credit Amount</span>
                      <span className="text-xs font-bold text-slate-800">{formatCurrency(selectedCredit.creditAmount)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-500">Amount Received</span>
                      <span className="text-xs font-bold text-slate-800">{formatCurrency(selectedCredit.receivedAmount || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center border-t pt-3">
                      <span className="text-xs font-semibold text-slate-600">Pending Amount</span>
                      <span className="text-lg font-bold text-slate-500">{formatCurrency(selectedCredit.pendingAmount)}</span>
                    </div>
                  </div>
                </div>

                {selectedCredit.remarks && (
                  <div className="border-t-2 border-slate-200 pt-4 mt-4">
                    <h4 className="text-xs font-bold text-slate-800 mb-2">Remarks</h4>
                    <div className="bg-slate-50 border border-slate-200 p-3">
                      <p className="text-xs text-slate-600 italic">"{selectedCredit.remarks}"</p>
                    </div>
                  </div>
                )}
                
                <div className="border-t-2 border-slate-200 pt-4 mt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-800">Status</h4>
                    {getStatusBadge(selectedCredit)}
                  </div>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => navigate(`/collections/${selectedCredit.collectionId}`)}
                className="px-4 py-2 bg-indigo-600 text-white font-semibold text-xs rounded-lg shadow-sm hover:bg-indigo-700 transition-colors flex items-center gap-2"
              >
                <FaHistory />
                View Full Collection
              </button>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="px-4 py-2 bg-white text-slate-600 border border-slate-200 font-semibold text-xs rounded-lg hover:bg-slate-50 transition-colors"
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
