/**
 * Dashboard Page
 * Clean, focused daily operations dashboard for beverage distribution
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FaTruck, FaRupeeSign, FaClock, FaCheckCircle, 
  FaExclamationTriangle, FaArrowRight, FaCalendarDay,
  FaMoneyBillWave, FaCreditCard, FaMoneyCheck, FaBoxOpen,
  FaUserClock, FaRoute, FaClipboardList, FaSync
} from 'react-icons/fa';
import api from '../services/api';
import { toast } from 'react-toastify';

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const today = new Date().toISOString().split('T')[0];
  
  const [stats, setStats] = useState({
    // Today's Collections
    todayCash: 0,
    todayCredit: 0,
    todayCheque: 0,
    todayTotal: 0,
    collectionsCount: 0,
    
    // Dispatch Status
    activeDispatches: 0,
    completedDispatches: 0,
    pendingReturns: 0,
    
    // Drivers
    totalDrivers: 0,
    activeDrivers: 0,
    
    // Stock Alerts
    lowStockCount: 0,
    outOfStockCount: 0,
    totalStockValue: 0,
    
    // Pending Actions
    pendingCheques: 0,
    pendingCredits: 0,
    unverifiedCollections: 0,
    pendingBifurcation: 0
  });

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      // Fetch all data in parallel for better performance
      const [collectionsRes, dispatchRes, dispatchStatsRes, driversRes, stockRes, chequesRes] = await Promise.all([
        // Today's cash collections summary
        api.get(`/cash-collections?startDate=${today}&endDate=${today}`).catch(() => ({ data: { data: { items: [], summary: {} } } })),
        // Today's dispatches
        api.get(`/dispatches?startDate=${today}&endDate=${today}`).catch(() => ({ data: { data: [] } })),
        // Dispatch stats
        api.get(`/dispatches/stats?startDate=${today}&endDate=${today}`).catch(() => ({ data: { data: {} } })),
        // All drivers
        api.get('/drivers').catch(() => ({ data: { data: [] } })),
        // Stock summary
        api.get('/stock/available/summary').catch(() => ({ data: { data: [] } })),
        // Pending cheques
        api.get('/cheques?status=Pending').catch(() => ({ data: { data: { items: [] } } }))
      ]);
      
      const collectionsData = collectionsRes.data?.data || {};
      const collections = collectionsData.items || [];
      const summary = collectionsData.summary || {};
      
      const dispatches = dispatchRes.data?.data || [];
      const todayDispatches = dispatches;
      const dispatchStats = dispatchStatsRes.data?.data || {};
      
      const drivers = driversRes.data?.data || driversRes.data || [];
      
      const stockItems = stockRes.data?.data || [];
      
      const pendingCheques = chequesRes.data?.data?.items || chequesRes.data?.data || [];
      
      // Calculate today's totals
      const todayCash = summary.totalCash || collections.reduce((sum, c) => sum + (c.cashCollected || 0), 0);
      const todayCredit = summary.totalCredit || collections.reduce((sum, c) => sum + (c.creditAmount || 0), 0);
      const todayCheque = summary.totalCheque || collections.reduce((sum, c) => sum + (c.chequeAmount || 0), 0);
      
      // Stock calculations
      const lowStockItems = stockItems.filter(s => s.totalQuantity > 0 && s.totalQuantity < 10);
      const outOfStockItems = stockItems.filter(s => s.totalQuantity <= 0);
      const totalStockValue = stockItems.reduce((sum, s) => sum + (s.totalValue || 0), 0);
      
      // Active drivers (those with active dispatches today)
      const activeDriverIds = new Set(todayDispatches.filter(d => d.status === 'Active').map(d => d.driverId?._id || d.driverId));
      
      // Pending actions
      const unverified = collections.filter(c => c.status !== 'Verified' && c.status !== 'Reconciled');
      const pendingBifurcation = collections.filter(c => c.bifurcationStatus === 'Pending');
      
      setStats({
        todayCash,
        todayCredit,
        todayCheque,
        todayTotal: todayCash + todayCredit + todayCheque,
        collectionsCount: collections.length,
        
        activeDispatches: todayDispatches.filter(d => d.status === 'Active').length,
        completedDispatches: todayDispatches.filter(d => d.status === 'Completed').length,
        pendingReturns: todayDispatches.filter(d => d.status === 'Active' && !d.isFinalized).length,
        
        totalDrivers: drivers.length,
        activeDrivers: activeDriverIds.size,
        
        lowStockCount: lowStockItems.length,
        outOfStockCount: outOfStockItems.length,
        totalStockValue,
        
        pendingCheques: Array.isArray(pendingCheques) ? pendingCheques.length : 0,
        pendingCredits: summary.pendingCredits || 0,
        unverifiedCollections: unverified.length,
        pendingBifurcation: pendingBifurcation.length
      });
      
    } catch (error) {
      console.error('Dashboard error:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchDashboardData();
    setRefreshing(false);
    toast.success('Dashboard refreshed');
  };

  const formatCurrency = (amount) => `₹${(amount || 0).toLocaleString('en-IN')}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-slate-800 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 font-medium">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-7xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
            <p className="text-slate-500 text-sm flex items-center gap-2">
              <FaCalendarDay className="text-slate-400" />
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-colors disabled:opacity-50"
          >
            <FaSync className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {/* Today's Collection Summary - Primary Focus */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FaRupeeSign className="text-emerald-600" />
              Today's Collection
            </h2>
            <span className="text-sm text-slate-500">{stats.collectionsCount} submissions</span>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* Total Collection */}
            <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl p-4 text-white">
              <p className="text-slate-300 text-xs font-medium mb-1">TOTAL COLLECTION</p>
              <p className="text-2xl font-bold">{formatCurrency(stats.todayTotal)}</p>
            </div>
            
            {/* Cash */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <FaMoneyBillWave className="text-emerald-600" size={14} />
                <p className="text-emerald-700 text-xs font-medium">CASH</p>
              </div>
              <p className="text-xl font-bold text-emerald-800">{formatCurrency(stats.todayCash)}</p>
            </div>
            
            {/* Credit */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <FaCreditCard className="text-amber-600" size={14} />
                <p className="text-amber-700 text-xs font-medium">CREDIT</p>
              </div>
              <p className="text-xl font-bold text-amber-800">{formatCurrency(stats.todayCredit)}</p>
            </div>
            
            {/* Cheque */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1">
                <FaMoneyCheck className="text-blue-600" size={14} />
                <p className="text-blue-700 text-xs font-medium">CHEQUE</p>
              </div>
              <p className="text-xl font-bold text-blue-800">{formatCurrency(stats.todayCheque)}</p>
            </div>
          </div>
        </div>

        {/* Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          
          {/* Dispatch Status */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <FaTruck className="text-blue-600" />
                Today's Dispatches
              </h2>
              <button 
                onClick={() => navigate('/driver-dispatch')}
                className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                View All <FaArrowRight size={10} />
              </button>
            </div>
            
            <div className="grid grid-cols-3 gap-3">
              <div className="text-center p-4 bg-blue-50 rounded-lg">
                <FaRoute className="mx-auto text-blue-600 mb-2" size={20} />
                <p className="text-2xl font-bold text-blue-800">{stats.activeDispatches}</p>
                <p className="text-xs text-blue-600 font-medium">Active</p>
              </div>
              <div className="text-center p-4 bg-emerald-50 rounded-lg">
                <FaCheckCircle className="mx-auto text-emerald-600 mb-2" size={20} />
                <p className="text-2xl font-bold text-emerald-800">{stats.completedDispatches}</p>
                <p className="text-xs text-emerald-600 font-medium">Completed</p>
              </div>
              <div className="text-center p-4 bg-amber-50 rounded-lg">
                <FaClock className="mx-auto text-amber-600 mb-2" size={20} />
                <p className="text-2xl font-bold text-amber-800">{stats.pendingReturns}</p>
                <p className="text-xs text-amber-600 font-medium">Pending Return</p>
              </div>
            </div>
            
            <div className="mt-4 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Active Drivers</span>
                <span className="font-bold text-slate-800">{stats.activeDrivers} / {stats.totalDrivers}</span>
              </div>
            </div>
          </div>

          {/* Pending Actions - Important Alerts */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
              <FaClipboardList className="text-rose-600" />
              Pending Actions
            </h2>
            
            <div className="space-y-3">
              {/* Unverified Collections */}
              {stats.unverifiedCollections > 0 && (
                <button 
                  onClick={() => navigate('/cash-collections')}
                  className="w-full flex items-center justify-between p-3 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-rose-500 rounded-full flex items-center justify-center">
                      <span className="text-white font-bold text-sm">{stats.unverifiedCollections}</span>
                    </div>
                    <span className="text-rose-800 font-medium">Unverified Collections</span>
                  </div>
                  <FaArrowRight className="text-rose-400" />
                </button>
              )}
              
              {/* Pending Bifurcation */}
              {stats.pendingBifurcation > 0 && (
                <button 
                  onClick={() => navigate('/cash-collections')}
                  className="w-full flex items-center justify-between p-3 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-amber-500 rounded-full flex items-center justify-center">
                      <span className="text-white font-bold text-sm">{stats.pendingBifurcation}</span>
                    </div>
                    <span className="text-amber-800 font-medium">Pending Bifurcation</span>
                  </div>
                  <FaArrowRight className="text-amber-400" />
                </button>
              )}
              
              {/* Pending Cheques */}
              {stats.pendingCheques > 0 && (
                <button 
                  onClick={() => navigate('/cheque-management')}
                  className="w-full flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center">
                      <span className="text-white font-bold text-sm">{stats.pendingCheques}</span>
                    </div>
                    <span className="text-blue-800 font-medium">Pending Cheques</span>
                  </div>
                  <FaArrowRight className="text-blue-400" />
                </button>
              )}
              
              {/* All Clear */}
              {stats.unverifiedCollections === 0 && stats.pendingBifurcation === 0 && stats.pendingCheques === 0 && (
                <div className="flex items-center justify-center p-6 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <FaCheckCircle className="text-emerald-500 mr-2" />
                  <span className="text-emerald-700 font-medium">All caught up! No pending actions.</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stock Alerts */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FaBoxOpen className="text-purple-600" />
              Stock Overview
            </h2>
            <button 
              onClick={() => navigate('/stock-intake')}
              className="text-sm text-purple-600 hover:text-purple-700 flex items-center gap-1"
            >
              Manage Stock <FaArrowRight size={10} />
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
              <p className="text-purple-600 text-xs font-medium mb-1">TOTAL STOCK VALUE</p>
              <p className="text-xl font-bold text-purple-800">{formatCurrency(stats.totalStockValue)}</p>
            </div>
            
            {stats.lowStockCount > 0 ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                <div className="flex items-center gap-2 mb-1">
                  <FaExclamationTriangle className="text-amber-500" size={12} />
                  <p className="text-amber-600 text-xs font-medium">LOW STOCK ITEMS</p>
                </div>
                <p className="text-xl font-bold text-amber-800">{stats.lowStockCount}</p>
              </div>
            ) : (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="flex items-center gap-2 mb-1">
                  <FaCheckCircle className="text-emerald-500" size={12} />
                  <p className="text-emerald-600 text-xs font-medium">STOCK STATUS</p>
                </div>
                <p className="text-sm font-bold text-emerald-800">All items in stock</p>
              </div>
            )}
            
            {stats.outOfStockCount > 0 ? (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg">
                <div className="flex items-center gap-2 mb-1">
                  <FaExclamationTriangle className="text-rose-500" size={12} />
                  <p className="text-rose-600 text-xs font-medium">OUT OF STOCK</p>
                </div>
                <p className="text-xl font-bold text-rose-800">{stats.outOfStockCount}</p>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500 text-xs font-medium mb-1">OUT OF STOCK</p>
                <p className="text-xl font-bold text-slate-800">0</p>
              </div>
            )}
          </div>
        </div>

        {/* Quick Navigation */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            onClick={() => navigate('/cash-collections')}
            className="p-4 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-emerald-300 hover:shadow-md transition-all text-left"
          >
            <FaMoneyBillWave className="text-emerald-600 mb-2" size={24} />
            <p className="font-semibold text-slate-800">Cash Collections</p>
            <p className="text-xs text-slate-500">View & verify</p>
          </button>
          
          <button
            onClick={() => navigate('/driver-dispatch')}
            className="p-4 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-300 hover:shadow-md transition-all text-left"
          >
            <FaTruck className="text-blue-600 mb-2" size={24} />
            <p className="font-semibold text-slate-800">Driver Dispatch</p>
            <p className="text-xs text-slate-500">Manage dispatches</p>
          </button>
          
          <button
            onClick={() => navigate('/credit-management')}
            className="p-4 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-amber-300 hover:shadow-md transition-all text-left"
          >
            <FaCreditCard className="text-amber-600 mb-2" size={24} />
            <p className="font-semibold text-slate-800">Credit Management</p>
            <p className="text-xs text-slate-500">Track credits</p>
          </button>
          
          <button
            onClick={() => navigate('/reports')}
            className="p-4 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-purple-300 hover:shadow-md transition-all text-left"
          >
            <FaUserClock className="text-purple-600 mb-2" size={24} />
            <p className="font-semibold text-slate-800">Reports</p>
            <p className="text-xs text-slate-500">Analytics & insights</p>
          </button>
        </div>
        
      </div>
    </div>
  );
};

export default Dashboard;
