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
          sidebarOpen ? 'w-56' : 'w-16'
        } fixed h-screen z-20 shadow-soft`}
      >
        <div className="h-full flex flex-col">
          {/* Logo/Brand */}
          <div className={`flex items-center ${sidebarOpen ? 'justify-between px-4' : 'flex-col gap-2 px-2'} py-3`}>
            {sidebarOpen ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-gradient-to-br from-slate-700 to-slate-900 rounded-lg flex items-center justify-center">
                    <span className="text-white font-bold text-xs">CC</span>
                  </div>
                  <span className="text-sm font-bold text-slate-800">Coca-Cola ERP</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors"
                >
                  <FaTimes size={12} />
                </button>
              </>
            ) : (
              <>
                <div className="w-9 h-9 bg-gradient-to-br from-slate-700 to-slate-900 rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold text-xs">CC</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors"
                  title="Expand sidebar"
                >
                  <FaBars size={14} />
                </button>
              </>
            )}
          </div>

          {/* Navigation */}
          <nav className={`flex-1 overflow-y-auto py-2 custom-scrollbar ${sidebarOpen ? 'px-2' : 'px-1.5'}`}>
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative group flex items-center ${sidebarOpen ? 'gap-3 px-3' : 'justify-center'} py-2.5 my-0.5 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-slate-800 text-white shadow-soft'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                  title={!sidebarOpen ? item.label : ''}
                >
                  <Icon 
                    className={`flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-700'}`} 
                    size={18} 
                  />
                  {sidebarOpen && <span className="text-sm font-medium truncate">{item.label}</span>}
                  
                  {/* Tooltip for collapsed state */}
                  {!sidebarOpen && (
                    <div className="absolute left-full ml-2 px-2 py-1 bg-slate-800 text-white text-xs rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-lg">
                      {item.label}
                      <div className="absolute left-0 top-1/2 -translate-x-1 -translate-y-1/2 border-4 border-transparent border-r-slate-800"></div>
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Toggle Button (when collapsed) & User Section */}
          <div className="border-t border-slate-100">
            {/* Expand button when collapsed */}
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="w-full flex items-center justify-center py-2.5 text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors"
                title="Expand sidebar"
              >
                <FaBars size={14} />
              </button>
            )}
            
            {/* User & Logout */}
            <div className={`${sidebarOpen ? 'px-3 py-2' : 'px-1.5 py-2'}`}>
              {sidebarOpen ? (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center text-white font-semibold text-xs">
                      A
                    </div>
                    <span className="text-xs font-medium text-slate-600">Admin</span>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                    title="Logout"
                  >
                    <FaSignOutAlt size={14} />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center text-white font-semibold text-xs">
                    A
                  </div>
                  <button
                    onClick={handleLogout}
                    className="relative group p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                    title="Logout"
                  >
                    <FaSignOutAlt size={14} />
                    {/* Tooltip */}
                    <div className="absolute left-full ml-2 px-2 py-1 bg-slate-800 text-white text-xs rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-lg">
                      Logout
                      <div className="absolute left-0 top-1/2 -translate-x-1 -translate-y-1/2 border-4 border-transparent border-r-slate-800"></div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 transition-all duration-300 ${sidebarOpen ? 'ml-56' : 'ml-16'}`}>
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
