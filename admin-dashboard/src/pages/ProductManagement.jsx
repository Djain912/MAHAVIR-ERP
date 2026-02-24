/**
 * Product Management Page
 * Full CRUD for managing Coca-Cola products with complete schema
 */

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Modal from '../components/Modal';
import { FaPlus, FaEdit, FaTrash, FaBoxes, FaRupeeSign, FaCheckCircle, FaTimesCircle, FaSync } from 'react-icons/fa';
import * as productService from '../services/productService';

// Helper function to format quantity in boxes.pieces format
// The database already stores values in boxes.pieces format (e.g., 994.18 = 994 boxes + 18 pieces)
// So we just need to format it properly for display
const formatQuantityBoxesPieces = (quantity, packSizeStr) => {
  if (!quantity || quantity === 0) return '0.00';
  
  // The quantity is already in boxes.pieces format (e.g., 994.18 = 994 boxes + 18 pieces)
  // Just format it to ensure 2 decimal places
  const boxes = Math.floor(quantity);
  const pieces = Math.round((quantity - boxes) * 100); // Get the pieces part (e.g., 0.18 * 100 = 18)
  
  return `${boxes}.${pieces.toString().padStart(2, '0')}`;
};

const ProductManagement = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterBrand, setFilterBrand] = useState('');
  const [filterType, setFilterType] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [formData, setFormData] = useState({
    code: '',
    brandName: '',
    brandFullName: '',
    ml: '',
    type: '',
    brand: '',
    mrp: '',
    packSize: '',
    gstRate: '',
    hsnCode: ''
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    loadProducts();
  }, [showInactive]);

  const loadProducts = async () => {
    try {
      setLoading(true);
      console.log('📦 Loading products...');
      const data = await productService.getAllProducts(!showInactive);
      console.log('📦 Products data received:', data);
      
      // Handle nested response structure
      const productsArray = data?.data || data;
      console.log('📦 Extracted products array:', productsArray);
      
      setProducts(Array.isArray(productsArray) ? productsArray : []);
      // toast.success(`Loaded ${Array.isArray(productsArray) ? productsArray.length : 0} products`);
    } catch (error) {
      toast.error('Failed to load products');
      console.error('❌ Error loading products:', error);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  // Handle refresh - clear cache and reload fresh data
  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await productService.refreshCache();
      toast.success('Cache cleared! Loading fresh data...');
      await loadProducts();
    } catch (error) {
      toast.error('Failed to refresh cache');
      console.error('❌ Error refreshing cache:', error);
    } finally {
      setRefreshing(false);
    }
  };

  // Get unique brands and types for filters
  const brands = [...new Set(products.map(p => p.brand).filter(Boolean))].sort();
  const types = [...new Set(products.map(p => p.type).filter(Boolean))].sort();

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.code.trim()) {
      newErrors.code = 'Product code is required';
    }
    
    if (!formData.brandFullName.trim()) {
      newErrors.brandFullName = 'Full brand name is required';
    }
    
    if (!formData.mrp) {
      newErrors.mrp = 'MRP is required';
    } else if (isNaN(formData.mrp) || parseFloat(formData.mrp) < 0) {
      newErrors.mrp = 'MRP must be a positive number';
    }
    
    if (!formData.packSize) {
      newErrors.packSize = 'Pack size is required';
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
      const productData = {
        code: formData.code.trim().toUpperCase(),
        brandName: formData.brandName.trim(),
        brandFullName: formData.brandFullName.trim(),
        ml: formData.ml.trim(),
        type: formData.type.trim(),
        brand: formData.brand.trim(),
        mrp: parseFloat(formData.mrp),
        packSize: formData.packSize ? parseInt(formData.packSize) : undefined,
        gstRate: formData.gstRate ? parseFloat(formData.gstRate) : undefined,
        hsnCode: formData.hsnCode ? formData.hsnCode.trim() : undefined
      };
      
      if (editingProduct) {
        await productService.updateProduct(editingProduct._id, productData);
        toast.success('Product updated successfully!');
      } else {
        await productService.createProduct(productData);
        toast.success('Product created successfully!');
      }
      
      setShowModal(false);
      resetForm();
      loadProducts();
    } catch (error) {
      toast.error(error.message || 'Operation failed');
      console.error('Error saving product:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData({
      code: product.code || '',
      brandName: product.brandName || '',
      brandFullName: product.brandFullName || '',
      ml: product.ml || '',
      type: product.type || '',
      brand: product.brand || '',
      mrp: product.mrp?.toString() || '',
      packSize: product.packSize?.toString() || '',
      gstRate: product.gstRate?.toString() || '',
      hsnCode: product.hsnCode || ''
    });
    setShowModal(true);
  };

  const handleDelete = async () => {
    if (!deletingProduct) return;
    
    setLoading(true);
    try {
      await productService.deleteProduct(deletingProduct._id);
      toast.success('Product deleted successfully!');
      setShowDeleteModal(false);
      setDeletingProduct(null);
      loadProducts();
    } catch (error) {
      toast.error('Failed to delete product');
      console.error('Error deleting product:', error);
    } finally {
      setLoading(false);
    }
  };

  const openDeleteModal = (product) => {
    setDeletingProduct(product);
    setShowDeleteModal(true);
  };

  const handleToggleActive = async (product) => {
    try {
      await productService.updateProduct(product._id, { active: !product.active });
      toast.success(`Product ${product.active ? 'deactivated' : 'activated'} successfully!`);
      loadProducts();
    } catch (error) {
      toast.error('Failed to update product status');
      console.error('Error toggling product status:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      code: '',
      brandName: '',
      brandFullName: '',
      ml: '',
      type: '',
      brand: '',
      mrp: '',
      packSize: '',
      gstRate: '',
      hsnCode: ''
    });
    setEditingProduct(null);
    setErrors({});
  };

  const filteredProducts = products.filter(product => {
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch = !searchTerm || 
      product.brandFullName?.toLowerCase().includes(searchLower) ||
      product.code?.toLowerCase().includes(searchLower) ||
      product.brandName?.toLowerCase().includes(searchLower) ||
      product.brand?.toLowerCase().includes(searchLower);
    
    const matchesBrand = !filterBrand || product.brand === filterBrand;
    const matchesType = !filterType || product.type === filterType;
    const matchesActive = showInactive || product.active !== false;
    
    return matchesSearch && matchesBrand && matchesType && matchesActive;
  });

  // Parse mrp from string format e.g. "RS. 30" or numeric
  const parseMrp = (mrp) => {
    if (typeof mrp === 'number') return mrp;
    if (typeof mrp === 'string') return parseFloat(mrp.replace(/[^\d.]/g, '')) || 0;
    return 0;
  };

  const stats = [
    {
      label: 'Total Products',
      count: products.length,
      icon: FaBoxes,
      bgColor: 'bg-slate-100',
      textColor: 'text-slate-600'
    },
    {
      label: 'Active Products',
      count: products.filter(p => p.active !== false).length,
      icon: FaCheckCircle,
      bgColor: 'bg-emerald-100',
      textColor: 'text-emerald-600'
    },
    {
      label: 'Brands',
      count: brands.length,
      icon: FaBoxes,
      bgColor: 'bg-purple-100',
      textColor: 'text-purple-600'
    },
    {
      label: 'Avg MRP',
      count: products.length > 0 
        ? `₹${(products.reduce((sum, p) => sum + parseMrp(p.mrp), 0) / products.length).toFixed(2)}`
        : '₹0',
      icon: FaRupeeSign,
      bgColor: 'bg-emerald-100',
      textColor: 'text-emerald-600'
    },
    {
      label: 'Total Stock Qty',
      count: products.length > 0 
        ? formatQuantityBoxesPieces(
            products.reduce((sum, p) => sum + (p.availableQuantity || 0), 0),
            '24'
          )
        : '0.00',
      icon: FaBoxes,
      bgColor: 'bg-blue-100',
      textColor: 'text-blue-600'
    },
    {
      label: 'Total Stock Value',
      count: products.length > 0 
        ? `₹${products.reduce((sum, p) => sum + ((p.availableQuantity || 0) * (p.purchaseRate || 0)), 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
        : '₹0',
      icon: FaRupeeSign,
      bgColor: 'bg-amber-100',
      textColor: 'text-amber-600'
    }
  ];

  return (
    <div className="min-h-screen bg-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">📦</span>
          PRODUCT MANAGEMENT
        </h1>
        <div className="flex gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className={`px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded hover:bg-emerald-700 transition-colors flex items-center gap-1 ${refreshing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <FaSync className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            onClick={() => {
              resetForm();
              setShowModal(true);
            }}
            className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 transition-colors"
          >
            + Add New Product
          </button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-3">
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Total Products</div>
          <div className="text-xl font-bold text-blue-900">{stats[0].count}</div>
        </div>
        {/* <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
          <div className="text-xs text-emerald-700 font-bold mb-1">Active</div>
          <div className="text-xl font-bold text-emerald-900">{stats[1].count}</div>
        </div> */}
        <div className="bg-gray-50 border border-gray-400 rounded p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Brands</div>
          <div className="text-xl font-bold text-gray-900">{stats[2].count}</div>
        </div>
        {/* <div className="bg-amber-50 border border-amber-300 rounded p-3">
          <div className="text-xs text-amber-700 font-bold mb-1">Avg MRP</div>
          <div className="text-xl font-bold text-amber-900">{stats[3].count}</div>
        </div> */}
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Total Stock Qty</div>
          <div className="text-lg font-bold text-blue-900">{stats[4].count}</div>
          <div className="text-[10px] text-blue-600 font-medium">boxes.pcs</div>
        </div>
        <div className="bg-amber-50 border border-amber-300 rounded p-3">
          <div className="text-xs text-amber-700 font-bold mb-1">Stock Value</div>
          <div className="text-lg font-bold text-amber-900">{stats[5].count}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 border border-gray-300 rounded p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Search</label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by code, name, brand..."
              className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Brand</label>
            <select
              value={filterBrand}
              onChange={(e) => setFilterBrand(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 bg-white"
            >
              <option value="">All Brands</option>
              {brands.map(brand => (
                <option key={brand} value={brand}>{brand}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Type</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 bg-white"
            >
              <option value="">All Types</option>
              {types.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1 invisible">Action</label>
            <label className="flex items-center cursor-pointer px-3 py-2 border border-gray-300 rounded bg-white">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                className="mr-2 h-3 w-3 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <span className="text-xs text-gray-700">Show Inactive</span>
            </label>
          </div>
        </div>
        <div className="mt-2 text-xs text-gray-600">
          Showing {filteredProducts.length} of {products.length} products
        </div>
      </div>

      {/* Products Table */}
      <div className="border border-gray-300 rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-blue-50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Code
                </th>
                {/* <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Brand Name
                </th> */}
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Full Name
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  ML
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Type
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Brand
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Purchase Rate
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  MRP
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Pack Size
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  GST %
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  HSN Code
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Available Qty
                </th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan="13" className="px-3 py-4 text-center text-gray-600 text-xs">
                    Loading products...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan="13" className="px-3 py-4 text-center text-gray-600 text-xs">
                    No products found
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => (
                  <tr key={product._id} className="hover:bg-blue-50 transition-colors">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs font-bold text-gray-900">{product.code || '-'}</div>
                    </td>
                    {/* <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs text-gray-900">{product.brandName}</div>
                    </td> */}
                    <td className="px-3 py-2 text-xs text-gray-900 max-w-md">
                      {product.brandFullName}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs text-gray-900">{product.ml}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs text-gray-900">{product.type}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs text-gray-900">{product.brand}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs font-bold text-indigo-700">
                        {product.purchaseRate != null ? `₹${product.purchaseRate}` : '-'}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center text-xs font-bold text-gray-900">
                        ₹{product.mrp}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs text-gray-900">{product.packSize}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs text-gray-900">{product.gstRate ? `${product.gstRate}%` : '-'}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-xs text-gray-900">{product.hsnCode || '-'}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className={`text-xs font-bold ${
                        product.availableQuantity === 0 ? 'text-rose-600' : 
                        product.availableQuantity < 100 ? 'text-amber-600' : 
                        'text-emerald-600'
                      }`}>
                        {formatQuantityBoxesPieces(product.availableQuantity, product.packSize)}
                        <span className="text-[10px] font-normal text-gray-500 ml-1">(boxes.pcs)</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-xs">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEdit(product)}
                          className="text-gray-600 hover:text-gray-900"
                          title="Edit product"
                        >
                          <FaEdit />
                        </button>
                        <button
                          onClick={() => openDeleteModal(product)}
                          className="text-rose-600 hover:text-rose-800"
                          title="Delete product"
                        >
                          <FaTrash />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Product Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          resetForm();
        }}
        title={editingProduct ? 'Edit Product' : 'Add New Product'}
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Row 1: Code and Brand Full Name */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="Product Code *"
              type="text"
              name="code"
              value={formData.code}
              onChange={handleInputChange}
              error={errors.code}
              placeholder="e.g., KOC200"
            />
            
            <div className="md:col-span-2">
              <Input
                label="Brand Full Name *"
                type="text"
                name="brandFullName"
                value={formData.brandFullName}
                onChange={handleInputChange}
                error={errors.brandFullName}
                placeholder="e.g., 200ML RGB Coca Cola RS. 10 (Pack of 24)"
              />
            </div>
          </div>

          {/* Row 2: Brand details */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Input
              label="Brand Name"
              type="text"
              name="brandName"
              value={formData.brandName}
              onChange={handleInputChange}
              placeholder="e.g., Coca Cola"
            />
            
            <Input
              label="Brand"
              type="text"
              name="brand"
              value={formData.brand}
              onChange={handleInputChange}
              placeholder="e.g., Coca Cola"
            />
            
            <Input
              label="ML"
              type="text"
              name="ml"
              value={formData.ml}
              onChange={handleInputChange}
              placeholder="e.g., 200ml"
            />
            
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Type</label>
              <select
                name="type"
                value={formData.type}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 bg-white"
              >
                <option value="">Select Type</option>
                <option value="RGB">RGB (Returnable Glass Bottle)</option>
                <option value="PET">PET (Plastic Bottle)</option>
                <option value="CAN">CAN</option>
                <option value="TETRA">TETRA</option>
              </select>
            </div>
          </div>

          {/* Row 3: Pricing and Pack */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Input
              label="MRP (₹) *"
              type="number"
              name="mrp"
              value={formData.mrp}
              onChange={handleInputChange}
              error={errors.mrp}
              placeholder="Enter MRP"
              step="0.01"
              min="0"
            />
            
            <Input
              label="Pack Size *"
              type="number"
              name="packSize"
              value={formData.packSize}
              onChange={handleInputChange}
              error={errors.packSize}
              placeholder="e.g., 24"
              min="1"
            />
            
            <Input
              label="GST Rate (%)"
              type="number"
              name="gstRate"
              value={formData.gstRate}
              onChange={handleInputChange}
              placeholder="e.g., 18"
              step="0.01"
              min="0"
              max="100"
            />
            
            <Input
              label="HSN Code"
              type="text"
              name="hsnCode"
              value={formData.hsnCode}
              onChange={handleInputChange}
              placeholder="e.g., 22021010"
              maxLength="20"
            />
          </div>
          
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowModal(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={loading}
            >
              {loading ? 'Saving...' : (editingProduct ? 'Update Product' : 'Create Product')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setDeletingProduct(null);
        }}
        title="Confirm Delete"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-slate-600">Are you sure you want to delete this product?</p>
          {deletingProduct && (
            <p className="text-slate-800 font-medium">{deletingProduct.brandFullName}</p>
          )}
          <div className="flex justify-end gap-3 mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowDeleteModal(false);
                setDeletingProduct(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleDelete}
              disabled={loading}
            >
              {loading ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default ProductManagement;
