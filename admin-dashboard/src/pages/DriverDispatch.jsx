/**
 * Driver Dispatch Page
 * Create and manage driver dispatches with stock and cash assignments
 */

import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { FaPlus, FaTruck, FaEye, FaCheck, FaTimes, FaTrash, FaSearch } from 'react-icons/fa';
import Card from '../components/Card';
import {
  createDriverDispatch,
  getAllDispatches,
  getDispatchById,
  updateDispatchStatus
} from '../services/dispatchService';
import { getAllDrivers } from '../services/driverService';
import { getAllProducts } from '../services/productService';
import { getStockSummary } from '../services/stockService';

const DriverDispatch = () => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [dispatches, setDispatches] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockSummary, setStockSummary] = useState([]);
  const [selectedDispatch, setSelectedDispatch] = useState(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    totalDispatches: 0,
    activeDispatches: 0,
    completedToday: 0,
    totalStockValue: 0
  });

  // Filters
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDriver, setFilterDriver] = useState('');

  // Form state
  const [formData, setFormData] = useState({
    driverId: '',
    date: new Date().toISOString().split('T')[0],
    items: []
  });

  // Product selection state
  const [selectedProduct, setSelectedProduct] = useState('');
  const [selectedQuantity, setSelectedQuantity] = useState('');
  const [selectedRate, setSelectedRate] = useState('');
  const [selectedItemType, setSelectedItemType] = useState('Retail'); // NEW: Item type for each product
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const productDropdownRef = useRef(null);
  const dispatchRequestRef = useRef(0);

  useEffect(() => {
    fetchReferenceData();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDispatches();
    }, 200);

    return () => clearTimeout(timer);
  }, [filterStatus, filterDriver]);

  // Handle clicks outside product dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(event.target)) {
        setShowProductDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const normalizeArray = (payload) => (
    Array.isArray(payload) ? payload : (Array.isArray(payload?.data) ? payload.data : [])
  );

  const calculateStats = (dispatchesArray) => {
    const today = new Date().toISOString().split('T')[0];
    setStats({
      totalDispatches: dispatchesArray.length,
      activeDispatches: dispatchesArray.filter(d => d.status === 'Active').length,
      completedToday: dispatchesArray.filter(d =>
        d.status === 'Completed' &&
        new Date(d.date).toISOString().split('T')[0] === today
      ).length,
      totalStockValue: dispatchesArray
        .filter(d => d.status === 'Active')
        .reduce((sum, d) => sum + (d.totalStockValue || 0), 0)
    });
  };

  const fetchDispatches = async () => {
    const requestId = ++dispatchRequestRef.current;
    try {
      setLoading(true);
      const filters = {};
      if (filterStatus) filters.status = filterStatus;
      if (filterDriver) filters.driverId = filterDriver;
      const dispatchesData = await getAllDispatches(filters);
      if (requestId !== dispatchRequestRef.current) return;

      const dispatchesArray = normalizeArray(dispatchesData);
      setDispatches(dispatchesArray);
      calculateStats(dispatchesArray);
    } catch (error) {
      if (requestId !== dispatchRequestRef.current) return;
      console.error('Error fetching data:', error);
      toast.error('Failed to load dispatch data');
      setDispatches([]);
      calculateStats([]);
    } finally {
      if (requestId === dispatchRequestRef.current) {
        setLoading(false);
      }
    }
  };

  const fetchReferenceData = async () => {
    try {
      const [driversData, productsData, stockData] = await Promise.all([
        getAllDrivers({ role: 'Driver', active: true }),
        // Keep inactive products visible here, matching the stock-intake workflow.
        getAllProducts(false),
        getStockSummary()
      ]);

      setDrivers(normalizeArray(driversData));
      setProducts(normalizeArray(productsData));
      setStockSummary(normalizeArray(stockData));
    } catch (error) {
      console.error('Error fetching dispatch reference data:', error);
      toast.error('Failed to load drivers, products, or stock');
    }
  };

  const fetchStockData = async () => {
    try {
      const stockData = await getStockSummary();
      setStockSummary(normalizeArray(stockData));
    } catch (error) {
      console.error('Error refreshing stock data:', error);
    }
  };

  const handleAddProduct = () => {
    if (!selectedProduct || !selectedQuantity || !selectedRate) {
      toast.error('Please select product, quantity, and rate');
      return;
    }

    const product = products.find(p => p._id === selectedProduct);
    const stock = stockSummary.find(s => s.productId === selectedProduct);
    
    if (!stock || stock.totalQuantity < parseInt(selectedQuantity)) {
      toast.error(`Insufficient stock. Available: ${stock?.totalQuantity || 0}`);
      return;
    }

    // Allow same product to be added multiple times (no duplicate check)

    const newItem = {
      productId: selectedProduct,
      productName: product.name,
      quantity: parseInt(selectedQuantity),
      ratePerUnit: parseFloat(selectedRate),
      totalValue: parseInt(selectedQuantity) * parseFloat(selectedRate),
      itemType: selectedItemType // NEW: Add item type
    };

    setFormData({
      ...formData,
      items: [...formData.items, newItem]
    });

    // Reset selection
    setSelectedProduct('');
    setSelectedQuantity('');
    setSelectedRate('');
    setSelectedItemType('Retail'); // Reset to default
  };

  const handleRemoveProduct = (index) => {
    const updatedItems = formData.items.filter((_, i) => i !== index);
    setFormData({ ...formData, items: updatedItems });
  };

  // Filter products based on search term
  const filteredProducts = products.filter(product => {
    if (!productSearchTerm) return true;
    const searchLower = productSearchTerm.toLowerCase();
    return (
      product.brandFullName?.toLowerCase().includes(searchLower) ||
      product.name?.toLowerCase().includes(searchLower) ||
      product.brand?.toLowerCase().includes(searchLower) ||
      product.type?.toLowerCase().includes(searchLower)
    );
  });

  const handleProductSelect = (product) => {
    setSelectedProduct(product._id);
    setProductSearchTerm(product.brandFullName || product.name);
    setSelectedRate(product.purchaseRate || product.price || '');
    setShowProductDropdown(false);
  };

  const calculateTotalStock = () => {
    return formData.items.reduce((sum, item) => sum + item.totalValue, 0);
  };

  const handleCreateDispatch = async (e) => {
    e.preventDefault();

    if (!formData.driverId) {
      toast.error('Please select a driver');
      return;
    }

    if (formData.items.length === 0) {
      toast.error('Please add at least one product');
      return;
    }

    try {
      setLoading(true);
      
      // Prepare dispatch data
      const dispatchData = {
        driverId: formData.driverId,
        date: formData.date,
        items: formData.items.map(item => ({
          productId: item.productId,
          quantity: item.quantity,
          ratePerUnit: item.ratePerUnit,
          itemType: item.itemType || 'Retail'
        })),
        cashDenominations: [] // No cash denominations
      };

      console.log('📤 Dispatch data being sent:', dispatchData);

      await createDriverDispatch(dispatchData);
      
      toast.success('Dispatch created successfully!');
      setShowCreateModal(false);
      resetForm();
      await Promise.all([fetchDispatches(), fetchStockData()]);
      
    } catch (error) {
      console.error('Error creating dispatch:', error);
      toast.error(error.response?.data?.message || 'Failed to create dispatch');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      driverId: '',
      date: new Date().toISOString().split('T')[0],
      items: []
    });
    setSelectedProduct('');
    setSelectedQuantity('');
    setSelectedRate('');
    setSelectedItemType('Retail'); // Reset item type
    setProductSearchTerm('');
    setShowProductDropdown(false);
  };

  const handleViewDetails = async (dispatch) => {
    try {
      setLoading(true);
      const details = await getDispatchById(dispatch._id);
      setSelectedDispatch(details);
      setShowDetailsModal(true);
    } catch (error) {
      console.error('Error fetching dispatch details:', error);
      toast.error('Failed to load dispatch details');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (dispatchId, newStatus) => {
    try {
      setLoading(true);
      await updateDispatchStatus(dispatchId, newStatus);
      toast.success(`Dispatch ${newStatus.toLowerCase()} successfully!`);
      await Promise.all([fetchDispatches(), fetchStockData()]);
      setShowDetailsModal(false);
    } catch (error) {
      console.error('Error updating dispatch status:', error);
      toast.error(error.response?.data?.message || 'Failed to update dispatch status');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const colors = {
      Active: 'bg-indigo-600 text-white rounded-lg',
      Completed: 'bg-slate-100 text-slate-800 border border-slate-200 rounded-lg',
      Settled: 'bg-white text-slate-800 border border-slate-200 rounded-lg'
    };
    return (
      <span className={`px-2 py-1 text-xs font-bold ${colors[status] || 'bg-slate-100 text-slate-800 border border-slate-200 rounded-lg'}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 p-2">
      <div className="bg-white p-2 flex justify-between items-center mb-2 border-b border-slate-200">
        <h1 className="text-sm font-bold text-slate-800 tracking-wider flex items-center gap-2">
          <span className="text-indigo-600 mr-1.5">■</span> Driver Dispatch
        </h1>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg shadow-sm transition-colors"
        >
          + Create New Dispatch
        </button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Total Dispatches</div>
          <div className="text-lg font-bold text-slate-800">{stats.totalDispatches}</div>
        </div>

        <div className="bg-indigo-600 text-white p-2 rounded-lg shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider mb-0.5">Active Dispatches</div>
          <div className="text-lg font-bold">{stats.activeDispatches}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Completed Today</div>
          <div className="text-lg font-bold text-slate-800">{stats.completedToday}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Stock Value (Active)</div>
          <div className="text-lg font-bold text-slate-800">₹{stats.totalStockValue.toFixed(2)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2 mb-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
              <option value="Settled">Settled</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Driver</label>
            <select
              value={filterDriver}
              onChange={(e) => setFilterDriver(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
            >
              <option value="">All Drivers</option>
              {drivers.map(driver => (
                <option key={driver._id} value={driver._id}>
                  {driver.name} - {driver.phone}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Dispatches Table */}
      <Card title="All Dispatches">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Stock Value</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Cash Value</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-6 py-4 text-center text-slate-500">Loading...</td>
                </tr>
              ) : dispatches.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-4 text-center text-slate-500">No dispatches found</td>
                </tr>
              ) : (
                dispatches.map((dispatch, index) => (
                  <tr key={dispatch._id} className={`border-b border-slate-200 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-indigo-50/40`}>
                    <td className="px-3 py-2 whitespace-nowrap text-[11px] text-slate-800">
                      {new Date(dispatch.date).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[11px] text-slate-800">
                      <div className="font-bold">
                        {dispatch.driverId?.name || dispatch.driver?.name || 'Unknown Driver'}
                      </div>
                      {(dispatch.driverId?.phone || dispatch.driver?.phone) && (
                        <div className="text-[10px] text-slate-500">
                          {dispatch.driverId?.phone || dispatch.driver?.phone}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[11px] font-bold text-slate-800">
                      ₹{dispatch.totalStockValue?.toFixed(2) || '0.00'}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[11px] font-bold text-slate-800">
                      ₹{dispatch.totalCashValue?.toFixed(2) || '0.00'}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {getStatusBadge(dispatch.status)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[11px]">
                      <button
                        onClick={() => handleViewDetails(dispatch)}
                        className="text-slate-600 hover:bg-indigo-50/40 p-1 border border-slate-200 rounded-lg mr-1"
                        title="View Details"
                      >
                        <FaEye className="inline" />
                      </button>
                      {dispatch.status === 'Active' && (
                        <button
                          onClick={() => handleUpdateStatus(dispatch._id, 'Completed')}
                          className="text-slate-600 hover:bg-indigo-50/40 p-1 border border-slate-200 rounded-lg"
                          title="Mark as Completed"
                        >
                          <FaCheck className="inline" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create Dispatch Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto p-4">
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm max-w-4xl w-full max-h-[90vh] overflow-visible">
            <div className="p-4">
              <div className="flex justify-between items-center bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-t-lg p-3 -mx-4 -mt-4 mb-4">
                <h2 className="text-lg font-bold text-white">Create New Dispatch</h2>
                <button
                  onClick={() => {
                    setShowCreateModal(false);
                    resetForm();
                  }}
                  className="text-white hover:bg-white/20 p-1 rounded"
                >
                  <FaTimes className="text-xl" />
                </button>
              </div>

              <form onSubmit={handleCreateDispatch}>
                {/* Driver, Dispatch Type, and Date Selection */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                      Driver <span className="text-indigo-600">*</span>
                    </label>
                    <select
                      value={formData.driverId}
                      onChange={(e) => setFormData({ ...formData, driverId: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                      required
                    >
                      <option value="">Select Driver</option>
                      {drivers.map(driver => (
                        <option key={driver._id} value={driver._id}>
                          {driver.name} - {driver.phone}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
                      Date <span className="text-indigo-600">*</span>
                    </label>
                    <input
                      type="date"
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>

                {/* Product Selection */}
                <div className="mb-4">
                  <h3 className="text-sm font-bold text-slate-800 mb-2">Add Products</h3>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                    <div className="md:col-span-2 relative" ref={productDropdownRef}>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Product</label>
                      <div className="relative">
                        <input
                          type="text"
                          value={productSearchTerm}
                          onChange={(e) => {
                            setProductSearchTerm(e.target.value);
                            setShowProductDropdown(true);
                            setSelectedProduct('');
                          }}
                          onFocus={() => setShowProductDropdown(true)}
                          placeholder="Search by brand, name, or type..."
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 pr-8 text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                        {selectedProduct ? (
                          <div className="absolute right-2 top-1.5 text-indigo-600 text-lg">
                            ✓
                          </div>
                        ) : (
                          <FaSearch className="absolute right-2 top-2 text-slate-400" />
                        )}
                      </div>
                      
                      {/* Dropdown */}
                      {showProductDropdown && filteredProducts.length > 0 && (
                        <div className="absolute z-60 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-sm max-h-60 overflow-y-auto">
                          {filteredProducts.map(product => {
                            const stock = stockSummary.find(s => s.productId === product._id);
                            return (
                              <div
                                key={product._id}
                                onClick={() => handleProductSelect(product)}
                                className="px-3 py-2 hover:bg-indigo-50/40 cursor-pointer border-b border-slate-200 last:border-b-0"
                              >
                                <div className="font-bold text-[11px] text-slate-800">
                                  {product.brandFullName || `${product.name} - ${product.size}`}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5 flex justify-between">
                                  <span>
                                    {product.brand && <span>{product.brand}</span>}
                                    {product.type && <span> • {product.type}</span>}
                                    {product.ml && <span> • {product.ml}ml</span>}
                                    {product.size && <span> • {product.size}</span>}
                                  </span>
                                  {product.purchaseRate && (
                                    <span className="font-bold text-slate-800">
                                      ₹{product.purchaseRate}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[9px] text-slate-400 mt-0.5">
                                  Stock: {stock?.totalQuantity || 0}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Quantity</label>
                      <input
                        type="number"
                        value={selectedQuantity}
                        onChange={(e) => setSelectedQuantity(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        min="1"
                        placeholder="0"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Rate (₹)</label>
                      <input
                        type="number"
                        value={selectedRate}
                        onChange={(e) => setSelectedRate(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Type</label>
                      <select
                        value={selectedItemType}
                        onChange={(e) => setSelectedItemType(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="Retail">Retail</option>
                        <option value="Wholesale">Wholesale</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddProduct}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                  >
                    <FaPlus className="inline mr-2" /> Add Product
                  </button>

                  {/* Added Products Table */}
                  {formData.items.length > 0 && (
                    <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden">
                      <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                          <tr>
                            <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                            <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                            <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Quantity</th>
                            <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Rate</th>
                            <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                            <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                          {formData.items.map((item, index) => (
                            <tr key={index}>
                              <td className="px-4 py-2 text-sm text-slate-800">{item.productName}</td>
                              <td className="px-4 py-2 text-sm">
                                <span className={`px-2 py-1 rounded text-xs ${
                                  item.itemType === 'Retail' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
                                }`}>
                                  {item.itemType}
                                </span>
                              </td>
                              <td className="px-4 py-2 text-sm text-slate-800">{item.quantity}</td>
                              <td className="px-4 py-2 text-sm text-slate-800">₹{item.ratePerUnit.toFixed(2)}</td>
                              <td className="px-4 py-2 text-sm text-slate-800">₹{item.totalValue.toFixed(2)}</td>
                              <td className="px-4 py-2 text-sm">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveProduct(index)}
                                  className="text-rose-600 hover:text-rose-900"
                                >
                                  <FaTrash />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Summary */}
                <div className="bg-slate-50 rounded-lg p-4 mb-6">
                  <h3 className="text-lg font-semibold text-slate-800 mb-3">Dispatch Summary</h3>
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <p className="text-sm text-slate-600">Total Stock Value:</p>
                      <p className="text-xl font-bold text-slate-800">₹{calculateTotalStock().toFixed(2)}</p>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      resetForm();
                    }}
                    className="px-4 py-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700 disabled:bg-indigo-400"
                  >
                    {loading ? 'Creating...' : 'Create Dispatch'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Dispatch Details Modal */}
      {showDetailsModal && selectedDispatch && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-t-lg p-4 -mx-6 -mt-6 mb-4">
                <h2 className="text-2xl font-bold text-white">Dispatch Details</h2>
                <button
                  onClick={() => setShowDetailsModal(false)}
                  className="text-white/80 hover:text-white"
                >
                  <FaTimes className="text-2xl" />
                </button>
              </div>

              {/* Dispatch Info */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <p className="text-sm text-slate-600">Driver:</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedDispatch.driverId?.name || selectedDispatch.driver?.name || 'Unknown Driver'}</p>
                  <p className="text-sm text-slate-500">{selectedDispatch.driverId?.phone || selectedDispatch.driver?.phone || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Date:</p>
                  <p className="text-lg font-semibold text-slate-800">{new Date(selectedDispatch.date).toLocaleDateString()}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Status:</p>
                  <p className="text-lg">{getStatusBadge(selectedDispatch.status)}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Total Stock Value:</p>
                  <p className="text-lg font-semibold text-slate-800">₹{selectedDispatch.totalStockValue?.toFixed(2)}</p>
                </div>
              </div>

              {/* Products */}
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-slate-800 mb-3">Products</h3>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                        <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Quantity</th>
                        <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Remaining</th>
                        <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Rate</th>
                        <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                      {selectedDispatch.items?.map((item, index) => (
                        <tr key={index}>
                          <td className="px-4 py-2 text-sm">{item.productId?.name}</td>
                          <td className="px-4 py-2 text-sm">{item.quantity}</td>
                          <td className="px-4 py-2 text-sm">{item.remainingQuantity}</td>
                          <td className="px-4 py-2 text-sm">₹{item.ratePerUnit?.toFixed(2)}</td>
                          <td className="px-4 py-2 text-sm">₹{item.totalValue?.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Cash Denominations */}
              {selectedDispatch.cashDenominations && selectedDispatch.cashDenominations.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-slate-800 mb-3">Cash Denominations</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {selectedDispatch.cashDenominations.map((denom, index) => (
                      <div key={index} className="border border-slate-200 rounded-lg shadow-sm p-3">
                        <p className="text-sm text-slate-600">₹{denom.noteValue} Notes</p>
                        <p className="text-lg font-semibold text-slate-800">{denom.noteCount}</p>
                        <p className="text-xs text-slate-500">Total: ₹{denom.totalValue?.toFixed(2)}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 p-3 bg-slate-50 rounded-lg">
                    <p className="text-sm text-slate-600">Total Cash Value:</p>
                    <p className="text-xl font-bold text-slate-800">₹{selectedDispatch.totalCashValue?.toFixed(2)}</p>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-end gap-3">
                {selectedDispatch.status === 'Active' && (
                  <>
                    <button
                      onClick={() => handleUpdateStatus(selectedDispatch._id, 'Completed')}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700"
                    >
                      Mark as Completed
                    </button>
                  </>
                )}
                {selectedDispatch.status === 'Completed' && (
                  <button
                    onClick={() => handleUpdateStatus(selectedDispatch._id, 'Settled')}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700"
                  >
                    Mark as Settled
                  </button>
                )}
                <button
                  onClick={() => setShowDetailsModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DriverDispatch;
