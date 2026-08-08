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
  const [submitting, setSubmitting] = useState(false);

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
  const [activeDropdownIndex, setActiveDropdownIndex] = useState(-1);

  // Expanded bill
  const [expandedBillId, setExpandedBillId] = useState(null);

  // Return modal (bill-item return)
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnBill, setReturnBill] = useState(null);
  const [returnItemIndex, setReturnItemIndex] = useState(null);
  const [returnBoxes, setReturnBoxes] = useState('');
  const [returnPcs, setReturnPcs] = useState('');

  // Standalone return modal (any product)
  const [showStandaloneReturn, setShowStandaloneReturn] = useState(false);
  const [standaloneSearch, setStandaloneSearch] = useState('');
  const [standaloneProduct, setStandaloneProduct] = useState(null);
  const [standaloneBoxes, setStandaloneBoxes] = useState('');
  const [standalonePcs, setStandalonePcs] = useState('');
  const [standaloneReason, setStandaloneReason] = useState('');
  const [showStandaloneDropdown, setShowStandaloneDropdown] = useState(false);
  const standaloneDropdownRef = useRef(null);

  // In-bill return modal (return any product within a specific bill)
  const [showInBillReturn, setShowInBillReturn] = useState(false);
  const [inBillReturnBill, setInBillReturnBill] = useState(null);
  const [inBillSearch, setInBillSearch] = useState('');
  const [inBillProduct, setInBillProduct] = useState(null);
  const [inBillBoxes, setInBillBoxes] = useState('');
  const [inBillPcs, setInBillPcs] = useState('');
  const [inBillReason, setInBillReason] = useState('');
  const [showInBillDropdown, setShowInBillDropdown] = useState(false);
  const inBillDropdownRef = useRef(null);

  // Pagination & filters
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [dateFilter, setDateFilter] = useState('');
  const itemsPerPage = 10;

  // Product references and lifetime stats are independent of list pagination.
  useEffect(() => {
    loadProducts();
    loadStats();
  }, []);

  useEffect(() => {
    loadPurchaseBills();
  }, [currentPage, dateFilter]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowProductDropdown(false);
      }
      if (standaloneDropdownRef.current && !standaloneDropdownRef.current.contains(event.target)) {
        setShowStandaloneDropdown(false);
      }
      if (inBillDropdownRef.current && !inBillDropdownRef.current.contains(event.target)) {
        setShowInBillDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadProducts = async () => {
    try {
      const data = await productService.getAllProducts(false);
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
    setActiveDropdownIndex(-1);
  };

  const handleSelectProduct = (product) => {
    setSelectedProduct(product);
    setSearchQuery(product.brandFullName || product.name);
    setShowProductDropdown(false);
    setActiveDropdownIndex(-1);
    // Auto-fill purchase rate
    setAddRate(product.purchaseRate || product.pricePerUnit || product.mrp || '');
  };

  const handleSearchKeyDown = (e) => {
    if (!showProductDropdown || filteredProducts.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveDropdownIndex(prev => (prev < filteredProducts.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveDropdownIndex(prev => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeDropdownIndex >= 0 && activeDropdownIndex < filteredProducts.length) {
        handleSelectProduct(filteredProducts[activeDropdownIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowProductDropdown(false);
      setActiveDropdownIndex(-1);
    }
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
    if (submitting) return;
    if (!billForm.invoiceNumber.trim()) {
      toast.warning('Please enter Invoice Number');
      return;
    }
    if (billItems.length === 0) {
      toast.warning('Please add at least one product');
      return;
    }

    setSubmitting(true);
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
    } finally {
      setSubmitting(false);
    }
  };

  const toggleBillExpand = (billId) => {
    setExpandedBillId(expandedBillId === billId ? null : billId);
  };

  const openReturnModal = (bill, itemIndex) => {
    setReturnBill(bill);
    setReturnItemIndex(itemIndex);
    setReturnBoxes('');
    setReturnPcs('');
    setShowReturnModal(true);
  };

  const handleProcessReturn = async () => {
    const item = returnBill.items[returnItemIndex];
    const packSize = item.packSize || 1;
    const boxes = parseInt(returnBoxes) || 0;
    const pcs = parseInt(returnPcs) || 0;

    if (pcs >= packSize) {
      toast.warning(`Pieces must be less than pack size (${packSize}). Use boxes for full packs.`);
      return;
    }

    const totalPieces = (boxes * packSize) + pcs;
    if (totalPieces <= 0) {
      toast.warning('Please enter valid return quantity');
      return;
    }

    const currentBoxes = parseFloat(item.remainingDisplay.split('.')[0]) || 0;
    const currentPieces = parseFloat(item.remainingDisplay.split('.')[1]) || 0;
    const totalRemainingPieces = (currentBoxes * packSize) + currentPieces;

    if (totalPieces > totalRemainingPieces) {
      toast.error(`Cannot return more than ${Math.floor(totalRemainingPieces / packSize)}.${totalRemainingPieces % packSize} (${totalRemainingPieces} pcs)`);
      return;
    }

    try {
      const response = await stockService.returnPiecesFromBill(returnBill._id, returnItemIndex, { pieces: totalPieces });
      if (response.success) {
        toast.success(`Returned ${boxes}.${pcs} (${totalPieces} pcs) successfully!`);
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

  // Standalone return handlers
  const standaloneFilteredProducts = products.filter(p => {
    const search = standaloneSearch.toLowerCase();
    return (
      p.brandFullName?.toLowerCase().includes(search) ||
      p.name?.toLowerCase().includes(search) ||
      p.code?.toLowerCase().includes(search) ||
      p.brandName?.toLowerCase().includes(search)
    );
  }).slice(0, 10);

  const handleSelectStandaloneProduct = (product) => {
    setStandaloneProduct(product);
    setStandaloneSearch(product.brandFullName || product.name);
    setShowStandaloneDropdown(false);
    setStandaloneBoxes('');
    setStandalonePcs('');
  };

  const handleStandaloneReturn = async () => {
    if (!standaloneProduct) {
      toast.warning('Please select a product');
      return;
    }

    const packSize = extractPackSize(standaloneProduct.packSize);
    const boxes = parseInt(standaloneBoxes) || 0;
    const pcs = parseInt(standalonePcs) || 0;

    if (pcs >= packSize) {
      toast.warning(`Pieces must be less than pack size (${packSize}). Use boxes for full packs.`);
      return;
    }

    const totalPieces = (boxes * packSize) + pcs;
    if (totalPieces <= 0) {
      toast.warning('Please enter valid return quantity');
      return;
    }

    try {
      const response = await stockService.returnProductStandalone({
        productId: standaloneProduct._id,
        pieces: totalPieces,
        reason: standaloneReason || 'Return'
      });
      if (response.success) {
        toast.success(response.message || `Returned ${boxes}.${pcs} successfully!`);
        setShowStandaloneReturn(false);
        setStandaloneProduct(null);
        setStandaloneSearch('');
        setStandaloneBoxes('');
        setStandalonePcs('');
        setStandaloneReason('');
        loadPurchaseBills();
        loadStats();
        loadProducts();
      } else {
        toast.error(response.message || 'Failed to process return');
      }
    } catch (error) {
      console.error('Error processing standalone return:', error);
      toast.error(error.response?.data?.message || 'Failed to process return');
    }
  };

  // In-bill return handlers
  const inBillFilteredProducts = products.filter(p => {
    const search = inBillSearch.toLowerCase();
    return (
      p.brandFullName?.toLowerCase().includes(search) ||
      p.name?.toLowerCase().includes(search) ||
      p.code?.toLowerCase().includes(search) ||
      p.brandName?.toLowerCase().includes(search)
    );
  }).slice(0, 10);

  const openInBillReturnModal = (bill) => {
    setInBillReturnBill(bill);
    setInBillSearch('');
    setInBillProduct(null);
    setInBillBoxes('');
    setInBillPcs('');
    setInBillReason('');
    setShowInBillReturn(true);
  };

  const handleSelectInBillProduct = (product) => {
    setInBillProduct(product);
    setInBillSearch(product.brandFullName || product.name);
    setShowInBillDropdown(false);
    setInBillBoxes('');
    setInBillPcs('');
  };

  const handleInBillReturn = async () => {
    if (!inBillProduct) {
      toast.warning('Please select a product');
      return;
    }

    const packSize = extractPackSize(inBillProduct.packSize);
    const boxes = parseInt(inBillBoxes) || 0;
    const pcs = parseInt(inBillPcs) || 0;

    if (pcs >= packSize) {
      toast.warning(`Pieces must be less than pack size (${packSize}). Use boxes for full packs.`);
      return;
    }

    const totalPieces = (boxes * packSize) + pcs;
    if (totalPieces <= 0) {
      toast.warning('Please enter valid return quantity');
      return;
    }

    try {
      const response = await stockService.returnAnyProductInBill(inBillReturnBill._id, {
        productId: inBillProduct._id,
        pieces: totalPieces,
        reason: inBillReason || 'Return'
      });
      if (response.success) {
        toast.success(response.message || `Returned ${boxes}.${pcs} successfully!`);
        setShowInBillReturn(false);
        loadPurchaseBills();
        loadStats();
        loadProducts();
      } else {
        toast.error(response.message || 'Failed to process return');
      }
    } catch (error) {
      console.error('Error processing in-bill return:', error);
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
    <div className="min-h-screen bg-slate-50 p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <span className="text-indigo-600 mr-1.5">■</span>
          Bill-Wise Stock Intake
        </h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowStandaloneReturn(true)}
            className="px-3 py-1.5 bg-amber-500 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-amber-600 transition-colors flex items-center gap-1"
          >
            <FaUndo size={10} />
            Return Product
          </button>
          <button
            onClick={() => setShowBillForm(!showBillForm)}
            className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-indigo-700 transition-colors flex items-center gap-1"
          >
            <FaPlus size={10} />
            {showBillForm ? 'Hide Form' : 'New Purchase Bill'}
          </button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-3 gap-3 mb-3">
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Bills</div>
          <div className="text-xl font-bold text-slate-800">{stats.totalBills || 0}</div>
        </div>
        {/* <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Items</div>
          <div className="text-xl font-bold text-emerald-700">{stats.totalItems || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Value</div>
          <div className="text-xl font-bold text-amber-700">{formatCurrency(stats.totalValue || 0)}</div>
        </div> */}
      </div>

      {/* New Bill Form */}
      {showBillForm && (
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-4 mb-3">
          <h2 className="text-sm font-bold text-slate-800 mb-3 pb-2 border-b border-slate-200 flex items-center gap-2">
            <span className="text-indigo-600 mr-1.5">■</span> Create New Purchase Bill
          </h2>

          {/* Bill Header Fields */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Invoice Number *</label>
              <input
                type="text"
                value={billForm.invoiceNumber}
                onChange={(e) => setBillForm({ ...billForm, invoiceNumber: e.target.value })}
                placeholder="Invoice No"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">LR Number</label>
              <input
                type="text"
                value={billForm.lrNumber}
                onChange={(e) => setBillForm({ ...billForm, lrNumber: e.target.value })}
                placeholder="LR No"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Vehicle Number</label>
              <input
                type="text"
                value={billForm.vehicleNumber}
                onChange={(e) => setBillForm({ ...billForm, vehicleNumber: e.target.value })}
                placeholder="Vehicle No"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Date</label>
              <input
                type="date"
                value={billForm.billDate}
                onChange={(e) => setBillForm({ ...billForm, billDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Add Products to Bill */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 mb-3">
            <h3 className="text-xs font-bold text-slate-800 mb-2">Add Products</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div className="relative" ref={dropdownRef}>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search Product *</label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleProductSearch(e.target.value)}
                  onFocus={() => searchQuery && setShowProductDropdown(true)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search by name or code..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                {showProductDropdown && filteredProducts.length > 0 && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                    {filteredProducts.map((product, idx) => (
                      <div
                        key={product._id}
                        onClick={() => handleSelectProduct(product)}
                        onMouseEnter={() => setActiveDropdownIndex(idx)}
                        className={`px-3 py-2 cursor-pointer border-b border-slate-100 last:border-0 ${
                          activeDropdownIndex === idx ? 'bg-indigo-50 text-indigo-900 font-medium' : 'hover:bg-indigo-50/40'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-800">{product.brandFullName || product.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {product.code} | {product.packSize || 'N/A'} | Stock: {typeof product.quantity === 'number' ? product.quantity.toFixed(2) : (product.quantity || 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Quantity (Boxes) *</label>
                <input
                  type="number"
                  value={addQuantity}
                  onChange={(e) => setAddQuantity(e.target.value)}
                  placeholder="Boxes"
                  min="0"
                  step="1"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Purchase Rate (₹) *</label>
                <input
                  type="number"
                  value={addRate}
                  onChange={(e) => setAddRate(e.target.value)}
                  placeholder="Rate per box"
                  min="0"
                  step="0.01"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <button
                  onClick={handleAddToBill}
                  disabled={!selectedProduct}
                  className="w-full px-3 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
            <div className="bg-white border border-slate-200 rounded-lg p-3 mb-3">
              <h3 className="text-xs font-bold text-slate-800 mb-2">Bill Items ({billItems.length})</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                    <tr>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pack Size</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Qty (Boxes)</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Rate (₹)</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount (₹)</th>
                      <th className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {billItems.map((item, index) => (
                      <tr key={index} className="border-b border-slate-200 hover:bg-indigo-50/40">
                        <td className="px-2 py-1.5">{index + 1}</td>
                        <td className="px-2 py-1.5">
                          <div className="font-bold">{item.product.brandFullName || item.product.name}</div>
                          <div className="text-[10px] text-slate-500">{item.product.code}</div>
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
                  <tfoot className="bg-gradient-to-r from-slate-50 to-slate-100 border-t-2 border-slate-200">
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
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Notes (Optional)</label>
            <textarea
              value={billForm.notes}
              onChange={(e) => setBillForm({ ...billForm, notes: e.target.value })}
              placeholder="Any additional notes..."
              rows="2"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* Submit Button */}
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                setShowBillForm(false);
                setBillItems([]);
              }}
              className="px-4 py-2 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmitBill}
              disabled={billItems.length === 0 || submitting}
              className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? '⏳ Creating...' : '✓ Create Purchase Bill'}
            </button>
          </div>
        </div>
      )}

      {/* Purchase Bills List */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2"><span className="text-indigo-600 mr-1.5">■</span> Purchase Bills History</h2>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Filter Date:</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2 py-1 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            {dateFilter && (
              <button
                onClick={() => setDateFilter('')}
                className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded-lg hover:bg-slate-200"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-8 text-slate-500">Loading bills...</div>
        ) : purchaseBills.length === 0 ? (
          <div className="text-center py-8 text-slate-500 bg-slate-50 rounded-lg">No purchase bills found</div>
        ) : (
          <div className="space-y-2">
            {purchaseBills.map((bill) => (
              <div key={bill._id} className="border border-slate-200 rounded-lg overflow-hidden">
                <div
                  onClick={() => toggleBillExpand(bill._id)}
                  className="bg-slate-50 px-3 py-2 cursor-pointer hover:bg-indigo-50/40 transition-colors flex justify-between items-center"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-bold text-slate-800">📄 {bill.invoiceNumber}</span>
                    <span className="text-[10px] text-slate-500">{formatDate(bill.billDate)}</span>
                    {bill.lrNumber && <span className="text-[10px] text-slate-500">LR: {bill.lrNumber}</span>}
                    {bill.vehicleNumber && <span className="text-[10px] text-slate-500">🚛 {bill.vehicleNumber}</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-lg">
                      {bill.items.length} items
                    </span>
                    <span className="text-xs font-bold text-emerald-700">{formatCurrency(bill.totalAmount)}</span>
                    {expandedBillId === bill._id ? <FaChevronUp size={10} /> : <FaChevronDown size={10} />}
                  </div>
                </div>

                {expandedBillId === bill._id && (
                  <div className="bg-white p-3 border-t border-slate-200">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                          <tr>
                            <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                            <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pack</th>
                            <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Received</th>
                            <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Returned</th>
                            <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Remaining</th>
                            <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Rate</th>
                            <th className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bill.items.map((item, idx) => (
                            <tr key={idx} className="border-b border-slate-200 hover:bg-indigo-50/40">
                              <td className="px-2 py-1.5">
                                <div className="font-bold">{item.productId?.brandFullName || item.productId?.name || 'Unknown'}</div>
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
                                <div className="text-[10px] text-slate-500">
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
                      <div className="mt-2 p-2 bg-indigo-50/40 border border-indigo-200 rounded-lg text-xs">
                        <strong>Notes:</strong> {bill.notes}
                      </div>
                    )}

                    <div className="mt-3 flex justify-between">
                      <button
                        onClick={() => openInBillReturnModal(bill)}
                        className="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded hover:bg-amber-200 flex items-center gap-1"
                      >
                        <FaUndo size={10} /> Return Any Product
                      </button>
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
          <div className="flex justify-center items-center gap-3 mt-4 pt-3 border-t border-slate-200">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ← Previous
            </button>
            <span className="text-xs text-slate-600">Page {currentPage} of {totalPages}</span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* Return Modal (Bill-Item) - Boxes.Pcs Format */}
      {showReturnModal && returnBill && (() => {
        const item = returnBill.items[returnItemIndex];
        const packSize = item?.packSize || 1;
        const remBoxes = parseFloat(item?.remainingDisplay?.split('.')[0]) || 0;
        const remPcs = parseFloat(item?.remainingDisplay?.split('.')[1]) || 0;
        const previewBoxes = parseInt(returnBoxes) || 0;
        const previewPcs = parseInt(returnPcs) || 0;
        const totalReturnPieces = (previewBoxes * packSize) + previewPcs;

        return (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full overflow-hidden">
              <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-5 py-3 rounded-t-lg">
                <h3 className="text-sm font-bold">↩ Return from Bill</h3>
              </div>
              <div className="p-5">

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-3 text-xs space-y-1">
                <div><strong>Bill:</strong> {returnBill.invoiceNumber}</div>
                <div><strong>Product:</strong> {item?.product?.brandFullName || item?.productName}</div>
                <div><strong>Pack Size:</strong> {packSize} pcs/box</div>
                <div><strong>Received:</strong> {item?.quantityBoxes} boxes ({item?.quantityBoxes * packSize} pcs)</div>
                <div><strong>Already Returned:</strong> {item?.returnedPieces || 0} pcs</div>
                <div><strong>Remaining:</strong> <span className="font-bold text-emerald-700">{remBoxes} boxes + {remPcs} pcs</span></div>
              </div>

              <div className="mb-4">
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Enter Return Quantity (Boxes.Pcs):</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] text-slate-500 mb-0.5">BOXES</label>
                    <input
                      type="number"
                      value={returnBoxes}
                      onChange={(e) => setReturnBoxes(e.target.value)}
                      placeholder="0"
                      min="0"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <span className="text-xl font-bold text-slate-400 mt-4">.</span>
                  <div className="flex-1">
                    <label className="block text-[10px] text-slate-500 mb-0.5">PCS (0-{packSize - 1})</label>
                    <input
                      type="number"
                      value={returnPcs}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        if (val < packSize) setReturnPcs(e.target.value);
                      }}
                      placeholder="0"
                      min="0"
                      max={packSize - 1}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
                {totalReturnPieces > 0 && (
                  <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded text-xs">
                    <strong>Total:</strong> {previewBoxes} boxes + {previewPcs} pcs = <span className="font-bold text-amber-800">{totalReturnPieces} pieces</span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowReturnModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleProcessReturn}
                  disabled={totalReturnPieces <= 0}
                  className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Confirm Return ({previewBoxes}.{previewPcs})
                </button>
              </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Standalone Return Modal - Any Product */}
      {showStandaloneReturn && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-5 py-3 rounded-t-lg">
              <h3 className="text-sm font-bold flex items-center gap-2"><FaUndo /> Return Any Product</h3>
            </div>
            <div className="p-5">

            {/* Product Search */}
            <div className="mb-3 relative" ref={standaloneDropdownRef}>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search Product:</label>
              <div className="relative">
                <FaSearch className="absolute left-2 top-2.5 text-slate-400" size={10} />
                <input
                  type="text"
                  value={standaloneSearch}
                  onChange={(e) => {
                    setStandaloneSearch(e.target.value);
                    setShowStandaloneDropdown(e.target.value.length > 0);
                    if (standaloneProduct && e.target.value !== (standaloneProduct.brandFullName || standaloneProduct.name)) {
                      setStandaloneProduct(null);
                    }
                  }}
                  placeholder="Type product name or code..."
                  className="w-full pl-7 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              {showStandaloneDropdown && standaloneFilteredProducts.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {standaloneFilteredProducts.map(p => {
                    const ps = extractPackSize(p.packSize);
                    return (
                      <div
                        key={p._id}
                        onClick={() => handleSelectStandaloneProduct(p)}
                        className="px-3 py-2 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-100 last:border-0"
                      >
                        <div className="font-bold">{p.brandFullName || p.name}</div>
                        <div className="text-[10px] text-slate-500">
                          Pack of {ps} | Stock: {p.quantity?.toFixed(2) || 0} boxes | {p.code}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected product info */}
            {standaloneProduct && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-3 text-xs space-y-1">
                <div><strong>Product:</strong> {standaloneProduct.brandFullName || standaloneProduct.name}</div>
                <div><strong>Pack Size:</strong> {extractPackSize(standaloneProduct.packSize)} pcs/box</div>
                <div><strong>Current Stock:</strong> {standaloneProduct.quantity?.toFixed(2) || 0} boxes</div>
              </div>
            )}

            {/* Boxes.Pcs Input */}
            {standaloneProduct && (() => {
              const packSize = extractPackSize(standaloneProduct.packSize);
              const previewBoxes = parseInt(standaloneBoxes) || 0;
              const previewPcs = parseInt(standalonePcs) || 0;
              const totalPieces = (previewBoxes * packSize) + previewPcs;

              return (
                <>
                  <div className="mb-3">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Return Quantity (Boxes.Pcs):</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="block text-[10px] text-slate-500 mb-0.5">BOXES</label>
                        <input
                          type="number"
                          value={standaloneBoxes}
                          onChange={(e) => setStandaloneBoxes(e.target.value)}
                          placeholder="0"
                          min="0"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                      <span className="text-xl font-bold text-slate-400 mt-4">.</span>
                      <div className="flex-1">
                        <label className="block text-[10px] text-slate-500 mb-0.5">PCS (0-{packSize - 1})</label>
                        <input
                          type="number"
                          value={standalonePcs}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            if (val < packSize) setStandalonePcs(e.target.value);
                          }}
                          placeholder="0"
                          min="0"
                          max={packSize - 1}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    {totalPieces > 0 && (
                      <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded text-xs">
                        <strong>Total:</strong> {previewBoxes} boxes + {previewPcs} pcs = <span className="font-bold text-amber-800">{totalPieces} pieces</span>
                      </div>
                    )}
                  </div>

                  <div className="mb-4">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Reason (optional):</label>
                    <input
                      type="text"
                      value={standaloneReason}
                      onChange={(e) => setStandaloneReason(e.target.value)}
                      placeholder="Damaged, Expired, Company Return..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </>
              );
            })()}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowStandaloneReturn(false);
                  setStandaloneProduct(null);
                  setStandaloneSearch('');
                }}
                className="px-4 py-2 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={handleStandaloneReturn}
                disabled={!standaloneProduct || ((parseInt(standaloneBoxes) || 0) === 0 && (parseInt(standalonePcs) || 0) === 0)}
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm Return
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* In-Bill Return Modal - Return any product within a specific bill */}
      {showInBillReturn && inBillReturnBill && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-5 py-3 rounded-t-lg">
              <h3 className="text-sm font-bold flex items-center gap-2"><FaUndo /> Return Product in Bill: {inBillReturnBill.invoiceNumber}</h3>
            </div>
            <div className="p-5">

            {/* Product Search */}
            <div className="mb-3 relative" ref={inBillDropdownRef}>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search Product:</label>
              <div className="relative">
                <FaSearch className="absolute left-2 top-2.5 text-slate-400" size={10} />
                <input
                  type="text"
                  value={inBillSearch}
                  onChange={(e) => {
                    setInBillSearch(e.target.value);
                    setShowInBillDropdown(e.target.value.length > 0);
                    if (inBillProduct && e.target.value !== (inBillProduct.brandFullName || inBillProduct.name)) {
                      setInBillProduct(null);
                    }
                  }}
                  placeholder="Type product name or code..."
                  className="w-full pl-7 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              {showInBillDropdown && inBillFilteredProducts.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {inBillFilteredProducts.map(p => {
                    const ps = extractPackSize(p.packSize);
                    const inBill = inBillReturnBill.items.some(i => 
                      (i.productId?._id || i.productId) === p._id || i.productName === (p.brandFullName || p.name)
                    );
                    return (
                      <div
                        key={p._id}
                        onClick={() => handleSelectInBillProduct(p)}
                        className={`px-3 py-2 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-100 last:border-0 ${inBill ? 'bg-indigo-50/40' : ''}`}
                      >
                        <div className="font-bold flex items-center gap-1">
                          {p.brandFullName || p.name}
                          {inBill && <span className="text-[9px] bg-indigo-200 text-indigo-700 px-1 rounded">IN BILL</span>}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Pack of {ps} | Stock: {p.quantity?.toFixed(2) || 0} boxes | {p.code}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected product info */}
            {inBillProduct && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-3 text-xs space-y-1">
                <div><strong>Product:</strong> {inBillProduct.brandFullName || inBillProduct.name}</div>
                <div><strong>Pack Size:</strong> {extractPackSize(inBillProduct.packSize)} pcs/box</div>
                <div><strong>Current Stock:</strong> {inBillProduct.quantity?.toFixed(2) || 0} boxes</div>
              </div>
            )}

            {/* Boxes.Pcs Input */}
            {inBillProduct && (() => {
              const packSize = extractPackSize(inBillProduct.packSize);
              const previewBoxes = parseInt(inBillBoxes) || 0;
              const previewPcs = parseInt(inBillPcs) || 0;
              const totalPieces = (previewBoxes * packSize) + previewPcs;

              return (
                <>
                  <div className="mb-3">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Return Quantity (Boxes.Pcs):</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="block text-[10px] text-slate-500 mb-0.5">BOXES</label>
                        <input
                          type="number"
                          value={inBillBoxes}
                          onChange={(e) => setInBillBoxes(e.target.value)}
                          placeholder="0"
                          min="0"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                      <span className="text-xl font-bold text-slate-400 mt-4">.</span>
                      <div className="flex-1">
                        <label className="block text-[10px] text-slate-500 mb-0.5">PCS (0-{packSize - 1})</label>
                        <input
                          type="number"
                          value={inBillPcs}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            if (val < packSize) setInBillPcs(e.target.value);
                          }}
                          placeholder="0"
                          min="0"
                          max={packSize - 1}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    {totalPieces > 0 && (
                      <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded text-xs">
                        <strong>Total:</strong> {previewBoxes} boxes + {previewPcs} pcs = <span className="font-bold text-amber-800">{totalPieces} pieces</span>
                      </div>
                    )}
                  </div>

                  <div className="mb-4">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Reason (optional):</label>
                    <input
                      type="text"
                      value={inBillReason}
                      onChange={(e) => setInBillReason(e.target.value)}
                      placeholder="Damaged, Expired, Company Return..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </>
              );
            })()}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowInBillReturn(false);
                  setInBillProduct(null);
                  setInBillSearch('');
                }}
                className="px-4 py-2 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={handleInBillReturn}
                disabled={!inBillProduct || ((parseInt(inBillBoxes) || 0) === 0 && (parseInt(inBillPcs) || 0) === 0)}
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm Return to Bill
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockIntake;
