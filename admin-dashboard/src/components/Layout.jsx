/**
 * Layout Component
 * Main layout wrapper with sidebar and header - Modern Minimal Theme
 * KEYBOARD SHORTCUTS: Alt+1-9,0 for menu navigation, Alt+S to toggle sidebar, Alt+L to logout
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FaHome, FaBox, FaTruck, FaUsers, FaStore, FaCubes, FaChartBar, FaChartLine, FaBars, FaTimes, FaSignOutAlt, FaMoneyBillWave, FaWarehouse, FaFilePdf, FaMoneyCheck, FaCreditCard, FaCalendarCheck, FaFileInvoiceDollar, FaReceipt, FaCashRegister, FaClipboardList, FaRecycle, FaShippingFast, FaKeyboard, FaChevronDown, FaChevronRight, FaUsersCog, FaRupeeSign, FaIdCardAlt } from 'react-icons/fa';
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
    { path: '/home', label: 'Home', icon: FaChartLine, shortcut: '' },
    { path: '/stock-intake', label: 'Purchase', icon: FaBox, shortcut: '' },
    { path: '/products', label: 'Floor Stock', icon: FaCubes, shortcut: '8' },
    // { path: '/driver-loads', label: 'Driver Loads', icon: FaShippingFast, shortcut: '3' },
    { path: '/driver-load-builder', label: 'Upload Check-In +', icon: FaShippingFast, shortcut: '1' },
    { path: '/driver-collections', label: 'Driver Settlement', icon: FaClipboardList, shortcut: '2' },
    { path: '/credit-management', label: 'Credit Management', icon: FaCreditCard, shortcut: '3' },
    { path: '/credit-analytics', label: 'Credit Analytics', icon: FaChartBar },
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
    { path: '/employees', label: 'Employee Mgmt', icon: FaIdCardAlt, shortcut: 'M' },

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
    <div className="min-h-screen bg-slate-50 flex" style={{ '--sidebar-w': sidebarOpen ? '14rem' : '3.5rem' }}>
      {/* Sidebar */}
      <aside
        className={`flex-shrink-0 ${
          sidebarOpen ? 'w-56' : 'w-14'
        } fixed h-screen z-20 transition-all duration-200`}
        style={{
          background: 'linear-gradient(180deg, #1e1b4b 0%, #312e81 50%, #3730a3 100%)',
          boxShadow: '2px 0 12px rgba(0,0,0,0.1)'
        }}
      >
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className={`flex items-center ${sidebarOpen ? 'justify-between px-4' : 'flex-col gap-2 px-2'} py-4 border-b border-indigo-700/50`}>
            {sidebarOpen ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm">
                    <span className="text-indigo-700 font-bold text-sm">M</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-white tracking-wide">Mahavir ERP</span>
                    <span className="text-[10px] text-indigo-300/80 font-medium">Business Suite</span>
                  </div>
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="text-indigo-300/70 hover:text-white p-1 transition-colors"
                >
                  <FaTimes size={12} />
                </button>
              </>
            ) : (
              <>
                <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm">
                  <span className="text-indigo-700 font-bold text-sm">M</span>
                </div>
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="text-indigo-300/70 hover:text-white p-1 transition-colors"
                  title="Expand"
                >
                  <FaBars size={12} />
                </button>
              </>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto py-3 px-1.5">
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
                      className={`w-full relative group flex items-center ${sidebarOpen ? 'gap-3 px-3' : 'justify-center'} py-2 rounded-lg ${
                        hasActiveChild
                          ? 'bg-white/15 text-white font-medium'
                          : 'text-indigo-200/70 hover:bg-white/10 hover:text-white'
                      } transition-all duration-150`}
                      title={!sidebarOpen ? item.label : ''}
                    >
                      <Icon 
                        className={`flex-shrink-0 ${hasActiveChild ? 'text-white' : 'text-indigo-300/60'}`}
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
                        <div className="absolute left-full ml-2 px-2.5 py-1.5 bg-slate-800 text-white text-xs rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50" style={{boxShadow: '0 4px 12px rgba(0,0,0,0.2)'}}>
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
                              className={`relative group flex items-center ${sidebarOpen ? 'gap-3 px-3 pl-9' : 'justify-center'} py-1.5 rounded-lg ${
                                isActive
                                  ? 'bg-white/15 text-white font-medium'
                                  : 'text-indigo-200/70 hover:bg-white/10 hover:text-white'
                              } transition-all duration-150`}
                              title={!sidebarOpen ? `${child.label} (Alt+${child.shortcut})` : `Alt+${child.shortcut}`}
                            >
                              <ChildIcon 
                                className={`flex-shrink-0 ${isActive ? 'text-white' : 'text-indigo-300/60'}`}
                                size={12} 
                              />
                              {sidebarOpen && (
                                <>
                                  <span className="text-[13px] truncate flex-1">{child.label}</span>
                                  <kbd className="text-[10px] px-1.5 py-0.5 bg-white/10 text-indigo-300/80 font-mono rounded">{child.shortcut}</kbd>
                                </>
                              )}
                              
                              {/* Tooltip */}
                              {!sidebarOpen && (
                                <div className="absolute left-full ml-2 px-2.5 py-1.5 bg-slate-800 text-white text-xs rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50" style={{boxShadow: '0 4px 12px rgba(0,0,0,0.2)'}}>
                                  {child.label} <kbd className="ml-1 px-1 bg-slate-600 text-[10px] rounded">Alt+{child.shortcut}</kbd>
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
              const isActive = item.path === '/home'
                ? location.pathname === '/home' || location.pathname.startsWith('/home/analytics/')
                : location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative group flex items-center ${sidebarOpen ? 'gap-3 px-3' : 'justify-center'} py-2 rounded-lg ${
                    isActive
                      ? 'bg-white/15 text-white font-medium shadow-sm'
                      : 'text-indigo-200/70 hover:bg-white/10 hover:text-white'
                  } transition-all duration-150`}
                  title={!sidebarOpen ? `${item.label} (Alt+${item.shortcut})` : `Alt+${item.shortcut}`}
                >
                  <Icon 
                    className={`flex-shrink-0 ${isActive ? 'text-white' : 'text-indigo-300/60'}`}
                    size={14} 
                  />
                  {sidebarOpen && (
                    <>
                      <span className="text-[13px] truncate flex-1">{item.label}</span>
                      {item.shortcut && <kbd className="text-[10px] px-1.5 py-0.5 bg-white/10 text-indigo-300/80 font-mono rounded">{item.shortcut}</kbd>}
                    </>
                  )}
                  
                  {/* Tooltip */}
                  {!sidebarOpen && (
                    <div className="absolute left-full ml-2 px-2.5 py-1.5 bg-slate-800 text-white text-xs rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50" style={{boxShadow: '0 4px 12px rgba(0,0,0,0.2)'}}>
                      {item.label} {item.shortcut && <kbd className="ml-1 px-1 bg-slate-600 text-[10px] rounded">Alt+{item.shortcut}</kbd>}
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User & Logout */}
          <div className={`${sidebarOpen ? 'px-3 py-3 border-t border-indigo-700/40' : 'px-2 py-3 border-t border-indigo-700/40'}`}>
            {sidebarOpen ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-gradient-to-br from-indigo-400 to-violet-500 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-md">
                    {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium text-white truncate">{user?.name || 'Admin'}</span>
                    <span className="text-[11px] text-indigo-300/70 truncate">{user?.role || 'Admin'}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-indigo-300/60 hover:text-red-400 hover:bg-white/10 rounded-lg transition-colors"
                  title="Logout (Alt+L)"
                >
                  <FaSignOutAlt size={12} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-8 h-8 bg-gradient-to-br from-indigo-400 to-violet-500 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-md">
                  {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                <button
                  onClick={handleLogout}
                  className="relative group p-1 text-indigo-300/60 hover:text-red-400 transition-colors"
                  title="Logout"
                >
                  <FaSignOutAlt size={12} />
                  <div className="absolute left-full ml-2 px-2.5 py-1.5 bg-slate-800 text-white text-xs rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible whitespace-nowrap z-50" style={{boxShadow: '0 4px 12px rgba(0,0,0,0.2)'}}>
                    Logout
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 ${sidebarOpen ? 'ml-56' : 'ml-14'} transition-all duration-200`}>
        {/* Content Area */}
        <main className="flex-1 p-5 overflow-x-auto bg-slate-50">
          <Outlet />
        </main>
        
        {/* Status Bar */}
        <div className="h-7 bg-white border-t border-slate-200 flex items-center justify-between px-4 text-xs text-slate-400">
          <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Ready</span>
          <span className="font-medium">Mahavir ERP v1.0 | {new Date().toLocaleDateString('en-IN')}</span>
        </div>
      </div>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-10 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Keyboard Shortcuts Help Modal */}
      {showShortcutsHelp && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50" onClick={() => setShowShortcutsHelp(false)}>
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full mx-4 max-h-[80vh] overflow-hidden" style={{boxShadow: '0 25px 50px -12px rgba(0,0,0,0.15)'}} onClick={e => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-indigo-50 to-slate-50 border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2 text-slate-800">
                <FaKeyboard className="text-indigo-500" /> Keyboard Shortcuts
              </h3>
              <button onClick={() => setShowShortcutsHelp(false)} className="text-slate-400 hover:text-slate-600 transition-colors p-1 hover:bg-slate-100 rounded-lg">
                <FaTimes size={14} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto max-h-[60vh]">
              {/* Global Shortcuts */}
              <div className="mb-5">
                <h4 className="text-xs font-bold text-slate-500 mb-2.5 pb-1 uppercase tracking-wider">Global Shortcuts</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-700">Toggle Sidebar</span>
                    <kbd className="px-2 py-0.5 bg-indigo-600 text-white font-mono text-[10px] rounded-md">Alt+S</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-700">Show This Help</span>
                    <kbd className="px-2 py-0.5 bg-indigo-600 text-white font-mono text-[10px] rounded-md">F1</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-700">Logout</span>
                    <kbd className="px-2 py-0.5 bg-indigo-600 text-white font-mono text-[10px] rounded-md">Alt+L</kbd>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-700">Close Modal/Cancel</span>
                    <kbd className="px-2 py-0.5 bg-indigo-600 text-white font-mono text-[10px] rounded-md">Esc</kbd>
                  </div>
                </div>
              </div>
              
              {/* Navigation Shortcuts */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 mb-2.5 pb-1 uppercase tracking-wider">Navigation (Alt + Key)</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {menuItems.map(item => (
                    <div key={item.path} className={`flex items-center justify-between px-3 py-2.5 rounded-lg border ${
                      location.pathname === item.path 
                        ? 'bg-indigo-600 text-white border-indigo-600' 
                        : 'bg-slate-50 border-slate-100 text-slate-700'
                    }`}>
                      <span className="flex items-center gap-2">
                        <item.icon size={10} className={location.pathname === item.path ? 'text-white' : 'text-slate-400'} />
                        {item.label}
                      </span>
                      <kbd className={`px-2 py-0.5 font-mono text-[10px] rounded-md ${
                        location.pathname === item.path ? 'bg-white/20 text-white' : 'bg-indigo-600 text-white'
                      }`}>Alt+{item.shortcut}</kbd>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Page-specific shortcuts hint */}
              <div className="mt-4 p-3.5 bg-indigo-50 rounded-lg border border-indigo-100 text-xs text-indigo-700">
                <strong>Tip:</strong> Some pages have additional shortcuts. Look for <kbd className="px-1.5 bg-indigo-600 text-white text-[10px] rounded-md">+</kbd> or <kbd className="px-1.5 bg-indigo-600 text-white text-[10px] rounded-md">Insert</kbd> to add new entries, and <kbd className="px-1.5 bg-indigo-600 text-white text-[10px] rounded-md">Ctrl+S</kbd> to save.
              </div>
            </div>
            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 text-center">
              <span className="text-xs text-slate-500">Press <kbd className="px-1.5 bg-indigo-600 text-white text-[10px] rounded-md">Esc</kbd> or click outside to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
