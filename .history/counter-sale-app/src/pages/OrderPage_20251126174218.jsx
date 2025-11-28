import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';

const OrderPage = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const editOrder = location.state?.editOrder;
  
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState(null);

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
        const product = products.find(p => p._id === item.productId);
        if (product) {
          preSelectedProducts[item.productId] = {
            productId: item.productId,
            code: product.code,
            name: product.name,
            quantity: item.quantity,
            availableQuantity: product.availableQuantity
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
      const filtered = products.filter(product =>
        (product.name && product.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (product.code && product.code.toLowerCase().includes(searchTerm.toLowerCase()))
      );
      setFilteredProducts(filtered);
    }
  }, [searchTerm, products]);

  const fetchProducts = async () => {
    try {
      const response = await axios.get('/api/counter-sale/products');
      setProducts(response.data.products);
      setFilteredProducts(response.data.products);
    } catch (err) {
      console.error('Error fetching products:', err);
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
          name: product.name,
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
          setSuccess('Order submitted successfully! Waiting for admin approval.');
          setSelectedProducts({});
          setTimeout(() => {
            navigate('/my-orders');
          }, 2000);
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${isEditMode ? 'update' : 'submit'} order`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                {isEditMode ? 'Edit Order' : 'Create Order'}
              </h1>
              <p className="text-sm text-gray-600">
                Welcome, {user.name} ({user.customerType})
              </p>
            </div>
            <div className="flex space-x-4">
              <button
                onClick={() => navigate('/my-orders')}
                className="px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
              >
                My Orders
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

      <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Product List Section */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Select Products</h2>
              
              {/* Search Input */}
              <div className="relative mb-6">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by product name..."
                  className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <svg
                  className="absolute left-3 top-3.5 w-5 h-5 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>

              {/* Product List */}
              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {filteredProducts.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">
                    <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                    </svg>
                    <p>No products found</p>
                  </div>
                ) : (
                  filteredProducts.map(product => (
                    <div key={product._id} className="flex items-center justify-between bg-gray-50 hover:bg-gray-100 p-4 rounded-lg transition-colors border border-gray-200">
                      <div className="flex-1">
                        <div className="font-medium text-gray-900">{product.name || 'Unnamed Product'}</div>
                        {product.code && <div className="text-sm text-gray-500">Code: {product.code}</div>}
                        <div className="text-xs text-green-600 mt-1">
                          {product.availableQuantity || 0} units available
                        </div>
                      </div>
                      
                      {/* Quantity Input */}
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => {
                            const currentQty = selectedProducts[product._id]?.quantity || 0;
                            updateQuantity(product._id, currentQty - 1);
                          }}
                          disabled={!selectedProducts[product._id] || selectedProducts[product._id].quantity <= 0}
                          className="w-8 h-8 bg-white border border-gray-300 rounded-full hover:bg-gray-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed font-semibold"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          value={selectedProducts[product._id]?.quantity || ''}
                          onChange={(e) => updateQuantity(product._id, e.target.value)}
                          placeholder="0"
                          min="0"
                          max={product.availableQuantity}
                          className="w-20 text-center border border-gray-300 rounded-lg py-2 font-medium"
                        />
                        <button
                          onClick={() => {
                            const currentQty = selectedProducts[product._id]?.quantity || 0;
                            updateQuantity(product._id, currentQty + 1);
                          }}
                          disabled={selectedProducts[product._id]?.quantity >= product.availableQuantity}
                          className="w-8 h-8 bg-white border border-gray-300 rounded-full hover:bg-gray-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed font-semibold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-lg p-6 sticky top-4">
              <h2 className="text-xl font-semibold mb-4">Order Summary</h2>
              
              <div className="space-y-4 mb-6">
                <div className="flex justify-between text-gray-600">
                  <span>Total Items:</span>
                  <span className="font-medium">
                    {Object.values(selectedProducts).reduce((sum, p) => sum + p.quantity, 0)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Product Types:</span>
                  <span className="font-medium">{Object.keys(selectedProducts).length}</span>
                </div>
                <div className="border-t pt-4">
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800">
                    <div className="font-medium mb-1">⏳ Pending Pricing</div>
                    <div className="text-xs">Admin will set prices after order submission</div>
                  </div>
                </div>
              </div>

              {/* Messages */}
              {error && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                  {error}
                </div>
              )}
              {success && (
                <div className="mb-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
                  {success}
                </div>
              )}

              {/* Submit Button */}
              <button
                onClick={handleSubmitOrder}
                disabled={loading || Object.keys(selectedProducts).length === 0}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {loading ? (isEditMode ? 'Updating...' : 'Submitting...') : (isEditMode ? 'Update Order' : 'Submit Order')}
              </button>

              <p className="text-xs text-gray-500 text-center mt-4">
                {isEditMode ? 'Update quantities and click Update Order' : 'You can edit this order until admin approves'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderPage;
