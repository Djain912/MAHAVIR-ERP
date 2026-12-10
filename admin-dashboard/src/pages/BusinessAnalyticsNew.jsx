/**
 * Comprehensive Business Analytics Dashboard
 * Uses new consolidated /api/business-analytics endpoint
 * Features: Complete KPIs, Charts, Tables, Filters, Excel Export
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'react-toastify';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, ComposedChart
} from 'recharts';
import { 
  FaFileDownload, FaCalendarAlt, FaChartLine, FaTruck, FaBoxes,
  FaMoneyBillWave, FaCreditCard, FaMoneyCheck, FaUserTie, FaSync,
  FaArrowUp, FaArrowDown, FaExclamationTriangle, FaCheckCircle,
  FaPercentage, FaBalanceScale, FaReceipt, FaCalculator, FaChartBar,
  FaFilter, FaPrint, FaStore, FaWarehouse, FaClock, FaBan, FaFileExcel,
  FaUsers, FaBox, FaRupeeSign, FaChartPie, FaTable, FaListAlt
} from 'react-icons/fa';
import api from '../services/api';

// Date preset options
const DATE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'all', label: 'All Time' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 Days' },
  { key: 'thisWeek', label: 'This Week' },
  { key: 'last30', label: 'Last 30 Days' },
  { key: 'thisMonth', label: 'This Month' },
  { key: 'lastMonth', label: 'Last Month' },
  { key: 'thisQuarter', label: 'This Quarter' },
  { key: 'thisYear', label: 'This Year' },
  { key: 'custom', label: 'Custom Range' }
];

const EXPORT_OPTIONS = [
  { key: 'collections', label: 'Cash Collections Report', icon: FaMoneyBillWave },
  { key: 'dispatches', label: 'Dispatch/Sales Report', icon: FaTruck },
  { key: 'counter-sales', label: 'Counter Sales Report', icon: FaStore },
  { key: 'expenses', label: 'Expense Report', icon: FaReceipt },
  { key: 'cheques', label: 'Cheque Status Report', icon: FaMoneyCheck },
  { key: 'credits', label: 'Credit/Outstanding Report', icon: FaCreditCard }
];

const BusinessAnalyticsNew = () => {
  // State
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [exporting, setExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState('today');
  const [productSearch, setProductSearch] = useState('');
  const [productSort, setProductSort] = useState('quantity-desc');
  
  // Date range
  const [dateRange, setDateRange] = useState(() => {
    const today = new Date();
    const day = today.toLocaleDateString('en-CA');
    return { startDate: day, endDate: day };
  });

  const [dateInputs, setDateInputs] = useState(dateRange);

  // Analytics Data from API
  const [analyticsData, setAnalyticsData] = useState(null);
  const analyticsRequestRef = useRef(0);

  // Calculate date range from preset
  const applyDatePreset = (preset) => {
    const today = new Date();
    const todayStr = today.toLocaleDateString('en-CA');
    let startDate, endDate;

    switch (preset) {
      case 'all':
        setDateRange({ startDate: '', endDate: todayStr, allTime: true });
        setSelectedPreset('all');
        return;
      case 'today':
        startDate = endDate = todayStr;
        break;
      case 'yesterday':
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        startDate = endDate = yesterday.toLocaleDateString('en-CA');
        break;
      case 'last7':
        const last7 = new Date(today);
        last7.setDate(last7.getDate() - 6);
        startDate = last7.toLocaleDateString('en-CA');
        endDate = todayStr;
        break;
      case 'thisWeek':
        const weekStart = new Date(today);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        startDate = weekStart.toLocaleDateString('en-CA');
        endDate = todayStr;
        break;
      case 'last30':
        const last30 = new Date(today);
        last30.setDate(last30.getDate() - 29);
        startDate = last30.toLocaleDateString('en-CA');
        endDate = todayStr;
        break;
      case 'thisMonth':
        startDate = new Date(today.getFullYear(), today.getMonth(), 1).toLocaleDateString('en-CA');
        endDate = todayStr;
        break;
      case 'lastMonth':
        const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
        startDate = lastMonthStart.toLocaleDateString('en-CA');
        endDate = lastMonthEnd.toLocaleDateString('en-CA');
        break;
      case 'thisQuarter':
        const quarterStart = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1);
        startDate = quarterStart.toLocaleDateString('en-CA');
        endDate = todayStr;
        break;
      case 'thisYear':
        startDate = new Date(today.getFullYear(), 0, 1).toLocaleDateString('en-CA');
        endDate = todayStr;
        break;
      default:
        setSelectedPreset('custom');
        return;
    }

    setDateRange({ startDate, endDate });
    setDateInputs({ startDate, endDate });
    setSelectedPreset(preset);
  };

  // Fetch analytics data
  const fetchAnalyticsData = useCallback(async () => {
    const requestId = ++analyticsRequestRef.current;
    try {
      setLoading(true);
      
      const response = await api.get('/business-analytics', {
        params: {
          startDate: dateRange.startDate,
          endDate: dateRange.endDate,
          allTime: dateRange.allTime || undefined
        }
      });
      if (requestId !== analyticsRequestRef.current) return;

      if (response.data?.success) {
        setAnalyticsData(response.data.data);
      } else {
        toast.error('Failed to load analytics data');
      }
    } catch (error) {
      if (requestId !== analyticsRequestRef.current) return;
      console.error('Analytics fetch error:', error);
      toast.error(error.message || 'Failed to load analytics data');
    } finally {
      if (requestId === analyticsRequestRef.current) {
        setLoading(false);
      }
    }
  }, [dateRange]);

  useEffect(() => {
    fetchAnalyticsData();
  }, [fetchAnalyticsData]);

  // Export to Excel
  const handleExport = async (reportType, product = null) => {
    try {
      setExporting(true);
      setShowExportMenu(false);
      toast.info(`Generating ${reportType} report...`);

      const response = await api.get('/business-analytics/export', {
        params: {
          reportType,
          productKey: product?.id,
          startDate: dateRange.startDate,
          endDate: dateRange.endDate,
          allTime: dateRange.allTime || undefined
        },
        responseType: 'blob'
      });

      // Download file
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      const productLabel = product ? '_' + (product.sku || product.name).replace(/[^a-zA-Z0-9_-]/g, '_') : '';
      const period = dateRange.allTime ? 'all-time' : `${dateRange.startDate}_to_${dateRange.endDate}`;
      link.setAttribute('download', `${reportType}${productLabel}_report_${period}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success('Report downloaded successfully!');
    } catch (error) {
      console.error('Export error:', error);
      toast.error('Failed to export report');
    } finally {
      setExporting(false);
    }
  };

  // Formatting helpers
  const formatCurrency = (amount, short = false) => {
    if (amount === null || amount === undefined) return '₹0';
    if (short) {
      if (Math.abs(amount) >= 10000000) return `₹${(amount / 10000000).toFixed(2)}Cr`;
      if (Math.abs(amount) >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
      if (Math.abs(amount) >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
    }
    return `₹${Number(amount).toLocaleString('en-IN')}`;
  };

  const formatNumber = (num) => {
    if (num === null || num === undefined) return '0';
    return Number(num).toLocaleString('en-IN');
  };

  const formatPercent = (value) => {
    if (value === null || value === undefined || isNaN(value)) return '0%';
    return `${Number(value).toFixed(1)}%`;
  };

  // KPI Card Component
  const KPICard = ({ title, value, subtitle, icon: Icon, trend, alert, color = 'black', onClick }) => (
    <div 
      className={`bg-white border ${alert ? 'border-red-500' : 'border-slate-200'} rounded-lg shadow-sm p-3 ${onClick ? 'cursor-pointer hover:bg-slate-50' : ''}`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-1">
        <div className={`p-1.5 rounded ${alert ? 'bg-red-100' : 'bg-slate-100'}`}>
          <Icon className={alert ? 'text-red-600' : 'text-slate-800'} size={14} />
        </div>
        {trend !== undefined && trend !== null && (
          <div className={`flex items-center gap-0.5 text-[10px] font-bold ${trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend >= 0 ? <FaArrowUp size={8} /> : <FaArrowDown size={8} />}
            {Math.abs(trend).toFixed(1)}%
          </div>
        )}
      </div>
      <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">{title}</p>
      <p className={`text-lg font-bold ${alert ? 'text-red-600' : color === 'green' ? 'text-green-600' : color === 'red' ? 'text-red-600' : 'text-slate-800'}`}>
        {value}
      </p>
      {subtitle && <p className="text-[10px] text-slate-500">{subtitle}</p>}
    </div>
  );

  // Tab definitions
  const tabs = [
    { id: 'overview', label: 'Overview', icon: FaChartBar },
    { id: 'collections', label: 'Collections', icon: FaMoneyBillWave },
    { id: 'dispatches', label: 'Dispatches', icon: FaTruck },
    { id: 'counter-sales', label: 'Counter Sales', icon: FaStore },
    { id: 'expenses', label: 'Expenses', icon: FaReceipt },
    { id: 'cheques', label: 'Cheques', icon: FaMoneyCheck },
    { id: 'credits', label: 'Credits', icon: FaCreditCard },
    { id: 'drivers', label: 'Drivers', icon: FaUserTie },
    { id: 'products', label: 'Products', icon: FaBox }
  ];

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-800 font-bold">Loading Business Analytics...</p>
        </div>
      </div>
    );
  }

  // Extract data safely
  const data = analyticsData || {};
  const summary = data.summary || {};
  const collections = data.collections || {};
  const dispatches = data.dispatches || {};
  const counterSales = data.counterSales || {};
  const counterProducts = (counterSales.topProducts || [])
    .filter(product => `${product.sku} ${product.name}`.toLowerCase().includes(productSearch.trim().toLowerCase()))
    .sort((a, b) => {
      if (productSort === 'name') return a.name.localeCompare(b.name);
      const key = productSort.startsWith('quantity') ? 'quantity' : 'value';
      return productSort.endsWith('asc') ? a[key] - b[key] : b[key] - a[key];
    });
  const expenses = data.expenses || {};
  const cheques = data.cheques || {};
  const credits = data.credits || {};
  const drivers = data.drivers || {};
  const products = data.products || {};
  const dailyTrends = data.dailyTrends || [];

  return (
    <div className="min-h-screen bg-slate-50 p-2">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 mb-2 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
          <div>
            <h1 className="text-sm font-bold text-slate-800 tracking-wider flex items-center gap-2">
              <span className="text-indigo-600 mr-1.5">■</span> Business Analytics Dashboard
            </h1>
            <p className="text-[10px] text-slate-500 mt-1">
              Comprehensive financial & operational insights • {dateRange.allTime ? 'All time' : dateRange.startDate} to {dateRange.endDate}
            </p>
          </div>
          
          <div className="flex items-center gap-2 flex-wrap">
            {/* Date Preset */}
            <select
              aria-label="Date preset"
              value={selectedPreset}
              onChange={(e) => applyDatePreset(e.target.value)}
              className="text-[10px] bg-white text-slate-800 border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              {DATE_PRESETS.map(p => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>
            
            <form className="flex items-end gap-2" onSubmit={event => {
              event.preventDefault();
              if (!dateInputs.startDate || !dateInputs.endDate || dateInputs.startDate > dateInputs.endDate) { toast.error('Choose a valid From/To date range'); return; }
              setSelectedPreset('custom');
              setDateRange({ ...dateInputs });
            }}>
              <label className="text-[10px] text-slate-500">From
                <input type="date" aria-label="From date" required value={dateInputs.startDate}
                  onChange={event => setDateInputs(prev => ({ ...prev, startDate: event.target.value }))}
                  className="block border border-slate-200 rounded-lg px-2 py-1 text-slate-800" />
              </label>
              <label className="text-[10px] text-slate-500">To
                <input type="date" aria-label="To date" required min={dateInputs.startDate} value={dateInputs.endDate}
                  onChange={event => setDateInputs(prev => ({ ...prev, endDate: event.target.value }))}
                  className="block border border-slate-200 rounded-lg px-2 py-1 text-slate-800" />
              </label>
              <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white">Apply</button>
            </form>

            {/* Refresh */}
            <button
              onClick={fetchAnalyticsData}
              disabled={loading}
              className="p-1.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-200"
              title="Refresh Data"
            >
              <FaSync className={loading ? 'animate-spin' : ''} size={10} />
            </button>
            
            {/* Export Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                disabled={exporting}
                className="flex items-center gap-1 px-2 py-1.5 bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-700 rounded-lg shadow-sm"
              >
                <FaFileExcel size={10} />
                {exporting ? 'Exporting...' : 'Export'}
              </button>
              
              {showExportMenu && (
                <div className="absolute right-0 mt-1 w-56 bg-white border border-slate-200 rounded-lg shadow-lg z-50">
                  <div className="p-2 bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Export Reports to Excel</p>
                  </div>
                  {EXPORT_OPTIONS.map(opt => (
                    <button
                      key={opt.key}
                      onClick={() => handleExport(opt.key)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-[11px] text-left hover:bg-indigo-50/40 border-b border-slate-200"
                    >
                      <opt.icon size={12} className="text-slate-600" />
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 mb-2">
          <KPICard
            title="Total Revenue"
            value={formatCurrency(summary.totalRevenue, true)}
            subtitle={`${dispatches.count || 0} dispatches`}
            icon={FaRupeeSign}
          />
          <KPICard
            title="Total Collected"
            value={formatCurrency(summary.totalCollected, true)}
            subtitle={`Efficiency: ${formatPercent(collections.collectionRate)}`}
            icon={FaMoneyBillWave}
            color="green"
          />
          <KPICard
            title="Counter Sales"
            value={formatCurrency(counterSales.totalAmount, true)}
            subtitle={`${counterSales.totalOrders || 0} orders`}
            icon={FaStore}
          />
          <KPICard
            title="Total Expenses"
            value={formatCurrency(expenses.total, true)}
            subtitle={`${expenses.count || 0} entries`}
            icon={FaReceipt}
            color="red"
          />
          <KPICard
            title="Outstanding Credit"
            value={formatCurrency(credits.totalOutstanding, true)}
            subtitle={`${credits.count || 0} accounts`}
            icon={FaCreditCard}
            alert={credits.totalOutstanding > 500000}
          />
          <KPICard
            title="Net Cash Flow"
            value={formatCurrency((summary.totalCollected || 0) - (expenses.total || 0), true)}
            subtitle="Collections - Expenses"
            icon={FaBalanceScale}
            color={(summary.totalCollected || 0) - (expenses.total || 0) >= 0 ? 'green' : 'red'}
          />
        </div>

        {/* Tabs Navigation */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm mb-2">
          <div className="flex overflow-x-auto">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1 px-3 py-2 text-[10px] font-bold uppercase whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white rounded-lg'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <tab.icon size={10} />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="space-y-2">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-2">
              {/* Daily Trends Chart */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2">
                  <span className="text-indigo-600 mr-1.5">■</span> Daily Collection Trend
                </h3>
                <ResponsiveContainer width="100%" height={250}>
                  <ComposedChart data={dailyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" style={{ fontSize: '9px' }} tickFormatter={(v) => v?.slice(5)} />
                    <YAxis style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                      formatter={(value) => [`₹${Number(value).toLocaleString()}`, '']}
                    />
                    <Legend wrapperStyle={{ fontSize: '9px' }} />
                    <Bar dataKey="cash" fill="#000" name="Cash" />
                    <Bar dataKey="cheque" fill="#666" name="Cheque" />
                    <Line type="monotone" dataKey="total" stroke="#22c55e" strokeWidth={2} name="Total" dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Payment Method Distribution */}
                <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                  <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2">
                    <span className="text-indigo-600 mr-1.5">■</span> Payment Method Distribution
                  </h3>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div className="text-center p-2 bg-green-50 border border-green-200 rounded-lg">
                      <p className="text-[10px] text-slate-500 uppercase">Cash</p>
                      <p className="text-sm font-bold text-green-600">{formatCurrency(collections.totalCash, true)}</p>
                      <p className="text-[9px] text-slate-500">
                        {collections.totalCollected > 0 ? Math.round((collections.totalCash / collections.totalCollected) * 100) : 0}%
                      </p>
                    </div>
                    <div className="text-center p-2 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-[10px] text-slate-500 uppercase">Cheque</p>
                      <p className="text-sm font-bold text-blue-600">{formatCurrency(collections.totalCheque, true)}</p>
                      <p className="text-[9px] text-slate-500">
                        {collections.totalCollected > 0 ? Math.round((collections.totalCheque / collections.totalCollected) * 100) : 0}%
                      </p>
                    </div>
                    <div className="text-center p-2 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-[10px] text-slate-500 uppercase">Credit Given</p>
                      <p className="text-sm font-bold text-red-600">{formatCurrency(collections.totalCredit, true)}</p>
                      <p className="text-[9px] text-slate-500">On Credit</p>
                    </div>
                  </div>
                </div>

                {/* Quick Stats Grid */}
                <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                  <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2">
                    <span className="text-indigo-600 mr-1.5">■</span> Quick Stats
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="text-[9px] text-slate-500 uppercase">Pending Cheques</p>
                      <p className="text-sm font-bold">{cheques.pending?.count || 0}</p>
                      <p className="text-[9px] text-yellow-600">{formatCurrency(cheques.pending?.amount, true)}</p>
                    </div>
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="text-[9px] text-slate-500 uppercase">Bounced Cheques</p>
                      <p className="text-sm font-bold text-red-600">{cheques.bounced?.count || 0}</p>
                      <p className="text-[9px] text-red-600">{formatCurrency(cheques.bounced?.amount, true)}</p>
                    </div>
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="text-[9px] text-slate-500 uppercase">Active Drivers</p>
                      <p className="text-sm font-bold">{drivers.count || 0}</p>
                    </div>
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="text-[9px] text-slate-500 uppercase">Products Sold</p>
                      <p className="text-sm font-bold">{products.count || 0}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Collections Tab */}
          {activeTab === 'collections' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                <KPICard title="Total Cash" value={formatCurrency(collections.totalCash, true)} icon={FaMoneyBillWave} />
                <KPICard title="Total Cheque" value={formatCurrency(collections.totalCheque, true)} icon={FaMoneyCheck} />
                <KPICard title="Total Credit" value={formatCurrency(collections.totalCredit, true)} icon={FaCreditCard} />
                <KPICard title="Expected" value={formatCurrency(collections.totalExpected, true)} icon={FaCalculator} />
                <KPICard 
                  title="Variance" 
                  value={formatCurrency(collections.totalVariance, true)} 
                  icon={FaExclamationTriangle}
                  color={collections.totalVariance >= 0 ? 'green' : 'red'}
                  alert={collections.totalVariance < -5000}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Picklist vs Counter Sales Breakdown */}
                <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                  <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Collection Source Breakdown</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center p-2 bg-blue-50 border border-blue-200 rounded-lg">
                      <span className="text-[11px] font-bold">Picklist Collections</span>
                      <span className="text-sm font-bold text-blue-600">{formatCurrency(collections.picklistTotal, true)}</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-purple-50 border border-purple-200 rounded-lg">
                      <span className="text-[11px] font-bold">Counter Sales Collections</span>
                      <span className="text-sm font-bold text-purple-600">{formatCurrency(collections.counterSalesTotal, true)}</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-slate-100 border border-slate-200 rounded-lg">
                      <span className="text-[11px] font-bold">Bill Cancellations</span>
                      <span className="text-sm font-bold text-red-600">-{formatCurrency(collections.totalBillCancel, true)}</span>
                    </div>
                  </div>
                </div>

                {/* Status Breakdown */}
                <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                  <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Collection Status</h3>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="text-center p-2 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <p className="text-lg font-bold text-yellow-600">{collections.status?.submitted || 0}</p>
                      <p className="text-[9px] text-slate-600">Submitted</p>
                    </div>
                    <div className="text-center p-2 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-lg font-bold text-blue-600">{collections.status?.verified || 0}</p>
                      <p className="text-[9px] text-slate-600">Verified</p>
                    </div>
                    <div className="text-center p-2 bg-green-50 border border-green-200 rounded-lg">
                      <p className="text-lg font-bold text-green-600">{collections.status?.reconciled || 0}</p>
                      <p className="text-[9px] text-slate-600">Reconciled</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Driver-wise Collections Table */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Driver-wise Collections</h3>
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full">
                    <thead className="sticky top-0 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Driver</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Cash</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Cheque</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Credit</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Expected</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Variance</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(collections.byDriver || []).map((d, i) => (
                        <tr key={i} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="text-[11px] font-bold p-2">{d.name}</td>
                          <td className="text-[11px] text-right p-2 text-green-600">{formatCurrency(d.cash)}</td>
                          <td className="text-[11px] text-right p-2 text-blue-600">{formatCurrency(d.cheque)}</td>
                          <td className="text-[11px] text-right p-2 text-red-600">{formatCurrency(d.credit)}</td>
                          <td className="text-[11px] text-right p-2">{formatCurrency(d.expected)}</td>
                          <td className={`text-[11px] text-right p-2 font-bold ${d.variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {formatCurrency(d.variance)}
                          </td>
                          <td className="text-[11px] text-right p-2">{d.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Dispatches Tab */}
          {activeTab === 'dispatches' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                <KPICard title="Total Dispatches" value={dispatches.count || 0} icon={FaTruck} />
                <KPICard title="Total Revenue" value={formatCurrency(dispatches.totalRevenue, true)} icon={FaRupeeSign} />
                <KPICard title="Total Quantity" value={formatNumber(dispatches.totalQuantity)} icon={FaBoxes} />
                <KPICard title="Completed" value={dispatches.byStatus?.Completed || 0} icon={FaCheckCircle} color="green" />
                <KPICard title="Pending" value={dispatches.byStatus?.Pending || 0} icon={FaClock} color="red" />
              </div>

              {/* Dispatch Status Breakdown */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Dispatch Status Breakdown</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {Object.entries(dispatches.byStatus || {}).map(([status, count]) => (
                    <div key={status} className={`text-center p-3 rounded-lg border ${
                      status === 'Completed' ? 'bg-green-50 border-green-200' :
                      status === 'Pending' ? 'bg-yellow-50 border-yellow-200' :
                      status === 'Delivered' ? 'bg-blue-50 border-blue-200' :
                      'bg-slate-50 border-slate-200'
                    }`}>
                      <p className="text-lg font-bold">{count}</p>
                      <p className="text-[10px] text-slate-600">{status}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Counter Sales Tab */}
          {activeTab === 'counter-sales' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                <KPICard title="Total Orders" value={counterSales.totalOrders || 0} icon={FaStore} />
                <KPICard title="Total Revenue" value={formatCurrency(counterSales.totalAmount, true)} icon={FaRupeeSign} />
                <KPICard title="Cash Sales" value={formatCurrency(counterSales.byPayment?.Cash || 0, true)} icon={FaMoneyBillWave} color="green" />
                <KPICard title="Credit Sales" value={formatCurrency(counterSales.creditAmount || 0, true)} icon={FaCreditCard} color="red" />
                <KPICard title="Avg Order Value" value={formatCurrency(counterSales.totalOrders > 0 ? (counterSales.totalAmount / counterSales.totalOrders) : 0)} icon={FaCalculator} />
              </div>

              {/* Payment Breakdown */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Counter Sales by Payment Method</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {Object.entries(counterSales.byPayment || {}).map(([method, amount]) => (
                    <div key={method} className={`text-center p-3 rounded-lg border ${
                      method === 'Cash' ? 'bg-green-50 border-green-200' :
                      method === 'Credit' ? 'bg-red-50 border-red-200' :
                      'bg-blue-50 border-blue-200'
                    }`}>
                      <p className="text-lg font-bold">{formatCurrency(amount, true)}</p>
                      <p className="text-[10px] text-slate-600">{method}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Counter Sale Products */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> All Products (Counter Sales)</h3>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <input aria-label="Search counter-sale products" placeholder="Search SKU or product" value={productSearch} onChange={event => setProductSearch(event.target.value)} className="rounded border border-slate-200 px-2 py-1 text-xs" />
                  <select aria-label="Sort counter-sale products" value={productSort} onChange={event => setProductSort(event.target.value)} className="rounded border border-slate-200 px-2 py-1 text-xs">
                    <option value="quantity-desc">Quantity — High to Low</option>
                    <option value="quantity-asc">Quantity — Low to High</option>
                    <option value="value-desc">Revenue — High to Low</option>
                    <option value="value-asc">Revenue — Low to High</option>
                    <option value="name">Product Name</option>
                  </select>
                  <span className="text-xs text-slate-500">{counterProducts.length} of {(counterSales.topProducts || []).length} SKUs</span>
                  <button disabled={exporting} onClick={() => handleExport('counter-sales')} className="ml-auto rounded bg-indigo-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">Download SKU / Party Report</button>
                </div>
                <div className="overflow-x-auto max-h-[500px]">
                  <table className="w-full">
                    <thead className="sticky top-0 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">SKU</th>
                        <th className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Product</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Quantity</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Revenue</th>
                        <th className="p-2 text-right text-[11px] font-semibold text-slate-500">Party Report</th>
                      </tr>
                    </thead>
                    <tbody>
                      {counterProducts.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-xs text-slate-500">No matching products</td></tr>}
                      {counterProducts.map((p, i) => (
                        <tr key={p.id || i} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="text-[11px] p-2">{p.sku || '—'}</td>
                          <td className="text-[11px] font-bold p-2">{p.name}</td>
                          <td className="text-[11px] text-right p-2">{formatNumber(p.quantity)}</td>
                          <td className="text-[11px] text-right p-2 font-bold">{formatCurrency(p.value)}</td>
                          <td className="p-2 text-right"><button disabled={exporting} onClick={() => handleExport('counter-sales', p)} aria-label={`Download party report for ${p.sku || p.name}`} className="rounded border border-indigo-200 px-2 py-1 text-[11px] font-semibold text-indigo-700 disabled:opacity-50">Download</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <h3 className="mb-2 text-xs font-semibold text-slate-800">Day-wise Counter Sales</h3>
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50"><tr><th className="p-2 text-left">Date</th><th className="p-2 text-right">Orders</th><th className="p-2 text-right">Amount</th></tr></thead>
                    <tbody>
                      {(counterSales.byDate || []).map(day => <tr key={day.date} className="border-t border-slate-100"><td className="p-2">{day.date}</td><td className="p-2 text-right">{formatNumber(day.count)}</td><td className="p-2 text-right">{formatCurrency(day.amount)}</td></tr>)}
                      {!(counterSales.byDate || []).length && <tr><td colSpan={3} className="p-3 text-center text-slate-500">No counter-sale orders in this period</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Expenses Tab */}
          {activeTab === 'expenses' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard title="Total Expenses" value={formatCurrency(expenses.total, true)} icon={FaReceipt} />
                <KPICard title="Entries" value={expenses.count || 0} icon={FaListAlt} />
                <KPICard title="Categories" value={Object.keys(expenses.byCategory || {}).length} icon={FaFilter} />
                <KPICard title="Avg Daily" value={formatCurrency(expenses.total / 30)} icon={FaCalendarAlt} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Expense by Category */}
                <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                  <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Expenses by Category</h3>
                  <div className="space-y-2">
                    {Object.entries(expenses.byCategory || {})
                      .sort((a, b) => b[1] - a[1])
                      .map(([category, amount]) => (
                        <div key={category} className="flex justify-between items-center py-1 border-b border-slate-200">
                          <span className="text-[11px] font-bold">{category}</span>
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-slate-200 rounded">
                              <div 
                                className="h-2 bg-indigo-600 rounded" 
                                style={{ width: `${(amount / (expenses.total || 1)) * 100}%` }}
                              ></div>
                            </div>
                            <span className="text-[11px] font-bold">{formatCurrency(amount)}</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Expense Pie Chart */}
                <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                  <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Expense Distribution</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={Object.entries(expenses.byCategory || {}).map(([name, value]) => ({ name, value }))}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={70}
                        dataKey="value"
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        labelLine={false}
                      >
                        {Object.entries(expenses.byCategory || {}).map((_, index) => (
                          <Cell key={index} fill={['#000', '#333', '#555', '#777', '#999', '#bbb'][index % 6]} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                        formatter={(value) => [`₹${Number(value).toLocaleString()}`, '']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Cheques Tab */}
          {activeTab === 'cheques' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard 
                  title="Total Cheques" 
                  value={cheques.total?.count || 0} 
                  subtitle={formatCurrency(cheques.total?.amount, true)}
                  icon={FaMoneyCheck} 
                />
                <KPICard 
                  title="Pending" 
                  value={cheques.pending?.count || 0} 
                  subtitle={formatCurrency(cheques.pending?.amount, true)}
                  icon={FaClock} 
                />
                <KPICard 
                  title="Cleared" 
                  value={cheques.cleared?.count || 0} 
                  subtitle={formatCurrency(cheques.cleared?.amount, true)}
                  icon={FaCheckCircle} 
                  color="green"
                />
                <KPICard 
                  title="Bounced" 
                  value={cheques.bounced?.count || 0} 
                  subtitle={formatCurrency(cheques.bounced?.amount, true)}
                  icon={FaBan} 
                  color="red"
                  alert={(cheques.bounced?.count || 0) > 0}
                />
              </div>

              {/* Cheque Status Visual */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-3 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Cheque Status Overview</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-4 border-2 border-yellow-400 bg-yellow-50 rounded-lg">
                    <FaClock className="text-yellow-600 text-2xl mx-auto mb-2" />
                    <p className="text-2xl font-bold text-yellow-600">{cheques.pending?.count || 0}</p>
                    <p className="text-xs text-slate-600">Pending Cheques</p>
                    <p className="text-sm font-bold mt-1">{formatCurrency(cheques.pending?.amount)}</p>
                  </div>
                  <div className="text-center p-4 border-2 border-green-400 bg-green-50 rounded-lg">
                    <FaCheckCircle className="text-green-600 text-2xl mx-auto mb-2" />
                    <p className="text-2xl font-bold text-green-600">{cheques.cleared?.count || 0}</p>
                    <p className="text-xs text-slate-600">Cleared Cheques</p>
                    <p className="text-sm font-bold mt-1">{formatCurrency(cheques.cleared?.amount)}</p>
                  </div>
                  <div className="text-center p-4 border-2 border-red-400 bg-red-50 rounded-lg">
                    <FaBan className="text-red-600 text-2xl mx-auto mb-2" />
                    <p className="text-2xl font-bold text-red-600">{cheques.bounced?.count || 0}</p>
                    <p className="text-xs text-slate-600">Bounced Cheques</p>
                    <p className="text-sm font-bold mt-1">{formatCurrency(cheques.bounced?.amount)}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Credits Tab */}
          {activeTab === 'credits' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard 
                  title="Total Outstanding" 
                  value={formatCurrency(credits.totalOutstanding, true)} 
                  icon={FaCreditCard} 
                  alert={credits.totalOutstanding > 500000}
                />
                <KPICard title="Credit Accounts" value={credits.count || 0} icon={FaUsers} />
                <KPICard title="Retailers" value={credits.byType?.Retailer || 0} icon={FaStore} />
                <KPICard title="Wholesalers" value={credits.byType?.Wholesaler || 0} icon={FaWarehouse} />
              </div>

              {/* Top Outstanding Accounts */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Top Outstanding Accounts</h3>
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full">
                    <thead className="sticky top-0 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Customer</th>
                        <th className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Type</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Outstanding</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(credits.topOutstanding || []).slice(0, 20).map((c, i) => (
                        <tr key={i} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="text-[11px] font-bold p-2">{c.name}</td>
                          <td className="text-[10px] p-2 text-slate-600">{c.type}</td>
                          <td className="text-[11px] text-right p-2 font-bold text-red-600">{formatCurrency(c.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Drivers Tab */}
          {activeTab === 'drivers' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard title="Active Drivers" value={drivers.count || 0} icon={FaUserTie} />
                <KPICard title="Total Collected" value={formatCurrency(drivers.totalCollected, true)} icon={FaMoneyBillWave} />
                <KPICard title="Total Dispatches" value={drivers.totalDispatches || 0} icon={FaTruck} />
                <KPICard title="Avg per Driver" value={formatCurrency(drivers.count > 0 ? (drivers.totalCollected / drivers.count) : 0, true)} icon={FaCalculator} />
              </div>

              {/* Driver Performance Chart */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Driver Performance Comparison</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={(drivers.performance || []).slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" style={{ fontSize: '8px' }} />
                    <YAxis style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                      formatter={(value) => [`₹${Number(value).toLocaleString()}`, '']}
                    />
                    <Legend wrapperStyle={{ fontSize: '9px' }} />
                    <Bar dataKey="cash" fill="#22c55e" name="Cash" />
                    <Bar dataKey="cheque" fill="#3b82f6" name="Cheque" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Driver Performance Table */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Driver-wise Performance</h3>
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full">
                    <thead className="sticky top-0 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Driver</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Dispatches</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Cash</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Cheque</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(drivers.performance || []).map((d, i) => (
                        <tr key={i} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="text-[11px] font-bold p-2">{d.name}</td>
                          <td className="text-[11px] text-right p-2">{d.dispatches}</td>
                          <td className="text-[11px] text-right p-2 text-green-600">{formatCurrency(d.cash)}</td>
                          <td className="text-[11px] text-right p-2 text-blue-600">{formatCurrency(d.cheque)}</td>
                          <td className="text-[11px] text-right p-2 font-bold">{formatCurrency(d.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Products Tab */}
          {activeTab === 'products' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard title="Products Sold" value={products.count || 0} icon={FaBox} />
                <KPICard title="Total Revenue" value={formatCurrency(products.totalRevenue, true)} icon={FaRupeeSign} />
                <KPICard title="Total Quantity" value={formatNumber(products.totalQuantity)} icon={FaBoxes} />
                <KPICard title="Avg Price" value={formatCurrency(products.totalQuantity > 0 ? (products.totalRevenue / products.totalQuantity) : 0)} icon={FaCalculator} />
              </div>

              {/* Top Products Chart */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Top Products by Revenue</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={(products.topProducts || []).slice(0, 10)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                    <YAxis type="category" dataKey="name" style={{ fontSize: '8px' }} width={100} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                      formatter={(value) => [`₹${Number(value).toLocaleString()}`, 'Revenue']}
                    />
                    <Bar dataKey="revenue" fill="#000" name="Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Products Table */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                <h3 className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-200 pb-2"><span className="text-indigo-600 mr-1.5">■</span> Product-wise Sales</h3>
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full">
                    <thead className="sticky top-0 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Product</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Quantity</th>
                        <th className="text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider p-2 border-b">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(products.topProducts || []).slice(0, 30).map((p, i) => (
                        <tr key={i} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="text-[11px] font-bold p-2">{p.name}</td>
                          <td className="text-[11px] text-right p-2">{formatNumber(p.quantity)}</td>
                          <td className="text-[11px] text-right p-2 font-bold">{formatCurrency(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 text-center text-[10px] text-slate-500">
          Last updated: {analyticsData?.generatedAt ? new Date(analyticsData.generatedAt).toLocaleString() : 'N/A'}
        </div>
      </div>
    </div>
  );
};

export default BusinessAnalyticsNew;
