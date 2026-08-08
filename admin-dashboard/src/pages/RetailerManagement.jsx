/**
 * Retailer Management Page
 * Full CRUD for managing retail shops and routes
 */

import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Modal from '../components/Modal';
import { FaPlus, FaEdit, FaTrash, FaStore, FaMapMarkerAlt, FaPhone, FaRoute, FaUserTie } from 'react-icons/fa';
import * as retailerService from '../services/retailerService';

const RetailerManagement = () => {
  const [retailers, setRetailers] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingRetailer, setEditingRetailer] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState('');
  const [managerFilter, setManagerFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    totalRecords: 0,
    hasNext: false,
    hasPrev: false
  });
  const [retailerStats, setRetailerStats] = useState({
    totalRetailers: 0,
    activeRetailers: 0,
    inactiveRetailers: 0,
    managerDistribution: []
  });
  const requestIdRef = useRef(0);
  const [formData, setFormData] = useState({
    name: '',
    managerName: '',
    address: '',
    phone: '',
    route: '',
    isPremium: false
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    loadRoutes();
    loadStats();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    loadRetailers();
  }, [currentPage, debouncedSearch, routeFilter, managerFilter]);

  const loadRetailers = async () => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);
      const result = await retailerService.getAllRetailers({
        page: currentPage,
        limit: 100,
        search: debouncedSearch || undefined,
        route: routeFilter || undefined,
        manager: managerFilter || undefined
      });
      if (requestId !== requestIdRef.current) return;

      const items = Array.isArray(result) ? result : (result?.retailers || []);
      setRetailers(items);
      if (result?.pagination) {
        setPagination(result.pagination);
      } else {
        setPagination({
          currentPage: 1,
          totalPages: 1,
          totalRecords: items.length,
          hasNext: false,
          hasPrev: false
        });
      }
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      toast.error('Failed to load retailers');
      console.error('Error loading retailers:', error);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  };

  const loadRoutes = async () => {
    try {
      const data = await retailerService.getAllRoutes();
      setRoutes(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading routes:', error);
      setRoutes([]);
    }
  };

  const loadStats = async () => {
    try {
      const data = await retailerService.getRetailerStats();
      setRetailerStats(data || {});
    } catch (error) {
      console.error('Error loading retailer stats:', error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.name.trim()) {
      newErrors.name = 'Retailer name is required';
    } else if (formData.name.trim().length < 2) {
      newErrors.name = 'Name must be at least 2 characters';
    }
    
    // Phone is optional, but if provided must be valid
    if (formData.phone && formData.phone.trim() && !/^[0-9]{10}$/.test(formData.phone)) {
      newErrors.phone = 'Phone must be 10 digits';
    }
    
    if (!formData.route.trim()) {
      newErrors.route = 'Route is required';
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
      if (editingRetailer) {
        await retailerService.updateRetailer(editingRetailer._id, formData);
        toast.success('Retailer updated successfully!');
      } else {
        await retailerService.createRetailer(formData);
        toast.success('Retailer created successfully!');
      }
      
      setShowModal(false);
      resetForm();
      await Promise.all([
        loadRetailers(),
        loadRoutes(), // Reload routes in case a new one was added
        loadStats()
      ]);
    } catch (error) {
      toast.error(error.message || 'Operation failed');
      console.error('Error saving retailer:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (retailer) => {
    setEditingRetailer(retailer);
    setFormData({
      name: retailer.name,
      managerName: retailer.managerName || '',
      address: retailer.address || '',
      phone: retailer.phone || '',
      route: retailer.route,
      isPremium: retailer.isPremium || false
    });
    setShowModal(true);
  };

  const handleDelete = async (retailerId) => {
    if (!window.confirm('Are you sure you want to deactivate this retailer?')) {
      return;
    }
    
    try {
      await retailerService.deleteRetailer(retailerId);
      toast.success('Retailer deactivated successfully!');
      await Promise.all([loadRetailers(), loadStats()]);
    } catch (error) {
      toast.error('Failed to deactivate retailer');
      console.error('Error deleting retailer:', error);
    }
  };

  const handleToggleActive = async (retailer) => {
    try {
      await retailerService.updateRetailer(retailer._id, { active: !retailer.active });
      toast.success(`Retailer ${retailer.active ? 'deactivated' : 'activated'} successfully!`);
      await Promise.all([loadRetailers(), loadStats()]);
    } catch (error) {
      toast.error('Failed to update retailer status');
      console.error('Error toggling retailer status:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      managerName: '',
      address: '',
      phone: '',
      route: '',
      isPremium: false
    });
    setEditingRetailer(null);
    setErrors({});
  };

  const managers = (retailerStats.managerDistribution || [])
    .map(item => item.manager)
    .filter(Boolean)
    .sort();

  const stats = [
    {
      label: 'Total Retailers',
      count: retailerStats.totalRetailers || 0,
      icon: FaStore,
      bgColor: 'bg-white border border-slate-200 rounded-lg shadow-sm',
      textColor: 'text-slate-800'
    },
    {
      label: 'Active Retailers',
      count: retailerStats.activeRetailers || 0,
      icon: FaStore,
      bgColor: 'bg-white border border-slate-200 rounded-lg shadow-sm',
      textColor: 'text-slate-800'
    },
    {
      label: 'Total Routes',
      count: routes.length,
      icon: FaRoute,
      bgColor: 'bg-white border border-slate-200 rounded-lg shadow-sm',
      textColor: 'text-slate-800'
    },
    {
      label: 'Inactive Retailers',
      count: retailerStats.inactiveRetailers || 0,
      icon: FaStore,
      bgColor: 'bg-rose-50 border-2 border-rose-600',
      textColor: 'text-rose-700'
    }
  ];

  return (
    <div className="min-h-screen bg-slate-50 p-2 space-y-2">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 p-2 flex justify-between items-center">
        <h1 className="text-sm font-bold text-slate-800 uppercase tracking-wider"><span className="text-indigo-600 mr-1.5">■</span>Retailer Management</h1>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="px-2 py-1 bg-indigo-600 rounded-lg shadow-sm text-[11px] font-bold text-white hover:bg-indigo-700 flex items-center gap-1"
        >
          <FaPlus size={10} /> Add Retailer
        </button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div key={idx} className={`${stat.bgColor} p-2`}>
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <Icon className={`h-4 w-4 ${stat.textColor}`} />
                </div>
                <div className="ml-2">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{stat.label}</p>
                  <p className="text-lg font-bold text-slate-800">{stat.count}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="mb-2">
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2 grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Search</label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, manager, phone..."
              className="w-full px-1.5 py-1 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Filter by Manager</label>
            <select
              value={managerFilter}
              onChange={(e) => {
                setManagerFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-1.5 py-1 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
            >
              <option value="">All Managers</option>
              {managers.map(manager => (
                <option key={manager} value={manager}>{manager}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Filter by Route</label>
            <select
              value={routeFilter}
              onChange={(e) => {
                setRouteFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-1.5 py-1 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
            >
              <option value="">All Routes</option>
              {Array.isArray(routes) && routes.map(route => (
                <option key={route} value={route}>{route}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Retailers Table */}
      <div className="border border-slate-200 rounded-lg shadow-sm bg-white">
        <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-2 py-1">
          <h2 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Retailers List ({pagination.totalRecords || 0})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
              <tr>
                <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Outlet Name
                </th>
                <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Manager
                </th>
                <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Route
                </th>
                <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Phone
                </th>
                <th className="px-2 py-1 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Type
                </th>
                {/* <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Status
                </th> */}
                <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-2 py-4 text-center text-slate-500 text-[11px]">
                    Loading retailers...
                  </td>
                </tr>
              ) : retailers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-2 py-4 text-center text-slate-500 text-[11px]">
                    No retailers found
                  </td>
                </tr>
              ) : (
                retailers.map((retailer, index) => (
                  <tr key={retailer._id} className={`border-b border-slate-200 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'} hover:bg-indigo-50/40`}>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <div className="flex items-center">
                        <FaStore className="h-3 w-3 text-slate-500 mr-1" />
                        <div className="text-[11px] font-bold text-slate-800">{retailer.name}</div>
                      </div>
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <div className="flex items-center">
                        <FaUserTie className="h-3 w-3 text-blue-500 mr-1" />
                        <span className="text-[11px] font-medium text-blue-700">{retailer.managerName || '-'}</span>
                      </div>
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <div className="flex items-center">
                        <FaRoute className="h-3 w-3 text-slate-500 mr-1" />
                        <span className="px-1 text-[10px] font-bold border border-slate-200 rounded">
                          {retailer.route}
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <div className="flex items-center">
                        <FaPhone className="h-3 w-3 text-slate-500 mr-1" />
                        <div className="text-[11px] text-slate-800">{retailer.phone || '-'}</div>
                      </div>
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap text-center">
                      <button
                        onClick={async () => {
                          try {
                            await retailerService.updateRetailer(retailer._id, { isPremium: !retailer.isPremium });
                            await loadRetailers();
                            toast.success(`${retailer.name} marked as ${!retailer.isPremium ? 'Premium' : 'Standard'}`);
                          } catch (err) {
                            toast.error('Failed to update');
                          }
                        }}
                        className={`px-1.5 py-0.5 text-[10px] font-bold rounded border cursor-pointer transition-all ${
                          retailer.isPremium
                            ? 'bg-amber-100 text-amber-800 border-amber-400 hover:bg-amber-200'
                            : 'bg-gray-50 text-gray-500 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        {retailer.isPremium ? '⭐ Premium' : 'Standard'}
                      </button>
                    </td>
                    {/* <td className="px-2 py-1 whitespace-nowrap">
                      <button
                        onClick={() => handleToggleActive(retailer)}
                        className={`px-1 text-[10px] font-bold cursor-pointer hover:opacity-80 border ${
                          retailer.active
                            ? 'bg-white text-black border-gray-300 rounded'
                            : 'bg-rose-100 text-rose-700 border-rose-700'
                        }`}
                      >
                        {retailer.active ? 'Active' : 'Inactive'}
                      </button>
                    </td> */}
                    <td className="px-2 py-1 whitespace-nowrap">
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleEdit(retailer)}
                          className="p-1 text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-100"
                          title="Edit retailer"
                        >
                          <FaEdit size={10} />
                        </button>
                        <button
                          onClick={() => handleDelete(retailer._id)}
                          className="p-1 text-rose-600 border border-rose-600 hover:bg-rose-50"
                          title="Deactivate retailer"
                        >
                          <FaTrash size={10} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-2 py-1.5 text-[11px]">
            <span className="text-slate-500">
              Page {pagination.currentPage} of {pagination.totalPages}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={!pagination.hasPrev || loading}
                onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                className="rounded border border-slate-200 px-2 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={!pagination.hasNext || loading}
                onClick={() => setCurrentPage(page => page + 1)}
                className="rounded border border-slate-200 px-2 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Retailer Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          resetForm();
        }}
        title={editingRetailer ? 'Edit Retailer' : 'Add New Retailer'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Outlet Name *"
            type="text"
            name="name"
            value={formData.name}
            onChange={handleInputChange}
            error={errors.name}
            placeholder="Enter outlet/shop name"
          />

          <Input
            label="Manager Name"
            type="text"
            name="managerName"
            value={formData.managerName}
            onChange={handleInputChange}
            placeholder="Enter manager name (e.g., Ajay, Salman)"
          />

          <Input
            label="Route *"
            type="text"
            name="route"
            value={formData.route}
            onChange={handleInputChange}
            error={errors.route}
            placeholder="Enter route name (e.g., Marine Drive Route)"
          />
          
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Address (Optional)
            </label>
            <textarea
              name="address"
              value={formData.address}
              onChange={handleInputChange}
              placeholder="Enter complete address"
              rows="2"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          
          <Input
            label="Phone (Optional)"
            type="text"
            name="phone"
            value={formData.phone}
            onChange={handleInputChange}
            error={errors.phone}
            placeholder="10-digit phone number"
            maxLength="10"
          />

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Store Type</label>
            <button
              type="button"
              onClick={() => setFormData(f => ({ ...f, isPremium: !f.isPremium }))}
              className={`w-full py-2 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-2 ${
                formData.isPremium
                  ? 'bg-amber-100 text-amber-800 border-amber-400 hover:bg-amber-200'
                  : 'bg-gray-50 text-gray-600 border-gray-300 hover:bg-gray-100'
              }`}
            >
              {formData.isPremium ? '⭐ Premium — Unlimited credit allowed' : 'Standard — Credit limit applies'}
            </button>
          </div>
          
          <div className="flex justify-end gap-3 mt-6">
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
              {loading ? 'Saving...' : (editingRetailer ? 'Update Retailer' : 'Create Retailer')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default RetailerManagement;
