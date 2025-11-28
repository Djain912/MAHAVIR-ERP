/**
 * Analytics Page
 * Tab-based Analytics Dashboard - Clean, Simple, Responsive
 */

import React, { useEffect, useState } from 'react';
import {
  FaChartLine, FaTruck, FaBox, FaUsers, FaDollarSign,
  FaCalendarAlt, FaWarehouse, FaClipboardCheck,
  FaArrowUp, FaArrowDown, FaMinus, FaExclamationTriangle
} from 'react-icons/fa';
import {
  BarChart, Bar, PieChart, Pie,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell
} from 'recharts';
import Loading from '../components/Loading';
import axios from 'axios';
import { toast } from 'react-toastify';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const Analytics = () => {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });

  const [analytics, setAnalytics] = useState({
    dashboard: null,
    drivers: null,
    products: null,
    inventory: null,
    attendance: null,
    financial: null
  });

  useEffect(() => {
    fetchAllAnalytics();
  }, [dateRange]);

  const fetchAllAnalytics = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const config = { headers: { Authorization: `Bearer ${token}` } };
      const params = { startDate: dateRange.startDate, endDate: dateRange.endDate };
      const currentMonth = new Date().getMonth() + 1;
      const currentYear = new Date().getFullYear();

      const [dashboard, drivers, products, inventory, attendance, financial] = await Promise.all([
        axios.get(`${API_URL}/analytics/dashboard`, config),
        axios.get(`${API_URL}/analytics/driver-performance`, { ...config, params }),
        axios.get(`${API_URL}/analytics/product-sales`, { ...config, params }),
        axios.get(`${API_URL}/analytics/inventory`, config),
        axios.get(`${API_URL}/analytics/attendance`, { ...config, params: { month: currentMonth, year: currentYear } }),
        axios.get(`${API_URL}/analytics/financial`, { ...config, params })
      ]);

      setAnalytics({
        dashboard: dashboard.data.data,
        drivers: drivers.data.data,
        products: products.data.data,
        inventory: inventory.data.data,
        attendance: attendance.data.data,
        financial: financial.data.data
      });
    } catch (error) {
      console.error('Error fetching analytics:', error);
      toast.error('Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loading message="Loading analytics..." />;

  const COLORS = {
    primary: '#1e293b',
    accent: '#f43f5e',
    success: '#059669',
    warning: '#f59e0b',
    info: '#64748b',
    gray: '#64748b'
  };

  const CHART_COLORS = ['#1e293b', '#f43f5e', '#059669', '#f59e0b', '#64748b', '#8b5cf6'];

  // Tabs Configuration
  const tabs = [
    { id: 'overview', label: 'Overview', icon: FaChartLine },
    { id: 'sales', label: 'Sales', icon: FaDollarSign },
    { id: 'drivers', label: 'Drivers', icon: FaTruck },
    { id: 'products', label: 'Products', icon: FaBox },
    { id: 'inventory', label: 'Inventory', icon: FaWarehouse },
    { id: 'attendance', label: 'Attendance', icon: FaUsers }
  ];

  // Stat Card Component
  const StatCard = ({ title, value, subtitle, icon: Icon, trend, color = 'bg-slate-800' }) => (
    <div className="bg-white rounded-xl p-6 border border-slate-100 hover:shadow-lg transition-shadow">
      <div className="flex items-center justify-between mb-4">
        <div className={`${color} p-3 rounded-xl`}>
          <Icon className="text-white" size={20} />
        </div>
        {trend !== undefined && trend !== null && (
          <div className={`flex items-center text-xs font-bold ${
            trend > 0 ? 'text-emerald-600' : trend < 0 ? 'text-rose-600' : 'text-slate-500'
          }`}>
            {trend > 0 ? <FaArrowUp className="mr-1" size={10} /> : 
             trend < 0 ? <FaArrowDown className="mr-1" size={10} /> : 
             <FaMinus className="mr-1" size={10} />}
            {Math.abs(trend).toFixed(1)}%
          </div>
        )}
      </div>
      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">{title}</h3>
      <p className="text-2xl md:text-3xl font-bold text-slate-800 mb-1">{value}</p>
      {subtitle && <p className="text-sm text-slate-500 font-medium">{subtitle}</p>}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl md:text-4xl font-bold text-slate-800 mb-2">Analytics Dashboard</h1>
          <p className="text-slate-600 font-medium">Real-time business insights and performance metrics</p>
        </div>

        {/* Date Range Filter */}
        <div className="bg-white rounded-xl p-4 mb-6 border border-slate-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <FaCalendarAlt className="text-slate-400 hidden sm:block" size={20} />
            <div className="flex flex-col sm:flex-row gap-4 flex-1">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-2">Start Date</label>
                <input
                  type="date"
                  value={dateRange.startDate}
                  onChange={(e) => setDateRange(prev => ({ ...prev, startDate: e.target.value }))}
                  className="w-full px-4 py-2.5 border-2 border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-slate-500 text-sm font-medium transition-all"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-2">End Date</label>
                <input
                  type="date"
                  value={dateRange.endDate}
                  onChange={(e) => setDateRange(prev => ({ ...prev, endDate: e.target.value }))}
                  className="w-full px-4 py-2.5 border-2 border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-500 focus:border-slate-500 text-sm font-medium transition-all"
                />
              </div>
            </div>
            <button
              onClick={fetchAllAnalytics}
              className="w-full sm:w-auto bg-slate-800 hover:bg-slate-900 text-white px-6 py-2.5 rounded-xl font-bold text-sm transition-colors mt-4 sm:mt-6"
            >
              Apply Filter
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-white rounded-xl p-2 mb-6 border border-slate-200 overflow-x-auto">
          <div className="flex gap-2 min-w-max sm:min-w-0">
            {tabs.map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 md:px-6 py-3 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-slate-800 text-white shadow-lg'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon size={16} />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div className="animate-fadeIn">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Key Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                  title="Total Sales"
                  value={`₹${(analytics.financial?.totalSales || 0).toLocaleString()}`}
                  subtitle={`${analytics.financial?.totalDispatches || 0} dispatches`}
                  icon={FaDollarSign}
                  trend={analytics.dashboard?.dailyComparison?.change?.sales || 0}
                />
                <StatCard
                  title="Stock Value"
                  value={`₹${(analytics.inventory?.totalStockValue || 0).toLocaleString()}`}
                  subtitle={`${analytics.inventory?.totalProducts || 0} products`}
                  icon={FaBox}
                  color="bg-rose-500"
                />
                <StatCard
                  title="Active Drivers"
                  value={analytics.drivers?.length || 0}
                  subtitle={`Avg ₹${Math.round(analytics.drivers?.[0]?.avgPerDispatch || 0).toLocaleString()}/dispatch`}
                  icon={FaTruck}
                  color="bg-slate-800"
                />
                <StatCard
                  title="Attendance Rate"
                  value={`${(analytics.attendance?.avgAttendanceRate || 0).toFixed(1)}%`}
                  subtitle={`${analytics.attendance?.totalEmployees || 0} employees`}
                  icon={FaUsers}
                  color="bg-emerald-600"
                />
              </div>

              {/* Financial Summary */}
              <div className="bg-white rounded-xl p-6 border border-slate-100">
                <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                  <FaDollarSign />
                  Financial Summary
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  <div className="p-4 bg-slate-50 rounded-lg">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Avg Sale/Dispatch</p>
                    <p className="text-2xl font-bold text-slate-800">₹{Math.round(analytics.financial?.avgSalePerDispatch || 0).toLocaleString()}</p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Current Stock Value</p>
                    <p className="text-2xl font-bold text-slate-800">₹{(analytics.financial?.currentStockValue || 0).toLocaleString()}</p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Net Revenue</p>
                    <p className="text-2xl font-bold text-emerald-600">₹{(analytics.financial?.netRevenue || 0).toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Daily Comparison */}
              {analytics.dashboard?.dailyComparison && (
                <div className="bg-white rounded-xl p-6 border border-slate-100">
                  <h2 className="text-xl font-bold text-slate-800 mb-6">Today vs Yesterday</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
                      <p className="text-sm font-bold text-slate-600 uppercase tracking-wide mb-3">Sales Comparison</p>
                      <div className="space-y-2">
                        <div className="flex justify-between items-baseline">
                          <span className="text-xs text-slate-500 font-medium">Today</span>
                          <span className="text-2xl font-bold text-slate-800">₹{(analytics.dashboard.dailyComparison.today?.sales || 0).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-xs text-slate-500 font-medium">Yesterday</span>
                          <span className="text-lg font-semibold text-slate-400">₹{(analytics.dashboard.dailyComparison.yesterday?.sales || 0).toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                    <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-100">
                      <p className="text-sm font-bold text-slate-600 uppercase tracking-wide mb-3">Dispatches Comparison</p>
                      <div className="space-y-2">
                        <div className="flex justify-between items-baseline">
                          <span className="text-xs text-slate-500 font-medium">Today</span>
                          <span className="text-2xl font-bold text-slate-800">{analytics.dashboard.dailyComparison.today?.dispatches || 0}</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-xs text-slate-500 font-medium">Yesterday</span>
                          <span className="text-lg font-semibold text-slate-400">{analytics.dashboard.dailyComparison.yesterday?.dispatches || 0}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sales Tab */}
          {activeTab === 'sales' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Top Products Chart */}
                <div className="bg-white rounded-xl p-6 border border-slate-100">
                  <h2 className="text-xl font-bold text-slate-800 mb-6">Top Products by Value</h2>
                  <ResponsiveContainer width="100%" height={350}>
                    <BarChart data={(analytics.products || []).slice(0, 8)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis 
                        dataKey="productName" 
                        stroke="#6b7280"
                        style={{ fontSize: '11px', fontWeight: '600' }}
                        angle={-45}
                        textAnchor="end"
                        height={100}
                      />
                      <YAxis stroke="#6b7280" style={{ fontSize: '12px', fontWeight: '600' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '12px', fontWeight: '600' }} />
                      <Bar dataKey="totalValue" fill={COLORS.primary} radius={[8, 8, 0, 0]} name="Sales (₹)" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Products Pie Chart */}
                <div className="bg-white rounded-xl p-6 border border-slate-100">
                  <h2 className="text-xl font-bold text-slate-800 mb-6">Sales Distribution</h2>
                  <ResponsiveContainer width="100%" height={350}>
                    <PieChart>
                      <Pie
                        data={(analytics.products || []).slice(0, 6)}
                        dataKey="totalValue"
                        nameKey="productName"
                        cx="50%"
                        cy="50%"
                        outerRadius={100}
                        label={({ productName, percent }) => `${productName.substring(0, 10)}... ${(percent * 100).toFixed(0)}%`}
                      >
                        {(analytics.products || []).slice(0, 6).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '12px', fontWeight: '600' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Sales Table */}
              <div className="bg-white rounded-xl p-6 border border-slate-100 overflow-x-auto">
                <h2 className="text-xl font-bold text-slate-800 mb-6">Product Sales Details</h2>
                <table className="min-w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Product</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Quantity</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Total Value</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Avg Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics.products || []).map((product, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="text-sm font-bold text-slate-800">{product.productName}</div>
                          <div className="text-xs text-slate-500 font-medium">{product.brand} - {product.ml}</div>
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-slate-800">{product.totalQuantity}</td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-emerald-600">₹{product.totalValue.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-sm font-semibold text-slate-600">₹{product.avgPrice.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Drivers Tab */}
          {activeTab === 'drivers' && (
            <div className="space-y-6">
              {/* Top 3 Performers */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {(analytics.drivers || []).slice(0, 3).map((driver, index) => (
                  <div key={index} className={`rounded-xl p-6 border-2 ${
                    index === 0 ? 'bg-gradient-to-br from-amber-50 to-amber-100 border-amber-300' :
                    index === 1 ? 'bg-gradient-to-br from-slate-50 to-slate-100 border-slate-300' :
                    'bg-gradient-to-br from-amber-50 to-amber-100 border-amber-300'
                  }`}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="text-4xl">{index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉'}</div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-slate-500 uppercase">Rank #{index + 1}</p>
                      </div>
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-1">{driver.driverName}</h3>
                    <p className="text-sm text-slate-600 font-medium mb-4">{driver.phone}</p>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600 font-medium">Total Sales</span>
                        <span className="text-lg font-bold text-slate-800">₹{driver.totalCash.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600 font-medium">Dispatches</span>
                        <span className="text-lg font-bold text-slate-800">{driver.dispatchCount}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600 font-medium">Avg/Dispatch</span>
                        <span className="text-lg font-bold text-emerald-600">₹{Math.round(driver.avgPerDispatch).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Performance Chart */}
              <div className="bg-white rounded-xl p-6 border border-slate-100">
                <h2 className="text-xl font-bold text-slate-800 mb-6">Driver Performance Overview</h2>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={analytics.drivers || []} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis type="number" stroke="#6b7280" style={{ fontSize: '12px', fontWeight: '600' }} />
                    <YAxis 
                      type="category" 
                      dataKey="driverName" 
                      stroke="#6b7280" 
                      style={{ fontSize: '12px', fontWeight: '600' }}
                      width={100}
                    />
                    <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '12px', fontWeight: '600' }} />
                    <Bar dataKey="totalCash" fill={COLORS.primary} radius={[0, 8, 8, 0]} name="Total Sales (₹)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* All Drivers Table */}
              <div className="bg-white rounded-xl p-6 border border-slate-100 overflow-x-auto">
                <h2 className="text-xl font-bold text-slate-800 mb-6">All Drivers Performance</h2>
                <table className="min-w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Rank</th>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Driver</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Total Sales</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Dispatches</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Avg/Dispatch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics.drivers || []).map((driver, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-sm font-bold text-slate-800">#{index + 1}</td>
                        <td className="px-4 py-3">
                          <div className="text-sm font-bold text-slate-800">{driver.driverName}</div>
                          <div className="text-xs text-slate-500 font-medium">{driver.phone}</div>
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-emerald-600">₹{driver.totalCash.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-slate-800">{driver.dispatchCount}</td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-slate-600">₹{Math.round(driver.avgPerDispatch).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Products Tab */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {(analytics.products || []).slice(0, 12).map((product, index) => (
                  <div key={index} className="bg-white rounded-xl p-6 border border-slate-100 hover:shadow-lg transition-shadow">
                    <div className="flex items-center justify-between mb-4">
                      <div className="bg-slate-800 text-white px-3 py-1 rounded-full text-xs font-bold">#{index + 1}</div>
                      <div className="text-right">
                        <p className="text-2xl font-bold text-emerald-600">₹{product.totalValue.toLocaleString()}</p>
                        <p className="text-xs text-slate-500 font-medium">Total Sales</p>
                      </div>
                    </div>
                    <h3 className="text-lg font-bold text-slate-800 mb-1 truncate">{product.productName}</h3>
                    <p className="text-sm text-slate-500 font-medium mb-4">{product.brand} - {product.ml}</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-slate-50 rounded-lg">
                        <p className="text-xs font-bold text-slate-500 uppercase mb-1">Quantity</p>
                        <p className="text-xl font-bold text-slate-800">{product.totalQuantity}</p>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-lg">
                        <p className="text-xs font-bold text-slate-500 uppercase mb-1">Avg Price</p>
                        <p className="text-xl font-bold text-slate-800">₹{Math.round(product.avgPrice)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Inventory Tab */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                  title="Total Stock Value"
                  value={`₹${(analytics.inventory?.totalStockValue || 0).toLocaleString()}`}
                  icon={FaDollarSign}
                />
                <StatCard
                  title="Products"
                  value={analytics.inventory?.totalProducts || 0}
                  icon={FaBox}
                  color="bg-rose-500"
                />
                <StatCard
                  title="Stock Batches"
                  value={analytics.inventory?.totalBatches || 0}
                  icon={FaWarehouse}
                  color="bg-slate-800"
                />
                <StatCard
                  title="Low Stock Items"
                  value={analytics.inventory?.lowStockCount || 0}
                  icon={FaExclamationTriangle}
                  color="bg-amber-500"
                />
              </div>

              {/* Low Stock Alert */}
              {analytics.inventory?.lowStock && analytics.inventory.lowStock.length > 0 && (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-6">
                  <h2 className="text-xl font-bold text-amber-800 mb-4 flex items-center gap-2">
                    <FaExclamationTriangle />
                    Low Stock Alert - Immediate Action Required
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {analytics.inventory.lowStock.map((item, index) => (
                      <div key={index} className="bg-white rounded-lg p-4 border border-amber-300">
                        <p className="font-bold text-slate-800 mb-1">{item.productName}</p>
                        <p className="text-sm text-slate-600 mb-2">{item.brand}</p>
                        <p className="text-3xl font-bold text-amber-600">{item.totalStock} units</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Stock Table */}
              <div className="bg-white rounded-xl p-6 border border-slate-100 overflow-x-auto">
                <h2 className="text-xl font-bold text-slate-800 mb-6">Complete Stock Summary</h2>
                <table className="min-w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Product</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Stock</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Value</th>
                      <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Batches</th>
                      <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics.inventory?.stockSummary || []).map((item, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="text-sm font-bold text-slate-800">{item.productName}</div>
                          <div className="text-xs text-slate-500 font-medium">{item.brand}</div>
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-slate-800">{item.totalStock}</td>
                        <td className="px-4 py-3 text-right text-sm font-bold text-emerald-600">₹{item.totalValue.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-sm font-semibold text-slate-600">{item.batches}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                            item.totalStock < 5 
                              ? 'bg-rose-100 text-rose-800'
                              : item.totalStock < 20
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {item.totalStock < 5 ? 'Critical' : item.totalStock < 20 ? 'Low' : 'Good'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Attendance Tab */}
          {activeTab === 'attendance' && (
            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                  title="Avg Attendance Rate"
                  value={`${(analytics.attendance?.avgAttendanceRate || 0).toFixed(1)}%`}
                  icon={FaClipboardCheck}
                  color="bg-emerald-600"
                />
                <StatCard
                  title="Total Employees"
                  value={analytics.attendance?.totalEmployees || 0}
                  icon={FaUsers}
                  color="bg-slate-800"
                />
                <StatCard
                  title="Current Month"
                  value={`${analytics.attendance?.month || 0}/${analytics.attendance?.year || 0}`}
                  icon={FaCalendarAlt}
                  color="bg-rose-500"
                />
                <StatCard
                  title="Multi-Shift Days"
                  value={(analytics.attendance?.attendance || []).reduce((sum, emp) => sum + emp.multiShiftDays, 0)}
                  icon={FaUsers}
                  color="bg-slate-700"
                />
              </div>

              {/* Attendance Details */}
              <div className="bg-white rounded-xl p-6 border border-slate-100 overflow-x-auto">
                <h2 className="text-xl font-bold text-slate-800 mb-6">Employee Attendance Details</h2>
                <table className="min-w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Employee</th>
                      <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Role</th>
                      <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Present</th>
                      <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Absent</th>
                      <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Half-Day</th>
                      <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Multi-Shift</th>
                      <th className="px-4 py-3 text-center text-xs font-bold text-slate-600 uppercase tracking-wider">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics.attendance?.attendance || []).map((emp, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-sm font-bold text-slate-800">{emp.employeeName}</td>
                        <td className="px-4 py-3 text-center text-sm text-slate-600 font-medium">{emp.role}</td>
                        <td className="px-4 py-3 text-center text-sm font-bold text-emerald-600">{emp.presentDays}</td>
                        <td className="px-4 py-3 text-center text-sm font-bold text-rose-600">{emp.absentDays}</td>
                        <td className="px-4 py-3 text-center text-sm font-bold text-amber-600">{emp.halfDays}</td>
                        <td className="px-4 py-3 text-center text-sm font-bold text-slate-700">{emp.multiShiftDays}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                            emp.attendanceRate >= 90 
                              ? 'bg-emerald-100 text-emerald-800'
                              : emp.attendanceRate >= 75
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {emp.attendanceRate.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Analytics;

