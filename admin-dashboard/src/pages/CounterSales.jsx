/**
 * Counter Sales Page
 * On-the-spot sales to wholesalers and walk-in customers
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  createCounterSale,
  getAllCounterSales,
  getDailySummary,
  getAvailableProducts,
  deleteCounterSale,
  deleteCounterSaleOrder,
  getCounterSaleOrders,
  getCounterSaleOrderById,
  approveCounterSaleOrder,
  updateCounterSaleOrderItems,
  markOrderPaid,
  downloadOrderBillPdf,
  regenerateOrderBillPdf
} from '../services/counterSaleService';
import { getAllWholesalers } from '../services/wholesalerService';
import { getAllRetailers } from '../services/retailerService';
import api from '../services/api';
import { requestActionPassword } from '../utils/actionPassword';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Modal from '../components/Modal';
import Loading from '../components/Loading';
import { FaCheck, FaTimes, FaMoneyBillWave, FaEye, FaClipboardList, FaShoppingCart, FaFilePdf, FaDownload, FaSync } from 'react-icons/fa';

const CUSTOMER_TYPES = ['Wholesaler', 'Retailer', 'Walk-in', 'Other'];
const PAYMENT_MODES = ['Cash', 'UPI', 'Card', 'Mixed'];

const DENOMINATION_FIELDS = [
  { key: 'note2000', label: '₹2000', value: 2000 },
  { key: 'note500', label: '₹500', value: 500 },
  { key: 'note200', label: '₹200', value: 200 },
  { key: 'note100', label: '₹100', value: 100 },
  { key: 'note50', label: '₹50', value: 50 },
  { key: 'note20', label: '₹20', value: 20 },
  { key: 'note10', label: '₹10', value: 10 }
];

export default function CounterSales() {
  const [loading, setLoading] = useState(false);
  const [sales, setSales] = useState([]);
  const [orders, setOrders] = useState([]);
  const [dailySummary, setDailySummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [wholesalers, setWholesalers] = useState([]);
  const [retailers, setRetailers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' or 'sales'
  const [orderFilter, setOrderFilter] = useState({ status: '', paymentStatus: '', whoCreated: '', startDate: '', endDate: '', search: '' });
  const [orderPage, setOrderPage] = useState(1);
  const [orderPagination, setOrderPagination] = useState({ page: 1, limit: 100, total: 0, pages: 0 });
  const orderRequestRef = useRef(0);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [orderEditPassword, setOrderEditPassword] = useState(null);
  const [orderActionMode, setOrderActionMode] = useState('approve'); // 'approve' or 'edit'
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [companyPickerOrderId, setCompanyPickerOrderId] = useState(null); // for bill company selection
  const [deletingOrderId, setDeletingOrderId] = useState(null); // order being deleted
  const [approveData, setApproveData] = useState({ items: [], notes: '' });
  const [paymentData, setPaymentData] = useState({ 
    paymentType: 'Cash', 
    amount: 0, 
    chequeNumber: '', 
    bankName: '',
    denominations: {
      note2000: 0,
      note500: 0,
      note200: 0,
      note100: 0,
      note50: 0,
      note20: 0,
      note10: 0
    },
    coins: 0  // Total coins amount
  });

  const [formData, setFormData] = useState({
    customerType: 'Walk-in',
    customerName: '',
    customerPhone: '',
    wholesalerId: '',
    retailerId: '',
    items: [{ productId: '', quantity: 1, ratePerUnit: 0 }],
    discount: 0,
    paymentMode: 'Cash',
    cashReceived: {
      note2000: 0,
      note500: 0,
      note200: 0,
      note100: 0,
      note50: 0,
      note20: 0,
      note10: 0
    },
    coins: 0,  // Total coins amount
    digitalPayment: {
      amount: 0,
      transactionId: '',
      mode: 'UPI'
    }
  });

  useEffect(() => {
    if (activeTab !== 'sales') return;
    fetchSales();
    fetchDailySummary();
  }, [selectedDate, activeTab]);

  useEffect(() => {
    if (!showModal) return;
    if (products.length === 0) fetchProducts();
    if (wholesalers.length === 0 && retailers.length === 0) fetchCustomers();
  }, [showModal]);

  useEffect(() => {
    if (activeTab !== 'orders') return undefined;
    const timer = setTimeout(() => {
      setOrderPage(1);
      fetchOrders(1, orderFilter);
    }, 300);
    return () => clearTimeout(timer);
  }, [orderFilter, activeTab]);

  const fetchOrders = async (page = orderPage, filtersToUse = orderFilter) => {
    const requestId = ++orderRequestRef.current;
    try {
      setLoading(true);
      const data = await getCounterSaleOrders({ ...filtersToUse, page, limit: 100 });
      // Sort: Credit/Partial (unpaid) first, then Paid at bottom
      const sorted = (data.orders || []).sort((a, b) => {
        const statusOrder = { 'Credited': 0, 'Partial': 1, 'Paid': 2 };
        const aStatus = statusOrder[a.paymentStatus] ?? 1;
        const bStatus = statusOrder[b.paymentStatus] ?? 1;
        if (aStatus !== bStatus) return aStatus - bStatus;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
      if (requestId === orderRequestRef.current) {
        setOrders(sorted);
        setOrderPage(data.pagination?.page || page);
        setOrderPagination(data.pagination || { page, limit: 100, total: sorted.length, pages: 1 });
      }
    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      if (requestId === orderRequestRef.current) setLoading(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const search = (orderFilter.search || '').trim().toLowerCase();
    if (!search) return orders;

    return orders.filter((order) => {
      const amountText = String(order.totalAmount ?? '').toLowerCase();
      const orderNumberText = String(order.orderNumber || order.invoiceNumber || '').toLowerCase();
      const outletNameText = String(
        order.outletName || order.customerName || order.shopName || order.storeName || ''
      ).toLowerCase();

      return (
        amountText.includes(search) ||
        orderNumberText.includes(search) ||
        outletNameText.includes(search)
      );
    });
  }, [orders, orderFilter.search]);

  const fetchSales = async () => {
    try {
      setLoading(true);
      const data = await getAllCounterSales({
        startDate: selectedDate,
        endDate: selectedDate
      });
      setSales(data.sales || []);
    } catch (error) {
      console.error('Error fetching sales:', error);
      alert('Failed to fetch sales');
    } finally {
      setLoading(false);
    }
  };

  const fetchDailySummary = async () => {
    try {
      const summary = await getDailySummary(selectedDate);
      setDailySummary(summary);
    } catch (error) {
      console.error('Error fetching summary:', error);
    }
  };

  const fetchProducts = async () => {
    try {
      const data = await getAvailableProducts();
      setProducts(data || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const fetchCustomers = async () => {
    try {
      const [wholesalersData, retailersData] = await Promise.all([
        getAllWholesalers(),
        getAllRetailers()
      ]);
      setWholesalers(wholesalersData || []);
      setRetailers(retailersData || []);
    } catch (error) {
      console.error('Error fetching customers:', error);
    }
  };

  const calculateCashTotal = () => {
    return DENOMINATION_FIELDS.reduce((total, field) => {
      return total + (formData.cashReceived[field.key] * field.value);
    }, 0);
  };

  const calculateItemsTotal = () => {
    return formData.items.reduce((total, item) => {
      return total + (item.quantity * item.ratePerUnit);
    }, 0);
  };

  const calculateFinalAmount = () => {
    return calculateItemsTotal() - formData.discount;
  };

  const calculateTotalReceived = () => {
    return calculateCashTotal() + (formData.paymentMode === 'Mixed' ? formData.digitalPayment.amount : 0);
  };

  const calculateChange = () => {
    const totalReceived = formData.paymentMode === 'Cash' || formData.paymentMode === 'Mixed' 
      ? calculateTotalReceived() 
      : 0;
    return Math.max(0, totalReceived - calculateFinalAmount());
  };

  const handleAddItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { productId: '', quantity: 1, ratePerUnit: 0 }]
    });
  };

  const handleRemoveItem = (index) => {
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData({ ...formData, items: newItems });
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;

    // Auto-fill rate when product is selected
    if (field === 'productId') {
      const product = products.find(p => p._id === value);
      if (product) {
        newItems[index].ratePerUnit = product.pricePerUnit || 0;
      }
    }

    setFormData({ ...formData, items: newItems });
  };

  const handleAddApproveItem = () => {
    setApproveData(prev => ({
      ...prev,
      items: [...prev.items, { productId: '', productCode: '', productName: '', quantity: 1, pricePerUnit: 0 }]
    }));
  };

  const handleRemoveApproveItem = (index) => {
    const newItems = approveData.items.filter((_, i) => i !== index);
    setApproveData({ ...approveData, items: newItems });
  };

  const handleApproveItemChange = (index, field, value) => {
    const newItems = [...approveData.items];
    newItems[index][field] = value;

    if (field === 'productId') {
      const product = products.find(p => p._id === value);
      if (product) {
        newItems[index].productName = product.name;
        newItems[index].productCode = product.code || '';
        newItems[index].pricePerUnit = product.pricePerUnit || 0;
      }
    }

    setApproveData({ ...approveData, items: newItems });
  };

  const formatStockValue = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    if (Number.isNaN(number)) return value;
    const formatted = number.toFixed(2);
    return formatted.endsWith('.00') ? formatted.slice(0, -3) : formatted;
  };

  const getProductStock = (productId) => {
    if (!productId) return null;
    const product = products.find(p => p._id === productId);
    return product ? formatStockValue(product.availableQuantity) : null;
  };

  const handleDenominationChange = (key, value) => {
    const numValue = parseInt(value) || 0;
    setFormData(prev => ({
      ...prev,
      cashReceived: {
        ...prev.cashReceived,
        [key]: numValue
      }
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate items
    if (formData.items.some(item => !item.productId || item.quantity === '' || item.quantity === null || item.quantity === undefined || item.quantity < 0)) {
      alert('Please fill all item details');
      return;
    }

    // Validate payment
    if (formData.paymentMode === 'Cash' || formData.paymentMode === 'Mixed') {
      const totalReceived = calculateTotalReceived();
      const finalAmount = calculateFinalAmount();
      
      if (totalReceived < finalAmount) {
        alert(`Insufficient payment received. Need ₹${finalAmount}, got ₹${totalReceived}`);
        return;
      }
    }

    try {
      setLoading(true);
      await createCounterSale(formData);
      alert('Counter sale created successfully');
      setShowModal(false);
      resetForm();
      fetchSales();
      fetchDailySummary();
    } catch (error) {
      console.error('Error creating sale:', error);
      alert('Failed to create sale');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    const password = requestActionPassword('delete this counter sale');
    if (!password) return;
    if (!window.confirm('Delete this sale?')) return;

    try {
      await deleteCounterSale(id, password);
      alert('Sale deleted');
      fetchSales();
      fetchDailySummary();
    } catch (error) {
      console.error('Error deleting sale:', error);
      alert('Failed to delete sale');
    }
  };

  const handleDeleteOrder = async (order) => {
    const totalPaid = (order.paymentDetails || []).reduce((s, p) => s + (p.amount || 0), 0);
    if (totalPaid > 0) {
      alert(`Cannot delete — payment of ₹${totalPaid} already recorded.`);
      return;
    }
    if (order.totalBillCancelAmount > 0) {
      alert('Cannot delete — a bill cancellation has already been applied.');
      return;
    }
    const password = requestActionPassword('delete this counter sale order');
    if (!password) return;
    const reason = window.prompt(`Delete order ${order.orderNumber}?\n\nEnter a reason (optional):`, '');
    if (reason === null) return; // user pressed Cancel
    try {
      setLoading(true);
      const result = await deleteCounterSaleOrder(order._id, reason, password);
      if (result.warnings?.length) alert(`Order deleted with warnings:\n${result.warnings.join('\n')}`);
      else alert(`Order ${order.orderNumber} deleted. Stock restored.`);
      setShowDetailsModal(false);
      fetchOrders();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Delete failed';
      alert(`Error: ${msg}`);
    } finally {
      setLoading(false);
      setDeletingOrderId(null);
    }
  };

  const handleOpenOrderItemsModal = async (order, mode = 'approve') => {
    if (mode === 'edit') {
      const password = requestActionPassword('edit this counter sale');
      if (!password) return;
      setOrderEditPassword(password);
    } else {
      setOrderEditPassword(null);
    }
    if (products.length === 0) await fetchProducts();
    setSelectedOrder(order);
    setOrderActionMode(mode);
    
    // Build items from order
    let items = order.items.map(item => ({
      productId: item.productId?._id || item.productId,
      productCode: item.productCode,
      productName: item.productName,
      quantity: item.quantity,
      pricePerUnit: item.pricePerUnit || 0
    }));

    // Try to fetch custom rates for this customer
    try {
      const customerId = order.customerId?._id || order.customerId;
      const res = await api.get(`/customer-pricing/rates/${customerId}`);
      const rates = res.data?.data || {};
      if (Object.keys(rates).length > 0) {
        items = items.map(item => ({
          ...item,
          pricePerUnit: item.pricePerUnit > 0 ? item.pricePerUnit : (rates[item.productId] || 0)
        }));
      }
    } catch (err) {
      // No custom pricing - continue with default rates
    }

    setApproveData({ items, notes: order.notes || '' });
    setShowApproveModal(true);
  };

  const handleApproveOrder = async () => {
    if (!selectedOrder) return;
    
    try {
      setLoading(true);
      const result = await approveCounterSaleOrder(selectedOrder._id, approveData);
      alert('Order approved successfully! Bill PDF generated.');
      setShowApproveModal(false);
      setSelectedOrder(null);
      fetchOrders();
      
      // Auto-download the bill PDF if available
      if (result.billPdf) {
        try {
          await downloadOrderBillPdf(selectedOrder._id);
        } catch (downloadError) {
          console.log('Auto-download failed, bill can be downloaded manually');
        }
      }
    } catch (error) {
      console.error('Error approving order:', error);
      alert('Failed to approve order');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateApprovedOrder = async () => {
    if (!selectedOrder) return;

    try {
      setLoading(true);
      const result = await updateCounterSaleOrderItems(selectedOrder._id, approveData, orderEditPassword);
      alert(result?.message || 'Order updated successfully. Bill PDF regenerated.');
      setShowApproveModal(false);
      setSelectedOrder(null);
      fetchOrders();

      if (result?.billPdf) {
        try {
          await downloadOrderBillPdf(selectedOrder._id);
        } catch (downloadError) {
          console.log('Auto-download failed, bill can be downloaded manually');
        }
      }
    } catch (error) {
      console.error('Error updating approved order:', error);
      alert(error.response?.data?.message || error.message || 'Failed to update order');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadBill = async (orderId) => {
    try {
      setLoading(true);
      await downloadOrderBillPdf(orderId);
    } catch (error) {
      console.error('Error downloading bill:', error);
      alert('Failed to download bill. Try regenerating it.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateBill = async (orderId, companyName) => {
    try {
      setLoading(true);
      await regenerateOrderBillPdf(orderId, companyName);
      alert('Bill regenerated successfully!');
      // Open in new tab after regeneration
      await downloadOrderBillPdf(orderId);
    } catch (error) {
      console.error('Error regenerating bill:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Failed to regenerate bill';
      alert(`Error: ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenPayment = async (order) => {
    // Fetch fresh order data to get totalBillCancelAmount (not returned by list API)
    try {
      const freshData = await getCounterSaleOrderById(order._id);
      if (freshData?.order) order = freshData.order;
    } catch (e) {
      // Fallback to existing order data if fetch fails
      console.warn('Could not fetch fresh order data for payment modal:', e.message);
    }
    setSelectedOrder(order);
    // Calculate already paid amount from paymentDetails.
    // NOTE: totalAmount already reflects bill cancellations — do NOT subtract billCancel again.
    const paidAmount = (order.paymentDetails || []).reduce((sum, p) => sum + (p.amount || 0), 0);
    const pendingAmount = (order.totalAmount || 0) - paidAmount;
    
    setPaymentData({
      paymentType: 'Cash',
      amount: pendingAmount > 0 ? pendingAmount : 0,
      chequeNumber: '',
      bankName: '',
      chequeDate: '',
      denominations: {
        note2000: 0,
        note500: 0,
        note200: 0,
        note100: 0,
        note50: 0,
        note20: 0,
        note10: 0
      },
      coins: 0  // Total coins amount
    });
    setShowPaymentModal(true);
  };

  // Helper function to calculate paid amount
  const calculatePaidAmount = (order) => {
    return (order?.paymentDetails || []).reduce((sum, p) => sum + (p.amount || 0), 0);
  };

  // Helper function to calculate pending amount.
  // NOTE: order.totalAmount already reflects bill cancellations, so we only subtract actual payments.
  const calculatePendingAmount = (order) => {
    const total = order?.totalAmount || 0;
    const paid = calculatePaidAmount(order);
    return Math.max(0, total - paid);
  };

  // Helper function to calculate denomination total for payment (notes + coins)
  const calculatePaymentDenominationTotal = (denominations, coins = 0) => {
    if (!denominations) return parseFloat(coins) || 0;
    const noteTotal = DENOMINATION_FIELDS.reduce((sum, field) => {
      return sum + ((denominations[field.key] || 0) * field.value);
    }, 0);
    return noteTotal + (parseFloat(coins) || 0);
  };

  // Helper function to handle payment denomination change
  const handlePaymentDenominationChange = (key, count) => {
    const newDenominations = {
      ...paymentData.denominations,
      [key]: parseInt(count) || 0
    };
    const denominationTotal = calculatePaymentDenominationTotal(newDenominations, paymentData.coins);
    setPaymentData({
      ...paymentData,
      denominations: newDenominations,
      amount: denominationTotal // Auto-update amount based on denomination total
    });
  };

  // Helper function to handle coins change
  const handlePaymentCoinsChange = (value) => {
    const newCoins = parseFloat(value) || 0;
    const denominationTotal = calculatePaymentDenominationTotal(paymentData.denominations, newCoins);
    setPaymentData({
      ...paymentData,
      coins: newCoins,
      amount: denominationTotal
    });
  };

  const handleMarkPaid = async () => {
    if (!selectedOrder) return;
    
    try {
      setLoading(true);
      // Include coins in denominations when sending to backend
      const dataToSend = {
        ...paymentData,
        denominations: {
          ...paymentData.denominations,
          coins: paymentData.coins || 0
        }
      };
      await markOrderPaid(selectedOrder._id, dataToSend);
      alert('Payment recorded successfully');
      setShowPaymentModal(false);
      setSelectedOrder(null);
      fetchOrders();
    } catch (error) {
      console.error('Error recording payment:', error);
      alert('Failed to record payment');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const colors = {
      Pending: 'bg-gray-200 text-gray-800 border border-gray-300 rounded',
      Approved: 'bg-white text-black border border-gray-300 rounded',
      Cancelled: 'bg-gray-100 text-gray-700 border border-gray-700'
    };
    return colors[status] || 'bg-gray-100 text-gray-700 border border-gray-400';
  };

  const getPaymentBadge = (status) => {
    const colors = {
      Credited: 'bg-gray-100 text-gray-700 border border-gray-700',
      Partial: 'bg-gray-200 text-gray-800 border border-gray-300 rounded',
      Paid: 'bg-white text-black border border-gray-300 rounded'
    };
    return colors[status] || 'bg-gray-100 text-gray-700 border border-gray-400';
  };

  // Compute effective paymentStatus.
  // IMPORTANT: order.totalAmount already reflects any bill cancellations (it is reduced at the time
  // of cancellation). So we must NOT add billCancel to the accounted amount — doing so double-counts it.
  // Only actual payments (paymentDetails) are compared against totalAmount.
  // The backend computes this correctly; this frontend helper only upgrades (never downgrades) status.
  const getEffectivePaymentStatus = (order) => {
    const backendStatus = order?.paymentStatus || 'Credited';
    const total = order?.totalAmount || 0;
    if (total <= 0) return backendStatus;
    const paid = (order?.paymentDetails || []).reduce((sum, p) => sum + (parseFloat(p?.amount) || 0), 0);
    // Do NOT add billCancel — totalAmount is already reduced by cancellations
    if (paid >= total) return 'Paid';
    if (paid > 0) return 'Partial';
    return backendStatus;
  };

  const hasRecordedPayment = (order) => {
    return (order?.paymentDetails || []).reduce((sum, p) => sum + (parseFloat(p?.amount) || 0), 0) > 0;
  };

  const canEditApprovedOrder = (order) => {
    if (!order) return false;
    // Allow editing approved orders regardless of driver assignment, as long as they're unpaid
    return order.status === 'Approved' && !hasRecordedPayment(order) && !(order.totalBillCancelAmount > 0);
  };

  const resetForm = () => {
    setFormData({
      customerType: 'Walk-in',
      customerName: '',
      customerPhone: '',
      wholesalerId: '',
      retailerId: '',
      items: [{ productId: '', quantity: 1, ratePerUnit: 0 }],
      discount: 0,
      paymentMode: 'Cash',
      cashReceived: {
        note2000: 0,
        note500: 0,
        note200: 0,
        note100: 0,
        note50: 0,
        note20: 0,
        note10: 0,
        coin10: 0,
        coin5: 0,
        coin2: 0,
        coin1: 0
      },
      digitalPayment: {
        amount: 0,
        transactionId: '',
        mode: 'UPI'
      }
    });
  };

  if (loading && !sales.length && !orders.length) return <Loading />;

  return (
    <div className="min-h-screen bg-slate-50 p-2 space-y-2">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 flex justify-between items-center">
        <div>
          <h1 className="text-sm font-bold text-slate-800 tracking-wide">Counter Sales</h1>
          <p className="text-slate-400 text-[10px]">Manage counter sale orders and direct sales</p>
        </div>
        {/* <button 
          onClick={() => setShowModal(true)}
          className="px-3 py-1 bg-gray-900 border border-gray-300 rounded text-[11px] font-bold text-white hover:bg-gray-800 transition-colors"
        >
          New Sale
        </button> */}
      </div>

      {/* Tabs */}
      {/* <div className="bg-white border border-gray-200 rounded-lg flex">
        <button
          onClick={() => setActiveTab('orders')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold transition-colors ${
            activeTab === 'orders'
              ? 'bg-gray-900 text-white'
              : 'bg-white text-black hover:bg-gray-100'
          }`}
        >
          <FaClipboardList size={12} />
          Counter Sale Orders
          {orders.filter(o => o.status === 'Pending').length > 0 && (
            <span className="bg-gray-900 text-white text-[10px] px-1 py-0.5">
              {orders.filter(o => o.status === 'Pending').length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('sales')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold border-l border-gray-200 transition-colors ${
            activeTab === 'sales'
              ? 'bg-gray-900 text-white'
              : 'bg-white text-black hover:bg-gray-100'
          }`}
        >
          <FaShoppingCart size={12} />
          Direct Sales
        </button>
      </div> */}

      {/* Counter Sale Orders Tab */}
      {activeTab === 'orders' && (
        <>
          {/* Order Filters */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 grid grid-cols-2 md:grid-cols-9 gap-2 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Search</label>
              <input
                type="text"
                value={orderFilter.search}
                onChange={(e) => setOrderFilter({ ...orderFilter, search: e.target.value })}
                placeholder="Amount / Invoice # / Outlet"
                className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Status</label>
              <select
                value={orderFilter.status}
                onChange={(e) => setOrderFilter({ ...orderFilter, status: e.target.value })}
                className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
              >
                <option value="">All Status</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Payment Status</label>
              <select
                value={orderFilter.paymentStatus}
                onChange={(e) => setOrderFilter({ ...orderFilter, paymentStatus: e.target.value })}
                className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
              >
                <option value="">All Payments</option>
                <option value="Credited">Unpaid</option>
                <option value="Partial">Partial</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Created By</label>
              <select
                value={orderFilter.whoCreated}
                onChange={(e) => setOrderFilter({ ...orderFilter, whoCreated: e.target.value })}
                className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
              >
                <option value="">All Creators</option>
                <option value="VIPUL">VIPUL</option>
                <option value="TUSHAR">TUSHAR</option>
                <option value="KAMLESH">KAMLESH</option>
                <option value="DINESH">DINESH</option>
                <option value="MAHAVIR">MAHAVIR</option>
                <option value="ASHOK">ASHOK</option>
                <option value="ACCOUNTANT">ACCOUNTANT</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Approval Date From</label>
              <input
                type="date"
                value={orderFilter.startDate}
                onChange={(e) => setOrderFilter({ ...orderFilter, startDate: e.target.value })}
                className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Approval Date To</label>
              <input
                type="date"
                value={orderFilter.endDate}
                onChange={(e) => setOrderFilter({ ...orderFilter, endDate: e.target.value })}
                className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
              />
            </div>
            <div className="flex gap-1 items-end">
              <button
                onClick={() => setOrderFilter({ status: '', paymentStatus: '', whoCreated: '', startDate: '', endDate: '', search: '' })}
                className="px-2 py-1 text-[11px] text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-sm"
              >
                Clear
              </button>
              <button
                onClick={() => window.open('https://countererp1.netlify.app', '_blank')}
                className="px-3 py-1 text-[11px] font-bold text-white bg-indigo-600 border border-indigo-600 rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
              >
                + Create Order
              </button>
            </div>
          </div>

          {/* Orders Table */}
          <div className="border border-slate-200 rounded-lg bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <tr>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Order #</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Customer</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Items</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Payment</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Created By</th>
                    <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                    <th className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">View</th>
                  </tr>
                </thead>
                <tbody className="bg-white">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="px-2 py-4 text-center text-gray-500 text-[11px]">
                        No orders found
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order, index) => (
                      <tr key={order._id} className={`border-b border-slate-100 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-indigo-50/40`}>
                        <td className="px-2 py-1 whitespace-nowrap text-[11px] font-bold text-black">
                          {order.orderNumber}
                        </td>
                        <td className="px-2 py-1 text-[11px]">
                          <div className="font-bold text-black">{order.customerName}</div>
                          <div className="text-gray-500 text-[10px]">{order.customerPhone} • {order.customerType}</div>
                        </td>
                        <td className="px-2 py-1 text-[11px] text-black">
                          {order.items?.length} item{order.items?.length !== 1 ? 's' : ''}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[11px] font-bold text-black">
                          ₹{Math.round(order.totalAmount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[10px]">
                          {order.assignedDriverName ? (
                            <span className="font-bold text-black">{order.assignedDriverName}</span>
                          ) : (
                            <span className="text-gray-400 italic">Not Assigned</span>
                          )}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap">
                          <span className={`px-1.5 py-0.5 text-[10px] font-bold ${getPaymentBadge(getEffectivePaymentStatus(order))}`}>
                            {getEffectivePaymentStatus(order)}
                          </span>
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[10px] font-bold text-black">
                          {order.whoCreated || '-'}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[10px] text-gray-600">
                          {new Date(order.createdAt).toLocaleDateString()}
                          <br />
                          {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={async () => {
                                let freshOrder = order;
                                try {
                                  const freshData = await getCounterSaleOrderById(order._id);
                                  if (freshData?.order) freshOrder = freshData.order;
                                } catch (e) {
                                  console.warn('Could not fetch fresh order details:', e.message);
                                }
                                setSelectedOrder(freshOrder);
                                setShowDetailsModal(true);
                              }}
                              className="p-1 text-[10px] font-bold text-black border border-gray-300 rounded hover:bg-gray-100 transition-colors"
                              title="View Details"
                            >
                              <FaEye size={14} />
                            </button>
                            {order.status === 'Approved' && (
                              <>
                                {/* <button
                                  onClick={() => handleDownloadBill(order._id)}
                                  className="p-1.5 text-xs font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                                  title="Download Bill PDF"
                                >
                                  <FaFilePdf size={14} />
                                </button> */}
                                <button
                                  onClick={() => setCompanyPickerOrderId(order._id)}
                                  className="p-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-50 rounded-lg transition-colors"
                                  title="Generate Bill"
                                >
                                  <FaFilePdf size={14} />
                                </button>
                              </>
                            )}
                            {canEditApprovedOrder(order) && (
                              <button
                                onClick={async () => {
                                  let freshOrder = order;
                                  try {
                                    const freshData = await getCounterSaleOrderById(order._id);
                                    if (freshData?.order) freshOrder = freshData.order;
                                  } catch (e) {
                                    console.warn('Could not fetch fresh order details:', e.message);
                                  }
                                  setShowDetailsModal(false);
                                  await handleOpenOrderItemsModal(freshOrder, 'edit');
                                }}
                                className="p-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors"
                                title="Edit Approved Bill"
                              >
                                Edit
                              </button>
                            )}
                            {/* Delete button — only when no payment, no bill cancel, not driver-assigned */}
                            {order.status !== 'Deleted' &&
                              ['Pending','Approved'].includes(order.status) &&
                              !((order.paymentDetails||[]).reduce((s,p)=>s+(p.amount||0),0) > 0) &&
                              !(order.totalBillCancelAmount > 0) &&
                              !order.driverLoadId && !order.assignedDriver && (
                              <button
                                onClick={() => handleDeleteOrder(order)}
                                className="p-1.5 text-xs font-medium text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                                title="Delete Order (restore stock)"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {(orderPagination.pages || 0) > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>
                  Showing {(orderPage - 1) * (orderPagination.limit || 100) + 1}–{Math.min(orderPage * (orderPagination.limit || 100), orderPagination.total || 0)} of {orderPagination.total || 0} orders
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchOrders(orderPage - 1)}
                    disabled={orderPage <= 1 || loading}
                    className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span>Page {orderPage} of {orderPagination.pages}</span>
                  <button
                    type="button"
                    onClick={() => fetchOrders(orderPage + 1)}
                    disabled={orderPage >= orderPagination.pages || loading}
                    className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Direct Sales Tab */}
      {activeTab === 'sales' && (
        <>
          {/* Daily Summary Cards */}
          {dailySummary?.summary && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <div className="bg-white border border-gray-200 rounded-lg p-2">
                <div className="text-[10px] font-bold text-black">Total Sales</div>
                <div className="text-lg font-bold text-black">{dailySummary.summary.totalSales}</div>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-2">
                <div className="text-[10px] font-bold text-black">Total Amount</div>
                <div className="text-lg font-bold text-black">₹{Math.round(dailySummary.summary.totalAmount || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-2">
                <div className="text-[10px] font-bold text-black">Cash Collected</div>
                <div className="text-lg font-bold text-black">
                  ₹{Math.round(dailySummary.summary.byPaymentMode?.Cash?.amount || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-2">
                <div className="text-[10px] font-bold text-black">Digital Payment</div>
                <div className="text-lg font-bold text-black">
                  ₹{Math.round((dailySummary.summary.byPaymentMode?.UPI?.amount || 0) + 
                     (dailySummary.summary.byPaymentMode?.Card?.amount || 0)).toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          )}

          {/* Date Filter */}
          <div className="bg-white border border-gray-200 rounded-lg p-2 grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
            <div>
              <label className="block text-[10px] font-bold text-black mb-0.5">Date</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full px-1.5 py-1 text-[11px] border border-gray-300 rounded focus:ring-1 focus:ring-gray-400"
              />
            </div>
          </div>

          {/* Sales Table */}
          <div className="border border-gray-200 rounded-lg bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-gray-200 border-b-2 border-gray-200">
                  <tr>
                    <th className="px-2 py-1.5 text-left text-[10px] font-bold text-black uppercase">Sale #</th>
                    <th className="px-2 py-1.5 text-left text-[10px] font-bold text-black uppercase">Date</th>
                    <th className="px-2 py-1.5 text-left text-[10px] font-bold text-black uppercase">Customer</th>
                    <th className="px-2 py-1.5 text-left text-[10px] font-bold text-black uppercase">Items</th>
                    <th className="px-2 py-1.5 text-left text-[10px] font-bold text-black uppercase">Amount</th>
                    <th className="px-2 py-1.5 text-left text-[10px] font-bold text-black uppercase">Payment</th>
                    <th className="px-2 py-1.5 text-left text-[10px] font-bold text-black uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white">
                  {sales.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="px-2 py-4 text-center text-gray-500 text-[11px]">
                        No sales found for selected date
                      </td>
                    </tr>
                  ) : (
                    sales.map((sale, index) => (
                      <tr key={sale._id} className={`border-b border-gray-300 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-100`}>
                        <td className="px-2 py-1 whitespace-nowrap text-[11px] font-bold text-black">
                          {sale.saleNumber}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[11px] text-black">
                          {new Date(sale.date).toLocaleDateString()}
                        </td>
                        <td className="px-2 py-1 text-[11px]">
                          <div className="font-bold text-black">{sale.customerName || 'Walk-in'}</div>
                          <div className="text-gray-500 text-[10px]">{sale.customerType}</div>
                        </td>
                        <td className="px-2 py-1 text-[11px] text-black">
                          {sale.items?.length} items
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[11px] font-bold text-black">
                          ₹{Math.round(sale.finalAmount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap">
                          <span className="px-1.5 py-0.5 text-[10px] font-bold border border-gray-300 rounded">
                            {sale.paymentMode}
                          </span>
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap">
                          <button
                            onClick={() => handleDelete(sale._id)}
                            className="px-1.5 py-0.5 text-[10px] font-bold text-gray-700 border border-gray-700 hover:bg-gray-100"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* New Sale Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          resetForm();
        }}
        title="New Counter Sale"
      >
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Customer Details */}
          <div className="border-b border-gray-200 pb-4">
            <h3 className="font-semibold text-gray-800 mb-3">Customer Details</h3>
            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Customer Type"
                required
                value={formData.customerType}
                onChange={(e) => setFormData({ ...formData, customerType: e.target.value })}
                options={CUSTOMER_TYPES.map(type => ({ value: type, label: type }))}
              />

              {formData.customerType === 'Wholesaler' && (
                <Select
                  label="Select Wholesaler"
                  value={formData.wholesalerId}
                  onChange={(e) => setFormData({ ...formData, wholesalerId: e.target.value })}
                  options={[
                    { value: '', label: 'Select...' },
                    ...wholesalers.map(w => ({ value: w._id, label: w.name }))
                  ]}
                />
              )}

              {formData.customerType === 'Retailer' && (
                <Select
                  label="Select Retailer"
                  value={formData.retailerId}
                  onChange={(e) => setFormData({ ...formData, retailerId: e.target.value })}
                  options={[
                    { value: '', label: 'Select...' },
                    ...retailers.map(r => ({ value: r._id, label: r.name }))
                  ]}
                />
              )}
            </div>

            {(formData.customerType === 'Walk-in' || formData.customerType === 'Other') && (
              <div className="grid grid-cols-2 gap-4 mt-3">
                <Input
                  label="Customer Name"
                  value={formData.customerName}
                  onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                />
                <Input
                  label="Phone"
                  value={formData.customerPhone}
                  onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                />
              </div>
            )}
          </div>

          {/* Items */}
          <div className="border-b border-gray-200 pb-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold text-gray-800">Items</h3>
              <button
                type="button"
                onClick={handleAddItem}
                className="text-gray-700 text-sm hover:text-gray-900 font-medium"
              >
                + Add Item
              </button>
            </div>

            {formData.items.map((item, index) => (
              <div key={index} className="grid grid-cols-4 gap-3 mb-3">
                <div className="col-span-2">
                  <Select
                    label="Product"
                    required
                    value={item.productId}
                    onChange={(e) => handleItemChange(index, 'productId', e.target.value)}
                    options={[
                      { value: '', label: 'Select product...' },
                      ...products.map(p => ({ 
                        value: p._id, 
                        label: `${p.name} - ${p.size}` 
                      }))
                    ]}
                  />
                </div>
                <Input
                  type="text"
                  inputMode="decimal"
                  label="Quantity (boxes.pieces)"
                  required
                  placeholder="e.g., 5.06"
                  value={item.quantity}
                  onChange={(e) => {
                    const val = e.target.value;
                    // Allow empty, partial decimal like "5." while typing
                    if (val === '' || /^\d*\.?\d{0,2}$/.test(val)) {
                      handleItemChange(index, 'quantity', val);
                    }
                  }}
                  onBlur={(e) => {
                    // Parse to number on blur
                    const parsed = parseFloat(e.target.value) || 0;
                    handleItemChange(index, 'quantity', parsed);
                  }}
                />
                <div className="flex items-end gap-2">
                  <Input
                    type="number"
                    label="Rate (₹)"
                    required
                    step="0.01"
                    value={item.ratePerUnit}
                    onChange={(e) => handleItemChange(index, 'ratePerUnit', parseFloat(e.target.value) || 0)}
                  />
                  {formData.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(index)}
                      className="px-3 py-2 text-gray-600 hover:bg-gray-100 rounded-xl"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            ))}

            <div className="flex justify-between items-center mt-3 pt-3 border-t border-gray-200">
              <span className="font-medium text-gray-700">Subtotal:</span>
              <span className="text-lg font-bold text-gray-800">₹{Math.round(calculateItemsTotal()).toLocaleString('en-IN')}</span>
            </div>

            <Input
              type="number"
              label="Discount (₹)"
              step="0.01"
              value={formData.discount}
              onChange={(e) => setFormData({ ...formData, discount: parseFloat(e.target.value) || 0 })}
            />

            <div className="flex justify-between items-center text-lg font-bold text-gray-800">
              <span>Final Amount:</span>
              <span>₹{Math.round(calculateFinalAmount()).toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Payment */}
          <div>
            <h3 className="font-semibold text-gray-800 mb-3">Payment Details</h3>
            <Select
              label="Payment Mode"
              required
              value={formData.paymentMode}
              onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
              options={PAYMENT_MODES.map(mode => ({ value: mode, label: mode }))}
            />

            {(formData.paymentMode === 'Cash' || formData.paymentMode === 'Mixed') && (
              <div className="mt-4">
                <h4 className="font-medium text-gray-700 mb-2">Cash Received</h4>
                <div className="grid grid-cols-3 gap-2">
                  {DENOMINATION_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label className="text-xs text-gray-600">{field.label}</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.cashReceived[field.key]}
                        onChange={(e) => handleDenominationChange(field.key, e.target.value)}
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-500"
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-right font-semibold text-gray-800">
                  Cash Total: ₹{calculateCashTotal()}
                </div>
              </div>
            )}

            {formData.paymentMode === 'Mixed' && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Input
                  type="number"
                  label="Digital Amount (₹)"
                  step="0.01"
                  value={formData.digitalPayment.amount}
                  onChange={(e) => setFormData({
                    ...formData,
                    digitalPayment: { ...formData.digitalPayment, amount: parseFloat(e.target.value) || 0 }
                  })}
                />
                <Input
                  label="Transaction ID"
                  value={formData.digitalPayment.transactionId}
                  onChange={(e) => setFormData({
                    ...formData,
                    digitalPayment: { ...formData.digitalPayment, transactionId: e.target.value }
                  })}
                />
              </div>
            )}

            {(formData.paymentMode === 'UPI' || formData.paymentMode === 'Card') && (
              <Input
                label="Transaction ID"
                required
                value={formData.digitalPayment.transactionId}
                onChange={(e) => setFormData({
                  ...formData,
                  digitalPayment: { 
                    ...formData.digitalPayment, 
                    transactionId: e.target.value,
                    amount: calculateFinalAmount()
                  }
                })}
              />
            )}

            {(formData.paymentMode === 'Cash' || formData.paymentMode === 'Mixed') && (
              <div className="mt-4 p-4 bg-gray-100 border border-gray-200 rounded-lg">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-black">Change to Return:</span>
                  <span className="text-xl font-bold text-black">
                    ₹{Math.round(calculateChange()).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-4 sticky bottom-0 bg-white">
            <Button type="submit" disabled={loading}>
              {loading ? 'Creating...' : 'Complete Sale'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowModal(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Approve Order Modal */}
      <Modal
        isOpen={showApproveModal}
        onClose={() => {
          setShowApproveModal(false);
          setOrderActionMode('approve');
          setSelectedOrder(null);
        }}
        title={orderActionMode === 'edit' ? 'Edit Approved Bill' : 'Approve Order & Set Prices'}
      >
        {selectedOrder && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            {/* Customer Info */}
            <div className="bg-gray-50 p-3 rounded-lg">
              <div className="text-sm font-medium text-gray-800">{selectedOrder.customerName}</div>
              <div className="text-xs text-gray-500">{selectedOrder.customerPhone} • {selectedOrder.customerType}</div>
              {selectedOrder.whoCreated && (
                <div className="mt-1 text-xs text-gray-600">Created by: <span className="font-bold text-black">{selectedOrder.whoCreated}</span></div>
              )}
            </div>

            {/* Items with Price Setting */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-gray-700">
                  {orderActionMode === 'edit' ? 'Edit Items and Prices' : 'Set Prices for Items'}
                </h3>
                {orderActionMode === 'edit' && (
                  <button
                    type="button"
                    onClick={handleAddApproveItem}
                    className="text-sm text-blue-600 hover:text-blue-800 font-medium"
                  >
                    + Add Product
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {approveData.items.map((item, idx) => (
                  <div key={idx} className="relative flex flex-col gap-3 p-3 bg-gray-50 rounded-lg md:flex-row md:items-center">
                    {getProductStock(item.productId) && orderActionMode === 'edit' && (
                      <div className="absolute right-3 top-3 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                        <span>Stock</span>
                        <span className="rounded-full bg-emerald-200 px-2 py-0.5">{getProductStock(item.productId)}</span>
                      </div>
                    )}
                    {orderActionMode === 'edit' ? (
                      <div className="grid grid-cols-12 gap-3 w-full">
                        <div className="col-span-4">
                          <Select
                            label="Product"
                            required
                            value={item.productId || ''}
                            onChange={(e) => handleApproveItemChange(idx, 'productId', e.target.value)}
                            options={[
                              { value: '', label: 'Select product...' },
                              ...products.map(p => ({
                                value: p._id,
                                label: `${p.name} ${p.size ? `- ${p.size}` : ''}`.trim() +
                                  (p.availableQuantity != null ? ` • Stock: ${formatStockValue(p.availableQuantity)}` : '')
                              }))
                            ]}
                          />
                        </div>

                        <div className="col-span-2">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Qty</label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Qty"
                            value={item.quantity}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '' || /^\d*\.?\d{0,2}$/.test(val)) {
                                handleApproveItemChange(idx, 'quantity', val);
                              }
                            }}
                            onBlur={(e) => {
                              const parsed = parseFloat(e.target.value) || 0;
                              handleApproveItemChange(idx, 'quantity', parsed);
                            }}
                            className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg text-center"
                          />
                        </div>

                        <div className="col-span-3">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Price</label>
                          <input
                            type="number"
                            placeholder="Price"
                            step="0.01"
                            value={item.pricePerUnit}
                            onChange={(e) => handleApproveItemChange(idx, 'pricePerUnit', parseFloat(e.target.value) || 0)}
                            className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg text-right"
                          />
                        </div>

                        <div className="col-span-2">
                          <label className="block text-xs font-medium text-gray-600 mb-1">Total</label>
                          <div className="w-full px-2 py-2 text-sm font-medium text-right text-gray-800 rounded-lg bg-white border border-gray-200">
                            ₹{Math.round((parseFloat(item.quantity) || 0) * (parseFloat(item.pricePerUnit) || 0)).toLocaleString('en-IN')}
                          </div>
                        </div>

                        <div className="col-span-1 flex items-end justify-end">
                          {approveData.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveApproveItem(idx)}
                              className="px-3 py-2 text-gray-600 hover:bg-gray-100 rounded-xl"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 w-full">
                        <div className="flex-1">
                          <div className="text-sm font-medium text-gray-800">{item.productName}</div>
                          <div className="text-xs text-gray-500">{item.productCode}</div>
                        </div>
                        <div className="w-20">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Qty"
                            value={item.quantity}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '' || /^\d*\.?\d{0,2}$/.test(val)) {
                                const newItems = [...approveData.items];
                                newItems[idx].quantity = val;
                                setApproveData({ ...approveData, items: newItems });
                              }
                            }}
                            onBlur={(e) => {
                              const newItems = [...approveData.items];
                              newItems[idx].quantity = parseFloat(e.target.value) || 0;
                              setApproveData({ ...approveData, items: newItems });
                            }}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded-lg text-center"
                          />
                        </div>
                        <div className="w-24">
                          <input
                            type="number"
                            placeholder="Price"
                            step="0.01"
                            value={item.pricePerUnit}
                            onChange={(e) => {
                              const newItems = [...approveData.items];
                              newItems[idx].pricePerUnit = parseFloat(e.target.value) || 0;
                              setApproveData({ ...approveData, items: newItems });
                            }}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded-lg text-right"
                          />
                        </div>
                        <div className="w-24 text-right text-sm font-medium text-gray-800">
                          ₹{Math.round((parseFloat(item.quantity) || 0) * (parseFloat(item.pricePerUnit) || 0)).toLocaleString('en-IN')}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Total */}
            <div className="flex justify-between items-center p-3 bg-gray-100 border border-gray-200 rounded-lg">
              <span className="font-bold text-black">Total Amount:</span>
              <span className="text-xl font-bold text-black">
                ₹{Math.round(approveData.items.reduce((sum, item) => sum + (item.quantity * item.pricePerUnit), 0)).toLocaleString('en-IN')}
              </span>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Notes (Optional)</label>
              <textarea
                value={approveData.notes}
                onChange={(e) => setApproveData({ ...approveData, notes: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                rows={2}
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button onClick={orderActionMode === 'edit' ? handleUpdateApprovedOrder : handleApproveOrder} disabled={loading}>
                {loading ? (orderActionMode === 'edit' ? 'Saving...' : 'Approving...') : (orderActionMode === 'edit' ? 'Save Changes' : 'Approve Order')}
              </Button>
              <Button variant="secondary" onClick={() => setShowApproveModal(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Payment Modal */}
      <Modal
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          setSelectedOrder(null);
        }}
        title="Record Payment"
      >
        {selectedOrder && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            {/* Order Summary */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <div className="text-sm font-medium text-gray-800">{selectedOrder.orderNumber}</div>
                  <div className="text-xs text-gray-500">{selectedOrder.customerName} • {selectedOrder.customerPhone}</div>
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPaymentBadge(getEffectivePaymentStatus(selectedOrder))}`}>
                  {getEffectivePaymentStatus(selectedOrder)}
                </span>
              </div>
              
              {/* Payment Summary */}
              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-gray-200">
                <div className="text-center">
                  <div className="text-lg font-bold text-gray-800">₹{Math.round(selectedOrder.totalAmount || 0).toLocaleString('en-IN')}</div>
                  <div className="text-xs text-gray-500">Total</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-bold text-black">₹{Math.round(calculatePaidAmount(selectedOrder)).toLocaleString('en-IN')}</div>
                  <div className="text-xs text-gray-600">Paid</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-bold text-black">₹{Math.round(calculatePendingAmount(selectedOrder)).toLocaleString('en-IN')}</div>
                  <div className="text-xs text-gray-600">Pending</div>
                </div>
              </div>
              {/* Bill Cancel deduction line — only show if there are bill cancellations */}
              {(selectedOrder.totalBillCancelAmount || 0) > 0 && (
                <div className="mt-2 px-2 py-1.5 bg-red-50 border border-red-200 rounded text-xs flex justify-between items-center">
                  <span className="text-red-700 font-medium">🚫 Bill Cancelled (deducted)</span>
                  <span className="text-red-700 font-bold">- ₹{Math.round(selectedOrder.totalBillCancelAmount || 0).toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>

            {/* Payment History */}
            {selectedOrder.paymentDetails && selectedOrder.paymentDetails.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Payment History</h3>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Date</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Mode</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Amount</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 bg-white">
                      {selectedOrder.paymentDetails.map((payment, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 text-xs text-gray-600">
                            {payment.paidAt ? new Date(payment.paidAt).toLocaleDateString() : '-'}
                          </td>
                          <td className="px-3 py-2">
                            <span className={`px-2 py-0.5 text-xs font-bold ${
                              payment.paymentType === 'Cash' ? 'bg-gray-900 text-white' :
                              payment.paymentType === 'Cheque' ? 'bg-gray-100 text-black border border-gray-300 rounded' :
                              'bg-white text-black border border-gray-300 rounded'
                            }`}>
                              {payment.paymentType}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right text-sm font-medium text-gray-800">
                            ₹{Math.round(payment.amount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="px-3 py-2 text-xs text-gray-500">
                            {payment.paymentType === 'Cheque' && (
                              <span>#{payment.chequeNumber} • {payment.bankName}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* New Payment Form - Only show if there's pending amount */}
            {calculatePendingAmount(selectedOrder) > 0 ? (
              <div className="border-t border-gray-200 pt-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Add New Payment</h3>
                
                {/* Payment Type */}
                <div className="mb-3">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Payment Type</label>
                  <select
                    value={paymentData.paymentType}
                    onChange={(e) => setPaymentData({ ...paymentData, paymentType: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>

                {/* Cash Denomination Section */}
                {paymentData.paymentType === 'Cash' && (
                  <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                    <h4 className="text-xs font-semibold text-green-800 mb-2">💵 Cash Denomination</h4>
                    <div className="grid grid-cols-3 gap-2">
                      {DENOMINATION_FIELDS.map((field) => (
                        <div key={field.key} className="flex items-center gap-1">
                          <label className="text-[10px] font-medium text-gray-600 w-12">{field.label}</label>
                          <input
                            type="number"
                            min="0"
                            value={paymentData.denominations?.[field.key] || 0}
                            onChange={(e) => handlePaymentDenominationChange(field.key, e.target.value)}
                            className="w-14 px-1 py-1 text-xs border border-gray-300 rounded text-center"
                          />
                          <span className="text-[9px] text-gray-500">
                            ₹{((paymentData.denominations?.[field.key] || 0) * field.value).toLocaleString()}
                          </span>
                        </div>
                      ))}
                      {/* Coins - single total amount field */}
                      <div className="flex items-center gap-1 col-span-3 bg-yellow-50 p-2 rounded-lg border border-yellow-300">
                        <label className="text-[10px] font-medium text-yellow-700 w-12">🪙 Coins</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={paymentData.coins || 0}
                          onChange={(e) => handlePaymentCoinsChange(e.target.value)}
                          placeholder="Total coin amount"
                          className="flex-1 px-2 py-1 text-xs border border-yellow-400 rounded text-center bg-white"
                        />
                        <span className="text-[9px] text-yellow-600">
                          ₹{(paymentData.coins || 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-green-300 flex justify-between items-center">
                      <span className="text-xs font-medium text-green-800">Total from Denominations:</span>
                      <span className="text-sm font-bold text-green-700">
                        ₹{calculatePaymentDenominationTotal(paymentData.denominations, paymentData.coins).toLocaleString()}
                      </span>
                    </div>
                    {calculatePaymentDenominationTotal(paymentData.denominations, paymentData.coins) > 0 && 
                     calculatePaymentDenominationTotal(paymentData.denominations, paymentData.coins) !== paymentData.amount && (
                      <div className="text-[10px] text-orange-600 mt-1">
                        ⚠️ Amount will be updated to match denomination total
                      </div>
                    )}
                  </div>
                )}

                {/* Amount - Read-only when Cash with denominations */}
                <div className="mb-3">
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Amount {paymentData.paymentType === 'Cash' && '(calculated from denominations)'}
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">₹</span>
                    <input
                      type="number"
                      step="0.01"
                      value={paymentData.amount}
                      onChange={(e) => setPaymentData({ ...paymentData, amount: parseFloat(e.target.value) || 0 })}
                      className={`w-full pl-7 pr-3 py-2 text-sm border border-gray-300 rounded-lg ${
                        paymentData.paymentType === 'Cash' ? 'bg-gray-100' : ''
                      }`}
                      readOnly={paymentData.paymentType === 'Cash'}
                    />
                  </div>
                  {paymentData.paymentType === 'Cheque' && (
                    <div className="flex justify-between mt-1">
                      <button
                        type="button"
                        onClick={() => setPaymentData({ ...paymentData, amount: calculatePendingAmount(selectedOrder) })}
                        className="text-xs text-gray-500 hover:text-gray-700"
                      >
                        Pay full pending: ₹{Math.round(calculatePendingAmount(selectedOrder)).toLocaleString('en-IN')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Cheque Details */}
                {paymentData.paymentType === 'Cheque' && (
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Cheque Number</label>
                      <input
                        type="text"
                        value={paymentData.chequeNumber}
                        onChange={(e) => setPaymentData({ ...paymentData, chequeNumber: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        placeholder="Enter cheque number"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Bank Name</label>
                      <input
                        type="text"
                        value={paymentData.bankName}
                        onChange={(e) => setPaymentData({ ...paymentData, bankName: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        placeholder="Enter bank name"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Cheque Date</label>
                      <input
                        type="date"
                        value={paymentData.chequeDate}
                        onChange={(e) => setPaymentData({ ...paymentData, chequeDate: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <Button onClick={handleMarkPaid} disabled={loading || paymentData.amount <= 0}>
                    {loading ? 'Recording...' : `Record ₹${Math.round(paymentData.amount).toLocaleString('en-IN')}`}
                  </Button>
                  <Button variant="secondary" onClick={() => setShowPaymentModal(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="bg-gray-100 border border-gray-200 rounded-lg p-4 text-center">
                <div className="text-black font-bold">✓ Fully Paid</div>
                <div className="text-[10px] text-gray-600 mt-1">All payments have been recorded</div>
                <Button variant="secondary" onClick={() => setShowPaymentModal(false)} className="mt-3">
                  Close
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Order Details Modal */}
      <Modal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setSelectedOrder(null);
        }}
        title="Order Details"
      >
        {selectedOrder && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            {/* Order Header */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-lg font-bold text-gray-800">{selectedOrder.orderNumber}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    Created: {new Date(selectedOrder.createdAt).toLocaleString()}
                  </div>
                  {selectedOrder.whoCreated && (
                    <div className="mt-1 text-xs">By: <span className="font-bold text-black">{selectedOrder.whoCreated}</span></div>
                  )}
                </div>
                <div className="flex gap-2">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusBadge(selectedOrder.status)}`}>
                    {selectedOrder.status}
                  </span>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPaymentBadge(getEffectivePaymentStatus(selectedOrder))}`}>
                    {getEffectivePaymentStatus(selectedOrder)}
                  </span>
                </div>
              </div>
            </div>

            {/* Customer Info */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Customer Information</h3>
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-gray-500">Name:</span>
                    <span className="ml-2 font-medium text-gray-800">{selectedOrder.customerName}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Phone:</span>
                    <span className="ml-2 font-medium text-gray-800">{selectedOrder.customerPhone}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Type:</span>
                    <span className="ml-2 font-medium text-gray-800">{selectedOrder.customerType}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Order Items */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Ordered Products</h3>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Product</th>
                      <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">Qty</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Price</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {selectedOrder.items?.map((item, idx) => (
                      <tr key={idx} className="bg-white">
                        <td className="px-3 py-2">
                          <div className="text-sm font-medium text-gray-800">
                            {item.productName || 'Unknown Product'}
                          </div>
                          <div className="text-xs text-gray-400">Code: {item.productCode || 'N/A'}</div>
                        </td>
                        <td className="px-3 py-2 text-center text-sm text-gray-600">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-sm text-gray-600">
                          ₹{Math.round(item.pricePerUnit || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2 text-right text-sm font-medium text-gray-800">
                          ₹{Math.round((item.quantity || 0) * (item.pricePerUnit || 0)).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-100">
                    <tr>
                      <td colSpan="3" className="px-3 py-2 text-right text-sm font-bold text-black">
                        Total Amount:
                      </td>
                      <td className="px-3 py-2 text-right text-sm font-bold text-black">
                        ₹{Math.round(selectedOrder.totalAmount || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Description */}
            {selectedOrder.description && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Note / Description</h3>
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-gray-800">
                  {selectedOrder.description}
                </div>
              </div>
            )}

            {/* Order Timeline */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Order Timeline</h3>
              <div className="bg-white border border-gray-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-3 text-sm">
                  <div className="w-2 h-2 bg-gray-900"></div>
                  <span className="text-gray-600">Created:</span>
                  <span className="font-bold text-black">
                    {new Date(selectedOrder.createdAt).toLocaleString()}
                  </span>
                </div>
                {selectedOrder.approvedAt && (
                  <div className="flex items-center gap-3 text-sm">
                    <div className="w-2 h-2 bg-gray-400"></div>
                    <span className="text-gray-600">Approved:</span>
                    <span className="font-bold text-black">
                      {new Date(selectedOrder.approvedAt).toLocaleString()}
                    </span>
                  </div>
                )}
                {selectedOrder.paymentDetails?.length > 0 && selectedOrder.paymentDetails[0]?.paidAt && (
                  <div className="flex items-center gap-3 text-sm">
                    <div className="w-2 h-2 bg-gray-600"></div>
                    <span className="text-gray-600">Payment:</span>
                    <span className="font-bold text-black">
                      {new Date(selectedOrder.paymentDetails[0].paidAt).toLocaleString()}
                      {' - '}
                      {selectedOrder.paymentDetails[0].paymentType}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Notes */}
            {selectedOrder.notes && (
              <div>
                <h3 className="text-sm font-bold text-black mb-2">Notes</h3>
                <div className="bg-gray-100 border border-gray-200 rounded-lg p-3 text-sm text-black">
                  {selectedOrder.notes}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-3 pt-2 border-t border-gray-200">
              {selectedOrder.status === 'Pending' && (
                <Button 
                  onClick={() => {
                    setShowDetailsModal(false);
                    handleOpenOrderItemsModal(selectedOrder, 'approve');
                  }}
                >
                  <FaCheck className="mr-2" size={12} />
                  Approve Order
                </Button>
              )}
              {selectedOrder.status === 'Approved' && (
                <>
                  {canEditApprovedOrder(selectedOrder) && (
                    <Button
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleOpenOrderItemsModal(selectedOrder, 'edit');
                      }}
                    >
                      Edit Bill
                    </Button>
                  )}
                  {/* <Button 
                    variant="success"
                    onClick={() => handleDownloadBill(selectedOrder._id)}
                  >
                    <FaFilePdf className="mr-2" size={12} />
                    Download Bill
                  </Button> */}
                  <Button 
                    variant="success"
                    onClick={() => {
                        setShowDetailsModal(false);
                        setCompanyPickerOrderId(selectedOrder._id);
                      }}
                  >
                    <FaFilePdf className="mr-2" size={12} />
                    Download Bill
                  </Button>
                  {getEffectivePaymentStatus(selectedOrder) !== 'Paid' && (
                    <Button 
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleOpenPayment(selectedOrder);
                      }}
                    >
                      <FaMoneyBillWave className="mr-2" size={12} />
                      Record Payment
                    </Button>
                  )}
                  {/* Delete button in detail modal */}
                  {selectedOrder && selectedOrder.status !== 'Deleted' &&
                    ['Pending','Approved'].includes(selectedOrder.status) &&
                    !((selectedOrder.paymentDetails||[]).reduce((s,p)=>s+(p.amount||0),0) > 0) &&
                    !(selectedOrder.totalBillCancelAmount > 0) &&
                    !selectedOrder.driverLoadId && !selectedOrder.assignedDriver && (
                    <Button
                      variant="danger"
                      onClick={() => handleDeleteOrder(selectedOrder)}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      Delete Order
                    </Button>
                  )}
                </>
              )}
              <Button variant="secondary" onClick={() => setShowDetailsModal(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Company Name Picker for Bill Generation */}
      {companyPickerOrderId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-72">
            <h3 className="text-sm font-bold text-gray-900 mb-1 text-center">Generate Bill</h3>
            <p className="text-xs text-gray-500 text-center mb-5">Select company name for the bill header</p>
            <div className="flex flex-col gap-3">
              {['MAHAVIR ENTERPRISE', 'CRATE EASY'].map(company => (
                <button
                  key={company}
                  onClick={() => {
                    const id = companyPickerOrderId;
                    setCompanyPickerOrderId(null);
                    handleRegenerateBill(id, company);
                  }}
                  className="w-full px-4 py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-700 transition-colors"
                >
                  {company}
                </button>
              ))}
              <button
                onClick={() => setCompanyPickerOrderId(null)}
                className="w-full px-4 py-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
