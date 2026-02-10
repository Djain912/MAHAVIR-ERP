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
    <div className="bg-white border border-gray-200 rounded-lg p-3">
      <div className="flex items-start justify-between mb-1">
        <div className="p-1.5 bg-gray-100 rounded">
          <Icon className="text-gray-500" size={13} />
        </div>
        {trend && (
          <div className={`flex items-center text-[10px] font-semibold ${trend > 0 ? 'text-green-600' : 'text-red-500'}`}>
            {trend > 0 ? <FaArrowUp size={8} /> : <FaArrowDown size={8} />}
            <span className="ml-0.5">{Math.abs(trend)}%</span>
          </div>
        )}
      </div>
      <p className="text-[11px] font-medium text-gray-500 mt-2 mb-0.5">{title}</p>
      <p className="text-lg font-bold text-gray-900">{value}</p>
      {subtitle && <p className="text-[10px] text-gray-400 mt-0.5">{subtitle}</p>}
    </div>
  );

  // Colors for charts - Clean minimal palette
  const COLORS = {
    primary: '#1a1a1a',
    secondary: '#4b5563',
    tertiary: '#9ca3af',
    success: '#16a34a',
    warning: '#d97706',
    danger: '#dc2626',
    info: '#e5e7eb',
    purple: '#7c3aed'
  };

  const CHART_COLORS = ['#1a1a1a', '#4b5563', '#9ca3af', '#d1d5db', '#e5e7eb', '#f3f4f6'];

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
    <div className="p-1">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-4 flex justify-between items-center">
          <div>
            <h1 className="text-lg font-semibold text-gray-900">Dashboard</h1>
            <p className="text-xs text-gray-500 mt-0.5">Overview of your business metrics</p>
          </div>
          <div className="text-xs text-gray-500 bg-white px-3 py-1.5 border border-gray-200 rounded">
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' })}
          </div>
        </div>

        {/* Statistics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <StatCard
            title="Total Drivers"
            value={stats.drivers?.totalDrivers || 0}
            subtitle={`${stats.drivers?.activeDrivers || 0} active`}
            icon={FaUsers}
            trend={12}
          />
          <StatCard
            title="Stock Value"
            value={`₹${(stats.stock?.totalStockValue || 0).toLocaleString('en-IN')}`}
            subtitle={`${stats.stock?.totalQuantityRemaining || 0} items`}
            icon={FaBox}
            trend={8}
          />
          <StatCard
            title="Active Dispatches"
            value={stats.dispatches?.active?.count || 0}
            subtitle={`₹${(stats.dispatches?.active?.totalStockValue || 0).toLocaleString('en-IN')}`}
            icon={FaTruck}
            trend={-3}
          />
          <StatCard
            title="Total Sales"
            value={`₹${(stats.sales?.totalAmount || 0).toLocaleString('en-IN')}`}
            subtitle={`${stats.sales?.totalSales || 0} transactions`}
            icon={FaChartLine}
            trend={15}
          />
        </div>

        {/* Analytics Charts Row 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
          {/* Sales Trend Chart */}
          <Card title="Sales Trend Analysis">
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={salesTrendData}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1a1a1a" stopOpacity={0.15}/>
                    <stop offset="95%" stopColor="#1a1a1a" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorTarget" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9ca3af" stopOpacity={0.15}/>
                    <stop offset="95%" stopColor="#9ca3af" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="month" stroke="#9ca3af" style={{ fontSize: '11px' }} />
                <YAxis stroke="#9ca3af" style={{ fontSize: '11px' }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#fff', 
                    border: '1px solid #e5e7eb', 
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontSize: '12px'
                  }} 
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area type="monotone" dataKey="sales" stroke="#1a1a1a" strokeWidth={2} fill="url(#colorSales)" name="Actual Sales" />
                <Area type="monotone" dataKey="target" stroke="#9ca3af" strokeWidth={2} fill="url(#colorTarget)" name="Target" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* Stock Distribution Chart */}
          <Card title="Top Stock Products">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={stockChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="name" stroke="#9ca3af" style={{ fontSize: '9px' }} angle={-45} textAnchor="end" height={70} />
                <YAxis stroke="#9ca3af" style={{ fontSize: '11px' }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#fff', 
                    border: '1px solid #e5e7eb', 
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontSize: '12px'
                  }} 
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="quantity" fill="#1a1a1a" name="Quantity" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Analytics Charts Row 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-3">
          {/* Dispatch Status Pie Chart */}
          <Card title="Dispatch Status">
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie
                  data={dispatchStatusData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={60}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {dispatchStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? '#16a34a' : index === 1 ? '#d97706' : '#e5e7eb'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ 
                  backgroundColor: '#fff', 
                  border: '1px solid #e5e7eb', 
                  borderRadius: '8px',
                  fontSize: '11px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          {/* Customer Distribution */}
          <Card title="Customer Distribution">
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie
                  data={customerDistributionData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}`}
                  outerRadius={60}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {customerDistributionData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? '#1a1a1a' : '#9ca3af'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ 
                  backgroundColor: '#fff', 
                  border: '1px solid #e5e7eb', 
                  borderRadius: '8px',
                  fontSize: '11px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          {/* Driver Performance */}
          <Card title="Driver Performance">
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={driverPerformanceData} layout="horizontal">
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis type="number" stroke="#9ca3af" style={{ fontSize: '11px' }} />
                <YAxis type="category" dataKey="name" stroke="#9ca3af" style={{ fontSize: '10px' }} width={60} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#fff', 
                    border: '1px solid #e5e7eb', 
                    borderRadius: '8px',
                    fontSize: '11px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                  }} 
                />
                <Bar dataKey="deliveries" fill="#4b5563" radius={[0, 3, 3, 0]} name="Deliveries" />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

      {/* Available Stock */}
      <Card title="Available Stock Summary" className="mb-3">
        {stats.availableStock.length === 0 ? (
          <div className="text-center py-8">
            <FaWarehouse className="mx-auto text-gray-300 mb-2" size={32} />
            <p className="text-gray-400 text-sm">No stock available</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Product</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Quantity</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Value</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Batches</th>
                </tr>
              </thead>
              <tbody>
                {Array.isArray(stats.availableStock) && stats.availableStock.length > 0 ? (
                  stats.availableStock.map((item, index) => (
                    <tr key={index} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{item.productName}</div>
                        <div className="text-xs text-gray-400">{item.productSize}</div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-700 font-medium tabular-nums">
                        {item.totalQuantity}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-700 font-medium tabular-nums">
                        ₹{item.totalValue?.toLocaleString() || 0}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-700 font-medium tabular-nums">
                        {item.batches}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="px-3 py-6 text-center text-gray-400 text-sm">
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        {/* Wholesalers */}
        <Card title="Wholesalers Summary">
          <div className="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-0.5">Total Wholesalers</p>
                <span className="text-2xl font-bold text-gray-900">{stats.wholesalers?.length || 0}</span>
              </div>
              <div className="p-2.5 bg-gray-900 rounded-lg">
                <FaStore className="text-white" size={18} />
              </div>
            </div>
          </div>
          {stats.wholesalers && stats.wholesalers.length > 0 ? (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
              {stats.wholesalers.slice(0, 5).map((wholesaler) => (
                <div key={wholesaler._id} className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg border border-gray-100 transition-colors">
                  <div className="flex-1">
                    <div className="font-medium text-sm text-gray-900">{wholesaler.businessName || wholesaler.name}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{wholesaler.phone}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="text-xs text-gray-400">Credit</div>
                    <div className="text-sm font-semibold text-gray-900 tabular-nums">₹{(wholesaler.creditLimit || 0).toLocaleString()}</div>
                  </div>
                </div>
              ))}
              {stats.wholesalers.length > 5 && (
                <a href="/wholesalers" className="block text-center text-sm font-medium text-gray-600 hover:text-gray-900 py-2 px-3 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors">
                  View all {stats.wholesalers.length} wholesalers →
                </a>
              )}
            </div>
          ) : (
            <div className="text-center py-8">
              <FaStore className="mx-auto text-gray-300 mb-2" size={32} />
              <p className="text-gray-400 text-sm">No wholesalers found</p>
            </div>
          )}
        </Card>

        {/* Retailers */}
        <Card title="Retailers Summary">
          <div className="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-0.5">Total Retailers</p>
                <span className="text-2xl font-bold text-gray-900">{stats.retailers?.length || 0}</span>
              </div>
              <div className="p-2.5 bg-gray-900 rounded-lg">
                <FaStore className="text-white" size={18} />
              </div>
            </div>
          </div>
          {stats.retailers && stats.retailers.length > 0 ? (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
              {stats.retailers.slice(0, 5).map((retailer) => (
                <div key={retailer._id} className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg border border-gray-100 transition-colors">
                  <div className="flex-1">
                    <div className="font-medium text-sm text-gray-900">{retailer.shopName || retailer.name}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{retailer.phone}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="text-xs text-gray-400">Credit Limit</div>
                    <div className="text-sm font-semibold text-gray-900 tabular-nums">₹{(retailer.creditLimit || 0).toLocaleString()}</div>
                  </div>
                </div>
              ))}
              {stats.retailers.length > 5 && (
                <a href="/retailers" className="block text-center text-sm font-medium text-gray-600 hover:text-gray-900 py-2 px-3 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors">
                  View all {stats.retailers.length} retailers →
                </a>
              )}
            </div>
          ) : (
            <div className="text-center py-8">
              <FaStore className="mx-auto text-gray-300 mb-3" size={32} />
              <p className="text-gray-400 text-sm">No retailers found</p>
            </div>
          )}
        </Card>
      </div>

      {/* Quick Actions */}
      <Card title="Quick Actions">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <a
            href="/stock-intake"
            className="group flex items-center justify-center gap-3 p-5 border border-gray-200 rounded-lg hover:border-gray-400 hover:bg-gray-50 transition-all"
          >
            <FaBox className="text-gray-400 group-hover:text-gray-700 transition-colors" size={20} />
            <span className="font-medium text-gray-700 group-hover:text-gray-900">Add Stock</span>
          </a>
          <a
            href="/dispatch"
            className="group flex items-center justify-center gap-3 p-5 border border-gray-200 rounded-lg hover:border-gray-400 hover:bg-gray-50 transition-all"
          >
            <FaTruck className="text-gray-400 group-hover:text-gray-700 transition-colors" size={20} />
            <span className="font-medium text-gray-700 group-hover:text-gray-900">Create Dispatch</span>
          </a>
          <a
            href="/reports"
            className="group flex items-center justify-center gap-3 p-5 border border-gray-200 rounded-lg hover:border-gray-400 hover:bg-gray-50 transition-all"
          >
            <FaChartLine className="text-gray-400 group-hover:text-gray-700 transition-colors" size={20} />
            <span className="font-medium text-gray-700 group-hover:text-gray-900">View Reports</span>
          </a>
        </div>
      </Card>
    </div>
    </div>
  );
};

export default Dashboard;

