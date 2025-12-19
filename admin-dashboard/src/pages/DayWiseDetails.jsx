/**
 * Day-Wise Details Page
 * Shows day-wise breakdown of cash, cheques, credits with date range filtering
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { 
  Calendar, 
  DollarSign, 
  CreditCard, 
  TrendingUp, 
  Download,
  Eye,
  AlertCircle,
  CheckCircle,
  XCircle,
  Clock,
  Filter,
  RefreshCw
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const DayWiseDetails = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('cash'); // cash, cheques, credits, pending
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Date filters
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 7); // Last 7 days
    return date.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });

  // Additional filters
  const [selectedDriver, setSelectedDriver] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [drivers, setDrivers] = useState([]);

  // Data
  const [cashSummary, setCashSummary] = useState([]);
  const [chequeSummary, setChequeSummary] = useState([]);
  const [creditSummary, setCreditSummary] = useState([]);
  const [pendingSummary, setPendingSummary] = useState(null);

  // Fetch drivers list
  useEffect(() => {
    fetchDrivers();
  }, []);

  // Fetch data when filters change
  useEffect(() => {
    if (startDate && endDate) {
      fetchData();
    }
  }, [startDate, endDate, selectedDriver, selectedStatus, activeTab]);

  const fetchDrivers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_URL}/drivers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDrivers(response.data.data || []);
    } catch (err) {
      console.error('Error fetching drivers:', err);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };

      switch (activeTab) {
        case 'cash':
          await fetchCashSummary(headers);
          break;
        case 'cheques':
          await fetchChequeSummary(headers);
          break;
        case 'credits':
          await fetchCreditSummary(headers);
          break;
        case 'pending':
          await fetchPendingSummary(headers);
          break;
        default:
          break;
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error fetching data');
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCashSummary = async (headers) => {
    const params = new URLSearchParams({
      startDate,
      endDate,
      ...(selectedDriver && { driverId: selectedDriver })
    });

    const response = await axios.get(
      `${API_URL}/day-wise/cash-summary?${params}`,
      { headers }
    );
    setCashSummary(response.data.data || []);
  };

  const fetchChequeSummary = async (headers) => {
    const params = new URLSearchParams({
      startDate,
      endDate,
      ...(selectedStatus && { status: selectedStatus })
    });

    const response = await axios.get(
      `${API_URL}/day-wise/cheque-summary?${params}`,
      { headers }
    );
    setChequeSummary(response.data.data || []);
  };

  const fetchCreditSummary = async (headers) => {
    const params = new URLSearchParams({
      startDate,
      endDate
    });

    const response = await axios.get(
      `${API_URL}/day-wise/credit-summary?${params}`,
      { headers }
    );
    setCreditSummary(response.data.data || []);
  };

  const fetchPendingSummary = async (headers) => {
    const response = await axios.get(
      `${API_URL}/day-wise/overall-pending`,
      { headers }
    );
    setPendingSummary(response.data.data || {});
  };

  const handleViewCollection = (collectionId) => {
    navigate(`/collections/${collectionId}`);
  };

  const handleExport = () => {
    // Export to CSV/Excel functionality
    let csvContent = '';
    let filename = '';

    switch (activeTab) {
      case 'cash':
        csvContent = generateCashCSV();
        filename = `cash-summary-${startDate}-to-${endDate}.csv`;
        break;
      case 'cheques':
        csvContent = generateChequeCSV();
        filename = `cheque-summary-${startDate}-to-${endDate}.csv`;
        break;
      case 'credits':
        csvContent = generateCreditCSV();
        filename = `credit-summary-${startDate}-to-${endDate}.csv`;
        break;
      default:
        return;
    }

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const generateCashCSV = () => {
    const headers = ['Date', 'Collections', 'Total Cash', 'Expected Cash', 'Difference', 'Pending Cash', 'Pending Cheques', 'Pending Credits'];
    const rows = cashSummary.map(item => [
      item._id || item.date,
      item.collectionCount || 0,
      (item.totalCash || 0).toFixed(2),
      (item.expectedCash || 0).toFixed(2),
      (item.cashDifference || 0).toFixed(2),
      (item.pendingCash || 0).toFixed(2),
      (item.pendingCheques || 0).toFixed(2),
      (item.pendingCredits || 0).toFixed(2)
    ]);

    return [headers, ...rows].map(row => row.join(',')).join('\n');
  };

  const generateChequeCSV = () => {
    const headers = ['Date', 'Total Cheques', 'Total Amount', 'Pending', 'Deposited', 'Cleared', 'Bounced'];
    const rows = chequeSummary.map(item => [
      item._id || item.date,
      item.totalCheques || 0,
      (item.totalAmount || 0).toFixed(2),
      item.pendingCount || 0,
      item.depositedCount || 0,
      item.clearedCount || 0,
      item.bouncedCount || 0
    ]);

    return [headers, ...rows].map(row => row.join(',')).join('\n');
  };

  const generateCreditCSV = () => {
    const headers = ['Date', 'Transactions', 'Credit Given', 'Credit Received', 'Net Credit'];
    const rows = creditSummary.map(item => [
      item._id || item.date,
      item.transactionCount || 0,
      (item.creditGiven || 0).toFixed(2),
      (item.creditReceived || 0).toFixed(2),
      (item.netCredit || 0).toFixed(2)
    ]);

    return [headers, ...rows].map(row => row.join(',')).join('\n');
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0
    }).format(amount || 0);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Day-Wise Details</h1>
              <p className="text-sm text-gray-600 mt-1">Analyze daily collections, cheques, and credits</p>
            </div>
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
            >
              <Download size={18} />
              Export CSV
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6">
        {/* Filters Section */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Filter size={20} className="text-gray-600" />
            <h2 className="text-lg font-semibold text-gray-900">Filters</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Start Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* End Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Driver Filter (for cash tab) */}
            {activeTab === 'cash' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Driver
                </label>
                <select
                  value={selectedDriver}
                  onChange={(e) => setSelectedDriver(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Drivers</option>
                  {drivers.map(driver => (
                    <option key={driver._id} value={driver._id}>
                      {driver.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Status Filter (for cheques tab) */}
            {activeTab === 'cheques' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Status
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Status</option>
                  <option value="Pending">Pending</option>
                  <option value="Deposited">Deposited</option>
                  <option value="Cleared">Cleared</option>
                  <option value="Bounced">Bounced</option>
                </select>
              </div>
            )}

            {/* Refresh Button */}
            <div className="flex items-end">
              <button
                onClick={fetchData}
                disabled={loading}
                className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-sm mb-6">
          <div className="border-b">
            <nav className="flex space-x-8 px-6" aria-label="Tabs">
              <button
                onClick={() => setActiveTab('cash')}
                className={`py-4 px-1 border-b-2 font-medium text-sm transition ${
                  activeTab === 'cash'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <DollarSign size={18} />
                  Cash Summary
                </div>
              </button>

              <button
                onClick={() => setActiveTab('cheques')}
                className={`py-4 px-1 border-b-2 font-medium text-sm transition ${
                  activeTab === 'cheques'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <CreditCard size={18} />
                  Cheque Summary
                </div>
              </button>

              <button
                onClick={() => setActiveTab('credits')}
                className={`py-4 px-1 border-b-2 font-medium text-sm transition ${
                  activeTab === 'credits'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <TrendingUp size={18} />
                  Credit Summary
                </div>
              </button>

              <button
                onClick={() => setActiveTab('pending')}
                className={`py-4 px-1 border-b-2 font-medium text-sm transition ${
                  activeTab === 'pending'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <AlertCircle size={18} />
                  Overall Pending
                </div>
              </button>
            </nav>
          </div>

          {/* Content */}
          <div className="p-6">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
                {error}
              </div>
            )}

            {loading ? (
              <div className="text-center py-12">
                <RefreshCw className="animate-spin mx-auto text-blue-600 mb-4" size={32} />
                <p className="text-gray-600">Loading data...</p>
              </div>
            ) : (
              <>
                {/* Cash Summary Tab */}
                {activeTab === 'cash' && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Collections</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total Cash</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Expected Cash</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Difference</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Pending Cash</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Pending Cheques</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Pending Credits</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {cashSummary.length === 0 ? (
                          <tr>
                            <td colSpan="8" className="px-4 py-8 text-center text-gray-500">
                              No data available for selected date range
                            </td>
                          </tr>
                        ) : (
                          cashSummary.map((item, index) => (
                            <tr key={index} className="hover:bg-gray-50">
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                {formatDate(item._id || item.date)}
                              </td>
                              <td className="px-4 py-3 text-sm text-center text-gray-700">
                                {item.collectionCount || 0}
                              </td>
                              <td className="px-4 py-3 text-sm text-right font-medium text-gray-900">
                                {formatCurrency(item.totalCash)}
                              </td>
                              <td className="px-4 py-3 text-sm text-right text-gray-700">
                                {formatCurrency(item.expectedCash)}
                              </td>
                              <td className={`px-4 py-3 text-sm text-right font-medium ${
                                (item.cashDifference || 0) >= 0 ? 'text-green-600' : 'text-red-600'
                              }`}>
                                {formatCurrency(item.cashDifference)}
                              </td>
                              <td className="px-4 py-3 text-sm text-right text-orange-600">
                                {formatCurrency(item.pendingCash)}
                              </td>
                              <td className="px-4 py-3 text-sm text-right text-blue-600">
                                {formatCurrency(item.pendingCheques)}
                              </td>
                              <td className="px-4 py-3 text-sm text-right text-purple-600">
                                {formatCurrency(item.pendingCredits)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {cashSummary.length > 0 && (
                        <tfoot className="bg-gray-50 font-semibold">
                          <tr>
                            <td className="px-4 py-3 text-sm text-gray-900">Total</td>
                            <td className="px-4 py-3 text-sm text-center text-gray-900">
                              {cashSummary.reduce((sum, item) => sum + (item.collectionCount || 0), 0)}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-gray-900">
                              {formatCurrency(cashSummary.reduce((sum, item) => sum + (item.totalCash || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-gray-900">
                              {formatCurrency(cashSummary.reduce((sum, item) => sum + (item.expectedCash || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-gray-900">
                              {formatCurrency(cashSummary.reduce((sum, item) => sum + (item.cashDifference || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-orange-600">
                              {formatCurrency(cashSummary.reduce((sum, item) => sum + (item.pendingCash || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-blue-600">
                              {formatCurrency(cashSummary.reduce((sum, item) => sum + (item.pendingCheques || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-purple-600">
                              {formatCurrency(cashSummary.reduce((sum, item) => sum + (item.pendingCredits || 0), 0))}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}

                {/* Cheque Summary Tab */}
                {activeTab === 'cheques' && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Total Cheques</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total Amount</th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                            <div className="flex items-center justify-center gap-1">
                              <Clock size={14} />
                              Pending
                            </div>
                          </th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                            <div className="flex items-center justify-center gap-1">
                              <TrendingUp size={14} />
                              Deposited
                            </div>
                          </th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                            <div className="flex items-center justify-center gap-1">
                              <CheckCircle size={14} />
                              Cleared
                            </div>
                          </th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                            <div className="flex items-center justify-center gap-1">
                              <XCircle size={14} />
                              Bounced
                            </div>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {chequeSummary.length === 0 ? (
                          <tr>
                            <td colSpan="7" className="px-4 py-8 text-center text-gray-500">
                              No data available for selected date range
                            </td>
                          </tr>
                        ) : (
                          chequeSummary.map((item, index) => (
                            <tr key={index} className="hover:bg-gray-50">
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                {formatDate(item._id || item.date)}
                              </td>
                              <td className="px-4 py-3 text-sm text-center text-gray-700">
                                {item.totalCheques || 0}
                              </td>
                              <td className="px-4 py-3 text-sm text-right font-medium text-gray-900">
                                {formatCurrency(item.totalAmount)}
                              </td>
                              <td className="px-4 py-3 text-sm text-center">
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                                  {item.pendingCount || 0}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-center">
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                  {item.depositedCount || 0}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-center">
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                  {item.clearedCount || 0}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-center">
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                  {item.bouncedCount || 0}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {chequeSummary.length > 0 && (
                        <tfoot className="bg-gray-50 font-semibold">
                          <tr>
                            <td className="px-4 py-3 text-sm text-gray-900">Total</td>
                            <td className="px-4 py-3 text-sm text-center text-gray-900">
                              {chequeSummary.reduce((sum, item) => sum + (item.totalCheques || 0), 0)}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-gray-900">
                              {formatCurrency(chequeSummary.reduce((sum, item) => sum + (item.totalAmount || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-center text-gray-900">
                              {chequeSummary.reduce((sum, item) => sum + (item.pendingCount || 0), 0)}
                            </td>
                            <td className="px-4 py-3 text-sm text-center text-gray-900">
                              {chequeSummary.reduce((sum, item) => sum + (item.depositedCount || 0), 0)}
                            </td>
                            <td className="px-4 py-3 text-sm text-center text-gray-900">
                              {chequeSummary.reduce((sum, item) => sum + (item.clearedCount || 0), 0)}
                            </td>
                            <td className="px-4 py-3 text-sm text-center text-gray-900">
                              {chequeSummary.reduce((sum, item) => sum + (item.bouncedCount || 0), 0)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}

                {/* Credit Summary Tab */}
                {activeTab === 'credits' && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Transactions</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Credit Given</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Credit Received</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Net Credit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {creditSummary.length === 0 ? (
                          <tr>
                            <td colSpan="5" className="px-4 py-8 text-center text-gray-500">
                              No data available for selected date range
                            </td>
                          </tr>
                        ) : (
                          creditSummary.map((item, index) => (
                            <tr key={index} className="hover:bg-gray-50">
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                {formatDate(item._id || item.date)}
                              </td>
                              <td className="px-4 py-3 text-sm text-center text-gray-700">
                                {item.transactionCount || 0}
                              </td>
                              <td className="px-4 py-3 text-sm text-right text-red-600 font-medium">
                                {formatCurrency(item.creditGiven)}
                              </td>
                              <td className="px-4 py-3 text-sm text-right text-green-600 font-medium">
                                {formatCurrency(item.creditReceived)}
                              </td>
                              <td className={`px-4 py-3 text-sm text-right font-bold ${
                                (item.netCredit || 0) >= 0 ? 'text-red-600' : 'text-green-600'
                              }`}>
                                {formatCurrency(item.netCredit)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {creditSummary.length > 0 && (
                        <tfoot className="bg-gray-50 font-semibold">
                          <tr>
                            <td className="px-4 py-3 text-sm text-gray-900">Total</td>
                            <td className="px-4 py-3 text-sm text-center text-gray-900">
                              {creditSummary.reduce((sum, item) => sum + (item.transactionCount || 0), 0)}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-red-600">
                              {formatCurrency(creditSummary.reduce((sum, item) => sum + (item.creditGiven || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-green-600">
                              {formatCurrency(creditSummary.reduce((sum, item) => sum + (item.creditReceived || 0), 0))}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-gray-900">
                              {formatCurrency(creditSummary.reduce((sum, item) => sum + (item.netCredit || 0), 0))}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}

                {/* Overall Pending Tab */}
                {activeTab === 'pending' && pendingSummary && (
                  <div className="space-y-6">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                      {/* Pending Cash */}
                      <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 p-6 rounded-lg border border-yellow-200">
                        <div className="flex items-center justify-between mb-2">
                          <DollarSign className="text-yellow-600" size={24} />
                          <span className="text-xs font-semibold text-yellow-700 bg-yellow-200 px-2 py-1 rounded">
                            {pendingSummary.pendingCashCount || 0} collections
                          </span>
                        </div>
                        <p className="text-sm text-yellow-700 font-medium mb-1">Pending Cash</p>
                        <p className="text-2xl font-bold text-yellow-900">
                          {formatCurrency(pendingSummary.totalPendingCash)}
                        </p>
                      </div>

                      {/* Pending Cheques */}
                      <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-6 rounded-lg border border-blue-200">
                        <div className="flex items-center justify-between mb-2">
                          <CreditCard className="text-blue-600" size={24} />
                          <span className="text-xs font-semibold text-blue-700 bg-blue-200 px-2 py-1 rounded">
                            {pendingSummary.pendingChequesCount || 0} cheques
                          </span>
                        </div>
                        <p className="text-sm text-blue-700 font-medium mb-1">Pending Cheques</p>
                        <p className="text-2xl font-bold text-blue-900">
                          {formatCurrency(pendingSummary.totalPendingCheques)}
                        </p>
                      </div>

                      {/* Pending Credits */}
                      <div className="bg-gradient-to-br from-orange-50 to-orange-100 p-6 rounded-lg border border-orange-200">
                        <div className="flex items-center justify-between mb-2">
                          <Clock className="text-orange-600" size={24} />
                          <span className="text-xs font-semibold text-orange-700 bg-orange-200 px-2 py-1 rounded">
                            {pendingSummary.pendingCreditsCount || 0} parties
                          </span>
                        </div>
                        <p className="text-sm text-orange-700 font-medium mb-1">Pending Credits</p>
                        <p className="text-2xl font-bold text-orange-900">
                          {formatCurrency(pendingSummary.totalPendingCredits)}
                        </p>
                      </div>

                      {/* Pending Bounces */}
                      <div className="bg-gradient-to-br from-red-50 to-red-100 p-6 rounded-lg border border-red-200">
                        <div className="flex items-center justify-between mb-2">
                          <AlertCircle className="text-red-600" size={24} />
                          <span className="text-xs font-semibold text-red-700 bg-red-200 px-2 py-1 rounded">
                            {pendingSummary.pendingBouncesCount || 0} bounces
                          </span>
                        </div>
                        <p className="text-sm text-red-700 font-medium mb-1">Pending Bounces</p>
                        <p className="text-2xl font-bold text-red-900">
                          {formatCurrency(pendingSummary.totalPendingBounces)}
                        </p>
                      </div>

                      {/* Pending RGB */}
                      <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-6 rounded-lg border border-purple-200">
                        <div className="flex items-center justify-between mb-2">
                          <TrendingUp className="text-purple-600" size={24} />
                          <span className="text-xs font-semibold text-purple-700 bg-purple-200 px-2 py-1 rounded">
                            RGB
                          </span>
                        </div>
                        <p className="text-sm text-purple-700 font-medium mb-1">Pending RGB</p>
                        <p className="text-2xl font-bold text-purple-900">
                          {formatCurrency(pendingSummary.totalPendingRGB)}
                        </p>
                      </div>
                    </div>

                    {/* Overall Total */}
                    <div className="bg-gradient-to-br from-gray-100 to-gray-200 p-8 rounded-lg border-2 border-gray-300">
                      <div className="text-center">
                        <p className="text-sm text-gray-600 font-medium mb-2">Overall Pending Amount</p>
                        <p className="text-4xl font-bold text-gray-900">
                          {formatCurrency(
                            (pendingSummary.totalPendingCash || 0) +
                            (pendingSummary.totalPendingCheques || 0) +
                            (pendingSummary.totalPendingCredits || 0) +
                            (pendingSummary.totalPendingBounces || 0) +
                            (pendingSummary.totalPendingRGB || 0)
                          )}
                        </p>
                        <p className="text-sm text-gray-600 mt-2">
                          {((pendingSummary.totalPendingCash || 0) +
                            (pendingSummary.totalPendingCheques || 0) +
                            (pendingSummary.totalPendingCredits || 0) +
                            (pendingSummary.totalPendingBounces || 0) +
                            (pendingSummary.totalPendingRGB || 0)) > 0
                            ? '⚠️ Action Required - Outstanding amounts need attention'
                            : '✅ All Clear - No pending amounts'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DayWiseDetails;
