import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const AdminDashboard = ({ admin, onLogout }) => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All'); // All, Pending, Approved, Paid
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState({
    totalOrders: 0,
    pendingOrders: 0,
    approvedOrders: 0,
    paidOrders: 0,
    totalRevenue: 0
  });

  useEffect(() => {
    fetchOrders();
    fetchStats();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [orders, filter, searchTerm]);

  const fetchOrders = async () => {
    try {
      const response = await axios.get('/api/counter-sale/admin/orders', {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      setOrders(response.data.orders);
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await axios.get('/api/counter-sale/admin/stats', {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      setStats(response.data.stats);
    } catch (err) {
      console.error('Error fetching stats:', err);
    }
  };

  const applyFilters = () => {
    let filtered = orders;

    // Status filter
    if (filter !== 'All') {
      if (filter === 'Pending') {
        filtered = filtered.filter(o => o.status === 'Pending');
      } else if (filter === 'Approved') {
        filtered = filtered.filter(o => o.status === 'Approved' && o.paymentStatus === 'Credited');
      } else if (filter === 'Paid') {
        filtered = filtered.filter(o => o.paymentStatus === 'Paid');
      }
    }

    // Search filter
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(o =>
        o.orderNumber?.toLowerCase().includes(term) ||
        o.customerName?.toLowerCase().includes(term) ||
        o.customerPhone?.includes(term) ||
        o.whoCreated?.toLowerCase().includes(term)
      );
    }

    setFilteredOrders(filtered);
  };

  const getStatusConfig = (order) => {
    if (order.status === 'Pending') {
      return { label: 'Pending', bg: 'bg-amber-500', icon: '○' };
    }
    if (order.paymentStatus === 'Paid') {
      return { label: 'Paid', bg: 'bg-emerald-500', icon: '✓' };
    }
    if (order.status === 'Approved') {
      return { label: 'Approved', bg: 'bg-sky-500', icon: '◎' };
    }
    return { label: 'Pending', bg: 'bg-amber-500', icon: '○' };
  };

  const formatItemCount = (value) => {
    const numericValue = Number(value) || 0;
    const roundedValue = Math.round(numericValue * 100) / 100;
    return Number.isInteger(roundedValue) ? String(roundedValue) : roundedValue.toFixed(2);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Compact Header */}
      <header className="bg-gray-900 sticky top-0 z-50 safe-area-top">
        <div className="px-3 py-2.5 sm:px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">CS</span>
              </div>
              <div className="hidden xs:block">
                <h1 className="text-sm font-semibold text-white leading-tight">Counter Sale</h1>
                <p className="text-[10px] text-gray-400">{admin.username}</p>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate('/admin/create-order')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-medium rounded-lg transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                </svg>
                <span className="hidden sm:inline">New Order</span>
              </button>
              <button
                onClick={onLogout}
                className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                title="Logout"
              >
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Stats Row - Horizontal Scroll on Mobile */}
        <div className="px-3 pb-2.5 sm:px-4">
          <div className="flex gap-2 overflow-x-auto hide-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
            {[
              { label: 'Total', value: stats.totalOrders, color: 'bg-gray-800' },
              { label: 'Pending', value: stats.pendingOrders, color: 'bg-amber-500/20 text-amber-400' },
              { label: 'Approved', value: stats.approvedOrders, color: 'bg-sky-500/20 text-sky-400' },
              { label: 'Paid', value: stats.paidOrders, color: 'bg-emerald-500/20 text-emerald-400' },
              { label: 'Revenue', value: `₹${(stats.totalRevenue/1000).toFixed(1)}K`, color: 'bg-gray-800' },
            ].map((stat, i) => (
              <div key={i} className={`flex-shrink-0 px-3 py-1.5 rounded-lg ${stat.color}`}>
                <div className="text-[10px] text-gray-400 uppercase tracking-wide">{stat.label}</div>
                <div className="text-sm font-bold text-white">{stat.value}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* Search & Filter Bar */}
      <div className="sticky top-[88px] z-40 bg-gray-50 border-b border-gray-200 px-3 py-2.5 sm:px-4">
        <div className="flex gap-2">
          {/* Search */}
          <div className="flex-1 relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search orders, customers, or creators..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-300"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex gap-1 overflow-x-auto hide-scrollbar">
            {['All', 'Pending', 'Approved', 'Paid'].map(status => (
              <button
                key={status}
                onClick={() => setFilter(status)}
                className={`flex-shrink-0 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  filter === status
                    ? 'bg-gray-900 text-white'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Orders List */}
      <main className="px-3 py-3 sm:px-4 pb-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-10 h-10 border-3 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div>
            <p className="mt-3 text-sm text-gray-500">Loading orders...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-gray-600 font-medium">No orders found</p>
            <p className="text-sm text-gray-400 mt-1">Try adjusting your search or filter</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredOrders.map(order => {
              const status = getStatusConfig(order);
              const totalItems = order.items.reduce((sum, item) => sum + item.quantity, 0);
              
              return (
                <div 
                  key={order._id} 
                  onClick={() => navigate(`/admin/order/${order._id}`)}
                  className="bg-white rounded-xl border border-gray-200 overflow-hidden active:bg-gray-50 transition-colors cursor-pointer"
                >
                  <div className="p-3">
                    {/* Top Row: Order # + Status */}
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-900">#{order.orderNumber}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium text-white ${status.bg}`}>
                          {status.icon} {status.label}
                        </span>
                      </div>
                      {order.totalAmount > 0 && (
                        <span className="font-bold text-gray-900">₹{Math.round(order.totalAmount || 0).toLocaleString('en-IN')}</span>
                      )}
                    </div>

                    {/* Customer Info Row */}
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2 text-gray-600 min-w-0">
                        <span className="truncate font-medium">{order.customerName}</span>
                        <span className="text-gray-300">|</span>
                        <span className="text-gray-500 flex-shrink-0">{order.customerPhone}</span>
                      </div>
                      <span className="text-xs text-gray-400 flex-shrink-0 ml-2">
                        {formatItemCount(totalItems)} items
                      </span>
                    </div>

                    {/* Bottom Row: Type + Date + CreatedBy + Action Hint */}
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100">
                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span className="px-2 py-0.5 bg-gray-100 rounded-md">{order.customerType}</span>
                        <span>{new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                        {order.whoCreated && (
                          <span className="px-2 py-0.5 bg-gray-900 text-white rounded-md font-medium">{order.whoCreated}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-xs text-gray-400">
                        <span>{order.status === 'Pending' ? 'Review' : 'View'}</span>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Paid indicator bar */}
                  {order.paymentStatus === 'Paid' && (
                    <div className="h-0.5 bg-emerald-500"></div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default AdminDashboard;
