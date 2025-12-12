/**
 * Layout Component
 * Main layout wrapper with sidebar and header - Slate Theme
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
    <div className="min-h-screen bg-[#f5f5f5] flex">
      {/* TRUE Excel Sidebar */}
      <aside
        className={`border-r border-[#d4d4d4] flex-shrink-0 ${
          sidebarOpen ? 'w-56' : 'w-16'
        } fixed h-screen z-20`}
        style={{
          background: 'linear-gradient(to bottom, #f9f9f9 0%, #f0f0f0 100%)'
        }}
      >
        <div className="h-full flex flex-col">
          {/* Logo/Brand - Excel Ribbon Style */}
          <div className={`flex items-center ${sidebarOpen ? 'justify-between px-3' : 'flex-col gap-1 px-2'} py-2 border-b border-[#d4d4d4] bg-white`}>
            {sidebarOpen ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-[#0078d4] flex items-center justify-center" style={{boxShadow: '0 1px 2px rgba(0,0,0,0.2)'}}>
                    <span className="text-white font-bold text-xs">CC</span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#444]">Coca-Cola ERP</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="text-[#666] hover:bg-[#e7f4ff] p-1.5"
                >
                  <FaTimes size={10} />
                </button>
              </>
            ) : (
              <>
                <div className="w-7 h-7 bg-[#0078d4] flex items-center justify-center" style={{boxShadow: '0 1px 2px rgba(0,0,0,0.2)'}}>
                  <span className="text-white font-bold text-xs">CC</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="text-[#666] hover:bg-[#e7f4ff] p-1.5 mt-2"
                  title="Expand sidebar"
                >
                  <FaBars size={10} />
                </button>
              </>
            )}
          </div>

          {/* Navigation - Excel Ribbon Style */}
          <nav className={`flex-1 overflow-y-auto py-0 ${sidebarOpen ? 'px-0' : 'px-0'}`}>
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative group flex items-center ${sidebarOpen ? 'gap-2 px-3' : 'justify-center'} py-2 border-b border-[#e0e0e0] ${
                    isActive
                      ? 'bg-[#cce8ff] border-l-2 border-l-[#0078d4] text-black font-semibold'
                      : 'text-[#444] hover:bg-[#e7f4ff]'
                  }`}
                  title={!sidebarOpen ? item.label : ''}
                  style={isActive ? {boxShadow: 'inset 0 0 0 1px #0078d4'} : {}}
                >
                  <Icon 
                    className={`flex-shrink-0 ${isActive ? 'text-[#0078d4]' : 'text-[#666]'}`}
                    size={14} 
                  />
                  {sidebarOpen && <span className="text-[11px] truncate">{item.label}</span>}
                  
                  {/* Excel Tooltip */}
                  {!sidebarOpen && (
                    <div className="absolute left-full ml-2 px-3 py-1.5 bg-[#444] text-white text-[10px] opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50 shadow-lg">
                      {item.label}
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User & Logout at Bottom - Excel Style */}
          <div className={`${sidebarOpen ? 'px-2 py-2 border-t border-[#d4d4d4]' : 'px-1 py-2'} bg-white`}>
            {sidebarOpen ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-[#0078d4] flex items-center justify-center text-white font-bold text-[12px]" style={{boxShadow: '0 1px 2px rgba(0,0,0,0.1)'}}>
                    {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] font-medium text-[#000] truncate">{user?.name || 'Admin'}</span>
                    <span className="text-[11px] text-[#000] truncate">{user?.role || 'Admin'}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-[#000] hover:bg-[#e7f4ff] hover:text-[#0078d4] border border-[#d4d4d4] btn"
                  title="Logout"
                >
                  <FaSignOutAlt size={14} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-7 h-7 bg-[#0078d4] flex items-center justify-center text-white font-bold text-[12px]" style={{boxShadow: '0 1px 2px rgba(0,0,0,0.1)'}}>
                  {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                <button
                  onClick={handleLogout}
                  className="relative group p-1 text-[#000] hover:bg-[#e7f4ff] hover:text-[#0078d4]"
                  title="Logout"
                >
                  <FaSignOutAlt size={13} />
                  {/* Tooltip */}
                  <div className="absolute left-full ml-2 px-2 py-1 bg-[#444] text-white text-[10px] opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50" style={{boxShadow: '0 2px 8px rgba(0,0,0,0.3)'}}>
                    Logout
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area - Excel Worksheet Style */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 ${sidebarOpen ? 'ml-56' : 'ml-16'}`}>
        {/* Excel Toolbar */}
        <div className="excel-toolbar">
          <span className="text-[13px] font-semibold text-[#000]">{user?.name || 'Admin'}</span>
          <span className="text-[12px] text-[#000]">|</span>
          <span className="text-[12px] text-[#000]">{user?.role || 'Administrator'}</span>
        </div>
        
        {/* Excel Worksheet Content */}
        <main className="flex-1 p-4 overflow-x-auto bg-[#f5f5f5]">
          <Outlet />
        </main>
        
        {/* Excel Status Bar */}
        <div className="excel-statusbar">
          <span>Ready</span>
          <span>Mahavir ERP v1.0</span>
        </div>
      </div>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/20 z-10 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
};

export default Layout;
