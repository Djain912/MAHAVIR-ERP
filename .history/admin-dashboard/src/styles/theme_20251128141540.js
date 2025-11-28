/**
 * Unified Theme Configuration for Mahavir ERP
 * Professional, Minimal, Elegant Design System
 * 
 * COLOR PHILOSOPHY:
 * - Primary: Deep slate/charcoal for authority and professionalism
 * - Accent: Subtle warm red for brand identity (Coca-Cola heritage)
 * - Success: Emerald green for positive states
 * - Warning: Amber for attention
 * - Error: Rose for errors
 * - Neutral: Gray scale for backgrounds and text
 */

export const theme = {
  // Primary Colors - Professional Dark Slate
  colors: {
    primary: {
      50: '#f8fafc',
      100: '#f1f5f9',
      200: '#e2e8f0',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#64748b',
      600: '#475569',
      700: '#334155',
      800: '#1e293b',
      900: '#0f172a',
    },
    // Brand Accent - Warm Red (Coca-Cola heritage, used sparingly)
    accent: {
      50: '#fef2f2',
      100: '#fee2e2',
      200: '#fecaca',
      300: '#fca5a5',
      400: '#f87171',
      500: '#ef4444',
      600: '#dc2626',
      700: '#b91c1c',
      800: '#991b1b',
      900: '#7f1d1d',
    },
    // Success - Emerald
    success: {
      50: '#ecfdf5',
      100: '#d1fae5',
      200: '#a7f3d0',
      300: '#6ee7b7',
      400: '#34d399',
      500: '#10b981',
      600: '#059669',
      700: '#047857',
      800: '#065f46',
      900: '#064e3b',
    },
    // Warning - Amber
    warning: {
      50: '#fffbeb',
      100: '#fef3c7',
      200: '#fde68a',
      300: '#fcd34d',
      400: '#fbbf24',
      500: '#f59e0b',
      600: '#d97706',
      700: '#b45309',
      800: '#92400e',
      900: '#78350f',
    },
    // Error - Rose
    error: {
      50: '#fff1f2',
      100: '#ffe4e6',
      200: '#fecdd3',
      300: '#fda4af',
      400: '#fb7185',
      500: '#f43f5e',
      600: '#e11d48',
      700: '#be123c',
      800: '#9f1239',
      900: '#881337',
    },
    // Info - Sky Blue
    info: {
      50: '#f0f9ff',
      100: '#e0f2fe',
      200: '#bae6fd',
      300: '#7dd3fc',
      400: '#38bdf8',
      500: '#0ea5e9',
      600: '#0284c7',
      700: '#0369a1',
      800: '#075985',
      900: '#0c4a6e',
    },
  },

  // Typography
  fonts: {
    primary: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    mono: "'JetBrains Mono', 'Fira Code', monospace",
  },

  // Font Sizes
  fontSize: {
    xs: '0.75rem',     // 12px
    sm: '0.875rem',    // 14px
    base: '1rem',      // 16px
    lg: '1.125rem',    // 18px
    xl: '1.25rem',     // 20px
    '2xl': '1.5rem',   // 24px
    '3xl': '1.875rem', // 30px
    '4xl': '2.25rem',  // 36px
  },

  // Font Weights
  fontWeight: {
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },

  // Spacing
  spacing: {
    xs: '0.25rem',   // 4px
    sm: '0.5rem',    // 8px
    md: '1rem',      // 16px
    lg: '1.5rem',    // 24px
    xl: '2rem',      // 32px
    '2xl': '3rem',   // 48px
  },

  // Border Radius
  borderRadius: {
    none: '0',
    sm: '0.375rem',   // 6px
    md: '0.5rem',     // 8px
    lg: '0.75rem',    // 12px
    xl: '1rem',       // 16px
    '2xl': '1.5rem',  // 24px
    full: '9999px',
  },

  // Box Shadows
  shadows: {
    none: 'none',
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  },

  // Transitions
  transitions: {
    fast: '150ms ease',
    normal: '200ms ease',
    slow: '300ms ease',
  },
};

