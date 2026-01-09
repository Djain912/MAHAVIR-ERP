/**
 * Layout Component
 * Main layout wrapper with sidebar and header - Spreadsheet Theme (Black/White/Pink)
 * KEYBOARD SHORTCUTS: Alt+1-9,0 for menu navigation, Alt+S to toggle sidebar, Alt+L to logout
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FaHome, FaBox, FaTruck, FaUsers, FaStore, FaCubes, FaChartBar, FaBars, FaTimes, FaSignOutAlt, FaMoneyBillWave, FaWarehouse, FaFilePdf, FaMoneyCheck, FaCreditCard, FaCalendarCheck, FaFileInvoiceDollar, FaReceipt, FaCashRegister, FaClipboardList, FaRecycle, FaShippingFast, FaKeyboard } from 'react-icons/fa';
import { logout, getStoredUser } from '../services/authService';
import { toast } from 'react-toastify';

const Layout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const user = getStoredUser();

  const menuItems = [
    { path: '/', label: 'Dashboard', icon: FaHome, shortcut: '1' },
    { path: '/stock-intake', label: 'Purchase', icon: FaBox, shortcut: '2' },
    { path: '/driver-performance', label: 'Driver Performance', icon: FaChartBar, shortcut: 'D' },
    // { path: '/driver-loads', label: 'Driver Loads', icon: FaShippingFast, shortcut: '3' },
    { path: '/driver-load-builder', label: 'Create Driver Load', icon: FaShippingFast, shortcut: '4' },
    { path: '/users', label: 'User Management', icon: FaUsers, shortcut: '5' },
    { path: '/retailers', label: 'Retailers', icon: FaStore, shortcut: '6' },
    { path: '/wholesalers', label: 'Wholesalers', icon: FaWarehouse, shortcut: '7' },
    { path: '/products', label: 'Products', icon: FaCubes, shortcut: '8' },
    { path: '/cash-reconciliation', label: 'Cash Reconciliation', icon: FaMoneyBillWave, shortcut: '9' },
    { path: '/driver-collections', label: 'Driver Collections', icon: FaClipboardList, shortcut: '0' },
    { path: '/cheques', label: 'Cheque Management', icon: FaMoneyCheck, shortcut: 'Q' },
    { path: '/credit-management', label: 'Credit Management', icon: FaCreditCard, shortcut: 'W' },
    { path: '/cash-collections', label: 'Cash Collections', icon: FaMoneyBillWave, shortcut: 'E' },
    { path: '/attendance', label: 'Attendance', icon: FaCalendarCheck, shortcut: 'A' },
    { path: '/salary-new', label: 'Salary Management', icon: FaFileInvoiceDollar, shortcut: 'D' },
    { path: '/expenses', label: 'Expense Tracking', icon: FaReceipt, shortcut: 'X' },
    { path: '/counter-sales', label: 'Counter Sales', icon: FaCashRegister, shortcut: 'C' },
      { path: '/picklist-extraction', label: 'PickList Extraction', icon: FaFilePdf },
    { path: '/rgb-reconciliation', label: 'RGB Reconciliation', icon: FaRecycle, shortcut: 'R' },
    { path: '/reports', label: 'Reports', icon: FaChartBar, shortcut: 'P' },
  ];

  // Global keyboard shortcuts for navigation
  const handleGlobalKeyDown = useCallback((e) => {
    // Don't trigger if user is typing in input/textarea/select
    const tagName = e.target.tagName.toLowerCase();
    const isInputElement = tagName === 'input' || tagName === 'select' || tagName === 'textarea';
    
    // F1 = Show shortcuts help
    if (e.key === 'F1' && !e.altKey && !e.ctrlKey) {
      e.preventDefault();
      setShowShortcutsHelp(prev => !prev);
      return;
    }
    
    // Escape = Close shortcuts help
    if (e.key === 'Escape' && showShortcutsHelp) {
      setShowShortcutsHelp(false);
      return;
    }
    
    // Alt+S = Toggle sidebar
    if (e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      setSidebarOpen(prev => !prev);
      return;
    }
    
    // Alt+L = Logout
    if (e.altKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      handleLogout();
      return;
    }
    
    // Alt + Number/Letter = Navigate to menu item
    if (e.altKey && !isInputElement) {
      const pressedKey = e.key.toUpperCase();
      const menuItem = menuItems.find(item => item.shortcut === pressedKey);
      
      if (menuItem) {
        e.preventDefault();
        navigate(menuItem.path);
        // toast.info(`Navigating to ${menuItem.label}`, { autoClose: 1000 });
      }
    }
  }, [navigate, showShortcutsHelp]);

  useEffect(() => {
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleGlobalKeyDown]);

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

          {/* Navigation - Spreadsheet Style with Keyboard Shortcuts */}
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
                  title={!sidebarOpen ? `${item.label} (Alt+${item.shortcut})` : `Alt+${item.shortcut}`}
                >
                  <Icon 
                    className={`flex-shrink-0 ${isActive ? 'text-rose-600' : 'text-gray-500'}`}
                    size={12} 
                  />
                  {sidebarOpen && (
                    <>
                      <span className="text-[11px] truncate flex-1">{item.label}</span>
                      <kbd className="text-[9px] px-1 bg-gray-200 rounded font-mono text-gray-600 ml-auto">{item.shortcut}</kbd>
                    </>
                  )}
                  
                  {/* Tooltip */}
                  {!sidebarOpen && (
                    <div className="absolute left-full ml-2 px-2 py-1 bg-black text-white text-[10px] opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50">
                      {item.label} <kbd className="ml-1 px-1 bg-gray-700 rounded text-[9px]">Alt+{item.shortcut}</kbd>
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
            <button
              onClick={() => setShowShortcutsHelp(true)}
              className="text-[10px] bg-gray-800 hover:bg-gray-700 px-2 py-0.5 rounded flex items-center gap-1"
              title="Keyboard Shortcuts (F1)"
            >
              <FaKeyboard size={10} /> F1
            </button>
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

      {/* Keyboard Shortcuts Help Modal */}
      {showShortcutsHelp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowShortcutsHelp(false)}>
          <div className="bg-white rounded-lg border-2 border-black max-w-2xl w-full mx-4 max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-black text-white px-4 py-2 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FaKeyboard /> Keyboard Shortcuts
              </h3>
              <button onClick={() => setShowShortcutsHelp(false)} className="text-white/80 hover:text-white">
                <FaTimes size={14} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto max-h-[60vh]">
              {/* Global Shortcuts */}
              <div className="mb-4">
                <h4 className="text-xs font-bold text-gray-800 mb-2 border-b border-gray-300 pb-1">GLOBAL SHORTCUTS</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between bg-gray-50 px-2 py-1 rounded">
                    <span>Toggle Sidebar</span>
                    <kbd className="px-2 py-0.5 bg-gray-200 rounded font-mono">Alt+S</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-50 px-2 py-1 rounded">
                    <span>Show This Help</span>
                    <kbd className="px-2 py-0.5 bg-gray-200 rounded font-mono">F1</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-50 px-2 py-1 rounded">
                    <span>Logout</span>
                    <kbd className="px-2 py-0.5 bg-gray-200 rounded font-mono">Alt+L</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-50 px-2 py-1 rounded">
                    <span>Close Modal/Cancel</span>
                    <kbd className="px-2 py-0.5 bg-gray-200 rounded font-mono">Esc</kbd>
                  </div>
                </div>
              </div>
              
              {/* Navigation Shortcuts */}
              <div>
                <h4 className="text-xs font-bold text-gray-800 mb-2 border-b border-gray-300 pb-1">NAVIGATION (Alt + Key)</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {menuItems.map(item => (
                    <div key={item.path} className={`flex items-center justify-between px-2 py-1 rounded ${location.pathname === item.path ? 'bg-rose-100' : 'bg-gray-50'}`}>
                      <span className="flex items-center gap-2">
                        <item.icon size={10} className="text-gray-500" />
                        {item.label}
                      </span>
                      <kbd className="px-2 py-0.5 bg-gray-200 rounded font-mono">Alt+{item.shortcut}</kbd>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Page-specific shortcuts hint */}
              <div className="mt-4 p-2 bg-blue-50 border border-blue-200 rounded text-xs text-blue-800">
                <strong>Tip:</strong> Some pages have additional shortcuts. Look for <kbd className="px-1 bg-blue-100 rounded">+</kbd> or <kbd className="px-1 bg-blue-100 rounded">Insert</kbd> to add new entries, and <kbd className="px-1 bg-blue-100 rounded">Ctrl+S</kbd> to save.
              </div>
            </div>
            <div className="bg-gray-100 px-4 py-2 border-t border-gray-300 text-center">
              <span className="text-[10px] text-gray-600">Press <kbd className="px-1 bg-gray-200 rounded">Esc</kbd> or click outside to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
