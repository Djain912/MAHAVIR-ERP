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
  
  console.log('🔍 CreditManagement loaded - User:', user, 'isAdmin:', isAdmin);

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

      console.log('📊 Fetching credit records with params:', params.toString());
      const response = await api.get(`/credit-management?${params}`);
      console.log('📊 Credit records response:', response.data);

      if (response.data.success) {
        console.log('✅ Setting credit records:', response.data.data);
        setCreditRecords(response.data.data || []);
      } else {
        console.log('⚠️ Response not successful:', response.data);
      }
    } catch (error) {
      console.error('❌ Error fetching credit records:', error);
      toast.error('Failed to load credit records');
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      console.log('📈 Fetching summary...');
      const response = await api.get('/credit-management/summary');
      console.log('📈 Summary response:', response.data);

      if (response.data.success) {
        console.log('✅ Setting summary:', response.data.data);
        setSummary(response.data.data);
      } else {
        console.log('⚠️ Summary response not successful:', response.data);
      }
    } catch (error) {
      console.error('❌ Error fetching summary:', error);
    }
  };

  const handleSyncParties = async () => {
    console.log('🔄 Sync button clicked!');
    console.log('👤 User:', user);
    console.log('🔑 isAdmin:', isAdmin);
    
    try {
      console.log('📡 Starting sync request...');
      setSyncing(true);
      
      const response = await api.post('/credit-management/sync');
      console.log('✅ Sync response:', response);

      if (response.data.success) {
        console.log('✅ Sync successful:', response.data.data);
        const { created, skipped, total } = response.data.data;
        if (created > 0) {
          toast.success(`✅ Synced ${created} new parties, ${skipped} already existed (${total} total)`);
        } else {
          toast.info(`ℹ️ All ${total} parties already synced - no new parties added`);
        }
        fetchCreditRecords();
        fetchSummary();
      } else {
        console.log('⚠️ Sync response not successful:', response.data);
        toast.error('Sync completed but returned unsuccessful');
      }
    } catch (error) {
      console.error('❌ Error syncing parties:', error);
      console.error('❌ Error details:', {
        message: error.message,
        response: error.response,
        data: error.response?.data
      });
      const errorMessage = error.response?.data?.message || error.message || 'Failed to sync parties';
      toast.error(errorMessage);
    } finally {
      console.log('🏁 Sync finished, setting syncing to false');
      setSyncing(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active': return 'bg-green-100 text-green-800';
      case 'Overdue': return 'bg-red-100 text-red-800';
      case 'Blocked': return 'bg-gray-800 text-white';
      case 'Cleared': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Active': return '✅';
      case 'Overdue': return '⚠️';
      case 'Blocked': return '🚫';
      case 'Cleared': return '✓';
      default: return '•';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">💳 Credit Management</h1>
            <p className="text-gray-600 mt-1">Track credit given and payments received</p>
          </div>
          {isAdmin && (
            <button
              onClick={handleSyncParties}
              disabled={syncing}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
            >
              {syncing ? '🔄 Syncing...' : '🔄 Sync All Parties'}
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-blue-500">
          <p className="text-sm text-gray-600">Total Outstanding</p>
          <p className="text-2xl font-bold text-blue-600">₹{summary.totalOutstanding?.toLocaleString() || 0}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-green-500">
          <p className="text-sm text-gray-600">Active Accounts</p>
          <p className="text-2xl font-bold text-green-600">{summary.activeAccounts || 0}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-red-500">
          <p className="text-sm text-gray-600">Overdue Accounts</p>
          <p className="text-2xl font-bold text-red-600">{summary.overdueAccounts || 0}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-gray-500">
          <p className="text-sm text-gray-600">Blocked Accounts</p>
          <p className="text-2xl font-bold text-gray-800">{summary.blockedAccounts || 0}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-purple-500">
          <p className="text-sm text-gray-600">Total Credit Given</p>
          <p className="text-2xl font-bold text-purple-600">₹{summary.totalCreditGiven?.toLocaleString() || 0}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-teal-500">
          <p className="text-sm text-gray-600">Total Received</p>
          <p className="text-2xl font-bold text-teal-600">₹{summary.totalPaymentReceived?.toLocaleString() || 0}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search by name or code..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Party Type</label>
            <select
              value={filters.partyType}
              onChange={(e) => setFilters({ ...filters, partyType: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Types</option>
              <option value="Retailer">Retailer</option>
              <option value="Wholesaler">Wholesaler</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Credit Status</label>
            <select
              value={filters.creditStatus}
              onChange={(e) => setFilters({ ...filters, creditStatus: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Status</option>
              <option value="Active">Active</option>
              <option value="Overdue">Overdue</option>
              <option value="Blocked">Blocked</option>
              <option value="Cleared">Cleared</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => setFilters({ partyType: '', creditStatus: '', search: '' })}
              className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Credit Records Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading credit records...</p>
          </div>
        ) : creditRecords.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-600">No credit records found</p>
            <button
              onClick={handleSyncParties}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Sync Parties to Create Records
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Party</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Credit Limit</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Credit Given</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Payment Received</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Outstanding</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Days Past Due</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {creditRecords.map((record) => (
                  <tr key={record._id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{record.partyName}</p>
                        <p className="text-xs text-gray-500">{record.partyCode}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 text-xs font-semibold rounded ${
                        record.partyType === 'Retailer' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                      }`}>
                        {record.partyType}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">₹{record.creditLimit?.toLocaleString() || 0}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-purple-600">₹{record.totalCreditGiven?.toLocaleString() || 0}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-green-600">₹{record.totalPaymentReceived?.toLocaleString() || 0}</td>
                    <td className="px-6 py-4">
                      <span className={`text-sm font-bold ${
                        record.outstandingBalance > 0 ? 'text-red-600' : 'text-green-600'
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
                        <span className="text-sm font-semibold text-red-600">{record.daysPastDue} days</span>
                      ) : (
                        <span className="text-sm text-gray-500">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => {
                          setSelectedRecord(record);
                          setShowTransactionModal(true);
                        }}
                        className="text-blue-600 hover:text-blue-800 text-sm font-medium"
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
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 text-white">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-2xl font-bold">{selectedRecord.partyName}</h2>
                  <p className="text-blue-100 mt-1">{selectedRecord.partyCode} • {selectedRecord.partyType}</p>
                </div>
                <button
                  onClick={() => setShowTransactionModal(false)}
                  className="text-white hover:text-gray-200 text-2xl"
                >
                  ×
                </button>
              </div>
              
              {/* Summary in Modal Header */}
              <div className="grid grid-cols-4 gap-4 mt-4">
                <div className="bg-white bg-opacity-20 rounded p-3">
                  <p className="text-xs text-blue-100">Credit Limit</p>
                  <p className="text-lg font-bold">₹{selectedRecord.creditLimit?.toLocaleString() || 0}</p>
                </div>
                <div className="bg-white bg-opacity-20 rounded p-3">
                  <p className="text-xs text-blue-100">Total Given</p>
                  <p className="text-lg font-bold">₹{selectedRecord.totalCreditGiven?.toLocaleString() || 0}</p>
                </div>
                <div className="bg-white bg-opacity-20 rounded p-3">
                  <p className="text-xs text-blue-100">Total Received</p>
                  <p className="text-lg font-bold">₹{selectedRecord.totalPaymentReceived?.toLocaleString() || 0}</p>
                </div>
                <div className="bg-white bg-opacity-20 rounded p-3">
                  <p className="text-xs text-blue-100">Outstanding</p>
                  <p className="text-lg font-bold">₹{selectedRecord.outstandingBalance?.toLocaleString() || 0}</p>
                </div>
              </div>
            </div>

            {/* Transaction History */}
            <div className="p-6 overflow-y-auto max-h-[500px]">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Transaction History</h3>
              
              {(!selectedRecord.transactions || selectedRecord.transactions.length === 0) ? (
                <p className="text-gray-500 text-center py-8">No transactions yet</p>
              ) : (
                <div className="space-y-3">
                  {selectedRecord.transactions
                    .sort((a, b) => new Date(b.date) - new Date(a.date))
                    .map((transaction, index) => (
                    <div 
                      key={index}
                      className={`border rounded-lg p-4 ${
                        transaction.transactionType === 'Credit Given' 
                          ? 'border-red-200 bg-red-50' 
                          : 'border-green-200 bg-green-50'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-1 text-xs font-semibold rounded ${
                              transaction.transactionType === 'Credit Given'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-green-100 text-green-800'
                            }`}>
                              {transaction.transactionType === 'Credit Given' ? '📤 Credit Given' : '💰 Payment Received'}
                            </span>
                            {transaction.paymentMethod && (
                              <span className="text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded">
                                {transaction.paymentMethod}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            {new Date(transaction.date).toLocaleString()}
                          </p>
                          {transaction.remarks && (
                            <p className="text-sm text-gray-700 mt-2">{transaction.remarks}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className={`text-xl font-bold ${
                            transaction.transactionType === 'Credit Given'
                              ? 'text-red-600'
                              : 'text-green-600'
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
            <div className="bg-gray-50 px-6 py-4 flex justify-end gap-2">
              <button
                onClick={() => setShowTransactionModal(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100"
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
