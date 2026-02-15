/**
 * Independent Load Assignment Page
 * Allows assigning Counter Sales or Manual Products separately
 * without needing a picklist
 */

import { useState, useEffect } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import * as driverLoadService from '../services/driverLoadService';

export default function IndependentLoadAssignment() {
  const [activeTab, setActiveTab] = useState('counter-sales'); // 'counter-sales' or 'manual-products'
  const [drivers, setDrivers] = useState([]);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);

  // Counter Sales
  const [availableCounterSales, setAvailableCounterSales] = useState([]);
  const [selectedCounterSales, setSelectedCounterSales] = useState([]);
  const [loadingCounterSales, setLoadingCounterSales] = useState(false);

  // Manual Products
  const [manualProducts, setManualProducts] = useState([]);
  const [newProduct, setNewProduct] = useState({
    partyName: '',
    partyType: 'Retailer',
    productName: '',
    productCode: '',
    quantity: 1,
    mrp: 0,
    isRgb: false
  });

  useEffect(() => {
    fetchDrivers();
    fetchAvailableCounterSales();
  }, []);

  const fetchDrivers = async () => {
    try {
      const response = await driverLoadService.getDriversForAssignment();
      setDrivers(response.drivers || []);
    } catch (error) {
      console.error('Error fetching drivers:', error);
    }
  };

  const fetchAvailableCounterSales = async () => {
    try {
      setLoadingCounterSales(true);
      const response = await driverLoadService.getAvailableCounterSales();
      setAvailableCounterSales(response.orders || []);
    } catch (error) {
      console.error('Error fetching counter sales:', error);
    } finally {
      setLoadingCounterSales(false);
    }
  };

  const handleCounterSaleToggle = (orderId) => {
    setSelectedCounterSales(prev =>
      prev.includes(orderId)
        ? prev.filter(id => id !== orderId)
        : [...prev, orderId]
    );
  };

  const handleAssignCounterSales = async () => {
    if (!selectedDriverId) {
      alert('Please select a driver');
      return;
    }

    if (selectedCounterSales.length === 0) {
      alert('Please select at least one counter sale order');
      return;
    }

    try {
      setLoading(true);
      const response = await driverLoadService.assignCounterSalesOnly(
        selectedDriverId,
        selectedCounterSales,
        scheduledDate
      );

      alert(`✅ ${selectedCounterSales.length} counter sale(s) assigned!\n\nDRAFT mode - Remember to finalize the load.`);
      setSelectedCounterSales([]);
      fetchAvailableCounterSales();
    } catch (error) {
      console.error('Error assigning counter sales:', error);
      alert('Error: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleAddManualProduct = () => {
    if (!newProduct.partyName || !newProduct.productName || newProduct.quantity < 1) {
      alert('Please fill in party name, product name, and quantity');
      return;
    }

    setManualProducts([...manualProducts, { ...newProduct, id: Date.now() }]);
    setNewProduct({
      partyName: '',
      partyType: 'Retailer',
      productName: '',
      productCode: '',
      quantity: 1,
      mrp: 0,
      isRgb: false
    });
  };

  const handleRemoveManualProduct = (id) => {
    setManualProducts(manualProducts.filter(p => p.id !== id));
  };

  const handleAssignManualProducts = async () => {
    if (!selectedDriverId) {
      alert('Please select a driver');
      return;
    }

    if (manualProducts.length === 0) {
      alert('Please add at least one manual product');
      return;
    }

    try {
      setLoading(true);
      const response = await driverLoadService.assignManualProductsOnly(
        selectedDriverId,
        manualProducts,
        scheduledDate
      );

      alert(`✅ ${manualProducts.length} manual product(s) assigned!\n\nDRAFT mode - Remember to finalize the load.`);
      setManualProducts([]);
    } catch (error) {
      console.error('Error assigning manual products:', error);
      alert('Error: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 space-y-6 p-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-slate-800 flex items-center"><span className="text-indigo-600 mr-1.5">■</span>Independent Load Assignment</h1>
        <p className="text-slate-500 mt-1">Assign Counter Sales or Manual Products without a picklist</p>
      </div>

      {/* Driver and Date Selection */}
      <Card className="bg-white border border-slate-200 rounded-lg shadow-sm">
        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Select Driver *</label>
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="">-- Choose Driver --</option>
                {drivers.map(driver => (
                  <option key={driver._id} value={driver._id}>
                    {driver.name} ({driver.phone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Scheduled Date *</label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('counter-sales')}
          className={`px-6 py-3 font-medium transition-colors ${
            activeTab === 'counter-sales'
              ? 'text-indigo-600 border-b-2 border-indigo-600'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Counter Sales Orders
        </button>
        <button
          onClick={() => setActiveTab('manual-products')}
          className={`px-6 py-3 font-medium transition-colors ${
            activeTab === 'manual-products'
              ? 'text-indigo-600 border-b-2 border-indigo-600'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Manual Products
        </button>
      </div>

      {/* Counter Sales Tab */}
      {activeTab === 'counter-sales' && (
        <Card className="bg-white border border-slate-200 rounded-lg shadow-sm">
          <div className="p-6">
            <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center"><span className="text-indigo-600 mr-1.5">■</span>Available Counter Sale Orders</h3>

            {loadingCounterSales ? (
              <p className="text-center text-slate-500 py-8">Loading...</p>
            ) : availableCounterSales.length === 0 ? (
              <p className="text-center text-slate-500 py-8">No available counter sale orders</p>
            ) : (
              <div className="space-y-2 mb-6">
                {availableCounterSales.map(order => (
                  <label
                    key={order._id}
                    className="flex items-center p-4 border border-slate-200 rounded-lg hover:bg-indigo-50/40 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCounterSales.includes(order._id)}
                      onChange={() => handleCounterSaleToggle(order._id)}
                      className="w-4 h-4 text-indigo-600 rounded"
                    />
                    <div className="ml-3 flex-1">
                      <div className="font-medium">{order.orderNumber}</div>
                      <div className="text-sm text-slate-500">
                        {order.items?.length || 0} items • ₹{order.totalAmount || 0}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <Button
              onClick={handleAssignCounterSales}
              disabled={loading || !selectedDriverId || selectedCounterSales.length === 0}
              className="w-full"
            >
              {loading ? 'Assigning...' : `Assign ${selectedCounterSales.length} Counter Sale(s)`}
            </Button>
          </div>
        </Card>
      )}

      {/* Manual Products Tab */}
      {activeTab === 'manual-products' && (
        <Card className="bg-white border border-slate-200 rounded-lg shadow-sm">
          <div className="p-6">
            <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center"><span className="text-indigo-600 mr-1.5">■</span>Add Manual Products</h3>

            {/* Add Product Form */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4 p-4 bg-slate-50 rounded-lg">
              <input
                type="text"
                placeholder="Party Name *"
                value={newProduct.partyName}
                onChange={(e) => setNewProduct({ ...newProduct, partyName: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />

              <select
                value={newProduct.partyType}
                onChange={(e) => setNewProduct({ ...newProduct, partyType: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="Retailer">Retailer</option>
                <option value="Wholesaler">Wholesaler</option>
              </select>

              <input
                type="text"
                placeholder="Product Name *"
                value={newProduct.productName}
                onChange={(e) => setNewProduct({ ...newProduct, productName: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />

              <input
                type="text"
                placeholder="Product Code"
                value={newProduct.productCode}
                onChange={(e) => setNewProduct({ ...newProduct, productCode: e.target.value })}
                className="px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />

              <input
                type="number"
                placeholder="Quantity *"
                value={newProduct.quantity}
                onChange={(e) => setNewProduct({ ...newProduct, quantity: parseInt(e.target.value) || 1 })}
                min="1"
                className="px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />

              <input
                type="number"
                placeholder="MRP"
                value={newProduct.mrp}
                onChange={(e) => setNewProduct({ ...newProduct, mrp: parseFloat(e.target.value) || 0 })}
                min="0"
                step="0.01"
                className="px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />

              <label className="flex items-center px-3 py-2 border border-slate-200 rounded-lg bg-white">
                <input
                  type="checkbox"
                  checked={newProduct.isRgb}
                  onChange={(e) => setNewProduct({ ...newProduct, isRgb: e.target.checked })}
                  className="w-4 h-4 text-indigo-600 rounded"
                />
                <span className="ml-2 text-sm">RGB Item</span>
              </label>

              <button
                onClick={handleAddManualProduct}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-sm hover:bg-indigo-700"
              >
                + Add Product
              </button>
            </div>

            {/* Products List */}
            {manualProducts.length > 0 && (
              <div className="space-y-2 mb-6">
                <h4 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Products to Assign ({manualProducts.length})</h4>
                {manualProducts.map(product => (
                  <div key={product.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:bg-indigo-50/40">
                    <div>
                      <div className="font-medium">{product.productName}</div>
                      <div className="text-sm text-slate-500">
                        {product.partyName} ({product.partyType}) • Qty: {product.quantity} • MRP: ₹{product.mrp}
                        {product.isRgb && <span className="ml-2 text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded">RGB</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveManualProduct(product.id)}
                      className="text-red-600 hover:text-red-700 font-medium"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <Button
              onClick={handleAssignManualProducts}
              disabled={loading || !selectedDriverId || manualProducts.length === 0}
              className="w-full"
            >
              {loading ? 'Assigning...' : `Assign ${manualProducts.length} Manual Product(s)`}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
