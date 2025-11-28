/**
 * Layout Component
 * Main layout wrapper with sidebar and header - Slate Theme
 */

import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FaHome, FaBox, FaTruck, FaUsers, FaStore, FaCubes, FaChartBar, FaBars, FaTimes, FaSignOutAlt, FaMoneyBillWave, FaWarehouse, FaFilePdf, FaMoneyCheck, FaCreditCard, FaCalendarCheck, FaFileInvoiceDollar, FaReceipt, FaCashRegister, FaClipboardList, FaRecycle } from 'react-icons/fa';
import { logout, getStoredUser } from '../services/authService';
import { toast } from 'react-toastify';

const Layout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const user = getStoredUser();

  const menuItems = [
    { path: '/', label: 'Dashboard', icon: FaHome },
    { path: '/stock-intake', label: 'Purchase', icon: FaBox },
    { path: '/dispatch', label: 'Driver Dispatch', icon: FaTruck },
    { path: '/users', label: 'User Management', icon: FaUsers },
    { path: '/retailers', label: 'Retailers', icon: FaStore },
    { path: '/wholesalers', label: 'Wholesalers', icon: FaWarehouse },
    { path: '/products', label: 'Products', icon: FaCubes },
    { path: '/cash-reconciliation', label: 'Cash Reconciliation', icon: FaMoneyBillWave },
    { path: '/driver-collections', label: 'Driver Collections', icon: FaClipboardList },
    { path: '/cheques', label: 'Cheque Management', icon: FaMoneyCheck },
    { path: '/credit-management', label: 'Credit Management', icon: FaCreditCard },
    { path: '/attendance', label: 'Attendance', icon: FaCalendarCheck },
    { path: '/salary', label: 'Salary (Old)', icon: FaFileInvoiceDollar },
    { path: '/salary-new', label: 'Salary Management', icon: FaFileInvoiceDollar },
    { path: '/expenses', label: 'Expense Tracking', icon: FaReceipt },
    { path: '/counter-sales', label: 'Counter Sales', icon: FaCashRegister },
    { path: '/picklist-extraction', label: 'PickList (Old)', icon: FaFilePdf },
    { path: '/picklist-management', label: 'PickList Management', icon: FaFilePdf },
    { path: '/rgb-reconciliation', label: 'RGB Reconciliation', icon: FaRecycle },
    { path: '/reports', label: 'Reports', icon: FaChartBar },
  ];

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Logged out successfully');
      navigate('/login');
    } catch (error) {
      toast.error('Logout failed');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Modern Sidebar */}
      <aside
        className={`bg-white border-r border-slate-200 transition-all duration-300 flex-shrink-0 ${
          sidebarOpen ? 'w-64' : 'w-0 lg:w-20'
        } overflow-hidden fixed h-screen z-20 shadow-soft`}
      >
        <div className={`p-4 h-full flex flex-col ${sidebarOpen ? 'w-64' : 'w-20'}`}>
          {/* Logo/Brand with Toggle */}
          <div className="flex items-center justify-between mb-4 px-2">
            {sidebarOpen ? (
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-gradient-to-br from-slate-700 to-slate-900 rounded-lg flex items-center justify-center shadow-soft">
                  <span className="text-white font-bold text-xs">CC</span>
                </div>
                <h1 className="text-base font-bold text-slate-800">Coca-Cola ERP</h1>
              </div>
            ) : (
              <div className="w-8 h-8 bg-gradient-to-br from-slate-700 to-slate-900 rounded-lg flex items-center justify-center shadow-soft mx-auto">
                <span className="text-white font-bold text-xs">CC</span>
              </div>
            )}
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-slate-500 hover:text-slate-700 hover:bg-slate-100 p-1.5 rounded-lg transition-colors"
              title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            >
              {sidebarOpen ? <FaTimes size={14} /> : <FaBars size={14} />}
            </button>
          </div>

          {/* Navigation */}
          <nav className="space-y-1 overflow-y-auto flex-1 pr-2 custom-scrollbar">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-200 group ${
                    isActive
                      ? 'bg-slate-800 text-white font-medium shadow-soft'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                  title={item.label}
                >
                  <Icon 
                    className={`flex-shrink-0 transition-transform group-hover:scale-110 ${
                      isActive ? 'text-white' : 'text-slate-500'
                    }`} 
                    size={16} 
                  />
                  {sidebarOpen && <span className="whitespace-nowrap text-sm">{item.label}</span>}
                </Link>
              );
            })}
          </nav>

          {/* User & Logout at Bottom */}
          <div className="border-t border-slate-200 pt-3 mt-2">
            {sidebarOpen ? (
              <div className="flex items-center justify-between px-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center text-white font-semibold text-xs">
                    A
                  </div>
                  <span className="text-xs font-medium text-slate-700">Admin</span>
                </div>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 px-2 py-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors text-xs"
                  title="Logout"
                >
                  <FaSignOutAlt size={12} />
                  <span>Logout</span>
                </button>
              </div>
            ) : (
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center p-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                title="Logout"
              >
                <FaSignOutAlt size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 transition-all duration-300 ${sidebarOpen ? 'ml-64' : 'ml-0 lg:ml-20'}`}>
        {/* Modern Header */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between flex-shrink-0 shadow-soft sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-slate-600 hover:text-slate-800 hover:bg-slate-100 p-2 rounded-xl transition-colors"
            >
              <FaBars size={20} />
            </button>
            
            {/* Search Bar */}
            <div className="hidden md:flex items-center bg-slate-100 rounded-xl px-4 py-2.5 w-80 border border-slate-200 focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-200 transition-all">
              <input
                type="text"
                placeholder="Search..."
                className="bg-transparent border-none outline-none text-sm text-slate-700 placeholder-slate-400 w-full font-medium"
              />
            </div>
          </div>

          {/* User Profile & Actions */}
          <div className="flex items-center gap-4">
            {/* User Info */}
            <div className="hidden md:block text-right">
              <p className="text-sm font-semibold text-slate-800">{user?.name}</p>
              <p className="text-xs text-slate-500">{user?.role}</p>
            </div>
            
            {/* User Avatar */}
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center text-white font-semibold text-sm shadow-soft">
              {user?.name?.charAt(0)?.toUpperCase()}
            </div>
            
            {/* Logout Button */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition-all duration-200 font-medium text-sm border border-slate-200"
            >
              <FaSignOutAlt size={14} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 overflow-x-auto bg-slate-50">
          <Outlet />
        </main>
      </div>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-10 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      
      {/* Custom Scrollbar Styles */}
      <style jsx>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #CBD5E1;
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #94A3B8;
        }
      `}</style>
    </div>
  );
};

export default Layout;
