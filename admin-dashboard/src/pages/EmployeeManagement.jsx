/**
 * Employee Management Page
 * Admin can manage Loaders & Drivers:
 *  - Create / Edit / Deactivate
 *  - Change salary type (monthly ↔ daily), wages, commission
 *  - Toggle Sunday Working for loaders
 *  - Change shift count, role, etc.
 */

import React, { useState, useEffect, useCallback } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Loading from '../components/Loading';
import * as loaderService from '../services/loaderService';
import * as driverService from '../services/driverService';
import {
  FaBoxes, FaTruck, FaPlus, FaEdit, FaSave, FaTimes, FaTrash, FaSearch,
  FaToggleOn, FaToggleOff, FaUserPlus, FaSync, FaCheck, FaRupeeSign,
  FaSun, FaMoon, FaFilter, FaUsers
} from 'react-icons/fa';

const EmployeeManagement = () => {
  const [activeTab, setActiveTab] = useState('loaders'); // 'loaders' or 'drivers'
  const [loading, setLoading] = useState(true);
  const [loaders, setLoaders] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active'); // 'active', 'inactive', 'all'
  const [saving, setSaving] = useState(false);

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null); // null = create new
  const [modalType, setModalType] = useState('loader'); // 'loader' or 'driver'

  // Loader form
  const [loaderForm, setLoaderForm] = useState({
    name: '', phone: '', shiftCount: 2, salaryType: 'monthly',
    monthlySalary: 8000, dailyWage: 0, sundayWorking: true,
    address: '', emergencyContact: '', remarks: ''
  });

  // Driver form
  const [driverForm, setDriverForm] = useState({
    name: '', phone: '', password: '', role: 'Driver',
    salary: 12000, dailyWage: 0, commissionPerUnit: 0, creditLimit: 0
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [loadersData, driversData] = await Promise.all([
        loaderService.getAllLoaders(),
        driverService.getAllDrivers()
      ]);
      setLoaders(Array.isArray(loadersData) ? loadersData : []);
      setDrivers(Array.isArray(driversData) ? driversData : []);
    } catch (error) {
      console.error('Error loading data:', error);
      alert('Failed to load employee data');
    } finally {
      setLoading(false);
    }
  };

  // ───── Filter helpers ─────
  const filteredLoaders = loaders.filter(l => {
    const matchSearch = l.name?.toLowerCase().includes(search.toLowerCase()) ||
      l.phone?.includes(search);
    const matchStatus = statusFilter === 'all' ? true :
      statusFilter === 'active' ? l.active !== false : l.active === false;
    return matchSearch && matchStatus;
  });

  const filteredDrivers = drivers.filter(d => {
    const matchSearch = d.name?.toLowerCase().includes(search.toLowerCase()) ||
      d.phone?.includes(search);
    const matchStatus = statusFilter === 'all' ? true :
      statusFilter === 'active' ? d.active !== false : d.active === false;
    return matchSearch && matchStatus;
  });

  // ───── Quick inline toggles ─────
  const toggleSundayWorking = async (loader) => {
    try {
      const updated = await loaderService.updateLoader(loader._id, { sundayWorking: !loader.sundayWorking });
      setLoaders(prev => prev.map(l => l._id === loader._id ? { ...l, sundayWorking: !l.sundayWorking } : l));
    } catch (err) {
      console.error(err);
      alert('Failed to update Sunday Working');
    }
  };

  const toggleActive = async (employee, type) => {
    try {
      if (type === 'loader') {
        await loaderService.updateLoader(employee._id, { active: !employee.active });
        setLoaders(prev => prev.map(l => l._id === employee._id ? { ...l, active: !l.active } : l));
      } else {
        await driverService.updateDriver(employee._id, { active: !employee.active });
        setDrivers(prev => prev.map(d => d._id === employee._id ? { ...d, active: !d.active } : d));
      }
    } catch (err) {
      console.error(err);
      alert('Failed to toggle status');
    }
  };

  // ───── Modal open helpers ─────
  const openCreateLoader = () => {
    setEditingEmployee(null);
    setModalType('loader');
    setLoaderForm({
      name: '', phone: '', shiftCount: 2, salaryType: 'monthly',
      monthlySalary: 8000, dailyWage: 0, sundayWorking: true,
      address: '', emergencyContact: '', remarks: ''
    });
    setShowModal(true);
  };

  const openEditLoader = (loader) => {
    setEditingEmployee(loader);
    setModalType('loader');
    setLoaderForm({
      name: loader.name || '',
      phone: loader.phone || '',
      shiftCount: loader.shiftCount || 2,
      salaryType: loader.salaryType || 'monthly',
      monthlySalary: loader.monthlySalary || loader.salary || 8000,
      dailyWage: loader.dailyWage || 0,
      sundayWorking: loader.sundayWorking !== false,
      address: loader.address || '',
      emergencyContact: loader.emergencyContact || '',
      remarks: loader.remarks || ''
    });
    setShowModal(true);
  };

  const openCreateDriver = () => {
    setEditingEmployee(null);
    setModalType('driver');
    setDriverForm({
      name: '', phone: '', password: '', role: 'Driver',
      salary: 12000, dailyWage: 0, commissionPerUnit: 0, commissionSaleSource: 'both', creditLimit: 0, mgr: ''
    });
    setShowModal(true);
  };

  const openEditDriver = (driver) => {
    setEditingEmployee(driver);
    setModalType('driver');
    setDriverForm({
      name: driver.name || '',
      phone: driver.phone || '',
      password: '', // never pre-fill password
      role: driver.role || 'Driver',
      salary: driver.salary || 12000,
      dailyWage: driver.dailyWage || 0,
      commissionPerUnit: driver.commissionPerUnit || 0,
      commissionSaleSource: driver.commissionSaleSource || 'both',
      creditLimit: driver.creditLimit || 0,
      mgr: driver.mgr || ''
    });
    setShowModal(true);
  };

  // ───── Save handler ─────
  const handleSave = async () => {
    try {
      setSaving(true);

      if (modalType === 'loader') {
        // Validate
        if (!loaderForm.name.trim()) return alert('Name is required');
        if (!loaderForm.phone.trim() || !/^[0-9]{10}$/.test(loaderForm.phone)) return alert('Valid 10-digit phone required');

        const payload = { ...loaderForm };
        if (payload.salaryType === 'monthly') {
          payload.dailyWage = 0;
        } else {
          payload.monthlySalary = 0;
        }

        if (editingEmployee) {
          const updated = await loaderService.updateLoader(editingEmployee._id, payload);
          setLoaders(prev => prev.map(l => l._id === editingEmployee._id ? { ...l, ...payload, ...updated } : l));
        } else {
          const created = await loaderService.createLoader(payload);
          setLoaders(prev => [...prev, created]);
        }
      } else {
        // Driver
        if (!driverForm.name.trim()) return alert('Name is required');
        if (!driverForm.phone.trim() || !/^[0-9]{10}$/.test(driverForm.phone)) return alert('Valid 10-digit phone required');
        if (!editingEmployee && !driverForm.password) return alert('Password is required for new driver');

        const payload = { ...driverForm };
        if (editingEmployee && !payload.password) delete payload.password; // don't send empty password

        if (editingEmployee) {
          const updated = await driverService.updateDriver(editingEmployee._id, payload);
          setDrivers(prev => prev.map(d => d._id === editingEmployee._id ? { ...d, ...payload, ...updated } : d));
        } else {
          const created = await driverService.createDriver(payload);
          setDrivers(prev => [...prev, created]);
        }
      }

      setShowModal(false);
      await loadData(); // refresh from server to be safe
    } catch (error) {
      console.error('Error saving:', error);
      alert(error?.response?.data?.error || error?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  // ───── Quick inline salary change ─────
  const handleQuickSalaryChange = async (loader, field, value) => {
    try {
      const numVal = parseFloat(value) || 0;
      await loaderService.updateLoader(loader._id, { [field]: numVal });
      setLoaders(prev => prev.map(l => l._id === loader._id ? { ...l, [field]: numVal } : l));
    } catch (err) {
      console.error(err);
      alert('Failed to update');
    }
  };

  const handleQuickDriverChange = async (driver, field, value) => {
    try {
      const numVal = parseFloat(value) || 0;
      await driverService.updateDriver(driver._id, { [field]: numVal });
      setDrivers(prev => prev.map(d => d._id === driver._id ? { ...d, [field]: numVal } : d));
    } catch (err) {
      console.error(err);
      alert('Failed to update');
    }
  };

  if (loading) return <Loading text="Loading employees..." />;

  // ───── RENDER ─────
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <FaUsers className="text-indigo-600" /> Employee Management
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage Loaders ({loaders.filter(l => l.active !== false).length} active) &amp; 
            Drivers ({drivers.filter(d => d.active !== false).length} active)
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={loadData} className="text-xs flex items-center gap-1 bg-gray-100 text-gray-700 hover:bg-gray-200 px-3 py-1.5 rounded">
            <FaSync size={10} /> Refresh
          </Button>
          {activeTab === 'loaders' ? (
            <button onClick={openCreateLoader} className="text-xs flex items-center gap-1 bg-violet-600 text-white hover:bg-violet-700 px-3 py-1.5 rounded font-medium">
              <FaUserPlus size={11} /> New Loader
            </button>
          ) : (
            <button onClick={openCreateDriver} className="text-xs flex items-center gap-1 bg-blue-600 text-white hover:bg-blue-700 px-3 py-1.5 rounded font-medium">
              <FaUserPlus size={11} /> New Driver
            </button>
          )}
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        {/* Tabs */}
        <div className="flex bg-white rounded-lg border border-gray-200 p-0.5 shadow-sm">
          <button
            onClick={() => setActiveTab('loaders')}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'loaders'
                ? 'bg-violet-600 text-white shadow'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <FaBoxes size={12} /> Loaders ({filteredLoaders.length})
          </button>
          <button
            onClick={() => setActiveTab('drivers')}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'drivers'
                ? 'bg-blue-600 text-white shadow'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <FaTruck size={12} /> Drivers ({filteredDrivers.length})
          </button>
        </div>

        {/* Search */}
        <div className="relative flex-1 max-w-xs">
          <FaSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" size={11} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name or phone..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded-lg focus:ring-1 focus:ring-indigo-400 focus:border-indigo-400"
          />
        </div>

        {/* Status filter */}
        <div className="flex bg-gray-100 rounded-lg p-0.5">
          {['active', 'inactive', 'all'].map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1 text-[10px] font-semibold rounded-md capitalize transition-all ${
                statusFilter === s
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Loaders Table */}
      {activeTab === 'loaders' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-violet-50 border-b border-violet-200">
                  <th className="px-3 py-2.5 text-left font-semibold text-violet-800">#</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-violet-800">Name</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-violet-800">Phone</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-violet-800">Shifts</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-violet-800">Salary Type</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-violet-800">Monthly / Daily</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-violet-800">Sun Work</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-violet-800">Status</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-violet-800">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredLoaders.length === 0 ? (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">No loaders found</td></tr>
                ) : filteredLoaders.map((loader, idx) => (
                  <tr key={loader._id} className={`hover:bg-violet-50/50 transition-colors ${loader.active === false ? 'opacity-50' : ''}`}>
                    <td className="px-3 py-2.5 text-gray-500">{idx + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-gray-900">{loader.name}</div>
                      {loader.remarks && <div className="text-[10px] text-gray-400 mt-0.5 truncate max-w-[150px]">{loader.remarks}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-gray-600">{loader.phone}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        loader.shiftCount >= 2 ? 'bg-violet-100 text-violet-700 border border-violet-300' : 'bg-gray-100 text-gray-600 border border-gray-300'
                      }`}>
                        {loader.shiftCount || 2}S
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        loader.salaryType === 'daily'
                          ? 'bg-orange-100 text-orange-700 border border-orange-300'
                          : 'bg-green-100 text-green-700 border border-green-300'
                      }`}>
                        {loader.salaryType === 'daily' ? 'Daily' : 'Monthly'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-gray-900">
                      {loader.salaryType === 'daily'
                        ? <span>₹{(loader.dailyWage || 0).toLocaleString()}<span className="text-[10px] text-gray-400 font-normal">/day</span></span>
                        : <span>₹{(loader.monthlySalary || loader.salary || 0).toLocaleString()}<span className="text-[10px] text-gray-400 font-normal">/mo</span></span>
                      }
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => toggleSundayWorking(loader)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                          loader.sundayWorking
                            ? 'bg-yellow-100 text-yellow-800 border border-yellow-300 hover:bg-yellow-200'
                            : 'bg-gray-100 text-gray-500 border border-gray-300 hover:bg-gray-200'
                        }`}
                        title={loader.sundayWorking ? 'Click to mark NOT working on Sunday' : 'Click to mark working on Sunday'}
                      >
                        {loader.sundayWorking ? <><FaSun size={9} /> YES</> : <><FaMoon size={9} /> NO</>}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => toggleActive(loader, 'loader')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                          loader.active !== false
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-300 hover:bg-emerald-200'
                            : 'bg-red-100 text-red-600 border border-red-300 hover:bg-red-200'
                        }`}
                      >
                        {loader.active !== false ? <><FaToggleOn size={11} /> Active</> : <><FaToggleOff size={11} /> Inactive</>}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => openEditLoader(loader)}
                        className="px-2 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded text-[10px] font-bold border border-indigo-200 transition-all"
                      >
                        <FaEdit size={10} className="inline mr-0.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Drivers Table */}
      {activeTab === 'drivers' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-blue-50 border-b border-blue-200">
                  <th className="px-3 py-2.5 text-left font-semibold text-blue-800">#</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-blue-800">Name</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-blue-800">MGR / Route</th>
                  <th className="px-3 py-2.5 text-left font-semibold text-blue-800">Phone</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-blue-800">Role</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-blue-800">Salary</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-blue-800">Daily Wage</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-blue-800">Commission/Unit</th>
                  <th className="px-3 py-2.5 text-right font-semibold text-blue-800">Credit Limit</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-blue-800">Status</th>
                  <th className="px-3 py-2.5 text-center font-semibold text-blue-800">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredDrivers.length === 0 ? (
                  <tr><td colSpan={11} className="px-4 py-8 text-center text-gray-400">No drivers found</td></tr>
                ) : filteredDrivers.map((driver, idx) => (
                  <tr key={driver._id} className={`hover:bg-blue-50/50 transition-colors ${driver.active === false ? 'opacity-50' : ''}`}>
                    <td className="px-3 py-2.5 text-gray-500">{idx + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-gray-900">{driver.name}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5">
                        {driver.mgr || <span className="text-gray-400 italic font-normal">—</span>}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-gray-600">{driver.phone}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        driver.role === 'Admin'
                          ? 'bg-red-100 text-red-700 border border-red-300'
                          : driver.role === 'Supervisor'
                          ? 'bg-amber-100 text-amber-700 border border-amber-300'
                          : 'bg-blue-100 text-blue-700 border border-blue-300'
                      }`}>
                        {driver.role}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-gray-900">
                      ₹{(driver.salary || 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-gray-900">
                      ₹{(driver.dailyWage || 0).toLocaleString()}<span className="text-[10px] text-gray-400 font-normal">/day</span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-gray-900">
                      ₹{(driver.commissionPerUnit || 0).toLocaleString()}<span className="text-[10px] text-gray-400 font-normal">/unit</span>
                      <div className="text-[9px] text-gray-400 font-normal mt-0.5">
                        {driver.commissionSaleSource === 'picklist' ? '📋 Picklist' : driver.commissionSaleSource === 'counter' ? '🏪 Counter' : '📋+🏪 Both'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className={`font-bold ${(driver.creditLimit || 0) > 0 ? 'text-red-700' : 'text-gray-400'}`}>
                        {(driver.creditLimit || 0) > 0 ? `₹${driver.creditLimit.toLocaleString()}` : 'Unlimited'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => toggleActive(driver, 'driver')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                          driver.active !== false
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-300 hover:bg-emerald-200'
                            : 'bg-red-100 text-red-600 border border-red-300 hover:bg-red-200'
                        }`}
                      >
                        {driver.active !== false ? <><FaToggleOn size={11} /> Active</> : <><FaToggleOff size={11} /> Inactive</>}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => openEditDriver(driver)}
                        className="px-2 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded text-[10px] font-bold border border-indigo-200 transition-all"
                      >
                        <FaEdit size={10} className="inline mr-0.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-[10px] text-gray-500 uppercase font-semibold">Total Loaders</div>
          <div className="text-lg font-bold text-violet-700">{loaders.length}</div>
          <div className="text-[10px] text-gray-400">{loaders.filter(l => l.active !== false).length} active</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-[10px] text-gray-500 uppercase font-semibold">Sunday Workers</div>
          <div className="text-lg font-bold text-yellow-600">{loaders.filter(l => l.sundayWorking && l.active !== false).length}</div>
          <div className="text-[10px] text-gray-400">of {loaders.filter(l => l.active !== false).length} active</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-[10px] text-gray-500 uppercase font-semibold">Total Drivers</div>
          <div className="text-lg font-bold text-blue-700">{drivers.length}</div>
          <div className="text-[10px] text-gray-400">{drivers.filter(d => d.active !== false).length} active</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-[10px] text-gray-500 uppercase font-semibold">Monthly Payroll Est.</div>
          <div className="text-lg font-bold text-green-700">
            ₹{(
              loaders.filter(l => l.active !== false).reduce((sum, l) => sum + (l.salaryType === 'daily' ? (l.dailyWage || 0) * 26 : (l.monthlySalary || l.salary || 0)), 0) +
              drivers.filter(d => d.active !== false).reduce((sum, d) => sum + (d.salary || 0), 0)
            ).toLocaleString()}
          </div>
          <div className="text-[10px] text-gray-400">approx</div>
        </div>
      </div>

      {/* ─────── CREATE / EDIT MODAL ─────── */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            {/* Modal Header */}
            <div className={`px-5 py-3 border-b flex items-center justify-between ${
              modalType === 'loader' ? 'bg-violet-50 border-violet-200' : 'bg-blue-50 border-blue-200'
            }`}>
              <h3 className="font-bold text-sm flex items-center gap-2">
                {modalType === 'loader' ? <FaBoxes className="text-violet-600" /> : <FaTruck className="text-blue-600" />}
                {editingEmployee ? `Edit ${modalType === 'loader' ? 'Loader' : 'Driver'}` : `Create New ${modalType === 'loader' ? 'Loader' : 'Driver'}`}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                <FaTimes />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {modalType === 'loader' ? (
                <>
                  {/* ─── Loader Form ─── */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Name *</label>
                      <input
                        type="text"
                        value={loaderForm.name}
                        onChange={e => setLoaderForm(f => ({ ...f, name: e.target.value }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-violet-400 focus:border-violet-400"
                        placeholder="Loader name"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Phone *</label>
                      <input
                        type="text"
                        value={loaderForm.phone}
                        onChange={e => setLoaderForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-violet-400 focus:border-violet-400"
                        placeholder="10-digit phone"
                        maxLength={10}
                      />
                    </div>
                  </div>

                  {/* Shift Count */}
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Shift Count</label>
                    <div className="flex gap-2">
                      {[1, 2].map(sc => (
                        <button
                          key={sc}
                          onClick={() => setLoaderForm(f => ({ ...f, shiftCount: sc }))}
                          className={`flex-1 py-2 rounded-lg text-xs font-bold border transition-all ${
                            loaderForm.shiftCount === sc
                              ? 'bg-violet-600 text-white border-violet-600'
                              : 'bg-gray-50 text-gray-600 border-gray-300 hover:bg-gray-100'
                          }`}
                        >
                          {sc} Shift{sc > 1 ? 's' : ''}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Salary Type */}
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Salary Type</label>
                    <div className="flex gap-2">
                      {['monthly', 'daily'].map(st => (
                        <button
                          key={st}
                          onClick={() => setLoaderForm(f => ({ ...f, salaryType: st }))}
                          className={`flex-1 py-2 rounded-lg text-xs font-bold border transition-all capitalize ${
                            loaderForm.salaryType === st
                              ? st === 'monthly' ? 'bg-green-600 text-white border-green-600' : 'bg-orange-500 text-white border-orange-500'
                              : 'bg-gray-50 text-gray-600 border-gray-300 hover:bg-gray-100'
                          }`}
                        >
                          {st === 'monthly' ? '📅 Monthly' : '💰 Daily Wage'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Salary Amount */}
                  <div className="grid grid-cols-2 gap-3">
                    {loaderForm.salaryType === 'monthly' ? (
                      <div className="col-span-2">
                        <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Monthly Salary (₹)</label>
                        <input
                          type="number"
                          value={loaderForm.monthlySalary}
                          onChange={e => setLoaderForm(f => ({ ...f, monthlySalary: parseFloat(e.target.value) || 0 }))}
                          className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-green-400 focus:border-green-400"
                          min="0"
                        />
                      </div>
                    ) : (
                      <div className="col-span-2">
                        <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Daily Wage (₹)</label>
                        <input
                          type="number"
                          value={loaderForm.dailyWage}
                          onChange={e => setLoaderForm(f => ({ ...f, dailyWage: parseFloat(e.target.value) || 0 }))}
                          className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-orange-400 focus:border-orange-400"
                          min="0"
                        />
                      </div>
                    )}
                  </div>

                  {/* Sunday Working */}
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Sunday Working</label>
                    <button
                      onClick={() => setLoaderForm(f => ({ ...f, sundayWorking: !f.sundayWorking }))}
                      className={`w-full py-2 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-2 ${
                        loaderForm.sundayWorking
                          ? 'bg-yellow-100 text-yellow-800 border-yellow-300 hover:bg-yellow-200'
                          : 'bg-gray-100 text-gray-500 border-gray-300 hover:bg-gray-200'
                      }`}
                    >
                      {loaderForm.sundayWorking ? <><FaSun /> Works on Sunday — YES</> : <><FaMoon /> Sunday Off — NO</>}
                    </button>
                  </div>

                  {/* Optional fields */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Address</label>
                      <input
                        type="text"
                        value={loaderForm.address}
                        onChange={e => setLoaderForm(f => ({ ...f, address: e.target.value }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-violet-400 focus:border-violet-400"
                        placeholder="Optional"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Emergency Contact</label>
                      <input
                        type="text"
                        value={loaderForm.emergencyContact}
                        onChange={e => setLoaderForm(f => ({ ...f, emergencyContact: e.target.value }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-violet-400 focus:border-violet-400"
                        placeholder="Optional"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Remarks</label>
                    <input
                      type="text"
                      value={loaderForm.remarks}
                      onChange={e => setLoaderForm(f => ({ ...f, remarks: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-violet-400 focus:border-violet-400"
                      placeholder="Optional notes"
                    />
                  </div>
                </>
              ) : (
                <>
                  {/* ─── Driver Form ─── */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Name *</label>
                      <input
                        type="text"
                        value={driverForm.name}
                        onChange={e => setDriverForm(f => ({ ...f, name: e.target.value }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                        placeholder="Driver name"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Phone *</label>
                      <input
                        type="text"
                        value={driverForm.phone}
                        onChange={e => setDriverForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                        placeholder="10-digit phone"
                        maxLength={10}
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">
                      Password {editingEmployee ? '(leave blank to keep current)' : '*'}
                    </label>
                    <input
                      type="password"
                      value={driverForm.password}
                      onChange={e => setDriverForm(f => ({ ...f, password: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                      placeholder={editingEmployee ? '••••••••' : 'Min 6 characters'}
                    />
                  </div>

                  {/* Role */}
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Role</label>
                    <div className="flex gap-2">
                      {['Driver', 'Supervisor', 'Admin'].map(role => (
                        <button
                          key={role}
                          onClick={() => setDriverForm(f => ({ ...f, role }))}
                          className={`flex-1 py-2 rounded-lg text-xs font-bold border transition-all ${
                            driverForm.role === role
                              ? role === 'Admin' ? 'bg-red-600 text-white border-red-600'
                                : role === 'Supervisor' ? 'bg-amber-500 text-white border-amber-500'
                                : 'bg-blue-600 text-white border-blue-600'
                              : 'bg-gray-50 text-gray-600 border-gray-300 hover:bg-gray-100'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Salary fields */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Salary (₹/mo)</label>
                      <input
                        type="number"
                        value={driverForm.salary}
                        onChange={e => setDriverForm(f => ({ ...f, salary: parseFloat(e.target.value) || 0 }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                        min="0"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Daily Wage (₹)</label>
                      <input
                        type="number"
                        value={driverForm.dailyWage}
                        onChange={e => setDriverForm(f => ({ ...f, dailyWage: parseFloat(e.target.value) || 0 }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                        min="0"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Commission/Unit (₹)</label>
                      <input
                        type="number"
                        value={driverForm.commissionPerUnit}
                        onChange={e => setDriverForm(f => ({ ...f, commissionPerUnit: parseFloat(e.target.value) || 0 }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                        min="0"
                        step="0.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-600 uppercase mb-1">Commission Based On</label>
                      <select
                        value={driverForm.commissionSaleSource}
                        onChange={e => setDriverForm(f => ({ ...f, commissionSaleSource: e.target.value }))}
                        className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
                      >
                        <option value="both">Both (Picklist + Counter)</option>
                        <option value="picklist">Picklist Only</option>
                        <option value="counter">Counter Sale Only</option>
                      </select>
                    </div>
                  </div>

                  {/* MGR / Route */}
                  <div>
                    <label className="block text-[10px] font-semibold text-indigo-600 uppercase mb-1">MGR / Route Name</label>
                    <input
                      type="text"
                      value={driverForm.mgr}
                      onChange={e => setDriverForm(f => ({ ...f, mgr: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-indigo-300 rounded-lg focus:ring-1 focus:ring-indigo-400 focus:border-indigo-400 bg-indigo-50"
                      placeholder="e.g. MGR AJAY-MARINE DRIVE"
                    />
                  </div>

                  {/* Credit Limit */}
                  <div>
                    <label className="block text-[10px] font-semibold text-red-600 uppercase mb-1">Credit Limit (₹) — 0 = Unlimited</label>
                    <input
                      type="number"
                      value={driverForm.creditLimit}
                      onChange={e => setDriverForm(f => ({ ...f, creditLimit: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 text-xs border border-red-300 rounded-lg focus:ring-1 focus:ring-red-400 focus:border-red-400 bg-red-50"
                      min="0"
                      step="100"
                      placeholder="0 = Unlimited"
                    />
                    <p className="text-[9px] text-gray-400 mt-0.5">Max credit for non-premium stores. 0 means no limit.</p>
                  </div>

                  {/* Info box */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-[10px] text-blue-700">
                    <strong>Driver Salary Formula:</strong> Daily Wage × Days Present + Commission/Unit × Sale Qty
                    <span className="ml-1 text-blue-500">(Sale Qty source: {driverForm.commissionSaleSource === 'picklist' ? 'Picklist only' : driverForm.commissionSaleSource === 'counter' ? 'Counter sale only' : 'Picklist + Counter'})</span>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-gray-50 border-t rounded-b-xl flex justify-end gap-2">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className={`px-4 py-2 text-xs text-white rounded-lg font-bold flex items-center gap-1 ${
                  saving ? 'bg-gray-400 cursor-not-allowed' :
                  modalType === 'loader' ? 'bg-violet-600 hover:bg-violet-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {saving ? <><FaSync className="animate-spin" size={10} /> Saving...</> : <><FaSave size={10} /> {editingEmployee ? 'Update' : 'Create'}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmployeeManagement;
