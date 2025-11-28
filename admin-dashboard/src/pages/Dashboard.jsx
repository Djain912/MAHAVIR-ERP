/**
 * Dashboard Page
 * Business-focused analytics dashboard with actionable insights
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FaTruck, FaStore, FaChartLine, 
  FaMoneyBillWave, FaExclamationTriangle,
  FaArrowUp, FaArrowDown, FaRupeeSign,
  FaFileInvoice, FaCalendarAlt, FaBoxOpen
} from 'react-icons/fa';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip
} from 'recharts';
import Card from '../components/Card';
import Loading from '../components/Loading';
import { getDispatchStats } from '../services/dispatchService';
import { getCreditSummary, getOverdueCredits } from '../services/creditManagementService';
import { getChequeSummary } from '../services/chequeService';
import { getDailySummary as getExpenseSummary } from '../services/expenseService';
import { getDailySummary as getCounterSaleSummary } from '../services/counterSaleService';
import { toast } from 'react-toastify';

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    dispatches: null,
    creditSummary: null,
    overdueCredits: [],
    chequeSummary: null,
    counterSales: null,
    expenses: null
  });

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const today = new Date().toISOString().split('T')[0];
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      
      const [
        dispatches, 
        creditSummary,
        overdueCredits,
        chequeSummary,
        counterSales,
        expenses
      ] = await Promise.all([
        getDispatchStats().catch(() => null),
        getCreditSummary().catch(() => null),
        getOverdueCredits().catch(() => []),
        getChequeSummary(thirtyDaysAgo, today).catch(() => null),
        getCounterSaleSummary(today).catch(() => null),
        getExpenseSummary(today).catch(() => null)
      ]);

      setStats({ 
        dispatches, 
        creditSummary,
        overdueCredits: overdueCredits?.data || overdueCredits || [],
        chequeSummary,
        counterSales,
        expenses
      });
    } catch (error) {
      toast.error('Failed to load dashboard data');
      console.error('Dashboard error:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loading message="Loading dashboard..." />;

  // Calculate key metrics
  const totalOutstanding = stats.creditSummary?.totalOutstanding || 0;
  const totalOverdue = Array.isArray(stats.overdueCredits) ? stats.overdueCredits.length : 0;
  const pendingCheques = stats.chequeSummary?.pending?.count || 0;
  const pendingChequeAmount = stats.chequeSummary?.pending?.amount || 0;
  const activeDispatches = stats.dispatches?.active?.count || 0;
  const todayCounterSales = stats.counterSales?.summary?.totalAmount || 0;
  const todayExpenses = stats.expenses?.totalExpenses || 0;

  // Cheque status data for pie chart
  const chequeStatusData = [
    { name: 'Pending', value: stats.chequeSummary?.pending?.count || 0, color: '#f59e0b' },
    { name: 'Cleared', value: stats.chequeSummary?.cleared?.count || 0, color: '#10b981' },
    { name: 'Bounced', value: stats.chequeSummary?.bounced?.count || 0, color: '#ef4444' }
  ].filter(d => d.value > 0);

  // Dispatch status data
  const dispatchStatusData = [
    { name: 'Active', value: stats.dispatches?.active?.count || 0, color: '#3b82f6' },
    { name: 'Completed', value: stats.dispatches?.completed?.count || 0, color: '#10b981' },
    { name: 'Pending', value: stats.dispatches?.pending?.count || 0, color: '#f59e0b' }
  ].filter(d => d.value > 0);

  const StatCard = ({ title, value, icon: Icon, bgColor, subtitle, trend, onClick, alert }) => (
    <div 
      onClick={onClick}
      className={`bg-white rounded-xl p-5 border ${alert ? 'border-rose-200 bg-rose-50' : 'border-slate-200'} hover:shadow-lg transition-all duration-200 ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={`p-3 rounded-xl ${bgColor}`}>
          <Icon className="text-white" size={20} />
        </div>
        {trend !== undefined && (
          <div className={`flex items-center text-xs font-bold ${trend >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {trend >= 0 ? <FaArrowUp className="mr-0.5" size={10} /> : <FaArrowDown className="mr-0.5" size={10} />}
            {Math.abs(trend)}%
          </div>
        )}
        {alert && <FaExclamationTriangle className="text-rose-500" size={16} />}
      </div>
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">{title}</p>
      <p className="text-2xl font-bold text-slate-800">{value}</p>
      {subtitle && <p className="text-xs text-slate-400 mt-1">{subtitle}</p>}
    </div>
  );

  const ActionCard = ({ title, description, icon: Icon, color, onClick }) => (
    <div 
      onClick={onClick}
      className="bg-white rounded-xl p-4 border border-slate-200 hover:shadow-lg hover:border-slate-300 transition-all duration-200 cursor-pointer group"
    >
      <div className="flex items-center gap-3">
        <div className={`p-3 rounded-xl ${color} group-hover:scale-110 transition-transform`}>
          <Icon className="text-white" size={18} />
        </div>
        <div>
          <h3 className="font-semibold text-slate-800">{title}</h3>
          <p className="text-xs text-slate-500">{description}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-6 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
          <p className="text-sm text-slate-500">
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>

        {/* Key Metrics - What needs attention */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard
            title="Total Outstanding"
            value={`₹${totalOutstanding.toLocaleString('en-IN')}`}
            icon={FaRupeeSign}
            bgColor="bg-gradient-to-br from-amber-500 to-amber-600"
            subtitle="Credit to collect"
            onClick={() => navigate('/credit-management')}
          />
          <StatCard
            title="Overdue Credits"
            value={totalOverdue}
            icon={FaExclamationTriangle}
            bgColor="bg-gradient-to-br from-rose-500 to-rose-600"
            subtitle="Need immediate attention"
            onClick={() => navigate('/credit-management')}
            alert={totalOverdue > 0}
          />
          <StatCard
            title="Pending Cheques"
            value={pendingCheques}
            icon={FaFileInvoice}
            bgColor="bg-gradient-to-br from-violet-500 to-violet-600"
            subtitle={`₹${pendingChequeAmount.toLocaleString('en-IN')}`}
            onClick={() => navigate('/cheques')}
          />
          <StatCard
            title="Active Dispatches"
            value={activeDispatches}
            icon={FaTruck}
            bgColor="bg-gradient-to-br from-sky-500 to-sky-600"
            subtitle="On the road"
            onClick={() => navigate('/dispatch')}
          />
        </div>

        {/* Today's Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Card className="border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-700">Today's Counter Sales</h3>
              <FaCalendarAlt className="text-slate-400" />
            </div>
            <div className="text-3xl font-bold text-emerald-600 mb-2">
              ₹{todayCounterSales.toLocaleString('en-IN')}
            </div>
            <div className="text-sm text-slate-500">
              {stats.counterSales?.summary?.totalOrders || 0} orders • {stats.counterSales?.summary?.paidOrders || 0} paid
            </div>
            <button 
              onClick={() => navigate('/counter-sales')}
              className="mt-3 text-sm font-medium text-slate-600 hover:text-slate-800"
            >
              View Details →
            </button>
          </Card>

          <Card className="border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-700">Today's Expenses</h3>
              <FaMoneyBillWave className="text-slate-400" />
            </div>
            <div className="text-3xl font-bold text-rose-600 mb-2">
              ₹{todayExpenses.toLocaleString('en-IN')}
            </div>
            <div className="text-sm text-slate-500">
              {stats.expenses?.count || 0} expense entries
            </div>
            <button 
              onClick={() => navigate('/expenses')}
              className="mt-3 text-sm font-medium text-slate-600 hover:text-slate-800"
            >
              View Details →
            </button>
          </Card>

          <Card className="border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-700">Net Position (Today)</h3>
              <FaChartLine className="text-slate-400" />
            </div>
            <div className={`text-3xl font-bold mb-2 ${(todayCounterSales - todayExpenses) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              ₹{(todayCounterSales - todayExpenses).toLocaleString('en-IN')}
            </div>
            <div className="text-sm text-slate-500">
              Sales minus Expenses
            </div>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          {/* Cheque Status */}
          <Card title="Cheque Status (Last 30 Days)" className="border border-slate-200">
            {chequeStatusData.length > 0 ? (
              <div className="flex items-center">
                <ResponsiveContainer width="50%" height={180}>
                  <PieChart>
                    <Pie
                      data={chequeStatusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {chequeStatusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-3">
                  {chequeStatusData.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }}></div>
                        <span className="text-sm font-medium text-slate-600">{item.name}</span>
                      </div>
                      <span className="text-sm font-bold text-slate-800">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400">No cheque data available</div>
            )}
          </Card>

          {/* Dispatch Status */}
          <Card title="Dispatch Status" className="border border-slate-200">
            {dispatchStatusData.length > 0 ? (
              <div className="flex items-center">
                <ResponsiveContainer width="50%" height={180}>
                  <PieChart>
                    <Pie
                      data={dispatchStatusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {dispatchStatusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-3">
                  {dispatchStatusData.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }}></div>
                        <span className="text-sm font-medium text-slate-600">{item.name}</span>
                      </div>
                      <span className="text-sm font-bold text-slate-800">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400">No dispatch data available</div>
            )}
          </Card>
        </div>

        {/* Overdue Credits Alert */}
        {Array.isArray(stats.overdueCredits) && stats.overdueCredits.length > 0 && (
          <Card title="⚠️ Overdue Credits - Needs Attention" className="border border-rose-200 bg-rose-50 mb-6">
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {stats.overdueCredits.slice(0, 5).map((credit, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 bg-white rounded-lg border border-rose-100">
                  <div>
                    <div className="font-semibold text-slate-800">{credit.partyName || 'Unknown'}</div>
                    <div className="text-xs text-slate-500">{credit.partyType} • {credit.daysPastDue || 0} days overdue</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-rose-600">₹{(credit.outstandingBalance || 0).toLocaleString('en-IN')}</div>
                    <button 
                      onClick={() => navigate('/credit-management')}
                      className="text-xs text-slate-500 hover:text-slate-700"
                    >
                      View →
                    </button>
                  </div>
                </div>
              ))}
              {stats.overdueCredits.length > 5 && (
                <button 
                  onClick={() => navigate('/credit-management')}
                  className="w-full py-2 text-sm font-medium text-rose-600 hover:text-rose-700"
                >
                  View all {stats.overdueCredits.length} overdue credits →
                </button>
              )}
            </div>
          </Card>
        )}

        {/* Quick Actions */}
        <Card title="Quick Actions" className="border border-slate-200">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <ActionCard
              title="New Dispatch"
              description="Create dispatch"
              icon={FaTruck}
              color="bg-sky-500"
              onClick={() => navigate('/dispatch')}
            />
            <ActionCard
              title="Stock Intake"
              description="Add new stock"
              icon={FaBoxOpen}
              color="bg-emerald-500"
              onClick={() => navigate('/stock-intake')}
            />
            <ActionCard
              title="Counter Sales"
              description="Process orders"
              icon={FaStore}
              color="bg-violet-500"
              onClick={() => navigate('/counter-sales')}
            />
            <ActionCard
              title="Add Expense"
              description="Record expense"
              icon={FaMoneyBillWave}
              color="bg-rose-500"
              onClick={() => navigate('/expenses')}
            />
          </div>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;