/**
 * Reports Page
 * Focused analytics for beverage distribution business
 * Shows: Collection Summary, Driver Performance, Top Products, Outstanding Credits
 */

import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import { 
  BarChart, Bar, PieChart, Pie, 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { 
  FaFileDownload, FaCalendarAlt, FaRupeeSign, FaTruck, FaBoxes,
  FaMoneyBillWave, FaCreditCard, FaMoneyCheck, FaUserTie, FaSync
} from 'react-icons/fa';
import api from '../services/api';

const Reports = () => {
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('collections');
  
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().setDate(new Date().getDate() - 7)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });
  
  const [data, setData] = useState({
    collections: [],
    summary: {
      totalCash: 0,
      totalCredit: 0,
      totalCheque: 0,
      totalCollection: 0,
      collectionCount: 0
    },
    driverStats: [],
    topProducts: [],
    pendingCredits: []
  });

  useEffect(() => {
    fetchReportData();
  }, [dateRange]);

  const fetchReportData = async () => {
    try {
      setLoading(true);
      
      // Fetch collections for date range
      const collectionsRes = await api.get(`/cash-collections?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}&limit=1000`)
        .catch(() => ({ data: { data: { items: [], summary: {} } } }));
      const collectionsData = collectionsRes.data?.data || {};
      const collections = collectionsData.items || [];
      const summary = collectionsData.summary || {};
      
      // Calculate driver-wise stats from collections
      const driverMap = {};
      collections.forEach(c => {
        const driverId = c.driverId?._id || c.driverId;
        const driverName = c.driverId?.name || c.driverName || 'Unknown';
        
        if (!driverMap[driverId]) {
          driverMap[driverId] = {
            driverId,
            driverName,
            totalCash: 0,
            totalCredit: 0,
            totalCheque: 0,
            totalCollection: 0,
            submissionCount: 0
          };
        }
        
        driverMap[driverId].totalCash += c.cashCollected || 0;
        driverMap[driverId].totalCredit += c.creditAmount || 0;
        driverMap[driverId].totalCheque += c.chequeAmount || 0;
        driverMap[driverId].totalCollection += (c.cashCollected || 0) + (c.creditAmount || 0) + (c.chequeAmount || 0);
        driverMap[driverId].submissionCount += 1;
      });
      
      const driverStats = Object.values(driverMap).sort((a, b) => b.totalCollection - a.totalCollection);
      
      // Fetch pending credits
      const creditsRes = await api.get('/credit-management?status=Pending&limit=100')
        .catch(() => ({ data: { data: { items: [] } } }));
      const pendingCredits = creditsRes.data?.data?.items || creditsRes.data?.data || [];
      
      // Fetch top products from dispatches
      const dispatchRes = await api.get(`/dispatches?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}`)
        .catch(() => ({ data: { data: [] } }));
      const dispatches = dispatchRes.data?.data || [];
      
      // Calculate product stats from dispatches
      const productMap = {};
      dispatches.forEach(dispatch => {
        const items = dispatch.pickListItems || dispatch.manualProducts || [];
        items.forEach(item => {
          const productName = item.productName || item.product?.brandFullName || 'Unknown';
          const key = productName;
          
          if (!productMap[key]) {
            productMap[key] = {
              name: productName,
              totalQty: 0,
              totalValue: 0
            };
          }
          
          productMap[key].totalQty += item.quantity || item.qty || 0;
          productMap[key].totalValue += item.totalValue || (item.quantity * (item.mrp || 0)) || 0;
        });
      });
      
      const topProducts = Object.values(productMap)
        .sort((a, b) => b.totalValue - a.totalValue)
        .slice(0, 10);
      
      setData({
        collections,
        summary: {
          totalCash: summary.totalCash || collections.reduce((s, c) => s + (c.cashCollected || 0), 0),
          totalCredit: summary.totalCredit || collections.reduce((s, c) => s + (c.creditAmount || 0), 0),
          totalCheque: summary.totalCheque || collections.reduce((s, c) => s + (c.chequeAmount || 0), 0),
          totalCollection: (summary.totalCash || 0) + (summary.totalCredit || 0) + (summary.totalCheque || 0) ||
            collections.reduce((s, c) => s + (c.cashCollected || 0) + (c.creditAmount || 0) + (c.chequeAmount || 0), 0),
          collectionCount: collections.length
        },
        driverStats,
        topProducts,
        pendingCredits: Array.isArray(pendingCredits) ? pendingCredits : []
      });
      
    } catch (error) {
      console.error('Error loading report data:', error);
      toast.error('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => `₹${(amount || 0).toLocaleString('en-IN')}`;

  // Chart colors
  const COLORS = ['#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#ec4899'];
  
  // Pie chart data for payment breakdown
  const paymentPieData = useMemo(() => [
    { name: 'Cash', value: data.summary.totalCash, color: '#10b981' },
    { name: 'Credit', value: data.summary.totalCredit, color: '#f59e0b' },
    { name: 'Cheque', value: data.summary.totalCheque, color: '#3b82f6' }
  ].filter(d => d.value > 0), [data.summary]);

  const tabs = [
    { id: 'collections', label: 'Collection Summary', icon: FaRupeeSign },
    { id: 'drivers', label: 'Driver Performance', icon: FaTruck },
    { id: 'products', label: 'Top Products', icon: FaBoxes },
    { id: 'credits', label: 'Pending Credits', icon: FaCreditCard }
  ];

  const handleExport = () => {
    // Create CSV data based on active tab
    let csvContent = '';
    let filename = '';
    
    if (activeTab === 'collections') {
      csvContent = 'Date,Driver,Cash,Credit,Cheque,Total\n';
      data.collections.forEach(c => {
        csvContent += `${c.date || c.createdAt?.split('T')[0]},${c.driverId?.name || 'Unknown'},${c.cashCollected || 0},${c.creditAmount || 0},${c.chequeAmount || 0},${(c.cashCollected || 0) + (c.creditAmount || 0) + (c.chequeAmount || 0)}\n`;
      });
      filename = `collections_${dateRange.startDate}_to_${dateRange.endDate}.csv`;
    } else if (activeTab === 'drivers') {
      csvContent = 'Driver,Cash,Credit,Cheque,Total,Submissions\n';
      data.driverStats.forEach(d => {
        csvContent += `${d.driverName},${d.totalCash},${d.totalCredit},${d.totalCheque},${d.totalCollection},${d.submissionCount}\n`;
      });
      filename = `driver_performance_${dateRange.startDate}_to_${dateRange.endDate}.csv`;
    } else if (activeTab === 'products') {
      csvContent = 'Product,Total Qty,Total Value\n';
      data.topProducts.forEach(p => {
        csvContent += `${p.name},${p.totalQty},${p.totalValue}\n`;
      });
      filename = `top_products_${dateRange.startDate}_to_${dateRange.endDate}.csv`;
    } else if (activeTab === 'credits') {
      csvContent = 'Customer,Amount,Date,Driver\n';
      data.pendingCredits.forEach(c => {
        csvContent += `${c.customerName || 'Unknown'},${c.creditAmount || 0},${c.date || c.createdAt?.split('T')[0]},${c.driverId?.name || 'Unknown'}\n`;
      });
      filename = `pending_credits.csv`;
    }
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success('Report exported successfully');
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-7xl mx-auto">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 flex items-center"><span className="text-indigo-600 mr-1.5">■</span>Reports & Analytics</h1>
            <p className="text-slate-500 text-sm">Business insights and performance metrics</p>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Date Range */}
            <div className="flex items-center gap-2 bg-white rounded-lg border border-slate-200 p-2">
              <FaCalendarAlt className="text-slate-400" />
              <input
                type="date"
                value={dateRange.startDate}
                onChange={(e) => setDateRange(prev => ({ ...prev, startDate: e.target.value }))}
                className="text-sm border-none focus:outline-none"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={dateRange.endDate}
                onChange={(e) => setDateRange(prev => ({ ...prev, endDate: e.target.value }))}
                className="text-sm border-none focus:outline-none"
              />
            </div>
            
            <button
              onClick={fetchReportData}
              disabled={loading}
              className="p-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
            >
              <FaSync className={loading ? 'animate-spin' : ''} />
            </button>
            
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
            >
              <FaFileDownload />
              Export
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-gradient-to-br from-indigo-600 to-indigo-700 rounded-lg p-4 text-white">
            <p className="text-indigo-100 text-[11px] font-semibold mb-1 uppercase tracking-wider">TOTAL COLLECTION</p>
            <p className="text-2xl font-bold">{formatCurrency(data.summary.totalCollection)}</p>
            <p className="text-indigo-200 text-xs mt-1">{data.summary.collectionCount} submissions</p>
          </div>
          
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-1">
              <FaMoneyBillWave className="text-emerald-600" size={12} />
              <p className="text-emerald-700 text-xs font-medium">CASH</p>
            </div>
            <p className="text-xl font-bold text-emerald-800">{formatCurrency(data.summary.totalCash)}</p>
          </div>
          
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-1">
              <FaCreditCard className="text-amber-600" size={12} />
              <p className="text-amber-700 text-xs font-medium">CREDIT</p>
            </div>
            <p className="text-xl font-bold text-amber-800">{formatCurrency(data.summary.totalCredit)}</p>
          </div>
          
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-1">
              <FaMoneyCheck className="text-blue-600" size={12} />
              <p className="text-blue-700 text-xs font-medium">CHEQUE</p>
            </div>
            <p className="text-xl font-bold text-blue-800">{formatCurrency(data.summary.totalCheque)}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 mb-6">
          <div className="flex gap-1 p-2 border-b border-slate-200 overflow-x-auto">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
                  activeTab === tab.id 
                    ? 'bg-indigo-600 text-white rounded-lg' 
                    : 'text-slate-600 hover:bg-slate-50 rounded-lg'
                }`}
              >
                <tab.icon size={14} />
                {tab.label}
              </button>
            ))}
          </div>
          
          <div className="p-6">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : (
              <>
                {/* Collection Summary Tab */}
                {activeTab === 'collections' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Payment Breakdown Pie Chart */}
                      <div>
                        <h3 className="text-sm font-bold text-slate-700 mb-4">Payment Method Breakdown</h3>
                        {paymentPieData.length > 0 ? (
                          <ResponsiveContainer width="100%" height={250}>
                            <PieChart>
                              <Pie
                                data={paymentPieData}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={100}
                                paddingAngle={2}
                                dataKey="value"
                                label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                              >
                                {paymentPieData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip 
                                formatter={(value) => formatCurrency(value)}
                                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-64 flex items-center justify-center text-slate-400">No data available</div>
                        )}
                      </div>
                      
                      {/* Daily Collection Bar Chart */}
                      <div>
                        <h3 className="text-sm font-bold text-slate-700 mb-4">Daily Collection Trend</h3>
                        {data.collections.length > 0 ? (
                          <ResponsiveContainer width="100%" height={250}>
                            <BarChart data={(() => {
                              const dailyMap = {};
                              data.collections.forEach(c => {
                                const date = c.date || c.createdAt?.split('T')[0];
                                if (!dailyMap[date]) {
                                  dailyMap[date] = { date, total: 0 };
                                }
                                dailyMap[date].total += (c.cashCollected || 0) + (c.creditAmount || 0) + (c.chequeAmount || 0);
                              });
                              return Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
                            })()}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                              <YAxis tick={{ fontSize: 10 }} />
                              <Tooltip formatter={(value) => formatCurrency(value)} />
                              <Bar dataKey="total" fill="#1e293b" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-64 flex items-center justify-center text-slate-400">No data available</div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Driver Performance Tab */}
                {activeTab === 'drivers' && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
                      <FaUserTie className="text-slate-500" />
                      Driver-wise Collection ({data.driverStats.length} drivers)
                    </h3>
                    
                    {data.driverStats.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                              <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                              <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">DRIVER</th>
                              <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">CASH</th>
                              <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">CREDIT</th>
                              <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">CHEQUE</th>
                              <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">TOTAL</th>
                              <th className="text-center px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">SUBMISSIONS</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.driverStats.map((driver, idx) => (
                              <tr key={driver.driverId} className="hover:bg-indigo-50/40">
                                <td className="px-4 py-3 text-sm text-slate-500">{idx + 1}</td>
                                <td className="px-4 py-3 text-sm font-semibold text-slate-800">{driver.driverName}</td>
                                <td className="px-4 py-3 text-sm text-right text-emerald-700 font-medium">{formatCurrency(driver.totalCash)}</td>
                                <td className="px-4 py-3 text-sm text-right text-amber-700 font-medium">{formatCurrency(driver.totalCredit)}</td>
                                <td className="px-4 py-3 text-sm text-right text-blue-700 font-medium">{formatCurrency(driver.totalCheque)}</td>
                                <td className="px-4 py-3 text-sm text-right font-bold text-slate-800">{formatCurrency(driver.totalCollection)}</td>
                                <td className="px-4 py-3 text-sm text-center">
                                  <span className="px-2 py-1 bg-slate-100 rounded-full text-slate-600 font-medium">
                                    {driver.submissionCount}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-indigo-600 text-white">
                              <td colSpan="2" className="px-4 py-3 text-sm font-bold">TOTAL</td>
                              <td className="px-4 py-3 text-sm text-right font-bold">{formatCurrency(data.driverStats.reduce((s, d) => s + d.totalCash, 0))}</td>
                              <td className="px-4 py-3 text-sm text-right font-bold">{formatCurrency(data.driverStats.reduce((s, d) => s + d.totalCredit, 0))}</td>
                              <td className="px-4 py-3 text-sm text-right font-bold">{formatCurrency(data.driverStats.reduce((s, d) => s + d.totalCheque, 0))}</td>
                              <td className="px-4 py-3 text-sm text-right font-bold">{formatCurrency(data.driverStats.reduce((s, d) => s + d.totalCollection, 0))}</td>
                              <td className="px-4 py-3 text-sm text-center font-bold">{data.driverStats.reduce((s, d) => s + d.submissionCount, 0)}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <div className="text-center py-12 text-slate-400">No driver data available for selected period</div>
                    )}
                  </div>
                )}

                {/* Top Products Tab */}
                {activeTab === 'products' && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
                      <FaBoxes className="text-slate-500" />
                      Top Selling Products ({data.topProducts.length} products)
                    </h3>
                    
                    {data.topProducts.length > 0 ? (
                      <>
                        <div className="mb-6">
                          <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={data.topProducts.slice(0, 8)} layout="vertical">
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                              <XAxis type="number" tick={{ fontSize: 10 }} />
                              <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 10 }} />
                              <Tooltip formatter={(value) => formatCurrency(value)} />
                              <Bar dataKey="totalValue" fill="#1e293b" radius={[0, 4, 4, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                        
                        <div className="overflow-x-auto">
                          <table className="w-full">
                            <thead>
                              <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                                <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                                <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">PRODUCT</th>
                                <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">QUANTITY</th>
                                <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">VALUE</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {data.topProducts.map((product, idx) => (
                                <tr key={idx} className="hover:bg-indigo-50/40">
                                  <td className="px-4 py-3 text-sm text-slate-500">{idx + 1}</td>
                                  <td className="px-4 py-3 text-sm font-semibold text-slate-800">{product.name}</td>
                                  <td className="px-4 py-3 text-sm text-right font-medium text-slate-600">{product.totalQty}</td>
                                  <td className="px-4 py-3 text-sm text-right font-bold text-slate-800">{formatCurrency(product.totalValue)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-12 text-slate-400">No product data available for selected period</div>
                    )}
                  </div>
                )}

                {/* Pending Credits Tab */}
                {activeTab === 'credits' && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
                      <FaCreditCard className="text-amber-500" />
                      Pending Credits ({data.pendingCredits.length} entries)
                    </h3>
                    
                    {data.pendingCredits.length > 0 ? (
                      <>
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
                          <p className="text-amber-800 font-bold text-lg">
                            Total Outstanding: {formatCurrency(data.pendingCredits.reduce((s, c) => s + (c.creditAmount || c.amount || 0), 0))}
                          </p>
                        </div>
                        
                        <div className="overflow-x-auto">
                          <table className="w-full">
                            <thead>
                              <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                                <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                                <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">CUSTOMER</th>
                                <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">DRIVER</th>
                                <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">DATE</th>
                                <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">AMOUNT</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {data.pendingCredits.slice(0, 50).map((credit, idx) => (
                                <tr key={credit._id || idx} className="hover:bg-indigo-50/40">
                                  <td className="px-4 py-3 text-sm text-slate-500">{idx + 1}</td>
                                  <td className="px-4 py-3 text-sm font-semibold text-slate-800">{credit.customerName || 'Unknown'}</td>
                                  <td className="px-4 py-3 text-sm text-slate-600">{credit.driverId?.name || credit.driverName || 'Unknown'}</td>
                                  <td className="px-4 py-3 text-sm text-slate-500">{credit.date || credit.createdAt?.split('T')[0] || '-'}</td>
                                  <td className="px-4 py-3 text-sm text-right font-bold text-amber-700">{formatCurrency(credit.creditAmount || credit.amount)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        
                        {data.pendingCredits.length > 50 && (
                          <p className="text-center text-sm text-slate-500 mt-4">
                            Showing 50 of {data.pendingCredits.length} entries
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="text-center py-12">
                        <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                          <FaCreditCard className="text-emerald-500" size={24} />
                        </div>
                        <p className="text-slate-600 font-medium">No pending credits</p>
                        <p className="text-slate-400 text-sm">All credits have been collected</p>
                      </div>
                    )}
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

export default Reports;
