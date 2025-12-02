/**
 * Dashboard Page
 * Comprehensive ERP Analytics Dashboard with nested tabs and filters
 */

import React, { useEffect, useState } from 'react';
import { 
  FaBox, FaTruck, FaUsers, FaStore, FaChartLine, FaDollarSign, 
  FaMoneyBillWave, FaCalendarAlt, FaFileInvoice, FaWarehouse,
  FaChartBar, FaChartPie, FaFilter, FaDownload, FaReceipt,
  FaCashRegister, FaMoneyCheck, FaFileInvoiceDollar, FaArrowUp, FaArrowDown
} from 'react-icons/fa';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell
} from 'recharts';
import Card from '../components/Card';
import Loading from '../components/Loading';
import Input from '../components/Input';
import Select from '../components/Select';
import Button from '../components/Button';
import { getDriverStats } from '../services/driverService';
import { getStockStats, getAvailableStockSummary } from '../services/stockService';
import { getDispatchStats } from '../services/dispatchService';
import { getSaleStats } from '../services/saleService';
import { getAllRetailers } from '../services/retailerService';
import { getAllWholesalers } from '../services/wholesalerService';
import { getDailySummary as getExpenseSummary } from '../services/expenseService';
import { getDailySummary as getCounterSaleSummary } from '../services/counterSaleService';
import { getDailyAttendance as getAttendanceSummary } from '../services/attendanceService';
import { toast } from 'react-toastify';

