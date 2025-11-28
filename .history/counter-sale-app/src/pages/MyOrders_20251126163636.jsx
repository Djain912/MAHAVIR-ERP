import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const MyOrders = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingOrder, setEditingOrder] = useState(null);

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

  const getStatusBadge = (order) => {
    if (order.paymentStatus === 'Paid') {
      return <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">Paid</span>;
    }
    if (order.status === 'Approved') {
      return <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium">Approved - Pending Payment</span>;
    }
    return <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-medium">Pending Approval</span>;
  };

  const handleEditOrder = async (orderId, updatedItems) => {
    try {
      await axios.put(`/api/counter-sale/orders/${orderId}`, { items: updatedItems });
      fetchOrders();
      setEditingOrder(null);
    } catch (err) {
      console.error('Error updating order:', err);
    }
  };

  const handleCancelOrder = async (orderId) => {
    if (!confirm('Are you sure you want to cancel this order?')) return;

    try {
      await axios.delete(`/api/counter-sale/orders/${orderId}`);
      fetchOrders();
    } catch (err) {
      console.error('Error canceling order:', err);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">My Orders</h1>
              <p className="text-sm text-gray-600">{user.name} - {user.customerType}</p>
            </div>
            <div className="flex space-x-4">
              <button
                onClick={() => navigate('/order')}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                + New Order
              </button>
              <button
                onClick={onLogout}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Orders List */}
      <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading orders...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl shadow-lg">
            <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-gray-600 text-lg">No orders yet</p>
            <button
              onClick={() => navigate('/order')}
              className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Create Your First Order
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map(order => (
              <div key={order._id} className="bg-white rounded-xl shadow-lg overflow-hidden">
                {/* Order Header */}
                <div className="bg-gradient-to-r from-blue-500 to-blue-600 px-6 py-4 text-white">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-sm opacity-90">Order #{order.orderNumber}</div>
                      <div className="text-lg font-semibold">{new Date(order.createdAt).toLocaleDateString('en-IN')}</div>
                    </div>
                    <div className="text-right">
                      {getStatusBadge(order)}
                      <div className="text-sm opacity-90 mt-1">
                        {order.items.reduce((sum, item) => sum + item.quantity, 0)} items
                      </div>
                    </div>
                  </div>
                </div>

                {/* Order Items */}
                <div className="p-6">
                  <div className="space-y-3 mb-4">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-center bg-gray-50 p-4 rounded-lg">
                        <div className="flex-1">
                          <div className="font-medium text-gray-900">{item.productName}</div>
                          <div className="text-sm text-gray-500">Quantity: {item.quantity}</div>
                        </div>
                        {order.status === 'Approved' && item.pricePerUnit && (
                          <div className="text-right">
                            <div className="font-semibold text-blue-600">
                              ₹{(item.pricePerUnit * item.quantity).toFixed(2)}
                            </div>
                            <div className="text-xs text-gray-500">
                              ₹{item.pricePerUnit} × {item.quantity}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Total Amount */}
                  {order.status === 'Approved' && order.totalAmount && (
                    <div className="border-t pt-4">
                      <div className="flex justify-between items-center text-lg font-bold">
                        <span>Total Amount:</span>
                        <span className="text-blue-600">₹{order.totalAmount.toFixed(2)}</span>
                      </div>
                      {order.paymentStatus === 'Credited' && (
                        <div className="text-sm text-orange-600 text-right mt-1">
                          ⏳ Payment Pending
                        </div>
                      )}
                      {order.paymentStatus === 'Paid' && order.paymentMethod && (
                        <div className="text-sm text-green-600 text-right mt-1">
                          ✓ Paid via {order.paymentMethod}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  {order.status === 'Pending' && (
                    <div className="flex space-x-3 mt-4">
                      <button
                        onClick={() => navigate('/order', { state: { editOrder: order } })}
                        className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        Edit Order
                      </button>
                      <button
                        onClick={() => handleCancelOrder(order._id)}
                        className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                      >
                        Cancel Order
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MyOrders;
