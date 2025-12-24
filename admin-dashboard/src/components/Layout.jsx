/**
 * Layout Component
 * Main layout wrapper with sidebar and header - Spreadsheet Theme (Black/White/Pink)
 */

import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FaHome, FaBox, FaTruck, FaUsers, FaStore, FaCubes, FaChartBar, FaBars, FaTimes, FaSignOutAlt, FaMoneyBillWave, FaWarehouse, FaFilePdf, FaMoneyCheck, FaCreditCard, FaCalendarCheck, FaFileInvoiceDollar, FaReceipt, FaCashRegister, FaClipboardList, FaRecycle, FaShippingFast } from 'react-icons/fa';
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
    { path: '/driver-loads', label: 'Driver Loads', icon: FaShippingFast },
    { path: '/driver-load-builder', label: 'Create Driver Load', icon: FaShippingFast },
    { path: '/users', label: 'User Management', icon: FaUsers },
    { path: '/retailers', label: 'Retailers', icon: FaStore },
    { path: '/wholesalers', label: 'Wholesalers', icon: FaWarehouse },
    { path: '/products', label: 'Products', icon: FaCubes },
    { path: '/cash-reconciliation', label: 'Cash Reconciliation', icon: FaMoneyBillWave },
    { path: '/driver-collections', label: 'Driver Collections', icon: FaClipboardList },
    { path: '/cheques', label: 'Cheque Management', icon: FaMoneyCheck },
    { path: '/credit-management', label: 'Credit Management', icon: FaCreditCard },
    { path: '/credit-collections', label: 'Credit Collections', icon: FaCreditCard },
    { path: '/cash-collections', label: 'Cash Collections', icon: FaMoneyBillWave },
    { path: '/attendance', label: 'Attendance', icon: FaCalendarCheck },
    { path: '/salary', label: 'Salary (Old)', icon: FaFileInvoiceDollar },
    { path: '/salary-new', label: 'Salary Management', icon: FaFileInvoiceDollar },
    { path: '/expenses', label: 'Expense Tracking', icon: FaReceipt },
    { path: '/counter-sales', label: 'Counter Sales', icon: FaCashRegister },
    { path: '/picklist-extraction', label: 'PickList Extraction', icon: FaFilePdf },
    { path: '/picklist-management', label: 'PickList (Old)', icon: FaFilePdf },
    { path: '/rgb-reconciliation', label: 'RGB Reconciliation', icon: FaRecycle },
    { path: '/driver-performance', label: 'Driver Performance', icon: FaChartBar },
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
    <div className="min-h-screen bg-white flex">
      {/* Spreadsheet Sidebar - Black/White Theme */}
      <aside
        className={`border-r-2 border-black flex-shrink-0 ${
          sidebarOpen ? 'w-52' : 'w-14'
        } fixed h-screen z-20 bg-white`}
      >
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className={`flex items-center ${sidebarOpen ? 'justify-between px-3' : 'flex-col gap-1 px-2'} py-2 border-b-2 border-black bg-black`}>
            {sidebarOpen ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 bg-rose-600 flex items-center justify-center">
                    <span className="text-white font-bold text-[10px]">ME</span>
                  </div>
                  <span className="text-[11px] font-bold text-white uppercase tracking-wide">Mahavir ERP</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="text-white hover:text-rose-300 p-1"
                >
                  <FaTimes size={10} />
                </button>
              </>
            ) : (
              <>
                <div className="w-6 h-6 bg-rose-600 flex items-center justify-center">
                  <span className="text-white font-bold text-[10px]">ME</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="text-white hover:text-rose-300 p-1 mt-1"
                  title="Expand"
                >
                  <FaBars size={10} />
                </button>
              </>
            )}
          </div>

          {/* Navigation - Spreadsheet Style */}
          <nav className={`flex-1 overflow-y-auto ${sidebarOpen ? '' : ''}`}>
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative group flex items-center ${sidebarOpen ? 'gap-2 px-3' : 'justify-center'} py-1.5 border-b border-gray-200 ${
                    isActive
                      ? 'bg-rose-100 border-l-3 border-l-rose-600 text-black font-bold'
                      : 'text-gray-700 hover:bg-rose-50'
                  }`}
                  title={!sidebarOpen ? item.label : ''}
                >
                  <Icon 
                    className={`flex-shrink-0 ${isActive ? 'text-rose-600' : 'text-gray-500'}`}
                    size={12} 
                  />
                  {sidebarOpen && <span className="text-[11px] truncate">{item.label}</span>}
                  
                  {/* Tooltip */}
                  {!sidebarOpen && (
                    <div className="absolute left-full ml-2 px-2 py-1 bg-black text-white text-[10px] opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50">
                      {item.label}
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User & Logout */}
          <div className={`${sidebarOpen ? 'px-2 py-2 border-t-2 border-black' : 'px-1 py-2'} bg-gray-100`}>
            {sidebarOpen ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 bg-black flex items-center justify-center text-white font-bold text-[10px]">
                    {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[11px] font-bold text-black truncate">{user?.name || 'Admin'}</span>
                    <span className="text-[10px] text-gray-600 truncate">{user?.role || 'Admin'}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1 text-black hover:bg-rose-100 hover:text-rose-600 border border-black"
                  title="Logout"
                >
                  <FaSignOutAlt size={12} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-6 h-6 bg-black flex items-center justify-center text-white font-bold text-[10px]">
                  {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                <button
                  onClick={handleLogout}
                  className="relative group p-1 text-black hover:text-rose-600"
                  title="Logout"
                >
                  <FaSignOutAlt size={11} />
                  <div className="absolute left-full ml-2 px-2 py-1 bg-black text-white text-[10px] opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50">
                    Logout
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 ${sidebarOpen ? 'ml-52' : 'ml-14'}`}>
        {/* Header Bar */}
        <div className="h-8 bg-black text-white flex items-center justify-between px-4 border-b-2 border-gray-300">
          <span className="text-[11px] font-bold uppercase tracking-wider">Mahavir Enterprise</span>
          <div className="flex items-center gap-3">
            <span className="text-[10px]">{user?.name || 'Admin'}</span>
            <span className="text-[10px] bg-rose-600 px-2 py-0.5">{user?.role || 'Admin'}</span>
          </div>
        </div>
        
        {/* Content Area */}
        <main className="flex-1 p-3 overflow-x-auto bg-gray-50">
          <Outlet />
        </main>
        
        {/* Status Bar */}
        <div className="h-6 bg-white border-t-2 border-black flex items-center justify-between px-4 text-[10px] text-gray-600">
          <span>Ready</span>
          <span>Mahavir ERP v1.0 | {new Date().toLocaleDateString('en-IN')}</span>
        </div>
      </div>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-10 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
};

export default Layout;
