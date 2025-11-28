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
        o.customerPhone?.includes(term)
      );
    }

    setFilteredOrders(filtered);
  };

  const getStatusBadge = (order) => {
    if (order.paymentStatus === 'Paid') {
      return <span className="badge-success">Paid</span>;
    }
    if (order.status === 'Approved') {
      return <span className="badge-info">Approved - Pending Payment</span>;
    }
    return <span className="badge-warning">Pending Approval</span>;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-slate-800 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-white">Counter Sale Admin</h1>
              <p className="text-sm text-slate-300">Welcome, {admin.username}</p>
            </div>
            <button
              onClick={onLogout}
              className="btn-danger"
            >
              Logout
            </button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
          <div className="stat-card">
            <div className="stat-label">Total Orders</div>
            <div className="stat-value">{stats.totalOrders}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Pending</div>
            <div className="stat-value text-amber-600">{stats.pendingOrders}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Approved</div>
            <div className="stat-value text-sky-600">{stats.approvedOrders}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Paid</div>
            <div className="stat-value text-emerald-600">{stats.paidOrders}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Revenue</div>
            <div className="stat-value text-slate-800">₹{stats.totalRevenue.toLocaleString()}</div>
          </div>
        </div>

        {/* Filters */}
        <div className="card p-6 mb-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            {/* Search */}
            <div className="flex-1">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by order number, customer name, or phone..."
                className="input"
              />
            </div>

            {/* Status Filter */}
            <div className="flex space-x-2">
              {['All', 'Pending', 'Approved', 'Paid'].map(status => (
                <button
                  key={status}
                  onClick={() => setFilter(status)}
                  className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                    filter === status
                      ? 'bg-slate-800 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Orders List */}
        {loading ? (
          <div className="text-center py-12">
            <div className="loading-spinner h-12 w-12 mx-auto"></div>
            <p className="text-slate-500 mt-4">Loading orders...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="card p-12">
            <div className="empty-state">
              <svg className="empty-state-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="empty-state-text">No orders found</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredOrders.map(order => (
              <div key={order._id} className="card-hover overflow-hidden">
                <div className="p-6">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between">
                    {/* Order Info */}
                    <div className="flex-1">
                      <div className="flex items-center space-x-3 mb-2">
                        <h3 className="text-lg font-bold text-slate-800">#{order.orderNumber}</h3>
                        {getStatusBadge(order)}
                      </div>
                      <div className="text-sm text-slate-600 space-y-1">
                        <div><span className="font-medium text-slate-700">Customer:</span> {order.customerName}</div>
                        <div><span className="font-medium text-slate-700">Phone:</span> {order.customerPhone}</div>
                        <div><span className="font-medium text-slate-700">Type:</span> {order.customerType}</div>
                        <div><span className="font-medium text-slate-700">Items:</span> {order.items.reduce((sum, item) => sum + item.quantity, 0)} products</div>
                        <div><span className="font-medium text-slate-700">Date:</span> {new Date(order.createdAt).toLocaleString('en-IN')}</div>
                      </div>
                      {order.totalAmount > 0 && (
                        <div className="mt-3">
                          <span className="text-2xl font-bold text-slate-900">₹{order.totalAmount.toFixed(2)}</span>
                          {order.paymentStatus === 'Paid' && order.paymentDetails && (
                            <span className="ml-3 text-sm text-emerald-600">
                              ✓ Paid via {order.paymentDetails.paymentType}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="mt-4 md:mt-0 md:ml-6">
                      <button
                        onClick={() => navigate(`/admin/order/${order._id}`)}
                        className="btn-primary w-full md:w-auto"
                      >
                        {order.status === 'Pending' ? 'Review & Approve' : 'View Details'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
