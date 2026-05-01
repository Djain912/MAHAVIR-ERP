import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const DENOMINATION_FIELDS = [
  { key: 'note2000', label: '₹2000', value: 2000 },
  { key: 'note500', label: '₹500', value: 500 },
  { key: 'note200', label: '₹200', value: 200 },
  { key: 'note100', label: '₹100', value: 100 },
  { key: 'note50', label: '₹50', value: 50 },
  { key: 'note20', label: '₹20', value: 20 },
  { key: 'note10', label: '₹10', value: 10 }
];

// Helper: Check if input is valid partial decimal (allows "5.", "5.0", etc. while typing)
// Limits to max 2 decimal digits since all pack sizes are < 100 (pieces are at most 2 digits)
const isValidDecimalInput = (value) => {
  if (value === '' || value === '.') return true;
  return /^\d*\.?\d{0,2}$/.test(value);
};

// Helper: Parse pack size string "Pack of 40" → 40
const parsePackSize = (packSizeStr) => {
  if (typeof packSizeStr === 'number') return packSizeStr;
  const match = String(packSizeStr || '').match(/\d+/);
  return match ? parseInt(match[0], 10) : 12;
};

// Helper: Parse "boxes.pieces" string → { boxes, pieces }
// Always pads decimal to 2 digits to match backend convention:
// "0.2" → 20 pieces, "0.04" → 4 pieces, "1.08" → 8 pieces
const parseBoxesPieces = (value) => {
  const str = String(value ?? '0');
  const parts = str.split('.');
  const boxes = parseInt(parts[0], 10) || 0;
  // Pad to 2 decimal digits so "2" → "20" and "04" stays "04"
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
// If pieces ≥ packSize, carry over to next box
const validateBoxesPieces = (value, packSizeStr) => {
  if (value === '' || value === null || value === undefined) return '';
  const ps = parsePackSize(packSizeStr);
  const { boxes, pieces } = parseBoxesPieces(value);
  if (pieces >= ps) {
    const extraBoxes = Math.floor(pieces / ps);
    const remaining = pieces % ps;
    const newBoxes = boxes + extraBoxes;
  // Pad remainder to 2 digits so "1.1" isn't misread as 10 pieces
    return remaining > 0 ? `${newBoxes}.${String(remaining).padStart(2, '0')}` : String(newBoxes);
  }
  return String(value);
};

const CREATOR_NAMES = ['VIPUL', 'TUSHAR', 'KAMLESH', 'DINESH', 'MAHAVIR', 'ASHOK', 'ACCOUNTANT'];

const isValidTenDigitPhone = (phone) => /^[6-9]\d{9}$/.test(String(phone || '').trim());

const generateFallbackPhone = () => {
  const randomPart = Math.floor(Math.random() * 1000000000).toString().padStart(9, '0');
  return `9${randomPart}`;
};

const AdminCreateOrder = ({ admin }) => {
  const navigate = useNavigate();
  const searchInputRef = useRef(null);
  const customerSearchRef = useRef(null);
  const qtyRefs = useRef({}); // productId → qty input element
  const productDropdownRef = useRef(null); // product dropdown container
  const customerDropdownRef = useRef(null); // customer dropdown container
  const productItemRefs = useRef({}); // idx → dropdown button element
  const customerItemRefs = useRef({}); // idx → dropdown button element
  const [highlightedProductIdx, setHighlightedProductIdx] = useState(-1);
  const [highlightedCustomerIdx, setHighlightedCustomerIdx] = useState(-1);

  // Customer state
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [newCustomerMode, setNewCustomerMode] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({
    name: '',
    phone: '',
    customerType: 'Retailer'
  });

  // Product state
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState({}); // { productId: { ...productData, quantity, pricePerUnit } }
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [customerRates, setCustomerRates] = useState({}); // { productId: customRate } from CustomerPricing

  // Payment state
  const [paymentMode, setPaymentMode] = useState('Credit'); // 'Credit', 'Cash', 'Cheque'
  const [cashPayment, setCashPayment] = useState({
    amount: 0,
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
    bankName: ''
  });

  // UI state
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [whoCreated, setWhoCreated] = useState('');
  const [description, setDescription] = useState('');

  // Fetch customers and products on mount
  useEffect(() => {
    fetchCustomers();
    fetchProducts();
  }, []);

  // Filter customers based on search
  useEffect(() => {
    if (customerSearch.trim()) {
      const term = customerSearch.toLowerCase();
      const filtered = customers.filter(c =>
        c.name?.toLowerCase().includes(term) ||
        c.phone?.includes(term)
      );
      setFilteredCustomers(filtered);
      setShowCustomerDropdown(filtered.length > 0);
    } else {
      setFilteredCustomers([]);
      setShowCustomerDropdown(false);
    }
  }, [customerSearch, customers]);

  // Filter products based on search
  useEffect(() => {
    if (productSearch.trim()) {
      const term = productSearch.toLowerCase();
      const filtered = products.filter(p =>
        (p.brandFullName || p.name || '').toLowerCase().includes(term) ||
        (p.code || '').toLowerCase().includes(term) ||
        (p.brandName || '').toLowerCase().includes(term)
      );
      setFilteredProducts(filtered);
      setShowProductDropdown(filtered.length > 0);
    } else {
      setFilteredProducts([]);
      setShowProductDropdown(false);
    }
  }, [productSearch, products]);

  // Reset arrow-key highlight when search changes
  useEffect(() => { setHighlightedProductIdx(-1); }, [productSearch]);
  useEffect(() => { setHighlightedCustomerIdx(-1); }, [customerSearch]);

  // Scroll highlighted product into view when navigating with arrow keys
  useEffect(() => {
    if (highlightedProductIdx < 0) return;
    const el = productItemRefs.current[highlightedProductIdx];
    if (el && productDropdownRef.current) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedProductIdx]);

  // Scroll highlighted customer into view when navigating with arrow keys
  useEffect(() => {
    if (highlightedCustomerIdx < 0) return;
    const el = customerItemRefs.current[highlightedCustomerIdx];
    if (el && customerDropdownRef.current) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedCustomerIdx]);

  // Global '+' key → focus product search
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore if already in an input/textarea/select
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchCustomers = async () => {
    try {
      // Fetch from counter sale customers (existing customers in the system)
      const response = await axios.get('/api/counter-sale/admin/customers', {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      setCustomers(response.data.customers || []);
    } catch (err) {
      console.error('Error fetching customers:', err);
      // If no endpoint exists, we'll allow manual entry
    }
  };

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/counter-sale/products');
      setProducts(response.data.products || []);
    } catch (err) {
      console.error('Error fetching products:', err);
      setError('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCustomer = async (customer) => {
    setSelectedCustomer(customer);
    setCustomerSearch(customer.name);
    setShowCustomerDropdown(false);
    setNewCustomerMode(false);

    // Fetch custom rates for this customer
    try {
      const customerId = customer.originalCustomerId || customer._id;
      const res = await axios.get(`/api/customer-pricing/rates/${customerId}`, {
        headers: { Authorization: `Bearer ${admin.token}` }
      });
      const rates = res.data?.data || {};
      setCustomerRates(rates);

      // Auto-update prices for already selected products
      if (Object.keys(rates).length > 0 && Object.keys(selectedProducts).length > 0) {
        const updated = { ...selectedProducts };
        Object.keys(updated).forEach(pid => {
          if (rates[pid] !== undefined) {
            updated[pid] = { ...updated[pid], pricePerUnit: rates[pid] };
          }
        });
        setSelectedProducts(updated);
      }
    } catch (err) {
      console.log('No custom pricing found, using default rates');
      setCustomerRates({});
    }
  };

  const handleAddProduct = (product) => {
    setSelectedProducts(prev => {
      if (prev[product._id]) return prev; // already added
      const customRate = customerRates[product._id];
      return {
        ...prev,
        [product._id]: {
          productId: product._id,
          productCode: product.code || '',
          productName: product.brandFullName || product.name || product.code,
          quantity: '',
          pricePerUnit: customRate !== undefined ? String(customRate) : '',
          availableQuantity: product.quantity || 0,
          packSize: product.packSize || 'Pack of 12'
        }
      };
    });
    setProductSearch('');
    setShowProductDropdown(false);
    setHighlightedProductIdx(-1);
    // Auto-focus the qty field so user can type immediately
    setTimeout(() => { qtyRefs.current[product._id]?.focus(); }, 60);
  };

  const handleUpdateProduct = (productId, field, value, isTyping = false) => {
    if (field === 'quantity') {
      if (isTyping) {
        if (isValidDecimalInput(value)) {
          setSelectedProducts(prev => ({
            ...prev,
            [productId]: { ...prev[productId], [field]: value }
          }));
        }
        return;
      }
      // Store as string to preserve decimal digits ("3.10" must stay "3.10", not 3.1)
      setSelectedProducts(prev => ({
        ...prev,
        [productId]: { ...prev[productId], [field]: String(value) }
      }));
    } else {
      // Store raw string — '0' stays '0', '' stays blank (avoids JS falsy-zero issues)
      setSelectedProducts(prev => ({
        ...prev,
        [productId]: { ...prev[productId], [field]: value }
      }));
    }
  };
  
  const handleQuantityBlur = (productId, packSize = 12) => {
    setSelectedProducts(prev => {
      const currentQty = prev[productId]?.quantity;
      const validated = validateBoxesPieces(currentQty, packSize);
      return { ...prev, [productId]: { ...prev[productId], quantity: validated } };
    });
  };

  const handleRemoveProduct = (productId) => {
    const newSelected = { ...selectedProducts };
    delete newSelected[productId];
    setSelectedProducts(newSelected);
  };

  const calculateTotal = () => {
    return Object.values(selectedProducts).reduce((sum, item) => {
      const price = parseFloat(item.pricePerUnit) || 0;
      return sum + calcLineAmount(item.quantity, price, item.packSize);
    }, 0);
  };

  const calculateDenominationTotal = (denominations, coins = 0) => {
    if (!denominations) return coins || 0;
    const noteTotal = DENOMINATION_FIELDS.reduce((sum, field) => {
      return sum + ((denominations[field.key] || 0) * field.value);
    }, 0);
    return noteTotal + (parseFloat(coins) || 0);
  };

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

  const handleCoinsChange = (value) => {
    const newCoins = parseFloat(value) || 0;
    const denominationTotal = calculateDenominationTotal(cashPayment.denominations, newCoins);
    setCashPayment({
      ...cashPayment,
      coins: newCoins,
      amount: denominationTotal
    });
  };

  const validateOrder = () => {
    // Validate customer
    if (!selectedCustomer && !newCustomerMode) {
      setError('Please select a customer or create a new one');
      return false;
    }
    
    if (newCustomerMode) {
      if (!newCustomerForm.name.trim()) {
        setError('Please enter customer name');
        return false;
      }
      if (!newCustomerForm.phone.trim() || !/^\d{10}$/.test(newCustomerForm.phone)) {
        setError('Please enter a valid 10-digit phone number');
        return false;
      }
    }

    // Validate products
    const items = Object.values(selectedProducts);
    if (items.length === 0) {
      setError('Please add at least one product');
      return false;
    }

    for (const item of items) {
      if (!(parseFloat(item.quantity) > 0)) {
        setError(`Quantity is required for "${item.productName}" (must be > 0)`);
        return false;
      }
      if (item.pricePerUnit === '' || item.pricePerUnit === null || item.pricePerUnit === undefined) {
        setError(`Price is required for "${item.productName}" (enter 0 for free items)`);
        return false;
      }
      if (item.quantity > item.availableQuantity && item.availableQuantity > 0) {
        setError(`Insufficient stock for ${item.productName}. Available: ${item.availableQuantity}`);
        return false;
      }
    }

    // Validate payment for Cash/Cheque modes
    const totalAmount = calculateTotal();
    if (paymentMode === 'Cash') {
      if (cashPayment.amount < totalAmount) {
        setError(`Cash amount (₹${cashPayment.amount}) is less than order total (₹${Math.round(totalAmount)})`);
        return false;
      }
    }
    if (paymentMode === 'Cheque') {
      if (!chequePayment.chequeNumber) {
        setError('Please enter cheque number');
        return false;
      }
      if (!chequePayment.chequeDate) {
        setError('Please enter cheque date');
        return false;
      }
      if (!chequePayment.bankName) {
        setError('Please enter bank name');
        return false;
      }
      chequePayment.amount = totalAmount;
    }

    return true;
  };

  const handleSubmitOrder = async () => {
    setError('');
    setSuccess('');
    
    if (!validateOrder()) return;

    setSubmitting(true);

    try {
      const items = Object.values(selectedProducts).map(item => ({
        productId: item.productId,
        productCode: item.productCode,
        productName: item.productName,
        quantity: item.quantity,
        pricePerUnit: parseFloat(item.pricePerUnit) || 0
      }));

      const totalAmount = calculateTotal();

      // Prepare order data
      const orderData = {
        customer: selectedCustomer ? {
          customerId: selectedCustomer._id,
          name: selectedCustomer.name,
          phone: selectedCustomer.phone,
          customerType: selectedCustomer.customerType,
          source: selectedCustomer.source || 'CounterSale',
          originalCustomerId: selectedCustomer.originalCustomerId || selectedCustomer._id
        } : {
          name: newCustomerForm.name,
          phone: newCustomerForm.phone,
          customerType: newCustomerForm.customerType,
          isNew: true
        },
        items,
        totalAmount,
        paymentMode,
        whoCreated: whoCreated || null,
        description: description.trim() || null,
        payment: paymentMode === 'Cash' ? {
          type: 'Cash',
          amount: cashPayment.amount,
          denominations: {
            ...cashPayment.denominations,
            coins: cashPayment.coins || 0  // Include coins in denominations
          }
        } : paymentMode === 'Cheque' ? {
          type: 'Cheque',
          amount: totalAmount,
          chequeNumber: chequePayment.chequeNumber,
          chequeDate: chequePayment.chequeDate,
          bankName: chequePayment.bankName
        } : null
      };

      let response;
      try {
        response = await axios.post('/api/counter-sale/admin/orders/create', orderData, {
          headers: { Authorization: `Bearer ${admin.token}` }
        });
      } catch (firstError) {
        const serverMessage = firstError?.response?.data?.message || '';
        const isPhoneValidationError = /valid\s*10-?digit\s*phone\s*number/i.test(serverMessage);
        const canRetryAsNewCustomer = !!selectedCustomer && ['Retailer', 'Wholesaler'].includes(selectedCustomer.source);

        if (!isPhoneValidationError || !canRetryAsNewCustomer) {
          throw firstError;
        }

        const retryOrderData = {
          ...orderData,
          customer: {
            name: selectedCustomer.name,
            phone: isValidTenDigitPhone(selectedCustomer.phone) ? selectedCustomer.phone : generateFallbackPhone(),
            customerType: selectedCustomer.customerType || 'Retailer',
            isNew: true
          }
        };

        response = await axios.post('/api/counter-sale/admin/orders/create', retryOrderData, {
          headers: { Authorization: `Bearer ${admin.token}` }
        });
      }

      if (response.data.success) {
        setSuccess(`Order ${response.data.order.orderNumber} created successfully!${paymentMode === 'Credit' ? ' Credit entry created.' : ' Payment recorded.'}`);
        setTimeout(() => {
          navigate('/admin/dashboard');
        }, 2000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create order');
    } finally {
      setSubmitting(false);
    }
  };

  const totalAmount = calculateTotal();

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
              <h1 className="text-base font-semibold text-gray-900">Create Order</h1>
              <p className="text-xs text-gray-500">Admin initiated</p>
            </div>
          </div>
        </div>
      </header>

      <main className="px-4 py-4 max-w-4xl mx-auto">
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
          {/* Customer Selection Card */}
          <div className="bg-white rounded-xl border border-gray-100">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <h2 className="text-sm font-semibold text-gray-900">Customer</h2>
            </div>

            <div className="p-4">
              {!selectedCustomer && !newCustomerMode && (
                <div className="space-y-3">
                  <div className="relative">
                    <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      ref={customerSearchRef}
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (!showCustomerDropdown) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedCustomerIdx(i => Math.min(i + 1, filteredCustomers.length - 1));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedCustomerIdx(i => Math.max(i - 1, 0));
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const idx = highlightedCustomerIdx >= 0 ? highlightedCustomerIdx : 0;
                          const customer = filteredCustomers[idx];
                          if (customer) handleSelectCustomer(customer);
                        } else if (e.key === 'Escape') {
                          setShowCustomerDropdown(false);
                          setHighlightedCustomerIdx(-1);
                        }
                      }}
                      placeholder="Search by name or phone..."
                      className="w-full pl-12 pr-4 py-4 bg-gray-100 border-0 rounded-xl text-base text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    />
                    {showCustomerDropdown && (
                      <div ref={customerDropdownRef} className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-96 overflow-auto">
                        {filteredCustomers.map((customer, idx) => (
                          <button
                            key={customer._id}
                            ref={(el) => { customerItemRefs.current[idx] = el; }}
                            onClick={() => handleSelectCustomer(customer)}
                            onMouseEnter={() => setHighlightedCustomerIdx(idx)}
                            className={`w-full px-4 py-3 text-left border-b border-gray-100 last:border-0 ${idx === highlightedCustomerIdx ? 'bg-gray-100' : 'hover:bg-gray-50'}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-gray-900 text-base">{customer.name}</span>
                              <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                                customer.customerType === 'Retailer' ? 'bg-blue-100 text-blue-700' :
                                customer.customerType === 'Wholesaler' ? 'bg-purple-100 text-purple-700' :
                                'bg-gray-100 text-gray-600'
                              }`}>
                                {customer.customerType}
                              </span>
                            </div>
                            <div className="text-sm text-gray-500 mt-0.5">
                              {customer.phone}
                              {customer.retailerCode && ` • ${customer.retailerCode}`}
                              {customer.wholesalerCode && ` • ${customer.wholesalerCode}`}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      setNewCustomerMode(true);
                      setCustomerSearch('');
                    }}
                    className="w-full py-2.5 px-4 border border-dashed border-gray-300 text-gray-500 rounded-lg text-sm hover:border-gray-900 hover:text-gray-900 transition-colors"
                  >
                    + New Customer
                  </button>
                </div>
              )}

              {/* New Customer Form */}
              {newCustomerMode && !selectedCustomer && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Name *</label>
                      <input
                        type="text"
                        value={newCustomerForm.name}
                        onChange={(e) => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })}
                        className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                        placeholder="Customer name"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Phone *</label>
                      <input
                        type="tel"
                        value={newCustomerForm.phone}
                        onChange={(e) => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })}
                        className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                        placeholder="10-digit phone"
                        maxLength={10}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
                      <select
                        value={newCustomerForm.customerType}
                        onChange={(e) => setNewCustomerForm({ ...newCustomerForm, customerType: e.target.value })}
                        className="w-full px-3 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                      >
                        <option value="Retailer">Retailer</option>
                        <option value="Wholesaler">Wholesaler</option>
                      </select>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setNewCustomerMode(false);
                      setNewCustomerForm({ name: '', phone: '', customerType: 'Retailer' });
                    }}
                    className="text-xs text-gray-500 hover:text-gray-700"
                  >
                    ← Back to search
                  </button>
                </div>
              )}

              {/* Selected Customer */}
              {selectedCustomer && (
                <div className="flex items-center justify-between bg-emerald-50 p-3 rounded-lg">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-emerald-900 text-sm">{selectedCustomer.name}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        selectedCustomer.customerType === 'Retailer' ? 'bg-blue-100 text-blue-700' :
                        selectedCustomer.customerType === 'Wholesaler' ? 'bg-purple-100 text-purple-700' :
                        'bg-emerald-100 text-emerald-700'
                      }`}>
                        {selectedCustomer.customerType}
                      </span>
                    </div>
                    <div className="text-xs text-emerald-700 mt-0.5">
                      {selectedCustomer.phone}
                      {selectedCustomer.retailerCode && ` • ${selectedCustomer.retailerCode}`}
                      {selectedCustomer.wholesalerCode && ` • ${selectedCustomer.wholesalerCode}`}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedCustomer(null);
                      setCustomerSearch('');
                    }}
                    className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100 rounded-lg transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Created By Selection */}
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
              </svg>
              <h2 className="text-sm font-semibold text-gray-900">Created By</h2>
            </div>
            <div className="p-4">
              <select
                value={whoCreated}
                onChange={(e) => setWhoCreated(e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-100 border-0 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
              >
                <option value="">-- Select Person --</option>
                {CREATOR_NAMES.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              {!whoCreated && (
                <p className="text-[10px] text-amber-600 mt-1.5">⚠ Please select who is creating this bill</p>
              )}
            </div>
          </div>

          {/* Products Card */}
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
              <h2 className="text-sm font-semibold text-gray-900">Products</h2>
              <span className="ml-auto text-[10px] text-gray-400">Press <kbd className="px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-gray-500 font-mono">+</kbd> to search</span>
            </div>

            <div className="p-4">
              {/* Product Search */}
              <div className="relative mb-4">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setHighlightedProductIdx(i => Math.min(i + 1, filteredProducts.length - 1));
                      setShowProductDropdown(true);
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setHighlightedProductIdx(i => Math.max(i - 1, 0));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      const idx = highlightedProductIdx >= 0 ? highlightedProductIdx : 0;
                      const product = filteredProducts[idx];
                      if (product && !selectedProducts[product._id]) handleAddProduct(product);
                    } else if (e.key === 'Escape') {
                      setShowProductDropdown(false);
                      setHighlightedProductIdx(-1);
                    }
                  }}
                  placeholder="Search products... (↑↓ to navigate, Enter to add)"
                  className="w-full pl-9 pr-4 py-2.5 bg-gray-100 border-0 rounded-lg text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                />
                {showProductDropdown && (
                  <div ref={productDropdownRef} className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                    {filteredProducts.map((product, idx) => (
                      <button
                        key={product._id}
                        ref={el => { productItemRefs.current[idx] = el; }}
                        onClick={() => handleAddProduct(product)}
                        onMouseEnter={() => setHighlightedProductIdx(idx)}
                        disabled={selectedProducts[product._id]}
                        className={`w-full px-3 py-2.5 text-left border-b border-gray-100 last:border-0 transition-colors ${
                          selectedProducts[product._id]
                            ? 'bg-gray-50 text-gray-400 cursor-not-allowed'
                            : idx === highlightedProductIdx
                            ? 'bg-indigo-50 text-gray-900'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <div>
                            <div className="font-medium text-gray-900 text-sm">{product.brandFullName || product.name}</div>
                            <div className="text-xs text-gray-500">{product.code}</div>
                          </div>
                          <span className={`text-xs px-1.5 py-0.5 rounded ${product.quantity > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                            {product.quantity || 0}
                          </span>
                        </div>
                        {selectedProducts[product._id] && (
                          <div className="text-[10px] text-gray-400 mt-0.5">Already added</div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Products */}
              {Object.keys(selectedProducts).length > 0 ? (
                <div className="space-y-2">
                  {Object.values(selectedProducts).map(item => (
                    <div key={item.productId} className="bg-gray-50 rounded-lg p-3">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-gray-900 text-sm truncate">{item.productName}</div>
                          <div className="text-[10px] text-gray-400 font-mono">{item.productCode}</div>
                          {item.availableQuantity > 0 && (
                            <div className="text-[10px] text-emerald-600">Stock: {item.availableQuantity}</div>
                          )}
                        </div>
                        <button
                          onClick={() => handleRemoveProduct(item.productId)}
                          className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <label className="block text-[10px] text-gray-500 mb-0.5">Qty (boxes.pcs) <span className="text-red-400">*</span></label>
                          <input
                            ref={el => { qtyRefs.current[item.productId] = el; }}
                            type="text"
                            inputMode="decimal"
                            value={item.quantity}
                            onChange={(e) => handleUpdateProduct(item.productId, 'quantity', e.target.value, true)}
                            onBlur={() => handleQuantityBlur(item.productId, item.packSize || 12)}
                            className={`w-full px-2 py-1.5 text-center bg-white border rounded text-sm focus:outline-none focus:ring-1 focus:ring-gray-900/20 ${
                              !(parseFloat(item.quantity) > 0) ? 'border-red-300 bg-red-50' : 'border-gray-200'
                            }`}
                            placeholder="0"
                          />
                        </div>
                        <div className="flex-1">
                          <label className="block text-[10px] text-gray-500 mb-0.5">Price ₹ <span className="text-red-400">*</span></label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.pricePerUnit}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                handleUpdateProduct(item.productId, 'pricePerUnit', val);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === '+' || e.key === '=' || e.key === 'Enter') {
                                e.preventDefault();
                                searchInputRef.current?.focus();
                                searchInputRef.current?.select();
                              }
                            }}
                            className={`w-full px-2 py-1.5 text-center bg-white border rounded text-sm focus:outline-none focus:ring-1 focus:ring-gray-900/20 ${
                              (item.pricePerUnit === '' || item.pricePerUnit === null || item.pricePerUnit === undefined) ? 'border-red-300 bg-red-50' : 'border-gray-200'
                            }`}
                            placeholder="0"
                          />
                        </div>
                        <div className="flex-1 text-right">
                          <label className="block text-[10px] text-gray-500 mb-0.5">Amount</label>
                          <div className="py-1.5 font-medium text-gray-900 text-sm">
                            ₹{calcLineAmount(item.quantity, parseFloat(item.pricePerUnit) || 0, item.packSize).toFixed(0)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-2">
                    <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                  <p className="text-sm text-gray-500">Search and add products</p>
                </div>
              )}
            </div>
          </div>

          {/* Order Summary Card */}
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <h2 className="text-sm font-semibold text-gray-900">Description</h2>
              <span className="text-[10px] text-gray-400 ml-auto">Optional</span>
            </div>
            <div className="p-4">
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a note or description for this order (will appear on the bill)..."
                rows={3}
                className="w-full px-3 py-2.5 bg-gray-100 border-0 rounded-lg text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 resize-none"
              />
            </div>
          </div>

          {/* Order Summary Card */}
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              <h2 className="text-sm font-semibold text-gray-900">Summary</h2>
            </div>

            <div className="p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Products</span>
                <span className="text-gray-900">{Object.keys(selectedProducts).length}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Total Units</span>
                <span className="text-gray-900">{Object.values(selectedProducts).reduce((sum, p) => sum + (parseFloat(p.quantity) || 0), 0).toFixed(2).replace(/\.00$/, '')}</span>
              </div>
              <hr className="border-gray-100" />
              <div className="flex justify-between">
                <span className="font-medium text-gray-900">Total</span>
                <span className="font-bold text-gray-900 text-lg">₹{totalAmount.toFixed(0)}</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Fixed Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-bottom z-40">
        <div className="px-4 py-3 max-w-4xl mx-auto">
          <button
            onClick={handleSubmitOrder}
            disabled={submitting || Object.keys(selectedProducts).length === 0}
            className={`w-full py-3 rounded-xl font-medium text-sm transition-all ${
              submitting || Object.keys(selectedProducts).length === 0
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-gray-900 text-white active:scale-[0.98]'
            }`}
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Creating...
              </span>
            ) : (
              `Create Order (Credit) • ₹${totalAmount.toFixed(0)}`
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminCreateOrder;
