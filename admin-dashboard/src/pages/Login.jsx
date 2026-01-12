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
    <div className="min-h-screen flex items-center justify-center bg-black px-4">
      <div className="max-w-md w-full bg-white border-2 border-black p-6">
        <div className="text-center mb-6">
          <div className="bg-black w-14 h-14 flex items-center justify-center mx-auto mb-3">
            <FaLock className="text-white text-xl" />
          </div>
          <h1 className="text-xl font-bold text-black uppercase tracking-wider mb-1">Mahavir ERP</h1>
          <p className="text-gray-500 text-[11px]">Admin Dashboard</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5 uppercase">
              Phone Number
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                <FaPhone className="text-gray-400 text-xs" />
              </div>
              <input
                type="text"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="10-digit phone number"
                maxLength="10"
                required
                className="w-full pl-7 px-2 py-1.5 text-sm border border-black focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5 uppercase">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                <FaLock className="text-gray-400 text-xs" />
              </div>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter password"
                required
                className="w-full pl-7 px-2 py-1.5 text-sm border border-black focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="w-full py-2 bg-black text-white text-[11px] font-bold uppercase tracking-wider hover:bg-gray-800 disabled:opacity-50">
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div className="mt-4 text-center text-[10px] text-gray-500">
          <p className="mb-1">Default credentials:</p>
          <p className="font-mono text-[10px] bg-gray-100 px-2 py-0.5 border border-black mb-1">Admin: 9999999999 / admin123</p>
          <p className="font-mono text-[10px] bg-gray-100 px-2 py-0.5 border border-black">Driver: 9876543210 / driver123</p>
        </div>
      </div>
    </div>
  );
};

export default Login;
