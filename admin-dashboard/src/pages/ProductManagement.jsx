/**
 * Product Management Page
 * Full CRUD for managing Coca-Cola products with complete schema
 */

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import * as XLSX from 'xlsx';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Modal from '../components/Modal';
import { FaPlus, FaEdit, FaTrash, FaBoxes, FaRupeeSign, FaCheckCircle, FaTimesCircle, FaSync, FaFileExcel } from 'react-icons/fa';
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
    // Identifiers
    code: '',
    name: '',
    size: '',
    // Brand hierarchy
    headBrand: '',
    brandName: '',
    brand: '',
    brandFullName: '',
    // Product details
    ml: '',
    type: '',
    // Pricing
    mrp: '',
    packSize: '',
    purchaseRate: '',
    pricePerUnit: '',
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
    
    // mrp is stored as a string in DB (e.g. "RS. 35", "RS. 35 (Pack of 24)", or just "40")
    // Accept any non-empty value
    if (!formData.mrp && formData.mrp !== 0) {
      newErrors.mrp = 'MRP is required';
    }
    // packSize is optional – some products store "(Pack of 24)", some "24", some nothing
    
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
        // Identifiers
        code: formData.code.trim().toUpperCase(),
        name: formData.name.trim() || undefined,
        size: formData.size.trim() || undefined,
        // Brand hierarchy
        headBrand: formData.headBrand.trim() || undefined,
        brandName: formData.brandName.trim() || undefined,
        brand: formData.brand.trim() || undefined,
        brandFullName: formData.brandFullName.trim(),
        // Product details
        ml: formData.ml.trim() || undefined,
        type: formData.type.trim() || undefined,
        // Pricing (mrp stored as String in DB)
        mrp: formData.mrp || undefined,
        packSize: formData.packSize ? formData.packSize.trim() : undefined,
        purchaseRate: formData.purchaseRate !== '' ? parseFloat(formData.purchaseRate) : undefined,
        pricePerUnit: formData.pricePerUnit !== '' ? parseFloat(formData.pricePerUnit) : undefined,
        gstRate: formData.gstRate !== '' ? parseFloat(formData.gstRate) : undefined,
        hsnCode: formData.hsnCode.trim() || undefined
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
      // Identifiers
      code: product.code || '',
      name: product.name || '',
      size: product.size || '',
      // Brand hierarchy
      headBrand: product.headBrand || '',
      brandName: product.brandName || '',
      brand: product.brand || '',
      brandFullName: product.brandFullName || '',
      // Product details
      ml: product.ml || '',
      type: product.type || '',
      // Pricing
      mrp: product.mrp?.toString() || '',
      packSize: product.packSize?.toString() || '',
      purchaseRate: product.purchaseRate?.toString() || '',
      pricePerUnit: product.pricePerUnit?.toString() || '',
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
      name: '',
      size: '',
      headBrand: '',
      brandName: '',
      brand: '',
      brandFullName: '',
      ml: '',
      type: '',
      mrp: 'RS. ',              // pre-fill so user just types the number after
      packSize: '(Pack of 24)', // pre-fill in DB format
      purchaseRate: '',
      pricePerUnit: '',
      gstRate: '',
      hsnCode: ''
    });
    setEditingProduct(null);
    setErrors({});
  };

  // ── Excel Export ──────────────────────────────────────────────
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // ── Sheet 1: Stock Report ─────────────────────────────────────
      const reportDate = new Date().toLocaleDateString('en-IN', {
        day: '2-digit', month: '2-digit', year: 'numeric'
      });

      // Header rows
      const headerRows = [
        ['MAHAVIR ERP — PRODUCT STOCK REPORT'],
        [`Generated: ${reportDate}   |   Filters: Brand=${filterBrand||'All'}, Type=${filterType||'All'}, Search=${searchTerm||'None'}`],
        [], // blank
        [
          '#', 'Code', 'Full Name', 'Brand', 'Head Brand', 'Brand Name',
          'ML', 'Type', 'Pack Size', 'HSN Code',
          'Purchase Rate (₹)', 'MRP', 'GST %',
          'Available Qty (Boxes.Pcs)', 'Stock Value (₹)'
        ]
      ];

      // Data rows
      const dataRows = filteredProducts.map((p, i) => {
        const qty  = p.availableQuantity || 0;
        const rate = p.purchaseRate     || 0;
        const stockValue = +(qty * rate).toFixed(2);
        const qtyFormatted = formatQuantityBoxesPieces(qty, p.packSize);
        return [
          i + 1,
          p.code           || '',
          p.brandFullName  || '',
          p.brand          || '',
          p.headBrand      || '',
          p.brandName      || '',
          p.ml             || '',
          p.type           || '',
          p.packSize       || '',
          p.hsnCode        || '',
          rate,
          p.mrp != null ? String(p.mrp) : '',
          p.gstRate        || '',
          qtyFormatted,
          stockValue
        ];
      });

      // Totals
      const totalValue = filteredProducts.reduce((s, p) =>
        s + ((p.availableQuantity || 0) * (p.purchaseRate || 0)), 0);
      const totalQty = filteredProducts.reduce((s, p) => s + (p.availableQuantity || 0), 0);

      const summaryRows = [
        [],
        ['', '', '', '', '', '', '', '', '', '', '', '', 'TOTAL ITEMS', filteredProducts.length, ''],
        ['', '', '', '', '', '', '', '', '', '', '', '', 'TOTAL STOCK QTY', formatQuantityBoxesPieces(totalQty, '24'), ''],
        ['', '', '', '', '', '', '', '', '', '', '', '', 'TOTAL STOCK VALUE (₹)', '', +totalValue.toFixed(2)],
      ];

      const allRows = [...headerRows, ...dataRows, ...summaryRows];
      const ws = XLSX.utils.aoa_to_sheet(allRows);

      // Column widths
      ws['!cols'] = [
        { wch: 4 }, { wch: 10 }, { wch: 40 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
        { wch: 8 }, { wch: 10 }, { wch: 14 }, { wch: 10 },
        { wch: 18 }, { wch: 16 }, { wch: 8 },
        { wch: 22 }, { wch: 18 }
      ];

      // Merge title row across all columns
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 14 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 14 } },
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Stock Report');

      // ── Sheet 2: Summary by Brand ────────────────────────────────
      const brandMap = {};
      filteredProducts.forEach(p => {
        const b = p.brand || 'Unknown';
        if (!brandMap[b]) brandMap[b] = { count: 0, qty: 0, value: 0 };
        brandMap[b].count++;
        brandMap[b].qty   += (p.availableQuantity || 0);
        brandMap[b].value += (p.availableQuantity || 0) * (p.purchaseRate || 0);
      });
      const summarySheet = [
        ['Brand', 'Products', 'Total Qty (Boxes.Pcs)', 'Total Value (₹)'],
        ...Object.entries(brandMap).sort((a,b) => b[1].value - a[1].value).map(([brand, d]) => [
          brand, d.count, formatQuantityBoxesPieces(d.qty, '24'), +d.value.toFixed(2)
        ]),
        [],
        ['TOTAL', filteredProducts.length, formatQuantityBoxesPieces(totalQty, '24'), +totalValue.toFixed(2)]
      ];
      const ws2 = XLSX.utils.aoa_to_sheet(summarySheet);
      ws2['!cols'] = [{ wch: 20 }, { wch: 12 }, { wch: 22 }, { wch: 18 }];
      XLSX.utils.book_append_sheet(wb, ws2, 'Brand Summary');

      // Download
      const fileName = `Stock_Report_${reportDate.replace(/\//g, '-')}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`📥 Exported ${filteredProducts.length} products to ${fileName}`);
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Failed to export Excel');
    }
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
            onClick={handleExportExcel}
            className="px-3 py-1.5 bg-green-700 text-white text-xs font-bold rounded hover:bg-green-800 transition-colors flex items-center gap-1"
          >
            <FaFileExcel />
            Export Excel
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
                        {/* mrp may already contain "RS. 35" so don't add ₹ prefix */}
                        {product.mrp != null ? String(product.mrp) : '-'}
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

          {/* ── Section 1: Identifiers ── */}
          <div className="border-b border-gray-200 pb-1 mb-1">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wide">Identifiers</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Input
              label="Product Code *"
              type="text"
              name="code"
              value={formData.code}
              onChange={handleInputChange}
              error={errors.code}
              placeholder="e.g., KOC200"
            />
            <Input
              label="Name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              placeholder="e.g., Coca Cola"
            />
            <Input
              label="Size"
              type="text"
              name="size"
              value={formData.size}
              onChange={handleInputChange}
              placeholder="e.g., 200ml"
            />
            <div className="md:col-span-1" />
          </div>

          {/* ── Section 2: Brand ── */}
          <div className="border-b border-gray-200 pb-1 mb-1">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wide">Brand Details</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-3">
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
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Input
              label="Head Brand"
              type="text"
              name="headBrand"
              value={formData.headBrand}
              onChange={handleInputChange}
              placeholder="e.g., Coca Cola"
            />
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
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
            <div className="md:col-span-3" />
          </div>

          {/* ── Section 3: Pricing ── */}
          <div className="border-b border-gray-200 pb-1 mb-1">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wide">Pricing &amp; Pack</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Input
              label="MRP *"
              type="text"
              name="mrp"
              value={formData.mrp}
              onChange={handleInputChange}
              error={errors.mrp}
              placeholder="e.g., RS. 35"
            />
            <Input
              label="Pack Size"
              type="text"
              name="packSize"
              value={formData.packSize}
              onChange={handleInputChange}
              placeholder="e.g., 24 or (Pack of 24)"
            />
            <Input
              label="Purchase Rate (₹)"
              type="number"
              name="purchaseRate"
              value={formData.purchaseRate}
              onChange={handleInputChange}
              placeholder="e.g., 220"
              step="0.01"
              min="0"
            />
            <Input
              label="Price Per Unit (₹)"
              type="number"
              name="pricePerUnit"
              value={formData.pricePerUnit}
              onChange={handleInputChange}
              placeholder="e.g., 10"
              step="0.01"
              min="0"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
            <div className="md:col-span-2" />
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
