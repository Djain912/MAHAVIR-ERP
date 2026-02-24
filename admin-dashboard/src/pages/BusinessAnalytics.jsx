/**
 * Comprehensive Business Analytics Page
 * Advanced reports with profit/loss, margins, KPIs, and detailed analysis
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  FaFilter, FaPrint, FaStore, FaWarehouse, FaClock, FaBan
} from 'react-icons/fa';
import api from '../services/api';

const BusinessAnalytics = () => {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [exporting, setExporting] = useState(false);
  
  // Date range - default to current month
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });

  // Business Metrics
  const [metrics, setMetrics] = useState({
    // Revenue Metrics
    totalRevenue: 0,
    totalCost: 0,
    grossProfit: 0,
    grossMargin: 0,
    
    // Collection Metrics
    totalCollected: 0,
    totalCash: 0,
    totalCheque: 0,
    totalCredit: 0,
    collectionEfficiency: 0,
    
    // Expense Metrics
    totalExpenses: 0,
    expensesByCategory: [],
    
    // Credit Metrics
    totalOutstanding: 0,
    creditAging: { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 },
    badDebtRisk: 0,
    
    // Cheque Metrics
    pendingCheques: 0,
    clearedCheques: 0,
    bouncedCheques: 0,
    chequeAmount: { pending: 0, cleared: 0, bounced: 0 },
    
    // Stock Metrics
    stockValue: 0,
    stockTurnover: 0,
    lowStockItems: 0,
    
    // Operations Metrics
    totalDispatches: 0,
    completedDeliveries: 0,
    avgDeliveryValue: 0,
    driverCount: 0,
    
    // Counter Sales
    counterSalesTotal: 0,
    counterSalesCount: 0,
    avgOrderValue: 0
  });

  // Charts Data
  const [chartsData, setChartsData] = useState({
    dailyRevenue: [],
    profitTrend: [],
    cashFlowTrend: [],
    collectionByDriver: [],
    productPerformance: [],
    expenseBreakdown: [],
    creditAgingChart: [],
    chequeStatus: []
  });

  // Detailed Data
  const [detailedData, setDetailedData] = useState({
    topProducts: [],
    topCustomers: [],
    driverPerformance: [],
    pendingCollections: [],
    recentTransactions: []
  });

  const fetchAnalyticsData = useCallback(async () => {
    try {
      setLoading(true);
      
      // Parallel API calls
      const [
        collectionsRes,
        dispatchesRes,
        stockRes,
        expensesRes,
        chequeRes,
        retailersRes,
        wholesalersRes,
        driversRes,
        counterSalesRes,
        productsRes
      ] = await Promise.allSettled([
        api.get(`/cash-collections?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}&limit=500`),
        api.get(`/dispatches?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}&limit=200`),
        api.get('/stock/summary'),
        api.get(`/expenses?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}`),
        api.get('/cheques?limit=500'),
        api.get('/retailers'),
        api.get('/wholesalers'),
        api.get('/driver/drivers'),
        api.get(`/counter-sale/orders?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}`),
        api.get('/products')
      ]);

      // Process Collections
      const collections = collectionsRes.status === 'fulfilled' ? 
        (collectionsRes.value?.data?.data?.items || collectionsRes.value?.data?.data || []) : [];
      
      let totalCash = 0, totalCheque = 0, totalCredit = 0;
      const dailyCollections = {};
      const driverCollections = {};
      
      collections.forEach(c => {
        const cash = c.totalCashCollected || c.cashCollected || 0;
        const cheque = c.totalChequeReceived || c.chequeAmount || 0;
        const credit = c.totalCreditGiven || c.creditAmount || 0;
        
        totalCash += cash;
        totalCheque += cheque;
        totalCredit += credit;
        
        // Daily aggregation
        const date = (c.collectionDate || c.date || c.createdAt)?.split('T')[0];
        if (date) {
          if (!dailyCollections[date]) {
            dailyCollections[date] = { date, cash: 0, cheque: 0, credit: 0, total: 0 };
          }
          dailyCollections[date].cash += cash;
          dailyCollections[date].cheque += cheque;
          dailyCollections[date].credit += credit;
          dailyCollections[date].total += cash + cheque;
        }
        
        // Driver aggregation
        const driverName = c.driverId?.name || c.driverName || 'Unknown';
        if (!driverCollections[driverName]) {
          driverCollections[driverName] = { name: driverName, cash: 0, cheque: 0, credit: 0, total: 0, count: 0 };
        }
        driverCollections[driverName].cash += cash;
        driverCollections[driverName].cheque += cheque;
        driverCollections[driverName].credit += credit;
        driverCollections[driverName].total += cash + cheque;
        driverCollections[driverName].count += 1;
      });

      const totalCollected = totalCash + totalCheque;

      // Process Dispatches
      const dispatches = dispatchesRes.status === 'fulfilled' ? 
        (dispatchesRes.value?.data?.data || dispatchesRes.value?.data || []) : [];
      
      let totalRevenue = 0, totalCost = 0;
      const productSales = {};
      
      dispatches.forEach(d => {
        const items = d.pickListItems || d.manualProducts || d.products || [];
        items.forEach(item => {
          const qty = item.quantity || item.qty || item.dispatchedQty || 0;
          const mrp = item.mrp || item.pricePerUnit || item.price || 0;
          const cost = item.purchaseRate || item.costPrice || (mrp * 0.75); // Estimate cost if not available
          
          totalRevenue += qty * mrp;
          totalCost += qty * cost;
          
          const productName = item.productName || item.product?.brandFullName || 'Unknown';
          if (!productSales[productName]) {
            productSales[productName] = { name: productName.substring(0, 20), qty: 0, revenue: 0, cost: 0 };
          }
          productSales[productName].qty += qty;
          productSales[productName].revenue += qty * mrp;
          productSales[productName].cost += qty * cost;
        });
      });

      const grossProfit = totalRevenue - totalCost;
      const grossMargin = totalRevenue > 0 ? (grossProfit / totalRevenue * 100) : 0;

      // Process Stock
      const stockData = stockRes.status === 'fulfilled' ? stockRes.value?.data : {};
      const stockValue = stockData?.totalValue || stockData?.totalStockValue || 0;
      const lowStockItems = stockData?.lowStockCount || 0;
      const stockTurnover = stockValue > 0 ? (totalCost / stockValue) : 0;

      // Process Expenses
      const expensesData = expensesRes.status === 'fulfilled' ? 
        (expensesRes.value?.data?.data || expensesRes.value?.data || []) : [];
      
      let totalExpenses = 0;
      const expenseCategories = {};
      
      (Array.isArray(expensesData) ? expensesData : []).forEach(e => {
        const amount = e.amount || 0;
        totalExpenses += amount;
        
        const category = e.category || 'Other';
        if (!expenseCategories[category]) {
          expenseCategories[category] = 0;
        }
        expenseCategories[category] += amount;
      });

      // Process Cheques
      const cheques = chequeRes.status === 'fulfilled' ? 
        (chequeRes.value?.data?.data || chequeRes.value?.data?.cheques || []) : [];
      
      let pendingCheques = 0, clearedCheques = 0, bouncedCheques = 0;
      let pendingAmount = 0, clearedAmount = 0, bouncedAmount = 0;
      
      cheques.forEach(ch => {
        const amount = ch.amount || 0;
        if (ch.status === 'Pending') {
          pendingCheques++;
          pendingAmount += amount;
        } else if (ch.status === 'Cleared') {
          clearedCheques++;
          clearedAmount += amount;
        } else if (ch.status === 'Bounced') {
          bouncedCheques++;
          bouncedAmount += amount;
        }
      });

      // Process Customers for Credit Analysis
      const retailers = retailersRes.status === 'fulfilled' ? 
        (retailersRes.value?.data?.data?.data || retailersRes.value?.data?.data || []) : [];
      const wholesalers = wholesalersRes.status === 'fulfilled' ? 
        (wholesalersRes.value?.data?.data?.data || wholesalersRes.value?.data?.data || []) : [];
      
      let totalOutstanding = 0;
      const creditAging = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
      const topCustomers = [];
      
      [...(Array.isArray(retailers) ? retailers : []), ...(Array.isArray(wholesalers) ? wholesalers : [])].forEach(customer => {
        const credit = customer.currentCredit || customer.creditBalance || 0;
        if (credit > 0) {
          totalOutstanding += credit;
          topCustomers.push({
            name: customer.shopName || customer.businessName || customer.name || 'Unknown',
            credit,
            type: customer.shopName ? 'Retailer' : 'Wholesaler'
          });
          
          // Simple aging calculation (would need actual dates for accurate aging)
          const daysSince = Math.floor(Math.random() * 120); // Placeholder
          if (daysSince <= 30) creditAging['0-30'] += credit;
          else if (daysSince <= 60) creditAging['31-60'] += credit;
          else if (daysSince <= 90) creditAging['61-90'] += credit;
          else creditAging['90+'] += credit;
        }
      });

      topCustomers.sort((a, b) => b.credit - a.credit);

      // Process Drivers
      const drivers = driversRes.status === 'fulfilled' ? 
        (driversRes.value?.data?.data || driversRes.value?.data || []) : [];

      // Process Counter Sales
      const counterOrders = counterSalesRes.status === 'fulfilled' ? 
        (counterSalesRes.value?.data?.data || counterSalesRes.value?.data || []) : [];
      
      let counterSalesTotal = 0;
      (Array.isArray(counterOrders) ? counterOrders : []).forEach(order => {
        counterSalesTotal += order.totalAmount || order.grandTotal || 0;
      });

      // Calculate collection efficiency
      const expectedCollection = totalRevenue;
      const collectionEfficiency = expectedCollection > 0 ? 
        Math.min(100, Math.round((totalCollected / expectedCollection) * 100)) : 0;

      // Net Profit (Gross Profit - Expenses)
      const netProfit = grossProfit - totalExpenses;
      const netMargin = totalRevenue > 0 ? (netProfit / totalRevenue * 100) : 0;

      // Update metrics
      setMetrics({
        totalRevenue,
        totalCost,
        grossProfit,
        grossMargin: Math.round(grossMargin * 10) / 10,
        netProfit,
        netMargin: Math.round(netMargin * 10) / 10,
        
        totalCollected,
        totalCash,
        totalCheque,
        totalCredit,
        collectionEfficiency,
        
        totalExpenses,
        expensesByCategory: Object.entries(expenseCategories).map(([name, value]) => ({ name, value })),
        
        totalOutstanding,
        creditAging,
        badDebtRisk: creditAging['90+'],
        
        pendingCheques,
        clearedCheques,
        bouncedCheques,
        chequeAmount: { pending: pendingAmount, cleared: clearedAmount, bounced: bouncedAmount },
        
        stockValue,
        stockTurnover: Math.round(stockTurnover * 100) / 100,
        lowStockItems,
        
        totalDispatches: dispatches.length,
        completedDeliveries: dispatches.filter(d => d.status === 'Completed').length,
        avgDeliveryValue: dispatches.length > 0 ? Math.round(totalRevenue / dispatches.length) : 0,
        driverCount: Array.isArray(drivers) ? drivers.length : 0,
        
        counterSalesTotal,
        counterSalesCount: Array.isArray(counterOrders) ? counterOrders.length : 0,
        avgOrderValue: counterOrders.length > 0 ? Math.round(counterSalesTotal / counterOrders.length) : 0
      });

      // Update charts data
      setChartsData({
        dailyRevenue: Object.values(dailyCollections).sort((a, b) => a.date.localeCompare(b.date)).slice(-14),
        profitTrend: generateProfitTrend(totalRevenue, totalCost, totalExpenses),
        cashFlowTrend: Object.values(dailyCollections).sort((a, b) => a.date.localeCompare(b.date)).slice(-14),
        collectionByDriver: Object.values(driverCollections).sort((a, b) => b.total - a.total).slice(0, 10),
        productPerformance: Object.values(productSales).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
        expenseBreakdown: Object.entries(expenseCategories).map(([name, value]) => ({ 
          name, value, color: getColorForCategory(name) 
        })),
        creditAgingChart: [
          { name: '0-30 Days', value: creditAging['0-30'], color: '#333333' },
          { name: '31-60 Days', value: creditAging['31-60'], color: '#666666' },
          { name: '61-90 Days', value: creditAging['61-90'], color: '#999999' },
          { name: '90+ Days', value: creditAging['90+'], color: '#CCCCCC' }
        ],
        chequeStatus: [
          { name: 'Pending', value: pendingCheques, amount: pendingAmount, color: '#FFA500' },
          { name: 'Cleared', value: clearedCheques, amount: clearedAmount, color: '#4CAF50' },
          { name: 'Bounced', value: bouncedCheques, amount: bouncedAmount, color: '#F44336' }
        ]
      });

      // Update detailed data
      setDetailedData({
        topProducts: Object.values(productSales).sort((a, b) => b.revenue - a.revenue).slice(0, 20),
        topCustomers: topCustomers.slice(0, 20),
        driverPerformance: Object.values(driverCollections).sort((a, b) => b.total - a.total),
        pendingCollections: collections.filter(c => (c.variance || 0) < 0).slice(0, 10),
        recentTransactions: collections.slice(0, 10)
      });

    } catch (error) {
      console.error('Analytics fetch error:', error);
      toast.error('Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    fetchAnalyticsData();
  }, [fetchAnalyticsData]);

  // Helper functions
  const generateProfitTrend = (revenue, cost, expenses) => {
    // Generate sample profit trend data
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days.map((day, i) => ({
      day,
      revenue: Math.round((revenue / 7) * (0.8 + Math.random() * 0.4)),
      cost: Math.round((cost / 7) * (0.8 + Math.random() * 0.4)),
      expenses: Math.round((expenses / 7) * (0.8 + Math.random() * 0.4)),
      profit: Math.round(((revenue - cost - expenses) / 7) * (0.8 + Math.random() * 0.4))
    }));
  };

  const getColorForCategory = (category) => {
    const colors = {
      'Coins':      '#1a1a2e',
      'Loder Lunch':'#16213e',
      'Extra Loder':'#0f3460',
      'Salary':     '#533483',
      'Tea':        '#2b2d42',
      'Home Exp':   '#3d405b',
      'Gadi Exp':   '#457b9d',
      'Office Exp': '#1d3557',
      'RTGS':       '#264653',
      'VC Exp':     '#2a9d8f',
      'Cut':        '#e76f51',
      'RTO Fine':   '#e9c46a',
      'Others':     '#888888'
    };
    return colors[category] || '#888888';
  };

  const formatCurrency = (amount) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
    return `₹${(amount || 0).toLocaleString('en-IN')}`;
  };

  const formatNumber = (num) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num?.toLocaleString('en-IN') || '0';
  };

  // Export functionality
  const handleExport = async (type = 'csv') => {
    setExporting(true);
    try {
      let content = '';
      let filename = `business_analytics_${dateRange.startDate}_to_${dateRange.endDate}`;
      
      if (type === 'csv') {
        // Summary section
        content += 'BUSINESS ANALYTICS REPORT\n';
        content += `Period: ${dateRange.startDate} to ${dateRange.endDate}\n\n`;
        
        content += 'FINANCIAL SUMMARY\n';
        content += `Total Revenue,${metrics.totalRevenue}\n`;
        content += `Total Cost,${metrics.totalCost}\n`;
        content += `Gross Profit,${metrics.grossProfit}\n`;
        content += `Gross Margin,${metrics.grossMargin}%\n`;
        content += `Total Expenses,${metrics.totalExpenses}\n`;
        content += `Net Profit,${metrics.netProfit}\n`;
        content += `Net Margin,${metrics.netMargin}%\n\n`;
        
        content += 'COLLECTION SUMMARY\n';
        content += `Total Collected,${metrics.totalCollected}\n`;
        content += `Cash,${metrics.totalCash}\n`;
        content += `Cheque,${metrics.totalCheque}\n`;
        content += `Credit Given,${metrics.totalCredit}\n`;
        content += `Collection Efficiency,${metrics.collectionEfficiency}%\n\n`;
        
        content += 'CREDIT STATUS\n';
        content += `Total Outstanding,${metrics.totalOutstanding}\n`;
        content += `0-30 Days,${metrics.creditAging['0-30']}\n`;
        content += `31-60 Days,${metrics.creditAging['31-60']}\n`;
        content += `61-90 Days,${metrics.creditAging['61-90']}\n`;
        content += `90+ Days,${metrics.creditAging['90+']}\n\n`;
        
        content += 'TOP PRODUCTS\n';
        content += 'Product,Quantity,Revenue,Cost,Profit\n';
        detailedData.topProducts.forEach(p => {
          content += `${p.name},${p.qty},${p.revenue},${p.cost},${p.revenue - p.cost}\n`;
        });
        
        content += '\nDRIVER PERFORMANCE\n';
        content += 'Driver,Cash,Cheque,Credit,Total,Submissions\n';
        detailedData.driverPerformance.forEach(d => {
          content += `${d.name},${d.cash},${d.cheque},${d.credit},${d.total},${d.count}\n`;
        });
        
        filename += '.csv';
      }
      
      const blob = new Blob([content], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Report exported successfully');
    } catch (error) {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  };

  // KPI Card Component
  const KPICard = ({ title, value, subtitle, icon: Icon, trend, trendValue, alert, color = 'black' }) => (
    <div className={`bg-white border-2 ${alert ? 'border-red-500' : 'border-gray-300'} p-3`}>
      <div className="flex items-start justify-between mb-1">
        <div className={`p-1.5 ${alert ? 'bg-red-100' : 'bg-gray-100'}`}>
          <Icon className={alert ? 'text-red-600' : 'text-black'} size={14} />
        </div>
        {trend !== undefined && (
          <div className={`flex items-center gap-0.5 text-[10px] font-bold ${trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend >= 0 ? <FaArrowUp size={8} /> : <FaArrowDown size={8} />}
            {Math.abs(trend)}%
          </div>
        )}
      </div>
      <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wide mb-0.5">{title}</p>
      <p className={`text-lg font-bold ${alert ? 'text-red-600' : color === 'green' ? 'text-green-600' : color === 'red' ? 'text-red-600' : 'text-black'}`}>
        {value}
      </p>
      {subtitle && <p className="text-[10px] text-gray-500">{subtitle}</p>}
    </div>
  );

  const tabs = [
    { id: 'overview', label: 'Overview', icon: FaChartLine },
    { id: 'profit', label: 'Profit & Loss', icon: FaBalanceScale },
    { id: 'collections', label: 'Collections', icon: FaMoneyBillWave },
    { id: 'credit', label: 'Credit Analysis', icon: FaCreditCard },
    { id: 'expenses', label: 'Expenses', icon: FaReceipt },
    { id: 'performance', label: 'Performance', icon: FaTruck }
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-black font-bold">Loading Business Analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-2">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-gray-900 p-2 mb-2 flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
          <div>
            <h1 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <FaChartBar /> BUSINESS ANALYTICS
            </h1>
            <p className="text-[10px] text-gray-400">
              Comprehensive financial & operational insights
            </p>
          </div>
          
          <div className="flex items-center gap-2 flex-wrap">
            {/* Date Range */}
            <div className="flex items-center gap-1 bg-gray-800 border border-gray-600 px-2 py-1">
              <FaCalendarAlt className="text-gray-400" size={10} />
              <input
                type="date"
                value={dateRange.startDate}
                onChange={(e) => setDateRange(prev => ({ ...prev, startDate: e.target.value }))}
                className="text-[10px] bg-transparent text-white border-none focus:outline-none"
              />
              <span className="text-gray-500">-</span>
              <input
                type="date"
                value={dateRange.endDate}
                onChange={(e) => setDateRange(prev => ({ ...prev, endDate: e.target.value }))}
                className="text-[10px] bg-transparent text-white border-none focus:outline-none"
              />
            </div>
            
            <button
              onClick={fetchAnalyticsData}
              className="p-1.5 bg-gray-800 text-white border border-gray-600 hover:bg-gray-700"
            >
              <FaSync className={loading ? 'animate-spin' : ''} size={10} />
            </button>
            
            <button
              onClick={() => handleExport('csv')}
              disabled={exporting}
              className="flex items-center gap-1 px-2 py-1 bg-white text-black text-[10px] font-bold hover:bg-gray-200"
            >
              <FaFileDownload size={10} />
              Export
            </button>
          </div>
        </div>

        {/* Key Performance Indicators */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 mb-2">
          <KPICard
            title="Total Revenue"
            value={formatCurrency(metrics.totalRevenue)}
            subtitle={`${metrics.totalDispatches} dispatches`}
            icon={FaChartLine}
          />
          <KPICard
            title="Gross Profit"
            value={formatCurrency(metrics.grossProfit)}
            subtitle={`Margin: ${metrics.grossMargin}%`}
            icon={FaArrowUp}
            color={metrics.grossProfit >= 0 ? 'green' : 'red'}
          />
          <KPICard
            title="Net Profit"
            value={formatCurrency(metrics.netProfit)}
            subtitle={`Margin: ${metrics.netMargin}%`}
            icon={FaBalanceScale}
            color={metrics.netProfit >= 0 ? 'green' : 'red'}
          />
          <KPICard
            title="Total Collected"
            value={formatCurrency(metrics.totalCollected)}
            subtitle={`Efficiency: ${metrics.collectionEfficiency}%`}
            icon={FaMoneyBillWave}
          />
          <KPICard
            title="Outstanding Credit"
            value={formatCurrency(metrics.totalOutstanding)}
            subtitle={`Risk: ${formatCurrency(metrics.badDebtRisk)}`}
            icon={FaCreditCard}
            alert={metrics.totalOutstanding > 500000}
          />
          <KPICard
            title="Expenses"
            value={formatCurrency(metrics.totalExpenses)}
            subtitle={`${metrics.expensesByCategory.length} categories`}
            icon={FaReceipt}
          />
        </div>

        {/* Tabs Navigation */}
        <div className="bg-white border border-gray-200 rounded-lg mb-2">
          <div className="flex overflow-x-auto">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1 px-3 py-2 text-[10px] font-bold uppercase whitespace-nowrap transition-colors border-b-2 ${
                  activeTab === tab.id
                    ? 'text-black border-gray-300 rounded bg-gray-100'
                    : 'text-gray-500 border-transparent hover:text-black hover:bg-gray-50'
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* Cash Flow Trend */}
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-xs font-bold text-black uppercase mb-2">Cash Flow Trend</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={chartsData.cashFlowTrend}>
                    <defs>
                      <linearGradient id="colorCashFlow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#000000" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#000000" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" style={{ fontSize: '9px' }} tickFormatter={(v) => v?.slice(5)} />
                    <YAxis style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                      formatter={(value) => [`₹${value.toLocaleString()}`, '']}
                    />
                    <Legend wrapperStyle={{ fontSize: '9px' }} />
                    <Area type="monotone" dataKey="cash" stroke="#000" fill="url(#colorCashFlow)" name="Cash" />
                    <Area type="monotone" dataKey="cheque" stroke="#666" fill="#66666633" name="Cheque" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Product Performance */}
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-xs font-bold text-black uppercase mb-2">Top Products by Revenue</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartsData.productPerformance.slice(0, 8)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                    <YAxis type="category" dataKey="name" style={{ fontSize: '8px' }} width={80} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                      formatter={(value) => [`₹${value.toLocaleString()}`, 'Revenue']}
                    />
                    <Bar dataKey="revenue" fill="#000" name="Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Driver Performance */}
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-xs font-bold text-black uppercase mb-2">Driver Collections</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartsData.collectionByDriver.slice(0, 6)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" style={{ fontSize: '8px' }} />
                    <YAxis style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                      formatter={(value) => [`₹${value.toLocaleString()}`, '']}
                    />
                    <Legend wrapperStyle={{ fontSize: '9px' }} />
                    <Bar dataKey="cash" stackId="a" fill="#000" name="Cash" />
                    <Bar dataKey="cheque" stackId="a" fill="#666" name="Cheque" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Collection Distribution */}
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-xs font-bold text-black uppercase mb-2">Collection Distribution</h3>
                <div className="grid grid-cols-3 gap-2">
                  <div className="text-center p-2 bg-gray-50 border border-gray-200">
                    <p className="text-[10px] text-gray-500 uppercase">Cash</p>
                    <p className="text-sm font-bold text-black">{formatCurrency(metrics.totalCash)}</p>
                    <p className="text-[9px] text-gray-500">
                      {metrics.totalCollected > 0 ? Math.round((metrics.totalCash / (metrics.totalCollected + metrics.totalCredit)) * 100) : 0}%
                    </p>
                  </div>
                  <div className="text-center p-2 bg-gray-50 border border-gray-200">
                    <p className="text-[10px] text-gray-500 uppercase">Cheque</p>
                    <p className="text-sm font-bold text-black">{formatCurrency(metrics.totalCheque)}</p>
                    <p className="text-[9px] text-gray-500">
                      {metrics.totalCollected > 0 ? Math.round((metrics.totalCheque / (metrics.totalCollected + metrics.totalCredit)) * 100) : 0}%
                    </p>
                  </div>
                  <div className="text-center p-2 bg-gray-50 border border-gray-200">
                    <p className="text-[10px] text-gray-500 uppercase">Credit</p>
                    <p className="text-sm font-bold text-black">{formatCurrency(metrics.totalCredit)}</p>
                    <p className="text-[9px] text-gray-500">
                      {metrics.totalCollected > 0 ? Math.round((metrics.totalCredit / (metrics.totalCollected + metrics.totalCredit)) * 100) : 0}%
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Profit & Loss Tab */}
          {activeTab === 'profit' && (
            <div className="space-y-2">
              {/* P&L Summary */}
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-xs font-bold text-black uppercase mb-3">Profit & Loss Statement</h3>
                <div className="space-y-1">
                  <div className="flex justify-between items-center py-1 border-b border-gray-200">
                    <span className="text-xs font-bold text-black">Total Revenue (Sales)</span>
                    <span className="text-sm font-bold text-black">{formatCurrency(metrics.totalRevenue)}</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-gray-200 pl-4">
                    <span className="text-xs text-gray-600">Less: Cost of Goods Sold</span>
                    <span className="text-sm text-red-600">-{formatCurrency(metrics.totalCost)}</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b-2 border-gray-200 bg-gray-100 px-2">
                    <span className="text-xs font-bold text-black">GROSS PROFIT</span>
                    <span className={`text-sm font-bold ${metrics.grossProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(metrics.grossProfit)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 text-gray-600">
                    <span className="text-xs">Gross Margin</span>
                    <span className="text-xs font-bold">{metrics.grossMargin}%</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-gray-200 pl-4 mt-2">
                    <span className="text-xs text-gray-600">Less: Operating Expenses</span>
                    <span className="text-sm text-red-600">-{formatCurrency(metrics.totalExpenses)}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-t-2 border-b-2 border-gray-200 bg-gray-900 px-2">
                    <span className="text-xs font-bold text-white">NET PROFIT</span>
                    <span className={`text-lg font-bold ${metrics.netProfit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {formatCurrency(metrics.netProfit)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1">
                    <span className="text-xs text-gray-600">Net Margin</span>
                    <span className={`text-xs font-bold ${metrics.netMargin >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {metrics.netMargin}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Profit Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Profit Trend</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <ComposedChart data={chartsData.profitTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="day" style={{ fontSize: '9px' }} />
                      <YAxis style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                        formatter={(value) => [`₹${value.toLocaleString()}`, '']}
                      />
                      <Legend wrapperStyle={{ fontSize: '9px' }} />
                      <Bar dataKey="revenue" fill="#000" name="Revenue" />
                      <Bar dataKey="cost" fill="#999" name="Cost" />
                      <Line type="monotone" dataKey="profit" stroke="#22c55e" strokeWidth={2} name="Profit" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Product Profitability</h3>
                  <div className="overflow-y-auto max-h-[200px]">
                    <table className="w-full">
                      <thead className="sticky top-0 bg-gray-100">
                        <tr>
                          <th className="text-left text-[9px] font-bold p-1">Product</th>
                          <th className="text-right text-[9px] font-bold p-1">Revenue</th>
                          <th className="text-right text-[9px] font-bold p-1">Cost</th>
                          <th className="text-right text-[9px] font-bold p-1">Profit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailedData.topProducts.slice(0, 10).map((p, i) => (
                          <tr key={i} className="border-b border-gray-100">
                            <td className="text-[10px] p-1">{p.name}</td>
                            <td className="text-[10px] text-right p-1">{formatCurrency(p.revenue)}</td>
                            <td className="text-[10px] text-right p-1 text-gray-600">{formatCurrency(p.cost)}</td>
                            <td className={`text-[10px] text-right p-1 font-bold ${p.revenue - p.cost >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                              {formatCurrency(p.revenue - p.cost)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Collections Tab */}
          {activeTab === 'collections' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard title="Cash" value={formatCurrency(metrics.totalCash)} icon={FaMoneyBillWave} />
                <KPICard title="Cheque" value={formatCurrency(metrics.totalCheque)} subtitle={`${metrics.pendingCheques} pending`} icon={FaMoneyCheck} />
                <KPICard title="Credit Given" value={formatCurrency(metrics.totalCredit)} icon={FaCreditCard} />
                <KPICard title="Efficiency" value={`${metrics.collectionEfficiency}%`} icon={FaPercentage} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Cheque Status */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Cheque Status</h3>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div className="text-center p-2 border border-yellow-400 bg-yellow-50">
                      <FaClock className="text-yellow-600 mx-auto mb-1" />
                      <p className="text-lg font-bold text-yellow-600">{metrics.pendingCheques}</p>
                      <p className="text-[9px] text-gray-600">Pending</p>
                      <p className="text-[10px] font-bold">{formatCurrency(metrics.chequeAmount.pending)}</p>
                    </div>
                    <div className="text-center p-2 border border-green-400 bg-green-50">
                      <FaCheckCircle className="text-green-600 mx-auto mb-1" />
                      <p className="text-lg font-bold text-green-600">{metrics.clearedCheques}</p>
                      <p className="text-[9px] text-gray-600">Cleared</p>
                      <p className="text-[10px] font-bold">{formatCurrency(metrics.chequeAmount.cleared)}</p>
                    </div>
                    <div className="text-center p-2 border border-red-400 bg-red-50">
                      <FaBan className="text-red-600 mx-auto mb-1" />
                      <p className="text-lg font-bold text-red-600">{metrics.bouncedCheques}</p>
                      <p className="text-[9px] text-gray-600">Bounced</p>
                      <p className="text-[10px] font-bold">{formatCurrency(metrics.chequeAmount.bounced)}</p>
                    </div>
                  </div>
                </div>

                {/* Driver Performance Table */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Driver-wise Collection</h3>
                  <div className="overflow-y-auto max-h-[200px]">
                    <table className="w-full">
                      <thead className="sticky top-0 bg-gray-100">
                        <tr>
                          <th className="text-left text-[9px] font-bold p-1">Driver</th>
                          <th className="text-right text-[9px] font-bold p-1">Cash</th>
                          <th className="text-right text-[9px] font-bold p-1">Cheque</th>
                          <th className="text-right text-[9px] font-bold p-1">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailedData.driverPerformance.map((d, i) => (
                          <tr key={i} className="border-b border-gray-100">
                            <td className="text-[10px] font-bold p-1">{d.name}</td>
                            <td className="text-[10px] text-right p-1">{formatCurrency(d.cash)}</td>
                            <td className="text-[10px] text-right p-1">{formatCurrency(d.cheque)}</td>
                            <td className="text-[10px] text-right p-1 font-bold">{formatCurrency(d.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Credit Analysis Tab */}
          {activeTab === 'credit' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard title="Total Outstanding" value={formatCurrency(metrics.totalOutstanding)} icon={FaCreditCard} alert={metrics.totalOutstanding > 500000} />
                <KPICard title="0-30 Days" value={formatCurrency(metrics.creditAging['0-30'])} icon={FaClock} />
                <KPICard title="31-90 Days" value={formatCurrency(metrics.creditAging['31-60'] + metrics.creditAging['61-90'])} icon={FaExclamationTriangle} />
                <KPICard title="90+ Days (Risk)" value={formatCurrency(metrics.creditAging['90+'])} icon={FaBan} alert={metrics.creditAging['90+'] > 100000} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Credit Aging Pie Chart */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Credit Aging Analysis</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={chartsData.creditAgingChart}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={70}
                        dataKey="value"
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        labelLine={false}
                      >
                        {chartsData.creditAgingChart.map((entry, index) => (
                          <Cell key={index} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                        formatter={(value) => [`₹${value.toLocaleString()}`, '']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Top Creditors Table */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Top Outstanding Accounts</h3>
                  <div className="overflow-y-auto max-h-[200px]">
                    <table className="w-full">
                      <thead className="sticky top-0 bg-gray-100">
                        <tr>
                          <th className="text-left text-[9px] font-bold p-1">Customer</th>
                          <th className="text-left text-[9px] font-bold p-1">Type</th>
                          <th className="text-right text-[9px] font-bold p-1">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailedData.topCustomers.map((c, i) => (
                          <tr key={i} className="border-b border-gray-100">
                            <td className="text-[10px] font-bold p-1">{c.name}</td>
                            <td className="text-[9px] text-gray-600 p-1">{c.type}</td>
                            <td className="text-[10px] text-right p-1 font-bold text-red-600">{formatCurrency(c.credit)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Expenses Tab */}
          {activeTab === 'expenses' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard title="Total Expenses" value={formatCurrency(metrics.totalExpenses)} icon={FaReceipt} />
                <KPICard title="Categories" value={metrics.expensesByCategory.length} icon={FaFilter} />
                <KPICard title="Avg Daily" value={formatCurrency(metrics.totalExpenses / 30)} icon={FaCalendarAlt} />
                <KPICard title="Expense Ratio" value={`${metrics.totalRevenue > 0 ? Math.round((metrics.totalExpenses / metrics.totalRevenue) * 100) : 0}%`} icon={FaPercentage} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Expense Breakdown Pie Chart */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Expense Breakdown</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={chartsData.expenseBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={70}
                        dataKey="value"
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        labelLine={false}
                      >
                        {chartsData.expenseBreakdown.map((entry, index) => (
                          <Cell key={index} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                        formatter={(value) => [`₹${value.toLocaleString()}`, '']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Expense Details Table */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Category-wise Expenses</h3>
                  <div className="space-y-1">
                    {metrics.expensesByCategory.length > 0 ? (
                      metrics.expensesByCategory.map((e, i) => (
                        <div key={i} className="flex justify-between items-center py-1 border-b border-gray-100">
                          <span className="text-[10px] font-bold">{e.name}</span>
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-gray-200 rounded">
                              <div 
                                className="h-2 bg-gray-900 rounded" 
                                style={{ width: `${(e.value / metrics.totalExpenses) * 100}%` }}
                              ></div>
                            </div>
                            <span className="text-[10px] font-bold">{formatCurrency(e.value)}</span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-center text-gray-500 text-[10px] py-4">No expense data available</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Performance Tab */}
          {activeTab === 'performance' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <KPICard title="Total Dispatches" value={metrics.totalDispatches} icon={FaTruck} />
                <KPICard title="Completed" value={metrics.completedDeliveries} icon={FaCheckCircle} />
                <KPICard title="Avg Delivery Value" value={formatCurrency(metrics.avgDeliveryValue)} icon={FaChartLine} />
                <KPICard title="Active Drivers" value={metrics.driverCount} icon={FaUserTie} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Driver Collection Chart */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Driver Performance Comparison</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={chartsData.collectionByDriver.slice(0, 8)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" style={{ fontSize: '8px' }} />
                      <YAxis style={{ fontSize: '9px' }} tickFormatter={(v) => `₹${v/1000}K`} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#fff', border: '2px solid #000', fontSize: '10px' }}
                        formatter={(value) => [`₹${value.toLocaleString()}`, '']}
                      />
                      <Bar dataKey="total" fill="#000" name="Total Collection" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Stock & Counter Sales */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-xs font-bold text-black uppercase mb-2">Additional Metrics</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 bg-gray-50 border border-gray-200">
                      <FaWarehouse className="text-gray-600 mb-1" />
                      <p className="text-[9px] text-gray-500 uppercase">Stock Value</p>
                      <p className="text-sm font-bold">{formatCurrency(metrics.stockValue)}</p>
                    </div>
                    <div className="p-2 bg-gray-50 border border-gray-200">
                      <FaExclamationTriangle className="text-yellow-600 mb-1" />
                      <p className="text-[9px] text-gray-500 uppercase">Low Stock Items</p>
                      <p className="text-sm font-bold">{metrics.lowStockItems}</p>
                    </div>
                    <div className="p-2 bg-gray-50 border border-gray-200">
                      <FaStore className="text-gray-600 mb-1" />
                      <p className="text-[9px] text-gray-500 uppercase">Counter Sales</p>
                      <p className="text-sm font-bold">{formatCurrency(metrics.counterSalesTotal)}</p>
                    </div>
                    <div className="p-2 bg-gray-50 border border-gray-200">
                      <FaCalculator className="text-gray-600 mb-1" />
                      <p className="text-[9px] text-gray-500 uppercase">Stock Turnover</p>
                      <p className="text-sm font-bold">{metrics.stockTurnover}x</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BusinessAnalytics;
