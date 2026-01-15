import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import * as stockService from '../services/stockService';
import * as productService from '../services/productService';
import '../styles/StockIntake.css';

const StockIntake = () => {
  // Bill form state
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
  const [products, setProducts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  
  // Selected product for adding to bill
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [addQuantity, setAddQuantity] = useState('');
  const [addRate, setAddRate] = useState('');

  // All purchase bills
  const [purchaseBills, setPurchaseBills] = useState([]);
  const [expandedBillId, setExpandedBillId] = useState(null);
  
  // Stats
  const [stats, setStats] = useState({ totalBills: 0, totalItems: 0, totalValue: 0 });
  
  // Return modal
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnBill, setReturnBill] = useState(null);
  const [returnItemIndex, setReturnItemIndex] = useState(null);
  const [returnPieces, setReturnPieces] = useState('');
  
  // Loading states
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const itemsPerPage = 10;

  // Filter
  const [dateFilter, setDateFilter] = useState('');

  // Load products and bills on mount
  useEffect(() => {
    loadProducts();
    loadPurchaseBills();
    loadStats();
  }, [currentPage, dateFilter]);

  const loadProducts = async () => {
    try {
      const response = await productService.getAllProducts();
      if (response.success) {
        setProducts(response.data);
      }
    } catch (error) {
      console.error('Error loading products:', error);
      toast.error('Failed to load products');
    }
  };

  const loadPurchaseBills = async () => {
    setLoading(true);
    try {
      const params = {
        page: currentPage,
        limit: itemsPerPage
      };
      if (dateFilter) {
        params.startDate = dateFilter;
        params.endDate = dateFilter;
      }
      const response = await stockService.getAllPurchaseBills(params);
      if (response.success) {
        setPurchaseBills(response.data.bills || response.data);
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
        setStats(response.data);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  // Product search
  const handleProductSearch = useCallback((query) => {
    setSearchQuery(query);
    if (query.length > 0) {
      const filtered = products.filter(p => 
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        (p.productCode && p.productCode.toLowerCase().includes(query.toLowerCase()))
      );
      setFilteredProducts(filtered.slice(0, 10));
      setShowProductDropdown(true);
    } else {
      setFilteredProducts([]);
      setShowProductDropdown(false);
    }
  }, [products]);

  // Select product from dropdown
  const handleSelectProduct = (product) => {
    setSelectedProduct(product);
    setSearchQuery(product.name);
    setShowProductDropdown(false);
    // Auto-fill purchase rate
    setAddRate(product.purchaseRate || product.mrp || '');
  };

  // Add product to current bill
  const handleAddToBill = () => {
    if (!selectedProduct) {
      toast.warning('Please select a product');
      return;
    }
    if (!addQuantity || parseFloat(addQuantity) <= 0) {
      toast.warning('Please enter a valid quantity');
      return;
    }
    if (!addRate || parseFloat(addRate) <= 0) {
      toast.warning('Please enter a valid rate');
      return;
    }

    // Check if product already in bill
    const existingIndex = billItems.findIndex(item => item.product._id === selectedProduct._id);
    if (existingIndex >= 0) {
      toast.warning('Product already in bill. Remove it first to add again.');
      return;
    }

    const newItem = {
      product: selectedProduct,
      quantityBoxes: parseFloat(addQuantity),
      purchaseRate: parseFloat(addRate),
      totalAmount: parseFloat(addQuantity) * parseFloat(addRate),
      packSize: extractPackSize(selectedProduct.packSize)
    };

    setBillItems([...billItems, newItem]);
    
    // Reset product selection
    setSelectedProduct(null);
    setSearchQuery('');
    setAddQuantity('');
    setAddRate('');
    toast.success('Product added to bill');
  };

  // Extract pack size from string like "(Pack of 24)"
  const extractPackSize = (packSizeStr) => {
    if (!packSizeStr) return 1;
    const match = String(packSizeStr).match(/\d+/);
    return match ? parseInt(match[0]) : 1;
  };

  // Remove item from current bill
  const handleRemoveFromBill = (index) => {
    const newItems = [...billItems];
    newItems.splice(index, 1);
    setBillItems(newItems);
    toast.info('Product removed from bill');
  };

  // Calculate bill total
  const calculateBillTotal = () => {
    return billItems.reduce((sum, item) => sum + item.totalAmount, 0);
  };

  // Submit bill
  const handleSubmitBill = async () => {
    if (!billForm.invoiceNumber.trim()) {
      toast.warning('Please enter Invoice Number');
      return;
    }
    if (billItems.length === 0) {
      toast.warning('Please add at least one product to the bill');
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
          product: item.product._id,
          quantityBoxes: item.quantityBoxes,
          purchaseRate: item.purchaseRate,
          packSize: item.packSize
        }))
      };

      const response = await stockService.createPurchaseBill(billData);
      if (response.success) {
        toast.success(`Bill ${billForm.invoiceNumber} created successfully! Stock updated.`);
        // Reset form
        setBillForm({
          invoiceNumber: '',
          lrNumber: '',
          vehicleNumber: '',
          billDate: new Date().toISOString().split('T')[0],
          notes: ''
        });
        setBillItems([]);
        // Reload bills and stats
        loadPurchaseBills();
        loadStats();
        loadProducts(); // Refresh product quantities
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

  // Toggle bill expansion
  const toggleBillExpand = (billId) => {
    setExpandedBillId(expandedBillId === billId ? null : billId);
  };

  // Open return modal
  const openReturnModal = (bill, itemIndex) => {
    setReturnBill(bill);
    setReturnItemIndex(itemIndex);
    setReturnPieces('');
    setShowReturnModal(true);
  };

  // Process return
  const handleProcessReturn = async () => {
    if (!returnPieces || parseInt(returnPieces) <= 0) {
      toast.warning('Please enter valid number of pieces to return');
      return;
    }

    const pieces = parseInt(returnPieces);
    const item = returnBill.items[returnItemIndex];
    
    // Calculate max pieces that can be returned
    const currentBoxes = parseFloat(item.remainingDisplay.split('.')[0]) || 0;
    const currentPieces = parseFloat(item.remainingDisplay.split('.')[1]) || 0;
    const totalRemainingPieces = (currentBoxes * item.packSize) + currentPieces;
    
    if (pieces > totalRemainingPieces) {
      toast.error(`Cannot return more than ${totalRemainingPieces} pieces (current remaining)`);
      return;
    }

    setSubmitting(true);
    try {
      const response = await stockService.returnPiecesFromBill(returnBill._id, returnItemIndex, pieces);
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
    } finally {
      setSubmitting(false);
    }
  };

  // Delete bill
  const handleDeleteBill = async (billId) => {
    if (!window.confirm('Are you sure you want to delete this bill? Stock will be reverted.')) {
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

  // Format date
  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  // Format currency
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(amount);
  };

  return (
    <div className="stock-intake-container">
      <h1 className="page-title">📦 Bill-Wise Stock Intake</h1>
      
      {/* Stats Cards */}
      <div className="stats-cards">
        <div className="stat-card">
          <div className="stat-icon">📄</div>
          <div className="stat-info">
            <span className="stat-value">{stats.totalBills || 0}</span>
            <span className="stat-label">Total Bills</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">📦</div>
          <div className="stat-info">
            <span className="stat-value">{stats.totalItems || 0}</span>
            <span className="stat-label">Total Items</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">💰</div>
          <div className="stat-info">
            <span className="stat-value">{formatCurrency(stats.totalValue || 0)}</span>
            <span className="stat-label">Total Value</span>
          </div>
        </div>
      </div>

      {/* New Bill Form */}
      <div className="bill-form-section">
        <h2>📝 Create New Purchase Bill</h2>
        
        {/* Bill Header */}
        <div className="bill-header-form">
          <div className="form-row">
            <div className="form-group">
              <label>Invoice Number *</label>
              <input
                type="text"
                value={billForm.invoiceNumber}
                onChange={(e) => setBillForm({...billForm, invoiceNumber: e.target.value})}
                placeholder="Enter Invoice Number"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label>LR Number</label>
              <input
                type="text"
                value={billForm.lrNumber}
                onChange={(e) => setBillForm({...billForm, lrNumber: e.target.value})}
                placeholder="Enter LR Number"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label>Vehicle Number</label>
              <input
                type="text"
                value={billForm.vehicleNumber}
                onChange={(e) => setBillForm({...billForm, vehicleNumber: e.target.value})}
                placeholder="Enter Vehicle Number"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label>Bill Date</label>
              <input
                type="date"
                value={billForm.billDate}
                onChange={(e) => setBillForm({...billForm, billDate: e.target.value})}
                className="form-input"
              />
            </div>
          </div>
        </div>

        {/* Add Product to Bill */}
        <div className="add-product-section">
          <h3>Add Products to Bill</h3>
          <div className="form-row">
            <div className="form-group product-search-group">
              <label>Search Product</label>
              <div className="product-search-wrapper">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleProductSearch(e.target.value)}
                  placeholder="Search by name or code..."
                  className="form-input"
                  onFocus={() => searchQuery && setShowProductDropdown(true)}
                />
                {showProductDropdown && filteredProducts.length > 0 && (
                  <div className="product-dropdown">
                    {filteredProducts.map(product => (
                      <div
                        key={product._id}
                        className="product-dropdown-item"
                        onClick={() => handleSelectProduct(product)}
                      >
                        <span className="product-name">{product.name}</span>
                        <span className="product-code">{product.productCode}</span>
                        <span className="product-pack">{product.packSize}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="form-group">
              <label>Quantity (Boxes)</label>
              <input
                type="number"
                value={addQuantity}
                onChange={(e) => setAddQuantity(e.target.value)}
                placeholder="Enter boxes"
                className="form-input"
                min="0"
                step="1"
              />
            </div>
            <div className="form-group">
              <label>Purchase Rate (₹)</label>
              <input
                type="number"
                value={addRate}
                onChange={(e) => setAddRate(e.target.value)}
                placeholder="Rate per box"
                className="form-input"
                min="0"
                step="0.01"
              />
            </div>
            <div className="form-group">
              <label>&nbsp;</label>
              <button 
                className="btn btn-add"
                onClick={handleAddToBill}
                disabled={!selectedProduct}
              >
                ➕ Add to Bill
              </button>
            </div>
          </div>
          {selectedProduct && (
            <div className="selected-product-info">
              <span>Selected: <strong>{selectedProduct.name}</strong></span>
              <span>Pack Size: <strong>{selectedProduct.packSize || 'N/A'}</strong></span>
              <span>Current Stock: <strong>{selectedProduct.quantity} boxes</strong></span>
            </div>
          )}
        </div>

        {/* Bill Items Table */}
        {billItems.length > 0 && (
          <div className="bill-items-section">
            <h3>Bill Items ({billItems.length})</h3>
            <table className="bill-items-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Product</th>
                  <th>Pack Size</th>
                  <th>Qty (Boxes)</th>
                  <th>Rate (₹)</th>
                  <th>Amount (₹)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {billItems.map((item, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td>
                      <div className="item-product-info">
                        <span className="item-name">{item.product.name}</span>
                        <span className="item-code">{item.product.productCode}</span>
                      </div>
                    </td>
                    <td>{item.product.packSize || `Pack of ${item.packSize}`}</td>
                    <td>{item.quantityBoxes}</td>
                    <td>{formatCurrency(item.purchaseRate)}</td>
                    <td>{formatCurrency(item.totalAmount)}</td>
                    <td>
                      <button 
                        className="btn btn-remove"
                        onClick={() => handleRemoveFromBill(index)}
                      >
                        ❌
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan="5" className="total-label">Total Amount:</td>
                  <td colSpan="2" className="total-value">{formatCurrency(calculateBillTotal())}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Notes */}
        <div className="form-group notes-group">
          <label>Notes (Optional)</label>
          <textarea
            value={billForm.notes}
            onChange={(e) => setBillForm({...billForm, notes: e.target.value})}
            placeholder="Any additional notes..."
            className="form-input"
            rows="2"
          />
        </div>

        {/* Submit Button */}
        <div className="submit-section">
          <button
            className="btn btn-submit"
            onClick={handleSubmitBill}
            disabled={submitting || billItems.length === 0}
          >
            {submitting ? '⏳ Creating Bill...' : '✅ Create Purchase Bill'}
          </button>
        </div>
      </div>

      {/* Existing Bills List */}
      <div className="bills-list-section">
        <div className="bills-header">
          <h2>📋 Purchase Bills History</h2>
          <div className="filter-group">
            <label>Filter by Date:</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="form-input"
            />
            {dateFilter && (
              <button 
                className="btn btn-clear"
                onClick={() => setDateFilter('')}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="loading-spinner">Loading bills...</div>
        ) : purchaseBills.length === 0 ? (
          <div className="no-data">No purchase bills found</div>
        ) : (
          <div className="bills-list">
            {purchaseBills.map(bill => (
              <div key={bill._id} className="bill-card">
                <div 
                  className="bill-card-header"
                  onClick={() => toggleBillExpand(bill._id)}
                >
                  <div className="bill-info">
                    <span className="bill-invoice">📄 {bill.invoiceNumber}</span>
                    <span className="bill-date">{formatDate(bill.billDate)}</span>
                    {bill.lrNumber && <span className="bill-lr">LR: {bill.lrNumber}</span>}
                    {bill.vehicleNumber && <span className="bill-vehicle">🚛 {bill.vehicleNumber}</span>}
                  </div>
                  <div className="bill-summary">
                    <span className="bill-items-count">{bill.items.length} items</span>
                    <span className="bill-total">{formatCurrency(bill.totalAmount)}</span>
                    <span className="expand-icon">{expandedBillId === bill._id ? '▼' : '▶'}</span>
                  </div>
                </div>

                {expandedBillId === bill._id && (
                  <div className="bill-card-body">
                    <table className="bill-details-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Pack Size</th>
                          <th>Received (Boxes)</th>
                          <th>Returned (Pieces)</th>
                          <th>Remaining</th>
                          <th>Rate</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bill.items.map((item, idx) => (
                          <tr key={idx}>
                            <td>
                              <div className="item-product-info">
                                <span className="item-name">{item.product?.name || 'Unknown'}</span>
                              </div>
                            </td>
                            <td>Pack of {item.packSize}</td>
                            <td>{item.quantityBoxes}</td>
                            <td className="returned-pieces">
                              {item.returnedPieces > 0 ? (
                                <span className="return-badge">-{item.returnedPieces} pcs</span>
                              ) : '-'}
                            </td>
                            <td className="remaining-display">
                              <span className="remaining-value">{item.remainingDisplay}</span>
                              <span className="remaining-hint">
                                ({item.remainingDisplay.split('.')[0]} boxes + {item.remainingDisplay.split('.')[1] || 0} pieces)
                              </span>
                            </td>
                            <td>{formatCurrency(item.purchaseRate)}</td>
                            <td>
                              <button
                                className="btn btn-return"
                                onClick={() => openReturnModal(bill, idx)}
                                disabled={item.remainingDisplay === '0.0'}
                              >
                                ↩️ Return
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    
                    {bill.notes && (
                      <div className="bill-notes">
                        <strong>Notes:</strong> {bill.notes}
                      </div>
                    )}
                    
                    <div className="bill-actions">
                      <button
                        className="btn btn-delete"
                        onClick={() => handleDeleteBill(bill._id)}
                      >
                        🗑️ Delete Bill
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
          <div className="pagination">
            <button
              className="btn btn-page"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              ← Previous
            </button>
            <span className="page-info">Page {currentPage} of {totalPages}</span>
            <button
              className="btn btn-page"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              Next →
            </button>
          </div>
        )}
      </div>

      {/* Return Modal */}
      {showReturnModal && returnBill && (
        <div className="modal-overlay" onClick={() => setShowReturnModal(false)}>
          <div className="return-modal" onClick={(e) => e.stopPropagation()}>
            <h3>↩️ Return Pieces</h3>
            
            <div className="return-info">
              <p><strong>Bill:</strong> {returnBill.invoiceNumber}</p>
              <p><strong>Product:</strong> {returnBill.items[returnItemIndex]?.product?.name}</p>
              <p><strong>Pack Size:</strong> {returnBill.items[returnItemIndex]?.packSize} pieces per box</p>
              <p><strong>Originally Received:</strong> {returnBill.items[returnItemIndex]?.quantityBoxes} boxes 
                ({returnBill.items[returnItemIndex]?.quantityBoxes * returnBill.items[returnItemIndex]?.packSize} pieces)</p>
              <p><strong>Already Returned:</strong> {returnBill.items[returnItemIndex]?.returnedPieces || 0} pieces</p>
              <p><strong>Current Remaining:</strong> {returnBill.items[returnItemIndex]?.remainingDisplay} 
                (boxes.pieces format)</p>
            </div>

            <div className="return-form">
              <label>Enter Pieces to Return:</label>
              <input
                type="number"
                value={returnPieces}
                onChange={(e) => setReturnPieces(e.target.value)}
                placeholder="Number of pieces"
                className="form-input"
                min="1"
                max={
                  (() => {
                    const item = returnBill.items[returnItemIndex];
                    const boxes = parseFloat(item.remainingDisplay.split('.')[0]) || 0;
                    const pieces = parseFloat(item.remainingDisplay.split('.')[1]) || 0;
                    return (boxes * item.packSize) + pieces;
                  })()
                }
              />
              <p className="return-hint">
                💡 Enter number of individual pieces (not boxes).
                <br />
                Example: If returning half a box of "Pack of 24", enter 12.
              </p>
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-cancel"
                onClick={() => setShowReturnModal(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn-confirm"
                onClick={handleProcessReturn}
                disabled={submitting || !returnPieces}
              >
                {submitting ? 'Processing...' : 'Confirm Return'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Click outside to close dropdown */}
      {showProductDropdown && (
        <div 
          className="dropdown-backdrop"
          onClick={() => setShowProductDropdown(false)}
        />
      )}
    </div>
  );
};

export default StockIntake;
