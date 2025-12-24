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
            quantity: item.quantity || 1,
            availableQuantity: product.availableQuantity
          };
        } else {
          // Product not found in available products, but still add it from order
          preSelectedProducts[productId] = {
            productId: productId,
            code: item.productCode || (item.productId?.code) || 'N/A',
            name: item.productName || (item.productId?.brandFullName) || (item.productId?.name) || 'Unknown Product',
            quantity: item.quantity || 1,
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

  const updateQuantity = (productId, quantity) => {
    const qty = parseInt(quantity) || 0;
    
    if (qty <= 0) {
      // Remove product
      const newSelected = { ...selectedProducts };
      delete newSelected[productId];
      setSelectedProducts(newSelected);
    } else {
      // Update or add product
      const product = products.find(p => p._id === productId);
      const maxQty = product?.availableQuantity || 0;
      
      setSelectedProducts({
        ...selectedProducts,
        [productId]: {
          productId: product._id,
          code: product.code,
          name: product.brandFullName || product.name,
          quantity: Math.min(qty, maxQty),
          availableQuantity: maxQty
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

  const totalItems = Object.values(selectedProducts).reduce((sum, p) => sum + p.quantity, 0);
  const productCount = Object.keys(selectedProducts).length;

  return (
    <div className="min-h-screen bg-slate-100 pb-32">
      {/* Mobile-First Sticky Header */}
      <div className="bg-slate-800 text-white sticky top-0 z-50">
        <div className="px-4 py-3 safe-area-top">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate('/my-orders')}
              className="p-2 -ml-2 hover:bg-slate-700 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className="text-center flex-1">
              <h1 className="text-lg font-semibold">
                {isEditMode ? 'Edit Order' : 'New Order'}
              </h1>
              <p className="text-xs text-slate-300">{user.customerType}</p>
            </div>
            <button
              onClick={onLogout}
              className="p-2 -mr-2 hover:bg-slate-700 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="px-4 pb-3">
          <div className="relative">
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search products..."
              className="w-full pl-10 pr-10 py-3 bg-slate-700 border-0 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-500"
            />
            <svg
              className="absolute left-3 top-3.5 w-5 h-5 text-slate-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-3.5 text-slate-400 hover:text-white"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Messages */}
      {(error || success) && (
        <div className="px-4 pt-4">
          {error && (
            <div className="bg-rose-100 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-sm flex items-center gap-2">
              <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </div>
          )}
          {success && (
            <div className="bg-emerald-100 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl text-sm flex items-center gap-2">
              <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {success}
            </div>
          )}
        </div>
      )}

      {/* Product List */}
      <div className="px-4 py-4">
        {productsLoading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-12 h-12 border-4 border-slate-300 border-t-slate-800 rounded-full animate-spin"></div>
            <p className="mt-4 text-slate-500 text-sm">Loading products...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-20 h-20 bg-slate-200 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <p className="text-slate-600 font-medium">No products found</p>
            <p className="text-slate-400 text-sm mt-1">Try a different search term</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredProducts.map(product => {
              const isSelected = selectedProducts[product._id];
              const quantity = selectedProducts[product._id]?.quantity || 0;
              const productName = product.brandFullName || product.name || 'Unnamed Product';
              
              return (
                <div 
                  key={product._id} 
                  className={`bg-white rounded-xl p-4 border-2 transition-all ${
                    isSelected ? 'border-slate-800 shadow-md' : 'border-transparent shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Product Info */}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-slate-800 text-sm leading-tight">
                        {productName}
                      </h3>
                      {product.code && (
                        <p className="text-xs text-slate-400 mt-0.5">{product.code}</p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          product.availableQuantity > 10 
                            ? 'bg-emerald-100 text-emerald-700'
                            : product.availableQuantity > 0
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-rose-100 text-rose-700'
                        }`}>
                          {product.availableQuantity > 0 ? `${product.availableQuantity} available` : 'Out of stock'}
                        </span>
                      </div>
                    </div>

                    {/* Quantity Controls */}
                    <div className="flex items-center">
                      {isSelected ? (
                        <div className="flex items-center bg-slate-100 rounded-xl overflow-hidden">
                          <button
                            onClick={() => updateQuantity(product._id, quantity - 1)}
                            className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-200 active:bg-slate-300 transition-colors"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                            </svg>
                          </button>
                          <input
                            type="number"
                            value={quantity}
                            onChange={(e) => updateQuantity(product._id, e.target.value)}
                            className="w-12 h-10 text-center bg-transparent border-0 font-semibold text-slate-800 focus:outline-none"
                            min="0"
                            max={product.availableQuantity}
                          />
                          <button
                            onClick={() => updateQuantity(product._id, quantity + 1)}
                            disabled={quantity >= product.availableQuantity}
                            className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-200 active:bg-slate-300 transition-colors disabled:opacity-30"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => updateQuantity(product._id, 1)}
                          disabled={product.availableQuantity === 0}
                          className="w-10 h-10 bg-slate-800 text-white rounded-xl flex items-center justify-center hover:bg-slate-900 active:bg-slate-950 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cart Sheet Overlay */}
      {showCart && (
        <div 
          className="fixed inset-0 bg-black/50 z-50"
          onClick={() => setShowCart(false)}
        >
          <div 
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl max-h-[80vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cart Header */}
            <div className="sticky top-0 bg-white border-b border-slate-100 px-4 py-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">Your Cart</h2>
                <button
                  onClick={() => setShowCart(false)}
                  className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Cart Items */}
            <div className="p-4 overflow-y-auto max-h-[50vh]">
              {productCount === 0 ? (
                <div className="text-center py-8">
                  <p className="text-slate-500">Your cart is empty</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {Object.values(selectedProducts).map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-slate-50 p-3 rounded-xl">
                      <div className="flex-1 min-w-0 pr-3">
                        <p className="font-medium text-slate-800 text-sm truncate">{item.name}</p>
                        {item.code && <p className="text-xs text-slate-400">{item.code}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-slate-600">×{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.productId, 0)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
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

            {/* Cart Footer */}
            {productCount > 0 && (
              <div className="sticky bottom-0 bg-white border-t border-slate-100 p-4 safe-area-bottom">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-slate-600">Total Items</span>
                  <span className="font-semibold text-slate-800">{totalItems} items ({productCount} products)</span>
                </div>
                <button
                  onClick={() => {
                    setShowCart(false);
                    handleSubmitOrder();
                  }}
                  disabled={loading}
                  className="w-full py-3.5 bg-slate-800 text-white rounded-xl font-semibold hover:bg-slate-900 active:bg-slate-950 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Processing...' : (isEditMode ? 'Update Order' : 'Submit Order')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fixed Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 safe-area-bottom z-40">
        <div className="px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="text-sm text-slate-500">
                {productCount > 0 ? `${productCount} products selected` : 'No products selected'}
              </p>
              {productCount > 0 && (
                <p className="text-lg font-bold text-slate-800">{totalItems} items total</p>
              )}
            </div>
            {productCount > 0 ? (
              <div className="flex gap-2">
                <button
                  onClick={() => setShowCart(true)}
                  className="px-4 py-3 bg-slate-100 text-slate-800 rounded-xl font-medium hover:bg-slate-200 active:bg-slate-300 transition-colors relative"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-slate-800 text-white text-xs rounded-full flex items-center justify-center">
                    {productCount}
                  </span>
                </button>
                <button
                  onClick={handleSubmitOrder}
                  disabled={loading}
                  className="flex-1 py-3 bg-slate-800 text-white rounded-xl font-semibold hover:bg-slate-900 active:bg-slate-950 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Processing...' : (isEditMode ? 'Update Order' : 'Submit Order')}
                </button>
              </div>
            ) : (
              <button
                disabled
                className="px-6 py-3 bg-slate-200 text-slate-400 rounded-xl font-medium cursor-not-allowed"
              >
                Add Products
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderPage;
