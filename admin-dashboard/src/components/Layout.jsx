/**
 * Layout Component
 * Main layout wrapper with sidebar and header - Spreadsheet Theme (Black/White/Pink)
 * KEYBOARD SHORTCUTS: Alt+1-9,0 for menu navigation, Alt+S to toggle sidebar, Alt+L to logout
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FaHome, FaBox, FaTruck, FaUsers, FaStore, FaCubes, FaChartBar, FaBars, FaTimes, FaSignOutAlt, FaMoneyBillWave, FaWarehouse, FaFilePdf, FaMoneyCheck, FaCreditCard, FaCalendarCheck, FaFileInvoiceDollar, FaReceipt, FaCashRegister, FaClipboardList, FaRecycle, FaShippingFast, FaKeyboard, FaChevronDown, FaChevronRight, FaUsersCog } from 'react-icons/fa';
import { logout, getStoredUser } from '../services/authService';
import { toast } from 'react-toastify';

const Layout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState({ userManagement: false });
  const location = useLocation();
  const navigate = useNavigate();
  const user = getStoredUser();

  // Check if current path is in User Management group
  const isUserManagementActive = ['/retailers', '/wholesalers', '/users'].includes(location.pathname);
  
  // Auto-expand User Management menu if a child route is active
  useEffect(() => {
    if (isUserManagementActive) {
      setExpandedMenus(prev => ({ ...prev, userManagement: true }));
    }
  }, [isUserManagementActive]);

  const menuItems = [
    { path: '/', label: 'Dashboard', icon: FaHome, shortcut: '' },
    { path: '/stock-intake', label: 'Purchase', icon: FaBox, shortcut: '' },
    { path: '/products', label: 'Floor Stock', icon: FaCubes, shortcut: '8' },
    // { path: '/driver-loads', label: 'Driver Loads', icon: FaShippingFast, shortcut: '3' },
    { path: '/driver-load-builder', label: 'Upload Check-In +', icon: FaShippingFast, shortcut: '1' },
    { path: '/driver-collections', label: 'Driver Settlement', icon: FaClipboardList, shortcut: '2' },
    { path: '/credit-management', label: 'Credit Management', icon: FaCreditCard, shortcut: '3' },
    { path: '/cheques', label: 'Cheque Management', icon: FaMoneyCheck, shortcut: 'Q' },
    { path: '/cash-collections', label: 'Cash Collections', icon: FaMoneyBillWave, shortcut: 'W' },
    { path: '/counter-sales', label: 'Counter Sales', icon: FaCashRegister, shortcut: 'E' },
    { path: '/expenses', label: 'Expense Tracking', icon: FaReceipt, shortcut: 'A' },
    { path: '/rgb-reconciliation', label: 'Driver Short/More', icon: FaRecycle, shortcut: '-' },


   
    // { path: '/cash-reconciliation', label: 'Cash Reconciliation', icon: FaMoneyBillWave, shortcut: '9' },
 
    { path: '/attendance', label: 'Attendance', icon: FaCalendarCheck, shortcut: '' },
    { path: '/salary-new', label: 'Salary Management', icon: FaFileInvoiceDollar, shortcut: '' },
    // { path: '/picklist-extraction', label: 'PickList Extraction', icon: FaFilePdf },
    { path: '/driver-performance', label: 'Driver Performance', icon: FaChartBar, shortcut: '' },
    // { path: '/reports', label: 'Reports', icon: FaChartBar, shortcut: 'P' },
    { path: '/analytics', label: 'Business Analytics', icon: FaChartBar, shortcut: 'B' },
     // User Management Group
    { 
      type: 'group', 
      label: 'User Management', 
      icon: FaUsersCog, 
      key: 'userManagement',
      children: [
        { path: '/retailers', label: 'Retailers', icon: FaStore, shortcut: '6' },
        { path: '/wholesalers', label: 'Wholesalers', icon: FaWarehouse, shortcut: '7' },
        { path: '/users', label: 'User Management', icon: FaUsers, shortcut: '5' },
      ]
    },
  ];

  // Flatten menu items for keyboard shortcuts
  const flatMenuItems = menuItems.flatMap(item => 
    item.type === 'group' ? item.children : [item]
  ).filter(item => item.shortcut);

  const toggleMenu = (key) => {
    setExpandedMenus(prev => ({ ...prev, [key]: !prev[key] }));
  };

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
      const menuItem = flatMenuItems.find(item => item.shortcut === pressedKey);
      
      if (menuItem) {
        e.preventDefault();
        navigate(menuItem.path);
        // toast.info(`Navigating to ${menuItem.label}`, { autoClose: 1000 });
      }
    }
  }, [navigate, showShortcutsHelp, flatMenuItems]);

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
      {/* Sidebar - Black/White Theme */}
      <aside
        className={`border-r border-black flex-shrink-0 ${
          sidebarOpen ? 'w-56' : 'w-14'
        } fixed h-screen z-20 bg-white transition-all duration-150`}
      >
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className={`flex items-center ${sidebarOpen ? 'justify-between px-4' : 'flex-col gap-2 px-2'} py-3 border-b border-black bg-black`}>
            {sidebarOpen ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 bg-white flex items-center justify-center">
                    <span className="text-black font-bold text-xs">ME</span>
                  </div>
                  <span className="text-sm font-bold text-white uppercase tracking-wider">Mahavir ERP</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="text-white hover:text-gray-300 p-1"
                >
                  <FaTimes size={12} />
                </button>
              </>
            ) : (
              <>
                <div className="w-7 h-7 bg-white flex items-center justify-center">
                  <span className="text-black font-bold text-xs">ME</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="text-white hover:text-gray-300 p-1"
                  title="Expand"
                >
                  <FaBars size={12} />
                </button>
              </>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto py-1">
            {menuItems.map((item) => {
              // Handle grouped menu items
              if (item.type === 'group') {
                const Icon = item.icon;
                const isExpanded = expandedMenus[item.key];
                const hasActiveChild = item.children.some(child => location.pathname === child.path);
                
                return (
                  <div key={item.key}>
                    {/* Group Header */}
                    <button
                      onClick={() => toggleMenu(item.key)}
                      className={`w-full relative group flex items-center ${sidebarOpen ? 'gap-3 px-4' : 'justify-center'} py-2 border-b border-gray-200 ${
                        hasActiveChild
                          ? 'bg-gray-800 text-white font-semibold'
                          : 'text-black hover:bg-gray-100'
                      }`}
                      title={!sidebarOpen ? item.label : ''}
                    >
                      <Icon 
                        className={`flex-shrink-0 ${hasActiveChild ? 'text-white' : 'text-gray-600'}`}
                        size={14} 
                      />
                      {sidebarOpen && (
                        <>
                          <span className="text-sm truncate flex-1 text-left">{item.label}</span>
                          {isExpanded ? <FaChevronDown size={10} /> : <FaChevronRight size={10} />}
                        </>
                      )}
                      
                      {/* Tooltip for collapsed sidebar */}
                      {!sidebarOpen && (
                        <div className="absolute left-full ml-2 px-2 py-1 bg-black text-white text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50">
                          {item.label}
                        </div>
                      )}
                    </button>
                    
                    {/* Group Children */}
                    {(isExpanded || !sidebarOpen) && (
                      <div className={`${sidebarOpen ? 'bg-gray-50' : ''}`}>
                        {item.children.map((child) => {
                          const ChildIcon = child.icon;
                          const isActive = location.pathname === child.path;
                          return (
                            <Link
                              key={child.path}
                              to={child.path}
                              className={`relative group flex items-center ${sidebarOpen ? 'gap-3 px-4 pl-8' : 'justify-center'} py-2 border-b border-gray-200 ${
                                isActive
                                  ? 'bg-black text-white font-semibold'
                                  : 'text-black hover:bg-gray-100'
                              }`}
                              title={!sidebarOpen ? `${child.label} (Alt+${child.shortcut})` : `Alt+${child.shortcut}`}
                            >
                              <ChildIcon 
                                className={`flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-600'}`}
                                size={12} 
                              />
                              {sidebarOpen && (
                                <>
                                  <span className="text-sm truncate flex-1">{child.label}</span>
                                  <kbd className="text-[10px] px-1.5 py-0.5 bg-gray-200 text-gray-600 font-mono">{child.shortcut}</kbd>
                                </>
                              )}
                              
                              {/* Tooltip */}
                              {!sidebarOpen && (
                                <div className="absolute left-full ml-2 px-2 py-1 bg-black text-white text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50">
                                  {child.label} <kbd className="ml-1 px-1 bg-gray-700 text-[10px]">Alt+{child.shortcut}</kbd>
                                </div>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }
              
              // Regular menu item
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative group flex items-center ${sidebarOpen ? 'gap-3 px-4' : 'justify-center'} py-2 border-b border-gray-200 ${
                    isActive
                      ? 'bg-black text-white font-semibold'
                      : 'text-black hover:bg-gray-100'
                  }`}
                  title={!sidebarOpen ? `${item.label} (Alt+${item.shortcut})` : `Alt+${item.shortcut}`}
                >
                  <Icon 
                    className={`flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-600'}`}
                    size={14} 
                  />
                  {sidebarOpen && (
                    <>
                      <span className="text-sm truncate flex-1">{item.label}</span>
                      <kbd className="text-[10px] px-1.5 py-0.5 bg-gray-200 text-gray-600 font-mono">{item.shortcut}</kbd>
                    </>
                  )}
                  
                  {/* Tooltip */}
                  {!sidebarOpen && (
                    <div className="absolute left-full ml-2 px-2 py-1 bg-black text-white text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50">
                      {item.label} <kbd className="ml-1 px-1 bg-gray-700 text-[10px]">Alt+{item.shortcut}</kbd>
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User & Logout */}
          <div className={`${sidebarOpen ? 'px-3 py-3 border-t border-black' : 'px-2 py-3'} bg-gray-100`}>
            {sidebarOpen ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-black flex items-center justify-center text-white font-bold text-xs">
                    {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-black truncate">{user?.name || 'Admin'}</span>
                    <span className="text-xs text-gray-600 truncate">{user?.role || 'Admin'}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-black hover:bg-black hover:text-white border border-black transition-colors"
                  title="Logout (Alt+L)"
                >
                  <FaSignOutAlt size={12} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-7 h-7 bg-black flex items-center justify-center text-white font-bold text-xs">
                  {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                <button
                  onClick={handleLogout}
                  className="relative group p-1 text-black hover:text-gray-600"
                  title="Logout"
                >
                  <FaSignOutAlt size={12} />
                  <div className="absolute left-full ml-2 px-2 py-1 bg-black text-white text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50">
                    Logout
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 ${sidebarOpen ? 'ml-56' : 'ml-14'} transition-all duration-150`}>
        {/* Content Area */}
        <main className="flex-1 p-4 overflow-x-auto bg-white">
          <Outlet />
        </main>
        
        {/* Status Bar */}
        <div className="h-7 bg-white border-t border-black flex items-center justify-between px-4 text-xs text-gray-600">
          <span>Ready</span>
          <span>Mahavir ERP v1.0 | {new Date().toLocaleDateString('en-IN')}</span>
        </div>
      </div>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-10 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Keyboard Shortcuts Help Modal */}
      {showShortcutsHelp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowShortcutsHelp(false)}>
          <div className="bg-white border-2 border-black max-w-2xl w-full mx-4 max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-black text-white px-4 py-3 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2 uppercase tracking-wide">
                <FaKeyboard /> Keyboard Shortcuts
              </h3>
              <button onClick={() => setShowShortcutsHelp(false)} className="text-white/80 hover:text-white">
                <FaTimes size={14} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto max-h-[60vh]">
              {/* Global Shortcuts */}
              <div className="mb-4">
                <h4 className="text-xs font-bold text-black mb-2 border-b border-black pb-1 uppercase tracking-wide">Global Shortcuts</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between bg-gray-100 px-3 py-2 border border-gray-300">
                    <span>Toggle Sidebar</span>
                    <kbd className="px-2 py-0.5 bg-black text-white font-mono text-[10px]">Alt+S</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-100 px-3 py-2 border border-gray-300">
                    <span>Show This Help</span>
                    <kbd className="px-2 py-0.5 bg-black text-white font-mono text-[10px]">F1</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-100 px-3 py-2 border border-gray-300">
                    <span>Logout</span>
                    <kbd className="px-2 py-0.5 bg-black text-white font-mono text-[10px]">Alt+L</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-100 px-3 py-2 border border-gray-300">
                    <span>Close Modal/Cancel</span>
                    <kbd className="px-2 py-0.5 bg-black text-white font-mono text-[10px]">Esc</kbd>
                  </div>
                </div>
              </div>
              
              {/* Navigation Shortcuts */}
              <div>
                <h4 className="text-xs font-bold text-black mb-2 border-b border-black pb-1 uppercase tracking-wide">Navigation (Alt + Key)</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {menuItems.map(item => (
                    <div key={item.path} className={`flex items-center justify-between px-3 py-2 border ${location.pathname === item.path ? 'bg-black text-white border-black' : 'bg-gray-100 border-gray-300'}`}>
                      <span className="flex items-center gap-2">
                        <item.icon size={10} className={location.pathname === item.path ? 'text-white' : 'text-gray-500'} />
                        {item.label}
                      </span>
                      <kbd className={`px-2 py-0.5 font-mono text-[10px] ${location.pathname === item.path ? 'bg-white text-black' : 'bg-black text-white'}`}>Alt+{item.shortcut}</kbd>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Page-specific shortcuts hint */}
              <div className="mt-4 p-3 bg-gray-100 border border-black text-xs text-black">
                <strong>Tip:</strong> Some pages have additional shortcuts. Look for <kbd className="px-1 bg-black text-white text-[10px]">+</kbd> or <kbd className="px-1 bg-black text-white text-[10px]">Insert</kbd> to add new entries, and <kbd className="px-1 bg-black text-white text-[10px]">Ctrl+S</kbd> to save.
              </div>
            </div>
            <div className="bg-gray-100 px-4 py-2 border-t border-black text-center">
              <span className="text-xs text-gray-600">Press <kbd className="px-1 bg-black text-white text-[10px]">Esc</kbd> or click outside to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
