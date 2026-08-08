/**
 * Customer Pricing Management Page
 * Manage custom product rates for wholesaler customers
 * Each customer can have different rates per product
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'react-toastify';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Loading from '../components/Loading';
import { FaRupeeSign, FaSearch, FaEdit, FaSave, FaTimes, FaUndo, FaUser, FaBox, FaCheckCircle } from 'react-icons/fa';
import api from '../services/api';

const CustomerPricing = () => {
  // ── State ───────────────────────────────────────
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [editedPrices, setEditedPrices] = useState({}); // { productId: newRate }
  const [filter, setFilter] = useState('all'); // 'all' | 'custom' | 'default'
  const customerRequestRef = useRef(0);
  const productRequestRef = useRef(0);

  // ── Load customers ──────────────────────────────
  const loadCustomers = useCallback(async () => {
    const requestId = ++customerRequestRef.current;
    try {
      setLoading(true);
      const res = await api.get('/customer-pricing/customers', {
        params: { search: customerSearch }
      });
      if (requestId !== customerRequestRef.current) return;
      setCustomers(res.data?.data || []);
    } catch (error) {
      if (requestId !== customerRequestRef.current) return;
      toast.error('Failed to load customers');
      console.error(error);
    } finally {
      if (requestId === customerRequestRef.current) {
        setLoading(false);
      }
    }
  }, [customerSearch]);

  useEffect(() => {
    const timer = setTimeout(loadCustomers, 300);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  // ── Load products for selected customer ─────────
  const loadCustomerProducts = useCallback(async () => {
    if (!selectedCustomer) return;
    const requestId = ++productRequestRef.current;
    try {
      setProductsLoading(true);
      const res = await api.get(`/customer-pricing/customers/${selectedCustomer._id}/products`, {
        params: { search: productSearch }
      });
      if (requestId !== productRequestRef.current) return;
      setProducts(res.data?.data || []);
      setEditedPrices({});
    } catch (error) {
      if (requestId !== productRequestRef.current) return;
      toast.error('Failed to load product pricing');
      console.error(error);
    } finally {
      if (requestId === productRequestRef.current) {
        setProductsLoading(false);
      }
    }
  }, [selectedCustomer, productSearch]);

  useEffect(() => {
    if (selectedCustomer) {
      const timer = setTimeout(loadCustomerProducts, 300);
      return () => clearTimeout(timer);
    }
    productRequestRef.current += 1;
    setProducts([]);
    return undefined;
  }, [selectedCustomer, loadCustomerProducts]);

  // ── Handle price change ──────────────────────────
  const handlePriceChange = (productId, value) => {
    setEditedPrices(prev => ({
      ...prev,
      [productId]: value === '' ? '' : value
    }));
  };

  // ── Save all edited prices ──────────────────────
  const handleSaveAll = async () => {
    const pricesToSave = Object.entries(editedPrices)
      .filter(([_, val]) => val !== '' && val !== undefined)
      .map(([productId, customRate]) => ({
        productId,
        customRate: Number(customRate)
      }));

    if (pricesToSave.length === 0) {
      toast.info('No prices changed');
      return;
    }

    // Validate
    const invalid = pricesToSave.find(p => isNaN(p.customRate) || p.customRate < 0);
    if (invalid) {
      toast.error('All rates must be valid positive numbers');
      return;
    }

    try {
      setSaving(true);
      await api.post('/customer-pricing/bulk-set', {
        customerId: selectedCustomer._id,
        prices: pricesToSave
      });
      toast.success(`Saved ${pricesToSave.length} price(s) for ${selectedCustomer.name}`);
      setEditedPrices({});
      loadCustomerProducts();
      loadCustomers(); // refresh counts
    } catch (error) {
      toast.error('Failed to save prices');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  // ── Remove custom price ─────────────────────────
  const handleRemoveCustomPrice = async (product) => {
    if (!product.pricingId) return;
    if (!window.confirm(`Remove custom rate for ${product.productName || product.brandFullName}?\nWill revert to default rate ₹${product.defaultRate}`)) return;

    try {
      await api.delete(`/customer-pricing/${product.pricingId}`);
      toast.success('Custom price removed');
      loadCustomerProducts();
      loadCustomers();
    } catch (error) {
      toast.error('Failed to remove price');
    }
  };

  // ── Filter products ─────────────────────────────
  const filteredProducts = products.filter(p => {
    if (filter === 'custom') return p.hasCustomPrice;
    if (filter === 'default') return !p.hasCustomPrice;
    return true;
  });

  const hasUnsavedChanges = Object.keys(editedPrices).length > 0;
  const customCount = products.filter(p => p.hasCustomPrice).length;

  // ── Render ──────────────────────────────────────
  return (
    <div style={{ padding: '20px', maxWidth: '1400px', margin: '0 auto', background: '#f8fafc', minHeight: '100vh' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid #e2e8f0' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#1e293b', margin: 0 }}>
            <span style={{ color: '#4f46e5', marginRight: '6px' }}>■</span>
            Customer Pricing
          </h1>
          <p style={{ color: '#64748b', fontSize: '14px', marginTop: '4px' }}>
            Set custom product rates for each wholesaler
          </p>
        </div>
        {hasUnsavedChanges && (
          <div style={{ display: 'flex', gap: '10px' }}>
            <Button onClick={() => setEditedPrices({})} style={{ background: '#64748b' }}>
              <FaTimes /> Discard
            </Button>
            <Button onClick={handleSaveAll} disabled={saving} style={{ background: '#4f46e5', borderRadius: '8px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
              <FaSave /> {saving ? 'Saving...' : `Save ${Object.keys(editedPrices).length} Change(s)`}
            </Button>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '350px 1fr', gap: '20px', alignItems: 'start' }}>
        {/* Left: Customer List */}
        <Card style={{ padding: '0', maxHeight: 'calc(100vh - 140px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '16px', borderBottom: '1px solid #e2e8f0' }}>
            <div style={{ position: 'relative' }}>
              <FaSearch style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search customers..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px 10px 36px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  fontSize: '14px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '8px' }}>
              {customers.length} wholesaler(s)
            </div>
          </div>

          <div style={{ overflow: 'auto', flex: 1 }}>
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center' }}>
                <Loading />
              </div>
            ) : customers.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                No wholesalers found
              </div>
            ) : (
              customers.map(customer => (
                <div
                  key={customer._id}
                  onClick={() => {
                    if (hasUnsavedChanges) {
                      if (!window.confirm('You have unsaved changes. Discard?')) return;
                    }
                    setSelectedCustomer(customer);
                    setProductSearch('');
                    setFilter('all');
                    setEditedPrices({});
                  }}
                  style={{
                    padding: '14px 16px',
                    cursor: 'pointer',
                    borderBottom: '1px solid #f1f5f9',
                    background: selectedCustomer?._id === customer._id ? '#eef2ff' : 'white',
                    borderLeft: selectedCustomer?._id === customer._id ? '3px solid #4f46e5' : '3px solid transparent',
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={(e) => {
                    if (selectedCustomer?._id !== customer._id) e.currentTarget.style.background = '#fafafa';
                  }}
                  onMouseLeave={(e) => {
                    if (selectedCustomer?._id !== customer._id) e.currentTarget.style.background = 'white';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: '600', fontSize: '14px', color: '#1e293b' }}>
                        {customer.name}
                      </div>
                      {customer.businessName && (
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                          {customer.businessName}
                        </div>
                      )}
                      <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
                        {customer.phone} {customer.city && `• ${customer.city}`}
                      </div>
                    </div>
                    {customer.customPriceCount > 0 && (
                      <span style={{
                        background: '#eef2ff',
                        color: '#4f46e5',
                        fontSize: '11px',
                        fontWeight: '600',
                        padding: '4px 8px',
                        borderRadius: '12px',
                        whiteSpace: 'nowrap'
                      }}>
                        {customer.customPriceCount} custom
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Right: Product Pricing */}
        <Card style={{ padding: '0', maxHeight: 'calc(100vh - 140px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {!selectedCustomer ? (
            <div style={{ 
              padding: '80px 40px', 
              textAlign: 'center', 
              color: '#94a3b8',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px'
            }}>
              <FaUser size={48} />
              <div style={{ fontSize: '18px', fontWeight: '500' }}>Select a Customer</div>
              <div style={{ fontSize: '14px' }}>Choose a wholesaler from the left to manage their rates</div>
            </div>
          ) : (
            <>
              {/* Customer Header */}
              <div style={{ 
                padding: '16px 20px', 
                borderBottom: '1px solid #e2e8f0',
                background: '#fafbfc'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#1e293b', margin: 0 }}>
                      {selectedCustomer.name}
                    </h2>
                    <span style={{ fontSize: '13px', color: '#64748b' }}>
                      {selectedCustomer.phone} {selectedCustomer.businessName && `• ${selectedCustomer.businessName}`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ 
                      fontSize: '12px', color: '#4f46e5', fontWeight: '600',
                      background: '#eef2ff', padding: '4px 10px', borderRadius: '12px'
                    }}>
                      {customCount} custom rate(s)
                    </span>
                  </div>
                </div>

                {/* Search & Filters */}
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
                    <FaSearch style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                      type="text"
                      placeholder="Search products..."
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 12px 8px 36px',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        fontSize: '13px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {['all', 'custom', 'default'].map(f => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        style={{
                          padding: '6px 14px',
                          fontSize: '12px',
                          fontWeight: '500',
                          borderRadius: '6px',
                          border: filter === f ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                          background: filter === f ? '#eef2ff' : 'white',
                          color: filter === f ? '#4f46e5' : '#64748b',
                          cursor: 'pointer'
                        }}
                      >
                        {f === 'all' ? `All (${products.length})` : f === 'custom' ? `Custom (${customCount})` : `Default (${products.length - customCount})`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Products Table */}
              <div style={{ overflow: 'auto', flex: 1 }}>
                {productsLoading ? (
                  <div style={{ padding: '40px', textAlign: 'center' }}><Loading /></div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: 'linear-gradient(to right, #f8fafc, #f1f5f9)', position: 'sticky', top: 0, zIndex: 2 }}>
                        <th style={thStyle}>#</th>
                        <th style={{ ...thStyle, textAlign: 'left' }}>Product</th>
                        <th style={thStyle}>Code</th>
                        <th style={thStyle}>Pack Size</th>
                        <th style={thStyle}>MRP</th>
                        <th style={thStyle}>Default Rate</th>
                        <th style={{ ...thStyle, background: '#eef2ff', minWidth: '120px' }}>Custom Rate (₹)</th>
                        <th style={thStyle}>Status</th>
                        <th style={thStyle}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                            {filter !== 'all' ? 'No products match this filter' : 'No products found'}
                          </td>
                        </tr>
                      ) : (
                        filteredProducts.map((product, idx) => {
                          const editedValue = editedPrices[product._id];
                          const displayRate = editedValue !== undefined ? editedValue : (product.customRate ?? '');
                          const isEdited = editedValue !== undefined;
                          const hasCustom = product.hasCustomPrice;
                          const effectiveRate = displayRate || product.defaultRate;

                          return (
                            <tr
                              key={product._id}
                              style={{
                                borderBottom: '1px solid #f1f5f9',
                                background: isEdited ? '#fffbeb' : hasCustom ? '#eef2ff' : 'white'
                              }}
                            >
                              <td style={{ ...tdStyle, color: '#94a3b8', textAlign: 'center' }}>{idx + 1}</td>
                              <td style={{ ...tdStyle, fontWeight: '500', color: '#1e293b', maxWidth: '250px' }}>
                                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {product.brandFullName || product.name}
                                </div>
                                {product.size && (
                                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>{product.size} {product.ml && `• ${product.ml}`}</div>
                                )}
                              </td>
                              <td style={{ ...tdStyle, textAlign: 'center', fontFamily: 'monospace', color: '#64748b' }}>
                                {product.code || '-'}
                              </td>
                              <td style={{ ...tdStyle, textAlign: 'center' }}>{product.packSize || '-'}</td>
                              <td style={{ ...tdStyle, textAlign: 'center' }}>₹{product.mrp || '-'}</td>
                              <td style={{ ...tdStyle, textAlign: 'center', fontWeight: '500' }}>
                                ₹{product.defaultRate?.toFixed(2) || '0.00'}
                              </td>
                              <td style={{ ...tdStyle, textAlign: 'center', background: '#eef2ff' }}>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={displayRate}
                                  onChange={(e) => handlePriceChange(product._id, e.target.value)}
                                  placeholder={product.defaultRate?.toFixed(2) || '0.00'}
                                  style={{
                                    width: '100px',
                                    padding: '6px 8px',
                                    border: isEdited ? '2px solid #f59e0b' : hasCustom ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    textAlign: 'center',
                                    fontWeight: '600',
                                    color: hasCustom || isEdited ? '#4f46e5' : '#64748b',
                                    background: isEdited ? '#fffbeb' : 'white',
                                    outline: 'none'
                                  }}
                                />
                              </td>
                              <td style={{ ...tdStyle, textAlign: 'center' }}>
                                {isEdited ? (
                                  <span style={{ color: '#f59e0b', fontWeight: '600', fontSize: '11px' }}>● Unsaved</span>
                                ) : hasCustom ? (
                                  <span style={{ color: '#4f46e5', fontWeight: '600', fontSize: '11px' }}>
                                    <FaCheckCircle style={{ marginRight: '3px' }} />Custom
                                  </span>
                                ) : (
                                  <span style={{ color: '#94a3b8', fontSize: '11px' }}>Default</span>
                                )}
                              </td>
                              <td style={{ ...tdStyle, textAlign: 'center' }}>
                                {hasCustom && !isEdited && (
                                  <button
                                    onClick={() => handleRemoveCustomPrice(product)}
                                    title="Revert to default rate"
                                    style={{
                                      background: 'none',
                                      border: '1px solid #fecaca',
                                      borderRadius: '4px',
                                      padding: '4px 8px',
                                      cursor: 'pointer',
                                      color: '#ef4444',
                                      fontSize: '11px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                  >
                                    <FaUndo size={10} /> Reset
                                  </button>
                                )}
                                {isEdited && (
                                  <button
                                    onClick={() => {
                                      const newPrices = { ...editedPrices };
                                      delete newPrices[product._id];
                                      setEditedPrices(newPrices);
                                    }}
                                    title="Undo change"
                                    style={{
                                      background: 'none',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: '4px',
                                      padding: '4px 8px',
                                      cursor: 'pointer',
                                      color: '#64748b',
                                      fontSize: '11px'
                                    }}
                                  >
                                    <FaTimes size={10} /> Undo
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Sticky Save Bar */}
              {hasUnsavedChanges && (
                <div style={{
                  padding: '12px 20px',
                  borderTop: '2px solid #4f46e5',
                  background: '#eef2ff',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <span style={{ fontSize: '13px', color: '#4f46e5', fontWeight: '500' }}>
                    {Object.keys(editedPrices).length} unsaved change(s)
                  </span>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      onClick={() => setEditedPrices({})}
                      style={{
                        padding: '8px 16px',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        background: 'white',
                        color: '#64748b',
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontWeight: '500'
                      }}
                    >
                      Discard All
                    </button>
                    <button
                      onClick={handleSaveAll}
                      disabled={saving}
                      style={{
                        padding: '8px 20px',
                        border: 'none',
                        borderRadius: '8px',
                        background: '#4f46e5',
                        color: 'white',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        fontSize: '13px',
                        fontWeight: '600',
                        opacity: saving ? 0.7 : 1
                      }}
                    >
                      {saving ? 'Saving...' : 'Save All Changes'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
};

// ── Styles ─────────────────────────────────────────
const thStyle = {
  padding: '10px 12px',
  fontSize: '11px',
  fontWeight: '600',
  color: '#64748b',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  textAlign: 'center',
  borderBottom: '2px solid #e2e8f0',
  whiteSpace: 'nowrap'
};

const tdStyle = {
  padding: '10px 12px',
  verticalAlign: 'middle'
};

export default CustomerPricing;
