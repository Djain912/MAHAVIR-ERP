import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';

const OrderPage = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const editOrder = location.state?.editOrder;
  const searchInputRef = useRef(null);
  
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState({});
  const [loading, setLoading] = useState(false);
  const [productsLoading, setProductsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [showCart, setShowCart] = useState(false);

  // Fetch available products
  useEffect(() => {
    fetchProducts();
  }, []);

  // Load order data if editing
  useEffect(() => {
    if (editOrder && products.length > 0) {
      setIsEditMode(true);
      setEditingOrderId(editOrder._id);
      
      // Pre-populate selected products
      const preSelectedProducts = {};
      editOrder.items.forEach(item => {
        // Handle both populated (object) and non-populated (string) productId
        const productId = typeof item.productId === 'object' 
          ? (item.productId?._id || item.productId?.toString())
          : item.productId;
        
        const product = products.find(p => p._id === productId);
        if (product) {
          preSelectedProducts[productId] = {
            productId: productId,
            code: product.code || item.productCode,
            name: product.brandFullName || product.name || item.productName,
            quantity: item.quantity || 0.01,
            availableQuantity: product.availableQuantity
          };
        } else {
          // Product not found in available products, but still add it from order
          preSelectedProducts[productId] = {
            productId: productId,
            code: item.productCode || (item.productId?.code) || 'N/A',
            name: item.productName || (item.productId?.brandFullName) || (item.productId?.name) || 'Unknown Product',
            quantity: item.quantity || 0.01,
            availableQuantity: 0
          };
        }
      });
      setSelectedProducts(preSelectedProducts);
    }
  }, [editOrder, products]);

  // Filter products based on search
  useEffect(() => {
    if (searchTerm.trim() === '') {
      setFilteredProducts(products);
    } else {
      const searchLower = searchTerm.toLowerCase();
      const filtered = products.filter(product =>
        (product.brandFullName && product.brandFullName.toLowerCase().includes(searchLower)) ||
        (product.name && product.name.toLowerCase().includes(searchLower)) ||
        (product.code && product.code.toLowerCase().includes(searchLower)) ||
        (product.brandName && product.brandName.toLowerCase().includes(searchLower))
      );
      setFilteredProducts(filtered);
    }
  }, [searchTerm, products]);

  const fetchProducts = async () => {
    try {
      setProductsLoading(true);
      console.log('[OrderPage] Fetching products from /api/counter-sale/products...');
      const response = await axios.get('/api/counter-sale/products');
      console.log('[OrderPage] Products response:', response.data);
      console.log('[OrderPage] Products count:', response.data.products?.length || 0);
      setProducts(response.data.products);
      setFilteredProducts(response.data.products);
    } catch (err) {
      console.error('[OrderPage] Error fetching products:', err);
      console.error('[OrderPage] Error response:', err.response?.data);
      console.error('[OrderPage] Error status:', err.response?.status);
      setError('Failed to load products. Please check your connection.');
    } finally {
      setProductsLoading(false);
    }
  };

  // Parse boxes.pieces format - e.g., "5.06" means 5 boxes + 6 pieces
  // Uses Math.round(*100) to match backend stock convention: 0.2 = 20 pieces
  const parseBoxesPieces = (value) => {
    if (typeof value === 'number') {
      if (isNaN(value) || value < 0) return 0;
      return value;
    }
    const str = String(value).trim();
    if (str === '' || str === '.') return 0;
    const parsed = parseFloat(str);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  };

  // Allow decimal input while typing (e.g., "5." or "5.0")
  const isValidDecimalInput = (value) => {
    if (value === '' || value === '.') return true;
    return /^\d*\.?\d{0,2}$/.test(value);
  };

  // Validate that pieces don't exceed pack size for the product
  const validateBoxesPieces = (value, packSize = 24) => {
    const num = parseFloat(value);
    if (isNaN(num)) return { valid: true, value: 0 };
    
    const boxes = Math.floor(num);
    const pieces = Math.round((num - boxes) * 100);
    
    // Auto-correct if pieces >= packSize: carry over to next box(es)
    if (pieces >= packSize) {
      const extraBoxes = Math.floor(pieces / packSize);
      const remaining = pieces % packSize;
      const correctedBoxes = boxes + extraBoxes;
      // Pad remainder to 2 digits so display/parsing is unambiguous
      const corrected = remaining > 0
        ? parseFloat(`${correctedBoxes}.${String(remaining).padStart(2, '0')}`)
        : correctedBoxes;
      return { valid: false, value: corrected, message: `Auto-corrected to ${corrected} (pieces can't exceed ${packSize - 1})` };
    }
    
    return { valid: true, value: num };
  };

  const updateQuantity = (productId, quantity, isTyping = false) => {
    const product = products.find(p => p._id === productId);
    const maxQty = parseBoxesPieces(product?.availableQuantity) || 0;
    const packSize = product?.packSize
      ? (typeof product.packSize === 'number' ? product.packSize : parseInt(String(product.packSize).match(/\d+/)?.[0] || '24', 10))
      : 24;
    
    // If typing, allow partial decimal input like "5." or empty
    if (isTyping) {
      const strValue = String(quantity);
      if (!isValidDecimalInput(strValue)) return; // Block invalid input
      
      // Keep the product with empty/blank value while typing - DON'T remove it
      // This allows user to backspace and retype without losing the input field
      setSelectedProducts({
        ...selectedProducts,
        [productId]: {
          productId: product._id,
          code: product.code,
          name: product.brandFullName || product.name,
          quantity: strValue, // Store raw string while typing (can be empty)
          availableQuantity: maxQty,
          packSize
        }
      });
      return;
    }
    
    // Final parse for button clicks or onBlur - validate boxes.pieces format
    const validation = validateBoxesPieces(quantity, packSize);
    if (!validation.valid) {
      // Show warning and use corrected value
      setError(validation.message);
      setTimeout(() => setError(''), 3000);
    }
    const qty = validation.value;
    
    if (qty <= 0) {
      // Remove product only on blur/button click when value is 0 or invalid
      const newSelected = { ...selectedProducts };
      delete newSelected[productId];
      setSelectedProducts(newSelected);
    } else {
      setSelectedProducts({
        ...selectedProducts,
        [productId]: {
          productId: product._id,
          code: product.code,
          name: product.brandFullName || product.name,
          quantity: Math.min(qty, maxQty),
          availableQuantity: maxQty,
          packSize
        }
      });
    }
  };

  const handleSubmitOrder = async () => {
    const selectedItems = Object.values(selectedProducts);
    
    if (selectedItems.length === 0) {
      setError('Please add at least one product');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      if (isEditMode && editingOrderId) {
        // Update existing order
        const response = await axios.put(`/api/counter-sale/orders/${editingOrderId}`, {
          items: selectedItems.map(p => ({
            productId: p.productId,
            quantity: p.quantity
          }))
        });

        if (response.data.success) {
          setSuccess('Order updated successfully!');
          setTimeout(() => {
            navigate('/my-orders');
          }, 1500);
        }
      } else {
        // Create new order
        const orderData = {
          customerId: user.customerId,
          items: selectedItems.map(p => ({
            productId: p.productId,
            quantity: p.quantity
          }))
        };

        const response = await axios.post('/api/counter-sale/orders', orderData);

        if (response.data.success) {
          setSuccess('Order submitted! Waiting for approval.');
          setSelectedProducts({});
          setTimeout(() => {
            navigate('/my-orders');
          }, 1500);
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${isEditMode ? 'update' : 'submit'} order`);
    } finally {
      setLoading(false);
    }
  };

  // Format boxes.pieces for display: whole numbers shown as-is, fractional always 2 decimal places
  // so 0.2 (= 20 pieces) displays as "0.20", not the ambiguous "0.2"
  const formatBoxesPieces = (value) => {
    if (value === null || value === undefined || value === '') return '0';
    const num = parseFloat(value);
    if (isNaN(num) || num === 0) return '0';
    return num % 1 === 0 ? String(num) : num.toFixed(2);
  };

  // Calculate total quantity in boxes.pieces format
  const totalItems = Object.values(selectedProducts).reduce((sum, p) => sum + (parseFloat(p.quantity) || 0), 0);
  const totalItemsDisplay = formatBoxesPieces(totalItems);
  const productCount = Object.keys(selectedProducts).length;

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Minimal Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50 safe-area-top">
        <div className="px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/my-orders')}
              className="p-1.5 -ml-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className="flex-1">
              <h1 className="text-base font-semibold text-gray-900">
                {isEditMode ? 'Edit Order' : 'New Order'}
              </h1>
            </div>
            <button
              onClick={onLogout}
              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>

          {/* Search Bar */}
          <div className="mt-3 relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search products..."
              className="w-full pl-9 pr-9 py-2.5 bg-gray-100 border-0 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Toast Messages */}
      {(error || success) && (
        <div className="px-4 pt-3">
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

      {/* Product List */}
      <main className="px-4 py-3">
        {productsLoading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div>
            <p className="mt-3 text-sm text-gray-500">Loading products...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mb-3">
              <svg className="w-7 h-7 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <p className="text-gray-900 font-medium text-sm">No products found</p>
            <p className="text-gray-500 text-xs mt-1">Try a different search</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredProducts.map(product => {
              const isSelected = selectedProducts[product._id];
              const quantity = selectedProducts[product._id]?.quantity ?? '';
              const numericQty = parseFloat(quantity) || 0;
              const productName = product.brandFullName || product.name || 'Unnamed Product';
              
              return (
                <div 
                  key={product._id} 
                  className={`bg-white rounded-xl p-3 transition-all ${
                    isSelected 
                      ? 'ring-2 ring-gray-900 shadow-sm' 
                      : 'border border-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Product Info */}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-gray-900 text-sm leading-snug truncate">
                        {productName}
                      </h3>
                      <div className="flex items-center gap-2 mt-1">
                        {product.code && (
                          <span className="text-[10px] text-gray-400 font-mono">{product.code}</span>
                        )}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                          product.availableQuantity > 10 
                            ? 'bg-emerald-50 text-emerald-700'
                            : product.availableQuantity > 0
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-gray-100 text-gray-500'
                        }`}>
                          {product.availableQuantity > 0 ? `${product.availableQuantity} in stock` : 'Out'}
                        </span>
                      </div>
                    </div>

                    {/* Quantity Controls - supports boxes.pieces format (e.g., 5.06 = 5 boxes + 6 pieces) */}
                    {isSelected ? (
                      <div className="flex items-center bg-gray-100 rounded-lg">
                        <button
                          onClick={() => updateQuantity(product._id, Math.max(0, numericQty - 1))}
                          className="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-gray-200 rounded-l-lg transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M20 12H4" />
                          </svg>
                        </button>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={quantity}
                          onChange={(e) => updateQuantity(product._id, e.target.value, true)}
                          onBlur={(e) => updateQuantity(product._id, e.target.value, false)}
                          placeholder="0.00"
                          className="w-14 h-8 text-center bg-transparent border-0 font-semibold text-gray-900 text-sm focus:outline-none"
                        />
                        <button
                          onClick={() => updateQuantity(product._id, Math.floor(numericQty) + 1)}
                          disabled={numericQty >= product.availableQuantity}
                          className="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-gray-200 rounded-r-lg transition-colors disabled:opacity-30"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                          </svg>
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => updateQuantity(product._id, 0.01, false)}
                        disabled={product.availableQuantity === 0}
                        className="w-8 h-8 bg-gray-900 text-white rounded-lg flex items-center justify-center hover:bg-gray-800 active:scale-95 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Cart Sheet */}
      {showCart && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50"
          onClick={() => setShowCart(false)}
        >
          <div 
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl max-h-[75vh] overflow-hidden animate-slide-up safe-area-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2 pb-1">
              <div className="w-8 h-1 bg-gray-300 rounded-full"></div>
            </div>
            
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Your Cart</h2>
              <button
                onClick={() => setShowCart(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="px-4 py-3 overflow-y-auto max-h-[45vh]">
              {productCount === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-500 text-sm">Cart is empty</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {Object.values(selectedProducts).map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-gray-50 p-3 rounded-xl">
                      <div className="flex-1 min-w-0 pr-3">
                        <p className="font-medium text-gray-900 text-sm truncate">{item.name}</p>
                        {item.code && <p className="text-[10px] text-gray-400 font-mono">{item.code}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-gray-700">×{formatBoxesPieces(item.quantity)}</span>
                        <button
                          onClick={() => updateQuantity(item.productId, 0)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {productCount > 0 && (
              <div className="px-4 py-3 border-t border-gray-100 bg-gray-50">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm text-gray-600">Total Qty</span>
                  <span className="font-semibold text-gray-900">{totalItemsDisplay} ({productCount} products)</span>
                </div>
                <button
                  onClick={() => { setShowCart(false); handleSubmitOrder(); }}
                  disabled={loading}
                  className="w-full py-3 bg-gray-900 text-white rounded-xl font-medium text-sm active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  {loading ? 'Processing...' : (isEditMode ? 'Update Order' : 'Submit Order')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-bottom z-40">
        <div className="px-4 py-3 flex items-center gap-3">
          <div className="flex-1">
            {productCount > 0 ? (
              <>
                <p className="text-xs text-gray-500">{productCount} product{productCount !== 1 ? 's' : ''}</p>
                <p className="font-bold text-gray-900">{totalItemsDisplay}</p>
              </>
            ) : (
              <p className="text-sm text-gray-500">No products selected</p>
            )}
          </div>
          
          {productCount > 0 ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowCart(true)}
                className="relative p-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-gray-900 text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                  {productCount}
                </span>
              </button>
              <button
                onClick={handleSubmitOrder}
                disabled={loading}
                className="px-5 py-2.5 bg-gray-900 text-white rounded-xl font-medium text-sm active:scale-[0.98] transition-transform disabled:opacity-50"
              >
                {loading ? 'Processing...' : (isEditMode ? 'Update' : 'Submit')}
              </button>
            </div>
          ) : (
            <button
              disabled
              className="px-5 py-2.5 bg-gray-200 text-gray-400 rounded-xl font-medium text-sm cursor-not-allowed"
            >
              Add Products
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrderPage;
