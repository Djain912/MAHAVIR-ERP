import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const MyOrders = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState(null);
  const [filter, setFilter] = useState('all'); // all, pending, approved, paid
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`/api/counter-sale/orders/customer/${user.customerId}`);
      setOrders(response.data.orders);
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusConfig = (order) => {
    if (order.paymentStatus === 'Paid') {
      return { 
        label: 'Paid', 
        bg: 'bg-emerald-500', 
        text: 'text-white',
        icon: '✓'
      };
    }
    if (order.status === 'Approved') {
      return { 
        label: 'Pay Now', 
        bg: 'bg-amber-500', 
        text: 'text-white',
        icon: '₹'
      };
    }
    return { 
      label: 'Pending', 
      bg: 'bg-slate-500', 
      text: 'text-white',
      icon: '...'
    };
  };

  const handleCancelOrder = async (orderId) => {
    if (!confirm('Cancel this order?')) return;
    try {
      await axios.delete(`/api/counter-sale/orders/${orderId}`);
      fetchOrders();
    } catch (err) {
      console.error('Error canceling order:', err);
    }
  };

  const filteredOrders = orders.filter(order => {
    if (filter === 'all') return true;
    if (filter === 'pending') return order.status === 'Pending';
    if (filter === 'approved') return order.status === 'Approved' && order.paymentStatus !== 'Paid';
    if (filter === 'paid') return order.paymentStatus === 'Paid';
    return true;
  });

  const totalStats = {
    total: orders.length,
    pending: orders.filter(o => o.status === 'Pending').length,
    toPay: orders.filter(o => o.status === 'Approved' && o.paymentStatus !== 'Paid').length,
    paid: orders.filter(o => o.paymentStatus === 'Paid').length
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      {/* Mobile-First Header */}
      <div className="bg-slate-800 text-white sticky top-0 z-50">
        <div className="px-4 py-3 safe-area-top">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-slate-700 rounded-full flex items-center justify-center text-lg font-bold">
                {user.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <div>
                <h1 className="text-lg font-semibold">My Orders</h1>
                <p className="text-xs text-slate-300">{user.name} • {user.customerType}</p>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
              title="Logout"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>

        {/* Quick Stats Filter Pills */}
        <div className="px-4 pb-3">
          <div className="flex gap-2 overflow-x-auto hide-scrollbar">
            <button 
              onClick={() => setFilter('all')}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filter === 'all' ? 'bg-white text-slate-800' : 'bg-slate-700 text-slate-300'
              }`}
            >
              All ({totalStats.total})
            </button>
            <button 
              onClick={() => setFilter('pending')}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filter === 'pending' ? 'bg-white text-slate-800' : 'bg-slate-700 text-slate-300'
              }`}
            >
              Pending ({totalStats.pending})
            </button>
            <button 
              onClick={() => setFilter('approved')}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filter === 'approved' ? 'bg-amber-500 text-white' : 'bg-slate-700 text-slate-300'
              }`}
            >
              To Pay ({totalStats.toPay})
            </button>
            <button 
              onClick={() => setFilter('paid')}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filter === 'paid' ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-300'
              }`}
            >
              Paid ({totalStats.paid})
            </button>
          </div>
        </div>
      </div>

      {/* Orders List */}
      <div className="px-4 py-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-12 h-12 border-4 border-slate-300 border-t-slate-800 rounded-full animate-spin"></div>
            <p className="mt-4 text-slate-500 text-sm">Loading orders...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-20 h-20 bg-slate-200 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-slate-600 font-medium">No orders found</p>
            <p className="text-slate-400 text-sm mt-1">
              {filter !== 'all' ? 'Try a different filter' : 'Create your first order'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map(order => {
              const status = getStatusConfig(order);
              const isExpanded = expandedOrder === order._id;
              const totalItems = order.items.reduce((sum, item) => sum + item.quantity, 0);
              
              return (
                <div 
                  key={order._id} 
                  className="bg-white rounded-xl shadow-sm overflow-hidden border border-slate-200"
                >
                  {/* Order Header - Tappable */}
                  <div 
                    onClick={() => setExpandedOrder(isExpanded ? null : order._id)}
                    className="p-4 cursor-pointer active:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-800">#{order.orderNumber}</span>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${status.bg} ${status.text}`}>
                            {status.icon} {status.label}
                          </span>
                        </div>
                        <p className="text-sm text-slate-500 mt-1">
                          {new Date(order.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                          <span className="mx-2">•</span>
                          {totalItems} items
                        </p>
                      </div>
                      <div className="flex items-center gap-2 ml-2">
                        {order.status === 'Approved' && order.totalAmount && (
                          <span className="font-bold text-slate-800">
                            ₹{order.totalAmount.toFixed(0)}
                          </span>
                        )}
                        <svg 
                          className={`w-5 h-5 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} 
                          fill="none" 
                          stroke="currentColor" 
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="border-t border-slate-100">
                      {/* Items */}
                      <div className="p-4 space-y-2">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-start py-2 border-b border-slate-50 last:border-0">
                            <div className="flex-1 min-w-0 pr-3">
                              <p className="text-sm font-medium text-slate-700 leading-tight">
                                {item.productName || 'Product'}
                              </p>
                              {item.productCode && (
                                <p className="text-xs text-slate-400 mt-0.5">
                                  Code: {item.productCode}
                                </p>
                              )}
                            </div>
                            <div className="text-right flex-shrink-0">
                              <p className="text-sm font-medium text-slate-800">
                                {order.status === 'Approved' && item.pricePerUnit 
                                  ? `₹${(item.pricePerUnit * item.quantity).toFixed(0)}`
                                  : `×${item.quantity}`
                                }
                              </p>
                              {order.status === 'Approved' && item.pricePerUnit && (
                                <p className="text-xs text-slate-400">
                                  ₹{item.pricePerUnit} × {item.quantity}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Total & Actions */}
                      <div className="bg-slate-50 px-4 py-3">
                        {order.status === 'Approved' && order.totalAmount && (
                          <div className="flex justify-between items-center mb-3">
                            <span className="text-slate-600 font-medium">Total Amount</span>
                            <span className="text-lg font-bold text-slate-800">₹{order.totalAmount.toFixed(2)}</span>
                          </div>
                        )}
                        
                        {/* Action Buttons */}
                        {order.status === 'Pending' && (
                          <div className="flex gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate('/order', { state: { editOrder: order } });
                              }}
                              className="flex-1 py-2.5 bg-slate-800 text-white rounded-lg text-sm font-medium active:bg-slate-900 transition-colors"
                            >
                              Edit Order
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCancelOrder(order._id);
                              }}
                              className="px-4 py-2.5 bg-rose-100 text-rose-600 rounded-lg text-sm font-medium active:bg-rose-200 transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        )}

                        {order.status === 'Approved' && order.paymentStatus !== 'Paid' && (
                          <div className="text-center">
                            <p className="text-xs text-amber-600">Payment pending at store</p>
                          </div>
                        )}

                        {order.paymentStatus === 'Paid' && (
                          <div className="flex items-center justify-center gap-2 text-emerald-600">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span className="text-sm font-medium">Payment Complete</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Profile Sheet */}
      {showProfile && (
        <div 
          className="fixed inset-0 bg-black/50 z-50"
          onClick={() => setShowProfile(false)}
        >
          <div 
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl safe-area-bottom animate-slide-in-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-10 h-1 bg-slate-300 rounded-full"></div>
            </div>
            
            {/* Profile Header */}
            <div className="px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center text-2xl font-bold text-white">
                  {user.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="flex-1">
                  <h2 className="text-xl font-semibold text-slate-800">{user.name}</h2>
                  <p className="text-slate-500 text-sm">{user.phone}</p>
                  <span className="inline-block mt-1 px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-medium rounded-full">
                    {user.customerType}
                  </span>
                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="px-6 py-4 grid grid-cols-3 gap-4 border-b border-slate-100">
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-800">{totalStats.total}</p>
                <p className="text-xs text-slate-500">Total Orders</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-emerald-600">{totalStats.paid}</p>
                <p className="text-xs text-slate-500">Completed</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-amber-600">{totalStats.toPay}</p>
                <p className="text-xs text-slate-500">Pending</p>
              </div>
            </div>

            {/* Menu Items */}
            <div className="px-4 py-4">
              <button
                onClick={() => {
                  setShowProfile(false);
                  navigate('/order');
                }}
                className="w-full flex items-center gap-4 p-4 hover:bg-slate-50 rounded-xl transition-colors"
              >
                <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center">
                  <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <span className="font-medium text-slate-700">Create New Order</span>
                <svg className="w-5 h-5 text-slate-400 ml-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>

              <button
                onClick={() => {
                  setShowProfile(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-4 p-4 hover:bg-rose-50 rounded-xl transition-colors text-rose-600"
              >
                <div className="w-10 h-10 bg-rose-100 rounded-full flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </div>
                <span className="font-medium">Logout</span>
              </button>
            </div>

            {/* Close button */}
            <div className="px-4 pb-4">
              <button
                onClick={() => setShowProfile(false)}
                className="w-full py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 safe-area-bottom z-40">
        <div className="flex">
          <button
            onClick={() => navigate('/my-orders')}
            className="flex-1 py-3 flex flex-col items-center text-slate-800"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="text-xs mt-1 font-medium">Orders</span>
          </button>
          <button
            onClick={() => navigate('/order')}
            className="flex-1 py-3 flex flex-col items-center text-slate-400"
          >
            <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center -mt-6 shadow-lg">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </div>
            <span className="text-xs mt-1 font-medium text-slate-800">New Order</span>
          </button>
          <button
            onClick={() => setShowProfile(true)}
            className={`flex-1 py-3 flex flex-col items-center ${showProfile ? 'text-slate-800' : 'text-slate-400'}`}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span className="text-xs mt-1 font-medium">Account</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default MyOrders;
