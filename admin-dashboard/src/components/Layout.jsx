/**
 * Layout Component
 * Main layout wrapper with sidebar and header - Modern Minimal Theme
 * KEYBOARD SHORTCUTS: Alt+1-9,0 for menu navigation, Alt+S to toggle sidebar, Alt+L to logout
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FaHome, FaBox, FaTruck, FaUsers, FaStore, FaCubes, FaChartBar, FaBars, FaTimes, FaSignOutAlt, FaMoneyBillWave, FaWarehouse, FaFilePdf, FaMoneyCheck, FaCreditCard, FaCalendarCheck, FaFileInvoiceDollar, FaReceipt, FaCashRegister, FaClipboardList, FaRecycle, FaShippingFast, FaKeyboard, FaChevronDown, FaChevronRight, FaUsersCog, FaRupeeSign } from 'react-icons/fa';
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
    { path: '/customer-pricing', label: 'Customer Pricing', icon: FaRupeeSign, shortcut: 'R' },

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
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <aside
        className={`border-r border-gray-200 flex-shrink-0 ${
          sidebarOpen ? 'w-56' : 'w-14'
        } fixed h-screen z-20 bg-white transition-all duration-150`}
      >
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className={`flex items-center ${sidebarOpen ? 'justify-between px-4' : 'flex-col gap-2 px-2'} py-3 border-b border-gray-200 bg-gray-900`}>
            {sidebarOpen ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 bg-white rounded flex items-center justify-center">
                    <span className="text-gray-900 font-bold text-xs">ME</span>
                  </div>
                  <span className="text-sm font-semibold text-white tracking-wide">Mahavir ERP</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="text-gray-400 hover:text-white p-1 transition-colors"
                >
                  <FaTimes size={12} />
                </button>
              </>
            ) : (
              <>
                <div className="w-7 h-7 bg-white rounded flex items-center justify-center">
                  <span className="text-gray-900 font-bold text-xs">ME</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="text-gray-400 hover:text-white p-1 transition-colors"
                  title="Expand"
                >
                  <FaBars size={12} />
                </button>
              </>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto py-2">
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
                      className={`w-full relative group flex items-center ${sidebarOpen ? 'gap-3 px-3 mx-2' : 'justify-center'} py-2 rounded ${
                        hasActiveChild
                          ? 'bg-gray-900 text-white font-medium'
                          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                      } transition-colors`}
                      title={!sidebarOpen ? item.label : ''}
                    >
                      <Icon 
                        className={`flex-shrink-0 ${hasActiveChild ? 'text-white' : 'text-gray-400'}`}
                        size={14} 
                      />
                      {sidebarOpen && (
                        <>
                          <span className="text-[13px] truncate flex-1 text-left">{item.label}</span>
                          {isExpanded ? <FaChevronDown size={10} /> : <FaChevronRight size={10} />}
                        </>
                      )}
                      
                      {/* Tooltip for collapsed sidebar */}
                      {!sidebarOpen && (
                        <div className="absolute left-full ml-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50 shadow-lg">
                          {item.label}
                        </div>
                      )}
                    </button>
                    
                    {/* Group Children */}
                    {(isExpanded || !sidebarOpen) && (
                      <div className={`${sidebarOpen ? 'mt-0.5' : ''}`}>
                        {item.children.map((child) => {
                          const ChildIcon = child.icon;
                          const isActive = location.pathname === child.path;
                          return (
                            <Link
                              key={child.path}
                              to={child.path}
                              className={`relative group flex items-center ${sidebarOpen ? 'gap-3 px-3 pl-9 mx-2' : 'justify-center'} py-1.5 rounded ${
                                isActive
                                  ? 'bg-gray-900 text-white font-medium'
                                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                              } transition-colors`}
                              title={!sidebarOpen ? `${child.label} (Alt+${child.shortcut})` : `Alt+${child.shortcut}`}
                            >
                              <ChildIcon 
                                className={`flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-400'}`}
                                size={12} 
                              />
                              {sidebarOpen && (
                                <>
                                  <span className="text-[13px] truncate flex-1">{child.label}</span>
                                  <kbd className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-400 font-mono rounded">{child.shortcut}</kbd>
                                </>
                              )}
                              
                              {/* Tooltip */}
                              {!sidebarOpen && (
                                <div className="absolute left-full ml-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50 shadow-lg">
                                  {child.label} <kbd className="ml-1 px-1 bg-gray-700 text-[10px] rounded">Alt+{child.shortcut}</kbd>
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
                  className={`relative group flex items-center ${sidebarOpen ? 'gap-3 px-3 mx-2' : 'justify-center'} py-2 rounded ${
                    isActive
                      ? 'bg-gray-900 text-white font-medium'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  } transition-colors`}
                  title={!sidebarOpen ? `${item.label} (Alt+${item.shortcut})` : `Alt+${item.shortcut}`}
                >
                  <Icon 
                    className={`flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-400'}`}
                    size={14} 
                  />
                  {sidebarOpen && (
                    <>
                      <span className="text-[13px] truncate flex-1">{item.label}</span>
                      {item.shortcut && <kbd className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-400 font-mono rounded">{item.shortcut}</kbd>}
                    </>
                  )}
                  
                  {/* Tooltip */}
                  {!sidebarOpen && (
                    <div className="absolute left-full ml-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50 shadow-lg">
                      {item.label} {item.shortcut && <kbd className="ml-1 px-1 bg-gray-700 text-[10px] rounded">Alt+{item.shortcut}</kbd>}
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User & Logout */}
          <div className={`${sidebarOpen ? 'px-3 py-3 border-t border-gray-200' : 'px-2 py-3 border-t border-gray-200'} bg-white`}>
            {sidebarOpen ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-gray-900 rounded-full flex items-center justify-center text-white font-bold text-xs">
                    {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium text-gray-900 truncate">{user?.name || 'Admin'}</span>
                    <span className="text-xs text-gray-500 truncate">{user?.role || 'Admin'}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                  title="Logout (Alt+L)"
                >
                  <FaSignOutAlt size={12} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-7 h-7 bg-gray-900 rounded-full flex items-center justify-center text-white font-bold text-xs">
                  {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                <button
                  onClick={handleLogout}
                  className="relative group p-1 text-gray-400 hover:text-red-600 transition-colors"
                  title="Logout"
                >
                  <FaSignOutAlt size={12} />
                  <div className="absolute left-full ml-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50 shadow-lg">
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
        <main className="flex-1 p-5 overflow-x-auto bg-gray-50">
          <Outlet />
        </main>
        
        {/* Status Bar */}
        <div className="h-7 bg-white border-t border-gray-200 flex items-center justify-between px-4 text-xs text-gray-400">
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
          <div className="bg-white rounded-lg border border-gray-200 shadow-xl max-w-2xl w-full mx-4 max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-gray-50 border-b border-gray-200 px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2 text-gray-900">
                <FaKeyboard className="text-gray-400" /> Keyboard Shortcuts
              </h3>
              <button onClick={() => setShowShortcutsHelp(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <FaTimes size={14} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto max-h-[60vh]">
              {/* Global Shortcuts */}
              <div className="mb-5">
                <h4 className="text-xs font-semibold text-gray-500 mb-2 pb-1 uppercase tracking-wider">Global Shortcuts</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded border border-gray-100">
                    <span className="text-gray-700">Toggle Sidebar</span>
                    <kbd className="px-2 py-0.5 bg-gray-900 text-white font-mono text-[10px] rounded">Alt+S</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded border border-gray-100">
                    <span className="text-gray-700">Show This Help</span>
                    <kbd className="px-2 py-0.5 bg-gray-900 text-white font-mono text-[10px] rounded">F1</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded border border-gray-100">
                    <span className="text-gray-700">Logout</span>
                    <kbd className="px-2 py-0.5 bg-gray-900 text-white font-mono text-[10px] rounded">Alt+L</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded border border-gray-100">
                    <span className="text-gray-700">Close Modal/Cancel</span>
                    <kbd className="px-2 py-0.5 bg-gray-900 text-white font-mono text-[10px] rounded">Esc</kbd>
                  </div>
                </div>
              </div>
              
              {/* Navigation Shortcuts */}
              <div>
                <h4 className="text-xs font-semibold text-gray-500 mb-2 pb-1 uppercase tracking-wider">Navigation (Alt + Key)</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {menuItems.map(item => (
                    <div key={item.path} className={`flex items-center justify-between px-3 py-2 rounded border ${
                      location.pathname === item.path 
                        ? 'bg-gray-900 text-white border-gray-900' 
                        : 'bg-gray-50 border-gray-100 text-gray-700'
                    }`}>
                      <span className="flex items-center gap-2">
                        <item.icon size={10} className={location.pathname === item.path ? 'text-white' : 'text-gray-400'} />
                        {item.label}
                      </span>
                      <kbd className={`px-2 py-0.5 font-mono text-[10px] rounded ${
                        location.pathname === item.path ? 'bg-white text-gray-900' : 'bg-gray-900 text-white'
                      }`}>Alt+{item.shortcut}</kbd>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Page-specific shortcuts hint */}
              <div className="mt-4 p-3 bg-gray-50 rounded border border-gray-100 text-xs text-gray-600">
                <strong>Tip:</strong> Some pages have additional shortcuts. Look for <kbd className="px-1 bg-gray-900 text-white text-[10px] rounded">+</kbd> or <kbd className="px-1 bg-gray-900 text-white text-[10px] rounded">Insert</kbd> to add new entries, and <kbd className="px-1 bg-gray-900 text-white text-[10px] rounded">Ctrl+S</kbd> to save.
              </div>
            </div>
            <div className="bg-gray-50 px-4 py-2 border-t border-gray-200 text-center">
              <span className="text-xs text-gray-500">Press <kbd className="px-1 bg-gray-900 text-white text-[10px] rounded">Esc</kbd> or click outside to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
