import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';

// Helper: Check if input is valid partial decimal (allows "5.", "5.0", etc. while typing)
const isValidDecimalInput = (value) => {
  if (value === '' || value === '.') return true;
  return /^\d*\.?\d{0,2}$/.test(value);
};

// Helper: Parse pack size string "Pack of 40" → 40
const parsePackSize = (packSizeStr) => {
  if (packSizeStr && typeof packSizeStr === 'object') {
    const candidates = [
      packSizeStr.packSize,
      packSizeStr.value,
      packSizeStr.size,
      packSizeStr.piecesPerCase,
      packSizeStr.label,
      packSizeStr.name,
    ];
    for (const candidate of candidates) {
      const parsed = parsePackSize(candidate);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  if (typeof packSizeStr === 'number') return packSizeStr;
  const raw = String(packSizeStr || '');
  const packOfMatch = raw.match(/pack\s*of\s*(\d+)/i);
  if (packOfMatch) {
    const parsed = parseInt(packOfMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const match = raw.match(/\d+/);
  const parsed = match ? parseInt(match[0], 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 12;
};

// Helper: Parse "boxes.pieces" string → { boxes, pieces }
const parseBoxesPieces = (value) => {
  const str = String(value ?? '0');
  const parts = str.split('.');
  const boxes = parseInt(parts[0], 10) || 0;
  const decStr = parts[1] !== undefined ? parts[1].padEnd(2, '0').slice(0, 2) : '';
  const pieces = decStr ? parseInt(decStr, 10) || 0 : 0;
  return { boxes, pieces };
};

// Helper: Calculate line amount = boxes * price + pieces * (price / packSize)
const calcLineAmount = (qty, price, packSizeStr) => {
  const ps = parsePackSize(packSizeStr);
  const { boxes, pieces } = parseBoxesPieces(qty);
  return boxes * price + pieces * (price / ps);
};

// Helper: Validate and auto-correct boxes.pieces on blur
const validateBoxesPieces = (value, packSizeStr) => {
  if (value === '' || value === null || value === undefined) return '';
  const ps = parsePackSize(packSizeStr);
  const { boxes, pieces } = parseBoxesPieces(value);
  if (pieces >= ps) {
    const extraBoxes = Math.floor(pieces / ps);
    const remaining = pieces % ps;
    const newBoxes = boxes + extraBoxes;
    return remaining > 0 ? `${newBoxes}.${String(remaining).padStart(2, '0')}` : String(newBoxes);
  }
  return String(value);
};

const DENOMINATION_FIELDS = [
  { key: 'note2000', label: '₹2000', value: 2000 },
  { key: 'note500', label: '₹500', value: 500 },
  { key: 'note200', label: '₹200', value: 200 },
  { key: 'note100', label: '₹100', value: 100 },
  { key: 'note50', label: '₹50', value: 50 },
  { key: 'note20', label: '₹20', value: 20 },
  { key: 'note10', label: '₹10', value: 10 }
];

const AdminOrderDetail = ({ admin }) => {
  const navigate = useNavigate();
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [creditInfo, setCreditInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [downloadingBill, setDownloadingBill] = useState(false);
  const [showCompanyPicker, setShowCompanyPicker] = useState(false); // company name selection for bill
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deletingOrder, setDeletingOrder] = useState(false);

  // Editing states
  const [editMode, setEditMode] = useState(false);
  const [prices, setPrices] = useState({});
  const [quantities, setQuantities] = useState({});

  // Add-product states
  const [allProducts, setAllProducts] = useState([]);
  const [customerRates, setCustomerRates] = useState({}); // { productId: customRate }
  const [addSearch, setAddSearch] = useState('');
  const [showAddDropdown, setShowAddDropdown] = useState(false);
  const [savingItems, setSavingItems] = useState(false);

  // Payment states
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [cashPayment, setCashPayment] = useState({ 
    amount: 0, 
    notes: '', 
    selected: true,
    denominations: {
      note2000: 0, note500: 0, note200: 0, note100: 0, note50: 0,
      note20: 0, note10: 0
    },
    coins: 0  // Total coins amount
  });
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
    fetchAllProducts();
  }, [orderId]);

  const normalizeId = (value) => {
    if (!value) return '';
    if (typeof value === 'object' && value._id) return String(value._id);
    return String(value);
  };

  const fetchCustomerRates = async (customerId) => {
    if (!customerId) {
      setCustomerRates({});
      return {};
    }

    try {
      const res = await axios.get(`/api/customer-pricing/rates/${customerId}`, {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      const rates = res.data?.data || {};
      setCustomerRates(rates);
      return rates;
    } catch (err) {
      console.log('No custom pricing found for customer, using existing order rates');
      setCustomerRates({});
      return {};
    }
  };

  const fetchAllProducts = async () => {
    try {
      const res = await axios.get('/api/counter-sale/products');
      setAllProducts(res.data.products || []);
    } catch (err) {
      console.error('Failed to fetch products', err);
    }
  };

  const fetchOrderDetails = async () => {
    try {
      const response = await axios.get(`/api/counter-sale/admin/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      const orderData = response.data.order;

      const customerId = normalizeId(orderData.customerId);
      const rates = orderData.status === 'Pending'
        ? await fetchCustomerRates(customerId)
        : {};

      const getEffectivePrice = (item) => {
        const productId = normalizeId(item.productId);
        const existingPrice = Number(item.pricePerUnit) || 0;
        const customRate = rates[productId];
        if (existingPrice > 0) return existingPrice;
        return customRate !== undefined ? Number(customRate) || 0 : 0;
      };

      const normalizedItems = (orderData.items || []).map((item) => ({
        ...item,
        productId: normalizeId(item.productId),
        pricePerUnit: getEffectivePrice(item)
      }));

      const normalizedOrder = {
        ...orderData,
        items: normalizedItems
      };

      setOrder(normalizedOrder);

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
      normalizedItems.forEach(item => {
        initialPrices[item.productId] = item.pricePerUnit || 0;
        // Keep as string to preserve decimals (boxes.pieces format)
        initialQuantities[item.productId] = String(item.quantity ?? '1');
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
    if (!isValidDecimalInput(value)) return;
    setQuantities({ ...quantities, [productId]: value });
  };

  const handleQuantityBlur = (productId, packSizeStr) => {
    const corrected = validateBoxesPieces(quantities[productId], packSizeStr);
    setQuantities({ ...quantities, [productId]: corrected || '1' });
  };

  // Save current items list to backend (used when adding/removing products)
  const saveItemsToBackend = async (items, curPrices, curQtys) => {
    const actionPassword = window.prompt('Enter admin password to edit this counter sale:');
    if (actionPassword === null) return false;
    if (actionPassword !== 'maha') { setError('Incorrect password'); return false; }
    setSavingItems(true);
    try {
      await axios.put(
        `/api/counter-sale/admin/orders/${orderId}/items`,
        {
          actionPassword,
          items: items.map(item => ({
            productId: item.productId,
            quantity: curQtys[item.productId] ?? item.quantity,
            pricePerUnit: curPrices[item.productId] ?? item.pricePerUnit ?? 0
          }))
        },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      return true;
    } catch (err) {
      setError('Failed to save product changes');
      console.error(err);
      return false;
    } finally {
      setSavingItems(false);
    }
  };

  const handleAddProduct = async (product) => {
    const pid = normalizeId(product._id);
    // Prevent duplicate
    if (order.items.some(i => i.productId === pid || i.productId?.toString() === pid?.toString())) {
      setAddSearch('');
      setShowAddDropdown(false);
      return;
    }

    const customRate = customerRates[pid];
    const defaultPrice = customRate !== undefined ? Number(customRate) || 0 : 0;

    const newItem = {
      productId: pid,
      productCode: product.code,
      productName: product.name || product.brandFullName || product.brandName || 'Unnamed',
      packSize: product.packSize,
      quantity: '1',
      pricePerUnit: defaultPrice
    };
    const newItems = [...order.items, newItem];
    const newPrices = { ...prices, [pid]: defaultPrice };
    const newQtys = { ...quantities, [pid]: '1' };
    if (!await saveItemsToBackend(newItems, newPrices, newQtys)) return;
    setOrder({ ...order, items: newItems });
    setPrices(newPrices);
    setQuantities(newQtys);
    setAddSearch('');
    setShowAddDropdown(false);
  };

  const handleRemoveProduct = async (productId) => {
    const newItems = order.items.filter(
      i => i.productId !== productId && i.productId?.toString() !== productId?.toString()
    );
    const newPrices = { ...prices };
    const newQtys = { ...quantities };
    delete newPrices[productId];
    delete newQtys[productId];
    if (!await saveItemsToBackend(newItems, newPrices, newQtys)) return;
    setOrder({ ...order, items: newItems });
    setPrices(newPrices);
    setQuantities(newQtys);
  };

  const calculateTotal = () => {
    const resolvePackSizeForItem = (item) => {
      const product = allProducts.find(
        (p) => String(p._id) === String(item.productId)
      );

      const candidates = [
        product?.packSize,
        product?.piecesPerCase,
        product?.pack,
        product?.name,
        item.packSize,
        item.piecesPerCase,
        item.pack,
        item.productName,
      ];

      for (const candidate of candidates) {
        const parsed = parsePackSize(candidate);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }

      return 12;
    };

    return order.items.reduce((sum, item) => {
      const price = prices[item.productId] || 0;
      const qty = quantities[item.productId] ?? item.quantity ?? '0';
      const packSize = resolvePackSizeForItem(item);
      return sum + calcLineAmount(qty, price, packSize);
    }, 0);
  };

  // Calculate denomination total (notes + coins)
  const calculateDenominationTotal = (denominations, coins = 0) => {
    if (!denominations) return parseFloat(coins) || 0;
    const noteTotal = DENOMINATION_FIELDS.reduce((sum, field) => {
      return sum + ((denominations[field.key] || 0) * field.value);
    }, 0);
    return noteTotal + (parseFloat(coins) || 0);
  };

  // Handle denomination change
  const handleDenominationChange = (key, count) => {
    const newDenominations = {
      ...cashPayment.denominations,
      [key]: parseInt(count) || 0
    };
    const denominationTotal = calculateDenominationTotal(newDenominations, cashPayment.coins);
    setCashPayment({
      ...cashPayment,
      denominations: newDenominations,
      amount: denominationTotal
    });
  };

  // Handle coins change
  const handleCoinsChange = (value) => {
    const newCoins = parseFloat(value) || 0;
    const denominationTotal = calculateDenominationTotal(cashPayment.denominations, newCoins);
    setCashPayment({
      ...cashPayment,
      coins: newCoins,
      amount: denominationTotal
    });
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
        ? { 
            paymentType: 'Cash', 
            amount: cashPayment.amount, 
            notes: cashPayment.notes,
            denominations: {
              ...cashPayment.denominations,
              coins: cashPayment.coins || 0  // Include coins in denominations
            }
          }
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
        setCashPayment({ 
          amount: 0, 
          notes: '', 
          selected: true,
          denominations: {
            note2000: 0, note500: 0, note200: 0, note100: 0, note50: 0,
            note20: 0, note10: 0
          },
          coins: 0  // Total coins amount
        });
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

  // Open Bill PDF in a new tab
  const handleDownloadBill = async () => {
    try {
      setDownloadingBill(true);
      setError('');
      
      const response = await axios.get(
        `/api/counter-sale/admin/orders/${orderId}/bill`,
        {
          headers: { Authorization: `Bearer ${admin.token}` },
          responseType: 'blob'
        }
      );
      
      // Open PDF in a new tab so user can view/download/print as they choose
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      window.open(url, '_blank');
      // Revoke after a delay to allow the new tab to fully load the PDF
      setTimeout(() => window.URL.revokeObjectURL(url), 30000);
      
      setSuccess('Bill opened in new tab!');
      setTimeout(() => setSuccess(''), 2000);
    } catch (err) {
      console.error('Open bill error:', err);
      setError('Failed to open bill. Try regenerating it.');
    } finally {
      setDownloadingBill(false);
    }
  };

  // Regenerate Bill PDF
  const handleRegenerateBill = async (companyName = 'MAHAVIR ENTERPRISE') => {
    try {
      setDownloadingBill(true);
      setError('');
      
      await axios.post(
        `/api/counter-sale/admin/orders/${orderId}/regenerate-bill`,
        { companyName },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      
      setSuccess('Bill regenerated! Opening...');
      
      // Open in new tab after regeneration
      setTimeout(() => {
        handleDownloadBill();
      }, 500);
    } catch (err) {
      console.error('Regenerate bill error:', err);
      setError('Failed to regenerate bill');
      setDownloadingBill(false);
    }
  };

  // Delete Order (stock restore + credit reversal)
  const handleDeleteOrder = async () => {
    const actionPassword = window.prompt('Enter admin password to delete this counter sale:');
    if (actionPassword === null) return;
    if (actionPassword !== 'maha') { setError('Incorrect password'); return; }
    try {
      setDeletingOrder(true);
      setError('');
      const response = await axios.delete(
        `/api/counter-sale/admin/orders/${orderId}/delete`,
        {
          data: { reason: deleteReason || 'Deleted by admin', actionPassword },
          headers: { Authorization: `Bearer ${admin.token}` }
        }
      );
      setShowDeleteModal(false);
      if (response.data.warnings?.length) {
        setError('Deleted with warnings: ' + response.data.warnings.join(', '));
      }
      setSuccess('Order deleted. Stock restored.');
      setTimeout(() => navigate('/admin/dashboard'), 1500);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Delete failed';
      setError(msg);
      setShowDeleteModal(false);
    } finally {
      setDeletingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <div className="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mb-3">
          <svg className="w-7 h-7 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <p className="text-gray-500 text-sm mb-3">Order not found</p>
        <button onClick={() => navigate('/admin/dashboard')} className="text-sm text-gray-900 font-medium">
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  const totalAmount = calculateTotal();

  const resolvePackSizeForItem = (item) => {
    const product = allProducts.find(
      (p) => String(p._id) === String(item.productId)
    );

    const candidates = [
      product?.packSize,
      product?.piecesPerCase,
      product?.pack,
      product?.name,
      item.packSize,
      item.piecesPerCase,
      item.pack,
      item.productName,
    ];

    for (const candidate of candidates) {
      const parsed = parsePackSize(candidate);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }

    return 12;
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Minimal Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50 safe-area-top">
        <div className="px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/admin/dashboard')}
              className="p-1.5 -ml-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className="flex-1">
              <h1 className="text-base font-semibold text-gray-900">Order #{order.orderNumber}</h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                  order.status === 'Pending' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-700'
                }`}>
                  {order.status}
                </span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                  order.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-700' :
                  order.paymentStatus === 'Partial' ? 'bg-amber-100 text-amber-700' :
                  'bg-red-100 text-red-700'
                }`}>
                  {order.paymentStatus === 'Credited' ? 'Unpaid' : order.paymentStatus}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="px-4 py-4 max-w-2xl mx-auto">
        {/* Toast Messages */}
        {(error || success) && (
          <div className="mb-4">
            {error && (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-red-50 border border-red-100 text-red-700 rounded-lg text-sm">
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{error}</span>
              </div>
            )}
            {success && (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-lg text-sm">
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>{success}</span>
              </div>
            )}
          </div>
        )}

        <div className="space-y-4">
          {/* Customer Card */}
          <div className="bg-white rounded-xl border border-gray-100 p-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-gray-900 text-sm">{order.customerName}</h3>
                <p className="text-xs text-gray-500">{order.customerPhone}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">{order.customerType}</span>
                  <span className="text-[10px] text-gray-400">{new Date(order.createdAt).toLocaleDateString('en-IN')}</span>
                  {order.whoCreated && (
                    <span className="text-[10px] px-1.5 py-0.5 bg-gray-900 text-white rounded font-medium">By: {order.whoCreated}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Description Card */}
          {order.description && (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 flex items-start gap-3">
              <svg className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <div>
                <p className="text-[10px] font-semibold text-amber-600 mb-0.5 uppercase tracking-wide">Note</p>
                <p className="text-sm text-gray-800">{order.description}</p>
              </div>
            </div>
          )}

          {/* Order Items Card */}
          <div className="bg-white rounded-xl border border-gray-100">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between rounded-t-xl overflow-hidden">
              <h2 className="text-sm font-semibold text-gray-900">Items</h2>
              {order.status === 'Pending' && (
                <span className="text-[10px] text-amber-600 font-medium">
                  {savingItems ? 'Saving…' : 'Set prices to approve'}
                </span>
              )}
            </div>

            <div className="divide-y divide-gray-100 overflow-hidden">
              {order.items.map((item, idx) => (
                <div key={idx} className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-gray-900 text-sm truncate">{item.productName}</h4>
                      <p className="text-[10px] text-gray-400 font-mono">{item.productCode}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="font-bold text-gray-900 text-sm text-right">
                        ₹{calcLineAmount(
                          quantities[item.productId] ?? item.quantity,
                          prices[item.productId] || 0,
                          resolvePackSizeForItem(item)
                        ).toFixed(0)}
                      </div>
                      {order.status === 'Pending' && (
                        <button
                          onClick={() => handleRemoveProduct(item.productId)}
                          className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors flex-shrink-0"
                          title="Remove product"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label className="block text-[10px] text-gray-500 mb-0.5">Qty</label>
                      {editMode ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={quantities[item.productId] ?? ''}
                          onChange={(e) => handleQuantityChange(item.productId, e.target.value)}
                          onBlur={() => handleQuantityBlur(item.productId, resolvePackSizeForItem(item))}
                          className="w-full px-2 py-1.5 text-center bg-gray-100 border-0 rounded text-sm font-medium focus:outline-none focus:ring-1 focus:ring-gray-900/20"
                          placeholder="0"
                        />
                      ) : (
                        <div className="px-2 py-1.5 text-center text-sm font-medium text-gray-900">{item.quantity}</div>
                      )}
                    </div>
                    <div className="flex-1">
                      <label className="block text-[10px] text-gray-500 mb-0.5">Price ₹</label>
                      {editMode ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={prices[item.productId]}
                          onChange={(e) => handlePriceChange(item.productId, e.target.value)}
                          min="0"
                          step="0.01"
                          className="w-full px-2 py-1.5 text-center bg-gray-100 border-0 rounded text-sm font-medium focus:outline-none focus:ring-1 focus:ring-gray-900/20"
                          placeholder="0"
                        />
                      ) : (
                        <div className="px-2 py-1.5 text-center text-sm font-medium text-gray-900">₹{item.pricePerUnit?.toFixed(0) || 0}</div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Add Product Search — only when Pending */}
            {order.status === 'Pending' && (
              <div className="border-t border-gray-100 p-3 relative">
                <div className="relative">
                  <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  <input
                    type="text"
                    value={addSearch}
                    onChange={e => {
                      setAddSearch(e.target.value);
                      setShowAddDropdown(e.target.value.trim().length > 0);
                    }}
                    onFocus={() => { if (addSearch.trim()) setShowAddDropdown(true); }}
                    onBlur={() => setTimeout(() => setShowAddDropdown(false), 150)}
                    placeholder="Add product by name or code…"
                    className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-gray-900/20 focus:border-gray-300"
                  />
                </div>
                {showAddDropdown && addSearch.trim() && (
                  <div className="absolute left-3 right-3 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto">
                    {allProducts
                      .filter(p => {
                        const term = addSearch.toLowerCase();
                        return (
                          (p.name || p.brandFullName || '').toLowerCase().includes(term) ||
                          (p.code || '').toLowerCase().includes(term) ||
                          (p.brandName || '').toLowerCase().includes(term)
                        );
                      })
                      .slice(0, 15)
                      .map(p => (
                        <button
                          key={p._id}
                          onMouseDown={() => handleAddProduct(p)}
                          className="w-full px-3 py-2.5 text-left hover:bg-gray-50 flex items-start gap-2 border-b border-gray-50 last:border-0"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-gray-900 truncate">
                              {p.name || p.brandFullName || p.brandName}
                            </div>
                            <div className="text-[10px] text-gray-400 font-mono">{p.code}</div>
                          </div>
                          {order.items.some(i => i.productId === p._id || i.productId?.toString() === p._id?.toString()) && (
                            <span className="text-[10px] text-emerald-600 font-medium flex-shrink-0 mt-0.5">Added</span>
                          )}
                        </button>
                      ))
                    }
                    {allProducts.filter(p => {
                      const term = addSearch.toLowerCase();
                      return (p.name || p.brandFullName || '').toLowerCase().includes(term) || (p.code || '').toLowerCase().includes(term);
                    }).length === 0 && (
                      <div className="px-3 py-3 text-sm text-gray-400 text-center">No products found</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>


          {/* Total & Credit Card */}
          <div className="bg-gray-900 rounded-xl p-4 text-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-400 text-sm">Total Amount</span>
              <span className="font-bold text-xl">₹{totalAmount.toFixed(0)}</span>
            </div>
            
            {creditInfo && (
              <div className="pt-3 border-t border-gray-700 space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-400">Outstanding</span>
                  <span className="text-amber-400 font-semibold">₹{creditInfo.outstandingBalance?.toFixed(0) || 0}</span>
                </div>
                {creditInfo.totalPaymentReceived > 0 && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500">Paid</span>
                    <span className="text-emerald-400">₹{creditInfo.totalPaymentReceived?.toFixed(0) || 0}</span>
                  </div>
                )}
              </div>
            )}

            {order.paymentDetails && order.paymentDetails.length > 0 && (
              <div className="pt-3 mt-3 border-t border-gray-700 text-xs text-gray-400">
                Last: {order.paymentDetails[order.paymentDetails.length - 1].paymentType} • ₹{order.paymentDetails[order.paymentDetails.length - 1].amount?.toFixed(0)}
              </div>
            )}
          </div>

          {/* Credit Status */}
          {creditInfo && (
            <div className="flex items-center gap-2 p-3 bg-white rounded-xl border border-gray-100">
              <span className="text-xs text-gray-500">Credit Status:</span>
              <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                creditInfo.creditStatus === 'Cleared' ? 'bg-emerald-100 text-emerald-700' :
                creditInfo.creditStatus === 'Overdue' ? 'bg-red-100 text-red-700' :
                'bg-gray-100 text-gray-700'
              }`}>
                {creditInfo.creditStatus}
              </span>
            </div>
          )}
        </div>
      </main>

      {/* Fixed Bottom Actions */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-bottom z-40">
        <div className="px-4 py-3 max-w-2xl mx-auto space-y-2">
          {order.status === 'Pending' && (
            <button
              onClick={handleApproveOrder}
              disabled={saving || totalAmount === 0}
              className="w-full py-3 bg-emerald-600 text-white rounded-xl font-medium text-sm active:scale-[0.98] transition-transform disabled:opacity-50"
            >
              {saving ? 'Approving...' : `Approve Order • ₹${totalAmount.toFixed(0)}`}
            </button>
          )}

          {order.status === 'Approved' && (
            <div className="flex gap-2">
              {/* <button
                onClick={handleDownloadBill}
                disabled={downloadingBill}
                className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-medium text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-50"
              >
                {downloadingBill ? (
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                )}
                Bill
              </button> */}
              <button
                onClick={() => setShowCompanyPicker(true)}
                disabled={downloadingBill}
                className="py-2.5 px-4 bg-gray-100 text-gray-700 rounded-xl font-medium text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-50"
              >
                Bill
                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>                                          
              </button>
              {(order.paymentStatus === 'Credited' || order.paymentStatus === 'Partial') && (
                <button
                  onClick={() => {
                    setCashPayment({ 
                      amount: 0, 
                      notes: '', 
                      selected: true,
                      denominations: {
                        note2000: 0, note500: 0, note200: 0, note100: 0, note50: 0,
                        note20: 0, note10: 0, coin10: 0, coin5: 0, coin2: 0, coin1: 0
                      }
                    });
                    setChequePayment({ amount: 0, chequeNumber: '', chequeDate: '', bankName: '', notes: '', selected: false });
                    setShowPaymentModal(true);
                  }}
                  className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl font-medium text-sm active:scale-[0.98] transition-transform"
                >
                  Record Payment
                </button>
              )}
            </div>
          )}

          {order.paymentStatus === 'Paid' && (
            <div className="text-center py-2 text-emerald-600 font-medium text-sm flex items-center justify-center gap-1">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Payment Complete
            </div>
          )}

          {/* Delete Order button — only when no payment and no bill cancellation */}
          {order.status !== 'Deleted' &&
            ['Pending', 'Approved'].includes(order.status) &&
            !((order.paymentDetails || []).reduce((s, p) => s + (p.amount || 0), 0) > 0) &&
            !(parseFloat(order.totalBillCancelAmount || 0) > 0) &&
            !order.driverLoadId && !order.assignedDriver && (
            <button
              onClick={() => { setDeleteReason(''); setShowDeleteModal(true); }}
              className="w-full py-2.5 border border-red-300 text-red-600 rounded-xl font-medium text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform hover:bg-red-50 mt-1"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Delete Order (Restore Stock)
            </button>
          )}
        </div>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center">
          <div 
            className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl max-h-[90vh] overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2 pb-1 sm:hidden">
              <div className="w-8 h-1 bg-gray-300 rounded-full"></div>
            </div>
            
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Record Payment</h2>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-4 overflow-y-auto max-h-[70vh]">
              {/* Outstanding Info */}
              <div className="mb-4 p-3 bg-gray-50 rounded-xl">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Order Total</span>
                  <span className="font-medium text-gray-900">₹{order.totalAmount?.toFixed(0)}</span>
                </div>
                {(() => {
                  const cashPaid = (order.paymentDetails || [])
                    .filter(p => p.paymentType === 'Cash')
                    .reduce((sum, p) => sum + p.amount, 0);
                  const chequeCleared = (order.paymentDetails || [])
                    .filter(p => p.paymentType === 'Cheque' && p.chequeStatus === 'Cleared')
                    .reduce((sum, p) => sum + p.amount, 0);
                  const effectivePaid = cashPaid + chequeCleared;
                  const remaining = Math.max(0, order.totalAmount - effectivePaid);
                  
                  return (
                    <div className="flex items-center justify-between text-sm mt-1">
                      <span className="text-gray-500">Remaining</span>
                      <span className="font-bold text-red-600">₹{remaining.toFixed(0)}</span>
                    </div>
                  );
                })()}
              </div>

              {/* Payment History */}
              {order.paymentDetails && order.paymentDetails.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-xs font-medium text-gray-500 mb-2">Payment History</h3>
                  <div className="space-y-1.5 max-h-24 overflow-auto">
                    {order.paymentDetails.slice().reverse().map((p, idx) => (
                      <div key={idx} className={`p-2 rounded-lg text-xs flex items-center justify-between ${
                        p.paymentType === 'Cheque' && p.chequeStatus !== 'Cleared' 
                          ? 'bg-amber-50' : 'bg-emerald-50'
                      }`}>
                        <div>
                          <span className="font-medium text-gray-700">{p.paymentType}</span>
                          {p.paymentType === 'Cheque' && (
                            <span className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded ${
                              p.chequeStatus === 'Cleared' ? 'bg-emerald-200 text-emerald-800' :
                              p.chequeStatus === 'Bounced' ? 'bg-red-200 text-red-800' :
                              'bg-amber-200 text-amber-800'
                            }`}>
                              {p.chequeStatus || 'Pending'}
                            </span>
                          )}
                        </div>
                        <span className="font-semibold text-gray-900">₹{p.amount?.toFixed(0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Payment Type Selection */}
              <div className="mb-4">
                <label className="text-xs font-medium text-gray-500 mb-2 block">Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => { setCashPayment({ ...cashPayment, selected: true }); setChequePayment({ ...chequePayment, selected: false }); }}
                    className={`py-2.5 px-4 rounded-lg font-medium text-sm transition-all ${
                      !chequePayment.selected
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => { setChequePayment({ ...chequePayment, selected: true }); setCashPayment({ ...cashPayment, selected: false }); }}
                    className={`py-2.5 px-4 rounded-lg font-medium text-sm transition-all ${
                      chequePayment.selected
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Cheque
                  </button>
                </div>
              </div>

              {/* Cash Denomination */}
              {!chequePayment.selected && (
                <div className="mb-4 p-3 bg-emerald-50 rounded-xl">
                  <h4 className="text-xs font-medium text-emerald-800 mb-2">Denomination</h4>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DENOMINATION_FIELDS.map((field) => (
                      <div key={field.key} className="flex items-center gap-1.5 bg-white p-1.5 rounded-lg">
                        <label className="text-[10px] font-medium text-gray-500 w-12">{field.label}</label>
                        <input
                          type="number"
                          min="0"
                          value={cashPayment.denominations?.[field.key] || 0}
                          onChange={(e) => handleDenominationChange(field.key, e.target.value)}
                          className="w-12 px-1.5 py-1 text-xs border border-gray-200 rounded text-center focus:outline-none focus:ring-1 focus:ring-gray-900/20"
                        />
                        <span className="text-[9px] text-gray-400 flex-1 text-right">
                          ₹{((cashPayment.denominations?.[field.key] || 0) * field.value).toLocaleString()}
                        </span>
                      </div>
                    ))}
                    {/* Coins - single total amount field */}
                    <div className="flex items-center gap-1.5 bg-yellow-50 p-1.5 rounded-lg col-span-2">
                      <label className="text-[10px] font-medium text-yellow-700 w-12">🪙 Coins</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={cashPayment.coins || 0}
                        onChange={(e) => handleCoinsChange(e.target.value)}
                        placeholder="Total coin amount"
                        className="flex-1 px-1.5 py-1 text-xs border border-yellow-300 rounded text-center focus:outline-none focus:ring-1 focus:ring-yellow-500 bg-white"
                      />
                      <span className="text-[9px] text-yellow-600">
                        ₹{(cashPayment.coins || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 pt-2 border-t border-emerald-200 flex justify-between items-center">
                    <span className="text-xs font-medium text-emerald-700">Total</span>
                    <span className="font-bold text-emerald-800">
                      ₹{calculateDenominationTotal(cashPayment.denominations, cashPayment.coins).toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              {/* Cheque Details */}
              {chequePayment.selected && (
                <div className="mb-4 space-y-3">
                  <div>
                    <label className="text-xs font-medium text-gray-500 mb-1 block">Amount ₹ *</label>
                    <input
                      type="number"
                      value={chequePayment.amount || ''}
                      onChange={(e) => setChequePayment({ ...chequePayment, amount: parseFloat(e.target.value) || 0 })}
                      placeholder="0"
                      min="0"
                      className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-1 block">Cheque # *</label>
                      <input
                        type="text"
                        value={chequePayment.chequeNumber}
                        onChange={(e) => setChequePayment({ ...chequePayment, chequeNumber: e.target.value })}
                        placeholder="Number"
                        className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-1 block">Date</label>
                      <input
                        type="date"
                        value={chequePayment.chequeDate}
                        onChange={(e) => setChequePayment({ ...chequePayment, chequeDate: e.target.value })}
                        className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-500 mb-1 block">Bank *</label>
                    <input
                      type="text"
                      value={chequePayment.bankName}
                      onChange={(e) => setChequePayment({ ...chequePayment, bankName: e.target.value })}
                      placeholder="Bank name"
                      className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    />
                  </div>
                </div>
              )}

              {/* Notes */}
              <div className="mb-4">
                <label className="text-xs font-medium text-gray-500 mb-1 block">Notes</label>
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
                  placeholder="Optional notes"
                  className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                />
              </div>
            </div>

            {/* Submit Button */}
            <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 safe-area-bottom">
              <button
                onClick={() => handlePaymentSubmit(chequePayment.selected ? 'Cheque' : 'Cash')}
                disabled={
                  saving ||
                  (chequePayment.selected ? chequePayment.amount <= 0 : cashPayment.amount <= 0) ||
                  (chequePayment.selected && (!chequePayment.chequeNumber || !chequePayment.bankName))
                }
                className="w-full py-3 bg-gray-900 text-white rounded-xl font-medium text-sm active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Processing...
                  </span>
                ) : (
                  `Submit ₹${(chequePayment.selected ? chequePayment.amount : cashPayment.amount || 0).toFixed(0)} ${chequePayment.selected ? 'Cheque' : 'Cash'}`
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-80 mx-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">Delete Order?</h3>
                <p className="text-xs text-gray-500">This will restore stock and reverse credit entries.</p>
              </div>
            </div>
            <textarea
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm mb-4 resize-none focus:outline-none focus:ring-1 focus:ring-gray-300"
              rows={2}
              placeholder="Reason (optional)"
              value={deleteReason}
              onChange={e => setDeleteReason(e.target.value)}
            />
            <div className="flex gap-2">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteOrder}
                disabled={deletingOrder}
                className="flex-1 py-2.5 bg-red-600 text-white rounded-xl text-sm font-medium disabled:opacity-60"
              >
                {deletingOrder ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Company Name Picker for Bill Generation */}
      {showCompanyPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-72 mx-4">
            <h3 className="text-sm font-bold text-gray-900 mb-1 text-center">Generate Bill</h3>
            <p className="text-xs text-gray-500 text-center mb-5">Select company name for the bill header</p>
            <div className="flex flex-col gap-3">
              {['MAHAVIR ENTERPRISE', 'CRATE EASY'].map(company => (
                <button
                  key={company}
                  onClick={() => {
                    setShowCompanyPicker(false);
                    handleRegenerateBill(company);
                  }}
                  className="w-full px-4 py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform"
                >
                  {company}
                </button>
              ))}
              <button
                onClick={() => setShowCompanyPicker(false)}
                className="w-full px-4 py-2 text-sm text-gray-500"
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
