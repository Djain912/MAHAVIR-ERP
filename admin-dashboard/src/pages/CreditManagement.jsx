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
    <div className="min-h-screen bg-white p-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-3 border-b-2 border-gray-800">
        <h1 className="text-xl font-bold text-gray-900 uppercase">CREDIT MANAGEMENT</h1>
        <div className="text-sm text-gray-600">{new Date().toLocaleDateString('en-IN')}</div>
      </div>
      
      <div className="mb-3">
        {isAdmin && (
          <button
            onClick={handleSyncParties}
            disabled={syncing}
            className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold uppercase border border-gray-400 disabled:opacity-50"
          >
            {syncing ? 'SYNCING...' : 'SYNC ALL PARTIES'}
          </button>
        )}
      </div>

      {/* Summary */}
      <div className="mb-3">
        <table className="w-full border-collapse border border-gray-400">
          <thead>
            <tr className="bg-gray-200">
              <th className="border border-gray-400 px-3 py-2 text-left text-xs font-bold text-gray-900 uppercase">METRIC</th>
              <th className="border border-gray-400 px-3 py-2 text-right text-xs font-bold text-gray-900 uppercase">VALUE</th>
            </tr>
          </thead>
          <tbody className="bg-white">
            <tr className="hover:bg-gray-50">
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-800">Total Outstanding</td>
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-900 font-semibold text-right">₹{summary.totalOutstanding?.toLocaleString() || 0}</td>
            </tr>
            <tr className="bg-green-50 hover:bg-green-100">
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-800">Active Accounts</td>
              <td className="border border-gray-400 px-3 py-2 text-xs text-green-700 font-semibold text-right">{summary.activeAccounts || 0}</td>
            </tr>
            <tr className="bg-red-50 hover:bg-red-100">
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-800">Overdue Accounts</td>
              <td className="border border-gray-400 px-3 py-2 text-xs text-red-700 font-semibold text-right">{summary.overdueAccounts || 0}</td>
            </tr>
            <tr className="hover:bg-gray-50">
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-800">Blocked Accounts</td>
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-900 font-semibold text-right">{summary.blockedAccounts || 0}</td>
            </tr>
            <tr className="hover:bg-gray-50">
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-800">Total Credit Given</td>
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-900 font-semibold text-right">₹{summary.totalCreditGiven?.toLocaleString() || 0}</td>
            </tr>
            <tr className="bg-blue-50 hover:bg-blue-100">
              <td className="border border-gray-400 px-3 py-2 text-xs text-gray-800">Total Received</td>
              <td className="border border-gray-400 px-3 py-2 text-xs text-blue-700 font-semibold text-right">₹{summary.totalPaymentReceived?.toLocaleString() || 0}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Filters */}
      <div className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Search</label>
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search by name or code..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Party Type</label>
            <select
              value={filters.partyType}
              onChange={(e) => setFilters({ ...filters, partyType: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500 bg-white"
            >
              <option value="">All Types</option>
              <option value="Retailer">Retailer</option>
              <option value="Wholesaler">Wholesaler</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Credit Status</label>
            <select
              value={filters.creditStatus}
              onChange={(e) => setFilters({ ...filters, creditStatus: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500 bg-white"
            >
              <option value="">All Status</option>
              <option value="Active">Active</option>
              <option value="Overdue">Overdue</option>
              <option value="Blocked">Blocked</option>
              <option value="Cleared">Cleared</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1 invisible">Action</label>
            <button
              onClick={() => setFilters({ partyType: '', creditStatus: '', search: '' })}
              className="w-full px-3 py-2 border border-slate-200 text-slate-600 rounded-lg text-sm hover:bg-slate-50 bg-white"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Credit Records Table */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-600 mx-auto"></div>
            <p className="mt-4 text-slate-600">Loading credit records...</p>
          </div>
        ) : creditRecords.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-slate-600">No credit records found</p>
            <button
              onClick={handleSyncParties}
              className="mt-4 px-4 py-2 bg-slate-800 text-white rounded-xl hover:bg-slate-700 focus:ring-2 focus:ring-slate-500"
            >
              Sync Parties to Create Records
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Party</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Credit Limit</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Credit Given</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Payment Received</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Outstanding</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Days Past Due</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {creditRecords.map((record) => (
                  <tr key={record._id} className="hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{record.partyName}</p>
                        <p className="text-xs text-slate-500">{record.partyCode}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-lg ${
                        record.partyType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
                      }`}>
                        {record.partyType}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-800">₹{record.creditLimit?.toLocaleString() || 0}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-purple-600">₹{record.totalCreditGiven?.toLocaleString() || 0}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-emerald-600">₹{record.totalPaymentReceived?.toLocaleString() || 0}</td>
                    <td className="px-6 py-4">
                      <span className={`text-sm font-bold ${
                        record.outstandingBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}>
                        ₹{record.outstandingBalance?.toLocaleString() || 0}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 text-xs font-semibold rounded ${getStatusColor(record.creditStatus)}`}>
                        {getStatusIcon(record.creditStatus)} {record.creditStatus}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {record.daysPastDue > 0 ? (
                        <span className="text-sm font-semibold text-rose-600">{record.daysPastDue} days</span>
                      ) : (
                        <span className="text-sm text-slate-500">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => {
                          setSelectedRecord(record);
                          setShowTransactionModal(true);
                        }}
                        className="text-slate-600 hover:text-slate-800 text-sm font-medium"
                      >
                        View Details →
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
          <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
            <div className="bg-gradient-to-r from-slate-800 to-slate-700 p-6 text-white">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-2xl font-bold">{selectedRecord.partyName}</h2>
                  <p className="text-slate-300 mt-1">{selectedRecord.partyCode} • {selectedRecord.partyType}</p>
                </div>
                <button
                  onClick={() => setShowTransactionModal(false)}
                  className="text-white hover:text-slate-300 text-2xl"
                >
                  ×
                </button>
              </div>
              
              {/* Summary in Modal Header */}
              <div className="grid grid-cols-4 gap-4 mt-4">
                <div className="bg-white bg-opacity-20 rounded-xl p-3">
                  <p className="text-xs text-slate-300">Credit Limit</p>
                  <p className="text-lg font-bold">₹{selectedRecord.creditLimit?.toLocaleString() || 0}</p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-xl p-3">
                  <p className="text-xs text-slate-300">Total Given</p>
                  <p className="text-lg font-bold">₹{selectedRecord.totalCreditGiven?.toLocaleString() || 0}</p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-xl p-3">
                  <p className="text-xs text-slate-300">Total Received</p>
                  <p className="text-lg font-bold">₹{selectedRecord.totalPaymentReceived?.toLocaleString() || 0}</p>
                </div>
                <div className="bg-white bg-opacity-20 rounded-xl p-3">
                  <p className="text-xs text-slate-300">Outstanding</p>
                  <p className="text-lg font-bold">₹{selectedRecord.outstandingBalance?.toLocaleString() || 0}</p>
                </div>
              </div>
            </div>

            {/* Transaction History */}
            <div className="p-6 overflow-y-auto max-h-[500px]">
              <h3 className="text-lg font-bold text-slate-800 mb-4">Transaction History</h3>
              
              {(!selectedRecord.transactions || selectedRecord.transactions.length === 0) ? (
                <p className="text-slate-500 text-center py-8">No transactions yet</p>
              ) : (
                <div className="space-y-3">
                  {selectedRecord.transactions
                    .sort((a, b) => new Date(b.date) - new Date(a.date))
                    .map((transaction, index) => (
                    <div 
                      key={index}
                      className={`border rounded-xl p-4 ${
                        transaction.transactionType === 'Credit Given' 
                          ? 'border-rose-200 bg-rose-50' 
                          : 'border-emerald-200 bg-emerald-50'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-1 text-xs font-semibold rounded-lg ${
                              transaction.transactionType === 'Credit Given'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {transaction.transactionType === 'Credit Given' ? 'Credit Given' : 'Payment Received'}
                            </span>
                            {transaction.paymentMethod && (
                              <span className="text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded-lg">
                                {transaction.paymentMethod}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {new Date(transaction.date).toLocaleString()}
                          </p>
                          {transaction.remarks && (
                            <p className="text-sm text-slate-700 mt-2">{transaction.remarks}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className={`text-xl font-bold ${
                            transaction.transactionType === 'Credit Given'
                              ? 'text-rose-600'
                              : 'text-emerald-600'
                          }`}>
                            {transaction.transactionType === 'Credit Given' ? '+' : '-'}
                            ₹{transaction.amount?.toLocaleString() || 0}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="bg-slate-50 px-6 py-4 flex justify-end gap-2">
              <button
                onClick={() => setShowTransactionModal(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-100 focus:ring-2 focus:ring-slate-500"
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
