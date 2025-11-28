import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';

const AdminOrderDetail = ({ admin }) => {
  const navigate = useNavigate();
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [creditInfo, setCreditInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Editing states
  const [editMode, setEditMode] = useState(false);
  const [prices, setPrices] = useState({});
  const [quantities, setQuantities] = useState({});

  // Payment states
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [cashPayment, setCashPayment] = useState({ amount: 0, notes: '', selected: true });
  const [chequePayment, setChequePayment] = useState({ 
    amount: 0, 
    chequeNumber: '', 
    chequeDate: '', 
    bankName: '', 
    notes: '',
    selected: false
  });

  useEffect(() => {
    fetchOrderDetails();
  }, [orderId]);

  const fetchOrderDetails = async () => {
    try {
      const response = await axios.get(`/api/counter-sale/admin/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      const orderData = response.data.order;
      setOrder(orderData);

      // Fetch credit info if order is approved
      if (orderData.creditManagementId) {
        try {
          const creditResponse = await axios.get(`/api/credit-management/${orderData.creditManagementId}`, {
            headers: { Authorization: `Bearer ${admin.token}` }
          });
          setCreditInfo(creditResponse.data);
        } catch (err) {
          console.error('Failed to fetch credit info:', err);
        }
      }

      // Initialize prices and quantities
      const initialPrices = {};
      const initialQuantities = {};
      orderData.items.forEach(item => {
        initialPrices[item.productId] = item.pricePerUnit || 0;
        initialQuantities[item.productId] = item.quantity;
      });
      setPrices(initialPrices);
      setQuantities(initialQuantities);
      
      // Enable edit mode if order is pending
      if (orderData.status === 'Pending') {
        setEditMode(true);
      }
    } catch (err) {
      setError('Failed to load order details');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePriceChange = (productId, value) => {
    setPrices({ ...prices, [productId]: parseFloat(value) || 0 });
  };

  const handleQuantityChange = (productId, value) => {
    setQuantities({ ...quantities, [productId]: parseInt(value) || 0 });
  };

  const calculateTotal = () => {
    return order.items.reduce((sum, item) => {
      const price = prices[item.productId] || 0;
      const qty = quantities[item.productId] || 0;
      return sum + (price * qty);
    }, 0);
  };

  const handleApproveOrder = async () => {
    if (!confirm('Are you sure you want to approve this order? Prices cannot be changed after approval.')) {
      return;
    }

    setSaving(true);
    setError('');

    try {
      // Prepare items with prices
      const itemsWithPrices = order.items.map(item => ({
        productId: item.productId,
        productCode: item.productCode,
        productName: item.productName,
        quantity: quantities[item.productId],
        pricePerUnit: prices[item.productId]
      }));

      const response = await axios.post(
        `/api/counter-sale/admin/orders/${orderId}/approve`,
        { items: itemsWithPrices },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );

      if (response.data.success) {
        setSuccess('Order approved successfully! Credit entry created.');
        setEditMode(false);
        setTimeout(() => {
          fetchOrderDetails();
          setSuccess('');
        }, 1500);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to approve order');
    } finally {
      setSaving(false);
    }
  };

  const handlePaymentSubmit = async (paymentType) => {
    const maxAmount = creditInfo?.outstandingBalance || order.totalAmount;
    const paymentAmount = paymentType === 'Cash' ? cashPayment.amount : chequePayment.amount;
    
    if (paymentAmount <= 0) {
      setError('Please enter a valid payment amount');
      return;
    }

    if (paymentAmount > maxAmount) {
      setError(`Payment amount cannot exceed outstanding balance: ₹${maxAmount.toFixed(2)}`);
      return;
    }

    if (paymentType === 'Cheque') {
      if (!chequePayment.chequeNumber) {
        setError('Please enter cheque number');
        return;
      }
      if (!chequePayment.bankName) {
        setError('Please enter bank name');
        return;
      }
    }

    setSaving(true);
    setError('');

    try {
      const paymentData = paymentType === 'Cash' 
        ? { paymentType: 'Cash', amount: cashPayment.amount, notes: cashPayment.notes }
        : { 
            paymentType: 'Cheque', 
            amount: chequePayment.amount, 
            chequeNumber: chequePayment.chequeNumber,
            chequeDate: chequePayment.chequeDate,
            bankName: chequePayment.bankName,
            notes: chequePayment.notes
          };

      const response = await axios.post(
        `/api/counter-sale/admin/orders/${orderId}/payment`,
        paymentData,
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );

      if (response.data.success) {
        const remaining = response.data.remainingAmount || 0;
        setSuccess(`${paymentType} payment recorded! Remaining: ₹${remaining.toFixed(2)}`);
        
        // Reset both payment forms
        setCashPayment({ amount: 0, notes: '', selected: true });
        setChequePayment({ amount: 0, chequeNumber: '', chequeDate: '', bankName: '', notes: '', selected: false });
        
        setShowPaymentModal(false);
        setTimeout(() => {
          fetchOrderDetails();
          setSuccess('');
        }, 1500);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <svg className="animate-spin h-12 w-12 text-gray-400" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500">Order not found</p>
          <button onClick={() => navigate('/admin/dashboard')} className="mt-4 text-blue-600 hover:underline">
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const totalAmount = calculateTotal();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-gray-800 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-white">Order #{order.orderNumber}</h1>
              <p className="text-sm text-gray-300">Order Management</p>
            </div>
            <button
              onClick={() => navigate('/admin/dashboard')}
              className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 transition-colors"
            >
              ← Back to Dashboard
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        {/* Messages */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg mb-6">
            {success}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Customer Info */}
            <div className="bg-white rounded-xl shadow p-6">
              <h2 className="text-lg font-bold mb-4">Customer Information</h2>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-600">Name:</span>
                  <p className="font-medium">{order.customerName}</p>
                </div>
                <div>
                  <span className="text-gray-600">Phone:</span>
                  <p className="font-medium">{order.customerPhone}</p>
                </div>
                <div>
                  <span className="text-gray-600">Type:</span>
                  <p className="font-medium">{order.customerType}</p>
                </div>
                <div>
                  <span className="text-gray-600">Order Date:</span>
                  <p className="font-medium">{new Date(order.createdAt).toLocaleString('en-IN')}</p>
                </div>
              </div>
            </div>

            {/* Order Items */}
            <div className="bg-white rounded-xl shadow p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold">Order Items</h2>
                {order.status === 'Pending' && (
                  <span className="text-sm text-yellow-600">⚠️ Prices not set</span>
                )}
              </div>

              <div className="space-y-3">
                {order.items.map((item, idx) => (
                  <div key={idx} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="font-medium text-gray-900">{item.productName}</div>
                        <div className="text-sm text-gray-500">Code: {item.productCode}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4 mt-4">
                      {/* Quantity */}
                      <div>
                        <label className="text-xs text-gray-600 block mb-1">Quantity</label>
                        {editMode ? (
                          <input
                            type="number"
                            value={quantities[item.productId]}
                            onChange={(e) => handleQuantityChange(item.productId, e.target.value)}
                            min="1"
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                          />
                        ) : (
                          <div className="font-medium">{item.quantity}</div>
                        )}
                      </div>

                      {/* Price Per Unit */}
                      <div>
                        <label className="text-xs text-gray-600 block mb-1">Price/Unit (₹)</label>
                        {editMode ? (
                          <input
                            type="number"
                            value={prices[item.productId]}
                            onChange={(e) => handlePriceChange(item.productId, e.target.value)}
                            min="0"
                            step="0.01"
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                          />
                        ) : (
                          <div className="font-medium">₹{item.pricePerUnit.toFixed(2)}</div>
                        )}
                      </div>

                      {/* Total */}
                      <div>
                        <label className="text-xs text-gray-600 block mb-1">Total</label>
                        <div className="font-bold text-indigo-600">
                          ₹{((prices[item.productId] || 0) * (quantities[item.productId] || 0)).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1 space-y-6">
            {/* Status Card */}
            <div className="bg-white rounded-xl shadow p-6">
              <h2 className="text-lg font-bold mb-4">Order Status</h2>
              <div className="space-y-3">
                <div>
                  <span className="text-sm text-gray-600">Order Status:</span>
                  <div className="mt-1">
                    {order.status === 'Pending' && (
                      <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium">
                        Pending Approval
                      </span>
                    )}
                    {order.status === 'Approved' && (
                      <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-medium">
                        Approved
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-sm text-gray-600">Payment Status:</span>
                  <div className="mt-1">
                    {order.paymentStatus === 'Paid' && (
                      <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                        Paid
                      </span>
                    )}
                    {order.paymentStatus === 'Partial' && (
                      <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium">
                        Partial
                      </span>
                    )}
                    {order.paymentStatus === 'Credited' && (
                      <span className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium">
                        Unpaid
                      </span>
                    )}
                  </div>
                </div>
                
                {/* Credit Info */}
                {creditInfo && (
                  <div className="pt-3 border-t border-gray-200">
                    <span className="text-sm text-gray-600">Credit Status:</span>
                    <div className="mt-1">
                      {creditInfo.creditStatus === 'Cleared' && (
                        <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                          Cleared
                        </span>
                      )}
                      {creditInfo.creditStatus === 'Active' && (
                        <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-medium">
                          Active
                        </span>
                      )}
                      {creditInfo.creditStatus === 'Overdue' && (
                        <span className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium">
                          Overdue
                        </span>
                      )}
                      {creditInfo.creditStatus === 'Blocked' && (
                        <span className="px-3 py-1 bg-gray-100 text-gray-800 rounded-full text-sm font-medium">
                          Blocked
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Total Card */}
            <div className="bg-gradient-to-br from-indigo-600 to-purple-600 rounded-xl shadow-lg p-6 text-white">
              <div className="text-sm opacity-90 mb-2">Total Amount</div>
              <div className="text-4xl font-bold">₹{totalAmount.toFixed(2)}</div>
              
              {/* Credit Remaining */}
              {creditInfo && (
                <div className="mt-4 pt-4 border-t border-white border-opacity-30">
                  <div className="text-sm opacity-90 mb-1">Outstanding Balance</div>
                  <div className="text-2xl font-bold text-yellow-300">
                    ₹{creditInfo.outstandingBalance.toFixed(2)}
                  </div>
                  {creditInfo.totalPaymentReceived > 0 && (
                    <div className="text-xs mt-2 opacity-75">
                      Total Paid: ₹{creditInfo.totalPaymentReceived.toFixed(2)}<br />
                      Total Credit: ₹{creditInfo.totalCreditGiven.toFixed(2)}
                    </div>
                  )}
                </div>
              )}
              
                {order.paymentDetails && order.paymentDetails.length > 0 && (
                <div className="mt-4 pt-4 border-t border-white border-opacity-30">
                  <div className="text-sm">
                    {/* Show last payment summary */}
                    {(() => {
                      const lastPayment = order.paymentDetails[order.paymentDetails.length - 1];
                      return (
                        <>
                          <div>Last Payment: {lastPayment.paymentType}</div>
                          <div>Amount: ₹{lastPayment.amount.toFixed(2)}</div>
                          {lastPayment.paymentType === 'Cheque' && (
                            <>
                              <div>Cheque #: {lastPayment.chequeNumber}</div>
                              <div>Bank: {lastPayment.bankName}</div>
                            </>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="bg-white rounded-xl shadow p-6">
              <h2 className="text-lg font-bold mb-4">Actions</h2>
              <div className="space-y-3">
                {order.status === 'Pending' && (
                  <button
                    onClick={handleApproveOrder}
                    disabled={saving || totalAmount === 0}
                    className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                  >
                    {saving ? 'Approving...' : 'Approve Order'}
                  </button>
                )}

                {order.status === 'Approved' && (order.paymentStatus === 'Credited' || order.paymentStatus === 'Partial') && (
                  <button
                    onClick={() => {
                      // Reset both payment forms
                      setCashPayment({ amount: 0, notes: '' });
                      setChequePayment({ amount: 0, chequeNumber: '', chequeDate: '', bankName: '', notes: '' });
                      setShowPaymentModal(true);
                    }}
                    className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors"
                  >
                    Record Payment
                  </button>
                )}

                {order.paymentStatus === 'Paid' && (
                  <div className="text-center py-3 text-green-600 font-medium">
                    ✓ Payment Completed
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold mb-4">Record Payment</h2>

            {/* Outstanding Balance Info */}
            <div className="mb-4 p-3 bg-blue-50 rounded-lg">
              <div className="text-sm text-blue-800">
                <strong>Order Total:</strong> ₹{order.totalAmount.toFixed(2)}
              </div>
              {(() => {
                const cashPaid = (order.paymentDetails || [])
                  .filter(p => p.paymentType === 'Cash')
                  .reduce((sum, p) => sum + p.amount, 0);
                const chequePending = (order.paymentDetails || [])
                  .filter(p => p.paymentType === 'Cheque' && p.chequeStatus !== 'Cleared')
                  .reduce((sum, p) => sum + p.amount, 0);
                const chequeCleared = (order.paymentDetails || [])
                  .filter(p => p.paymentType === 'Cheque' && p.chequeStatus === 'Cleared')
                  .reduce((sum, p) => sum + p.amount, 0);
                const effectivePaid = cashPaid + chequeCleared;
                const remaining = Math.max(0, order.totalAmount - effectivePaid);
                
                return (
                  <>
                    {cashPaid > 0 && (
                      <div className="text-xs text-green-700 mt-1">💵 Cash Paid: ₹{cashPaid.toFixed(2)}</div>
                    )}
                    {chequeCleared > 0 && (
                      <div className="text-xs text-green-700 mt-1">✅ Cheque Cleared: ₹{chequeCleared.toFixed(2)}</div>
                    )}
                    {chequePending > 0 && (
                      <div className="text-xs text-yellow-700 mt-1">⏳ Cheque Pending: ₹{chequePending.toFixed(2)}</div>
                    )}
                    <div className="text-sm font-bold text-red-700 mt-2">
                      Remaining to Pay: ₹{remaining.toFixed(2)}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="space-y-4">
              {/* Payment History (read-only) */}
              {order.paymentDetails && order.paymentDetails.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-semibold mb-2">Payment History</h3>
                  <div className="space-y-2 max-h-32 overflow-auto">
                    {order.paymentDetails.slice().reverse().map((p, idx) => (
                      <div key={idx} className={`p-2 border rounded-md text-sm ${
                        p.paymentType === 'Cheque' && p.chequeStatus !== 'Cleared' 
                          ? 'border-yellow-200 bg-yellow-50' 
                          : 'border-green-200 bg-green-50'
                      }`}>
                        <div className="flex justify-between">
                          <div className="font-medium">
                            {p.paymentType === 'Cash' ? '💵' : '📝'} {p.paymentType}
                            {p.paymentType === 'Cheque' && (
                              <span className={`ml-2 text-xs px-2 py-0.5 rounded ${
                                p.chequeStatus === 'Cleared' ? 'bg-green-200 text-green-800' :
                                p.chequeStatus === 'Bounced' ? 'bg-red-200 text-red-800' :
                                'bg-yellow-200 text-yellow-800'
                              }`}>
                                {p.chequeStatus || 'Pending'}
                              </span>
                            )}
                          </div>
                          <div className="font-bold">₹{p.amount.toFixed(2)}</div>
                        </div>
                        <div className="text-xs text-gray-500">{new Date(p.paidAt).toLocaleString('en-IN')}</div>
                        {p.paymentType === 'Cheque' && (
                          <div className="text-xs mt-1 text-gray-600">
                            Cheque #: {p.chequeNumber} • {p.bankName}
                          </div>
                        )}
                        {p.paymentType === 'Cheque' && p.chequeStatus !== 'Cleared' && (
                          <div className="text-xs mt-1 text-yellow-700 italic">
                            ⚠️ Credit will update when cheque clears
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PAYMENT TYPE SELECTION */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Payment Type</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setCashPayment({ ...cashPayment, selected: true }) || setChequePayment({ ...chequePayment, selected: false })}
                    className={`py-3 px-4 rounded-lg font-medium transition-all ${
                      cashPayment.selected !== false && !chequePayment.selected
                        ? 'bg-green-600 text-white ring-2 ring-green-600 ring-offset-2'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    💵 Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setChequePayment({ ...chequePayment, selected: true }) || setCashPayment({ ...cashPayment, selected: false })}
                    className={`py-3 px-4 rounded-lg font-medium transition-all ${
                      chequePayment.selected
                        ? 'bg-blue-600 text-white ring-2 ring-blue-600 ring-offset-2'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    📝 Cheque
                  </button>
                </div>
              </div>

              {/* AMOUNT INPUT - Always visible */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  value={chequePayment.selected ? chequePayment.amount || '' : cashPayment.amount || ''}
                  onChange={(e) => {
                    const raw = parseFloat(e.target.value) || 0;
                    const alreadyPaid = (order.paymentDetails || []).reduce((s, p) => s + (p.amount || 0), 0);
                    const max = Math.max(0, order.totalAmount - alreadyPaid);
                    const value = raw < 0 ? 0 : raw;
                    if (chequePayment.selected) {
                      setChequePayment({ ...chequePayment, amount: value });
                    } else {
                      setCashPayment({ ...cashPayment, amount: value });
                    }
                  }}
                  placeholder="Enter payment amount"
                  min="0"
                  step="0.01"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg text-lg font-medium"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Remaining: ₹{Math.max(0, order.totalAmount - (order.paymentDetails || []).reduce((s, p) => s + (p.amount || 0), 0)).toFixed(2)}
                </p>
              </div>

              {/* CHEQUE DETAILS - Only visible when Cheque selected */}
              {chequePayment.selected && (
                <div className="border border-blue-200 rounded-lg p-4 bg-blue-50 mb-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Cheque Number *</label>
                      <input
                        type="text"
                        value={chequePayment.chequeNumber}
                        onChange={(e) => setChequePayment({ ...chequePayment, chequeNumber: e.target.value })}
                        placeholder="Cheque #"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Cheque Date</label>
                      <input
                        type="date"
                        value={chequePayment.chequeDate}
                        onChange={(e) => setChequePayment({ ...chequePayment, chequeDate: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Bank Name *</label>
                    <input
                      type="text"
                      value={chequePayment.bankName}
                      onChange={(e) => setChequePayment({ ...chequePayment, bankName: e.target.value })}
                      placeholder="Bank name"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

              {/* NOTES - Always visible */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-gray-700 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={chequePayment.selected ? chequePayment.notes : cashPayment.notes}
                  onChange={(e) => {
                    if (chequePayment.selected) {
                      setChequePayment({ ...chequePayment, notes: e.target.value });
                    } else {
                      setCashPayment({ ...cashPayment, notes: e.target.value });
                    }
                  }}
                  placeholder="Payment notes"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>

            {/* SINGLE SUBMIT BUTTON */}
            <div className="mt-4 space-y-2">
              <button
                onClick={() => handlePaymentSubmit(chequePayment.selected ? 'Cheque' : 'Cash')}
                disabled={
                  saving ||
                  (chequePayment.selected ? chequePayment.amount <= 0 : cashPayment.amount <= 0) ||
                  (chequePayment.selected && (!chequePayment.chequeNumber || !chequePayment.bankName))
                }
                className="w-full py-3 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed text-lg"
              >
                {saving ? (
                  <span className="flex items-center justify-center">
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Processing...
                  </span>
                ) : (
                  `Submit ₹${(chequePayment.selected ? chequePayment.amount : cashPayment.amount || 0).toFixed(2)} ${chequePayment.selected ? 'Cheque' : 'Cash'} Payment`
                )}
              </button>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="w-full px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminOrderDetail;
