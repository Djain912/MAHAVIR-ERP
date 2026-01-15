/**
 * Stock Intake Page - Bill-Wise Purchase Management
 * Manage warehouse stock intake with invoice tracking, multi-product bills, and piece-based returns
 */

import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import { FaPlus, FaBox, FaFileInvoice, FaTruck, FaUndo, FaTrash, FaSearch, FaChevronDown, FaChevronUp } from 'react-icons/fa';
import * as stockService from '../services/stockService';
import * as productService from '../services/productService';

const StockIntake = () => {
  // Products and bills
  const [products, setProducts] = useState([]);
  const [purchaseBills, setPurchaseBills] = useState([]);
  const [stats, setStats] = useState({ totalBills: 0, totalItems: 0, totalValue: 0 });
  const [loading, setLoading] = useState(false);

  // Bill form state
  const [showBillForm, setShowBillForm] = useState(false);
  const [billForm, setBillForm] = useState({
    invoiceNumber: '',
    lrNumber: '',
    vehicleNumber: '',
    billDate: new Date().toISOString().split('T')[0],
    notes: ''
  });

  // Current bill items
  const [billItems, setBillItems] = useState([]);

  // Product search
  const [searchQuery, setSearchQuery] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [addQuantity, setAddQuantity] = useState('');
  const [addRate, setAddRate] = useState('');
  const dropdownRef = useRef(null);

  // Expanded bill
  const [expandedBillId, setExpandedBillId] = useState(null);

  // Return modal
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnBill, setReturnBill] = useState(null);
  const [returnItemIndex, setReturnItemIndex] = useState(null);
  const [returnPieces, setReturnPieces] = useState('');

  // Pagination & filters
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [dateFilter, setDateFilter] = useState('');
  const itemsPerPage = 10;

  // Load data on mount
  useEffect(() => {
    loadProducts();
    loadPurchaseBills();
    loadStats();
  }, [currentPage, dateFilter]);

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
      const data = await productService.getAllProducts(false);
      console.log('📦 Loaded products:', data);
      setProducts(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('❌ Failed to load products:', error);
      toast.error('Failed to load products');
      setProducts([]);
    }
  };

  const loadPurchaseBills = async () => {
    setLoading(true);
    try {
      const params = { page: currentPage, limit: itemsPerPage };
      if (dateFilter) {
        params.startDate = dateFilter;
        params.endDate = dateFilter;
      }
      const response = await stockService.getAllPurchaseBills(params);
      if (response.success) {
        setPurchaseBills(response.data.bills || response.data || []);
        setTotalPages(response.data.totalPages || 1);
      }
    } catch (error) {
      console.error('Error loading purchase bills:', error);
      toast.error('Failed to load purchase bills');
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const response = await stockService.getBillStats();
      if (response.success) {
        setStats(response.data || { totalBills: 0, totalItems: 0, totalValue: 0 });
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  // Filter products based on search
  const filteredProducts = products.filter(p => {
    const search = searchQuery.toLowerCase();
    return (
      p.brandFullName?.toLowerCase().includes(search) ||
      p.name?.toLowerCase().includes(search) ||
      p.code?.toLowerCase().includes(search) ||
      p.brandName?.toLowerCase().includes(search)
    );
  }).slice(0, 10);

  const handleProductSearch = (value) => {
    setSearchQuery(value);
    setShowProductDropdown(value.length > 0);
  };

  const handleSelectProduct = (product) => {
    setSelectedProduct(product);
    setSearchQuery(product.brandFullName || product.name);
    setShowProductDropdown(false);
    // Auto-fill purchase rate
    setAddRate(product.purchaseRate || product.pricePerUnit || product.mrp || '');
  };

  const handleAddToBill = () => {
    if (!selectedProduct) {
      toast.warning('Please select a product');
      return;
    }
    if (!addQuantity || parseFloat(addQuantity) <= 0) {
      toast.warning('Please enter valid quantity');
      return;
    }
    if (!addRate || parseFloat(addRate) <= 0) {
      toast.warning('Please enter valid purchase rate');
      return;
    }

    // Check if already in bill
    const existingIndex = billItems.findIndex(item => item.product._id === selectedProduct._id);
    if (existingIndex >= 0) {
      toast.warning('Product already in bill. Remove it first to add again.');
      return;
    }

    const packSize = extractPackSize(selectedProduct.packSize);
    const newItem = {
      product: selectedProduct,
      quantityBoxes: parseFloat(addQuantity),
      purchaseRate: parseFloat(addRate),
      totalAmount: parseFloat(addQuantity) * parseFloat(addRate),
      packSize: packSize
    };

    setBillItems([...billItems, newItem]);
    setSelectedProduct(null);
    setSearchQuery('');
    setAddQuantity('');
    setAddRate('');
    toast.success('Product added to bill');
  };

  const extractPackSize = (packSizeStr) => {
    if (!packSizeStr) return 1;
    const match = String(packSizeStr).match(/\d+/);
    return match ? parseInt(match[0]) : 1;
  };

  const handleRemoveFromBill = (index) => {
    const newItems = [...billItems];
    newItems.splice(index, 1);
    setBillItems(newItems);
    toast.info('Product removed');
  };

  const calculateBillTotal = () => {
    return billItems.reduce((sum, item) => sum + item.totalAmount, 0);
  };

  const handleSubmitBill = async () => {
    if (!billForm.invoiceNumber.trim()) {
      toast.warning('Please enter Invoice Number');
      return;
    }
    if (billItems.length === 0) {
      toast.warning('Please add at least one product');
      return;
    }

    try {
      const billData = {
        invoiceNumber: billForm.invoiceNumber.trim(),
        lrNumber: billForm.lrNumber.trim(),
        vehicleNumber: billForm.vehicleNumber.trim(),
        billDate: billForm.billDate,
        notes: billForm.notes.trim(),
        items: billItems.map(item => ({
          productId: item.product._id,
          quantityBoxes: item.quantityBoxes,
          purchaseRate: item.purchaseRate,
          packSize: item.packSize
        }))
      };

      const response = await stockService.createPurchaseBill(billData);
      if (response.success) {
        toast.success(`Bill ${billForm.invoiceNumber} created! Stock updated.`);
        // Reset form
        setBillForm({
          invoiceNumber: '',
          lrNumber: '',
          vehicleNumber: '',
          billDate: new Date().toISOString().split('T')[0],
          notes: ''
        });
        setBillItems([]);
        setShowBillForm(false);
        loadPurchaseBills();
        loadStats();
        loadProducts();
      } else {
        toast.error(response.message || 'Failed to create bill');
      }
    } catch (error) {
      console.error('Error creating bill:', error);
      toast.error(error.response?.data?.message || 'Failed to create bill');
    }
  };

  const toggleBillExpand = (billId) => {
    setExpandedBillId(expandedBillId === billId ? null : billId);
  };

  const openReturnModal = (bill, itemIndex) => {
    setReturnBill(bill);
    setReturnItemIndex(itemIndex);
    setReturnPieces('');
    setShowReturnModal(true);
  };

  const handleProcessReturn = async () => {
    if (!returnPieces || parseInt(returnPieces) <= 0) {
      toast.warning('Please enter valid number of pieces');
      return;
    }

    const pieces = parseInt(returnPieces);
    const item = returnBill.items[returnItemIndex];
    const currentBoxes = parseFloat(item.remainingDisplay.split('.')[0]) || 0;
    const currentPieces = parseFloat(item.remainingDisplay.split('.')[1]) || 0;
    const totalRemainingPieces = (currentBoxes * item.packSize) + currentPieces;

    if (pieces > totalRemainingPieces) {
      toast.error(`Cannot return more than ${totalRemainingPieces} pieces`);
      return;
    }

    try {
      const response = await stockService.returnPiecesFromBill(returnBill._id, returnItemIndex, { pieces });
      if (response.success) {
        toast.success(`Returned ${pieces} pieces successfully!`);
        setShowReturnModal(false);
        loadPurchaseBills();
        loadStats();
        loadProducts();
      } else {
        toast.error(response.message || 'Failed to process return');
      }
    } catch (error) {
      console.error('Error processing return:', error);
      toast.error(error.response?.data?.message || 'Failed to process return');
    }
  };

  const handleDeleteBill = async (billId) => {
    if (!window.confirm('Delete this bill? Stock will be reverted.')) {
      return;
    }

    try {
      const response = await stockService.deletePurchaseBill(billId);
      if (response.success) {
        toast.success('Bill deleted and stock reverted');
        loadPurchaseBills();
        loadStats();
        loadProducts();
      } else {
        toast.error(response.message || 'Failed to delete bill');
      }
    } catch (error) {
      console.error('Error deleting bill:', error);
      toast.error(error.response?.data?.message || 'Failed to delete bill');
    }
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  };

  return (
    <div className="min-h-screen bg-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">📦</span>
          BILL-WISE STOCK INTAKE
        </h1>
        <button
          onClick={() => setShowBillForm(!showBillForm)}
          className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 transition-colors flex items-center gap-1"
        >
          <FaPlus size={10} />
          {showBillForm ? 'Hide Form' : 'New Purchase Bill'}
        </button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-3 gap-3 mb-3">
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Total Bills</div>
          <div className="text-xl font-bold text-blue-900">{stats.totalBills || 0}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
          <div className="text-xs text-emerald-700 font-bold mb-1">Total Items</div>
          <div className="text-xl font-bold text-emerald-900">{stats.totalItems || 0}</div>
        </div>
        <div className="bg-amber-50 border border-amber-300 rounded p-3">
          <div className="text-xs text-amber-700 font-bold mb-1">Total Value</div>
          <div className="text-xl font-bold text-amber-900">{formatCurrency(stats.totalValue || 0)}</div>
        </div>
      </div>

      {/* New Bill Form */}
      {showBillForm && (
        <div className="bg-gray-50 border border-gray-300 rounded p-4 mb-3">
          <h2 className="text-sm font-bold text-gray-900 mb-3 pb-2 border-b border-gray-300">
            📝 Create New Purchase Bill
          </h2>

          {/* Bill Header Fields */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Invoice Number *</label>
              <input
                type="text"
                value={billForm.invoiceNumber}
                onChange={(e) => setBillForm({ ...billForm, invoiceNumber: e.target.value })}
                placeholder="Invoice No"
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">LR Number</label>
              <input
                type="text"
                value={billForm.lrNumber}
                onChange={(e) => setBillForm({ ...billForm, lrNumber: e.target.value })}
                placeholder="LR No"
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Vehicle Number</label>
              <input
                type="text"
                value={billForm.vehicleNumber}
                onChange={(e) => setBillForm({ ...billForm, vehicleNumber: e.target.value })}
                placeholder="Vehicle No"
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Bill Date</label>
              <input
                type="date"
                value={billForm.billDate}
                onChange={(e) => setBillForm({ ...billForm, billDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Add Products to Bill */}
          <div className="bg-white border border-gray-300 rounded p-3 mb-3">
            <h3 className="text-xs font-bold text-gray-900 mb-2">Add Products</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div className="relative" ref={dropdownRef}>
                <label className="block text-xs font-bold text-gray-700 mb-1">Search Product *</label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleProductSearch(e.target.value)}
                  onFocus={() => searchQuery && setShowProductDropdown(true)}
                  placeholder="Search by name or code..."
                  className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                {showProductDropdown && filteredProducts.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded shadow-lg max-h-60 overflow-y-auto">
                    {filteredProducts.map((product) => (
                      <div
                        key={product._id}
                        onClick={() => handleSelectProduct(product)}
                        className="px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-gray-100 last:border-0"
                      >
                        <div className="text-xs font-bold text-gray-900">{product.brandFullName || product.name}</div>
                        <div className="text-[10px] text-gray-600">
                          {product.code} | {product.packSize || 'N/A'} | Stock: {typeof product.quantity === 'number' ? product.quantity.toFixed(2) : (product.quantity || 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Quantity (Boxes) *</label>
                <input
                  type="number"
                  value={addQuantity}
                  onChange={(e) => setAddQuantity(e.target.value)}
                  placeholder="Boxes"
                  min="0"
                  step="1"
                  className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Purchase Rate (₹) *</label>
                <input
                  type="number"
                  value={addRate}
                  onChange={(e) => setAddRate(e.target.value)}
                  placeholder="Rate per box"
                  min="0"
                  step="0.01"
                  className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <button
                  onClick={handleAddToBill}
                  disabled={!selectedProduct}
                  className="w-full px-3 py-2 bg-emerald-600 text-white text-xs font-bold rounded hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  + Add to Bill
                </button>
              </div>
            </div>
            {selectedProduct && (
              <div className="mt-2 p-2 bg-emerald-50 border border-emerald-200 rounded text-xs">
                <span className="font-bold">Selected:</span> {selectedProduct.brandFullName} | 
                <span className="font-bold ml-2">Pack:</span> {selectedProduct.packSize} | 
                <span className="font-bold ml-2">Stock:</span> {typeof selectedProduct.quantity === 'number' ? selectedProduct.quantity.toFixed(2) : selectedProduct.quantity} boxes
              </div>
            )}
          </div>

          {/* Bill Items Table */}
          {billItems.length > 0 && (
            <div className="bg-white border border-gray-300 rounded p-3 mb-3">
              <h3 className="text-xs font-bold text-gray-900 mb-2">Bill Items ({billItems.length})</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gray-100 border-b border-gray-300">
                    <tr>
                      <th className="px-2 py-1.5 text-left font-bold">#</th>
                      <th className="px-2 py-1.5 text-left font-bold">Product</th>
                      <th className="px-2 py-1.5 text-left font-bold">Pack Size</th>
                      <th className="px-2 py-1.5 text-right font-bold">Qty (Boxes)</th>
                      <th className="px-2 py-1.5 text-right font-bold">Rate (₹)</th>
                      <th className="px-2 py-1.5 text-right font-bold">Amount (₹)</th>
                      <th className="px-2 py-1.5 text-center font-bold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {billItems.map((item, index) => (
                      <tr key={index} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="px-2 py-1.5">{index + 1}</td>
                        <td className="px-2 py-1.5">
                          <div className="font-bold">{item.product.brandFullName || item.product.name}</div>
                          <div className="text-[10px] text-gray-600">{item.product.code}</div>
                        </td>
                        <td className="px-2 py-1.5">{item.product.packSize || `Pack of ${item.packSize}`}</td>
                        <td className="px-2 py-1.5 text-right">{item.quantityBoxes}</td>
                        <td className="px-2 py-1.5 text-right">{formatCurrency(item.purchaseRate)}</td>
                        <td className="px-2 py-1.5 text-right font-bold">{formatCurrency(item.totalAmount)}</td>
                        <td className="px-2 py-1.5 text-center">
                          <button
                            onClick={() => handleRemoveFromBill(index)}
                            className="px-2 py-1 bg-red-100 text-red-700 text-[10px] font-bold rounded hover:bg-red-200"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-100 border-t-2 border-gray-400">
                    <tr>
                      <td colSpan="5" className="px-2 py-2 text-right font-bold">Total Amount:</td>
                      <td colSpan="2" className="px-2 py-2 text-right font-bold text-emerald-700 text-sm">
                        {formatCurrency(calculateBillTotal())}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="mb-3">
            <label className="block text-xs font-bold text-gray-700 mb-1">Notes (Optional)</label>
            <textarea
              value={billForm.notes}
              onChange={(e) => setBillForm({ ...billForm, notes: e.target.value })}
              placeholder="Any additional notes..."
              rows="2"
              className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Submit Button */}
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                setShowBillForm(false);
                setBillItems([]);
              }}
              className="px-4 py-2 bg-gray-200 text-gray-700 text-xs font-bold rounded hover:bg-gray-300"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmitBill}
              disabled={billItems.length === 0}
              className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ✓ Create Purchase Bill
            </button>
          </div>
        </div>
      )}

      {/* Purchase Bills List */}
      <div className="bg-white border border-gray-300 rounded p-3">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-sm font-bold text-gray-900">📋 Purchase Bills History</h2>
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-700">Filter Date:</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            {dateFilter && (
              <button
                onClick={() => setDateFilter('')}
                className="px-2 py-1 bg-gray-200 text-gray-700 text-xs rounded hover:bg-gray-300"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-8 text-gray-500">Loading bills...</div>
        ) : purchaseBills.length === 0 ? (
          <div className="text-center py-8 text-gray-500 bg-gray-50 rounded">No purchase bills found</div>
        ) : (
          <div className="space-y-2">
            {purchaseBills.map((bill) => (
              <div key={bill._id} className="border border-gray-300 rounded overflow-hidden">
                <div
                  onClick={() => toggleBillExpand(bill._id)}
                  className="bg-gray-50 px-3 py-2 cursor-pointer hover:bg-gray-100 transition-colors flex justify-between items-center"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-bold text-gray-900">📄 {bill.invoiceNumber}</span>
                    <span className="text-[10px] text-gray-600">{formatDate(bill.billDate)}</span>
                    {bill.lrNumber && <span className="text-[10px] text-gray-600">LR: {bill.lrNumber}</span>}
                    {bill.vehicleNumber && <span className="text-[10px] text-gray-600">🚛 {bill.vehicleNumber}</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                      {bill.items.length} items
                    </span>
                    <span className="text-xs font-bold text-emerald-700">{formatCurrency(bill.totalAmount)}</span>
                    {expandedBillId === bill._id ? <FaChevronUp size={10} /> : <FaChevronDown size={10} />}
                  </div>
                </div>

                {expandedBillId === bill._id && (
                  <div className="bg-white p-3 border-t border-gray-200">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-gray-100 border-b border-gray-300">
                          <tr>
                            <th className="px-2 py-1.5 text-left font-bold">Product</th>
                            <th className="px-2 py-1.5 text-left font-bold">Pack</th>
                            <th className="px-2 py-1.5 text-right font-bold">Received</th>
                            <th className="px-2 py-1.5 text-right font-bold">Returned</th>
                            <th className="px-2 py-1.5 text-right font-bold">Remaining</th>
                            <th className="px-2 py-1.5 text-right font-bold">Rate</th>
                            <th className="px-2 py-1.5 text-center font-bold">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bill.items.map((item, idx) => (
                            <tr key={idx} className="border-b border-gray-200 hover:bg-gray-50">
                              <td className="px-2 py-1.5">
                                <div className="font-bold">{item.product?.brandFullName || item.product?.name || 'Unknown'}</div>
                              </td>
                              <td className="px-2 py-1.5">Pack of {item.packSize}</td>
                              <td className="px-2 py-1.5 text-right">{item.quantityBoxes} boxes</td>
                              <td className="px-2 py-1.5 text-right">
                                {item.returnedPieces > 0 ? (
                                  <span className="text-red-600 font-bold">-{item.returnedPieces} pcs</span>
                                ) : '-'}
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <div className="font-bold text-emerald-700">{item.remainingDisplay}</div>
                                <div className="text-[10px] text-gray-600">
                                  ({item.remainingDisplay.split('.')[0]} boxes + {item.remainingDisplay.split('.')[1] || 0} pcs)
                                </div>
                              </td>
                              <td className="px-2 py-1.5 text-right">{formatCurrency(item.purchaseRate)}</td>
                              <td className="px-2 py-1.5 text-center">
                                <button
                                  onClick={() => openReturnModal(bill, idx)}
                                  disabled={item.remainingDisplay === '0.0'}
                                  className="px-2 py-1 bg-amber-100 text-amber-700 text-[10px] font-bold rounded hover:bg-amber-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  ↩ Return
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {bill.notes && (
                      <div className="mt-2 p-2 bg-blue-50 border border-blue-200 rounded text-xs">
                        <strong>Notes:</strong> {bill.notes}
                      </div>
                    )}

                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() => handleDeleteBill(bill._id)}
                        className="px-3 py-1 bg-red-100 text-red-700 text-xs font-bold rounded hover:bg-red-200"
                      >
                        🗑 Delete Bill
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-3 mt-4 pt-3 border-t border-gray-300">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1 bg-gray-200 text-gray-700 text-xs font-bold rounded hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ← Previous
            </button>
            <span className="text-xs text-gray-700">Page {currentPage} of {totalPages}</span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1 bg-gray-200 text-gray-700 text-xs font-bold rounded hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* Return Modal */}
      {showReturnModal && returnBill && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-5">
            <h3 className="text-sm font-bold text-gray-900 mb-3 pb-2 border-b border-gray-300">
              ↩ Return Pieces
            </h3>

            <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-3 text-xs space-y-1">
              <div><strong>Bill:</strong> {returnBill.invoiceNumber}</div>
              <div><strong>Product:</strong> {returnBill.items[returnItemIndex]?.product?.brandFullName}</div>
              <div><strong>Pack Size:</strong> {returnBill.items[returnItemIndex]?.packSize} pieces per box</div>
              <div><strong>Received:</strong> {returnBill.items[returnItemIndex]?.quantityBoxes} boxes ({returnBill.items[returnItemIndex]?.quantityBoxes * returnBill.items[returnItemIndex]?.packSize} pcs)</div>
              <div><strong>Returned:</strong> {returnBill.items[returnItemIndex]?.returnedPieces || 0} pieces</div>
              <div><strong>Remaining:</strong> {returnBill.items[returnItemIndex]?.remainingDisplay} (boxes.pieces format)</div>
            </div>

            <div className="mb-4">
              <label className="block text-xs font-bold text-gray-700 mb-1">Enter Pieces to Return:</label>
              <input
                type="number"
                value={returnPieces}
                onChange={(e) => setReturnPieces(e.target.value)}
                placeholder="Number of pieces"
                min="1"
                max={(() => {
                  const item = returnBill.items[returnItemIndex];
                  const boxes = parseFloat(item.remainingDisplay.split('.')[0]) || 0;
                  const pieces = parseFloat(item.remainingDisplay.split('.')[1]) || 0;
                  return (boxes * item.packSize) + pieces;
                })()}
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <div className="mt-2 text-[10px] text-gray-600 bg-amber-50 border border-amber-200 rounded p-2">
                💡 Enter number of individual pieces (not boxes). Example: If returning half a box of "Pack of 24", enter 12.
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowReturnModal(false)}
                className="px-4 py-2 bg-gray-200 text-gray-700 text-xs font-bold rounded hover:bg-gray-300"
              >
                Cancel
              </button>
              <button
                onClick={handleProcessReturn}
                disabled={!returnPieces}
                className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm Return
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockIntake;
