import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { toast } from 'react-toastify';

const CreditManagement = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [creditRecords, setCreditRecords] = useState([]);
  const [summary, setSummary] = useState({
    totalOutstanding: 0,
    activeAccounts: 0,
    overdueAccounts: 0,
    blockedAccounts: 0,
    totalCreditGiven: 0,
    totalPaymentReceived: 0
  });
  const [filters, setFilters] = useState({
    partyType: '',
    creditStatus: '',
    search: ''
  });
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  
  // Get user role from localStorage
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isAdmin = user.role === 'Admin';
  
  console.log('[CreditManagement] loaded - User:', user, 'isAdmin:', isAdmin);

  useEffect(() => {
    fetchCreditRecords();
    fetchSummary();
  }, [filters]);

  const fetchCreditRecords = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      
      if (filters.partyType) params.append('partyType', filters.partyType);
      if (filters.creditStatus) params.append('creditStatus', filters.creditStatus);
      if (filters.search) params.append('search', filters.search);

      console.log('[Fetch] Credit records with params:', params.toString());
      const response = await api.get(`/credit-management?${params}`);
      console.log('[Fetch] Credit records response:', response.data);

      if (response.data.success) {
        console.log('[OK] Setting credit records:', response.data.data);
        setCreditRecords(response.data.data || []);
      } else {
        console.log('[WARN] Response not successful:', response.data);
      }
    } catch (error) {
      console.error('[ERR] Error fetching credit records:', error);
      toast.error('Failed to load credit records');
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      console.log('[Fetch] Summary...');
      const response = await api.get('/credit-management/summary');
      console.log('[Fetch] Summary response:', response.data);

      if (response.data.success) {
        console.log('[OK] Setting summary:', response.data.data);
        setSummary(response.data.data);
      } else {
        console.log('[WARN] Summary response not successful:', response.data);
      }
    } catch (error) {
      console.error('[ERR] Error fetching summary:', error);
    }
  };

  const handleSyncParties = async () => {
    console.log('[Sync] Sync button clicked!');
    console.log('[Sync] User:', user);
    console.log('[Sync] isAdmin:', isAdmin);
    
    try {
      console.log('[Sync] Starting sync request...');
      setSyncing(true);
      
      const response = await api.post('/credit-management/sync');
      console.log('[OK] Sync response:', response);

      if (response.data.success) {
        console.log('[OK] Sync successful:', response.data.data);
        const { created, skipped, total } = response.data.data;
        if (created > 0) {
          toast.success(`Synced ${created} new parties, ${skipped} already existed (${total} total)`);
        } else {
          toast.info(`All ${total} parties already synced - no new parties added`);
        }
        fetchCreditRecords();
        fetchSummary();
      } else {
        console.log('[WARN] Sync response not successful:', response.data);
        toast.error('Sync completed but returned unsuccessful');
      }
    } catch (error) {
      console.error('[ERR] Error syncing parties:', error);
      console.error('[ERR] Error details:', {
        message: error.message,
        response: error.response,
        data: error.response?.data
      });
      const errorMessage = error.response?.data?.message || error.message || 'Failed to sync parties';
      toast.error(errorMessage);
    } finally {
      console.log('[Sync] Finished, setting syncing to false');
      setSyncing(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active': return 'bg-emerald-100 text-emerald-800';
      case 'Overdue': return 'bg-rose-100 text-rose-800';
      case 'Blocked': return 'bg-slate-800 text-white';
      case 'Cleared': return 'bg-slate-100 text-slate-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Active': return '✓';
      case 'Overdue': return '!';
      case 'Blocked': return '✗';
      case 'Cleared': return '✓';
      default: return '•';
    }
  };

  return (
    <div className="min-h-screen bg-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">💳</span>
          CREDIT MANAGEMENT
        </h1>
        <div className="text-xs text-gray-600 bg-blue-50 px-3 py-1 rounded border border-blue-200">
          {new Date().toLocaleDateString('en-IN')}
        </div>
      </div>
      
      {/* Sync Button */}
      {isAdmin && (
        <div className="mb-3 flex justify-end">
          <button
            onClick={handleSyncParties}
            disabled={syncing}
            className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 transition-colors flex items-center gap-1 border border-blue-700 disabled:opacity-50"
          >
            {syncing ? 'SYNCING...' : 'SYNC ALL PARTIES'}
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Total Outstanding</div>
          <div className="text-xl font-bold text-blue-900">₹{(summary.totalOutstanding || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
          <div className="text-xs text-emerald-700 font-bold mb-1">Active</div>
          <div className="text-xl font-bold text-emerald-900">{summary.activeAccounts || 0}</div>
        </div>
        <div className="bg-rose-50 border border-rose-300 rounded p-3">
          <div className="text-xs text-rose-700 font-bold mb-1">Overdue</div>
          <div className="text-xl font-bold text-rose-900">{summary.overdueAccounts || 0}</div>
        </div>
        <div className="bg-gray-50 border border-gray-300 rounded p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Blocked</div>
          <div className="text-xl font-bold text-gray-900">{summary.blockedAccounts || 0}</div>
        </div>
        <div className="bg-amber-50 border border-amber-300 rounded p-3">
          <div className="text-xs text-amber-700 font-bold mb-1">Credit Given</div>
          <div className="text-xl font-bold text-amber-900">₹{(summary.totalCreditGiven || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Received</div>
          <div className="text-xl font-bold text-blue-900">₹{(summary.totalPaymentReceived || 0).toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 border border-gray-300 rounded p-3 mb-3">
        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Search</label>
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search..."
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Party Type</label>
            <select
              value={filters.partyType}
              onChange={(e) => setFilters({ ...filters, partyType: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Types</option>
              <option value="Retailer">Retailer</option>
              <option value="Wholesaler">Wholesaler</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
            <select
              value={filters.creditStatus}
              onChange={(e) => setFilters({ ...filters, creditStatus: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Status</option>
              <option value="Active">Active</option>
              <option value="Overdue">Overdue</option>
              <option value="Blocked">Blocked</option>
              <option value="Cleared">Cleared</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Action</label>
            <button
              onClick={() => setFilters({ partyType: '', creditStatus: '', search: '' })}
              className="w-full px-2 py-1.5 bg-gray-100 border border-gray-300 rounded text-xs font-bold text-gray-700 hover:bg-gray-200"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Credit Records Table */}
      <div className="border border-gray-300 rounded overflow-hidden">
        {loading ? (
          <div className="p-8 text-center bg-gray-50">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600 text-xs">Loading credit records...</p>
          </div>
        ) : creditRecords.length === 0 ? (
          <div className="p-8 text-center bg-gray-50">
            <p className="text-gray-600 text-xs mb-3">No credit records found</p>
            <button
              onClick={handleSyncParties}
              className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 border border-blue-700"
            >
              Sync Parties to Create Records
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-blue-50 border-b border-gray-300">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Party</th>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Type</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Limit</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Given</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Received</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Outstanding</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Status</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Past Due</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {creditRecords.map((record) => (
                  <tr key={record._id} className="border-b border-gray-200 hover:bg-blue-50 transition-colors">
                    <td className="px-3 py-2">
                      <div>
                        <p className="text-xs font-bold text-gray-900">{record.partyName}</p>
                        <p className="text-xs text-gray-600">{record.partyCode}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                        record.partyType === 'Retailer' ? 'bg-gray-100 text-gray-800 border border-gray-300' : 'bg-purple-100 text-purple-800 border border-purple-300'
                      }`}>
                        {record.partyType}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-right text-gray-700">₹{(record.creditLimit || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-xs font-bold text-right text-amber-600">₹{(record.totalCreditGiven || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-xs font-bold text-right text-emerald-600">₹{(record.totalPaymentReceived || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2">
                      <span className={`text-xs font-bold ${
                        record.outstandingBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}>
                        ₹{(record.outstandingBalance || 0).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-0.5 text-xs font-bold rounded ${getStatusColor(record.creditStatus)}`}>
                        {getStatusIcon(record.creditStatus)} {record.creditStatus}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      {record.daysPastDue > 0 ? (
                        <span className="text-xs font-bold text-rose-600">{record.daysPastDue} days</span>
                      ) : (
                        <span className="text-xs text-gray-500">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        onClick={() => {
                          setSelectedRecord(record);
                          setShowTransactionModal(true);
                        }}
                        className="px-3 py-1 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 transition-colors border border-blue-700"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transaction Modal */}
      {showTransactionModal && selectedRecord && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-400 rounded max-w-4xl w-full max-h-[90vh] overflow-hidden">
            <div className="bg-blue-50 border-b border-gray-300 p-4 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold uppercase text-gray-900">{selectedRecord.partyName}</h2>
                <p className="text-xs text-gray-600">{selectedRecord.partyCode} • {selectedRecord.partyType}</p>
              </div>
              <button
                onClick={() => setShowTransactionModal(false)}
                className="text-gray-600 hover:text-gray-900 text-2xl font-bold"
              >
                ×
              </button>
            </div>
              
            {/* Summary Cards in Modal */}
            <div className="p-4 border-b border-gray-300 bg-gray-50">
              <div className="grid grid-cols-4 gap-2">
                <div className="bg-blue-50 border border-blue-300 rounded p-2">
                  <p className="text-xs text-blue-700 font-bold">Limit</p>
                  <p className="text-sm font-bold text-blue-900">₹{(selectedRecord.creditLimit || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-amber-50 border border-amber-300 rounded p-2">
                  <p className="text-xs text-amber-700 font-bold">Given</p>
                  <p className="text-sm font-bold text-amber-900">₹{(selectedRecord.totalCreditGiven || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-emerald-50 border border-emerald-300 rounded p-2">
                  <p className="text-xs text-emerald-700 font-bold">Received</p>
                  <p className="text-sm font-bold text-emerald-900">₹{(selectedRecord.totalPaymentReceived || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-rose-50 border border-rose-300 rounded p-2">
                  <p className="text-xs text-rose-700 font-bold">Outstanding</p>
                  <p className="text-sm font-bold text-rose-900">₹{(selectedRecord.outstandingBalance || 0).toLocaleString('en-IN')}</p>
                </div>
              </div>
            </div>

            {/* Transaction History */}
            <div className="p-4 overflow-y-auto max-h-[500px]">
              <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-gray-300 pb-2">Transaction History</h3>
              
              {(!selectedRecord.transactions || selectedRecord.transactions.length === 0) ? (
                <p className="text-xs text-gray-500 text-center py-8">No transactions yet</p>
              ) : (
                <div className="space-y-2">
                  {selectedRecord.transactions
                    .sort((a, b) => new Date(b.date) - new Date(a.date))
                    .map((transaction, index) => (
                    <div 
                      key={index}
                      className={`border rounded p-3 ${
                        transaction.transactionType === 'Credit Given' 
                          ? 'border-rose-300 bg-rose-50' 
                          : 'border-emerald-300 bg-emerald-50'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                              transaction.transactionType === 'Credit Given'
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            }`}>
                              {transaction.transactionType === 'Credit Given' ? 'CREDIT' : 'PAYMENT'}
                            </span>
                            {transaction.paymentMethod && (
                              <span className="text-xs text-gray-600 bg-gray-100 px-2 py-0.5 rounded border border-gray-300">
                                {transaction.paymentMethod}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-600">
                            {new Date(transaction.date).toLocaleString('en-IN')}
                          </p>
                          {transaction.remarks && (
                            <p className="text-xs text-gray-700 mt-1">{transaction.remarks}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-bold ${
                            transaction.transactionType === 'Credit Given'
                              ? 'text-rose-600'
                              : 'text-emerald-600'
                          }`}>
                            {transaction.transactionType === 'Credit Given' ? '+' : '-'}
                            ₹{(transaction.amount || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="bg-gray-50 border-t border-gray-300 px-4 py-3 flex justify-end">
              <button
                onClick={() => setShowTransactionModal(false)}
                className="px-3 py-1.5 border border-gray-400 text-gray-700 rounded text-xs font-bold hover:bg-gray-100"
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

export default CreditManagement;
