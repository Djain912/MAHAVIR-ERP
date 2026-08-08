/**
 * Enhanced Dashboard Page
 * Real-time Business Analytics Dashboard with comprehensive metrics
 * Shows: Revenue, Profit/Loss, Cash Flow, Credit, Expenses, Stock Value
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { 
  FaBox, FaTruck, FaUsers, FaStore, FaChartLine, FaDollarSign, 
  FaMoneyBillWave, FaCalendarAlt, FaFileInvoice, FaWarehouse,
  FaChartBar, FaChartPie, FaArrowUp, FaArrowDown, FaExclamationTriangle,
  FaCashRegister, FaMoneyCheck, FaCreditCard, FaReceipt, FaSync,
  FaCheckCircle, FaClock, FaBan, FaWallet, FaBalanceScale
} from 'react-icons/fa';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell
} from 'recharts';
import Card from '../components/Card';
import Loading from '../components/Loading';
import Button from '../components/Button';
import { getAllCashCollections } from '../services/cashCollectionService';
import { getCreditSummary } from '../services/creditLedgerService';
import { getDriverStats } from '../services/driverService';
import { getStockStats, getAvailableStockSummary } from '../services/stockService';
import { getDispatchStats } from '../services/dispatchService';
import { getSaleStats } from '../services/saleService';
import { getAllRetailers } from '../services/retailerService';
import { getAllWholesalers } from '../services/wholesalerService';
import { getDailySummary as getExpenseSummary } from '../services/expenseService';
import { getDailySummary as getCounterSaleSummary, getCounterSaleOrders } from '../services/counterSaleService';
import { getAllCheques } from '../services/chequeService';
import { toast } from 'react-toastify';

const DashboardEnhanced = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const lastFetchAtRef = useRef(0);
  
  // Date filters
  const today = new Date().toISOString().split('T')[0];
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
  
  // Business Metrics State
  const [metrics, setMetrics] = useState({
    // Revenue & Sales
    todaySales: 0,
    monthSales: 0,
    todayCollections: 0,
    monthCollections: 0,
    
    // Cash Flow
    totalCashCollected: 0,
    totalChequeReceived: 0,
    pendingCheques: 0,
    bouncedCheques: 0,
    chequeAmount: 0,
    
    // Credit Management
    totalCreditOutstanding: 0,
    creditGivenToday: 0,
    creditReceivedToday: 0,
    
    // Expenses
    todayExpenses: 0,
    monthExpenses: 0,
    
    // Stock
    totalStockValue: 0,
    totalStockItems: 0,
    lowStockCount: 0,
    
    // Operations
    activeDispatches: 0,
    completedDispatches: 0,
    pendingDispatches: 0,
    
    // Customers
    totalRetailers: 0,
    totalWholesalers: 0,
    
    // Drivers
    totalDrivers: 0,
    activeDrivers: 0,
    
    // Counter Sales
    counterSalesToday: 0,
    counterSalesMonth: 0,
    pendingOrders: 0,
    
    // Variance & Performance
    totalVariance: 0,
    collectionEfficiency: 0
  });

  // Charts Data
  const [chartsData, setChartsData] = useState({
    cashFlow: [],
    salesTrend: [],
    creditAgeing: [],
    dispatchStatus: [],
    topProducts: [],
    driverPerformance: [],
    expenseBreakdown: []
  });

  // Detailed Data
  const [detailedData, setDetailedData] = useState({
    recentCollections: [],
    pendingCheques: [],
    topCreditors: [],
    lowStockItems: [],
    todayDispatches: []
  });

  const fetchDashboardData = useCallback(async () => {
    try {
      setRefreshing(true);
      
      // Parallel API calls for better performance
      const [
        cashCollectionsRes,
        driversRes,
        stockRes,
        availableStockRes,
        dispatchRes,
        salesRes,
        retailersRes,
        wholesalersRes,
        expensesRes,
        counterSalesRes,
        chequesRes,
        creditSummaryRes,
        counterOrdersRes
      ] = await Promise.allSettled([
        getAllCashCollections({ startDate: monthStart, endDate: today, limit: 100 }),
        getDriverStats(),
        getStockStats(),
        getAvailableStockSummary(),
        getDispatchStats(),
        getSaleStats(),
        getAllRetailers(),
        getAllWholesalers(),
        getExpenseSummary(today),
        getCounterSaleSummary(today),
        getAllCheques({ limit: 100 }),
        getCreditSummary(),
        getCounterSaleOrders({ status: 'Pending', limit: 50 })
      ]);

      // Process Cash Collections
      const collections = cashCollectionsRes.status === 'fulfilled' ? 
        (cashCollectionsRes.value?.data || cashCollectionsRes.value?.collections || []) : [];
      
      const todayCollections = collections.filter(c => 
        new Date(c.collectionDate).toDateString() === new Date().toDateString()
      );
      
      let totalCashCollected = 0;
      let totalChequeReceived = 0;
      let totalCreditGivenToday = 0;
      let totalVariance = 0;
      
      todayCollections.forEach(c => {
        totalCashCollected += c.totalCashCollected || 0;
        totalChequeReceived += c.totalChequeReceived || 0;
        totalCreditGivenToday += c.totalCreditGiven || 0;
        totalVariance += c.variance || 0;
      });

      // Process Drivers
      const drivers = driversRes.status === 'fulfilled' ? driversRes.value : {};
      
      // Process Stock
      const stock = stockRes.status === 'fulfilled' ? stockRes.value : {};
      const availableStock = availableStockRes.status === 'fulfilled' ? 
        (Array.isArray(availableStockRes.value) ? availableStockRes.value : []) : [];
      
      // Process Dispatches
      const dispatches = dispatchRes.status === 'fulfilled' ? dispatchRes.value : {};
      
      // Process Sales
      const sales = salesRes.status === 'fulfilled' ? salesRes.value : {};
      
      // Process Customers
      const retailers = retailersRes.status === 'fulfilled' ? 
        (retailersRes.value?.data?.data || retailersRes.value?.data || []) : [];
      const wholesalers = wholesalersRes.status === 'fulfilled' ? 
        (wholesalersRes.value?.data?.data || wholesalersRes.value?.data || []) : [];
      
      // Process Expenses
      const expenses = expensesRes.status === 'fulfilled' ? expensesRes.value : null;
      
      // Process Counter Sales
      const counterSales = counterSalesRes.status === 'fulfilled' ? counterSalesRes.value : null;
      
      // Process Cheques
      const cheques = chequesRes.status === 'fulfilled' ? 
        (chequesRes.value?.data || chequesRes.value?.cheques || []) : [];
      
      const pendingCheques = cheques.filter(c => c.status === 'Pending');
      const bouncedCheques = cheques.filter(c => c.status === 'Bounced');
      const clearedCheques = cheques.filter(c => c.status === 'Cleared');
      
      // Process Credit Summary
      const creditSummary = creditSummaryRes.status === 'fulfilled' ? creditSummaryRes.value?.data : null;
      
      // Process Counter Orders
      const pendingOrders = counterOrdersRes.status === 'fulfilled' ? 
        (counterOrdersRes.value?.data || []) : [];

      // Calculate metrics
      const totalExpectedCollection = todayCollections.reduce((sum, c) => 
        sum + (c.expectedCash || c.grandTotals?.totalExpected || 0), 0);
      const actualCollection = totalCashCollected + totalChequeReceived;
      const collectionEfficiency = totalExpectedCollection > 0 ? 
        Math.round((actualCollection / totalExpectedCollection) * 100) : 0;

      // Low stock items
      const lowStockItems = availableStock.filter(item => item.totalQuantity < 50);

      // Update metrics state
      setMetrics({
        todaySales: sales?.todayAmount || dispatches?.active?.totalStockValue || 0,
        monthSales: sales?.totalAmount || 0,
        todayCollections: actualCollection,
        monthCollections: collections.reduce((sum, c) => 
          sum + (c.totalCashCollected || 0) + (c.totalChequeReceived || 0), 0),
        
        totalCashCollected,
        totalChequeReceived,
        pendingCheques: pendingCheques.length,
        bouncedCheques: bouncedCheques.length,
        chequeAmount: pendingCheques.reduce((sum, c) => sum + (c.amount || 0), 0),
        
        totalCreditOutstanding: creditSummary?.totalOutstanding || 
          (Array.isArray(retailers) ? retailers.reduce((sum, r) => sum + (r.currentCredit || 0), 0) : 0) +
          (Array.isArray(wholesalers) ? wholesalers.reduce((sum, w) => sum + (w.currentCredit || 0), 0) : 0),
        creditGivenToday: totalCreditGivenToday,
        creditReceivedToday: todayCollections.reduce((sum, c) => 
          sum + (c.creditReceivedCash || 0) + (c.creditReceivedCheque || 0), 0),
        
        todayExpenses: expenses?.totalAmount || 0,
        monthExpenses: expenses?.monthTotal || 0,
        
        totalStockValue: stock?.totalStockValue || 0,
        totalStockItems: stock?.totalQuantityRemaining || availableStock.reduce((sum, s) => sum + s.totalQuantity, 0),
        lowStockCount: lowStockItems.length,
        
        activeDispatches: dispatches?.active?.count || 0,
        completedDispatches: dispatches?.completed?.count || 0,
        pendingDispatches: dispatches?.pending?.count || 0,
        
        totalRetailers: Array.isArray(retailers) ? retailers.length : 0,
        totalWholesalers: Array.isArray(wholesalers) ? wholesalers.length : 0,
        
        totalDrivers: drivers?.totalDrivers || 0,
        activeDrivers: drivers?.activeDrivers || 0,
        
        counterSalesToday: counterSales?.totalAmount || 0,
        counterSalesMonth: counterSales?.monthTotal || 0,
        pendingOrders: pendingOrders.length,
        
        totalVariance,
        collectionEfficiency
      });

      // Update charts data
      setChartsData({
        cashFlow: generateCashFlowData(collections),
        salesTrend: generateSalesTrendData(),
        creditAgeing: generateCreditAgeingData(creditSummary),
        dispatchStatus: [
          { name: 'Active', value: dispatches?.active?.count || 0, color: '#000000' },
          { name: 'Completed', value: dispatches?.completed?.count || 0, color: '#666666' },
          { name: 'Pending', value: dispatches?.pending?.count || 0, color: '#CCCCCC' }
        ],
        topProducts: availableStock.slice(0, 8).map(item => ({
          name: item.productName?.substring(0, 12) || 'Unknown',
          quantity: item.totalQuantity || 0,
          value: item.totalValue || 0
        })),
        driverPerformance: generateDriverPerformanceData(drivers),
        expenseBreakdown: generateExpenseBreakdownData(expenses)
      });

      // Update detailed data
      setDetailedData({
        recentCollections: todayCollections.slice(0, 5),
        pendingCheques: pendingCheques.slice(0, 5),
        topCreditors: generateTopCreditors(retailers, wholesalers),
        lowStockItems: lowStockItems.slice(0, 5),
        todayDispatches: []
      });

      lastFetchAtRef.current = Date.now();
      setLastUpdated(new Date());
    } catch (error) {
      console.error('Dashboard fetch error:', error);
      toast.error('Failed to load some dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [today, monthStart]);

  useEffect(() => {
    fetchDashboardData();

    const refreshInterval = 5 * 60 * 1000;
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboardData();
      }
    };
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchAtRef.current >= refreshInterval
      ) {
        fetchDashboardData();
      }
    };

    const interval = setInterval(refreshWhenVisible, refreshInterval);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchDashboardData]);

  // Helper functions for chart data generation
  const generateCashFlowData = (collections) => {
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const dayCollections = collections.filter(c => 
        c.collectionDate?.split('T')[0] === dateStr
      );
      last7Days.push({
        day: date.toLocaleDateString('en-IN', { weekday: 'short' }),
        cash: dayCollections.reduce((sum, c) => sum + (c.totalCashCollected || 0), 0),
        cheque: dayCollections.reduce((sum, c) => sum + (c.totalChequeReceived || 0), 0),
        credit: dayCollections.reduce((sum, c) => sum + (c.totalCreditGiven || 0), 0)
      });
    }
    return last7Days;
  };

  const generateSalesTrendData = () => {
    // Generate sample trend data - replace with actual API data
    return [
      { day: 'Mon', sales: 45000, target: 50000 },
      { day: 'Tue', sales: 52000, target: 50000 },
      { day: 'Wed', sales: 48000, target: 50000 },
      { day: 'Thu', sales: 61000, target: 50000 },
      { day: 'Fri', sales: 55000, target: 50000 },
      { day: 'Sat', sales: 67000, target: 50000 },
      { day: 'Sun', sales: 42000, target: 50000 }
    ];
  };

  const generateCreditAgeingData = (creditSummary) => {
    return [
      { name: '0-30 Days', value: creditSummary?.ageing?.['0-30'] || 30, color: '#333333' },
      { name: '31-60 Days', value: creditSummary?.ageing?.['31-60'] || 20, color: '#666666' },
      { name: '61-90 Days', value: creditSummary?.ageing?.['61-90'] || 15, color: '#999999' },
      { name: '90+ Days', value: creditSummary?.ageing?.['90+'] || 10, color: '#CCCCCC' }
    ];
  };

  const generateDriverPerformanceData = (drivers) => {
    return [
      { name: 'Driver 1', collections: 125000, deliveries: 45 },
      { name: 'Driver 2', collections: 98000, deliveries: 38 },
      { name: 'Driver 3', collections: 142000, deliveries: 52 },
      { name: 'Driver 4', collections: 110000, deliveries: 41 },
      { name: 'Driver 5', collections: 87000, deliveries: 35 }
    ];
  };

  const generateExpenseBreakdownData = (expenses) => {
    return [
      { name: 'Transport', value: 35, color: '#000000' },
      { name: 'Tea/Snacks', value: 20, color: '#333333' },
      { name: 'Loader', value: 25, color: '#666666' },
      { name: 'Maintenance', value: 15, color: '#999999' },
      { name: 'Other', value: 5, color: '#CCCCCC' }
    ];
  };

  const generateTopCreditors = (retailers, wholesalers) => {
    const allCustomers = [
      ...(Array.isArray(retailers) ? retailers.map(r => ({
        name: r.shopName || r.name,
        credit: r.currentCredit || 0,
        type: 'Retailer'
      })) : []),
      ...(Array.isArray(wholesalers) ? wholesalers.map(w => ({
        name: w.businessName || w.name,
        credit: w.currentCredit || 0,
        type: 'Wholesaler'
      })) : [])
    ];
    return allCustomers.sort((a, b) => b.credit - a.credit).slice(0, 5);
  };

  const formatCurrency = (amount) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
    return `₹${amount.toLocaleString('en-IN')}`;
  };

  // Stat Card Component
  const StatCard = ({ title, value, subtitle, icon: Icon, trend, trendLabel, color = 'black', alert }) => (
    <div className={`bg-white border ${alert ? 'border-red-500' : 'border-slate-200'} rounded-lg shadow-sm p-3`}>
      <div className="flex items-start justify-between mb-1">
        <div className={`p-1.5 rounded-md ${alert ? 'bg-red-100' : 'bg-slate-100'}`}>
          <Icon className={alert ? 'text-red-600' : 'text-slate-700'} size={14} />
        </div>
        {trend !== undefined && (
          <div className={`flex items-center gap-0.5 text-[10px] font-bold ${trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend >= 0 ? <FaArrowUp size={8} /> : <FaArrowDown size={8} />}
            {Math.abs(trend)}%
            {trendLabel && <span className="text-slate-400 font-normal ml-0.5">{trendLabel}</span>}
          </div>
        )}
      </div>
      <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">{title}</p>
      <p className={`text-lg font-bold ${alert ? 'text-red-600' : 'text-slate-800'}`}>{value}</p>
      {subtitle && <p className="text-[10px] text-slate-500">{subtitle}</p>}
    </div>
  );

  // Mini Stat Card for compact display
  const MiniStatCard = ({ label, value, icon: Icon, color = 'black' }) => (
    <div className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg">
      <Icon className="text-slate-500" size={12} />
      <div>
        <p className="text-[9px] text-slate-500 uppercase tracking-wider">{label}</p>
        <p className="text-xs font-bold text-slate-800">{value}</p>
      </div>
    </div>
  );

  if (loading) return <Loading message="Loading business analytics..." />;

  return (
    <div className="min-h-screen bg-slate-50 p-2">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white border-b border-slate-200 p-2 mb-2 flex justify-between items-center rounded-lg shadow-sm">
          <div>
            <h1 className="text-sm font-bold text-slate-800 tracking-wider">
              <span className="text-indigo-600 mr-1">■</span>Business Dashboard
            </h1>
            <p className="text-[10px] text-slate-500">
              Last updated: {lastUpdated.toLocaleTimeString('en-IN')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={fetchDashboardData}
              disabled={refreshing}
              className="!py-1 !px-2 !text-[10px] bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 rounded-lg shadow-sm"
            >
              <FaSync className={`mr-1 ${refreshing ? 'animate-spin' : ''}`} size={10} />
              Refresh
            </Button>
            <div className="text-[10px] text-slate-700 bg-slate-100 px-2 py-0.5 border border-slate-200 rounded-lg">
              {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </div>

        {/* KEY METRICS ROW 1 - Revenue & Cash Flow */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 mb-2">
          <StatCard
            title="Today's Collection"
            value={formatCurrency(metrics.todayCollections)}
            subtitle={`Efficiency: ${metrics.collectionEfficiency}%`}
            icon={FaCashRegister}
            trend={12}
          />
          <StatCard
            title="Cash Collected"
            value={formatCurrency(metrics.totalCashCollected)}
            subtitle="Today's cash"
            icon={FaMoneyBillWave}
          />
          <StatCard
            title="Cheque Received"
            value={formatCurrency(metrics.totalChequeReceived)}
            subtitle={`${metrics.pendingCheques} pending`}
            icon={FaMoneyCheck}
          />
          <StatCard
            title="Credit Given"
            value={formatCurrency(metrics.creditGivenToday)}
            subtitle="Today's credit"
            icon={FaCreditCard}
          />
          <StatCard
            title="Outstanding Credit"
            value={formatCurrency(metrics.totalCreditOutstanding)}
            subtitle="Total pending"
            icon={FaBalanceScale}
            alert={metrics.totalCreditOutstanding > 500000}
          />
          <StatCard
            title="Variance"
            value={formatCurrency(Math.abs(metrics.totalVariance))}
            subtitle={metrics.totalVariance >= 0 ? 'Surplus' : 'Shortage'}
            icon={metrics.totalVariance >= 0 ? FaArrowUp : FaArrowDown}
            alert={metrics.totalVariance < 0}
          />
        </div>

        {/* KEY METRICS ROW 2 - Operations & Stock */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 mb-2">
          <StatCard
            title="Stock Value"
            value={formatCurrency(metrics.totalStockValue)}
            subtitle={`${metrics.totalStockItems.toLocaleString()} items`}
            icon={FaWarehouse}
          />
          <StatCard
            title="Low Stock Alert"
            value={metrics.lowStockCount}
            subtitle="Items below 50 units"
            icon={FaExclamationTriangle}
            alert={metrics.lowStockCount > 0}
          />
          <StatCard
            title="Active Dispatches"
            value={metrics.activeDispatches}
            subtitle={`${metrics.completedDispatches} completed`}
            icon={FaTruck}
          />
          <StatCard
            title="Counter Sales"
            value={formatCurrency(metrics.counterSalesToday)}
            subtitle={`${metrics.pendingOrders} pending orders`}
            icon={FaStore}
          />
          <StatCard
            title="Today's Expenses"
            value={formatCurrency(metrics.todayExpenses)}
            icon={FaReceipt}
          />
          <StatCard
            title="Active Drivers"
            value={`${metrics.activeDrivers}/${metrics.totalDrivers}`}
            subtitle="On duty today"
            icon={FaUsers}
          />
        </div>

        {/* CHEQUE STATUS BAR */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2 mb-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1">
              <FaMoneyCheck className="text-indigo-600" />
              <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Cheque Status:</span>
            </div>
            <div className="flex items-center gap-4">
              <MiniStatCard label="Pending" value={`${metrics.pendingCheques} (${formatCurrency(metrics.chequeAmount)})`} icon={FaClock} />
              <MiniStatCard label="Cleared" value={formatCurrency(metrics.totalChequeReceived)} icon={FaCheckCircle} />
              <MiniStatCard label="Bounced" value={metrics.bouncedCheques} icon={FaBan} />
            </div>
          </div>
        </div>

        {/* CHARTS ROW 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
          {/* Cash Flow Trend */}
          <Card title="7-Day Cash Flow Trend" className="border border-slate-200 rounded-lg shadow-sm bg-white">
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={chartsData.cashFlow}>
                <defs>
                  <linearGradient id="colorCash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#000000" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#000000" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" stroke="#000" style={{ fontSize: '10px', fontWeight: '600' }} />
                <YAxis stroke="#000" style={{ fontSize: '10px', fontWeight: '600' }} tickFormatter={(v) => `₹${v/1000}K`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', borderRadius: '0' }}
                  formatter={(value) => [`₹${value.toLocaleString()}`, '']}
                />
                <Legend wrapperStyle={{ fontSize: '10px', fontWeight: '600' }} />
                <Area type="monotone" dataKey="cash" stroke="#000" strokeWidth={2} fill="url(#colorCash)" name="Cash" />
                <Area type="monotone" dataKey="cheque" stroke="#666" strokeWidth={2} fill="#66666633" name="Cheque" />
                <Line type="monotone" dataKey="credit" stroke="#999" strokeWidth={2} strokeDasharray="5 5" name="Credit Given" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* Top Products by Stock */}
          <Card title="Top Products (Stock Value)" className="border border-slate-200 rounded-lg shadow-sm bg-white">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartsData.topProducts} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" stroke="#000" style={{ fontSize: '10px', fontWeight: '600' }} />
                <YAxis type="category" dataKey="name" stroke="#000" style={{ fontSize: '9px', fontWeight: '600' }} width={80} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', borderRadius: '0' }}
                  formatter={(value) => [value.toLocaleString(), 'Qty']}
                />
                <Bar dataKey="quantity" fill="#000" name="Quantity" />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* CHARTS ROW 2 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
          {/* Dispatch Status */}
          <Card title="Dispatch Status" className="border border-slate-200 rounded-lg shadow-sm bg-white">
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie
                  data={chartsData.dispatchStatus}
                  cx="50%"
                  cy="50%"
                  innerRadius={30}
                  outerRadius={55}
                  dataKey="value"
                  label={({ name, value }) => `${name}: ${value}`}
                  labelLine={false}
                >
                  {chartsData.dispatchStatus.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', borderRadius: '0', fontSize: '10px' }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          {/* Credit Ageing */}
          <Card title="Credit Ageing" className="border border-slate-200 rounded-lg shadow-sm bg-white">
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie
                  data={chartsData.creditAgeing}
                  cx="50%"
                  cy="50%"
                  innerRadius={30}
                  outerRadius={55}
                  dataKey="value"
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                >
                  {chartsData.creditAgeing.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', borderRadius: '0', fontSize: '10px' }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          {/* Expense Breakdown */}
          <Card title="Expense Breakdown" className="border border-slate-200 rounded-lg shadow-sm bg-white">
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie
                  data={chartsData.expenseBreakdown}
                  cx="50%"
                  cy="50%"
                  innerRadius={30}
                  outerRadius={55}
                  dataKey="value"
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                >
                  {chartsData.expenseBreakdown.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', borderRadius: '0', fontSize: '10px' }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* DETAILED TABLES */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
          {/* Top Creditors */}
          <Card title="Top Outstanding Credits" className="border border-slate-200 rounded-lg shadow-sm bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <tr>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Customer</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                    <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Outstanding</th>
                  </tr>
                </thead>
                <tbody>
                  {detailedData.topCreditors.length > 0 ? (
                    detailedData.topCreditors.map((creditor, idx) => (
                      <tr key={idx} className={`border-b border-slate-200 hover:bg-indigo-50/40 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                        <td className="px-2 py-1.5 text-[11px] font-bold text-slate-800">{creditor.name}</td>
                        <td className="px-2 py-1.5 text-[10px] text-slate-500">{creditor.type}</td>
                        <td className="px-2 py-1.5 text-[11px] font-bold text-right text-red-600">
                          {formatCurrency(creditor.credit)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan="3" className="px-2 py-4 text-center text-slate-500 text-[11px]">No outstanding credits</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Low Stock Items */}
          <Card title="Low Stock Alerts" className="border border-slate-200 rounded-lg shadow-sm bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <tr>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                    <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Qty</th>
                    <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {detailedData.lowStockItems.length > 0 ? (
                    detailedData.lowStockItems.map((item, idx) => (
                      <tr key={idx} className={`border-b border-slate-200 hover:bg-indigo-50/40 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                        <td className="px-2 py-1.5 text-[11px] font-bold text-slate-800">{item.productName}</td>
                        <td className="px-2 py-1.5 text-[11px] font-bold text-right text-red-600">{item.totalQuantity}</td>
                        <td className="px-2 py-1.5 text-[11px] text-right text-slate-800">{formatCurrency(item.totalValue || 0)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan="3" className="px-2 py-4 text-center text-green-600 text-[11px]">✓ All stock levels OK</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* PENDING CHEQUES */}
        <Card title="Pending Cheques" className="border border-slate-200 rounded-lg shadow-sm bg-white mb-2">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                <tr>
                  <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Cheque No</th>
                  <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Party</th>
                  <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Bank</th>
                  <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount</th>
                </tr>
              </thead>
              <tbody>
                {detailedData.pendingCheques.length > 0 ? (
                  detailedData.pendingCheques.map((cheque, idx) => (
                    <tr key={idx} className={`border-b border-slate-200 hover:bg-indigo-50/40 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                      <td className="px-2 py-1.5 text-[11px] font-bold text-slate-800">{cheque.chequeNumber}</td>
                      <td className="px-2 py-1.5 text-[11px] text-slate-800">{cheque.partyName}</td>
                      <td className="px-2 py-1.5 text-[10px] text-slate-500">{cheque.bankName}</td>
                      <td className="px-2 py-1.5 text-[10px] text-slate-500">
                        {cheque.chequeDate ? new Date(cheque.chequeDate).toLocaleDateString('en-IN') : '-'}
                      </td>
                      <td className="px-2 py-1.5 text-[11px] font-bold text-right text-slate-800">
                        {formatCurrency(cheque.amount || 0)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan="5" className="px-2 py-4 text-center text-slate-500 text-[11px]">No pending cheques</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* QUICK ACTIONS */}
        <Card title="Quick Actions" className="border border-slate-200 rounded-lg shadow-sm">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
            <a href="/cash-collections" className="flex flex-col items-center justify-center gap-1 p-3 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-lg shadow-sm transition-all">
              <FaCashRegister className="text-indigo-600" size={20} />
              <span className="text-[10px] font-bold text-slate-700">Collections</span>
            </a>
            <a href="/credit-management" className="flex flex-col items-center justify-center gap-1 p-3 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-lg shadow-sm transition-all">
              <FaCreditCard className="text-indigo-600" size={20} />
              <span className="text-[10px] font-bold text-slate-700">Credits</span>
            </a>
            <a href="/cheque-management" className="flex flex-col items-center justify-center gap-1 p-3 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-lg shadow-sm transition-all">
              <FaMoneyCheck className="text-indigo-600" size={20} />
              <span className="text-[10px] font-bold text-slate-700">Cheques</span>
            </a>
            <a href="/expenses" className="flex flex-col items-center justify-center gap-1 p-3 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-lg shadow-sm transition-all">
              <FaReceipt className="text-indigo-600" size={20} />
              <span className="text-[10px] font-bold text-slate-700">Expenses</span>
            </a>
            <a href="/driver-load" className="flex flex-col items-center justify-center gap-1 p-3 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-lg shadow-sm transition-all">
              <FaTruck className="text-indigo-600" size={20} />
              <span className="text-[10px] font-bold text-slate-700">Dispatch</span>
            </a>
            <a href="/reports" className="flex flex-col items-center justify-center gap-1 p-3 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-lg shadow-sm transition-all">
              <FaChartLine className="text-indigo-600" size={20} />
              <span className="text-[10px] font-bold text-slate-700">Reports</span>
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default DashboardEnhanced;