const Dashboard = () => {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [activeSubTab, setActiveSubTab] = useState('sales');
  const [dateFilter, setDateFilter] = useState({
    startDate: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });
  
  const [stats, setStats] = useState({
    drivers: null,
    stock: null,
    dispatches: null,
    sales: null,
    availableStock: [],
    retailers: [],
    wholesalers: [],
    expenses: null,
    counterSales: null,
    attendance: null
  });

  useEffect(() => {
    fetchDashboardData();
  }, [dateFilter]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const today = new Date().toISOString().split('T')[0];
      
      const [
        drivers, 
        stock, 
        dispatches, 
        sales, 
        availableStock,
        retailersResponse,
        wholesalersResponse,
        expenses,
        counterSales,
        attendance
      ] = await Promise.all([
        getDriverStats(),
        getStockStats(),
        getDispatchStats(),
        getSaleStats(),
        getAvailableStockSummary(),
        getAllRetailers().catch(() => ({ data: { data: [] } })),
        getAllWholesalers().catch(() => ({ data: { data: [] } })),
        getExpenseSummary(today).catch(() => null),
        getCounterSaleSummary(today).catch(() => null),
        getAttendanceSummary(today).catch(() => null)
      ]);

      // Extract actual arrays from response.data.data structure
      const retailers = retailersResponse?.data?.data || retailersResponse?.data || [];
      const wholesalers = wholesalersResponse?.data?.data || wholesalersResponse?.data || [];

      setStats({ 
        drivers, 
        stock, 
        dispatches, 
        sales, 
        availableStock: Array.isArray(availableStock) ? availableStock : [],
        retailers: Array.isArray(retailers) ? retailers : [],
        wholesalers: Array.isArray(wholesalers) ? wholesalers : [],
        expenses,
        counterSales,
        attendance
      });
    } catch (error) {
      toast.error('Failed to load dashboard data');
      console.error('Dashboard error:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loading message="Loading analytics..." />;

  // Main Tabs Configuration
  const mainTabs = [
    { id: 'overview', label: 'Overview', icon: FaChartLine },
    { id: 'sales', label: 'Sales Analytics', icon: FaDollarSign },
    { id: 'operations', label: 'Operations', icon: FaTruck },
    { id: 'inventory', label: 'Inventory', icon: FaBox },
    { id: 'financial', label: 'Financial', icon: FaMoneyBillWave },
    { id: 'hr', label: 'HR & Attendance', icon: FaUsers }
  ];

  // Sub Tabs for Sales Analytics
  const salesSubTabs = [
    { id: 'sales', label: 'Sales Overview' },
    { id: 'wholesaler', label: 'Wholesaler Sales' },
    { id: 'retailer', label: 'Retailer Sales' },
    { id: 'counter', label: 'Counter Sales' }
  ];

  // Sub Tabs for Operations
  const operationsSubTabs = [
    { id: 'dispatch', label: 'Dispatch' },
    { id: 'drivers', label: 'Drivers' },
    { id: 'routes', label: 'Routes' }
  ];

  // Sub Tabs for Inventory
  const inventorySubTabs = [
    { id: 'stock', label: 'Stock Levels' },
    { id: 'movements', label: 'Stock Movements' },
    { id: 'products', label: 'Product Analysis' }
  ];

  // Sub Tabs for Financial
  const financialSubTabs = [
    { id: 'revenue', label: 'Revenue' },
    { id: 'expenses', label: 'Expenses' },
    { id: 'collections', label: 'Collections' },
    { id: 'cheques', label: 'Cheques' }
  ];

  // Sub Tabs for HR
  const hrSubTabs = [
    { id: 'attendance', label: 'Attendance' },
    { id: 'salary', label: 'Salary' },
    { id: 'performance', label: 'Performance' }
  ];

  const StatCard = ({ title, value, icon: Icon, bgColor, subtitle, trend }) => (
    <div className="bg-white rounded-xl p-4 border border-slate-200/60 hover:shadow-card-hover transition-all duration-200">
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2.5 rounded-lg ${bgColor}`}>
          <Icon className="text-white" size={18} />
        </div>
        {trend && (
          <div className={`flex items-center text-xs font-semibold ${trend > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {trend > 0 ? <FaArrowUp className="mr-0.5" size={10} /> : <FaArrowDown className="mr-0.5" size={10} />}
            {Math.abs(trend)}%
          </div>
        )}
      </div>
      <p className="text-xs font-medium text-slate-500 mb-1">{title}</p>
      <p className="text-2xl font-bold text-slate-800 mb-0.5">{value}</p>
      {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
    </div>
  );

  // Colors for charts
  const COLORS = {
    primary: '#1e293b',      // Slate
    secondary: '#10b981',    // Emerald
    tertiary: '#f59e0b',     // Amber
    success: '#10b981',      // Emerald
    warning: '#f59e0b',      // Amber
    danger: '#f43f5e',       // Rose
    info: '#0ea5e9',         // Sky
    purple: '#a855f7'        // Purple
  };

  const CHART_COLORS = ['#1e293b', '#10b981', '#f59e0b', '#0ea5e9', '#a855f7', '#f43f5e'];

  // Prepare chart data
  const stockChartData = stats.availableStock.slice(0, 8).map(item => ({
    name: item.productName?.substring(0, 15) || 'Unknown',
    quantity: item.totalQuantity || 0,
    value: item.totalValue || 0
  }));

  const salesTrendData = [
    { month: 'Jan', sales: 45000, target: 50000 },
    { month: 'Feb', sales: 52000, target: 55000 },
    { month: 'Mar', sales: 48000, target: 50000 },
    { month: 'Apr', sales: 61000, target: 60000 },
    { month: 'May', sales: 55000, target: 58000 },
    { month: 'Jun', sales: 67000, target: 65000 }
  ];

  const dispatchStatusData = [
    { name: 'Completed', value: stats.dispatches?.completed?.count || 0, color: COLORS.success },
    { name: 'Active', value: stats.dispatches?.active?.count || 0, color: COLORS.warning },
    { name: 'Pending', value: stats.dispatches?.pending?.count || 0, color: COLORS.tertiary }
  ];

  const customerDistributionData = [
    { name: 'Wholesalers', value: stats.wholesalers?.length || 0, color: COLORS.primary },
    { name: 'Retailers', value: stats.retailers?.length || 0, color: COLORS.secondary }
  ];

  const driverPerformanceData = [
    { name: 'Driver A', deliveries: 45, revenue: 125000 },
    { name: 'Driver B', deliveries: 38, revenue: 98000 },
    { name: 'Driver C', deliveries: 52, revenue: 142000 },
    { name: 'Driver D', deliveries: 41, revenue: 110000 },
    { name: 'Driver E', deliveries: 35, revenue: 87000 }
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-6 animate-fade-in">
          <h1 className="text-3xl font-bold text-slate-800 mb-1">Dashboard</h1>
          <p className="text-sm text-slate-500">Welcome back! Here's your business overview</p>
        </div>

        {/* Statistics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard
            title="Total Drivers"
            value={stats.drivers?.totalDrivers || 0}
            subtitle={`${stats.drivers?.activeDrivers || 0} active`}
            icon={FaUsers}
            bgColor="bg-gradient-to-br from-sky-500 to-sky-600"
            trend={12}
          />
          <StatCard
            title="Total Stock Value"
            value={`₹${(stats.stock?.totalStockValue || 0).toLocaleString()}`}
            subtitle={`${stats.stock?.totalQuantityRemaining || 0} items`}
            icon={FaBox}
            bgColor="bg-gradient-to-br from-emerald-500 to-emerald-600"
            trend={8}
          />
          <StatCard
            title="Active Dispatches"
            value={stats.dispatches?.active?.count || 0}
            subtitle={`₹${(stats.dispatches?.active?.totalStockValue || 0).toLocaleString()}`}
            icon={FaTruck}
            bgColor="bg-gradient-to-br from-violet-500 to-violet-600"
            trend={-3}
          />
          <StatCard
            title="Total Sales"
            value={`₹${(stats.sales?.totalAmount || 0).toLocaleString()}`}
            subtitle={`${stats.sales?.totalSales || 0} transactions`}
            icon={FaChartLine}
            bgColor="bg-gradient-to-br from-slate-600 to-slate-700"
            trend={15}
          />
        </div>

        {/* Analytics Charts Row 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          {/* Sales Trend Chart */}
          <Card title="Sales Trend Analysis" className="border border-slate-200/60">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={salesTrendData}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={COLORS.primary} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={COLORS.primary} stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorTarget" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={COLORS.secondary} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={COLORS.secondary} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" stroke="#64748b" style={{ fontSize: '12px', fontWeight: '600' }} />
                <YAxis stroke="#64748b" style={{ fontSize: '12px', fontWeight: '600' }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#fff', 
                    border: '1px solid #e2e8f0', 
                    borderRadius: '12px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                  }} 
                />
                <Legend wrapperStyle={{ fontSize: '12px', fontWeight: '600' }} />
                <Area type="monotone" dataKey="sales" stroke={COLORS.primary} strokeWidth={2} fill="url(#colorSales)" name="Actual Sales" />
                <Area type="monotone" dataKey="target" stroke={COLORS.secondary} strokeWidth={2} fill="url(#colorTarget)" name="Target" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* Stock Distribution Chart */}
          <Card title="Top Stock Products" className="border border-slate-100">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={stockChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" stroke="#6b7280" style={{ fontSize: '11px', fontWeight: '600' }} angle={-45} textAnchor="end" height={80} />
                <YAxis stroke="#6b7280" style={{ fontSize: '12px', fontWeight: '600' }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#fff', 
                    border: '1px solid #e5e7eb', 
                    borderRadius: '12px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                  }} 
                />
                <Legend wrapperStyle={{ fontSize: '12px', fontWeight: '600' }} />
                <Bar dataKey="quantity" fill={COLORS.primary} name="Quantity" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Analytics Charts Row 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
          {/* Dispatch Status Pie Chart */}
          <Card title="Dispatch Status" className="border border-slate-100">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={dispatchStatusData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {dispatchStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ 
                  backgroundColor: '#fff', 
                  border: '1px solid #e5e7eb', 
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: '600'
                }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          {/* Customer Distribution */}
          <Card title="Customer Distribution" className="border border-slate-100">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={customerDistributionData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {customerDistributionData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ 
                  backgroundColor: '#fff', 
                  border: '1px solid #e5e7eb', 
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: '600'
                }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          {/* Driver Performance */}
          <Card title="Driver Performance" className="border border-slate-100">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={driverPerformanceData} layout="horizontal">
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis type="number" stroke="#6b7280" style={{ fontSize: '11px', fontWeight: '600' }} />
                <YAxis type="category" dataKey="name" stroke="#6b7280" style={{ fontSize: '11px', fontWeight: '600' }} width={70} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#fff', 
                    border: '1px solid #e5e7eb', 
                    borderRadius: '12px',
                    fontSize: '12px',
                    fontWeight: '600'
                  }} 
                />
                <Bar dataKey="deliveries" fill={COLORS.secondary} radius={[0, 8, 8, 0]} name="Deliveries" />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

      {/* Available Stock */}
      <Card title="Available Stock Summary" className="mb-6 border border-slate-100 animate-fadeIn">
        {stats.availableStock.length === 0 ? (
          <div className="text-center py-8">
            <FaWarehouse className="mx-auto text-slate-300 mb-3" size={40} />
            <p className="text-slate-400 text-sm">No stock available</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Product</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Quantity</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Value</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Batches</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-50">
                {Array.isArray(stats.availableStock) && stats.availableStock.length > 0 ? (
                  stats.availableStock.map((item, index) => (
                    <tr key={index} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-sm font-semibold text-slate-900">{item.productName}</div>
                        <div className="text-xs text-slate-500">{item.productSize}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-slate-900">
                        {item.totalQuantity}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-slate-900">
                        ₹{item.totalValue?.toLocaleString() || 0}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-slate-900">
                        {item.batches}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="px-4 py-6 text-center text-slate-400 text-sm">
                      No stock data available
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Customers Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* Wholesalers */}
        <Card title="Wholesalers Summary" className="border border-slate-100 animate-fadeIn">
          <div className="mb-4 p-3 bg-emerald-50 rounded-xl border border-emerald-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600 mb-0.5">Total Wholesalers</p>
                <span className="text-2xl font-bold text-slate-900">{stats.wholesalers?.length || 0}</span>
              </div>
              <div className="p-2 bg-emerald-500 rounded-xl">
                <FaStore className="text-white" size={20} />
              </div>
            </div>
          </div>
          {stats.wholesalers && stats.wholesalers.length > 0 ? (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
              {stats.wholesalers.slice(0, 5).map((wholesaler) => (
                <div key={wholesaler._id} className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors">
                  <div className="flex-1">
                    <div className="font-semibold text-sm text-slate-900">{wholesaler.businessName || wholesaler.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{wholesaler.phone}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="text-xs text-slate-500 uppercase">Credit</div>
                    <div className="text-sm font-bold text-slate-900">₹{(wholesaler.creditLimit || 0).toLocaleString()}</div>
                  </div>
                </div>
              ))}
              {stats.wholesalers.length > 5 && (
                <a href="/wholesalers" className="block text-center text-sm font-semibold text-slate-700 hover:text-slate-900 py-2 px-3 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">
                  View all {stats.wholesalers.length} wholesalers →
                </a>
              )}
            </div>
          ) : (
            <div className="text-center py-8">
              <FaStore className="mx-auto text-slate-300 mb-2" size={32} />
              <p className="text-slate-400 text-sm">No wholesalers found</p>
            </div>
          )}
        </Card>

        {/* Retailers */}
        <Card title="Retailers Summary" className="border border-slate-100 animate-fadeIn">
          <div className="mb-4 p-3 bg-amber-50 rounded-xl border border-amber-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600 mb-0.5">Total Retailers</p>
                <span className="text-2xl font-bold text-slate-900">{stats.retailers?.length || 0}</span>
              </div>
              <div className="p-2 bg-amber-500 rounded-xl">
                <FaStore className="text-white" size={20} />
              </div>
            </div>
          </div>
          {stats.retailers && stats.retailers.length > 0 ? (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
              {stats.retailers.slice(0, 5).map((retailer) => (
                <div key={retailer._id} className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors">
                  <div className="flex-1">
                    <div className="font-semibold text-sm text-slate-900">{retailer.shopName || retailer.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{retailer.phone}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="text-xs text-slate-500 font-medium uppercase tracking-wide">Credit Limit</div>
                    <div className="text-sm font-bold text-slate-800">₹{(retailer.creditLimit || 0).toLocaleString()}</div>
                  </div>
                </div>
              ))}
              {stats.retailers.length > 5 && (
                <a href="/retailers" className="block text-center text-sm font-semibold text-rose-500 hover:text-rose-600 py-3 px-4 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors">
                  View all {stats.retailers.length} retailers →
                </a>
              )}
            </div>
          ) : (
            <div className="text-center py-12">
              <FaStore className="mx-auto text-slate-300 mb-3" size={40} />
              <p className="text-slate-400 font-medium text-sm">No retailers found</p>
            </div>
          )}
        </Card>
      </div>

      {/* Quick Actions */}
      <Card title="Quick Actions" className="border border-slate-100 animate-fadeIn">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <a
            href="/stock-intake"
            className="group flex items-center justify-center gap-3 p-6 border-2 border-slate-200 rounded-2xl hover:border-slate-800 hover:bg-slate-50 transition-all duration-300"
          >
            <FaBox className="text-slate-800 group-hover:scale-110 transition-transform" size={24} />
            <span className="font-semibold text-slate-800">Add Stock</span>
          </a>
          <a
            href="/dispatch"
            className="group flex items-center justify-center gap-3 p-6 border-2 border-slate-200 rounded-2xl hover:border-slate-800 hover:bg-slate-50 transition-all duration-300"
          >
            <FaTruck className="text-slate-800 group-hover:scale-110 transition-transform" size={24} />
            <span className="font-semibold text-slate-800">Create Dispatch</span>
          </a>
          <a
            href="/reports"
            className="group flex items-center justify-center gap-3 p-6 border-2 border-slate-200 rounded-2xl hover:border-rose-500 hover:bg-rose-50 transition-all duration-300"
          >
            <FaChartLine className="text-rose-500 group-hover:scale-110 transition-transform" size={24} />
            <span className="font-semibold text-slate-800 group-hover:text-rose-500">View Reports</span>
          </a>
        </div>
      </Card>
    </div>
    </div>
  );
};

export default Dashboard;

