/**
 * User Management Page
 * Full CRUD for managing drivers, supervisors, and admins
 */

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Modal from '../components/Modal';
import { FaPlus, FaEdit, FaTrash, FaUsers, FaUserShield, FaUserTie, FaTruck } from 'react-icons/fa';
import * as driverService from '../services/driverService';

const NEW_MGR_OPTION = '__NEW_MGR__';

const UserManagement = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    password: '',
    role: 'Driver',
    mgr: ''
  });
  const [errors, setErrors] = useState({});
  const [mgrSelection, setMgrSelection] = useState('');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const data = await driverService.getAllDrivers();
      setUsers(data);
    } catch (error) {
      toast.error('Failed to load users');
      console.error('Error loading users:', error);
    } finally {
      setLoading(false);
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
      newErrors.name = 'Name is required';
    }
    
    if (!formData.phone.trim()) {
      newErrors.phone = 'Phone is required';
    } else if (!/^[0-9]{10}$/.test(formData.phone)) {
      newErrors.phone = 'Phone must be 10 digits';
    }
    
    if (!editingUser && !formData.password) {
      newErrors.password = 'Password is required';
    }
    
    if (formData.password && formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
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
      if (editingUser) {
        const updateData = {
          name: formData.name,
          phone: formData.phone,
          role: formData.role,
          mgr: formData.mgr
        };
        
        if (formData.password) {
          updateData.password = formData.password;
        }
        
        await driverService.updateDriver(editingUser._id, updateData);
        toast.success('User updated successfully!');
      } else {
        await driverService.createDriver(formData);
        toast.success('User created successfully!');
      }
      
      setShowModal(false);
      resetForm();
      loadUsers();
    } catch (error) {
      toast.error(error.message || 'Operation failed');
      console.error('Error saving user:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (user) => {
    const currentMgr = (user.mgr || '').trim();
    const mgrExists = existingMgrOptions.some(opt => opt.value === currentMgr);

    setEditingUser(user);
    setFormData({
      name: user.name,
      phone: user.phone,
      password: '',
      role: user.role,
      mgr: currentMgr
    });
    setMgrSelection(currentMgr ? (mgrExists ? currentMgr : NEW_MGR_OPTION) : '');
    setShowModal(true);
  };

  const handleDelete = async (userId) => {
    if (!window.confirm('Are you sure you want to deactivate this user?')) {
      return;
    }
    
    try {
      await driverService.deleteDriver(userId);
      toast.success('User deactivated successfully!');
      loadUsers();
    } catch (error) {
      toast.error('Failed to deactivate user');
      console.error('Error deleting user:', error);
    }
  };

  const handleToggleActive = async (user) => {
    try {
      await driverService.updateDriver(user._id, { active: !user.active });
      toast.success(`User ${user.active ? 'deactivated' : 'activated'} successfully!`);
      loadUsers();
    } catch (error) {
      toast.error('Failed to update user status');
      console.error('Error toggling user status:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      phone: '',
      password: '',
      role: 'Driver',
      mgr: ''
    });
    setMgrSelection('');
    setEditingUser(null);
    setErrors({});
  };

  const existingMgrOptions = Array.from(
    new Set(
      users
        .map((u) => (u.mgr || '').trim())
        .filter(Boolean)
    )
  )
    .sort((a, b) => a.localeCompare(b))
    .map((mgr) => ({ value: mgr, label: mgr }));

  const handleMgrSelectionChange = (e) => {
    const value = e.target.value;
    setMgrSelection(value);

    if (value === NEW_MGR_OPTION) {
      setFormData(prev => ({ ...prev, mgr: '' }));
      return;
    }

    setFormData(prev => ({ ...prev, mgr: value }));
  };

  const filteredUsers = users.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         user.phone.includes(searchTerm);
    const matchesRole = !roleFilter || user.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'Admin':
        return 'bg-rose-100 text-rose-800';
      case 'Supervisor':
        return 'bg-sky-100 text-sky-800';
      case 'Driver':
        return 'bg-emerald-100 text-emerald-800';
      default:
        return 'bg-slate-100 text-slate-800';
    }
  };

  const getRoleIcon = (role) => {
    switch (role) {
      case 'Admin':
        return FaUserShield;
      case 'Supervisor':
        return FaUserTie;
      case 'Driver':
        return FaTruck;
      default:
        return FaUsers;
    }
  };

  const stats = [
    {
      label: 'Total Users',
      count: users.length,
      icon: FaUsers,
      color: 'primary',
      bgColor: 'bg-slate-100',
      textColor: 'text-slate-600'
    },
    {
      label: 'Admins',
      count: users.filter(u => u.role === 'Admin').length,
      icon: FaUserShield,
      color: 'red',
      bgColor: 'bg-rose-100',
      textColor: 'text-rose-600'
    },
    {
      label: 'Supervisors',
      count: users.filter(u => u.role === 'Supervisor').length,
      icon: FaUserTie,
      color: 'blue',
      bgColor: 'bg-sky-100',
      textColor: 'text-sky-600'
    },
    {
      label: 'Drivers',
      count: users.filter(u => u.role === 'Driver').length,
      icon: FaTruck,
      color: 'green',
      bgColor: 'bg-emerald-100',
      textColor: 'text-emerald-600'
    }
  ];

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <span className="text-indigo-600 mr-1.5">■</span>
          User Management
        </h1>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
        >
          + Add New User
        </button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Users</div>
          <div className="text-xl font-bold text-slate-800">{stats[0].count}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Admins</div>
          <div className="text-xl font-bold text-slate-800">{stats[1].count}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Supervisors</div>
          <div className="text-xl font-bold text-slate-800">{stats[2].count}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Drivers</div>
          <div className="text-xl font-bold text-slate-800">{stats[3].count}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search</label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name or phone..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Filter by Role</label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
            >
              <option value="">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Supervisor">Supervisor</option>
              <option value="Driver">Driver</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <Card title="Users List">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
              <tr>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Phone
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  MGR
                </th>
                {/* <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Status
                </th> */}
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan="6" className="px-6 py-4 text-center text-slate-500">
                    Loading users...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-4 text-center text-slate-500">
                    No users found
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const RoleIcon = getRoleIcon(user.role);
                  return (
                    <tr key={user._id} className="hover:bg-indigo-50/40 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <RoleIcon className="h-5 w-5 text-slate-400 mr-2" />
                          <div className="text-sm font-medium text-slate-800">{user.name}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-600">{user.phone}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getRoleBadgeColor(user.role)}`}>
                          {user.role}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-600">{user.mgr || '-'}</div>
                      </td>
                      {/* <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          onClick={() => handleToggleActive(user)}
                          className={`px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full cursor-pointer hover:opacity-80 transition-opacity ${
                            user.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {user.active ? 'Active' : 'Inactive'}
                        </button>
                      </td> */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex gap-3">
                          <button
                            onClick={() => handleEdit(user)}
                            className="text-slate-600 hover:text-slate-800 transition-colors"
                            title="Edit user"
                          >
                            <FaEdit />
                          </button>
                          <button
                            onClick={() => handleDelete(user._id)}
                            className="text-rose-600 hover:text-rose-800 transition-colors"
                            title="Deactivate user"
                          >
                            <FaTrash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add/Edit User Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          resetForm();
        }}
        title={editingUser ? 'Edit User' : 'Add New User'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Name *"
            type="text"
            name="name"
            value={formData.name}
            onChange={handleInputChange}
            error={errors.name}
            placeholder="Enter full name"
          />
          
          <Input
            label="Phone *"
            type="text"
            name="phone"
            value={formData.phone}
            onChange={handleInputChange}
            error={errors.phone}
            placeholder="10-digit phone number"
            maxLength="10"
          />
          
          <Input
            label={editingUser ? 'Password (leave blank to keep current)' : 'Password *'}
            type="password"
            name="password"
            value={formData.password}
            onChange={handleInputChange}
            error={errors.password}
            placeholder="Enter password"
          />
          
          <Select
            label="Role *"
            name="role"
            value={formData.role}
            onChange={handleInputChange}
            options={[
              { value: 'Driver', label: 'Driver' },
              { value: 'Supervisor', label: 'Supervisor' },
              { value: 'Admin', label: 'Admin' }
            ]}
          />

          <Select
            label="MGR"
            name="mgrSelect"
            value={mgrSelection}
            onChange={handleMgrSelectionChange}
            options={[
              { value: '', label: 'No MGR' },
              ...existingMgrOptions,
              { value: NEW_MGR_OPTION, label: '+ Create New MGR' }
            ]}
          />

          {mgrSelection === NEW_MGR_OPTION && (
            <Input
              label="New MGR"
              type="text"
              name="mgr"
              value={formData.mgr}
              onChange={handleInputChange}
              placeholder="Enter new manager name"
            />
          )}
          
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
              {loading ? 'Saving...' : (editingUser ? 'Update User' : 'Create User')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default UserManagement;
