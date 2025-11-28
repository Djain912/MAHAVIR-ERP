/**
 * Stock Intake Page
 * Manage warehouse stock intake with product selection, batch tracking, and inventory monitoring
 */

import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import { FaPlus, FaBox, FaExclamationTriangle } from 'react-icons/fa';
import * as stockService from '../services/stockService';
import * as productService from '../services/productService';

const StockIntake = () => {
  const [products, setProducts] = useState([]);
  const [stockList, setStockList] = useState([]);
  const [stockSummary, setStockSummary] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    product: '',
    quantity: '',
    batchNumber: '',
    expiryDate: '',
    purchaseRate: ''
  });

  // Purchase return state
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [selectedStock, setSelectedStock] = useState(null);
  const [returnData, setReturnData] = useState({
    damageReason: '',
    damagedQuantity: ''
  });
  const [damagedStockList, setDamagedStockList] = useState([]);

  const [errors, setErrors] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const dropdownRef = useRef(null);

  // Pagination state
  const [stockSummaryPage, setStockSummaryPage] = useState(1);
  const [purchaseHistoryPage, setPurchaseHistoryPage] = useState(1);
  const [returnedStockPage, setReturnedStockPage] = useState(1);
  const itemsPerPage = 10;

  // Load initial data
  useEffect(() => {
    loadProducts();
    loadStockList();
    loadStockSummary();
    loadDamagedStock();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowProductDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadProducts = async () => {
    try {
      // Pass false to get ALL products (not just active ones)
      const data = await productService.getAllProducts(false);
      console.log('📦 Loaded products:', data);
      setProducts(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('❌ Failed to load products:', error);
      toast.error('Failed to load products');
      setProducts([]);
    }
  };

  const loadStockList = async () => {
    try {
      const data = await stockService.getAllStock();
      setStockList(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error('Failed to load stock list');
      setStockList([]);
    }
  };

  const loadStockSummary = async () => {
    try {
      const data = await stockService.getStockSummary();
      setStockSummary(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to load stock summary:', error);
      setStockSummary([]);
    }
  };

  const loadDamagedStock = async () => {
    try {
      const data = await stockService.getDamagedStock();
      setDamagedStockList(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to load damaged stock:', error);
      setDamagedStockList([]);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    // Clear error for this field
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const handleProductSelect = (product) => {
    setSelectedProduct(product);
    setSearchTerm(product.brandFullName || `${product.name} - ${product.size}`);
    setFormData(prev => ({
      ...prev,
      product: product._id,
      purchaseRate: product.purchaseRate || product.pricePerUnit || ''
    }));
    setShowProductDropdown(false);
    
    // Clear product error
    if (errors.product) {
      setErrors(prev => ({ ...prev, product: '' }));
    }
  };

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchTerm(value);
    setShowProductDropdown(true);
    
    // Clear selection if user types
    if (selectedProduct) {
      setSelectedProduct(null);
      setFormData(prev => ({
        ...prev,
        product: '',
        purchaseRate: ''
      }));
    }
  };

  const filteredProducts = products.filter(product => {
    const searchLower = searchTerm.toLowerCase();
    const fullName = product.brandFullName || `${product.name} - ${product.size}`;
    const brand = product.brand || product.name || '';
    const type = product.type || '';
    const ml = product.ml || product.size || '';
    
    return (
      fullName.toLowerCase().includes(searchLower) ||
      brand.toLowerCase().includes(searchLower) ||
      type.toLowerCase().includes(searchLower) ||
      ml.toLowerCase().includes(searchLower)
    );
  });

  const validateForm = () => {
    const newErrors = {};

    if (!formData.product) newErrors.product = 'Product is required';
    if (!formData.quantity || formData.quantity <= 0) newErrors.quantity = 'Valid quantity is required';
    if (!formData.batchNumber) newErrors.batchNumber = 'Batch number is required';
    if (!formData.expiryDate) newErrors.expiryDate = 'Expiry date is required';
    if (!formData.purchaseRate || formData.purchaseRate <= 0) newErrors.purchaseRate = 'Valid purchase rate is required';

    // Check if expiry date is in the future
    if (formData.expiryDate && new Date(formData.expiryDate) <= new Date()) {
      newErrors.expiryDate = 'Expiry date must be in the future';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      toast.error('Please fix all validation errors');
      return;
    }

    setLoading(true);
    try {
      await stockService.createStock({
        product: formData.product,
        quantity: parseInt(formData.quantity),
        batchNumber: formData.batchNumber,
        expiryDate: formData.expiryDate,
        purchaseRate: parseFloat(formData.purchaseRate)
      });

      toast.success('Purchase recorded successfully!');
      
      // Reset form
      setFormData({
        product: '',
        quantity: '',
        batchNumber: '',
        expiryDate: '',
        purchaseRate: ''
      });
      setSearchTerm('');
      setSelectedProduct(null);
      setShowForm(false);
      
      // Reload data
      loadStockList();
      loadStockSummary();
    } catch (error) {
      toast.error(error.message || 'Failed to add stock');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-IN');
  };

  const isLowStock = (available, threshold = 100) => {
    return available < threshold;
  };

  const handleReturnClick = (stock) => {
    setSelectedStock(stock);
    setReturnData({
      damageReason: '',
      damagedQuantity: ''
    });
    setShowReturnModal(true);
  };

  const handleReturnSubmit = async () => {
    if (!returnData.damageReason || !returnData.damagedQuantity) {
      toast.error('Please provide damage reason and quantity');
      return;
    }

    if (parseInt(returnData.damagedQuantity) > selectedStock.remainingQuantity) {
      toast.error(`Cannot return ${returnData.damagedQuantity} units. Only ${selectedStock.remainingQuantity} available`);
      return;
    }

    setLoading(true);
    try {
      await stockService.returnDamagedStock(selectedStock._id, {
        damageReason: returnData.damageReason,
        damagedQuantity: parseInt(returnData.damagedQuantity)
      });

      toast.success('Purchase return recorded successfully!');
      setShowReturnModal(false);
      setSelectedStock(null);
      
      // Reload data
      loadStockList();
      loadStockSummary();
      loadDamagedStock();
    } catch (error) {
      toast.error(error.message || 'Failed to record purchase return');
    } finally {
      setLoading(false);
    }
  };

  // Calculate profit for a product based on selling rate from Product model
  const calculateProfit = (stock) => {
    if (!stock.product || !stock.product.pricePerUnit) return null;
    const sellingRate = stock.product.pricePerUnit;
    const purchaseRate = stock.purchaseRate;
    const profit = sellingRate - purchaseRate;
    const profitPercent = ((profit / purchaseRate) * 100).toFixed(2);
    return { profit, profitPercent };
  };

  // Pagination helpers
  const getPaginatedData = (data, page) => {
    const startIndex = (page - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return data.slice(startIndex, endIndex);
  };

  const getTotalPages = (dataLength) => {
    return Math.ceil(dataLength / itemsPerPage);
  };

  const PaginationControls = ({ currentPage, setPage, totalItems, label }) => {
    const totalPages = getTotalPages(totalItems);
    
    if (totalPages <= 1) return null;

    return (
      <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-t border-slate-200">
        <div className="text-sm text-slate-600">
          Showing <span className="font-medium">{((currentPage - 1) * itemsPerPage) + 1}</span> to{' '}
          <span className="font-medium">{Math.min(currentPage * itemsPerPage, totalItems)}</span> of{' '}
          <span className="font-medium">{totalItems}</span> {label}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage === 1}
          >
            Previous
          </Button>
          <div className="flex items-center gap-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                onClick={() => setPage(page)}
                className={`px-3 py-1 rounded-xl ${
                  currentPage === page
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {page}
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            Next
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-800">Purchase Management</h1>
        <Button
          variant="primary"
          icon={showForm ? null : FaPlus}
          onClick={() => setShowForm(!showForm)}
        >
          {showForm ? 'Cancel' : 'Add New Purchase'}
        </Button>
      </div>

      {/* Stock Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-slate-100 rounded-xl p-3">
              <FaBox className="h-6 w-6 text-slate-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-slate-600">Total Products</p>
              <p className="text-2xl font-bold text-slate-800">{products.length}</p>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-emerald-100 rounded-xl p-3">
              <FaBox className="h-6 w-6 text-emerald-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-slate-600">Total Stock Items</p>
              <p className="text-2xl font-bold text-slate-800">{stockList.length}</p>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-amber-100 rounded-xl p-3">
              <FaExclamationTriangle className="h-6 w-6 text-amber-500" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-slate-600">Low Stock Alerts</p>
              <p className="text-2xl font-bold text-slate-800">
                {stockSummary.filter(s => isLowStock(s.availableQuantity)).length}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Add Purchase Form */}
      {showForm && (
        <Card title="Add New Purchase">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Searchable Product Dropdown */}
              <div className="relative" ref={dropdownRef}>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Product *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={handleSearchChange}
                    onFocus={() => setShowProductDropdown(true)}
                    placeholder="Search products..."
                    className={`w-full px-4 py-2 border ${
                      errors.product ? 'border-rose-500' : 'border-slate-300'
                    } rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-transparent`}
                  />
                  {selectedProduct && (
                    <div className="absolute right-3 top-2.5 text-emerald-600">
                      ✓
                    </div>
                  )}
                </div>
                {errors.product && (
                  <p className="mt-1 text-sm text-rose-600">{errors.product}</p>
                )}
                
                {/* Dropdown List */}
                {showProductDropdown && filteredProducts.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                    {filteredProducts.map((product) => (
                      <div
                        key={product._id}
                        onClick={() => handleProductSelect(product)}
                        className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0"
                      >
                        <div className="font-medium text-slate-800">
                          {product.brandFullName || `${product.name} - ${product.size}`}
                        </div>
                        <div className="text-sm text-slate-600 mt-1 flex justify-between">
                          <span>{product.brand} • {product.type} • {product.ml || product.size}</span>
                          <span className="font-semibold text-emerald-600">
                            ₹{product.purchaseRate || product.pricePerUnit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* No results */}
                {showProductDropdown && searchTerm && filteredProducts.length === 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg p-4 text-center text-slate-500">
                    No products found
                  </div>
                )}
              </div>

              <Input
                label="Quantity *"
                type="number"
                name="quantity"
                value={formData.quantity}
                onChange={handleInputChange}
                error={errors.quantity}
                placeholder="Enter quantity"
                min="1"
              />

              <Input
                label="Batch Number *"
                type="text"
                name="batchNumber"
                value={formData.batchNumber}
                onChange={handleInputChange}
                error={errors.batchNumber}
                placeholder="e.g., BATCH001"
              />

              <Input
                label="Expiry Date *"
                type="date"
                name="expiryDate"
                value={formData.expiryDate}
                onChange={handleInputChange}
                error={errors.expiryDate}
              />

              <Input
                label="Purchase Rate (₹) *"
                type="number"
                name="purchaseRate"
                value={formData.purchaseRate}
                onChange={handleInputChange}
                error={errors.purchaseRate}
                placeholder="0.00"
                step="0.01"
                min="0"
              />
            </div>

            {selectedProduct && selectedProduct.pricePerUnit && formData.purchaseRate && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <h4 className="font-semibold text-emerald-900 mb-2">📊 Profit Analysis</h4>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-slate-600">Purchase Rate</p>
                    <p className="font-bold text-slate-800">₹{parseFloat(formData.purchaseRate).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-slate-600">Selling Rate</p>
                    <p className="font-bold text-slate-800">₹{selectedProduct.pricePerUnit.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-slate-600">Profit per Unit</p>
                    <p className="font-bold text-emerald-600">
                      ₹{(selectedProduct.pricePerUnit - parseFloat(formData.purchaseRate)).toFixed(2)} 
                      ({(((selectedProduct.pricePerUnit - parseFloat(formData.purchaseRate)) / parseFloat(formData.purchaseRate)) * 100).toFixed(2)}%)
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={loading}
              >
                {loading ? 'Recording...' : 'Record Purchase'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Available Stock Summary */}
      <Card title="Available Stock Summary">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Product
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Category
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Available Qty
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {stockSummary.length === 0 ? (
                <tr>
                  <td colSpan="4" className="px-6 py-4 text-center text-slate-500">
                    No stock available
                  </td>
                </tr>
              ) : (
                getPaginatedData(stockSummary, stockSummaryPage).map((item) => (
                  <tr key={item._id} className={isLowStock(item.availableQuantity) ? 'bg-amber-50' : ''}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-800">{item.productName}</div>
                      <div className="text-sm text-slate-500">{item.productSize}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {item.productCategory}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-800">
                      {item.availableQuantity} units
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {isLowStock(item.availableQuantity) ? (
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-amber-100 text-amber-800">
                          Low Stock
                        </span>
                      ) : (
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-emerald-100 text-emerald-800">
                          In Stock
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          currentPage={stockSummaryPage}
          setPage={setStockSummaryPage}
          totalItems={stockSummary.length}
          label="items"
        />
      </Card>

      {/* Purchase History */}
      <Card title="Purchase History">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Product
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Batch Number
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Quantity
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Remaining
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Expiry Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Purchase Rate
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Profit/Unit
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Date Added
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {stockList.length === 0 ? (
                <tr>
                  <td colSpan="9" className="px-6 py-4 text-center text-gray-500">
                    No purchase records found
                  </td>
                </tr>
              ) : (
                getPaginatedData(stockList, purchaseHistoryPage).map((stock) => {
                  const profitData = calculateProfit(stock);
                  return (
                    <tr key={stock._id} className={stock.isDamaged ? 'bg-rose-50' : ''}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-800">
                          {stock.product?.brandFullName || stock.product?.name || stock.productId?.brandFullName || stock.productId?.name || 'Unknown Product'}
                        </div>
                        <div className="text-sm text-slate-500">
                          {stock.product?.size || stock.productId?.size || '-'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                        {stock.batchNumber}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                        {stock.quantity}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-800">
                        {stock.remainingQuantity}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                        {formatDate(stock.expiryDate)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                        ₹{stock.purchaseRate}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {profitData ? (
                          <div>
                            <div className="font-semibold text-emerald-600">
                              ₹{profitData.profit.toFixed(2)}
                            </div>
                            <div className="text-xs text-slate-500">
                              ({profitData.profitPercent}%)
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                        {formatDate(stock.createdAt)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {!stock.isDamaged && stock.remainingQuantity > 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleReturnClick(stock)}
                          >
                            Return
                          </Button>
                        )}
                        {stock.isDamaged && (
                          <span className="px-2 py-1 text-xs bg-rose-100 text-rose-800 rounded-xl">
                            Returned
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          currentPage={purchaseHistoryPage}
          setPage={setPurchaseHistoryPage}
          totalItems={stockList.length}
          label="records"
        />
      </Card>

      {/* Purchase Returns */}
      {damagedStockList.length > 0 && (
        <Card title="Purchase Returns (Damaged Goods)">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Product
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Batch Number
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Damaged Qty
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Reason
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Loss Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Returned By
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Return Date
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {getPaginatedData(damagedStockList, returnedStockPage).map((stock) => (
                  <tr key={stock._id} className="bg-rose-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-800">
                        {stock.product?.brandFullName || stock.product?.name || stock.productId?.brandFullName || stock.productId?.name || 'Unknown Product'}
                      </div>
                      <div className="text-sm text-slate-500">
                        {stock.product?.size || stock.productId?.size || '-'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                      {stock.batchNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-rose-600">
                      {stock.damagedQuantity} units
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-700">
                      {stock.damageReason}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-rose-600">
                      ₹{(stock.damagedQuantity * stock.purchaseRate).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {stock.returnedBy?.name || 'Unknown'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {formatDate(stock.returnedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls
            currentPage={returnedStockPage}
            setPage={setReturnedStockPage}
            totalItems={damagedStockList.length}
            label="returns"
          />
        </Card>
      )}

      {/* Return Modal */}
      {showReturnModal && selectedStock && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-bold text-slate-800 mb-4">
              Record Purchase Return
            </h3>
            
            <div className="mb-4 p-3 bg-slate-50 rounded-xl">
              <p className="text-sm text-slate-600">Product</p>
              <p className="font-semibold text-slate-800">{selectedStock.product?.brandFullName || selectedStock.product?.name || selectedStock.productId?.brandFullName || selectedStock.productId?.name || 'Unknown Product'} - {selectedStock.product?.size || selectedStock.productId?.size || 'N/A'}</p>
              <p className="text-sm text-slate-600 mt-2">Available Quantity</p>
              <p className="font-semibold text-slate-800">{selectedStock.remainingQuantity} units</p>
            </div>

            <div className="space-y-4">
              <Input
                label="Damaged Quantity *"
                type="number"
                value={returnData.damagedQuantity}
                onChange={(e) => setReturnData(prev => ({ ...prev, damagedQuantity: e.target.value }))}
                placeholder="Enter quantity"
                min="1"
                max={selectedStock.remainingQuantity}
              />

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Damage Reason *
                </label>
                <textarea
                  value={returnData.damageReason}
                  onChange={(e) => setReturnData(prev => ({ ...prev, damageReason: e.target.value }))}
                  placeholder="e.g., Broken bottles, Expired, Quality issues..."
                  className="w-full px-4 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-transparent"
                  rows="3"
                  maxLength="500"
                />
                <p className="mt-1 text-sm text-slate-500">
                  {returnData.damageReason.length}/500 characters
                </p>
              </div>

              {returnData.damagedQuantity && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
                  <p className="text-sm text-rose-800">
                    <strong>Loss Amount:</strong> ₹{(parseInt(returnData.damagedQuantity) * selectedStock.purchaseRate).toFixed(2)}
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setShowReturnModal(false);
                  setSelectedStock(null);
                }}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleReturnSubmit}
                disabled={loading}
              >
                {loading ? 'Recording...' : 'Record Return'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockIntake;
