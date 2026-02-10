/**
 * Retailer Management Page
 * Full CRUD for managing retail shops and routes
 */

import React, { useState, useEffect } from 'react';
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
  const [routeFilter, setRouteFilter] = useState('');
  const [managerFilter, setManagerFilter] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    managerName: '',
    address: '',
    phone: '',
    route: ''
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    loadRetailers();
    loadRoutes();
  }, []);

  const loadRetailers = async () => {
    try {
      setLoading(true);
      const data = await retailerService.getAllRetailers();
      setRetailers(data);
    } catch (error) {
      toast.error('Failed to load retailers');
      console.error('Error loading retailers:', error);
    } finally {
      setLoading(false);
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
      loadRetailers();
      loadRoutes(); // Reload routes in case a new one was added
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
      route: retailer.route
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
      loadRetailers();
    } catch (error) {
      toast.error('Failed to deactivate retailer');
      console.error('Error deleting retailer:', error);
    }
  };

  const handleToggleActive = async (retailer) => {
    try {
      await retailerService.updateRetailer(retailer._id, { active: !retailer.active });
      toast.success(`Retailer ${retailer.active ? 'deactivated' : 'activated'} successfully!`);
      loadRetailers();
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
      route: ''
    });
    setEditingRetailer(null);
    setErrors({});
  };

  // Get unique managers for filter
  const managers = [...new Set(retailers.map(r => r.managerName).filter(Boolean))].sort();

  const filteredRetailers = retailers.filter(retailer => {
    const matchesSearch = 
      retailer.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      (retailer.phone && retailer.phone.includes(searchTerm)) ||
      (retailer.address && retailer.address.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (retailer.managerName && retailer.managerName.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesRoute = !routeFilter || retailer.route === routeFilter;
    const matchesManager = !managerFilter || retailer.managerName === managerFilter;
    return matchesSearch && matchesRoute && matchesManager;
  });

  const stats = [
    {
      label: 'Total Retailers',
      count: retailers.length,
      icon: FaStore,
      bgColor: 'bg-white border border-gray-200 rounded-lg',
      textColor: 'text-black'
    },
    {
      label: 'Active Retailers',
      count: retailers.filter(r => r.active).length,
      icon: FaStore,
      bgColor: 'bg-white border border-gray-200 rounded-lg',
      textColor: 'text-black'
    },
    {
      label: 'Total Routes',
      count: routes.length,
      icon: FaRoute,
      bgColor: 'bg-white border border-gray-200 rounded-lg',
      textColor: 'text-black'
    },
    {
      label: 'Inactive Retailers',
      count: retailers.filter(r => !r.active).length,
      icon: FaStore,
      bgColor: 'bg-rose-50 border-2 border-rose-600',
      textColor: 'text-rose-700'
    }
  ];

  return (
    <div className="min-h-screen bg-gray-100 p-2 space-y-2">
      {/* Header */}
      <div className="bg-gray-900 p-2 flex justify-between items-center">
        <h1 className="text-sm font-bold text-white uppercase tracking-wider">Retailer Management</h1>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="px-2 py-1 bg-rose-600 border border-gray-300 rounded text-[11px] font-bold text-white hover:bg-rose-700 flex items-center gap-1"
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
                  <p className="text-[10px] font-bold text-black">{stat.label}</p>
                  <p className="text-lg font-bold text-black">{stat.count}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="mb-2">
        <div className="bg-white border border-gray-200 rounded-lg p-2 grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Search</label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, manager, phone..."
              className="w-full px-1.5 py-1 border border-gray-300 rounded text-[11px] focus:ring-1 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Filter by Manager</label>
            <select
              value={managerFilter}
              onChange={(e) => setManagerFilter(e.target.value)}
              className="w-full px-1.5 py-1 border border-gray-300 rounded text-[11px] focus:ring-1 focus:ring-gray-400 bg-white"
            >
              <option value="">All Managers</option>
              {managers.map(manager => (
                <option key={manager} value={manager}>{manager}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Filter by Route</label>
            <select
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value)}
              className="w-full px-1.5 py-1 border border-gray-300 rounded text-[11px] focus:ring-1 focus:ring-gray-400 bg-white"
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
      <div className="border border-gray-200 rounded-lg bg-white">
        <div className="bg-gray-200 border-b-2 border-gray-200 px-2 py-1">
          <h2 className="text-[11px] font-bold text-black uppercase">Retailers List ({filteredRetailers.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-gray-200 border-b-2 border-gray-200">
              <tr>
                <th className="px-2 py-1 text-left text-[10px] font-bold text-black uppercase">
                  Outlet Name
                </th>
                <th className="px-2 py-1 text-left text-[10px] font-bold text-black uppercase">
                  Manager
                </th>
                <th className="px-2 py-1 text-left text-[10px] font-bold text-black uppercase">
                  Route
                </th>
                <th className="px-2 py-1 text-left text-[10px] font-bold text-black uppercase">
                  Phone
                </th>
                {/* <th className="px-2 py-1 text-left text-[10px] font-bold text-black uppercase">
                  Status
                </th> */}
                <th className="px-2 py-1 text-left text-[10px] font-bold text-black uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-2 py-4 text-center text-gray-500 text-[11px]">
                    Loading retailers...
                  </td>
                </tr>
              ) : filteredRetailers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-2 py-4 text-center text-gray-500 text-[11px]">
                    No retailers found
                  </td>
                </tr>
              ) : (
                filteredRetailers.map((retailer, index) => (
                  <tr key={retailer._id} className={`border-b border-gray-300 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-rose-50`}>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <div className="flex items-center">
                        <FaStore className="h-3 w-3 text-gray-500 mr-1" />
                        <div className="text-[11px] font-bold text-black">{retailer.name}</div>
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
                        <FaRoute className="h-3 w-3 text-gray-500 mr-1" />
                        <span className="px-1 text-[10px] font-bold border border-gray-300 rounded">
                          {retailer.route}
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <div className="flex items-center">
                        <FaPhone className="h-3 w-3 text-gray-500 mr-1" />
                        <div className="text-[11px] text-black">{retailer.phone || '-'}</div>
                      </div>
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
                          className="p-1 text-black border border-gray-300 rounded hover:bg-gray-100"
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
              className="w-full px-3 py-2 border rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-500 border-slate-300"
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