// Tailwind Class Utilities - Use these consistently across all components
export const tw = {
  // Page Background
  pageBg: 'bg-slate-50',
  
  // Cards
  card: 'bg-white rounded-xl shadow-sm border border-slate-200/60',
  cardHover: 'hover:shadow-md hover:border-slate-300/60 transition-all duration-200',
  cardHeader: 'px-6 py-4 border-b border-slate-100',
  cardBody: 'p-6',
  
  // Buttons
  btnPrimary: 'bg-slate-800 text-white hover:bg-slate-900 active:bg-slate-950',
  btnSecondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200 active:bg-slate-300 border border-slate-200',
  btnSuccess: 'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800',
  btnDanger: 'bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-800',
  btnWarning: 'bg-amber-500 text-white hover:bg-amber-600 active:bg-amber-700',
  btnGhost: 'text-slate-600 hover:bg-slate-100 active:bg-slate-200',
  btnBase: 'px-4 py-2.5 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2',
  
  // Inputs
  input: 'w-full px-4 py-2.5 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-800 focus:border-transparent transition-all duration-200',
  inputError: 'border-rose-500 focus:ring-rose-500',
  inputLabel: 'block text-sm font-medium text-slate-700 mb-1.5',
  inputRequired: 'text-rose-500 ml-0.5',
  inputHelp: 'text-xs text-slate-500 mt-1',
  inputErrorText: 'text-xs text-rose-600 mt-1',
  
  // Select
  select: 'w-full px-4 py-2.5 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-800 focus:border-transparent transition-all duration-200 cursor-pointer',
  
  // Tables
  table: 'w-full',
  tableHeader: 'bg-slate-50 border-b border-slate-200',
  tableHeaderCell: 'px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider',
  tableRow: 'border-b border-slate-100 hover:bg-slate-50/50 transition-colors',
  tableCell: 'px-4 py-3 text-sm text-slate-700',
  
  // Badges
  badgeBase: 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
  badgeSuccess: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  badgeWarning: 'bg-amber-50 text-amber-700 border border-amber-200',
  badgeError: 'bg-rose-50 text-rose-700 border border-rose-200',
  badgeInfo: 'bg-sky-50 text-sky-700 border border-sky-200',
  badgeNeutral: 'bg-slate-100 text-slate-700 border border-slate-200',
  
  // Stats Cards
  statCard: 'bg-white rounded-xl border border-slate-200/60 p-5',
  statIcon: 'w-10 h-10 rounded-lg flex items-center justify-center',
  statValue: 'text-2xl font-bold text-slate-900',
  statLabel: 'text-sm text-slate-500',
  
  // Modal
  modalOverlay: 'fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50',
  modalContainer: 'fixed inset-0 flex items-center justify-center p-4 z-50',
  modalContent: 'bg-white rounded-xl shadow-2xl w-full max-h-[90vh] overflow-y-auto',
  modalHeader: 'px-6 py-4 border-b border-slate-100 flex items-center justify-between',
  modalTitle: 'text-lg font-semibold text-slate-900',
  modalBody: 'p-6',
  modalFooter: 'px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3',
  
  // Section Headers
  sectionTitle: 'text-lg font-semibold text-slate-900',
  sectionSubtitle: 'text-sm text-slate-500',
  
  // Page Headers
  pageTitle: 'text-2xl font-bold text-slate-900',
  pageSubtitle: 'text-sm text-slate-500',
  
  // Tabs
  tabList: 'flex items-center gap-1 p-1 bg-slate-100 rounded-lg',
  tabItem: 'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200',
  tabActive: 'bg-white text-slate-900 shadow-sm',
  tabInactive: 'text-slate-600 hover:text-slate-900',
  
  // Links
  link: 'text-slate-600 hover:text-slate-900 transition-colors',
  linkPrimary: 'text-slate-800 hover:text-slate-900 underline-offset-2 hover:underline',
  
  // Dividers
  divider: 'border-t border-slate-200',
  
  // Status Colors
  statusSuccess: 'text-emerald-600',
  statusWarning: 'text-amber-600',
  statusError: 'text-rose-600',
  statusInfo: 'text-sky-600',
  
  // Background Colors for status
  bgSuccess: 'bg-emerald-50',
  bgWarning: 'bg-amber-50',
  bgError: 'bg-rose-50',
  bgInfo: 'bg-sky-50',
  
  // Icon sizes
  iconSm: 'w-4 h-4',
  iconMd: 'w-5 h-5',
  iconLg: 'w-6 h-6',
  
  // Empty states
  emptyState: 'text-center py-12',
  emptyIcon: 'w-16 h-16 mx-auto text-slate-300 mb-4',
  emptyText: 'text-slate-500',
};

export default theme;
