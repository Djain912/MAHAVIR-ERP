/**
 * Driver Load Management Page v1.0
 * Combined view of driver loads: Picklist items + Manual products + Counter sale orders
 * - View all driver loads with status
 * - Add manual products to loads
 * - Assign counter sale orders to drivers
 * - Track load history and completion
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Loading from '../components/Loading';
import Modal from '../components/Modal';
import DraftLoadsManager from '../components/DraftLoadsManager';
import * as driverLoadService from '../services/driverLoadService';

export default function DriverLoadManagement() {
  const [driverLoads, setDriverLoads] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedLoad, setSelectedLoad] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [activeTab, setActiveTab] = useState('active'); // 'active', 'completed', 'all'
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState(null);
  const [loadPage, setLoadPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 0 });
  const loadRequestRef = useRef(0);
  
  // Manual product modal
  const [showManualProductModal, setShowManualProductModal] = useState(false);
  const [manualProducts, setManualProducts] = useState([{
    partyName: '',
    productName: '',
    productCode: '',
    quantity: 1,
    mrp: 0,
    isRgb: false
  }]);
  const [addingProducts, setAddingProducts] = useState(false);

  // Counter sale orders modal
  const [showCounterSaleModal, setShowCounterSaleModal] = useState(false);
  const [availableCounterSales, setAvailableCounterSales] = useState([]);
  const [selectedCounterSales, setSelectedCounterSales] = useState([]);
  const [loadingCounterSales, setLoadingCounterSales] = useState(false);
  const [assigningCounterSales, setAssigningCounterSales] = useState(false);

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoadPage(1);
      fetchDriverLoads(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [activeTab, searchTerm]);

  const fetchDriverLoads = async (page = loadPage) => {
    const requestId = ++loadRequestRef.current;
    try {
      setLoading(true);
      const params = {
        search: searchTerm,
        page,
        limit: 50
      };
      
      if (activeTab !== 'all') {
        params.status = activeTab;
      }

      const response = await driverLoadService.getDriverLoads(params);
      if (requestId === loadRequestRef.current) {
        setDriverLoads(response.loads || []);
        setLoadPage(response.pagination?.page || page);
        setPagination(response.pagination || { page, limit: 50, total: response.loads?.length || 0, pages: 1 });
      }
    } catch (error) {
      console.error('Error fetching driver loads:', error);
      if (requestId === loadRequestRef.current) setDriverLoads([]);
    } finally {
      if (requestId === loadRequestRef.current) setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await driverLoadService.getDriverLoadStats();
      setStats(response.stats);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleViewDetails = async (load) => {
    try {
      setLoading(true);
      const response = await driverLoadService.getDriverLoadById(load._id);
      setSelectedLoad(response.load);
      setShowDetails(true);
    } catch (error) {
      console.error('Error fetching load details:', error);
      alert('Failed to fetch load details');
    } finally {
      setLoading(false);
    }
  };

  // Open manual product modal
  const openManualProductModal = (load) => {
    setSelectedLoad(load);
    setManualProducts([{
      partyName: '',
      productName: '',
      productCode: '',
      quantity: 1,
      mrp: 0,
      isRgb: false
    }]);
    setShowManualProductModal(true);
  };

  // Add row for manual product
  const addManualProductRow = () => {
    setManualProducts([...manualProducts, {
      partyName: '',
      productName: '',
      productCode: '',
      quantity: 1,
      mrp: 0,
      isRgb: false
    }]);
  };

  // Remove manual product row
  const removeManualProductRow = (index) => {
    if (manualProducts.length > 1) {
      setManualProducts(manualProducts.filter((_, i) => i !== index));
    }
  };

  // Update manual product field
  const updateManualProduct = (index, field, value) => {
    const updated = [...manualProducts];
    updated[index][field] = value;
    setManualProducts(updated);
  };

  // Submit manual products
  const handleAddManualProducts = async () => {
    // Validate
    const validProducts = manualProducts.filter(p => 
      p.partyName && p.productName && p.quantity > 0
    );
    
    if (validProducts.length === 0) {
      alert('Please fill in at least one product with party name, product name, and quantity');
      return;
    }

    try {
      setAddingProducts(true);
      await driverLoadService.addManualProducts(selectedLoad._id, validProducts);
      alert(`${validProducts.length} product(s) added successfully!`);
      setShowManualProductModal(false);
      fetchDriverLoads();
      
      // Refresh details if viewing
      if (showDetails) {
        handleViewDetails(selectedLoad);
      }
    } catch (error) {
      console.error('Error adding manual products:', error);
      alert(error.response?.data?.message || 'Failed to add products');
    } finally {
      setAddingProducts(false);
    }
  };

  // Open counter sale modal - fetch available orders
  const openCounterSaleModal = async (load) => {
    setSelectedLoad(load);
    setSelectedCounterSales([]);
    setShowCounterSaleModal(true);
    
    try {
      setLoadingCounterSales(true);
      const response = await driverLoadService.getAvailableCounterSales();
      setAvailableCounterSales(response.orders || []);
    } catch (error) {
      console.error('Error fetching counter sales:', error);
      setAvailableCounterSales([]);
    } finally {
      setLoadingCounterSales(false);
    }
  };

  // Toggle counter sale selection
  const toggleCounterSaleSelection = (orderId) => {
    setSelectedCounterSales(prev => 
      prev.includes(orderId)
        ? prev.filter(id => id !== orderId)
        : [...prev, orderId]
    );
  };

  // Submit counter sale assignments
  const handleAssignCounterSales = async () => {
    if (selectedCounterSales.length === 0) {
      alert('Please select at least one order');
      return;
    }

    try {
      setAssigningCounterSales(true);
      await driverLoadService.addCounterSaleOrders(selectedLoad._id, selectedCounterSales);
      alert(`${selectedCounterSales.length} order(s) assigned to driver!`);
      setShowCounterSaleModal(false);
      fetchDriverLoads();
      
      // Refresh details if viewing
      if (showDetails) {
        handleViewDetails(selectedLoad);
      }
    } catch (error) {
      console.error('Error assigning counter sales:', error);
      alert(error.response?.data?.message || 'Failed to assign orders');
    } finally {
      setAssigningCounterSales(false);
    }
  };

  // Complete driver load
  const handleCompleteLoad = async (load) => {
    if (!confirm('Mark this load as completed?')) return;

    try {
      await driverLoadService.completeDriverLoad(load._id);
      alert('Load marked as completed!');
      fetchDriverLoads();
      fetchStats();
      if (showDetails) {
        setShowDetails(false);
      }
    } catch (error) {
      console.error('Error completing load:', error);
      alert(error.response?.data?.message || 'Failed to complete load');
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getStatusBadge = (status) => {
    const styles = {
      active: 'bg-indigo-600 text-white rounded-lg shadow-sm',
      completed: 'bg-slate-100 text-slate-800 border border-slate-200 rounded-lg',
      cancelled: 'bg-white text-slate-800 border border-slate-200 rounded-lg'
    };
    
    const labels = {
      active: 'Active',
      completed: 'Completed',
      cancelled: 'Cancelled'
    };
    
    return (
      <span className={`px-2 py-1 text-xs font-bold ${styles[status] || styles.active}`}>
        {labels[status] || 'Active'}
      </span>
    );
  };

  // Calculate totals for selected load - use backend stored totals
  const loadTotals = useMemo(() => {
    if (!selectedLoad) return null;
    
    const picklistItems = selectedLoad.picklistItems || selectedLoad.pickListItems || [];
    const manualItems = selectedLoad.manualItems || selectedLoad.manualProducts || [];
    const counterSaleItems = selectedLoad.counterSaleItems || selectedLoad.counterSaleOrders || [];
    
    // Get values from backend totals or calculate
    const picklistValue = selectedLoad.pickListId?.expectedCollection || 
                          selectedLoad.pickListTotals?.totalMrpValue ||
                          picklistItems.reduce((sum, item) => sum + ((item.mrp || 0) * (item.sellQty || item.quantity || 0)), 0);
    
    const manualValue = selectedLoad.manualProductsTotals?.totalValue ||
                        manualItems.reduce((sum, item) => sum + ((item.mrp || 0) * (item.quantity || 0)), 0);
    
    const counterSaleValue = selectedLoad.counterSalesTotals?.totalAmount ||
                             counterSaleItems.reduce((sum, item) => sum + (item.totalAmount || 0), 0);
    
    return {
      picklistCount: selectedLoad.pickListTotals?.totalItems || picklistItems.length,
      picklistQty: selectedLoad.pickListTotals?.totalSellQty || picklistItems.reduce((sum, item) => sum + (item.sellQty || item.quantity || 0), 0),
      picklistValue,
      // PDF extracted values
      pdfExpectedCollection: selectedLoad.pickListId?.expectedCollection || 0,
      pdfTotalCollected: selectedLoad.pickListId?.totalCollected || 0,
      manualCount: selectedLoad.manualProductsTotals?.totalItems || manualItems.length,
      manualQty: selectedLoad.manualProductsTotals?.totalQuantity || manualItems.reduce((sum, item) => sum + (item.quantity || 0), 0),
      manualValue,
      counterSaleCount: selectedLoad.counterSalesTotals?.totalOrders || counterSaleItems.length,
      counterSaleValue,
      // Grand total from backend or calculated
      totalExpected: selectedLoad.grandTotals?.totalExpectedCollection || (picklistValue + manualValue + counterSaleValue),
    };
  }, [selectedLoad]);

  return (
    <div className="space-y-4 bg-slate-50 min-h-screen">
      {/* Header */}
      <div className="bg-white p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-2 border-b border-slate-200 rounded-lg shadow-sm">
        <div>
          <h1 className="text-sm font-bold text-slate-800 uppercase tracking-wider"><span className="text-indigo-600 mr-1.5">■</span>Driver Load Management</h1>
          <p className="text-slate-500 text-[10px]">Manage driver loads: Picklist + Manual + Counter Sale Orders</p>
        </div>
      </div>

      {/* Draft Loads Section - HIGH PRIORITY */}
      <div>
        <h2 className="text-sm font-bold text-slate-800 mb-2 uppercase border-b border-slate-200 pb-1"><span className="text-indigo-600 mr-1.5">■</span>Draft Loads (Action Required)</h2>
        <DraftLoadsManager onLoadFinalized={fetchDriverLoads} onLoadCanceled={fetchDriverLoads} />
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Card className="bg-indigo-600 text-white border-none rounded-lg shadow-sm">
            <div className="text-center p-2">
              <div className="text-xl font-bold">{stats.activeLoads || 0}</div>
              <div className="text-[10px] text-indigo-100">Active Loads</div>
            </div>
          </Card>
          <Card className="bg-white border border-slate-200 rounded-lg shadow-sm">
            <div className="text-center p-2">
              <div className="text-xl font-bold text-slate-800">{stats.completedLoads || 0}</div>
              <div className="text-[10px] text-slate-500">Completed</div>
            </div>
          </Card>
          <Card className="bg-white border border-slate-200 rounded-lg shadow-sm">
            <div className="text-center p-2">
              <div className="text-xl font-bold text-slate-800">{stats.totalManualProducts || 0}</div>
              <div className="text-[10px] text-slate-500">Manual Products</div>
            </div>
          </Card>
          <Card className="bg-white border border-slate-200 rounded-lg shadow-sm">
            <div className="text-center p-2">
              <div className="text-xl font-bold text-slate-800">{stats.totalCounterSales || 0}</div>
              <div className="text-[10px] text-slate-500">Counter Sale Orders</div>
            </div>
          </Card>
        </div>
      )}

      {/* Tabs & Search */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 mb-2">
          <div className="flex gap-1">
            {['active', 'completed', 'all'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1 text-[11px] font-bold transition-colors border ${
                  activeTab === tab
                    ? 'bg-indigo-600 text-white border-indigo-600 rounded-lg shadow-sm'
                    : 'text-slate-600 border-slate-200 rounded-lg hover:bg-slate-50'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
          <div className="w-full md:w-64">
            <Input
              type="text"
              placeholder="Search driver or load number..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-[11px]"
            />
          </div>
        </div>

        {/* Loads Table */}
        {loading ? (
          <Loading />
        ) : driverLoads.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            <div className="text-5xl mb-4 text-slate-300">-</div>
            <p>No driver loads found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Load #</th>
                  <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                  <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="text-center py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Picklist</th>
                  <th className="text-center py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Manual</th>
                  <th className="text-center py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Counter</th>
                  <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Expected Collection</th>
                  <th className="text-center py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="text-center py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {driverLoads.map((load) => {
                  // Calculate expected collection from all sources
                  const picklistValue = load.pickListId?.expectedCollection || load.pickListTotals?.totalMrpValue || 0;
                  const manualValue = load.manualProductsTotals?.totalValue || 0;
                  const counterValue = load.counterSalesTotals?.totalAmount || 0;
                  const totalExpected = load.grandTotals?.totalExpectedCollection || (picklistValue + manualValue + counterValue);
                  
                  return (
                  <tr key={load._id} className="border-b border-slate-200 hover:bg-indigo-50/40">
                    <td className="py-2 px-3 font-bold text-slate-800 text-[11px]">{load.loadoutNumber || load.loadNumber}</td>
                    <td className="py-2 px-3 text-[11px]">{load.driverName || load.driverId?.name || '-'}</td>
                    <td className="py-2 px-3 text-[11px]">{formatDate(load.scheduledDate || load.date)}</td>
                    <td className="py-2 px-3 text-center">
                      <div className="flex flex-col items-center">
                        <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded-lg text-[10px] font-bold">
                          {load.pickListItems?.length || load.picklistItems?.length || 0} items
                        </span>
                        <span className="text-[10px] text-slate-500">{formatCurrency(picklistValue)}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="flex flex-col items-center">
                        <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded-lg text-[10px] font-bold">
                          {load.manualProducts?.length || load.manualItems?.length || 0} items
                        </span>
                        <span className="text-[10px] text-slate-500">{formatCurrency(manualValue)}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="flex flex-col items-center">
                        <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-[10px] font-bold">
                          {load.counterSaleOrders?.length || load.counterSaleItems?.length || 0} orders
                        </span>
                        <span className="text-[10px] text-slate-500">{formatCurrency(counterValue)}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <span className="font-bold text-slate-800">{formatCurrency(totalExpected)}</span>
                    </td>
                    <td className="py-2 px-3 text-center">{getStatusBadge(load.status)}</td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => handleViewDetails(load)}
                          className="p-1 text-slate-600 hover:bg-indigo-50/40 border border-slate-200 rounded-lg transition-colors text-[10px]"
                          title="View Details"
                        >
                          👁️
                        </button>
                        {load.status === 'active' && (
                          <>
                            <button
                              onClick={() => openManualProductModal(load)}
                              className="p-1 text-slate-600 hover:bg-indigo-50/40 border border-slate-200 rounded-lg transition-colors text-[10px]"
                              title="Add Manual Products"
                            >
                              ➕
                            </button>
                            <button
                              onClick={() => openCounterSaleModal(load)}
                              className="p-1 text-slate-600 hover:bg-indigo-50/40 border border-slate-200 rounded-lg transition-colors text-[10px] font-bold"
                              title="Assign Counter Sale Orders"
                            >
                              +CS
                            </button>
                            <button
                              onClick={() => handleCompleteLoad(load)}
                              className="p-1 text-slate-600 hover:bg-indigo-50/40 border border-slate-200 rounded-lg transition-colors text-[10px] font-bold"
                              title="Mark Complete"
                            >
                              Done
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {(pagination.pages || 0) > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span>
              Showing {(loadPage - 1) * (pagination.limit || 50) + 1}–{Math.min(loadPage * (pagination.limit || 50), pagination.total || 0)} of {pagination.total || 0} loads
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => fetchDriverLoads(loadPage - 1)} disabled={loadPage <= 1 || loading}
                className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40">Previous</button>
              <span>Page {loadPage} of {pagination.pages}</span>
              <button type="button" onClick={() => fetchDriverLoads(loadPage + 1)} disabled={loadPage >= pagination.pages || loading}
                className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </Card>

      {/* Details Modal */}
      <Modal
        isOpen={showDetails}
        onClose={() => setShowDetails(false)}
        title={`Load Details: ${selectedLoad?.loadNumber || ''}`}
        size="xl"
      >
        {selectedLoad && (
          <div className="space-y-6 max-h-[70vh] overflow-y-auto">
            {/* Load Info */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="text-slate-500">Driver:</span>
                <span className="ml-2 font-medium">{selectedLoad.driverName || selectedLoad.driverId?.name}</span>
              </div>
              <div>
                <span className="text-slate-500">Date:</span>
                <span className="ml-2">{formatDate(selectedLoad.date)}</span>
              </div>
              <div>
                <span className="text-slate-500">Picklist:</span>
                <span className="ml-2">{selectedLoad.picklistId?.pickListNumber || '-'}</span>
              </div>
              <div>
                <span className="text-slate-500">Status:</span>
                <span className="ml-2">{getStatusBadge(selectedLoad.status)}</span>
              </div>
            </div>

            {/* Summary Cards */}
            {loadTotals && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-slate-50 rounded-lg p-3 text-center border">
                  <div className="text-lg font-bold text-slate-700">{formatCurrency(loadTotals.picklistValue)}</div>
                  <div className="text-xs text-slate-600">Picklist ({loadTotals.picklistCount} items)</div>
                  {loadTotals.pdfExpectedCollection > 0 && (
                    <div className="text-[10px] text-green-600 mt-1">PDF: {formatCurrency(loadTotals.pdfExpectedCollection)}</div>
                  )}
                </div>
                <div className="bg-amber-50 rounded-lg p-3 text-center border border-amber-200">
                  <div className="text-lg font-bold text-amber-700">{formatCurrency(loadTotals.manualValue)}</div>
                  <div className="text-xs text-amber-600">Manual ({loadTotals.manualCount} items)</div>
                  <div className="text-[10px] text-amber-500 mt-1">Qty: {loadTotals.manualQty}</div>
                </div>
                <div className="bg-purple-50 rounded-lg p-3 text-center border border-purple-200">
                  <div className="text-lg font-bold text-purple-700">{formatCurrency(loadTotals.counterSaleValue)}</div>
                  <div className="text-xs text-purple-600">Counter ({loadTotals.counterSaleCount} orders)</div>
                </div>
                <div className="bg-green-50 rounded-lg p-3 text-center border border-green-200">
                  <div className="text-lg font-bold text-green-700">
                    {formatCurrency(loadTotals.totalExpected)}
                  </div>
                  <div className="text-xs text-green-600">Total Expected</div>
                </div>
              </div>
            )}

            {/* Picklist Items */}
            {selectedLoad.picklistItems?.length > 0 && (
              <div className="border rounded-lg overflow-hidden">
                <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-4 py-2 font-semibold text-sm rounded-t-lg">
                  Picklist Items ({selectedLoad.picklistItems.length})
                </div>
                <div className="overflow-x-auto max-h-48">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                        <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Qty</th>
                        <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">MRP</th>
                        <th className="text-center py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">RGB</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedLoad.picklistItems.map((item, idx) => (
                        <tr key={idx} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="py-2 px-3 text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3">{item.productName || item.itemName}</td>
                          <td className="py-2 px-3 text-right font-medium">{item.quantity}</td>
                          <td className="py-2 px-3 text-right">{formatCurrency(item.mrp)}</td>
                          <td className="py-2 px-3 text-center">
                            {item.isRgb ? '🟢' : '⚪'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Manual Items */}
            {selectedLoad.manualItems?.length > 0 && (
              <div className="border rounded-lg overflow-hidden border-amber-200">
                <div className="bg-amber-500 text-white px-4 py-2 font-semibold text-sm">
                  ➕ Manual Items ({selectedLoad.manualItems.length})
                </div>
                <div className="overflow-x-auto max-h-48">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Party</th>
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                        <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Qty</th>
                        <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">MRP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedLoad.manualItems.map((item, idx) => (
                        <tr key={idx} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="py-2 px-3 text-amber-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium">{item.partyName}</td>
                          <td className="py-2 px-3">{item.productName}</td>
                          <td className="py-2 px-3 text-right font-medium">{item.quantity}</td>
                          <td className="py-2 px-3 text-right">{formatCurrency(item.mrp)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Counter Sale Items */}
            {selectedLoad.counterSaleItems?.length > 0 && (
              <div className="border rounded-lg overflow-hidden border-purple-200">
                <div className="bg-purple-500 text-white px-4 py-2 font-semibold text-sm">
                  Counter Sale Orders ({selectedLoad.counterSaleItems.length})
                </div>
                <div className="overflow-x-auto max-h-48">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Order #</th>
                        <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Customer</th>
                        <th className="text-center py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Items</th>
                        <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedLoad.counterSaleItems.map((item, idx) => (
                        <tr key={idx} className="border-b border-slate-200 hover:bg-indigo-50/40">
                          <td className="py-2 px-3 text-purple-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium">{item.orderNumber || item.orderId?.orderNumber}</td>
                          <td className="py-2 px-3">{item.customerName || item.orderId?.customerName}</td>
                          <td className="py-2 px-3 text-center">{item.itemCount || item.orderId?.items?.length || '-'}</td>
                          <td className="py-2 px-3 text-right font-medium">{formatCurrency(item.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Actions */}
            {selectedLoad.status === 'active' && (
              <div className="flex gap-3 pt-4 border-t">
                <Button
                  onClick={() => {
                    setShowDetails(false);
                    openManualProductModal(selectedLoad);
                  }}
                  className="flex-1 bg-amber-500 hover:bg-amber-600 text-white"
                >
                  ➕ Add Manual Products
                </Button>
                <Button
                  onClick={() => {
                    setShowDetails(false);
                    openCounterSaleModal(selectedLoad);
                  }}
                  className="flex-1 bg-purple-500 hover:bg-purple-600 text-white"
                >
                  Add Counter Sales
                </Button>
                <Button
                  onClick={() => handleCompleteLoad(selectedLoad)}
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                >
                  Mark Complete
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Manual Product Modal */}
      <Modal
        isOpen={showManualProductModal}
        onClose={() => setShowManualProductModal(false)}
        title="Add Manual Products"
        size="lg"
      >
        <div className="space-y-4">
          {selectedLoad && (
            <div className="bg-blue-50 p-3 rounded-lg text-sm">
              <span className="font-semibold">Adding to:</span> {selectedLoad.loadNumber} - {selectedLoad.driverName}
            </div>
          )}

          <div className="text-sm text-slate-600 mb-2">
            Add products manually for specific parties (outside picklist)
          </div>

          <div className="max-h-[40vh] overflow-y-auto space-y-3">
            {manualProducts.map((product, index) => (
              <div key={index} className="border rounded-lg p-3 bg-slate-50">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm font-medium text-slate-600">Item {index + 1}</span>
                  {manualProducts.length > 1 && (
                    <button
                      onClick={() => removeManualProductRow(index)}
                      className="text-red-500 hover:text-red-700 text-sm"
                    >
                      ✕ Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Party Name *</label>
                    <input
                      type="text"
                      value={product.partyName}
                      onChange={(e) => updateManualProduct(index, 'partyName', e.target.value)}
                      placeholder="Enter party name"
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Product Name *</label>
                    <input
                      type="text"
                      value={product.productName}
                      onChange={(e) => updateManualProduct(index, 'productName', e.target.value)}
                      placeholder="Enter product name"
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Product Code</label>
                    <input
                      type="text"
                      value={product.productCode}
                      onChange={(e) => updateManualProduct(index, 'productCode', e.target.value)}
                      placeholder="Optional"
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Quantity *</label>
                    <input
                      type="number"
                      value={product.quantity}
                      onChange={(e) => updateManualProduct(index, 'quantity', parseInt(e.target.value) || 0)}
                      min="1"
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">MRP</label>
                    <input
                      type="number"
                      value={product.mrp}
                      onChange={(e) => updateManualProduct(index, 'mrp', parseFloat(e.target.value) || 0)}
                      step="0.01"
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex items-center pt-5">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={product.isRgb}
                        onChange={(e) => updateManualProduct(index, 'isRgb', e.target.checked)}
                        className="rounded"
                      />
                      RGB Item
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={addManualProductRow}
            className="w-full py-2 border-2 border-dashed border-slate-200 rounded-lg text-slate-500 hover:border-indigo-500 hover:text-indigo-500 text-sm"
          >
            + Add Another Product
          </button>

          <div className="flex gap-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => setShowManualProductModal(false)}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddManualProducts}
              disabled={addingProducts}
              className="flex-1 bg-amber-500 hover:bg-amber-600 text-white"
            >
              {addingProducts ? 'Adding...' : 'Add Products'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Counter Sale Modal */}
      <Modal
        isOpen={showCounterSaleModal}
        onClose={() => setShowCounterSaleModal(false)}
        title="Assign Counter Sale Orders"
        size="lg"
      >
        <div className="space-y-4">
          {selectedLoad && (
            <div className="bg-blue-50 p-3 rounded-lg text-sm">
              <span className="font-semibold">Assigning to:</span> {selectedLoad.loadNumber} - {selectedLoad.driverName}
            </div>
          )}

          <div className="text-sm text-slate-600">
            Select approved counter sale orders to assign to this driver
          </div>

          {loadingCounterSales ? (
            <Loading />
          ) : availableCounterSales.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <div className="text-4xl mb-2">📭</div>
              <p>No available counter sale orders</p>
              <p className="text-xs mt-1">Orders must be approved and not already assigned to a driver</p>
            </div>
          ) : (
            <div className="max-h-[40vh] overflow-y-auto space-y-2">
              {availableCounterSales.map((order) => (
                <div
                  key={order._id}
                  onClick={() => toggleCounterSaleSelection(order._id)}
                  className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                    selectedCounterSales.includes(order._id)
                      ? 'bg-purple-50 border-purple-300'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={selectedCounterSales.includes(order._id)}
                        onChange={() => toggleCounterSaleSelection(order._id)}
                        className="rounded"
                      />
                      <div>
                        <div className="font-medium">{order.orderNumber}</div>
                        <div className="text-sm text-slate-500">{order.customerName}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium">{formatCurrency(order.totalAmount)}</div>
                      <div className="text-xs text-slate-500">{order.items?.length || 0} items</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedCounterSales.length > 0 && (
            <div className="bg-purple-50 p-3 rounded-lg text-sm">
              <span className="font-semibold">{selectedCounterSales.length}</span> order(s) selected
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => setShowCounterSaleModal(false)}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAssignCounterSales}
              disabled={assigningCounterSales || selectedCounterSales.length === 0}
              className="flex-1 bg-purple-500 hover:bg-purple-600 text-white"
            >
              {assigningCounterSales ? 'Assigning...' : `Assign ${selectedCounterSales.length} Order(s)`}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
