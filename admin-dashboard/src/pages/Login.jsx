/**
 * Login Page
 * User authentication page
 */

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaPhone, FaLock } from 'react-icons/fa';
import { login } from '../services/authService';
import { toast } from 'react-toastify';
import Button from '../components/Button';

const Login = () => {
  const [formData, setFormData] = useState({ phone: '', password: '' });
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await login(formData.phone, formData.password);
      toast.success('Login successful!');
      navigate('/');
    } catch (error) {
      toast.error(error.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-600 via-indigo-700 to-indigo-800 px-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl shadow-2xl p-8">
        <div className="text-center mb-6">
          <div className="bg-indigo-600 w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-3">
            <FaLock className="text-white text-xl" />
          </div>
          <h1 className="text-xl font-bold text-slate-800 uppercase tracking-wider mb-1">Mahavir ERP</h1>
          <p className="text-slate-500 text-[11px]">Admin Dashboard</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-0.5 uppercase tracking-wider">
              Phone Number
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                <FaPhone className="text-slate-400 text-xs" />
              </div>
              <input
                type="text"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="10-digit phone number"
                maxLength="10"
                required
                className="w-full pl-7 px-2 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-0.5 uppercase tracking-wider">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                <FaLock className="text-slate-400 text-xs" />
              </div>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter password"
                required
                className="w-full pl-7 px-2 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="w-full py-2.5 bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-indigo-700 rounded-lg shadow-sm disabled:opacity-50 transition-colors">
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div className="mt-4 text-center text-[10px] text-slate-500">
         
        </div>
      </div>
    </div>
  );
};

export default Login;
