import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { formatDateDMY } from '../utils/excelDate';
import { toast } from 'react-toastify';
import { getCustomerLedger, getOutstandingInvoices, getPaidInvoices, getCustomerOutstandingInvoices, allocatePaymentToInvoices, getDayWiseInvoiceReport, getInvoiceDetails, getAllLedgerEntries, downloadAllLedgerPDF, deleteLedgerEntry, deletePaymentGroup, previewBankStatementImport, confirmBankStatementImport, downloadCustomerOutstandingPDF } from '../services/creditLedgerService';
import { mergeParties as mergePartiesApi } from '../services/creditManagementService';

// xlsx and jspdf together weigh roughly 1 MB and are only needed when the user
// actually exports. Loading them on demand keeps them out of the page's initial
// download; the browser caches them after the first export.
const loadXLSX = () => import('xlsx');
const loadPDF = async () => {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);
  return { jsPDF, autoTable: autoTableModule.default };
};

// ── MGR (Route) → Salesman mapping ──────────────────────────────────────────
// Keys are lowercase MGR/route names for case-insensitive lookup.
// Many-to-one: multiple routes can map to the same salesman.
const ROUTE_SALESMAN_MAP = {
  'ajay singh - fountain':               'CP SINGH PRESELL',
  'mgr ajay-marine drive':               'SHAILESH PRESELL',
  'mgr-vaishali-pedder':                 'Musa Ansari',
  'mgr uday-dhobi talav':                'CHAUDHARI',
  'mgr jishan madanpura':                'SONU K',
  'mgr salman shaikh-walkeshwar':        'Manoj Gupta',
  'mgr satish gautam-kalbadevi':         'PRASHANT',
  'mgr pradeep yeram mumbai central':    'SONU K',
  'mgr-mayur gavli-worli':               'IMRAN KHAN',
  'rsu vikas mandavkar worli-koliwada':  'RAJESH',
  'rs-divakar shetty-ready stock':       'AVDHESH',
  'mahavir enterprise':                  'RAJ',
  'rs-jayanti-ready stock':              'JAYANTILAL PRAJAR',
  'mgr-surendar yadav-cst':              '',
};

// All known MGR/Route names for the dropdown (display-case versions)
const ALL_MGR_OPTIONS = [
  'Ajay Singh - Fountain',
  'MGR Ajay-Marine Drive',
  'MGR-Vaishali-Pedder',
  'MGR Uday-Dhobi Talav',
  'MGR Jishan Madanpura',
  'MGR Salman Shaikh-Walkeshwar',
  'MGR Satish Gautam-Kalbadevi',
  'MGR Pradeep Yeram Mumbai Central',
  'MGR-Mayur Gavli-Worli',
  'RSU Vikas Mandavkar Worli-Koliwada',
  'RS-Divakar Shetty-Ready Stock',
  'Mahavir Enterprise',
  'RS-Jayanti-Ready Stock',
  'MGR-SURENDAR YADAV-CST',
  'Rajesh',
  '-',
];

/** Given an MGR/route name, return the mapped salesman name (or empty string). */
const getMappedSalesman = (mgrName) => ROUTE_SALESMAN_MAP[(mgrName || '').toLowerCase()] || '';

const getLocalISODate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const PARTY_PAGE_SIZE = 100;
// Invoice lists can hold 10k+ rows. Rendering them all locks the browser for
// minutes, so the table renders one page at a time. Totals, exports and PDFs
// still run over the full filtered set — only the DOM is bounded.
const INVOICE_PAGE_SIZE = 200;
const DAYWISE_PAGE_SIZE = 15;

// Building an Intl formatter is far more expensive than using one, and
// `toLocaleString`/`toLocaleDateString` rebuild it on every single call. A big
// table calls these tens of thousands of times per render, so each formatter is
// constructed once here and reused.
const NUM_IN = new Intl.NumberFormat('en-IN');
const DATE_IN = new Intl.DateTimeFormat('en-IN');
const DATE_IN_DMY = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const DATE_IN_WDMY = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

/** Same output as `Number.prototype.toLocaleString('en-IN')`, without rebuilding the formatter. */
const fmtNum = (value) => {
  const num = Number(value);
  return Number.isNaN(num) ? 'NaN' : NUM_IN.format(num);
};

/**
 * Same output as `new Date(value).toLocaleDateString('en-IN', opts)`.
 * `Intl.DateTimeFormat.format` throws on an invalid date where
 * `toLocaleDateString` returns 'Invalid Date', so that case is preserved here.
 */
const fmtDate = (value, formatter = DATE_IN) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid Date' : formatter.format(date);
};

const getInvoicePaymentStatus = (invoice) => {
  const balance = parseFloat(invoice?.balanceAmount);
  if (!Number.isNaN(balance)) {
    if (balance < -0.01) return 'advance';
    if (Math.abs(balance) <= 0.01) return 'paid';
    return 'outstanding';
  }

  const invoiceAmt = parseFloat(invoice?.invoiceAmount) || 0;
  const receivedAmt = parseFloat(invoice?.creditReceivedAmount) || 0;
  if (receivedAmt > invoiceAmt + 0.01) return 'advance';
  if (receivedAmt >= invoiceAmt - 0.01) return 'paid';
  return 'outstanding';
};

const getInvoicePaymentStatusLabel = (status) => {
  if (status === 'advance') return 'ADVANCE PAYMENT';
  if (status === 'paid') return 'PAID';
  return 'DUE';
};

const getInvoicePaymentStatusBadgeClass = (status, bordered = false) => {
  if (status === 'advance') {
    return bordered
      ? 'px-2 py-0.5 text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300'
      : 'px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800';
  }
  if (status === 'paid') {
    return bordered
      ? 'px-2 py-0.5 text-xs font-bold bg-green-100 text-green-800 border border-green-300'
      : 'px-1.5 py-0.5 text-[10px] font-bold bg-green-100 text-green-800';
  }
  return bordered
    ? 'px-2 py-0.5 text-xs font-bold bg-red-100 text-red-800 border border-red-300'
    : 'px-1.5 py-0.5 text-[10px] font-bold bg-red-100 text-red-800';
};

const CreditManagement = () => {
  const navigate = useNavigate();
  const todayISO = getLocalISODate();
  const [loading, setLoading] = useState(true);
  const [creditRecords, setCreditRecords] = useState([]);
  const [summary, setSummary] = useState({
    totalOutstanding: 0,
    activeAccounts: 0,
    overdueAccounts: 0,
    blockedAccounts: 0,
    totalCreditGiven: 0,
    totalPaymentReceived: 0
  });
  const [filters, setFilters] = useState({
    partyType: '',
    creditStatus: '',
    search: ''
  });
  const [localSearch, setLocalSearch] = useState('');
  const [partyListPaymentStatusFilter, setPartyListPaymentStatusFilter] = useState(''); // '' | 'outstanding' | 'paid' | 'advance'
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  
  // NEW: Main Tab state - 'allLedger', 'invoices', or 'parties' (Invoice Report is default)
  const [mainTab, setMainTab] = useState('invoices');
  
  // NEW: Invoice Report state
  const [invoiceReportData, setInvoiceReportData] = useState(null);
  const [invoiceReportLoading, setInvoiceReportLoading] = useState(false);
  const [invoiceFilters, setInvoiceFilters] = useState({
    startDate: todayISO,
    endDate: todayISO,
    bankPaymentStartDate: '',
    bankPaymentEndDate: '',
    paymentMode: '',
    partyType: '',
    search: '',
    managerSearch: [],
    salesmanSearch: '',
    amountSearch: '',
    paymentStatus: ''
  });
  // PENDING filters — bound to every input. Never auto-triggers a fetch.
  const EMPTY_INVOICE_FILTERS = {
    startDate: todayISO,
    endDate: todayISO,
    bankPaymentStartDate: '',
    bankPaymentEndDate: '',
    paymentMode: '',
    partyType: '',
    search: '',
    managerSearch: [],
    salesmanSearch: '',
    amountSearch: '',
    paymentStatus: ''
  };
  const [pendingFilters, setPendingFilters] = useState({ ...EMPTY_INVOICE_FILTERS });
  const [invoiceViewMode, setInvoiceViewMode] = useState('all'); // 'all' | 'daywise'
  const [mgrDropdownOpen, setMgrDropdownOpen] = useState(false);
  const mgrDropdownRef = useRef(null);
  const [statementFile, setStatementFile] = useState(null);
  const [statementImportForm, setStatementImportForm] = useState({
    creditReceivedDate: todayISO,
    paymentMode: 'ICICI',
    remark: ''
  });
  const [statementPreview, setStatementPreview] = useState(null);
  const [statementPreviewOpen, setStatementPreviewOpen] = useState(false);
  const [statementPreviewLoading, setStatementPreviewLoading] = useState(false);
  const [statementConfirmLoading, setStatementConfirmLoading] = useState(false);
  const [excludedStatementRows, setExcludedStatementRows] = useState(new Set()); // Track excluded row numbers
  // Invoice Edit Modal
  const [invoiceEditModal, setInvoiceEditModal] = useState(null); // null | { inv, form: {...} }
  const [invoiceEditSaving, setInvoiceEditSaving] = useState(false);
  // Customer autocomplete for invoice edit modal
  const [custSearchQuery, setCustSearchQuery] = useState('');
  const [custSearchResults, setCustSearchResults] = useState([]);
  const [custSearchLoading, setCustSearchLoading] = useState(false);
  const [custSearchSelected, setCustSearchSelected] = useState(null); // { id, name, type }
  const [custSearchOpen, setCustSearchOpen] = useState(false);
  // Party Edit Modal
  const [partyEditModal, setPartyEditModal] = useState(null); // null | { record, form: {...} }
  const [partyEditSaving, setPartyEditSaving] = useState(false);
  const [partyMergeModal, setPartyMergeModal] = useState(null); // null | { sourceRecord, targetPartyId, remarks }
  const [partyMergeSaving, setPartyMergeSaving] = useState(false);

  // Party vs Invoice Report comparison
  const [partyComparisonData, setPartyComparisonData] = useState(null); // null | { parties: [], summary: {} }
  const [partyComparisonLoading, setPartyComparisonLoading] = useState(false);
  const [showPartyComparison, setShowPartyComparison] = useState(false); // shows the comparison modal

  // NEW: All Ledger Tab state
  const [allLedgerEntries, setAllLedgerEntries] = useState([]);
  const [allLedgerLoading, setAllLedgerLoading] = useState(false);
  const [allLedgerPagination, setAllLedgerPagination] = useState({ page: 1, limit: 100, total: 0, pages: 0 });
  const [allLedgerFilters, setAllLedgerFilters] = useState({
    startDate: todayISO,
    endDate: todayISO,
    transactionType: '',
    paymentMode: '',
    customerType: '',
    search: '',
    amountSearch: '',
    bankPaymentStartDate: '',
    bankPaymentEndDate: ''
  });
  
  // PRELOAD STATE: Track if tabs are preloaded for instant switching
  const [preloadStatus, setPreloadStatus] = useState({
    allLedger: false,
    invoices: false,
    parties: false
  });
  const creditRequestRef = useRef(0);
  const invoiceRequestRef = useRef(0);
  const allLedgerRequestRef = useRef(0);
  const [partyPage, setPartyPage] = useState(1);
  const [invoicePage, setInvoicePage] = useState(1);
  const [dayWisePage, setDayWisePage] = useState(1);
  
  // NEW: Invoice Ledger Modal state
  const [showInvoiceLedgerModal, setShowInvoiceLedgerModal] = useState(false);
  const [selectedInvoiceLedger, setSelectedInvoiceLedger] = useState(null);
  const [loadingInvoiceLedger, setLoadingInvoiceLedger] = useState(false);
  
  // NEW: Ledger state
  const [customerLedger, setCustomerLedger] = useState(null);
  const [outstandingInvoices, setOutstandingInvoices] = useState([]);
  const [paidInvoices, setPaidInvoices] = useState([]);
  const [ledgerView, setLedgerView] = useState('transactions'); // 'transactions' | 'outstanding' | 'paid' | 'payments'
  const [partyPaymentStatusFilter, setPartyPaymentStatusFilter] = useState(''); // '' | 'outstanding' | 'paid' | 'advance'
  const [expandedPayments, setExpandedPayments] = useState(new Set());
  const [paymentGroupWorking, setPaymentGroupWorking] = useState(null); // collectionId currently being deleted/edited
  const [loadingLedger, setLoadingLedger] = useState(false);
  
  // NEW: Payment allocation state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [chequeDetails, setChequeDetails] = useState({ chequeNumber: '', chequeDate: '', bankName: '' });
  const [invoiceAllocations, setInvoiceAllocations] = useState([]);
  const [pendingInvoices, setPendingInvoices] = useState([]);
  const [loadingPendingInvoices, setLoadingPendingInvoices] = useState(false);
  const [pendingInvoiceSearch, setPendingInvoiceSearch] = useState(''); // search in payment modal
  const [processingPayment, setProcessingPayment] = useState(false);
  const [availableAdvance, setAvailableAdvance] = useState(0); // Advance balance for current party
  const [advanceToUse, setAdvanceToUse] = useState(0); // How much advance user explicitly wants to apply
  
  // NEW: Cash denomination state - simplified format with total coins
  const [denominations, setDenominations] = useState({
    note500: 0,
    note200: 0,
    note100: 0,
    note50: 0,
    note20: 0,
    note10: 0,
    totalCoins: 0  // Total coins amount (not count)
  });
  
  // Bank payment password state
  const [bankPassword, setBankPassword] = useState('');
  const BANK_PASSWORD = 'merp';  // Simple password check
  
  // Bank payment date state (for ICICI/UNION - allows recording payment with specific date)
  const [bankPaymentDate, setBankPaymentDate] = useState(new Date().toISOString().split('T')[0]);

  // Remarks for payment (shown on each invoice entry in ledger)
  const [paymentRemarks, setPaymentRemarks] = useState('');
  
  // Denomination field configuration - notes only
  const DENOMINATION_FIELDS = [
    { key: 'note2000', label: '₹2000', value: 2000 },
    { key: 'note500', label: '₹500', value: 500 },
    { key: 'note200', label: '₹200', value: 200 },
    { key: 'note100', label: '₹100', value: 100 },
    { key: 'note50', label: '₹50', value: 50 },
    { key: 'note20', label: '₹20', value: 20 },
    { key: 'note10', label: '₹10', value: 10 }
  ];
  
  // Calculate total from denominations (notes × count + total coins amount)
  const denominationTotal = DENOMINATION_FIELDS.reduce((sum, field) => 
    sum + (denominations[field.key] || 0) * field.value, 0
  ) + (denominations.totalCoins || 0);
  
  // Check if any allocations are for counter sale invoices (CS-xxxxx)
  const hasCounterSaleInvoices = invoiceAllocations.some(a => a.invoiceNumber?.startsWith('CS-'));
  
  // Get user role from localStorage
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isAdmin = user.role === 'Admin';
  
  console.log('[CreditManagement] loaded - User:', user, 'isAdmin:', isAdmin);

  // Lock background scroll whenever any modal is open
  useEffect(() => {
    const anyModalOpen = showInvoiceLedgerModal || showTransactionModal || showPaymentModal || statementPreviewOpen || !!partyMergeModal || showPartyComparison;
    if (anyModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [showInvoiceLedgerModal, showTransactionModal, showPaymentModal, statementPreviewOpen, partyMergeModal, showPartyComparison]);

  // Click outside detection for MGR dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (mgrDropdownRef.current && !mgrDropdownRef.current.contains(event.target)) {
        setMgrDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Customer autocomplete search for invoice edit modal
  useEffect(() => {
    if (!invoiceEditModal) return;
    const q = custSearchQuery.trim();
    if (!q) { setCustSearchResults([]); return; }
    setCustSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/credit-ledger/customer-search?q=${encodeURIComponent(q)}`);
        setCustSearchResults(res.data.customers || []);
      } catch {
        setCustSearchResults([]);
      } finally {
        setCustSearchLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [custSearchQuery, invoiceEditModal]);

  // Re-fetch party-wise data when filters change (only if already visible or preloaded)
  useEffect(() => {
    if (mainTab !== 'parties' || !preloadStatus.parties) return undefined;
    const timer = setTimeout(fetchCreditRecords, 300);
    return () => clearTimeout(timer);
  }, [filters]);

  const fetchCreditRecords = async () => {
    const requestId = ++creditRequestRef.current;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      
      if (filters.partyType) params.append('partyType', filters.partyType);
      if (filters.creditStatus) params.append('creditStatus', filters.creditStatus);
      if (filters.search) params.append('search', filters.search);

      const response = await api.get(`/credit-management?${params}`);

      if (response.data.success && requestId === creditRequestRef.current) {
        setCreditRecords(response.data.data || []);
        return true;
      }
    } catch (error) {
      console.error('[ERR] Error fetching credit records:', error);
      if (requestId === creditRequestRef.current) {
        toast.error('Failed to load credit records');
      }
    } finally {
      if (requestId === creditRequestRef.current) {
        setLoading(false);
      }
    }
    return false;
  };

  const fetchSummary = async () => {
    try {
      console.log('[Fetch] Summary...');
      const response = await api.get('/credit-management/summary');
      console.log('[Fetch] Summary response:', response.data);

      if (response.data.success) {
        console.log('[OK] Setting summary:', response.data.data);
        setSummary(response.data.data);
      } else {
        console.log('[WARN] Summary response not successful:', response.data);
      }
    } catch (error) {
      console.error('[ERR] Error fetching summary:', error);
    }
  };

  const fetchPartyComparison = async () => {
    try {
      setPartyComparisonLoading(true);
      const params = new URLSearchParams();
      if (filters.partyType) params.append('partyType', filters.partyType);
      if (filters.search) params.append('search', filters.search);
      const response = await api.get(`/credit-management/party-comparison?${params}`);
      if (response.data.success) {
        setPartyComparisonData(response.data.data);
        setShowPartyComparison(true);
      }
    } catch (error) {
      console.error('[ERR] Error fetching party comparison:', error);
      toast.error('Failed to load comparison data');
    } finally {
      setPartyComparisonLoading(false);
    }
  };

  const handleSyncParties = async () => {
    console.log('[Sync] Sync button clicked!');
    console.log('[Sync] User:', user);
    console.log('[Sync] isAdmin:', isAdmin);
    
    try {
      console.log('[Sync] Starting sync request...');
      setSyncing(true);
      
      const response = await api.post('/credit-management/sync');
      console.log('[OK] Sync response:', response);

      if (response.data.success) {
        console.log('[OK] Sync successful:', response.data.data);
        const { created, skipped, total } = response.data.data;
        if (created > 0) {
          toast.success(`Synced ${created} new parties, ${skipped} already existed (${total} total)`);
        } else {
          toast.info(`All ${total} parties already synced - no new parties added`);
        }
        fetchCreditRecords();
        fetchSummary();
      } else {
        console.log('[WARN] Sync response not successful:', response.data);
        toast.error('Sync completed but returned unsuccessful');
      }
    } catch (error) {
      console.error('[ERR] Error syncing parties:', error);
      console.error('[ERR] Error details:', {
        message: error.message,
        response: error.response,
        data: error.response?.data
      });
      const errorMessage = error.response?.data?.message || error.message || 'Failed to sync parties';
      toast.error(errorMessage);
    } finally {
      console.log('[Sync] Finished, setting syncing to false');
      setSyncing(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active': return 'bg-indigo-100 text-indigo-700';
      case 'Overdue': return 'bg-amber-100 text-amber-700 border border-amber-200';
      case 'Blocked': return 'bg-red-600 text-white';
      case 'Cleared': return 'bg-slate-100 text-slate-600';
      default: return 'bg-slate-100 text-slate-600';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Active': return '✓';
      case 'Overdue': return '!';
      case 'Blocked': return '✗';
      case 'Cleared': return '✓';
      default: return '•';
    }
  };

  // NEW: Open Invoice Ledger Modal
  const handleOpenInvoiceLedger = async (invoice) => {
    try {
      setLoadingInvoiceLedger(true);
      setShowInvoiceLedgerModal(true);
      console.log('[InvoiceLedger] Opening for:', invoice.invoiceNumber);
      
      const result = await getInvoiceDetails(invoice.invoiceNumber);
      console.log('[InvoiceLedger] Result:', result);
      
      if (result.success) {
        setSelectedInvoiceLedger({
          ...result.data,
          customerName: invoice.customerName,
          customerType: invoice.customerType,
          salesmanName: invoice.salesmanName,
          managerName: invoice.managerName,
          invoiceDate: invoice.date
        });
      } else {
        toast.error('Failed to load invoice ledger');
      }
    } catch (error) {
      console.error('[InvoiceLedger] Error:', error);
      toast.error('Failed to load invoice ledger');
    } finally {
      setLoadingInvoiceLedger(false);
    }
  };

  // NEW: Fetch Invoice Report — accepts optional explicit filters to avoid stale closure issues
  const fetchInvoiceReport = async (filtersToUse) => {
    const requestId = ++invoiceRequestRef.current;
    try {
      setInvoiceReportLoading(true);
      const filters = filtersToUse || invoiceFilters;
      const result = await getDayWiseInvoiceReport(filters);
      
      if (result.success && requestId === invoiceRequestRef.current) {
        setInvoiceReportData(result.data);
        return true;
      }
    } catch (error) {
      console.error('[InvoiceReport] Error:', error);
      if (requestId === invoiceRequestRef.current) {
        toast.error('Failed to load invoice report');
      }
    } finally {
      if (requestId === invoiceRequestRef.current) {
        setInvoiceReportLoading(false);
      }
    }
    return false;
  };

  const handlePreviewStatementImport = async () => {
    if (!statementFile) {
      toast.error('Please choose a statement file first');
      return;
    }

    if (!statementImportForm.creditReceivedDate) {
      toast.error('Please select Credit Received Date');
      return;
    }

    try {
      setStatementPreviewLoading(true);
      const result = await previewBankStatementImport({
        file: statementFile,
        creditReceivedDate: statementImportForm.creditReceivedDate,
        paymentMode: statementImportForm.paymentMode,
        remark: statementImportForm.remark
      });

      if (result.success) {
        setStatementPreview(result.data);
        setExcludedStatementRows(new Set());
        setStatementPreviewOpen(true);
        toast.success(`Preview ready: ${result.data.summary.readyToImport} row(s) ready`);
      }
    } catch (error) {
      console.error('[StatementImport Preview] Error:', error);
      toast.error(error.response?.data?.message || 'Failed to generate preview');
    } finally {
      setStatementPreviewLoading(false);
    }
  };

  const handleConfirmStatementImport = async () => {
    const readyRows = (statementPreview?.previewRows || []).filter((row) => row.status === 'READY' && !excludedStatementRows.has(row.rowNumber));
    if (!readyRows.length) {
      toast.error('No READY rows to import (all excluded)');
      return;
    }

    const proceed = window.confirm(`Import ${readyRows.length} mapped row(s) now?`);
    if (!proceed) return;

    try {
      setStatementConfirmLoading(true);

      const result = await confirmBankStatementImport({
        rows: readyRows.map((row) => ({
          invoiceNumber: row.invoiceNumber,
          amount: row.amount,
          customerNameFromSheet: row.customerNameFromSheet,
          rowNumber: row.rowNumber
        })),
        creditReceivedDate: statementImportForm.creditReceivedDate,
        paymentMode: statementImportForm.paymentMode,
        remark: statementImportForm.remark
      });

      if (result.success) {
        const imported = result.data?.imported || 0;
        const duplicates = result.data?.duplicates || 0;
        const notFound = result.data?.notFound || 0;
        const errors = result.data?.errors?.length || 0;

        toast.success(`Import done. Imported: ${imported}, Duplicates: ${duplicates}, Not Found: ${notFound}, Errors: ${errors}`);

        setStatementPreviewOpen(false);
        setStatementPreview(null);
        setStatementFile(null);
        setExcludedStatementRows(new Set());

        await fetchInvoiceReport();
        if (mainTab === 'allLedger') {
          await fetchAllLedgerEntries(1);
        }
      }
    } catch (error) {
      console.error('[StatementImport Confirm] Error:', error);
      toast.error(error.response?.data?.message || 'Failed to confirm import');
    } finally {
      setStatementConfirmLoading(false);
    }
  };

  // NEW: Fetch All Ledger Entries
  const fetchAllLedgerEntries = async (page = 1) => {
    const requestId = ++allLedgerRequestRef.current;
    try {
      setAllLedgerLoading(true);
      const result = await getAllLedgerEntries({
        ...allLedgerFilters,
        page,
        limit: 100
      });
      if (result.success && requestId === allLedgerRequestRef.current) {
        setAllLedgerEntries(result.data.entries || []);
        setAllLedgerPagination(result.data.pagination || { page: 1, limit: 100, total: 0, pages: 0 });
        return true;
      }
    } catch (error) {
      console.error('[AllLedger] Error:', error);
      if (requestId === allLedgerRequestRef.current) {
        toast.error('Failed to load ledger entries');
      }
    } finally {
      if (requestId === allLedgerRequestRef.current) {
        setAllLedgerLoading(false);
      }
    }
    return false;
  };

  // Delete ledger entry state
  const [deletingEntryId, setDeletingEntryId] = useState(null);

  // NEW: Download All Ledger PDF
  const [downloadingPDF, setDownloadingPDF] = useState(false);
  const handleDownloadLedgerPDF = async () => {
    try {
      setDownloadingPDF(true);
      toast.info('Generating PDF...');
      await downloadAllLedgerPDF(allLedgerFilters);
      toast.success('PDF downloaded successfully!');
    } catch (error) {
      console.error('[PDF Download] Error:', error);
      toast.error('Failed to download PDF');
    } finally {
      setDownloadingPDF(false);
    }
  };

  // Download outstanding invoices as PDF for selected party
  const [downloadingOutstandingPDF, setDownloadingOutstandingPDF] = useState(false);
  const [downloadingPartyLedgerPDF, setDownloadingPartyLedgerPDF] = useState(false);
  const handleDownloadOutstandingPDF = async () => {
    if (!selectedRecord) return;
    const customerId = typeof selectedRecord.partyId === 'object' ? selectedRecord.partyId._id : selectedRecord.partyId;
    const partyName = selectedRecord.partyName || 'party';
    try {
      setDownloadingOutstandingPDF(true);
      toast.info('Generating PDF...');
      const safeName = partyName.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'party';
      const fileDate = new Date().toISOString().split('T')[0];
      await downloadCustomerOutstandingPDF(customerId, selectedRecord.partyType, `outstanding-${safeName}-${fileDate}.pdf`);
      toast.success('PDF downloaded!');
    } catch (error) {
      console.error('[Outstanding PDF] Error:', error);
      if (error.response?.status === 404) {
        toast.error('No outstanding invoices found for this party');
      } else {
        toast.error('Failed to download PDF');
      }
    } finally {
      setDownloadingOutstandingPDF(false);
    }
  };

  // Download a professional statement for the party currently open in the
  // transaction ledger. It intentionally uses the already-loaded ledger so
  // the PDF and the on-screen running balance cannot disagree.
  const handleDownloadPartyLedgerPDF = async () => {
    if (!selectedRecord || !customerLedger?.ledger?.length) {
      toast.error('No transaction ledger available to export');
      return;
    }

    try {
      setDownloadingPartyLedgerPDF(true);
      toast.info('Generating party statement...');

      const { jsPDF, autoTable } = await loadPDF();
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const ledger = [...customerLedger.ledger].sort(
        (a, b) => new Date(a.transactionDate || a.createdAt || 0) - new Date(b.transactionDate || b.createdAt || 0)
      );
      const amount = (value) => `Rs. ${Math.round(Math.abs(Number(value) || 0)).toLocaleString('en-IN')}`;
      const signedAmount = (value) => {
        const numericValue = Number(value) || 0;
        return `${numericValue < 0 ? '-' : ''}Rs. ${Math.round(Math.abs(numericValue)).toLocaleString('en-IN')}`;
      };
      const date = (value) => fmtDate(value, DATE_IN_DMY);
      const partyName = selectedRecord.partyName || 'Party';
      const partyType = selectedRecord.partyType || 'Customer';
      const generatedOn = date(new Date());
      const statementStart = ledger.length ? date(ledger[0].transactionDate || ledger[0].createdAt) : '-';
      const statementEnd = ledger.length ? date(ledger[ledger.length - 1].transactionDate || ledger[ledger.length - 1].createdAt) : '-';

      let runningBalance = 0;
      const rows = ledger.map((entry) => {
        runningBalance += Number(entry.amount) || 0;
        const isDebit = (Number(entry.amount) || 0) > 0;
        const isAdvance = entry.transactionType === 'CREDIT_RECEIVED' && !entry.invoiceNumber;
        const typeLabels = {
          CREDIT_GIVEN: 'Credit Given',
          CREDIT_RECEIVED: isAdvance ? 'Advance Received' : 'Credit Received',
          CHEQUE_BOUNCE: 'Cheque Bounce',
          ADVANCE_APPLIED: 'Advance Applied',
          BILL_CANCELLED: 'Bill Cancelled',
          ADJUSTMENT: 'Adjustment'
        };
        const type = typeLabels[entry.transactionType] || String(entry.transactionType || 'Transaction').replace(/_/g, ' ');
        const details = [
          entry.paymentMode ? `Mode: ${entry.paymentMode}` : '',
          entry.chequeNumber ? `Cheque: ${entry.chequeNumber}` : '',
          entry.bankName ? `Bank: ${entry.bankName}` : '',
          entry.description || entry.source || '',
          entry.driverName ? `Driver: ${entry.driverName}` : ''
        ].filter(Boolean).join(' | ');

        return [
          date(entry.transactionDate || entry.createdAt),
          type,
          entry.invoiceNumber || (isAdvance ? 'Advance' : '-'),
          details || '-',
          isDebit ? amount(entry.amount) : '-',
          !isDebit && Number(entry.amount) !== 0 ? amount(entry.amount) : '-',
          signedAmount(runningBalance)
        ];
      });

      const totalGiven = ledger
        .filter((entry) => entry.transactionType === 'CREDIT_GIVEN')
        .reduce((sum, entry) => sum + Math.abs(Number(entry.amount) || 0), 0);
      const totalReceived = ledger
        .filter((entry) => entry.transactionType === 'CREDIT_RECEIVED')
        .reduce((sum, entry) => sum + Math.abs(Number(entry.amount) || 0), 0);

      // Branded statement header.
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 297, 28, 'F');
      doc.setFillColor(185, 28, 28);
      doc.rect(0, 0, 5, 28, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.text('MAHAVIR ENTERPRISE', 14, 12);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text('CREDIT ACCOUNT STATEMENT', 14, 19);
      doc.text(`Generated: ${generatedOn}`, 282, 12, { align: 'right' });
      doc.text(`Statement: ${statementStart} to ${statementEnd}`, 282, 19, { align: 'right' });

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text(partyName, 14, 40);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(`${partyType}${selectedRecord.partyCode ? `  |  Code: ${selectedRecord.partyCode}` : ''}`, 14, 46);

      // Summary cards.
      const cards = [
        { label: 'TOTAL CREDIT GIVEN', value: totalGiven, color: [30, 41, 59] },
        { label: 'TOTAL RECEIVED', value: totalReceived, color: [22, 101, 52] },
        { label: 'CURRENT BALANCE', value: runningBalance, color: runningBalance > 0 ? [185, 28, 28] : [22, 101, 52] }
      ];
      cards.forEach((card, index) => {
        const x = 14 + (index * 88);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, 52, 82, 18, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(card.label, x + 5, 59);
        doc.setFontSize(12);
        doc.setTextColor(...card.color);
        doc.text(signedAmount(card.value), x + 5, 66);
      });

      autoTable(doc, {
        startY: 77,
        margin: { left: 14, right: 14, bottom: 17 },
        head: [['Date', 'Transaction', 'Invoice / Ref', 'Details', 'Debit', 'Credit', 'Running Balance']],
        body: rows,
        theme: 'grid',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
          cellPadding: 2.4
        },
        bodyStyles: {
          fontSize: 8,
          textColor: [51, 65, 85],
          cellPadding: 2.2,
          valign: 'middle'
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 27 },
          1: { cellWidth: 34 },
          2: { cellWidth: 32 },
          3: { cellWidth: 104 },
          4: { cellWidth: 27, halign: 'right', textColor: [71, 85, 105] },
          5: { cellWidth: 27, halign: 'right', textColor: [22, 101, 52] },
          6: { cellWidth: 32, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] }
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 1 && data.cell.raw === 'Cheque Bounce') {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fontStyle = 'bold';
          }
        },
        didDrawPage: (data) => {
          const pageHeight = doc.internal.pageSize.getHeight();
          doc.setDrawColor(226, 232, 240);
          doc.line(14, pageHeight - 12, 283, pageHeight - 12);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(100, 116, 139);
          doc.text('System-generated statement | Please retain for your records', 14, pageHeight - 7);
          doc.text(`Page ${data.pageNumber}`, 283, pageHeight - 7, { align: 'right' });
        }
      });

      const finalY = doc.lastAutoTable?.finalY || 77;
      const pageHeight = doc.internal.pageSize.getHeight();
      if (finalY > pageHeight - 27) doc.addPage();
      const summaryY = finalY > pageHeight - 27 ? 22 : finalY + 10;
      doc.setFillColor(255, 247, 237);
      doc.setDrawColor(253, 186, 116);
      doc.roundedRect(14, summaryY, 269, 12, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(124, 45, 18);
      doc.text('Balance interpretation:', 19, summaryY + 7.5);
      doc.setFont('helvetica', 'normal');
      doc.text('Debit increases the party balance; credit represents a collection received.', 55, summaryY + 7.5);

      const safeName = partyName.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'party';
      doc.save(`credit-statement-${safeName}-${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('Party statement PDF downloaded');
    } catch (error) {
      console.error('[Party Ledger PDF] Error:', error);
      toast.error('Failed to generate party statement PDF');
    } finally {
      setDownloadingPartyLedgerPDF(false);
    }
  };

  // Download outstanding invoices as Excel for selected party (uses already-fetched data)
  const [downloadingOutstandingExcel, setDownloadingOutstandingExcel] = useState(false);
  const handleDownloadOutstandingExcel = async () => {
    if (!selectedRecord || !outstandingInvoices.length) {
      toast.error('No outstanding invoices to export');
      return;
    }
    try {
      setDownloadingOutstandingExcel(true);
      const XLSX = await loadXLSX();
      const partyName = selectedRecord.partyName || 'Party';
      // Sort oldest → newest (same as mobile app format)
      const sorted = [...outstandingInvoices].sort((a, b) => {
        const da = new Date(a.invoiceDate || a.createdAt || 0);
        const db = new Date(b.invoiceDate || b.createdAt || 0);
        return da - db;
      });
      const rows = sorted.map((inv, idx) => {
        const invDate = inv.invoiceDate || inv.createdAt;
        return {
          'S.No': idx + 1,
          'Date': formatDateDMY(invDate, '-'),
          'Invoice #': inv.invoiceNumber || '-',
          'Driver / Salesman': inv.driverName || inv.salesmanName || '-',
          'Total Amount (₹)': parseFloat(inv.totalAmount ?? inv.invoiceAmount ?? 0) || 0,
          'Paid Amount (₹)': parseFloat(inv.paidAmount ?? inv.creditReceivedAmount ?? 0) || 0,
          'Pending Amount (₹)': parseFloat(inv.pendingAmount ?? inv.remainingBalance ?? 0) || 0,
        };
      });
      const ws = XLSX.utils.json_to_sheet(rows);
      // Column widths
      ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 18 }, { wch: 22 }, { wch: 16 }, { wch: 15 }, { wch: 16 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Outstanding Bills');
      const safeName = partyName.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'party';
      const fileDate = new Date().toISOString().split('T')[0];
      XLSX.writeFile(wb, `outstanding-${safeName}-${fileDate}.xlsx`);
      toast.success('Excel downloaded!');
    } catch (error) {
      console.error('[Outstanding Excel] Error:', error);
      toast.error('Failed to export Excel');
    } finally {
      setDownloadingOutstandingExcel(false);
    }
  };

  // Handle delete ledger entry
  const handleDeleteLedgerEntry = async (entry) => {
    const pass = window.prompt(`Enter password to delete:\n${entry.customerName} • ${entry.transactionType} • ₹${Math.abs(entry.amount).toLocaleString('en-IN')}`);
    if (pass !== 'merp') {
      if (pass !== null) toast.error('Incorrect password');
      return;
    }

    try {
      setDeletingEntryId(entry._id);
      const result = await deleteLedgerEntry(entry._id);
      if (result.success) {
        toast.success(`Deleted: ${entry.customerName} - ₹${Math.abs(entry.amount).toLocaleString('en-IN')}`);
        // Refresh the ledger entries
        fetchAllLedgerEntries(allLedgerPagination.page);
      } else {
        toast.error(result.message || 'Failed to delete entry');
      }
    } catch (error) {
      console.error('[DeleteLedgerEntry] Error:', error);
      toast.error(error.response?.data?.message || 'Failed to delete ledger entry');
    } finally {
      setDeletingEntryId(null);
    }
  };

  // Load only the visible invoice tab and its summary on mount. The other
  // large datasets are fetched when their tab is first opened.
  useEffect(() => {
    fetchInvoiceReport().then(loaded => {
      if (loaded) setPreloadStatus(prev => ({ ...prev, invoices: true }));
    });
    fetchSummary();
  }, []);

  // Heavy tab datasets are loaded only when the user first opens that tab.
  useEffect(() => {
    const loadActiveTab = async () => {
      if (mainTab === 'allLedger' && !preloadStatus.allLedger) {
        const loaded = await fetchAllLedgerEntries(1);
        if (loaded) setPreloadStatus(prev => ({ ...prev, allLedger: true }));
      } else if (mainTab === 'parties' && !preloadStatus.parties) {
        const loaded = await fetchCreditRecords();
        if (loaded) setPreloadStatus(prev => ({ ...prev, parties: true }));
      }
    };
    loadActiveTab();
  }, [mainTab]);

  // Load all ledger when filters change (but don't block if already visible)
  useEffect(() => {
    if (mainTab !== 'allLedger' || !preloadStatus.allLedger) return undefined;
    const timer = setTimeout(() => fetchAllLedgerEntries(1), 300);
    return () => clearTimeout(timer);
  }, [
    allLedgerFilters.startDate,
    allLedgerFilters.endDate,
    allLedgerFilters.transactionType,
    allLedgerFilters.paymentMode,
    allLedgerFilters.customerType,
    allLedgerFilters.search,
    allLedgerFilters.bankPaymentStartDate,
    allLedgerFilters.bankPaymentEndDate
  ]);

  // Invoice report fetch is ONLY triggered by explicit Search button / Enter key.
  // No auto-trigger on any filter change — everything waits for user confirmation.

  // Commit all pending filters and immediately fetch with those values.
  // Pass filters directly to fetchInvoiceReport to avoid React async state lag.
  const commitAndFetch = useCallback(() => {
    setInvoiceFilters({ ...pendingFilters });
    fetchInvoiceReport({ ...pendingFilters });
  }, [pendingFilters]);

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') commitAndFetch();
  };

  // NEW: Load customer ledger
  const loadCustomerLedger = async (customerId, customerType) => {
    try {
      setLoadingLedger(true);
      if (!customerId) {
        console.error('[Ledger] No customerId provided');
        toast.error('Invalid customer ID');
        return;
      }
      
      // Run all 3 API calls in parallel — reduces wall-clock time to max(T1,T2,T3)
      const [result, invoicesResult, paidResult] = await Promise.all([
        getCustomerLedger(customerId),
        getOutstandingInvoices({ customerId, customerType }),
        getPaidInvoices({ customerId, customerType })
      ]);
      
      if (result.success) setCustomerLedger(result.data);
      if (invoicesResult.success) setOutstandingInvoices(invoicesResult.data || []);
      if (paidResult.success) setPaidInvoices(paidResult.data || []);
    } catch (error) {
      console.error('[Ledger] Error:', error);
      toast.error(`Failed to load ledger: ${error.response?.data?.message || error.message}`);
    } finally {
      setLoadingLedger(false);
    }
  };

  const handleViewLedger = (record) => {
    console.log('[handleViewLedger] Record:', record);
    console.log('[handleViewLedger] partyId type:', typeof record.partyId, record.partyId);
    
    // Extract ID if partyId is an object
    const customerId = typeof record.partyId === 'object' ? record.partyId._id : record.partyId;
    
    setSelectedRecord(record);
    setShowTransactionModal(true);
    setLedgerView('transactions');
    loadCustomerLedger(customerId, record.partyType);
  };

  // NEW: Open payment modal from Invoice tab (for a specific invoice)
  const handleInvoicePay = async (invoice) => {
    console.log('[handleInvoicePay] Opening payment modal for invoice:', invoice.invoiceNumber);
    const customerId = invoice.customerId;
    if (!customerId) {
      toast.error('Customer ID not found for this invoice');
      return;
    }
    
    // Build a selectedRecord compatible with the existing payment modal
    const record = {
      partyId: customerId,
      partyName: invoice.customerName,
      partyType: invoice.customerType || 'Retailer',
      outstandingBalance: invoice.balanceAmount || 0,
      advanceBalance: 0
    };
    
    setSelectedRecord(record);
    setPaymentMode('CASH');
    setPaymentAmount('');
    setChequeDetails({ chequeNumber: '', chequeDate: '', bankName: '' });
    setInvoiceAllocations([]);
    setAvailableAdvance(0);
    setAdvanceToUse(0);
    setDenominations({
      note500: 0, note200: 0, note100: 0, note50: 0,
      note20: 0, note10: 0, totalCoins: 0
    });
    setBankPaymentDate(new Date().toISOString().split('T')[0]);
    setBankPassword('');
    setPendingInvoiceSearch('');
    setPaymentRemarks('');
    setShowPaymentModal(true);
    
    // Load pending invoices for this customer
    try {
      setLoadingPendingInvoices(true);
      const result = await getCustomerOutstandingInvoices(customerId, record.partyType);
      console.log('[handleInvoicePay] Pending Invoices Result:', result);
      
      if (result.success) {
        const invoices = result.data?.invoices || [];
        setPendingInvoices(invoices);
        // Override with live-computed advance balance from ledger
        if (typeof result.data?.advanceBalance === 'number') {
          setAvailableAdvance(result.data.advanceBalance);
        }
        // Auto-allocate the clicked invoice's balance
        const matchedInvoice = invoices.find(i => i.invoiceNumber === invoice.invoiceNumber);
        if (matchedInvoice && matchedInvoice.pendingAmount > 0) {
          setInvoiceAllocations([{ invoiceNumber: matchedInvoice.invoiceNumber, amount: matchedInvoice.pendingAmount }]);
          setPaymentAmount(String(matchedInvoice.pendingAmount));
        } else if (invoice.balanceAmount > 0) {
          // Fallback: use balance from the report data
          setInvoiceAllocations([{ invoiceNumber: invoice.invoiceNumber, amount: invoice.balanceAmount }]);
          setPaymentAmount(String(invoice.balanceAmount));
        }
      }
    } catch (error) {
      console.error('[handleInvoicePay] Error loading pending invoices:', error);
      toast.error('Failed to load pending invoices');
      // Still allow manual entry even if loading fails
      if (invoice.balanceAmount > 0) {
        setPendingInvoices([{ invoiceNumber: invoice.invoiceNumber, totalAmount: invoice.invoiceAmount, paidAmount: invoice.creditReceivedAmount || 0, pendingAmount: invoice.balanceAmount }]);
        setInvoiceAllocations([{ invoiceNumber: invoice.invoiceNumber, amount: invoice.balanceAmount }]);
        setPaymentAmount(String(invoice.balanceAmount));
      }
    } finally {
      setLoadingPendingInvoices(false);
    }
  };

  // NEW: Open payment allocation modal
  const handleReceivePayment = async (record) => {
    console.log('[handleReceivePayment] Opening payment modal for:', record);
    const customerId = typeof record.partyId === 'object' ? record.partyId._id : record.partyId;
    
    setSelectedRecord(record);
    setPaymentMode('CASH');
    setPaymentAmount('');
    setChequeDetails({ chequeNumber: '', chequeDate: '', bankName: '' });
    setInvoiceAllocations([]);
    // Set available advance from record
    const advance = parseFloat(record.advanceBalance || 0);
    setAvailableAdvance(advance);
    setAdvanceToUse(0); // always reset — user chooses explicitly
    // Reset denominations
    setDenominations({
      note2000: 0, note500: 0, note200: 0, note100: 0, note50: 0,
      note20: 0, note10: 0, coin10: 0, coin5: 0, coin2: 0, coin1: 0
    });
    // Reset bank payment date to today
    setBankPaymentDate(new Date().toISOString().split('T')[0]);
    setBankPassword('');
    setPendingInvoiceSearch('');
    setPaymentRemarks('');
    setShowPaymentModal(true);
    
    // Load pending invoices for this customer
    try {
      setLoadingPendingInvoices(true);
      const result = await getCustomerOutstandingInvoices(customerId, record.partyType);
      console.log('[Pending Invoices] Result:', result);
      
      if (result.success) {
        setPendingInvoices(result.data?.invoices || []);
        // Override with live-computed advance balance from ledger (always accurate)
        if (typeof result.data?.advanceBalance === 'number') {
          setAvailableAdvance(result.data.advanceBalance);
        }
      }
    } catch (error) {
      console.error('[Pending Invoices] Error:', error);
      toast.error('Failed to load pending invoices');
    } finally {
      setLoadingPendingInvoices(false);
    }
  };

  // NEW: Handle allocation amount change
  const handleAllocationChange = (invoiceNumber, amount) => {
    setInvoiceAllocations(prev => {
      const existing = prev.find(a => a.invoiceNumber === invoiceNumber);
      let next;
      if (existing) {
        if (!amount || parseFloat(amount) === 0) {
          next = prev.filter(a => a.invoiceNumber !== invoiceNumber);
        } else {
          next = prev.map(a => a.invoiceNumber === invoiceNumber ? { ...a, amount: parseFloat(amount) } : a);
        }
      } else if (amount && parseFloat(amount) > 0) {
        next = [...prev, { invoiceNumber, amount: parseFloat(amount) }];
      } else {
        next = prev;
      }

      // Auto-sync total amount to manual allocations
      const nextTotal = next.reduce((sum, a) => sum + (parseFloat(a.amount) || 0), 0);
      setPaymentAmount(nextTotal > 0 ? String(nextTotal) : '');
      return next;
    });
  };

  // NEW: Calculate total allocated
  const totalAllocated = invoiceAllocations.reduce((sum, a) => sum + (parseFloat(a.amount) || 0), 0);

  // Auto-allocate entered amount across invoices FIFO (oldest first)
  const autoAllocate = (amountStr) => {
    const total = parseFloat(amountStr);
    if (!total || total <= 0 || pendingInvoices.length === 0) {
      setInvoiceAllocations([]);
      return;
    }
    let remaining = total;
    const allocations = [];
    for (const invoice of pendingInvoices) {
      if (remaining <= 0) break;
      const pending = parseFloat(invoice.pendingAmount) || 0;
      if (pending <= 0) continue;
      const allocate = Math.min(pending, remaining);
      allocations.push({ invoiceNumber: invoice.invoiceNumber, amount: allocate });
      remaining -= allocate;
    }
    setInvoiceAllocations(allocations);
  };

  // Filtered invoices: apply client-side filters and derive live summary
  const filteredInvoices = useMemo(() => {
    const list = invoiceReportData?.invoices || [];
    return list.filter(inv => {
      const paymentStatus = getInvoicePaymentStatus(inv);

      if (invoiceFilters.paymentStatus === 'outstanding' && paymentStatus !== 'outstanding') return false;
      if (invoiceFilters.paymentStatus === 'paid' && paymentStatus !== 'paid') return false;
      if (invoiceFilters.paymentStatus === 'advance' && paymentStatus !== 'advance') return false;

      if (invoiceFilters.amountSearch) {
        const amtStr = invoiceFilters.amountSearch.trim();
        const invAmt = String(inv.invoiceAmount || '');
        const balAmt = String(inv.balanceAmount || '');
        const recAmt = String(inv.creditReceivedAmount || '');
        if (!invAmt.includes(amtStr) && !balAmt.includes(amtStr) && !recAmt.includes(amtStr)) return false;
      }

      if (invoiceFilters.salesmanSearch) {
        const q = invoiceFilters.salesmanSearch.toLowerCase();
        const hasSalesmanName = !!(inv.salesmanName || '').trim();
        const directMatch = (inv.salesmanName || '').toLowerCase().includes(q);
        // Only fall back to MGR→Salesman mapping when the invoice has no salesman name stored.
        // If salesmanName is present, trust it — don't let a coincidental MGR mapping override it.
        const mappingMatch = !hasSalesmanName && getMappedSalesman(inv.managerName).toLowerCase().includes(q);
        if (!directMatch && !mappingMatch) return false;
      }

      if (invoiceFilters.managerSearch && (Array.isArray(invoiceFilters.managerSearch) ? invoiceFilters.managerSearch.length > 0 : String(invoiceFilters.managerSearch).trim() !== '')) {
        const selectedManagers = (Array.isArray(invoiceFilters.managerSearch) ? invoiceFilters.managerSearch : String(invoiceFilters.managerSearch).split(','))
          .map(m => m.trim().toLowerCase())
          .filter(Boolean);
        const invMgr = (inv.managerName || '').trim().toLowerCase();
        const match = selectedManagers.some(m => {
          if (m === '-') {
            return !invMgr || invMgr === '-';
          }
          return invMgr === m || invMgr.includes(m);
        });
        if (!match) return false;
      }

      return true;
    });
  }, [invoiceReportData?.invoices, invoiceFilters.paymentStatus, invoiceFilters.amountSearch, invoiceFilters.salesmanSearch, invoiceFilters.managerSearch]);

  // Filtered All Ledger entries: apply client-side amount search
  const filteredAllLedgerEntries = useMemo(() => {
    if (!allLedgerFilters.amountSearch) return allLedgerEntries;
    const amtStr = allLedgerFilters.amountSearch.trim();
    if (!amtStr) return allLedgerEntries;
    return allLedgerEntries.filter(entry => {
      const absAmt = String(Math.abs(entry.amount || 0));
      return absAmt.includes(amtStr);
    });
  }, [allLedgerEntries, allLedgerFilters.amountSearch]);

  // All Ledger totals from filtered entries
  const allLedgerTotals = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    filteredAllLedgerEntries.forEach(entry => {
      if (entry.amount > 0) totalDebit += entry.amount;
      else totalCredit += Math.abs(entry.amount);
    });
    return { totalDebit, totalCredit, count: filteredAllLedgerEntries.length };
  }, [filteredAllLedgerEntries]);

  const filteredSummary = useMemo(() => ({
    totalBills: filteredInvoices.length,
    totalInvoiceAmount: filteredInvoices.reduce((s, i) => s + (parseFloat(i.invoiceAmount) || 0), 0),
    totalCreditReceived: filteredInvoices.reduce((s, i) => s + (parseFloat(i.creditReceivedAmount) || 0), 0),
    totalBalance: filteredInvoices.reduce((s, i) => s + (parseFloat(i.balanceAmount) || 0), 0),
  }), [filteredInvoices]);

  // Only the rows on the current page are handed to React. Totals above and the
  // PDF/Excel exports keep using the full `filteredInvoices` list.
  const invoicePageCount = Math.max(1, Math.ceil(filteredInvoices.length / INVOICE_PAGE_SIZE));
  const paginatedInvoices = useMemo(() => {
    const start = (invoicePage - 1) * INVOICE_PAGE_SIZE;
    return filteredInvoices.slice(start, start + INVOICE_PAGE_SIZE);
  }, [filteredInvoices, invoicePage]);

  // A new result set (or a changed filter) should always land the user on page 1.
  useEffect(() => { setInvoicePage(1); }, [filteredInvoices]);

  // Day-wise grouping is derived here rather than sent by the API — it is a pure
  // regrouping of `invoices`, and shipping both doubled the response size.
  // Mirrors the previous server-side grouping exactly: group by `inv.date`,
  // newest day first, running totals per day.
  const dayWiseReportDays = useMemo(() => {
    const invoices = invoiceReportData?.invoices;
    if (!invoices) return [];

    const byDate = new Map();
    for (const inv of invoices) {
      let day = byDate.get(inv.date);
      if (!day) {
        day = { date: inv.date, invoices: [], totalInvoiceAmount: 0, totalCreditReceived: 0, totalBalance: 0 };
        byDate.set(inv.date, day);
      }
      day.invoices.push(inv);
      day.totalInvoiceAmount += inv.invoiceAmount;
      day.totalCreditReceived += inv.creditReceivedAmount;
      day.totalBalance += inv.balanceAmount;
    }

    return [...byDate.values()].sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [invoiceReportData?.invoices]);
  const dayWisePageCount = Math.max(1, Math.ceil(dayWiseReportDays.length / DAYWISE_PAGE_SIZE));
  const paginatedDayWiseReport = useMemo(() => {
    const start = (dayWisePage - 1) * DAYWISE_PAGE_SIZE;
    return dayWiseReportDays.slice(start, start + DAYWISE_PAGE_SIZE);
  }, [dayWiseReportDays, dayWisePage]);

  useEffect(() => { setDayWisePage(1); }, [dayWiseReportDays]);

  const filteredPartyRecords = useMemo(() => {
    return creditRecords.filter((record) => {
      if (!partyListPaymentStatusFilter) return true;

      const outstanding = parseFloat(record.outstandingBalance) || 0;
      const advance = parseFloat(record.advanceBalance) || 0;

      if (partyListPaymentStatusFilter === 'outstanding') {
        return outstanding > 0.01;
      }
      if (partyListPaymentStatusFilter === 'paid') {
        return Math.abs(outstanding) <= 0.01 && advance <= 0.01;
      }
      if (partyListPaymentStatusFilter === 'advance') {
        return advance > 0.01 || outstanding < -0.01;
      }

      return true;
    });
  }, [creditRecords, partyListPaymentStatusFilter]);

  const sortedPartyRecords = useMemo(
    () => [...filteredPartyRecords].sort(
      (a, b) => (b.outstandingBalance || 0) - (a.outstandingBalance || 0)
    ),
    [filteredPartyRecords]
  );
  const partyPageCount = Math.max(1, Math.ceil(sortedPartyRecords.length / PARTY_PAGE_SIZE));
  const paginatedPartyRecords = useMemo(() => {
    const start = (partyPage - 1) * PARTY_PAGE_SIZE;
    return sortedPartyRecords.slice(start, start + PARTY_PAGE_SIZE);
  }, [sortedPartyRecords, partyPage]);

  useEffect(() => {
    setPartyPage(1);
  }, [creditRecords, partyListPaymentStatusFilter]);

  useEffect(() => {
    if (partyPage > partyPageCount) setPartyPage(partyPageCount);
  }, [partyPage, partyPageCount]);

  // Excel download for Invoice Report
  const handleDownloadInvoiceExcel = async () => {
    const XLSX = await loadXLSX();
    // Sort invoices from old to new (ascending order by date)
    const sortedInvoices = [...filteredInvoices].sort((a, b) => {
      const dateA = new Date(a.date || a.createdAt || 0);
      const dateB = new Date(b.date || b.createdAt || 0);
      return dateA - dateB;
    });

    const rows = sortedInvoices.map((inv, idx) => {
      const invoiceAmt = parseFloat(inv.invoiceAmount) || 0;
      const receivedAmt = parseFloat(inv.creditReceivedAmount) || 0;
      const paymentStatus = getInvoicePaymentStatus(inv);
      return {
        'S.No': idx + 1,
        'Date': formatDateDMY(inv.date, '-'),
        'Invoice #': inv.invoiceNumber,
        'Customer Name': inv.customerName,
        'Invoice Amount': invoiceAmt,
        'Credit Received': receivedAmt,
        'Received Date': formatDateDMY(inv.creditReceivedDate, '-'),
        'Balance': parseFloat(inv.balanceAmount) || 0,
        'Status': getInvoicePaymentStatusLabel(paymentStatus),
        'Salesman': inv.salesmanName || '-',
        'MGR': inv.managerName || '-',
        'Type': inv.customerType || '-',
      };
    });

    // Add totals row
    rows.push({
      'S.No': '',
      'Date': '',
      'Invoice #': '',
      'Customer Name': `TOTAL (${filteredSummary.totalBills} bills)`,
      'Invoice Amount': filteredSummary.totalInvoiceAmount,
      'Credit Received': filteredSummary.totalCreditReceived,
      'Received Date': '',
      'Balance': filteredSummary.totalBalance,
      'Status': '',
      'Salesman': '',
      'MGR': '',
      'Type': '',
    });

    const ws = XLSX.utils.json_to_sheet(rows);

    // Set page margins: top, bottom, left, right margins in inches
    ws['!pageMargins'] = {
      left: 0.5,
      right: 0.5,
      top: 0.5,
      bottom: 0.5,
      header: 0.3,
      footer: 0.3
    };

    // Set page setup for printing: Landscape and fit to page width
    ws['!pageSetup'] = {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    };

    // Show grid lines in the sheet view
    ws['!views'] = [
      { showGridLines: true }
    ];

    // Freeze the header row (row 1)
    ws['!freeze'] = {
      xSplit: 0,
      ySplit: 1,
      topLeftCell: 'A2',
      activePane: 'bottomLeft',
      state: 'frozen'
    };

    // Row heights: make header row taller (24pt) and data/totals rows taller (18pt)
    const rowHeights = [{ hpt: 24 }];
    for (let i = 0; i < rows.length; i++) {
      rowHeights.push({ hpt: 18 });
    }
    ws['!rows'] = rowHeights;

    // Number format for monetary columns (Indian format standard or basic accounting format)
    // Row 1 is header, data starts from row 2
    for (let r = 2; r <= rows.length + 1; r++) {
      // Column E (Invoice Amount), F (Credit Received), H (Balance)
      const invoiceAmtCell = ws[`E${r}`];
      if (invoiceAmtCell) {
        invoiceAmtCell.t = 'n';
        invoiceAmtCell.z = '#,##,##0.00';
      }
      const creditRecCell = ws[`F${r}`];
      if (creditRecCell) {
        creditRecCell.t = 'n';
        creditRecCell.z = '#,##,##0.00';
      }
      const balanceCell = ws[`H${r}`];
      if (balanceCell) {
        balanceCell.t = 'n';
        balanceCell.z = '#,##,##0.00';
      }
    }

    // Column widths
    ws['!cols'] = [
      { wch: 6 },   // S.No
      { wch: 14 },  // Date
      { wch: 16 },  // Invoice #
      { wch: 30 },  // Customer Name
      { wch: 16 },  // Invoice Amount
      { wch: 16 },  // Credit Received
      { wch: 14 },  // Received Date
      { wch: 16 },  // Balance
      { wch: 8 },   // Status
      { wch: 18 },  // Salesman
      { wch: 18 },  // MGR
      { wch: 12 },  // Type
    ];

    const wb = XLSX.utils.book_new();
    const dateRange = invoiceFilters.startDate && invoiceFilters.endDate
      ? `${invoiceFilters.startDate}_to_${invoiceFilters.endDate}`
      : new Date().toLocaleDateString('en-CA');
    XLSX.utils.book_append_sheet(wb, ws, 'Invoice Report');
    XLSX.writeFile(wb, `Invoice_Report_${dateRange}.xlsx`);
    toast.success('Excel downloaded successfully!');
  };

  // ── Party-wise PDF download for Invoice Report ──────────────────────────────
  const handleDownloadInvoicePDF = async () => {
    if (filteredInvoices.length === 0) {
      toast.error('No invoices to download');
      return;
    }

    try {
      const { jsPDF, autoTable } = await loadPDF();
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const dateRangeLabel = invoiceFilters.startDate && invoiceFilters.endDate
        ? `${new Date(invoiceFilters.startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} — ${new Date(invoiceFilters.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
        : 'All Dates';

      // Group invoices by party name, sort invoices within each party old→new
      const partyGroups = {};
      filteredInvoices.forEach(inv => {
        const name = inv.customerName || 'Unknown';
        if (!partyGroups[name]) partyGroups[name] = [];
        partyGroups[name].push(inv);
      });

      const tableData = [];
      let grandInvoice = 0;
      let grandReceived = 0;
      let grandBalance = 0;
      let partyCount = 0;
      let invoiceCount = 0;

      const sortedParties = Object.keys(partyGroups).sort((a, b) => a.localeCompare(b));

      sortedParties.forEach(partyName => {
        const invs = partyGroups[partyName].slice().sort((a, b) =>
          new Date(a.date || a.createdAt || 0) - new Date(b.date || b.createdAt || 0)
        );
        partyCount++;
        invoiceCount += invs.length;

        const partyInvAmt = invs.reduce((s, i) => s + (parseFloat(i.invoiceAmount) || 0), 0);
        const partyRec = invs.reduce((s, i) => s + (parseFloat(i.creditReceivedAmount) || 0), 0);
        const partyBalance = invs.reduce((s, i) => s + (parseFloat(i.balanceAmount) || 0), 0);
        
        grandInvoice += partyInvAmt;
        grandReceived += partyRec;
        grandBalance += partyBalance;

        invs.forEach((inv, idx) => {
          const status = getInvoicePaymentStatus(inv);
          const statusLabel = getInvoicePaymentStatusLabel(status);
          const invDate = inv.date
            ? new Date(inv.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })
            : '-';
          const recDate = inv.creditReceivedDate
            ? new Date(inv.creditReceivedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })
            : '-';
          tableData.push([
            idx === 0 ? `${partyName}\n(${inv.customerType || ''})` : '',
            inv.invoiceNumber || '-',
            invDate,
            `Rs. ${Math.round(inv.invoiceAmount || 0).toLocaleString('en-IN')}`,
            `Rs. ${Math.round(inv.creditReceivedAmount || 0).toLocaleString('en-IN')}`,
            recDate,
            `Rs. ${Math.round(inv.balanceAmount || 0).toLocaleString('en-IN')}`,
            statusLabel,
            inv.salesmanName || '-'
          ]);
        });

        // Add subtotal row
        tableData.push([
          { 
            content: `Subtotal — ${partyName} (${invs.length} bill${invs.length !== 1 ? 's' : ''})`, 
            colSpan: 3, 
            styles: { fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [120, 53, 15] } 
          },
          { 
            content: `Rs. ${Math.round(partyInvAmt).toLocaleString('en-IN')}`, 
            styles: { fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [120, 53, 15] } 
          },
          { 
            content: `Rs. ${Math.round(partyRec).toLocaleString('en-IN')}`, 
            styles: { fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [120, 53, 15] } 
          },
          { 
            content: '', 
            styles: { fillColor: [254, 243, 199] } 
          },
          { 
            content: `Rs. ${Math.round(partyBalance).toLocaleString('en-IN')}`, 
            styles: { fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [220, 38, 38] } 
          },
          { 
            content: '', 
            colSpan: 2, 
            styles: { fillColor: [254, 243, 199] } 
          }
        ]);
      });

      // Header info
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(30, 41, 59);
      doc.text('MAHAVIR ENTERPRISE — Invoice Report (Party-wise)', 14, 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Period: ${dateRangeLabel}  |  Generated: ${today}  |  Parties: ${partyCount}  |  Invoices: ${invoiceCount}`, 14, 21);

      // Summary Bar
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.rect(14, 24, 182, 11, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text('Summary:', 18, 31);
      doc.setFont('helvetica', 'normal');
      doc.text(`Bills: ${invoiceCount}`, 38, 31);
      doc.text(`Invoice Amount: Rs. ${Math.round(grandInvoice).toLocaleString('en-IN')}`, 55, 31);
      doc.text(`Credit Received: Rs. ${Math.round(grandReceived).toLocaleString('en-IN')}`, 100, 31);
      doc.text(`Balance Outstanding: Rs. ${Math.round(grandBalance).toLocaleString('en-IN')}`, 140, 31);

      autoTable(doc, {
        startY: 38,
        head: [[
          'Party Name',
          'Invoice #',
          'Inv Date',
          'Inv Amt',
          'Received',
          'Rec Date',
          'Balance',
          'Status',
          'Salesman'
        ]],
        body: tableData,
        theme: 'striped',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 7.5,
          cellPadding: 1.2
        },
        columnStyles: {
          3: { halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'center' },
          6: { halign: 'right', fontStyle: 'bold' },
          7: { halign: 'center' }
        },
        styles: {
          fontSize: 7.5,
          cellPadding: 1.2,
          valign: 'middle'
        },
        didDrawPage: (data) => {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `System-generated © ${new Date().getFullYear()} Mahavir Enterprise  |  Printed: ${today}  |  Page ${data.pageNumber}`,
            14,
            doc.internal.pageSize.getHeight() - 10
          );
        }
      });

      // Grand Total Section
      const finalY = doc.lastAutoTable.finalY + 8;
      const pageHeight = doc.internal.pageSize.getHeight();

      if (finalY > pageHeight - 20) {
        doc.addPage();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(`Grand Total — ${partyCount} parties, ${invoiceCount} invoices`, 14, 20);
        doc.text(`Total Invoice: Rs. ${Math.round(grandInvoice).toLocaleString('en-IN')}`, 14, 26);
        doc.text(`Total Received: Rs. ${Math.round(grandReceived).toLocaleString('en-IN')}`, 75, 26);
        doc.text(`Total Balance: Rs. ${Math.round(grandBalance).toLocaleString('en-IN')}`, 135, 26);
      } else {
        doc.setLineWidth(0.3);
        doc.setDrawColor(30, 41, 59);
        doc.line(14, finalY - 2, 196, finalY - 2);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 41, 59);
        doc.text(`Grand Total — ${partyCount} parties, ${invoiceCount} invoices`, 14, finalY + 3);
        doc.text(`Total Invoice: Rs. ${Math.round(grandInvoice).toLocaleString('en-IN')}`, 14, finalY + 8);
        doc.text(`Total Received: Rs. ${Math.round(grandReceived).toLocaleString('en-IN')}`, 75, finalY + 8);
        doc.text(`Total Balance: Rs. ${Math.round(grandBalance).toLocaleString('en-IN')}`, 135, finalY + 8);
      }

      doc.save(`invoice-report-${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('PDF downloaded successfully');
    } catch (error) {
      console.error('PDF Generation Error:', error);
      toast.error('Failed to generate PDF');
    }
  };

  // Invoice Amount inline edit handlers
  // ── Invoice Edit Modal handlers ──────────────────────────────────────────────
  const openInvoiceEditModal = (e, inv) => {
    e.stopPropagation();
    const pwd = window.prompt('Enter password to edit invoice:');
    if (pwd === null) return;
    if (pwd !== 'merp') { toast.error('Incorrect password'); return; }
    // Reset autocomplete state
    setCustSearchQuery(inv.customerName || '');
    setCustSearchResults([]);
    setCustSearchSelected(null);
    setCustSearchOpen(false);
    setInvoiceEditModal({
      inv,
      form: {
        createdAt: inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('en-CA') : '',
        customerName: inv.customerName || '',
        invoiceAmount: String(inv.invoiceAmount || ''),
        driverName: inv.salesmanName || inv.driverName || '',
        managerName: inv.managerName || '',
        customerType: inv.customerType || '',
      },
    });
  };

  const handleInvoiceEditSave = async () => {
    if (!invoiceEditModal) return;
    const { inv, form } = invoiceEditModal;
    setInvoiceEditSaving(true);
    try {
      const newAmount = parseFloat(form.invoiceAmount);
      if (isNaN(newAmount) || newAmount <= 0) { toast.error('Invalid amount'); setInvoiceEditSaving(false); return; }

      const tasks = [];

      // Update amount if changed
      if (newAmount !== parseFloat(inv.invoiceAmount)) {
        tasks.push(api.patch('/credit-ledger/update-invoice-amount', { invoiceNumber: inv.invoiceNumber, newAmount, password: 'merp' }));
      }

      // Customer reassignment — if a known customer was selected, or name was typed manually
      const effectiveName = (custSearchSelected ? custSearchSelected.name : form.customerName || '').trim();
      const effectiveType = (custSearchSelected ? custSearchSelected.type : form.customerType || '').trim();
      const origName = String(inv.customerName || '').trim();
      const customerChanged = effectiveName && effectiveName !== origName;

      if (customerChanged) {
        tasks.push(api.patch('/credit-ledger/update-invoice-customer', {
          invoiceNumber: inv.invoiceNumber,
          newCustomerName: effectiveName,
          newCustomerId: custSearchSelected ? custSearchSelected.id : undefined,
          newCustomerType: effectiveType || undefined,
          password: 'merp',
        }));
      } else {
        // Update other non-customer fields individually
        const fieldMap = { createdAt: form.createdAt, driverName: form.driverName, managerName: form.managerName, customerType: form.customerType };
        for (const [apiField, rawValue] of Object.entries(fieldMap)) {
          const value = String(rawValue || '').trim();
          if (!value) continue;
          const origMap = { createdAt: inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('en-CA') : '', driverName: inv.salesmanName || inv.driverName || '', managerName: inv.managerName, customerType: inv.customerType };
          if (value !== String(origMap[apiField] || '').trim()) {
            tasks.push(api.patch('/credit-ledger/update-invoice-field', { invoiceNumber: inv.invoiceNumber, field: apiField, value, password: 'merp' }));
          }
        }
      }

      if (tasks.length === 0) { toast('No changes to save'); setInvoiceEditModal(null); setInvoiceEditSaving(false); return; }
      await Promise.all(tasks);
      toast.success('Invoice updated');
      setInvoiceEditModal(null);
      // Refresh both invoice report AND party list so changes propagate everywhere
      await Promise.all([fetchInvoiceReport(), fetchCreditRecords()]);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update invoice');
    } finally {
      setInvoiceEditSaving(false);
    }
  };

  // ── Payment Group Edit / Delete (Payment History tab) ────────────────────
  const handleDeletePaymentGroup = async (collectionId, groupLabel) => {
    const confirmed = window.confirm(`Delete payment of ${groupLabel}?\nThis will reverse all bill allocations from this payment.`);
    if (!confirmed) return;
    const pass = window.prompt('Enter password to confirm:');
    if (pass !== 'merp') { if (pass !== null) toast.error('Incorrect password'); return; }
    try {
      setPaymentGroupWorking(collectionId);
      const result = await deletePaymentGroup(collectionId);
      if (result.success) {
        toast.success(`Payment deleted: ${result.data.deletedCount} entr${result.data.deletedCount === 1 ? 'y' : 'ies'} removed`);
        // Refresh ledger
        const customerId = typeof selectedRecord.partyId === 'object' ? selectedRecord.partyId._id : selectedRecord.partyId;
        await loadCustomerLedger(customerId, selectedRecord.partyType);
      } else {
        toast.error(result.message || 'Failed to delete payment');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete payment');
    } finally {
      setPaymentGroupWorking(null);
    }
  };

  const handleEditPaymentGroup = async (collectionId, group) => {
    const confirmed = window.confirm(`Edit payment of ₹${group.totalPaid.toLocaleString('en-IN')}?\nThe existing payment will be deleted so you can re-enter the corrected amount.`);
    if (!confirmed) return;
    const pass = window.prompt('Enter password to confirm:');
    if (pass !== 'merp') { if (pass !== null) toast.error('Incorrect password'); return; }
    try {
      setPaymentGroupWorking(collectionId);
      const result = await deletePaymentGroup(collectionId);
      if (!result.success) { toast.error(result.message || 'Failed to delete payment'); return; }

      toast.success('Old payment removed — re-enter the corrected amount below');

      // Pre-fill data from deleted group
      const prefillAllocations = result.data.entries
        .filter(e => e.invoiceNumber)
        .map(e => ({ invoiceNumber: e.invoiceNumber, amount: e.amount }));
      const prefillAmount = result.data.totalAmount;
      const prefillMode = result.data.paymentMode;

      // Reload ledger so outstanding invoices reflect the reversal
      const customerId = typeof selectedRecord.partyId === 'object' ? selectedRecord.partyId._id : selectedRecord.partyId;
      await loadCustomerLedger(customerId, selectedRecord.partyType);

      // Open payment modal with old values pre-filled
      setPaymentMode(prefillMode || 'CASH');
      setPaymentAmount(String(prefillAmount));
      setInvoiceAllocations(prefillAllocations);
      setChequeDetails({ chequeNumber: '', chequeDate: '', bankName: '' });
      setAdvanceToUse(0);
      setDenominations({ note500: 0, note200: 0, note100: 0, note50: 0, note20: 0, note10: 0, totalCoins: 0 });
      setBankPaymentDate(new Date().toISOString().split('T')[0]);
      setBankPassword('');
      setPendingInvoiceSearch('');
      setPaymentRemarks('');
      setShowPaymentModal(true);
      // Load latest outstanding invoices (freed-up invoices will now show)
      try {
        setLoadingPendingInvoices(true);
        const inv = await getCustomerOutstandingInvoices(customerId, selectedRecord.partyType);
        if (inv.success) {
          setPendingInvoices(inv.data?.invoices || []);
          if (typeof inv.data?.advanceBalance === 'number') setAvailableAdvance(inv.data.advanceBalance);
        }
      } catch (e) { console.error('[EditGroup] invoice load error', e); }
      finally { setLoadingPendingInvoices(false); }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to edit payment');
    } finally {
      setPaymentGroupWorking(null);
    }
  };

  // ── Party Edit Modal handlers ──────────────────────────────────────────────
  const openPartyEditModal = (e, record) => {
    e.stopPropagation();
    const pwd = window.prompt('Enter password to edit party:');
    if (pwd === null) return;
    if (pwd !== 'merp') { toast.error('Incorrect password'); return; }
    setPartyEditModal({
      record,
      form: {
        partyName: record.partyName || '',
        partyType: record.partyType || 'Retailer',
        totalCreditGiven: String(record.totalCreditGiven || 0),
        totalPaymentReceived: String(record.totalPaymentReceived || 0),
        outstandingBalance: String(record.outstandingBalance || 0),
      },
    });
  };

  const handlePartyEditSave = async () => {
    if (!partyEditModal) return;
    const { record, form } = partyEditModal;
    setPartyEditSaving(true);
    try {
      const tasks = [];
      const origFields = { partyName: record.partyName || '', partyType: record.partyType || '', totalCreditGiven: String(record.totalCreditGiven || 0), totalPaymentReceived: String(record.totalPaymentReceived || 0), outstandingBalance: String(record.outstandingBalance || 0) };
      for (const [field, value] of Object.entries(form)) {
        if (String(value).trim() !== String(origFields[field]).trim()) {
          tasks.push(api.patch(`/credit-management/${record._id}/admin-update`, { field, value: String(value).trim(), password: 'xx' }));
        }
      }
      if (tasks.length === 0) { toast('No changes to save'); setPartyEditModal(null); setPartyEditSaving(false); return; }
      await Promise.all(tasks);
      toast.success('Party updated');
      setPartyEditModal(null);
      fetchCreditRecords();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update party');
    } finally {
      setPartyEditSaving(false);
    }
  };

  const getPartyId = (record) => (typeof record?.partyId === 'object' ? record?.partyId?._id : record?.partyId);

  const openPartyMergeModal = (e, sourceRecord) => {
    e.stopPropagation();

    const pwd = window.prompt('Enter password to merge party:');
    if (pwd === null) return;
    if (pwd !== 'merp') {
      toast.error('Incorrect password');
      return;
    }

    if (!['Retailer', 'Wholesaler'].includes(sourceRecord.partyType)) {
      toast.error('Only Retailer and Wholesaler parties can be merged');
      return;
    }

    const sourcePartyId = String(getPartyId(sourceRecord) || '');
    const targetOptions = creditRecords.filter((r) => {
      const targetPartyId = String(getPartyId(r) || '');
      return r.partyType === sourceRecord.partyType && targetPartyId && targetPartyId !== sourcePartyId;
    });

    if (targetOptions.length === 0) {
      toast.error('No target party available for this type');
      return;
    }

    setPartyMergeModal({
      sourceRecord,
      targetPartyId: String(getPartyId(targetOptions[0]) || ''),
      remarks: ''
    });
  };

  const handlePartyMergeSave = async () => {
    if (!partyMergeModal) return;

    const sourceRecord = partyMergeModal.sourceRecord;
    const sourcePartyId = String(getPartyId(sourceRecord) || '');
    const targetPartyId = String(partyMergeModal.targetPartyId || '');

    if (!sourcePartyId || !targetPartyId) {
      toast.error('Please select valid source and target parties');
      return;
    }

    if (sourcePartyId === targetPartyId) {
      toast.error('Source and target party cannot be the same');
      return;
    }

    const targetRecord = creditRecords.find((r) => String(getPartyId(r) || '') === targetPartyId);
    const targetName = targetRecord?.partyName || 'target party';
    const confirmText = `Merge "${sourceRecord.partyName}" into "${targetName}"?\n\nThis will move ledger/cash/cheque/credit references and delete the source party.`;
    if (!window.confirm(confirmText)) return;

    try {
      setPartyMergeSaving(true);
      const result = await mergePartiesApi({
        partyType: sourceRecord.partyType,
        sourcePartyId,
        targetPartyId,
        remarks: partyMergeModal.remarks || ''
      });

      if (result?.success) {
        const moved = result?.data?.stats
          ? Object.values(result.data.stats).reduce((sum, v) => sum + (Number(v) || 0), 0)
          : 0;
        toast.success(`Party merged successfully${moved ? ` (${moved} record updates)` : ''}`);
      } else {
        toast.success('Party merged successfully');
      }

      setPartyMergeModal(null);
      await Promise.all([fetchCreditRecords(), fetchSummary()]);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to merge parties');
    } finally {
      setPartyMergeSaving(false);
    }
  };
  // ── End Edit Modal handlers ──────────────────────────────────────────────────

  // NEW: Process payment
  const handleProcessPayment = async () => {
    try {
      const customerId = typeof selectedRecord.partyId === 'object' ? selectedRecord.partyId._id : selectedRecord.partyId;
      const amount = parseFloat(paymentAmount || 0);
      const advanceUsedFinalValidation = parseFloat(advanceToUse || 0); // user's explicit choice

      if (amount < 0) {
        toast.error('Payment amount cannot be negative');
        return;
      }
      if (amount === 0 && advanceUsedFinalValidation <= 0) {
        toast.error('Enter a payment amount or select amount to use from advance');
        return;
      }
      if (advanceUsedFinalValidation > availableAdvance + 0.01) {
        toast.error(`Advance to use (₹${advanceUsedFinalValidation.toLocaleString('en-IN')}) exceeds available (₹${availableAdvance.toLocaleString('en-IN')})`);
        return;
      }
      // totalAllocated must not exceed cash + advance the user chose to use
      if (totalAllocated > amount + advanceUsedFinalValidation + 0.01) {
        toast.error(`Cannot allocate ₹${totalAllocated.toLocaleString('en-IN')} — only ₹${(amount + advanceUsedFinalValidation).toLocaleString('en-IN')} available (₹${amount.toLocaleString('en-IN')} cash + ₹${advanceUsedFinalValidation.toLocaleString('en-IN')} advance)`);
        return;
      }
      if (invoiceAllocations.length === 0 && amount === 0 && advanceUsedFinalValidation === 0) {
        toast.error('Please allocate to at least one invoice');
        return;
      }
      
      if (paymentMode === 'CHEQUE') {
        if (!chequeDetails.chequeNumber || !chequeDetails.bankName) {
          toast.error('Please fill in cheque details');
          return;
        }
      }
      
      // Effective new cash = total amount minus whatever advance covers
      const effectiveCashAmount = Math.max(0, amount - advanceUsedFinalValidation);

      // Validate denominations only when new physical cash is being collected
      if (paymentMode === 'CASH' && effectiveCashAmount > 0) {
        if (denominationTotal !== effectiveCashAmount) {
          toast.error(`Denomination total (₹${denominationTotal}) must equal new cash amount (₹${effectiveCashAmount})`);
          return;
        }
      }
      
      // Validate password for backdated bank/other payments - only if date is NOT today
      if (paymentMode === 'ICICI' || paymentMode === 'UNION' || paymentMode === 'OTHER') {
        const today = new Date().toISOString().split('T')[0];
        const isToday = bankPaymentDate === today;
        if (!isToday && bankPassword !== BANK_PASSWORD) {
          toast.error('Invalid password for backdated payment');
          return;
        }
      }
      
      setProcessingPayment(true);
      
      // Get invoice numbers for description
      const invoiceNumbers = invoiceAllocations.map(a => a.invoiceNumber).join(', ');
      const advanceUsedFinal = parseFloat(advanceToUse || 0); // user's explicit choice
      // Effective new cash after advance coverage — this is what gets recorded in cash collection
      const effectiveCashAmountFinal = Math.max(0, amount - advanceUsedFinal);
      
      // Build description based on payment mode
      let description = '';
      if (paymentMode === 'CASH') {
        description = `Cash payment received for Invoice ${invoiceNumbers}`;
      } else if (paymentMode === 'CHEQUE') {
        description = `Cheque payment received for Invoice ${invoiceNumbers}`;
      } else if (paymentMode === 'ICICI') {
        const formattedDate = new Date(bankPaymentDate).toLocaleDateString('en-IN');
        description = `ICICI Bank payment received for Invoice ${invoiceNumbers} (Date: ${formattedDate})`;
      } else if (paymentMode === 'UNION') {
        const formattedDate = new Date(bankPaymentDate).toLocaleDateString('en-IN');
        description = `Union Bank payment received for Invoice ${invoiceNumbers} (Date: ${formattedDate})`;
      } else if (paymentMode === 'OTHER') {
        const formattedDate = new Date(bankPaymentDate).toLocaleDateString('en-IN');
        description = `Other mode payment received for Invoice ${invoiceNumbers} (Date: ${formattedDate})`;
      }
      // Append user remarks if provided
      if (paymentRemarks.trim()) {
        description += ` | Remarks: ${paymentRemarks.trim()}`;
      }
      
      const paymentData = {
        customerId,
        customerName: selectedRecord.partyName,
        customerType: selectedRecord.partyType,
        paymentMode,
        // Send only the effective new cash (total minus advance used) so no duplicate cash collection is created
        totalAmount: effectiveCashAmountFinal,
        allocations: invoiceAllocations,
        advanceToApply: advanceUsedFinal > 0.01 ? advanceUsedFinal : undefined,
        chequeDetails: paymentMode === 'CHEQUE' ? chequeDetails : null,
        // Include denominations only when new physical cash is being collected
        denominations: paymentMode === 'CASH' && effectiveCashAmountFinal > 0 ? {
          note2000: denominations.note2000 || 0,
          note500: denominations.note500 || 0,
          note200: denominations.note200 || 0,
          note100: denominations.note100 || 0,
          note50: denominations.note50 || 0,
          note20: denominations.note20 || 0,
          note10: denominations.note10 || 0,
          totalCoins: denominations.totalCoins || 0
        } : null,
        // Include payment date for ICICI/UNION bank payments
        paymentDate: (paymentMode === 'ICICI' || paymentMode === 'UNION' || paymentMode === 'OTHER') ? bankPaymentDate : null,
        // Generate a shared group ID so all invoices paid in this single action are linked
        collectionId: Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b => b.toString(16).padStart(2, '0')).join(''),
        source: 'MANUAL_ADJUSTMENT',
        description
      };
      
      console.log('[Process Payment] Sending:', paymentData);
      const result = await allocatePaymentToInvoices(paymentData);
      console.log('[Process Payment] Result:', result);
      
      if (result.success) {
        toast.success(result.message || 'Payment processed successfully!');
        setShowPaymentModal(false);
        // Reset form
        setPaymentAmount('');
        setPaymentMode('CASH');
        setBankPassword('');
        setAvailableAdvance(0);
        setAdvanceToUse(0);
        setDenominations({
          note500: 0,
          note200: 0,
          note100: 0,
          note50: 0,
          note20: 0,
          note10: 0,
          totalCoins: 0
        });
        setInvoiceAllocations([]);
        fetchCreditRecords();
        fetchSummary();
        // Also refresh invoice report if on invoices tab
        if (mainTab === 'invoices') {
          fetchInvoiceReport();
        }
      }
    } catch (error) {
      console.error('[Process Payment] Error:', error);
      toast.error(error.response?.data?.message || error.message || 'Failed to process payment');
    } finally {
      setProcessingPayment(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-2">
      {/* Header */}
      <div className="flex justify-between items-center mb-2 pb-1 border-b-2 border-slate-200">
        <h1 className="text-sm font-bold text-slate-800 tracking-wide">
          <span className="text-indigo-600">Credit</span> Management
        </h1>
        <div className="text-[10px] text-slate-500 bg-white px-2 py-0.5 border border-slate-200 rounded-lg shadow-sm">
          {new Date().toLocaleDateString('en-IN')}
        </div>
      </div>

      {/* Main Tabs - Spreadsheet Style (Order: Invoice Report > Party-wise Credit > All Parties Ledger) */}
      <div className="flex gap-0 mb-2 border-b-2 border-slate-200">
        <button
          onClick={() => setMainTab('invoices')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-slate-200 -mb-[2px] ${
            mainTab === 'invoices'
              ? 'bg-white text-indigo-600 border-b-2 border-b-indigo-600'
              : 'bg-slate-100 text-slate-500 hover:bg-slate-50'
          }`}
        >
          📊 Invoice Report
        </button>
        <button
          onClick={() => setMainTab('parties')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-slate-200 -mb-[2px] ${
            mainTab === 'parties'
              ? 'bg-white text-indigo-600 border-b-2 border-b-indigo-600'
              : 'bg-slate-100 text-slate-500 hover:bg-slate-50'
          }`}
        >
          👥 Party-wise Ledger
        </button>
        <button
          onClick={() => setMainTab('allLedger')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-slate-200 -mb-[2px] ${
            mainTab === 'allLedger'
              ? 'bg-white text-indigo-600 border-b-2 border-b-indigo-600'
              : 'bg-slate-100 text-slate-500 hover:bg-slate-50'
          }`}
        >
          📋 All Parties Ledger
        </button>
      </div>

      {/* Invoice Report Tab Content */}
      {mainTab === 'invoices' && (
        <div className="mb-2">
          {/* Invoice Report Filters - Spreadsheet Style */}
          <div className="bg-white border border-slate-200 rounded-lg p-2 mb-2 shadow-sm">
            {/* All inputs update pendingFilters only — NOTHING auto-fetches.
                Click 🔍 Search or press Enter to commit & fetch. */}
            <div className="grid grid-cols-12 gap-1.5">
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Start Date</label>
                <input
                  type="date"
                  value={pendingFilters.startDate}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, startDate: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">End Date</label>
                <input
                  type="date"
                  value={pendingFilters.endDate}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, endDate: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Bank Date From</label>
                <input
                  type="date"
                  value={pendingFilters.bankPaymentStartDate}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, bankPaymentStartDate: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Bank Date To</label>
                <input
                  type="date"
                  value={pendingFilters.bankPaymentEndDate}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, bankPaymentEndDate: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Pay Mode</label>
                <select
                  value={pendingFilters.paymentMode}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, paymentMode: e.target.value }))}
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                >
                  <option value="">All Modes</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="ICICI">ICICI</option>
                  <option value="UNION">Union</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Party Type</label>
                <select
                  value={pendingFilters.partyType}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, partyType: e.target.value }))}
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">All Types</option>
                  <option value="Retailer">Retailer</option>
                  <option value="Wholesaler">Wholesaler</option>
                  <option value="Counter Sale">Counter Sale</option>
                </select>
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Search</label>
                <input
                  type="text"
                  value={pendingFilters.search}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, search: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Customer/Invoice... ↵"
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">₹ Amount</label>
                <input
                  type="text"
                  value={pendingFilters.amountSearch}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, amountSearch: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Amount... ↵"
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Salesman</label>
                <input
                  type="text"
                  value={pendingFilters.salesmanSearch}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, salesmanSearch: e.target.value }))}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Salesman... ↵"
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-1 relative" ref={mgrDropdownRef}>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">MGR / Route</label>
                <button
                  type="button"
                  onClick={() => setMgrDropdownOpen(!mgrDropdownOpen)}
                  className="w-full border border-slate-200 rounded px-1.5 py-0.5 text-[10px] text-left bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 flex justify-between items-center h-[22px]"
                >
                  <span className="truncate">
                    {!pendingFilters.managerSearch || pendingFilters.managerSearch.length === 0
                      ? 'All MGR / Routes'
                      : pendingFilters.managerSearch.length === 1
                        ? pendingFilters.managerSearch[0]
                        : `${pendingFilters.managerSearch.length} Selected`}
                  </span>
                  <span className="text-[8px] text-slate-400">▼</span>
                </button>
                {mgrDropdownOpen && (
                  <div className="absolute left-0 mt-1 w-56 bg-white border border-slate-200 rounded shadow-lg z-50 py-1 text-[10px]">
                    <div className="flex justify-between items-center px-2 py-1 border-b border-slate-100 mb-1">
                      <button
                        type="button"
                        onClick={() => setPendingFilters(prev => ({ ...prev, managerSearch: [...ALL_MGR_OPTIONS] }))}
                        className="text-[9px] text-indigo-600 hover:text-indigo-800 font-bold"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingFilters(prev => ({ ...prev, managerSearch: [] }))}
                        className="text-[9px] text-slate-500 hover:text-slate-700 font-bold"
                      >
                        Clear All
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      {ALL_MGR_OPTIONS.map((mgr) => {
                        const isChecked = Array.isArray(pendingFilters.managerSearch) && pendingFilters.managerSearch.includes(mgr);
                        return (
                          <label
                            key={mgr}
                            className="flex items-center px-2 py-1 hover:bg-slate-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                setPendingFilters(prev => {
                                  const current = Array.isArray(prev.managerSearch) ? prev.managerSearch : [];
                                  const next = current.includes(mgr)
                                    ? current.filter(x => x !== mgr)
                                    : [...current, mgr];
                                  return { ...prev, managerSearch: next };
                                });
                              }}
                              className="mr-1.5 h-3 w-3 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                            />
                            <span className="truncate text-slate-700 font-medium">{mgr}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Status</label>
                <select
                  value={pendingFilters.paymentStatus}
                  onChange={(e) => setPendingFilters(prev => ({ ...prev, paymentStatus: e.target.value }))}
                  className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">All Invoices</option>
                  <option value="outstanding">Outstanding</option>
                  <option value="paid">Fully Paid</option>
                  <option value="advance">Advance</option>
                </select>
              </div>
              <div className="col-span-1 flex gap-1">
                <div className="flex-1">
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">&nbsp;</label>
                  <button
                    onClick={commitAndFetch}
                    className="w-full px-2 py-0.5 bg-indigo-600 text-white border border-indigo-700 rounded text-[10px] font-bold hover:bg-indigo-700 shadow-sm"
                    title="Press Enter in any field or click here to search"
                  >
                    🔍 Search
                  </button>
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">&nbsp;</label>
                  <button
                    onClick={() => {
                      const cleared = { startDate: '', endDate: '', bankPaymentStartDate: '', bankPaymentEndDate: '', paymentMode: '', partyType: '', search: '', managerSearch: [], salesmanSearch: '', amountSearch: '', paymentStatus: '' };
                      setPendingFilters(cleared);
                      setInvoiceFilters(cleared);
                      fetchInvoiceReport(cleared);
                    }}
                    className="w-full px-2 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-bold text-slate-600 hover:bg-slate-50 shadow-sm"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Invoice Summary - Spreadsheet Style (reflects active filters) */}
          {invoiceReportData?.invoices && (
            <div className="grid grid-cols-5 gap-0 mb-2 border border-slate-200 rounded-lg shadow-sm">
              <div className="bg-white p-2 border-r border-slate-200 rounded-l-lg">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Bills</div>
                <div className="text-sm font-bold text-slate-800">{filteredSummary.totalBills}</div>
              </div>
              <div className="bg-white p-2 border-r border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Invoice Amount</div>
                <div className="text-sm font-bold text-slate-800">₹{Math.round(filteredSummary.totalInvoiceAmount).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white p-2 border-r border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Credit Received</div>
                <div className="text-sm font-bold text-slate-800">₹{Math.round(filteredSummary.totalCreditReceived).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white p-2 border-r border-slate-200">
                <div className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">Balance Amount</div>
                <div className="text-sm font-bold text-indigo-700">₹{Math.round(filteredSummary.totalBalance).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white p-2 rounded-r-lg">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Days</div>
                <div className="text-sm font-bold text-slate-800">{invoiceReportData.summary?.totalDays || 0}</div>
              </div>
            </div>
          )}

          {/* Bank Statement Import (Preview + Confirm) */}
          <div className="bg-white border border-slate-200 rounded-lg p-2 mb-2 shadow-sm">
            <div className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-3">
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Statement File</label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setStatementFile(file);
                    setStatementPreview(null);
                  }}
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Credit Received Date</label>
                <input
                  type="date"
                  value={statementImportForm.creditReceivedDate}
                  onChange={(e) => setStatementImportForm({ ...statementImportForm, creditReceivedDate: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Payment Mode</label>
                <select
                  value={statementImportForm.paymentMode}
                  onChange={(e) => setStatementImportForm({ ...statementImportForm, paymentMode: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="ICICI">ICICI Bank</option>
                  <option value="UNION">Union Bank</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="col-span-3">
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Remark</label>
                <input
                  type="text"
                  value={statementImportForm.remark}
                  onChange={(e) => setStatementImportForm({ ...statementImportForm, remark: e.target.value })}
                  placeholder="Optional remark"
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="col-span-2 flex gap-1">
                <button
                  onClick={handlePreviewStatementImport}
                  disabled={statementPreviewLoading || !statementFile}
                  className="w-full px-2 py-1 bg-indigo-600 text-white text-[11px] font-bold hover:bg-indigo-700 disabled:opacity-50 rounded-lg shadow-sm border border-indigo-700"
                >
                  {statementPreviewLoading ? 'Previewing...' : 'Preview Import'}
                </button>
              </div>
            </div>
            {statementFile && (
              <p className="mt-1 text-[11px] text-slate-500">
                Selected file: <span className="font-semibold text-slate-700">{statementFile.name}</span>
              </p>
            )}
          </div>

          {/* Download Excel & PDF Buttons */}
          {invoiceReportData?.invoices && filteredInvoices.length > 0 && (
            <div className="flex justify-end gap-2 mb-2">
              <button
                onClick={handleDownloadInvoicePDF}
                className="px-3 py-1.5 bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors rounded-lg shadow-sm flex items-center gap-1.5 border border-red-700"
                title="Download party-wise PDF report"
              >
                📄 Download PDF
              </button>
              <button
                onClick={handleDownloadInvoiceExcel}
                className="px-3 py-1.5 bg-green-600 text-white text-xs font-bold hover:bg-green-700 transition-colors rounded-lg shadow-sm flex items-center gap-1.5 border border-green-700"
                title="Download Excel spreadsheet"
              >
                📥 Download Excel
              </button>
            </div>
          )}

          {/* Invoice Table */}
          <div className="border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            {invoiceReportLoading ? (
              <div className="p-8 text-center bg-white">
                <div className="animate-spin h-12 w-12 border-4 border-slate-200 border-t-indigo-600 rounded-full mx-auto"></div>
                <p className="mt-4 text-slate-500 text-xs">Loading invoice report...</p>
              </div>
            ) : invoiceViewMode === 'daywise' ? (
              /* Day-wise View */
              <div className="overflow-x-auto">
                {dayWiseReportDays.length === 0 ? (
                  <div className="p-8 text-center bg-white">
                    <p className="text-slate-500 text-sm">No invoice data found</p>
                  </div>
                ) : (
                  paginatedDayWiseReport.map((day, dayIndex) => (
                    <div key={day.date} className="border-b border-slate-200 last:border-b-0">
                      {/* Day Header */}
                      <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200 px-3 py-2 flex justify-between items-center">
                        <span className="text-sm font-bold text-slate-700">
                          📅 {fmtDate(day.date, DATE_IN_WDMY)}
                        </span>
                        <div className="flex gap-4 text-xs">
                          <span className="text-slate-600">Invoice: <strong>₹{fmtNum(Math.round(day.totalInvoiceAmount || 0))}</strong></span>
                          <span className="text-slate-700">Received: <strong>₹{fmtNum(Math.round(day.totalCreditReceived || 0))}</strong></span>
                          <span className="text-slate-500">Balance: <strong>₹{fmtNum(Math.round(day.totalBalance || 0))}</strong></span>
                          <span className="text-slate-500">({day.invoices.length} invoices)</span>
                        </div>
                      </div>
                      {/* Day Invoices */}
                      <table className="w-full">
                        <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                          <tr>
                            <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Invoice #</th>
                            <th className="px-2 py-1 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Customer</th>
                            <th className="px-2 py-1 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Invoice Amt</th>
                            <th className="px-2 py-1 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Received</th>
                            <th className="px-2 py-1 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Received Date</th>
                            <th className="px-2 py-1 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Balance</th>
                            <th className="px-2 py-1 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                            <th className="px-2 py-1 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Salesman</th>
                            <th className="px-2 py-1 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                            <th className="px-2 py-1 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">MGR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {day.invoices
                            .filter(inv => {
                              const paymentStatus = getInvoicePaymentStatus(inv);

                              if (invoiceFilters.paymentStatus === 'outstanding' && paymentStatus !== 'outstanding') return false;
                              if (invoiceFilters.paymentStatus === 'paid' && paymentStatus !== 'paid') return false;
                              if (invoiceFilters.paymentStatus === 'advance' && paymentStatus !== 'advance') return false;

                              // Amount search filter
                              if (invoiceFilters.amountSearch) {
                                const amtStr = invoiceFilters.amountSearch.trim();
                                const invAmt = String(inv.invoiceAmount || '');
                                const balAmt = String(inv.balanceAmount || '');
                                const recAmt = String(inv.creditReceivedAmount || '');
                                if (!invAmt.includes(amtStr) && !balAmt.includes(amtStr) && !recAmt.includes(amtStr)) return false;
                              }

                              // Salesman search filter (also checks MGR→Salesman mapping)
                              if (invoiceFilters.salesmanSearch) {
                                const q = invoiceFilters.salesmanSearch.toLowerCase();
                                const hasSalesmanName = !!(inv.salesmanName || '').trim();
                                const directMatch = (inv.salesmanName || '').toLowerCase().includes(q);
                                const mappingMatch = !hasSalesmanName && getMappedSalesman(inv.managerName).toLowerCase().includes(q);
                                if (!directMatch && !mappingMatch) return false;
                              }

                              return true;
                            })
                            .map((inv, idx) => (
                            <tr 
                              key={inv.invoiceNumber} 
                              className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}
                            >
                              <td className="px-2 py-1.5 text-xs font-mono text-blue-600">
                                <button
                                  onClick={() => handleOpenInvoiceLedger({...inv, date: day.date})}
                                  className="underline hover:text-blue-800 text-left"
                                  title="View invoice ledger"
                                >{inv.invoiceNumber} →</button>
                              </td>
                              <td className="px-2 py-1.5 text-xs font-medium">{inv.customerName || '-'}</td>
                              <td className="px-2 py-1.5 text-xs text-right text-slate-600 font-bold">₹{fmtNum(Math.round(inv.invoiceAmount || 0))}</td>
                              <td className="px-2 py-1.5 text-xs text-right text-slate-800 font-bold">₹{fmtNum(Math.round(inv.creditReceivedAmount || 0))}</td>
                              <td className="px-2 py-1.5 text-xs text-center text-slate-500">
                                {inv.creditReceivedDate ? fmtDate(inv.creditReceivedDate) : '-'}
                              </td>
                              <td className="px-2 py-1.5 text-xs text-right font-bold text-slate-500">₹{fmtNum(Math.round(inv.balanceAmount || 0))}</td>
                              <td className="px-2 py-1.5 text-center">
                                {(() => {
                                  const paymentStatus = getInvoicePaymentStatus(inv);
                                  return (
                                    <span className={getInvoicePaymentStatusBadgeClass(paymentStatus)}>{getInvoicePaymentStatusLabel(paymentStatus)}</span>
                                  );
                                })()}
                              </td>
                              <td className="px-2 py-1.5 text-xs text-center text-slate-600">{inv.salesmanName || '-'}</td>
                              <td className="px-2 py-1.5 text-center">
                                {(parseFloat(inv.balanceAmount) || 0) > 0 && (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleInvoicePay(inv); }}
                                    className="px-2 py-0.5 bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-700 transition-colors rounded shadow-sm"
                                  >
                                    Pay ₹
                                  </button>
                                )}
                              </td>
                              <td className="px-2 py-1.5 text-xs text-center text-slate-600">{inv.managerName || '-'}</td>
                              <td className="px-2 py-1.5 text-center">
                                <div className="flex items-center gap-1 justify-center">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(`${inv.customerName}\t${inv.salesmanName || ''}\t${inv.managerName || ''}\t${inv.invoiceNumber || ''}`); }}
                                    title="Copy: Customer | Salesman | MGR | Invoice #"
                                    className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold hover:bg-amber-200 transition-colors rounded border border-amber-300"
                                  >📋</button>
                                  <button
                                    onClick={(e) => openInvoiceEditModal(e, {...inv, date: day.date})}
                                    title="Edit this invoice"
                                    className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 text-[10px] font-bold hover:bg-indigo-200 transition-colors rounded border border-indigo-300"
                                  >✏️</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))
                )}
                {dayWiseReportDays.length > DAYWISE_PAGE_SIZE && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
                    <span>
                      Showing days {(dayWisePage - 1) * DAYWISE_PAGE_SIZE + 1}–{Math.min(dayWisePage * DAYWISE_PAGE_SIZE, dayWiseReportDays.length)} of {dayWiseReportDays.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDayWisePage(page => Math.max(1, page - 1))}
                        disabled={dayWisePage === 1}
                        className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <span>Page {dayWisePage} of {dayWisePageCount}</span>
                      <button
                        type="button"
                        onClick={() => setDayWisePage(page => Math.min(dayWisePageCount, page + 1))}
                        disabled={dayWisePage === dayWisePageCount}
                        className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* All Invoices View */
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                      <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Invoice #</th>
                      <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Customer Name</th>
                      <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Invoice Amt</th>
                      <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Credit Received</th>
                      <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Received Date</th>
                      <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Balance</th>
                      <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                      <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Salesman</th>
                      <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">MGR</th>
                      <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                      <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                      <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Copy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvoices.length === 0 ? (
                      <tr>
                        <td colSpan="13" className="px-3 py-8 text-center text-slate-500 text-sm">
                          {invoiceReportData?.invoices?.length === 0 ? 'No invoices found' : 'No invoices match the current filters'}
                        </td>
                      </tr>
                    ) : (
                      paginatedInvoices
                        .map((inv, idx) => (
                        <tr
                          key={inv.invoiceNumber}
                          className={`border-b border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}
                        >
                          <td className="px-3 py-2 text-xs text-slate-600">
                            {inv.date ? fmtDate(inv.date, DATE_IN_DMY) : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs font-mono font-bold text-blue-600">
                            <button
                              onClick={() => handleOpenInvoiceLedger(inv)}
                              className="underline hover:text-blue-800 text-left"
                              title="View invoice ledger"
                            >{inv.invoiceNumber} →</button>
                          </td>
                          <td className="px-3 py-2 text-xs font-medium text-slate-700">{inv.customerName || '-'}</td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-slate-600">₹{fmtNum(Math.round(inv.invoiceAmount || 0))}</td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-slate-800">₹{fmtNum(Math.round(inv.creditReceivedAmount || 0))}</td>
                          <td className="px-3 py-2 text-xs text-center text-slate-500">
                            {inv.creditReceivedDate ? fmtDate(inv.creditReceivedDate) : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-slate-500">₹{fmtNum(Math.round(inv.balanceAmount || 0))}</td>
                          <td className="px-3 py-2 text-center">
                            {(() => {
                              const paymentStatus = getInvoicePaymentStatus(inv);
                              return (
                                <span className={getInvoicePaymentStatusBadgeClass(paymentStatus, true)}>{getInvoicePaymentStatusLabel(paymentStatus)}</span>
                              );
                            })()}
                          </td>
                          <td className="px-3 py-2 text-xs text-center text-slate-600">{inv.salesmanName || '-'}</td>
                          <td className="px-3 py-2 text-xs text-center text-slate-600">{inv.managerName || '-'}</td>
                          <td className="px-3 py-2 text-center text-xs text-slate-600">{inv.customerType || '-'}</td>
                          <td className="px-3 py-2 text-center">
                            {(parseFloat(inv.balanceAmount) || 0) > 0 && (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleInvoicePay(inv); }}
                                className="px-2 py-0.5 bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-700 transition-colors rounded shadow-sm"
                              >
                                Pay ₹
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <div className="flex items-center gap-1 justify-center">
                              <button
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(`${inv.customerName}\t${inv.salesmanName || ''}\t${inv.managerName || ''}\t${inv.invoiceNumber || ''}`); }}
                                title="Copy: Customer | Salesman | MGR | Invoice #"
                                className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold hover:bg-amber-200 transition-colors rounded border border-amber-300"
                              >📋</button>
                              <button
                                onClick={(e) => openInvoiceEditModal(e, inv)}
                                title="Edit this invoice"
                                className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 text-[10px] font-bold hover:bg-indigo-200 transition-colors rounded border border-indigo-300"
                              >✏️</button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {/* Summary Row — reflects active filters */}
                  {filteredInvoices.length > 0 && (
                    <tfoot className="bg-slate-100 border-t-2 border-slate-200 sticky bottom-0">
                      <tr>
                        <td colSpan="3" className="px-3 py-2 text-xs font-bold text-slate-700">
                          TOTAL ({filteredSummary.totalBills} bills)
                        </td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-slate-700">₹{fmtNum(Math.round(filteredSummary.totalInvoiceAmount))}</td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-slate-700">₹{fmtNum(Math.round(filteredSummary.totalCreditReceived))}</td>
                        <td></td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-indigo-700">₹{fmtNum(Math.round(filteredSummary.totalBalance))}</td>
                        <td colSpan="6"></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
                {filteredInvoices.length > INVOICE_PAGE_SIZE && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
                    <span>
                      Showing {(invoicePage - 1) * INVOICE_PAGE_SIZE + 1}–{Math.min(invoicePage * INVOICE_PAGE_SIZE, filteredInvoices.length)} of {filteredInvoices.length} invoices
                      <span className="ml-2 text-slate-400">(totals and downloads cover all {filteredInvoices.length})</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInvoicePage(page => Math.max(1, page - 1))}
                        disabled={invoicePage === 1}
                        className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <span>Page {invoicePage} of {invoicePageCount}</span>
                      <button
                        type="button"
                        onClick={() => setInvoicePage(page => Math.min(invoicePageCount, page + 1))}
                        disabled={invoicePage === invoicePageCount}
                        className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Party-wise Credit Tab Content */}
      {mainTab === 'parties' && (
        <>
      {/* Sync Button */}
      {isAdmin && (
        <div className="mb-3 flex justify-end gap-2">
          <button
            onClick={fetchPartyComparison}
            disabled={partyComparisonLoading}
            className="px-3 py-1.5 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors flex items-center gap-1 border border-slate-200 rounded-lg shadow-sm disabled:opacity-50"
          >
            {partyComparisonLoading ? 'LOADING...' : 'COMPARE INVOICE VS LEDGER'}
          </button>
          <button
            onClick={handleSyncParties}
            disabled={syncing}
            className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors flex items-center gap-1 border border-slate-200 rounded-lg shadow-sm disabled:opacity-50"
          >
            {syncing ? 'SYNCING...' : 'SYNC ALL PARTIES'}
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Outstanding</div>
          <div className="text-xl font-bold text-slate-800">₹{(summary.totalOutstanding || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Active</div>
          <div className="text-xl font-bold text-indigo-600">{summary.activeAccounts || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Overdue</div>
          <div className="text-xl font-bold text-amber-600">{summary.overdueAccounts || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Blocked</div>
          <div className="text-xl font-bold text-red-600">{summary.blockedAccounts || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Credit Given</div>
          <div className="text-xl font-bold text-slate-700">₹{(summary.totalCreditGiven || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Received</div>
          <div className="text-xl font-bold text-emerald-600">₹{(summary.totalPaymentReceived || 0).toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 mb-3 shadow-sm">
        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search</label>
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setFilters(prev => ({ ...prev, search: localSearch }));
                }
              }}
              placeholder="Search by outlet name..."
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Party Type</label>
            <select
              value={filters.partyType}
              onChange={(e) => setFilters({ ...filters, partyType: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All Types</option>
              <option value="Retailer">Retailer</option>
              <option value="Wholesaler">Wholesaler</option>
              <option value="Counter Sale">Counter Sale</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Payment Status</label>
            <select
              value={partyListPaymentStatusFilter}
              onChange={(e) => setPartyListPaymentStatusFilter(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All Parties</option>
              <option value="outstanding">Due Balance</option>
              <option value="paid">Fully Paid</option>
              <option value="advance">Advance Payment</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Action</label>
            <div className="flex gap-1">
              <button
                onClick={() => setFilters(prev => ({ ...prev, search: localSearch }))}
                className="w-1/2 px-2 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm"
              >
                Search
              </button>
              <button
                onClick={() => {
                  setLocalSearch('');
                  setFilters({ partyType: '', creditStatus: '', search: '' });
                  setPartyListPaymentStatusFilter('');
                }}
                className="w-1/2 px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 shadow-sm"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Credit Records Table */}
      <div className="border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center bg-white">
            <div className="animate-spin h-12 w-12 border-4 border-slate-200 border-t-indigo-600 rounded-full mx-auto"></div>
            <p className="mt-4 text-slate-500 text-xs">Loading credit records...</p>
          </div>
        ) : filteredPartyRecords.length === 0 ? (
          <div className="p-8 text-center bg-white">
            <p className="text-slate-500 text-xs mb-3">
              {creditRecords.length === 0 ? 'No credit records found' : 'No parties match the selected filters'}
            </p>
            {creditRecords.length === 0 && (
              <button
                onClick={handleSyncParties}
                className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 border border-slate-200 rounded-lg shadow-sm"
              >
                Sync Parties to Create Records
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                <tr>
                  <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Party</th>
                  <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                  {/* <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Limit</th> */}
                  <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Given</th>
                  <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Received</th>
                  <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider min-w-[120px]">Outstanding</th>
                  {/* <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th> */}
                  {/* <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Past Due</th> */}
                  <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {/* Sort by outstanding balance descending (highest first) */}
                {paginatedPartyRecords.map((record) => (
                  <tr key={record._id} className="border-b border-slate-200 hover:bg-indigo-50 transition-colors">
                    <td className="px-3 py-2">
                      <div>
                        <p className="text-xs font-bold text-slate-700">
                          {record.businessName || record.partyId?.businessName
                            ? `${record.businessName || record.partyId.businessName}`
                            : (record.partyName || '-')}
                        </p>
                        {(record.businessName || record.partyId?.businessName) && (
                          <p className="text-[10px] text-slate-400 font-medium">({record.partyName})</p>
                        )}
                        <p className="text-xs text-slate-500">{record.partyCode}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                        record.partyType === 'Retailer'
                          ? 'bg-slate-100 text-slate-700 border border-slate-200'
                          : record.partyType === 'Counter Sale'
                            ? 'bg-orange-100 text-orange-800 border border-orange-300'
                            : 'bg-slate-100 text-slate-800 border border-slate-200'
                      }`}>{record.partyType}</span>
                    </td>
                    {/* <td className="px-3 py-2 text-xs text-right text-gray-700">₹{(record.creditLimit || 0).toLocaleString('en-IN')}</td> */}
                    <td className="px-3 py-2 text-xs font-bold text-right text-slate-600 whitespace-nowrap">
                      ₹{(record.totalCreditGiven || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2 text-xs font-bold text-right text-slate-800 whitespace-nowrap">
                      ₹{(record.totalPaymentReceived || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex flex-col items-end">
                        <span className={`text-sm font-bold whitespace-nowrap ${
                          record.outstandingBalance > 0 ? 'text-red-600' : 'text-emerald-600'
                        }`}>
                          ₹{(record.outstandingBalance || 0).toLocaleString('en-IN')}
                        </span>
                        {(record.advanceBalance || 0) > 0 && (
                          <div className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-300 px-1 py-0.5 mt-0.5 rounded whitespace-nowrap">
                            ↑ ADV ₹{(record.advanceBalance).toLocaleString('en-IN')}
                          </div>
                        )}
                      </div>
                    </td>
                    {/* <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-0.5 text-xs font-bold rounded ${getStatusColor(record.creditStatus)}`}>
                        {getStatusIcon(record.creditStatus)} {record.creditStatus}
                      </span>
                    </td> */}
                    {/* <td className="px-3 py-2 text-center">
                      {record.daysPastDue > 0 ? (
                        <span className="text-xs font-bold text-gray-700">{record.daysPastDue} days</span>
                      ) : (
                        <span className="text-xs text-gray-500">-</span>
                      )}
                    </td> */}
                    <td className="px-3 py-2 text-center">
                      <div className="flex gap-1 justify-center flex-wrap">
                        <button
                          onClick={() => handleViewLedger(record)}
                          className="px-2 py-1 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors border border-slate-200 rounded-lg shadow-sm"
                        >
                          Ledger
                        </button>
                        {(record.outstandingBalance > 0 || (record.advanceBalance || 0) > 0) && (
                          <button
                            onClick={() => handleReceivePayment(record)}
                            className="px-2 py-1 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors border border-slate-200 rounded-lg shadow-sm"
                          >
                            Receive ₹
                          </button>
                        )}
                        {isAdmin && ['Retailer', 'Wholesaler'].includes(record.partyType) && (
                          <button
                            onClick={(e) => openPartyMergeModal(e, record)}
                            className="px-2 py-1 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100 transition-colors border border-amber-300 rounded-lg shadow-sm"
                          >
                            Merge
                          </button>
                        )}

                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sortedPartyRecords.length > PARTY_PAGE_SIZE && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
                <span>
                  Showing {(partyPage - 1) * PARTY_PAGE_SIZE + 1}–{Math.min(partyPage * PARTY_PAGE_SIZE, sortedPartyRecords.length)} of {sortedPartyRecords.length} parties
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPartyPage(page => Math.max(1, page - 1))}
                    disabled={partyPage === 1}
                    className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span>Page {partyPage} of {partyPageCount}</span>
                  <button
                    type="button"
                    onClick={() => setPartyPage(page => Math.min(partyPageCount, page + 1))}
                    disabled={partyPage === partyPageCount}
                    className="rounded border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {/* All Parties Ledger Tab Content */}
      {mainTab === 'allLedger' && (
        <div className="mb-2">
          {/* Filters - Row 1 */}
          <div className="bg-white border border-slate-200 rounded-lg p-2 mb-2 shadow-sm">
            <div className="grid grid-cols-8 gap-2 mb-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Entry Start</label>
                <input
                  type="date"
                  value={allLedgerFilters.startDate}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, startDate: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Entry End</label>
                <input
                  type="date"
                  value={allLedgerFilters.endDate}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, endDate: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-blue-700 mb-0.5">🏦 Bank Date From</label>
                <input
                  type="date"
                  value={allLedgerFilters.bankPaymentStartDate}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, bankPaymentStartDate: e.target.value })}
                  className="w-full border border-blue-500 px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-500 bg-blue-50"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-blue-700 mb-0.5">🏦 Bank Date To</label>
                <input
                  type="date"
                  value={allLedgerFilters.bankPaymentEndDate}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, bankPaymentEndDate: e.target.value })}
                  className="w-full border border-blue-500 px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-500 bg-blue-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Transaction Type</label>
                <select
                  value={allLedgerFilters.transactionType}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, transactionType: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                >
                  <option value="">All Types</option>
                  <option value="CREDIT_GIVEN">Credit Given</option>
                  <option value="CREDIT_RECEIVED">Credit Received</option>
                  <option value="CHEQUE_BOUNCE">Cheque Bounce</option>
                  <option value="ADJUSTMENT">Adjustment</option>
                  <option value="BILL_CANCELLED">Bill Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Payment Mode</label>
                <select
                  value={allLedgerFilters.paymentMode}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, paymentMode: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                >
                  <option value="">All Modes</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="ICICI">ICICI Bank</option>
                  <option value="UNION">Union Bank</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Search</label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={allLedgerFilters.search}
                    onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, search: e.target.value })}
                    placeholder="Name / Invoice"
                    className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <input
                    type="text"
                    value={allLedgerFilters.amountSearch}
                    onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, amountSearch: e.target.value })}
                    placeholder="₹ Amount"
                    className="w-24 border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div className="flex items-end gap-1">
                <button
                  onClick={() => fetchAllLedgerEntries(1)}
                  className="px-3 py-1 bg-indigo-600 text-white text-[11px] font-bold hover:bg-indigo-700 border border-slate-200 rounded-lg shadow-sm"
                >
                  Search
                </button>
                <button
                  onClick={() => {
                    setAllLedgerFilters({
                      startDate: '',
                      endDate: '',
                      transactionType: '',
                      paymentMode: '',
                      customerType: '',
                      search: '',
                      amountSearch: '',
                      bankPaymentStartDate: '',
                      bankPaymentEndDate: ''
                    });
                  }}
                  className="px-2 py-1 bg-white text-slate-600 text-[11px] font-bold hover:bg-slate-50 border border-slate-200 rounded-lg shadow-sm"
                >
                  Clear
                </button>
                <button
                  onClick={handleDownloadLedgerPDF}
                  disabled={downloadingPDF || allLedgerEntries.length === 0}
                  className="px-3 py-1 bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 border border-red-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {downloadingPDF ? '⏳ Generating...' : '📄 PDF'}
                </button>
              </div>
            </div>
            {/* Active Bank Date Filter Indicator */}
            {(allLedgerFilters.bankPaymentStartDate || allLedgerFilters.bankPaymentEndDate) && (
              <div className="text-[10px] text-blue-700 bg-blue-50 border border-blue-300 px-2 py-1 rounded">
                🏦 Filtering by Bank Payment Date: {allLedgerFilters.bankPaymentStartDate && `From ${new Date(allLedgerFilters.bankPaymentStartDate).toLocaleDateString('en-IN')}`} {allLedgerFilters.bankPaymentEndDate && `To ${new Date(allLedgerFilters.bankPaymentEndDate).toLocaleDateString('en-IN')}`}
                <span className="ml-2 text-gray-500">(Shows only ICICI/UNION payments with custom date)</span>
              </div>
            )}
          </div>

          {/* Results Summary */}
          <div className="flex justify-between items-center mb-2 px-1">
            <div className="text-[11px] text-slate-500">
              Showing <strong>{filteredAllLedgerEntries.length}</strong>{allLedgerFilters.amountSearch ? ` (filtered from ${allLedgerEntries.length})` : ''} of <strong>{allLedgerPagination.total}</strong> entries
              {allLedgerPagination.pages > 1 && (
                <span className="ml-2">• Page {allLedgerPagination.page} of {allLedgerPagination.pages}</span>
              )}
            </div>
            {allLedgerPagination.pages > 1 && (
              <div className="flex gap-1">
                <button
                  onClick={() => fetchAllLedgerEntries(allLedgerPagination.page - 1)}
                  disabled={allLedgerPagination.page <= 1}
                  className="px-2 py-0.5 text-[10px] bg-white border border-slate-200 rounded-lg disabled:opacity-50 shadow-sm"
                >
                  ← Prev
                </button>
                <button
                  onClick={() => fetchAllLedgerEntries(allLedgerPagination.page + 1)}
                  disabled={allLedgerPagination.page >= allLedgerPagination.pages}
                  className="px-2 py-0.5 text-[10px] bg-white border border-slate-200 rounded-lg disabled:opacity-50 shadow-sm"
                >
                  Next →
                </button>
              </div>
            )}
          </div>

          {/* Ledger Table */}
          <div className="border border-slate-200 rounded-lg shadow-sm">
            {allLedgerLoading ? (
              <div className="py-12 text-center">
                <div className="animate-spin h-8 w-8 border-2 border-slate-200 border-t-indigo-600 rounded-full mx-auto mb-2"></div>
                <p className="text-xs text-slate-500">Loading ledger entries...</p>
              </div>
            ) : allLedgerEntries.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                No ledger entries found. Try adjusting your filters.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[65vh]">
                <table className="w-full text-[11px]">
                  <thead className="bg-gradient-to-r from-slate-50 to-slate-100 sticky top-0 z-10">
                    <tr className="border-b-2 border-slate-200">
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Entry Date</th>
                      <th className="px-2 py-1.5 text-left font-bold text-blue-700 border-r border-slate-200 bg-blue-50">🏦 Bank Date</th>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Customer</th>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Type</th>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Invoice</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Debit</th>
                      <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Credit</th>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Mode</th>
                      <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Description</th>
                      <th className="px-2 py-1.5 text-center text-[11px] font-semibold text-red-500 uppercase tracking-wider w-10">🗑️</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAllLedgerEntries.map((entry, index) => {
                      const isDebit = entry.amount > 0;
                      const isBankPayment = entry.paymentMode === 'ICICI' || entry.paymentMode === 'UNION';
                      const hasBankDate = isBankPayment && entry.transactionDate;
                      
                      return (
                        <tr key={entry._id} className={`border-b border-slate-200 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'} hover:bg-indigo-50`}>
                          <td className="px-2 py-1.5 border-r border-slate-200 whitespace-nowrap">
                            {new Date(entry.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </td>
                          <td className={`px-2 py-1.5 border-r border-slate-200 whitespace-nowrap ${hasBankDate ? 'bg-blue-50' : ''}`}>
                            {hasBankDate ? (
                              <span className="text-blue-700 font-medium">
                                {new Date(entry.transactionDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                              </span>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200">
                            <div className="font-medium text-slate-700">{entry.customerName}</div>
                            <div className="text-[9px] text-slate-400">{entry.customerType}</div>
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200">
                            {(() => {
                              const isAdvanceEntry = entry.transactionType === 'CREDIT_RECEIVED' && !entry.invoiceNumber;
                              const isAdvanceApplied = entry.transactionType === 'ADVANCE_APPLIED';
                              if (isAdvanceEntry) return (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800">↑ ADVANCE</span>
                              );
                              if (isAdvanceApplied) return (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-purple-100 text-purple-800">↓ ADV USED</span>
                              );
                              return (
                                <span className={`px-1.5 py-0.5 text-[10px] font-bold ${
                                  entry.transactionType === 'CREDIT_GIVEN' ? 'bg-blue-100 text-blue-800' :
                                  entry.transactionType === 'CREDIT_RECEIVED' ? 'bg-green-100 text-green-800' :
                                  entry.transactionType === 'CHEQUE_BOUNCE' ? 'bg-red-100 text-red-800' :
                                  'bg-slate-100 text-slate-700'
                                }`}>
                                  {entry.transactionType === 'CREDIT_GIVEN' ? 'GIVEN' :
                                   entry.transactionType === 'CREDIT_RECEIVED' ? 'RECEIVED' :
                                   entry.transactionType === 'CHEQUE_BOUNCE' ? 'BOUNCE' :
                                   entry.transactionType?.replace('_', ' ') || '-'}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 font-medium">
                            {entry.invoiceNumber || (entry.transactionType === 'CREDIT_RECEIVED' && !entry.invoiceNumber ? <span className="text-emerald-600 font-bold text-[10px]">Advance</span> : '-')}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-right">
                            {isDebit && (
                              <span className="font-bold text-blue-700">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-right">
                            {!isDebit && (
                              <span className="font-bold text-green-700">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200">
                            {entry.paymentMode && (
                              <span className={`px-1.5 py-0.5 text-[10px] ${
                                entry.paymentMode === 'CASH' ? 'bg-green-100 text-green-800' :
                                entry.paymentMode === 'CHEQUE' ? 'bg-yellow-100 text-yellow-800' :
                                entry.paymentMode === 'ICICI' ? 'bg-blue-100 text-blue-800' :
                                entry.paymentMode === 'UNION' ? 'bg-purple-100 text-purple-800' :
                                entry.paymentMode === 'OTHER' ? 'bg-slate-200 text-slate-800' :
                                'bg-slate-100 text-slate-700'
                              }`}>
                                {entry.paymentMode}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-slate-500 max-w-[200px] truncate border-r border-slate-200" title={entry.description}>
                            {entry.description || entry.source || '-'}
                            {entry.chequeNumber && (
                              <span className="text-[9px] text-slate-400 block">Chq: {entry.chequeNumber}</span>
                            )}
                          </td>
                          <td className="px-1 py-1.5 text-center">
                            <button
                              onClick={() => handleDeleteLedgerEntry(entry)}
                              disabled={deletingEntryId === entry._id}
                              className="px-1.5 py-0.5 text-[10px] font-bold text-red-600 hover:bg-red-100 border border-red-300 rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                              title={`Delete entry: ${entry.customerName} - ₹${Math.abs(entry.amount)}`}
                            >
                              {deletingEntryId === entry._id ? '⏳' : '✕'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {/* Total Row */}
                  {filteredAllLedgerEntries.length > 0 && (
                    <tfoot className="bg-slate-100 border-t-2 border-slate-200 sticky bottom-0 z-10">
                      <tr>
                        <td colSpan="2" className="px-2 py-1.5 text-[11px] font-bold text-slate-700"></td>
                        <td className="px-2 py-1.5 text-[11px] font-bold text-slate-700">
                          TOTAL ({allLedgerTotals.count} entries)
                        </td>
                        <td colSpan="2" className="px-2 py-1.5"></td>
                        <td className="px-2 py-1.5 text-right text-[11px] font-bold text-blue-700 border-r border-slate-200">
                          ₹{allLedgerTotals.totalDebit.toLocaleString('en-IN')}
                        </td>
                        <td className="px-2 py-1.5 text-right text-[11px] font-bold text-green-700 border-r border-slate-200">
                          ₹{allLedgerTotals.totalCredit.toLocaleString('en-IN')}
                        </td>
                        <td colSpan="3" className="px-2 py-1.5 text-right text-[11px] font-bold text-slate-700">
                          Net: <span className={allLedgerTotals.totalDebit - allLedgerTotals.totalCredit >= 0 ? 'text-blue-700' : 'text-green-700'}>
                            ₹{Math.abs(allLedgerTotals.totalDebit - allLedgerTotals.totalCredit).toLocaleString('en-IN')}
                            {allLedgerTotals.totalDebit - allLedgerTotals.totalCredit >= 0 ? ' Dr' : ' Cr'}
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bank Statement Preview Modal */}
      {statementPreviewOpen && statementPreview && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-7xl w-full max-h-[90vh] overflow-hidden shadow-sm flex flex-col">
            <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200 p-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Bank Statement Mapping Preview</h3>
                <p className="text-[11px] text-slate-500">
                  Date: {new Date(statementPreview.creditReceivedDate).toLocaleDateString('en-IN')} • Mode: {statementPreview.paymentMode}
                </p>
              </div>
              <button
                onClick={() => setStatementPreviewOpen(false)}
                className="text-slate-500 hover:text-slate-700 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 bg-slate-50 grid grid-cols-7 gap-2 text-[11px]">
              <div className="bg-white border border-slate-200 rounded p-2"><strong>Total:</strong> {statementPreview.summary.totalRows}</div>
              <div className="bg-white border border-slate-200 rounded p-2"><strong>Ready:</strong> {statementPreview.summary.readyToImport}</div>
              <div className="bg-white border border-slate-200 rounded p-2"><strong>Duplicates:</strong> {statementPreview.summary.duplicates}</div>
              <div className="bg-white border border-slate-200 rounded p-2"><strong>Not Found:</strong> {statementPreview.summary.notFound}</div>
              <div className="bg-white border border-slate-200 rounded p-2"><strong>CR Skipped:</strong> {statementPreview.summary.nonCreditRowsSkipped}</div>
              <div className="bg-white border border-slate-200 rounded p-2"><strong>Invalid:</strong> {statementPreview.summary.invalidRowsSkipped}</div>
              <div className="bg-white border border-slate-200 rounded p-2"><strong>Amount:</strong> ₹{(statementPreview.summary.totalImportAmount || 0).toLocaleString('en-IN')}</div>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-[11px]">
                <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-2 py-1.5 text-left">Row</th>
                    <th className="px-2 py-1.5 text-left">Invoice</th>
                    <th className="px-2 py-1.5 text-left">Sheet Customer</th>
                    <th className="px-2 py-1.5 text-left">Mapped Customer</th>
                    <th className="px-2 py-1.5 text-right">Invoice Amt</th>
                    <th className="px-2 py-1.5 text-right">Balance</th>
                    <th className="px-2 py-1.5 text-right">Statement Amt</th>
                    <th className="px-2 py-1.5 text-right">After Balance</th>
                    <th className="px-2 py-1.5 text-center">Status</th>
                    <th className="px-2 py-1.5 text-left">Reason</th>
                    <th className="px-2 py-1.5 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {statementPreview.previewRows?.map((row, idx) => 
                    excludedStatementRows.has(row.rowNumber) ? null : (
                    <tr key={`${row.invoiceNumber}-${row.rowNumber}-${idx}`} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'} border-b border-slate-200`}>
                      <td className="px-2 py-1.5">{row.rowNumber}</td>
                      <td className="px-2 py-1.5 font-mono text-blue-700">{row.invoiceNumber || '-'}</td>
                      <td className="px-2 py-1.5">{row.customerNameFromSheet || '-'}</td>
                      <td className="px-2 py-1.5">{row.mappedCustomerName || '-'}</td>
                      {/* Invoice Amt — full invoice total */}
                      <td className="px-2 py-1.5 text-right font-semibold text-slate-700">
                        {row.invoiceAmount !== undefined && row.invoiceAmount !== null
                          ? `₹${Number(row.invoiceAmount).toLocaleString('en-IN')}`
                          : '-'}
                      </td>
                      {/* Balance — remaining before this payment */}
                      <td className="px-2 py-1.5 text-right font-semibold text-slate-600">
                        {row.remainingBalance !== undefined && row.remainingBalance !== null
                          ? (row.remainingBalance < 0
                              ? `-₹${Math.abs(row.remainingBalance).toLocaleString('en-IN')}`
                              : `₹${Number(row.remainingBalance).toLocaleString('en-IN')}`)
                          : '-'}
                      </td>
                      {/* Statement Amt — what's being paid now */}
                      <td className="px-2 py-1.5 text-right font-semibold text-blue-700">
                        ₹{Math.abs(row.amount || 0).toLocaleString('en-IN')}
                      </td>
                      {/* After Balance — balance minus statement amt */}
                      <td className="px-2 py-1.5 text-right font-semibold text-amber-700">
                        {row.afterBalance !== undefined && row.afterBalance !== null ? (
                          row.afterBalance < 0
                            ? `-₹${Math.abs(row.afterBalance).toLocaleString('en-IN')}`
                            : `₹${Number(row.afterBalance).toLocaleString('en-IN')}`
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <span className={`px-1.5 py-0.5 text-[10px] font-bold ${
                          row.status === 'READY'
                            ? 'bg-green-100 text-green-800'
                            : row.status === 'DUPLICATE'
                              ? 'bg-yellow-100 text-yellow-800'
                              : row.status === 'NOT_FOUND'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-700'
                        }`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-slate-600">{row.reason || '-'}</td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          onClick={() => {
                            const newExcluded = new Set(excludedStatementRows);
                            if (newExcluded.has(row.rowNumber)) {
                              newExcluded.delete(row.rowNumber);
                            } else {
                              newExcluded.add(row.rowNumber);
                            }
                            setExcludedStatementRows(newExcluded);
                          }}
                          className="px-2 py-0.5 bg-red-100 text-red-700 rounded text-[10px] font-bold hover:bg-red-200"
                          title="Exclude this row from import"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => setStatementPreviewOpen(false)}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg"
              >
                Close
              </button>
              <button
                onClick={handleConfirmStatementImport}
                disabled={statementConfirmLoading || ((statementPreview.previewRows?.filter((row) => row.status === 'READY' && !excludedStatementRows.has(row.rowNumber)).length) || 0) === 0}
                className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg border border-indigo-700 disabled:opacity-50"
              >
                {statementConfirmLoading ? 'Importing...' : `Confirm Import (${(statementPreview.previewRows?.filter((row) => row.status === 'READY' && !excludedStatementRows.has(row.rowNumber)).length) || 0})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Modal */}
      {showTransactionModal && selectedRecord && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-6xl w-full max-h-[90vh] overflow-hidden shadow-sm flex flex-col">
            <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200 p-4 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold text-slate-800">{selectedRecord.partyName}</h2>
                <p className="text-xs text-slate-500">{selectedRecord.partyCode} • {selectedRecord.partyType}</p>
              </div>
              <button
                onClick={() => {
                  setShowTransactionModal(false);
                  setCustomerLedger(null);
                  setOutstandingInvoices([]);
                  setPartyPaymentStatusFilter('');
                }}
                className="text-slate-400 hover:text-slate-700 text-2xl font-bold"
              >
                ×
              </button>
            </div>
            
            {/* View Toggle */}
            <div className="bg-slate-100 border-b border-slate-200 rounded-lg px-4 py-2 flex gap-2">
              <button
                onClick={() => setLedgerView('transactions')}
                className={`px-4 py-1.5 text-xs font-bold transition-colors ${
                  ledgerView === 'transactions'
                    ? 'bg-indigo-600 text-white border border-slate-200 rounded-lg'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                📖 Transaction Ledger
              </button>
              <button
                onClick={() => { setLedgerView('payments'); setExpandedPayments(new Set()); }}
                className={`px-4 py-1.5 text-xs font-bold transition-colors ${
                  ledgerView === 'payments'
                    ? 'bg-emerald-600 text-white border border-emerald-700 rounded-lg'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                💳 Payment History
              </button>
              <button
                onClick={() => setLedgerView('outstanding')}
                className={`px-4 py-1.5 text-xs font-bold transition-colors ${
                  ledgerView === 'outstanding'
                    ? 'bg-red-600 text-white border border-red-700 rounded-lg'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                🧾 Unpaid Bills {outstandingInvoices.length > 0 && <span className="ml-1 bg-red-100 text-red-700 rounded-full px-1.5 py-0.5 text-[10px]">{outstandingInvoices.length}</span>}
              </button>
            </div>
            {/* Summary Cards in Modal */}
            <div className="p-4 border-b border-slate-200 bg-slate-50">
              <div className="grid grid-cols-5 gap-2">
                {(() => {
                  // Compute live advance balance from ledger entries (reliable even if DB field is stale)
                  const liveAdvBal = customerLedger?.ledger
                    ? Math.max(0,
                        customerLedger.ledger.filter(e => e.transactionType === 'CREDIT_RECEIVED' && !e.invoiceNumber).reduce((s, e) => s + Math.abs(e.amount), 0)
                        - customerLedger.ledger.filter(e => e.transactionType === 'ADVANCE_APPLIED').reduce((s, e) => s + Math.abs(e.amount), 0)
                      )
                    : (selectedRecord.advanceBalance || 0);
                  return (
                    <div className={`${liveAdvBal > 0 ? 'bg-emerald-50 border-2 border-emerald-400' : 'bg-slate-50 border border-slate-200'} rounded-lg p-2`}>
                      <p className="text-xs font-bold text-black">
                        {liveAdvBal > 0 ? '↑ ADVANCE BAL' : 'Current Balance'}
                      </p>
                      <p className={`text-lg font-bold ${liveAdvBal > 0 ? 'text-emerald-600' : 'text-black'}`}>
                        ₹{liveAdvBal > 0
                          ? liveAdvBal.toLocaleString('en-IN')
                          : ((customerLedger?.totalCreditGiven || 0) - Math.abs(customerLedger?.totalCreditReceived || 0)).toLocaleString('en-IN')
                        }
                      </p>
                    </div>
                  );
                })()}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <p className="text-xs text-black font-bold">Limit</p>
                  <p className="text-sm font-bold text-black">₹{(selectedRecord.creditLimit || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-white border border-slate-200 p-2">
                  <p className="text-xs text-slate-600 font-bold">Given</p>
                  <p className="text-sm font-bold text-slate-600">₹{(customerLedger?.totalCreditGiven || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <p className="text-xs text-black font-bold">Received</p>
                  <p className="text-sm font-bold text-black">₹{Math.abs(customerLedger?.totalCreditReceived || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-2">
                  <p className="text-xs text-slate-600 font-bold">Transactions</p>
                  <p className="text-sm font-bold text-slate-600">{customerLedger?.totalEntries || 0}</p>
                </div>
              </div>
            </div>

            {/* Content Area */}
            <div className="p-4 overflow-y-auto flex-1 min-h-0">
              {loadingLedger ? (
                <div className="py-12 text-center">
                  <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full mx-auto mb-2"></div>
                  <p className="text-xs text-gray-500">Loading ledger...</p>
                </div>
              ) : ledgerView === 'transactions' ? (
                <>
                  <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-slate-200 pb-2 flex items-center justify-between">
                    <span>Transaction Ledger</span>
                    <span className="flex items-center gap-2">
                      <span className="text-xs text-slate-500 font-normal hidden sm:inline">Running Balance System</span>
                      <button
                        type="button"
                        onClick={handleDownloadPartyLedgerPDF}
                        disabled={downloadingPartyLedgerPDF || !customerLedger?.ledger?.length}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-700 bg-indigo-600 px-3 py-1.5 text-[11px] font-bold normal-case text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Download this party's transaction statement as PDF"
                      >
                        {downloadingPartyLedgerPDF ? 'Generating...' : 'Download PDF'}
                      </button>
                    </span>
                  </h3>
                  
                  {(!customerLedger?.ledger || customerLedger.ledger.length === 0) ? (
                    <p className="text-xs text-gray-500 text-center py-8">No ledger entries yet</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                          <tr>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Invoice #</th>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Details</th>
                            <th className="px-2 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Debit</th>
                            <th className="px-2 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Credit</th>
                            <th className="px-2 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            // Sort oldest-first so running balance reads naturally top-to-bottom
                            const oldestFirst = [...customerLedger.ledger].sort(
                              (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
                            );
                            // Recompute running balance cumulatively from 0 for accuracy
                            let runBal = 0;
                            const rows = oldestFirst.map(entry => {
                              runBal += (entry.amount || 0);
                              return { ...entry, computedBalance: runBal };
                            });
                            return rows.map((entry, index) => {
                            const isDebit = entry.amount > 0;
                            const isCheque = entry.transactionType === 'CREDIT_RECEIVED' && entry.paymentMode === 'CHEQUE';
                            const isBounce = entry.transactionType === 'CHEQUE_BOUNCE';
                            const isBankPayment = entry.paymentMode === 'ICICI' || entry.paymentMode === 'UNION';
                            // Use transactionDate if available (for ICICI/UNION), otherwise use createdAt
                            const displayDate = entry.transactionDate || entry.createdAt;
                            
                            return (
                              <tr key={entry._id || index} className={`border-b border-gray-200 ${isBounce ? 'bg-rose-50' : 'hover:bg-indigo-50/40'}`}>
                                <td className="px-2 py-2 text-slate-600">
                                  {new Date(displayDate).toLocaleDateString('en-IN')}
                                  {isBankPayment && entry.transactionDate && (
                                    <span className="text-[10px] text-blue-600 block">🏦 {entry.paymentMode}</span>
                                  )}
                                </td>
                                <td className="px-2 py-2">
                                  {(() => {
                                    const isAdvanceEntry = entry.transactionType === 'CREDIT_RECEIVED' && !entry.invoiceNumber;
                                    const isAdvanceApplied = entry.transactionType === 'ADVANCE_APPLIED';
                                    if (isAdvanceEntry) return (
                                      <span className="px-2 py-0.5 text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 rounded">↑ ADVANCE</span>
                                    );
                                    if (isAdvanceApplied) return (
                                      <span className="px-2 py-0.5 text-xs font-bold bg-purple-100 text-purple-800 border border-purple-300 rounded">↓ ADV USED</span>
                                    );
                                    return (
                                      <span className={`px-2 py-0.5 text-xs font-bold ${
                                        entry.transactionType === 'CREDIT_GIVEN' ? 'bg-white text-slate-600 border border-slate-200' :
                                        entry.transactionType === 'CREDIT_RECEIVED' ? 'bg-slate-50 text-black border border-slate-200 rounded' :
                                        entry.transactionType === 'BILL_CANCELLED' ? 'bg-orange-100 text-orange-800 border border-orange-300 rounded' :
                                        'bg-slate-50 text-slate-500 border border-slate-200'
                                      }`}>
                                        {entry.transactionType === 'BILL_CANCELLED' ? '🚫 Bill Cancelled' : entry.transactionType.replace('_', ' ')}
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="px-2 py-2 text-slate-600 font-medium">
                                  {entry.invoiceNumber || (entry.transactionType === 'CREDIT_RECEIVED' && !entry.invoiceNumber ? <span className="text-emerald-600 font-bold text-xs">Advance</span> : '-')}
                                </td>
                                <td className="px-2 py-2 text-slate-500">
                                  {isCheque && `Cheque: ${entry.chequeNumber} (${entry.bankName})`}
                                  {isBounce && `Bounce: ${entry.description}`}
                                  {!isCheque && !isBounce && (() => {
                                    const desc = entry.description || entry.source || '';
                                    const remarkMatch = desc.match(/\|\s*Remarks:\s*(.+)$/);
                                    const baseDesc = remarkMatch ? desc.slice(0, desc.indexOf(' | Remarks:')) : desc;
                                    return (
                                      <>
                                        <span>{baseDesc}</span>
                                        {remarkMatch && (
                                          <div className="mt-0.5 inline-flex items-center gap-1 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                                            💬 {remarkMatch[1]}
                                          </div>
                                        )}
                                      </>
                                    );
                                  })()}
                                  {entry.driverName && <div className="text-xs text-gray-500">Driver: {entry.driverName}</div>}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {isDebit && <span className="font-bold text-slate-600">₹{Math.abs(entry.amount || 0).toLocaleString('en-IN')}</span>}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {!isDebit && <span className="font-bold text-black">₹{Math.abs(entry.amount || 0).toLocaleString('en-IN')}</span>}
                                </td>
                                <td className="px-2 py-2 text-right font-bold text-black">
                                  ₹{entry.computedBalance.toLocaleString('en-IN')}
                                </td>
                              </tr>
                            );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : ledgerView === 'payments' ? (
                (() => {
                  // Group CREDIT_RECEIVED entries by collectionId (or _id as fallback)
                  const crEntries = customerLedger?.ledger
                    ? [...customerLedger.ledger]
                        .filter(e => e.transactionType === 'CREDIT_RECEIVED')
                        .sort((a, b) => new Date(a.transactionDate || a.createdAt) - new Date(b.transactionDate || b.createdAt))
                    : [];

                  // Group by collectionId when present (new entries, one row per submission).
                  // Old entries without collectionId → group by date + paymentMode (all same-day same-mode = 1 row).
                  const groupMap = new Map();
                  crEntries.forEach(e => {
                    let key;
                    if (e.collectionId) {
                      key = 'col:' + String(e.collectionId);
                    } else {
                      const d = new Date(e.transactionDate || e.createdAt);
                      const dateStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
                      key = 'dt:' + dateStr + ':' + (e.paymentMode || 'CASH');
                    }
                    if (!groupMap.has(key)) groupMap.set(key, []);
                    groupMap.get(key).push(e);
                  });
                  const groups = Array.from(groupMap.entries()); // [ [key, entries[]] ]

                  // Total given = sum of all CREDIT_GIVEN
                  const totalGiven = (customerLedger?.totalCreditGiven || 0);

                  // Compute running balance per payment event (signed; can go negative for advance)
                  let runningOutstanding = totalGiven;
                  const groupsWithBalance = groups.map(([key, entries]) => {
                    const totalPaid = entries.reduce((s, e) => s + Math.abs(e.amount || 0), 0);
                    const beforeBalance = runningOutstanding;
                    runningOutstanding = runningOutstanding - totalPaid;
                    // Use earliest date in the group
                    const date = entries.reduce((min, e) => {
                      const d = new Date(e.transactionDate || e.createdAt);
                      return d < min ? d : min;
                    }, new Date(entries[0].transactionDate || entries[0].createdAt));
                    const mode = entries[0].paymentMode || 'CASH';
                    return { key, entries, totalPaid, beforeBalance, afterBalance: runningOutstanding, date, mode };
                  });

                  const totalReceived = crEntries.reduce((s, e) => s + Math.abs(e.amount || 0), 0);
                  const currentBalance = totalGiven - totalReceived;

                  const groupsWithStatus = groupsWithBalance.map((group) => {
                    let paymentStatus = 'outstanding';
                    if (group.afterBalance < -0.01) paymentStatus = 'advance';
                    else if (Math.abs(group.afterBalance) <= 0.01) paymentStatus = 'paid';
                    return { ...group, paymentStatus };
                  });

                  // Reverse to show newest payments first
                  groupsWithStatus.reverse();

                  const filteredGroupsWithStatus = groupsWithStatus.filter((group) => {
                    if (!partyPaymentStatusFilter) return true;
                    return group.paymentStatus === partyPaymentStatusFilter;
                  });

                  const modeColor = (mode) => ({
                    CASH: 'bg-amber-100 text-amber-800 border-amber-300',
                    CHEQUE: 'bg-blue-100 text-blue-800 border-blue-300',
                    ICICI: 'bg-sky-100 text-sky-800 border-sky-300',
                    UNION: 'bg-violet-100 text-violet-800 border-violet-300',
                    OTHER: 'bg-slate-100 text-slate-800 border-slate-300',
                    GPAY: 'bg-green-100 text-green-800 border-green-300',
                  }[mode] || 'bg-slate-100 text-slate-700 border-slate-300');

                  return (
                    <div>
                      {/* Passbook Header */}
                      <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-slate-200">
                        <div>
                          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">💳 Payment History</h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {filteredGroupsWithStatus.length} of {groups.length} payment batch{groups.length !== 1 ? 'es' : ''} · ₹{totalReceived.toLocaleString('en-IN')} total received
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={partyPaymentStatusFilter}
                            onChange={(e) => setPartyPaymentStatusFilter(e.target.value)}
                            className="border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          >
                            <option value="">All Status</option>
                            <option value="outstanding">Due Balance</option>
                            <option value="paid">Fully Paid</option>
                            <option value="advance">Advance Payment</option>
                          </select>
                          <div className="text-right bg-slate-800 text-white rounded-lg px-3 py-2">
                            <p className="text-[10px] uppercase tracking-wide opacity-70">{currentBalance < 0 ? 'Advance Balance' : 'Outstanding'}</p>
                            <p className="text-base font-bold">₹{currentBalance.toLocaleString('en-IN')}</p>
                          </div>
                        </div>
                      </div>

                      {groups.length === 0 ? (
                        <div className="py-12 text-center">
                          <p className="text-3xl mb-2">💰</p>
                          <p className="text-sm font-bold text-slate-600">No payments received yet</p>
                          <p className="text-xs text-slate-400 mt-1">Payments will appear here once recorded</p>
                        </div>
                      ) : filteredGroupsWithStatus.length === 0 ? (
                        <div className="py-12 text-center">
                          <p className="text-sm font-bold text-slate-600">No payments match selected status</p>
                          <p className="text-xs text-slate-400 mt-1">Try changing Payment Status filter</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {filteredGroupsWithStatus.map(({ key, entries, totalPaid, beforeBalance, afterBalance, date, mode, paymentStatus }, idx) => {
                            const isExpanded = expandedPayments.has(key);
                            const toggleExpand = () => setExpandedPayments(prev => {
                              const next = new Set(prev);
                              isExpanded ? next.delete(key) : next.add(key);
                              return next;
                            });
                            const hasMultipleInvoices = entries.some(e => e.invoiceNumber);
                            const isBankPayment = mode === 'ICICI' || mode === 'UNION';
                            const billCount = entries.filter(e => e.invoiceNumber).length;

                            return (
                              <div key={key} className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                                {/* Payment Row — always visible */}
                                <div
                                  className={`flex items-center gap-3 px-4 py-3 cursor-pointer select-none ${
                                    idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'
                                  } hover:bg-emerald-50/50 transition-colors`}
                                  onClick={toggleExpand}
                                >
                                  {/* Serial */}
                                  <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                                    {idx + 1}
                                  </div>

                                  {/* Date */}
                                  <div className="w-20 flex-shrink-0">
                                    <p className="text-xs font-bold text-slate-700">{new Date(date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}</p>
                                    {isBankPayment && <p className="text-[10px] text-sky-600">🏦 {mode}</p>}
                                  </div>

                                  {/* Mode badge */}
                                  <span className={`px-2 py-0.5 text-[10px] font-bold border rounded-full flex-shrink-0 ${modeColor(mode)}`}>
                                    {mode}
                                  </span>

                                  <span className={`px-2 py-0.5 text-[10px] font-bold border rounded-full flex-shrink-0 ${
                                    paymentStatus === 'advance'
                                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                                      : paymentStatus === 'paid'
                                        ? 'bg-green-100 text-green-800 border-green-300'
                                        : 'bg-red-100 text-red-700 border-red-300'
                                  }`}>
                                    {paymentStatus === 'advance' ? 'ADVANCE PAYMENT' : paymentStatus === 'paid' ? 'PAID' : 'DUE'}
                                  </span>

                                  {/* Description */}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold text-slate-700">
                                      {billCount === 0
                                        ? 'Advance payment'
                                        : billCount === 1
                                          ? entries.find(e => e.invoiceNumber)?.invoiceNumber
                                          : `${billCount} bills paid`}
                                    </p>
                                    {billCount > 1 && (
                                      <p className="text-[10px] text-slate-400">Click to see breakdown ▾</p>
                                    )}
                                  </div>

                                  {/* Before → After */}
                                  <div className="hidden sm:flex items-center gap-1 flex-shrink-0 text-[10px] text-slate-400">
                                    <span>₹{beforeBalance.toLocaleString('en-IN')}</span>
                                    <span>→</span>
                                    <span className={afterBalance < 0 ? 'text-amber-700 font-bold' : afterBalance === 0 ? 'text-emerald-600 font-bold' : 'text-slate-600'}>₹{afterBalance.toLocaleString('en-IN')}</span>
                                  </div>

                                  {/* Amount */}
                                  <div className="text-right flex-shrink-0">
                                    <p className="text-sm font-bold text-emerald-700">+₹{totalPaid.toLocaleString('en-IN')}</p>
                                    {afterBalance < 0 && <p className="text-[10px] text-amber-700 font-bold">↑ ADVANCE</p>}
                                    {afterBalance === 0 && <p className="text-[10px] text-emerald-600 font-bold">✓ CLEARED</p>}
                                  </div>

                                  {/* Edit / Delete — only for new entries (have real collectionId, key starts with col:) */}
                                  {key.startsWith('col:') && (
                                    <div className="flex gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                                      <button
                                        disabled={paymentGroupWorking === key.slice(4)}
                                        onClick={() => handleEditPaymentGroup(key.slice(4), { totalPaid, mode, entries })}
                                        title="Edit this payment"
                                        className="px-2 py-1 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-40"
                                      >
                                        ✏️
                                      </button>
                                      <button
                                        disabled={paymentGroupWorking === key.slice(4)}
                                        onClick={() => handleDeletePaymentGroup(key.slice(4), `₹${totalPaid.toLocaleString('en-IN')}`)}
                                        title="Delete this payment"
                                        className="px-2 py-1 text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-40"
                                      >
                                        🗑️
                                      </button>
                                    </div>
                                  )}

                                  {/* Expand chevron */}
                                  {hasMultipleInvoices || entries.length > 0 ? (
                                    <span className="text-slate-400 text-xs ml-1">{isExpanded ? '▲' : '▼'}</span>
                                  ) : null}
                                </div>

                                {/* Expanded: invoice breakdown */}
                                {isExpanded && (
                                  <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-3">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-2">Bills settled in this payment</p>
                                    {entries.filter(e => e.invoiceNumber).length === 0 ? (
                                      <p className="text-xs text-slate-500 italic">Advance — applied to future invoices automatically</p>
                                    ) : (
                                      <div className="space-y-1.5">
                                        {entries.filter(e => e.invoiceNumber).map((e, i) => (
                                          <div key={e._id || i} className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-2">
                                            <div className="flex items-center gap-2">
                                              <span className="text-emerald-500 text-sm">✓</span>
                                              <div>
                                                <p className="text-xs font-bold text-slate-700">{e.invoiceNumber}</p>
                                                {(() => {
                                                  const desc = e.description || '';
                                                  const remarkMatch = desc.match(/\|\s*Remarks:\s*(.+)$/);
                                                  return remarkMatch ? (
                                                    <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 text-[10px] font-bold text-amber-700 mt-0.5">
                                                      💬 {remarkMatch[1]}
                                                    </span>
                                                  ) : e.description ? (
                                                    <p className="text-[10px] text-slate-400 truncate max-w-xs">{e.description}</p>
                                                  ) : null;
                                                })()
                                                }
                                              </div>
                                            </div>
                                            <p className="text-sm font-bold text-emerald-700">₹{Math.abs(e.amount || 0).toLocaleString('en-IN')}</p>
                                          </div>
                                        ))}
                                        {/* Total row */}
                                        <div className="flex items-center justify-between bg-slate-800 text-white rounded-lg px-3 py-2 mt-2">
                                          <span className="text-xs font-bold">Total Paid</span>
                                          <span className="text-sm font-bold">₹{totalPaid.toLocaleString('en-IN')}</span>
                                        </div>
                                        <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                                          <span className="text-xs font-bold text-emerald-700">Balance After</span>
                                          <span className={`text-sm font-bold ${afterBalance < 0 ? 'text-amber-700' : 'text-emerald-700'}`}>₹{afterBalance.toLocaleString('en-IN')}</span>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : ledgerView === 'outstanding' ? (
                <>
                  <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-slate-200 pb-2 flex items-center justify-between">
                    <span>🧾 Unpaid Bills ({outstandingInvoices.length})</span>
                    <div className="flex gap-2">
                      <button
                        onClick={handleDownloadOutstandingExcel}
                        disabled={downloadingOutstandingExcel || outstandingInvoices.length === 0}
                        className="flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold rounded-lg border border-emerald-700"
                      >
                        {downloadingOutstandingExcel ? '⏳' : '📊'} Excel
                      </button>
                      <button
                        onClick={handleDownloadOutstandingPDF}
                        disabled={downloadingOutstandingPDF || outstandingInvoices.length === 0}
                        className="flex items-center gap-1 px-3 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold rounded-lg border border-red-700"
                      >
                        {downloadingOutstandingPDF ? '⏳ Generating...' : '📄 PDF'}
                      </button>
                    </div>
                  </h3>

                  {outstandingInvoices.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-8">No outstanding invoices</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                          <tr>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Invoice #</th>
                            <th className="px-2 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver / Salesman</th>
                            <th className="px-2 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                            <th className="px-2 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Paid</th>
                            <th className="px-2 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pending</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            // Sort oldest → newest (same as mobile app format)
                            const sorted = [...outstandingInvoices].sort((a, b) => {
                              const da = new Date(a.invoiceDate || a.createdAt || 0);
                              const db = new Date(b.invoiceDate || b.createdAt || 0);
                              return da - db;
                            });
                            const grandTotal = sorted.reduce((s, inv) => s + (parseFloat(inv.pendingAmount ?? inv.remainingBalance ?? 0) || 0), 0);
                            return (
                              <>
                                {sorted.map((invoice, index) => {
                                  const invDate = invoice.invoiceDate || invoice.createdAt;
                                  const totalAmt = parseFloat(invoice.totalAmount ?? invoice.invoiceAmount ?? 0) || 0;
                                  const paidAmt = parseFloat(invoice.paidAmount ?? invoice.creditReceivedAmount ?? 0) || 0;
                                  const pendingAmt = parseFloat(invoice.pendingAmount ?? invoice.remainingBalance ?? 0) || 0;
                                  return (
                                    <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                                      <td className="px-2 py-1.5 text-slate-400">{index + 1}</td>
                                      <td className="px-2 py-1.5 text-slate-600">{invDate ? new Date(invDate).toLocaleDateString('en-IN') : '-'}</td>
                                      <td className="px-2 py-1.5 font-medium text-black">{invoice.invoiceNumber || '-'}</td>
                                      <td className="px-2 py-1.5 text-slate-500">{invoice.driverName || invoice.salesmanName || '-'}</td>
                                      <td className="px-2 py-1.5 text-right text-slate-700">₹{Math.round(totalAmt).toLocaleString('en-IN')}</td>
                                      <td className="px-2 py-1.5 text-right text-emerald-700">₹{Math.round(paidAmt).toLocaleString('en-IN')}</td>
                                      <td className="px-2 py-1.5 text-right font-bold text-red-600">₹{Math.round(pendingAmt).toLocaleString('en-IN')}</td>
                                    </tr>
                                  );
                                })}
                                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold">
                                  <td colSpan={6} className="px-2 py-2 text-right text-slate-700 uppercase text-[11px] tracking-wider">Total Outstanding</td>
                                  <td className="px-2 py-2 text-right text-red-700 text-sm">₹{Math.round(grandTotal).toLocaleString('en-IN')}</td>
                                </tr>
                              </>
                            );
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-slate-200 pb-2">✅ Paid Bills</h3>
                  
                  {paidInvoices.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-8">No paid invoices</p>
                  ) : (
                    <div className="space-y-3">
                      {paidInvoices.map((invoice, index) => (
                        <div key={index} className="border border-slate-200 rounded bg-slate-50 p-3">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-bold text-black flex items-center gap-2">
                                <span className="text-black">✓</span>
                                Invoice #{invoice.invoiceNumber}
                              </h4>
                              <p className="text-xs text-slate-500">Total Transactions: {invoice.transactions?.length || 0}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-black font-bold">FULLY PAID</p>
                              <p className="text-lg font-bold text-black">₹{invoice.totalAmount.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                          <div className="bg-white p-2 border border-slate-200 text-xs">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Total Paid:</span>
                              <span className="font-bold text-black">₹{invoice.paidAmount.toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex justify-end flex-shrink-0">
              <button
                onClick={() => setShowTransactionModal(false)}
                className="px-3 py-1.5 border border-slate-300 text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Allocation Modal */}
      {showPaymentModal && selectedRecord && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 p-4 flex justify-between items-center flex-shrink-0">
              <div>
                <h2 className="text-lg font-bold uppercase text-black">Receive Payment</h2>
                <p className="text-xs text-slate-500">{selectedRecord.partyName} • {selectedRecord.partyType}</p>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="text-slate-500 hover:text-gray-900 text-2xl font-bold"
              >
                ×
              </button>
            </div>
            
            {/* Advance Balance Banner — shown when party has advance */}
            {availableAdvance > 0 && (
              <div className="mx-4 mt-3 bg-emerald-50 border-2 border-emerald-400 rounded-lg px-4 py-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-700 font-bold text-base">↑</span>
                    <p className="text-xs font-bold text-emerald-800">
                      ADVANCE BALANCE: ₹{availableAdvance.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                    PRE-PAID
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold text-emerald-700 whitespace-nowrap">Use from advance:</label>
                  <span className="text-[11px] font-bold text-emerald-700">₹</span>
                  <input
                    type="number"
                    min="0"
                    max={availableAdvance}
                    step="0.01"
                    value={advanceToUse || ''}
                    onChange={(e) => {
                      const v = Math.min(parseFloat(e.target.value || 0), availableAdvance);
                      setAdvanceToUse(Math.max(0, v));
                    }}
                    placeholder="0"
                    className="w-32 border-2 border-emerald-400 rounded px-2 py-1 text-sm font-bold text-emerald-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                  <button
                    onClick={() => setAdvanceToUse(availableAdvance)}
                    className="px-2 py-1 text-[10px] font-bold bg-emerald-600 text-white rounded hover:bg-emerald-700"
                  >
                    USE FULL
                  </button>
                  {advanceToUse > 0 && (
                    <button
                      onClick={() => setAdvanceToUse(0)}
                      className="px-2 py-1 text-[10px] font-bold bg-white text-emerald-700 border border-emerald-400 rounded hover:bg-emerald-50"
                    >
                      CLEAR
                    </button>
                  )}
                  {advanceToUse > 0 && (
                    <span className="text-[11px] text-emerald-700 font-semibold ml-1">
                      ✓ ₹{advanceToUse.toLocaleString('en-IN')} will be applied
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Scrollable body: payment details + invoice allocation */}
            <div className="flex-1 overflow-y-auto min-h-0">
            {/* Payment Details */}
            <div className="p-4 border-b border-slate-200 bg-slate-50">
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => {
                      setPaymentMode(e.target.value);
                      setBankPassword(''); // Reset password on mode change
                    }}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="ICICI">ICICI Bank</option>
                    <option value="UNION">Union Bank</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Total Amount (₹)</label>
                  <input
                    type="number"
                    value={paymentAmount}
                    onChange={(e) => { setPaymentAmount(e.target.value); autoAllocate(e.target.value); }}
                    placeholder="Enter amount"
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <p className="text-xs text-black font-bold">Outstanding</p>
                  <p className="text-lg font-bold text-black">₹{(selectedRecord.outstandingBalance || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className={`${Math.abs(totalAllocated - parseFloat(paymentAmount || 0)) < 0.01 && totalAllocated > 0 ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200'} border p-2`}>
                  <p className="text-xs font-bold">Allocated</p>
                  <p className="text-lg font-bold">₹{totalAllocated.toLocaleString('en-IN')}</p>
                  {availableAdvance > 0 && totalAllocated > parseFloat(paymentAmount || 0) + 0.01 && (
                    <p className="text-[10px] text-emerald-600 font-semibold">
                      incl. ₹{Math.min(availableAdvance, totalAllocated - parseFloat(paymentAmount || 0)).toLocaleString('en-IN')} advance
                    </p>
                  )}
                </div>
              </div>
              
              {/* Cheque Details */}
              {paymentMode === 'CHEQUE' && (
                <div className="mt-3 grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Cheque Number *</label>
                    <input
                      type="text"
                      value={chequeDetails.chequeNumber}
                      onChange={(e) => setChequeDetails({...chequeDetails, chequeNumber: e.target.value})}
                      placeholder="Enter cheque number"
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Cheque Date</label>
                    <input
                      type="date"
                      value={chequeDetails.chequeDate}
                      onChange={(e) => setChequeDetails({...chequeDetails, chequeDate: e.target.value})}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Bank Name *</label>
                    <input
                      type="text"
                      value={chequeDetails.bankName}
                      onChange={(e) => setChequeDetails({...chequeDetails, bankName: e.target.value})}
                      placeholder="Enter bank name"
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}
              
              {/* Cash Denominations - Only show when new physical cash is being collected (advance does not need re-entering) */}
              {paymentMode === 'CASH' && Math.max(0, parseFloat(paymentAmount || 0) - parseFloat(advanceToUse || 0)) > 0 && (
                <div className="mt-3 p-3 bg-green-50 border border-green-400">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="text-xs font-bold text-green-800">💵 Cash Denominations</h4>
                    <div className={`text-sm font-bold px-2 py-1 rounded ${denominationTotal === Math.max(0, parseFloat(paymentAmount || 0) - parseFloat(advanceToUse || 0)) ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      Total: ₹{denominationTotal.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {DENOMINATION_FIELDS.map(field => (
                      <div key={field.key} className="bg-white border border-slate-200 rounded p-2">
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-bold text-slate-600">{field.label}</label>
                          <span className="text-[10px] text-gray-500">× {denominations[field.key] || 0}</span>
                        </div>
                        <input
                          type="number"
                          value={denominations[field.key] || ''}
                          onChange={(e) => setDenominations(prev => ({ ...prev, [field.key]: parseInt(e.target.value) || 0 }))}
                          onWheel={(e) => e.target.blur()}
                          className={`w-full border rounded-lg px-2 py-1 text-sm text-center focus:outline-none focus:ring-1 focus:ring-green-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${(denominations[field.key] || 0) < 0 ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200'}`}
                          placeholder="0"
                        />
                        <div className={`text-xs font-bold text-center mt-1 ${(denominations[field.key] || 0) < 0 ? 'text-red-600' : 'text-green-700'}`}>
                          ₹{((denominations[field.key] || 0) * field.value).toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Total Coins Field */}
                  <div className="mt-3 bg-white border border-slate-200 rounded p-2">
                    <div className="flex items-center gap-3">
                      <label className="text-xs font-bold text-slate-600 whitespace-nowrap">Coins</label>
                      <span className="text-gray-500">₹</span>
                      <input
                        type="number"
                        value={denominations.totalCoins || ''}
                        onChange={(e) => setDenominations(prev => ({ ...prev, totalCoins: parseInt(e.target.value) || 0 }))}
                        onWheel={(e) => e.target.blur()}
                        className={`flex-1 border rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${(denominations.totalCoins || 0) < 0 ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200'}`}
                        placeholder="Enter total coins amount"
                      />
                      <span className={`text-xs font-bold ${(denominations.totalCoins || 0) < 0 ? 'text-red-600' : 'text-green-700'}`}>₹{(denominations.totalCoins || 0).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                  {(() => {
                    const effectiveCash = Math.max(0, parseFloat(paymentAmount || 0) - parseFloat(advanceToUse || 0));
                    return denominationTotal !== effectiveCash && effectiveCash > 0 ? (
                      <p className="text-xs text-red-600 mt-2">⚠️ Denomination total (₹{denominationTotal.toLocaleString('en-IN')}) doesn't match cash amount (₹{effectiveCash.toLocaleString('en-IN')})</p>
                    ) : null;
                  })()}
                </div>
              )}

              {/* Remarks */}
              <div className="mt-3">
                <label className="block text-xs font-bold text-slate-600 mb-1">Remarks <span className="font-normal text-slate-400">(optional — shown on all paid invoice entries)</span></label>
                <textarea
                  rows={2}
                  value={paymentRemarks}
                  onChange={e => setPaymentRemarks(e.target.value)}
                  placeholder="e.g. Received via driver, partial settlement, etc."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                />
              </div>
              
              {/* ICICI/Union Bank Payment - Password Protected + Date Selection */}
              {(paymentMode === 'ICICI' || paymentMode === 'UNION') && (() => {
                const todayStr = new Date().toISOString().split('T')[0];
                const isTodayDate = bankPaymentDate === todayStr;
                return (
                <div className="mt-3 p-3 bg-blue-50 border border-blue-400">
                  <h4 className="text-xs font-bold text-blue-800 mb-2">🏦 {paymentMode === 'ICICI' ? 'ICICI Bank' : 'Union Bank'} Payment</h4>
                  <div className={`grid ${isTodayDate ? 'grid-cols-2' : 'grid-cols-3'} gap-3`}>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Payment Date *</label>
                      <input
                        type="date"
                        value={bankPaymentDate}
                        onChange={(e) => { setBankPaymentDate(e.target.value); setBankPassword(''); }}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    {isTodayDate ? (
                      <div className="flex items-end">
                        <span className="text-xs text-green-600 font-bold">✓ Today's date — no password needed</span>
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Enter Password *</label>
                          <input
                            type="password"
                            value={bankPassword}
                            onChange={(e) => setBankPassword(e.target.value)}
                            placeholder="Enter password to process"
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div className="flex items-end">
                          {bankPassword === BANK_PASSWORD ? (
                            <span className="text-xs text-green-600 font-bold">✓ Password verified</span>
                          ) : bankPassword.length > 0 ? (
                            <span className="text-xs text-red-600 font-bold">✗ Invalid password</span>
                          ) : null}
                        </div>
                      </>
                    )}
                  </div>
                  <p className="text-[10px] text-blue-600 mt-2">* Payment will be recorded with date: <strong>{new Date(bankPaymentDate).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</strong></p>
                </div>
                );
              })()}

              {/* Other Payment - Date Selection */}
              {paymentMode === 'OTHER' && (
                <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <h4 className="text-xs font-bold text-slate-700 mb-2">Other Payment Details</h4>
                  <div className={`grid ${bankPaymentDate !== new Date().toISOString().split('T')[0] ? 'grid-cols-3' : 'grid-cols-2'} gap-3`}>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Payment Date *</label>
                      <input
                        type="date"
                        value={bankPaymentDate}
                        onChange={(e) => { setBankPaymentDate(e.target.value); setBankPassword(''); }}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>
                    {bankPaymentDate !== new Date().toISOString().split('T')[0] ? (
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Enter Password *</label>
                        <input
                          type="password"
                          value={bankPassword}
                          onChange={(e) => setBankPassword(e.target.value)}
                          placeholder="Enter password to process"
                          autoComplete="new-password"
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-400"
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            {/* Invoice Allocation */}
            <div className="p-4">
              <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2 sticky top-0 bg-white z-10">
                <h3 className="text-sm font-bold uppercase text-gray-900">
                  Allocate to Invoices {pendingInvoices.length > 0 && `(${pendingInvoices.length})`}
                </h3>
                <input
                  type="text"
                  value={pendingInvoiceSearch}
                  onChange={(e) => setPendingInvoiceSearch(e.target.value)}
                  placeholder="Search invoice # or amount..."
                  className="border border-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 w-52"
                />
              </div>
              
              {loadingPendingInvoices ? (
                <div className="py-8 text-center">
                  <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full mx-auto mb-2"></div>
                  <p className="text-xs text-gray-500">Loading pending invoices...</p>
                </div>
              ) : pendingInvoices.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-8">No pending invoices found for this customer</p>
              ) : (
                <div className="space-y-2">
                  {pendingInvoices
                    .filter(invoice => {
                      if (!pendingInvoiceSearch.trim()) return true;
                      const q = pendingInvoiceSearch.trim().toLowerCase();
                      const invNum = String(invoice.invoiceNumber || '').toLowerCase();
                      const total = String(invoice.totalAmount || '');
                      const pending = String(invoice.pendingAmount || '');
                      const paid = String(invoice.paidAmount || '');
                      return invNum.includes(q) || total.includes(q) || pending.includes(q) || paid.includes(q);
                    })
                    .map((invoice) => {
                    const allocation = invoiceAllocations.find(a => a.invoiceNumber === invoice.invoiceNumber);
                    const allocatedAmount = allocation?.amount || 0;
                    const outstandingAfterAllocation = Math.max(0, (parseFloat(invoice.pendingAmount) || 0) - allocatedAmount);
                    
                    return (
                      <div key={invoice.invoiceNumber} className="border border-slate-200 rounded p-3 bg-white hover:bg-slate-50">
                        <div className="flex justify-between items-center">
                          <div className="flex-1">
                            <div className="flex items-center gap-3">
                              <div>
                                <span className="text-xs font-bold text-gray-900">Invoice #{invoice.invoiceNumber}</span>
                                {invoice.invoiceDate && (
                                  <span className="text-xs text-gray-500 ml-2">
                                    {new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex gap-4 mt-1 text-xs">
                              <span className="text-slate-500">Total: <strong>₹{invoice.totalAmount.toLocaleString('en-IN')}</strong></span>
                              <span className="text-black">Paid: <strong>₹{invoice.paidAmount.toLocaleString('en-IN')}</strong></span>
                              <span className="text-slate-500">Pending: <strong>₹{invoice.pendingAmount.toLocaleString('en-IN')}</strong></span>
                            </div>
                            <div className="mt-1 text-xs">
                              <span className={outstandingAfterAllocation === 0 ? 'text-emerald-600' : 'text-amber-700'}>
                                Outstanding after payment: <strong>₹{outstandingAfterAllocation.toLocaleString('en-IN')}</strong>
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-32">
                              <input
                                type="number"
                                value={allocatedAmount || ''}
                                onChange={(e) => handleAllocationChange(invoice.invoiceNumber, e.target.value)}
                                placeholder="₹ Allocate"
                                max={invoice.pendingAmount}
                                className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>
                            <button
                              onClick={() => handleAllocationChange(invoice.invoiceNumber, invoice.pendingAmount)}
                              className="px-2 py-1.5 bg-slate-100 text-slate-600 rounded text-xs font-bold hover:bg-slate-200 border border-slate-200"
                              title="Allocate full pending amount"
                            >
                              Full
                            </button>
                          </div>
                        </div>
                        {allocatedAmount > invoice.pendingAmount && (
                          <p className="text-xs text-red-600 mt-1">⚠️ Allocation exceeds pending amount!</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </div>{/* End scrollable body */}

            {/* Footer */}
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex justify-between items-center flex-shrink-0">
              <div className="text-xs text-slate-500">
                {(() => {
                  const cash = parseFloat(paymentAmount || 0);
                  const advUsed = parseFloat(advanceToUse || 0);
                  const totalAvailable = cash + advUsed;
                  const overAllocated = totalAllocated > totalAvailable + 0.01;
                  const surplus = cash > totalAllocated + 0.01 && advUsed === 0;
                  if (overAllocated) {
                    return (
                      <span className="text-red-600 font-semibold">
                        ⚠️ Over-allocated by ₹{(totalAllocated - totalAvailable).toLocaleString('en-IN')}
                        {advanceToUse < availableAdvance && advanceToUse > 0 && (
                          <span className="text-slate-500 ml-1">(increase advance or add cash)</span>
                        )}
                      </span>
                    );
                  }
                  if (invoiceAllocations.length > 0 || advUsed > 0 || cash > 0) {
                    return (
                      <span>
                        {invoiceAllocations.length > 0 && `${invoiceAllocations.length} invoice(s) • `}
                        {cash > 0 && <span className="font-semibold">₹{cash.toLocaleString('en-IN')} cash</span>}
                        {cash > 0 && advUsed > 0.01 && <span className="mx-1 text-slate-400">+</span>}
                        {advUsed > 0.01 && (
                          <span className="text-emerald-700 font-bold">
                            ₹{advUsed.toLocaleString('en-IN')} advance
                          </span>
                        )}
                        {surplus && (
                          <span className="text-emerald-600 font-semibold ml-2">
                            → ₹{(cash - totalAllocated).toLocaleString('en-IN')} goes to advance
                          </span>
                        )}
                        {totalAllocated > 0 && (
                          <span className="text-slate-500 ml-2">= ₹{totalAllocated.toLocaleString('en-IN')} allocated</span>
                        )}
                      </span>
                    );
                  }
                  return null;
                })()}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="px-3 py-1.5 border border-slate-300 text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleProcessPayment}
                  disabled={processingPayment || (invoiceAllocations.length === 0 && parseFloat(paymentAmount || 0) === 0 && parseFloat(advanceToUse || 0) === 0) || totalAllocated > parseFloat(paymentAmount || 0) + parseFloat(advanceToUse || 0) + 0.01}
                  className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors border border-slate-200 rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {processingPayment ? 'Processing...' : 'Process Payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Edit Modal */}
      {invoiceEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={() => setInvoiceEditModal(null)}>
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-lg" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 px-4 py-3 rounded-t-xl flex justify-between items-center">
              <h3 className="text-sm font-bold text-white">✏️ Edit Invoice — {invoiceEditModal.inv.invoiceNumber}</h3>
              <button onClick={() => setInvoiceEditModal(null)} className="text-white/80 hover:text-white text-lg font-bold leading-none">✕</button>
            </div>
            {/* Last Updated */}
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              Last Updated: {invoiceEditModal.inv.updatedAt ? new Date(invoiceEditModal.inv.updatedAt).toLocaleString('en-IN') : 'Unknown'}
            </div>
            {/* Fields */}
            <div className="px-4 py-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
                <input type="date" value={invoiceEditModal.form.createdAt}
                  onChange={e => setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, createdAt: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Amount (₹)</label>
                <input type="number" value={invoiceEditModal.form.invoiceAmount}
                  onChange={e => setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, invoiceAmount: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Name</label>
                <div className="relative">
                  <input
                    type="text"
                    value={custSearchQuery}
                    placeholder="Search or type customer name…"
                    onFocus={() => setCustSearchOpen(true)}
                    onBlur={() => setTimeout(() => setCustSearchOpen(false), 150)}
                    onChange={e => {
                      const val = e.target.value;
                      setCustSearchQuery(val);
                      setCustSearchSelected(null);
                      setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, customerName: val } }));
                      if (val.trim()) setCustSearchOpen(true);
                    }}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-6"
                  />
                  {custSearchSelected && (
                    <span className="absolute right-2 top-1.5 text-green-500 text-xs">✓</span>
                  )}
                  {custSearchLoading && (
                    <span className="absolute right-2 top-1.5 text-slate-400 text-xs">…</span>
                  )}
                  {custSearchOpen && custSearchResults.length > 0 && (
                    <div className="absolute z-50 top-full left-0 right-0 mt-0.5 bg-white border border-slate-200 rounded-lg shadow-xl max-h-44 overflow-y-auto text-xs">
                      {custSearchResults.map(c => (
                        <button
                          key={c.id}
                          type="button"
                          className="w-full text-left px-3 py-2 hover:bg-indigo-50 flex items-center justify-between border-b border-slate-100 last:border-0"
                          onMouseDown={() => {
                            setCustSearchSelected(c);
                            setCustSearchQuery(c.name);
                            setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, customerName: c.name, customerType: c.type } }));
                            setCustSearchOpen(false);
                          }}
                        >
                          <span className="font-medium text-slate-800">{c.name}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${c.type === 'Wholesaler' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>{c.type}</span>
                        </button>
                      ))}
                      {custSearchQuery.trim() && !custSearchResults.some(c => c.name.toLowerCase() === custSearchQuery.trim().toLowerCase()) && (
                        <button
                          type="button"
                          className="w-full text-left px-3 py-2 text-indigo-600 hover:bg-indigo-50 italic border-t border-slate-200"
                          onMouseDown={() => {
                            setCustSearchSelected(null);
                            setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, customerName: custSearchQuery.trim() } }));
                            setCustSearchOpen(false);
                          }}
                        >
                          Use "{custSearchQuery.trim()}" as new name
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {custSearchSelected && (
                  <p className="mt-0.5 text-[10px] text-green-600">✓ Linked to {custSearchSelected.type}: <span className="font-semibold">{custSearchSelected.name}</span></p>
                )}
                {!custSearchSelected && custSearchQuery.trim() && custSearchQuery.trim() !== (invoiceEditModal?.inv?.customerName || '') && (
                  <p className="mt-0.5 text-[10px] text-amber-600">⚠ Name-only change — no ID link. Type to search existing customers.</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Type</label>
                <input type="text" value={invoiceEditModal.form.customerType}
                  onChange={e => setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, customerType: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Salesman Name</label>
                <input type="text" value={invoiceEditModal.form.driverName}
                  onChange={e => setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, driverName: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Manager Name</label>
                <input type="text" value={invoiceEditModal.form.managerName}
                  onChange={e => setInvoiceEditModal(prev => ({ ...prev, form: { ...prev.form, managerName: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
            </div>
            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button onClick={() => setInvoiceEditModal(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors">
                Cancel
              </button>
              <button onClick={handleInvoiceEditSave} disabled={invoiceEditSaving}
                className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50">
                {invoiceEditSaving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Party Edit Modal */}
      {partyEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={() => setPartyEditModal(null)}>
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="bg-gradient-to-r from-emerald-600 to-emerald-700 px-4 py-3 rounded-t-xl flex justify-between items-center">
              <h3 className="text-sm font-bold text-white">✏️ Edit Party — {partyEditModal.record.partyName}</h3>
              <button onClick={() => setPartyEditModal(null)} className="text-white/80 hover:text-white text-lg font-bold leading-none">✕</button>
            </div>
            {/* Last Updated */}
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              Last Updated: {partyEditModal.record.updatedAt ? new Date(partyEditModal.record.updatedAt).toLocaleString('en-IN') : 'Unknown'}
            </div>
            {/* Fields */}
            <div className="px-4 py-4 grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Party Name</label>
                <input type="text" value={partyEditModal.form.partyName}
                  onChange={e => setPartyEditModal(prev => ({ ...prev, form: { ...prev.form, partyName: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Party Type</label>
                <select value={partyEditModal.form.partyType}
                  onChange={e => setPartyEditModal(prev => ({ ...prev, form: { ...prev.form, partyType: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500">
                  {['Retailer', 'Wholesaler', 'Other'].map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Total Credit Given (₹)</label>
                <input type="number" value={partyEditModal.form.totalCreditGiven}
                  onChange={e => setPartyEditModal(prev => ({ ...prev, form: { ...prev.form, totalCreditGiven: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Total Payment Received (₹)</label>
                <input type="number" value={partyEditModal.form.totalPaymentReceived}
                  onChange={e => setPartyEditModal(prev => ({ ...prev, form: { ...prev.form, totalPaymentReceived: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Outstanding Balance (₹)</label>
                <input type="number" value={partyEditModal.form.outstandingBalance}
                  onChange={e => setPartyEditModal(prev => ({ ...prev, form: { ...prev.form, outstandingBalance: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
            </div>
            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button onClick={() => setPartyEditModal(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors">
                Cancel
              </button>
              <button onClick={handlePartyEditSave} disabled={partyEditSaving}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50">
                {partyEditSaving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Party Merge Modal */}
      {partyMergeModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={() => setPartyMergeModal(null)}>
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-lg" onClick={e => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-amber-600 to-amber-700 px-4 py-3 rounded-t-xl flex justify-between items-center">
              <h3 className="text-sm font-bold text-white">Merge Party Records</h3>
              <button onClick={() => setPartyMergeModal(null)} className="text-white/80 hover:text-white text-lg font-bold leading-none">✕</button>
            </div>

            <div className="px-4 py-4 space-y-3">
              <div className="text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                Source party will be deleted after all references are moved to target.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Source Party (Delete)</label>
                <input
                  type="text"
                  value={`${partyMergeModal.sourceRecord.partyName} (${partyMergeModal.sourceRecord.partyType})`}
                  disabled
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Target Party (Keep)</label>
                <select
                  value={partyMergeModal.targetPartyId}
                  onChange={(e) => setPartyMergeModal(prev => ({ ...prev, targetPartyId: e.target.value }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {creditRecords
                    .filter((r) => {
                      const srcId = String(getPartyId(partyMergeModal.sourceRecord) || '');
                      const trgId = String(getPartyId(r) || '');
                      return r.partyType === partyMergeModal.sourceRecord.partyType && trgId && trgId !== srcId;
                    })
                    .map((r) => {
                      const id = String(getPartyId(r));
                      const nameText = r.businessName || r.partyId?.businessName
                        ? `${r.businessName || r.partyId.businessName} (${r.partyName})`
                        : r.partyName;
                      return (
                        <option key={id} value={id}>
                          {nameText} | Outstanding: ₹{(r.outstandingBalance || 0).toLocaleString('en-IN')}
                        </option>
                      );
                    })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks (optional)</label>
                <textarea
                  value={partyMergeModal.remarks}
                  onChange={(e) => setPartyMergeModal(prev => ({ ...prev, remarks: e.target.value }))}
                  rows={2}
                  placeholder="Reason for merge"
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setPartyMergeModal(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handlePartyMergeSave}
                disabled={partyMergeSaving}
                className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
              >
                {partyMergeSaving ? 'Merging…' : 'Merge & Delete Source'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Party vs Invoice Comparison Modal */}
      {showPartyComparison && partyComparisonData && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={() => setShowPartyComparison(false)}>
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 rounded-t-lg">
              <div>
                <h2 className="text-sm font-bold text-white">Invoice Report vs Party Ledger — All-Time Comparison</h2>
                <p className="text-xs text-indigo-200 mt-0.5">
                  {partyComparisonData.summary.totalParties} parties &nbsp;·&nbsp;
                  <span className="text-green-300">{partyComparisonData.summary.matchCount} match</span>
                  &nbsp;·&nbsp;
                  <span className="text-red-300">{partyComparisonData.summary.mismatchCount} mismatch</span>
                </p>
              </div>
              <button onClick={() => setShowPartyComparison(false)} className="text-white/80 hover:text-white text-lg font-bold leading-none">✕</button>
            </div>

            {/* Legend */}
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex gap-6 text-xs text-slate-600">
              <span><span className="font-bold text-slate-700">Ledger:</span> given/received/outstanding from ALL CreditLedger entries</span>
              <span><span className="font-bold text-slate-700">Invoice:</span> given/received/balance from invoice-linked entries only</span>
              <span className="text-amber-600 font-bold">⚠ Diff = advance payments or entries without invoice numbers</span>
            </div>

            {/* Table */}
            <div className="overflow-auto flex-1">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600">Party</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600">Type</th>
                    <th className="px-3 py-2 text-right font-semibold text-slate-600">Ledger Given</th>
                    <th className="px-3 py-2 text-right font-semibold text-slate-600">Inv Given</th>
                    <th className="px-3 py-2 text-right font-semibold text-amber-700">Given Diff</th>
                    <th className="px-3 py-2 text-right font-semibold text-slate-600">Ledger Rcvd</th>
                    <th className="px-3 py-2 text-right font-semibold text-slate-600">Inv Rcvd</th>
                    <th className="px-3 py-2 text-right font-semibold text-amber-700">Rcvd Diff</th>
                    <th className="px-3 py-2 text-right font-semibold text-slate-600">Outstanding</th>
                    <th className="px-3 py-2 text-center font-semibold text-slate-600">Match</th>
                  </tr>
                </thead>
                <tbody>
                  {partyComparisonData.parties.map((p, idx) => (
                    <tr key={idx} className={`border-b border-slate-100 ${!p.match ? 'bg-red-50' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                      <td className="px-3 py-1.5 font-semibold text-slate-700">{p.customerName}</td>
                      <td className="px-3 py-1.5 text-slate-500">{p.customerType}</td>
                      <td className="px-3 py-1.5 text-right text-slate-700">₹{(p.ledger.given || 0).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-1.5 text-right text-slate-500">₹{(p.invoice.given || 0).toLocaleString('en-IN')}</td>
                      <td className={`px-3 py-1.5 text-right font-bold ${Math.abs(p.givenDiff) > 1 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {Math.abs(p.givenDiff) > 0.01 ? (p.givenDiff > 0 ? '+' : '') + p.givenDiff.toLocaleString('en-IN') : '–'}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-700">₹{(p.ledger.received || 0).toLocaleString('en-IN')}</td>
                      <td className="px-3 py-1.5 text-right text-slate-500">₹{(p.invoice.received || 0).toLocaleString('en-IN')}</td>
                      <td className={`px-3 py-1.5 text-right font-bold ${Math.abs(p.receivedDiff) > 1 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {Math.abs(p.receivedDiff) > 0.01 ? (p.receivedDiff > 0 ? '+' : '') + p.receivedDiff.toLocaleString('en-IN') : '–'}
                      </td>
                      <td className={`px-3 py-1.5 text-right font-bold ${p.ledger.outstanding > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        ₹{(p.ledger.outstanding || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        {p.match ? <span className="text-emerald-600 font-bold">✓</span> : <span className="text-red-600 font-bold">⚠</span>}
                      </td>
                    </tr>
                  ))}
                  {partyComparisonData.parties.length === 0 && (
                    <tr><td colSpan={10} className="px-4 py-6 text-center text-slate-400">No credit data found</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer summary */}
            <div className="px-4 py-2 border-t border-slate-200 bg-slate-50 flex justify-between items-center text-xs">
              <span className="text-slate-500">
                Note: "Diff" &gt; 0 means advance/unlinked payments. These reduce real outstanding but don't appear in invoice report.
              </span>
              <button onClick={() => setShowPartyComparison(false)} className="px-3 py-1.5 text-xs font-bold bg-slate-700 text-white rounded-lg hover:bg-slate-800">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Ledger Modal */}
      {showInvoiceLedgerModal && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onWheel={(e) => e.stopPropagation()}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 border-b-2 border-indigo-700 px-4 py-3 flex justify-between items-center rounded-t-lg">
              <div>
                <h2 className="text-lg font-bold text-white">
                  📄 Invoice Ledger: {selectedInvoiceLedger?.invoiceNumber || 'Loading...'}
                </h2>
                {selectedInvoiceLedger && (
                  <p className="text-xs text-indigo-100 mt-0.5">
                    {selectedInvoiceLedger.customerName} • {selectedInvoiceLedger.customerType} • 
                    {selectedInvoiceLedger.salesmanName && ` Salesman: ${selectedInvoiceLedger.salesmanName}`}
                    {selectedInvoiceLedger.managerName && ` • MGR: ${selectedInvoiceLedger.managerName}`}
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  setShowInvoiceLedgerModal(false);
                  setSelectedInvoiceLedger(null);
                }}
                className="text-2xl text-indigo-200 hover:text-white font-bold"
              >
                ×
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4 overflow-y-auto flex-1">
              {loadingInvoiceLedger ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full"></div>
                  <span className="ml-3 text-slate-500">Loading invoice ledger...</span>
                </div>
              ) : selectedInvoiceLedger ? (
                <>
                  {/* Invoice Summary Cards */}
                  <div className="grid grid-cols-4 gap-3 mb-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="text-[10px] font-bold text-slate-500 mb-0.5">INVOICE AMOUNT</div>
                      <div className="text-lg font-bold text-black">
                        ₹{(selectedInvoiceLedger.totalAmount || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="bg-green-50 border-2 border-green-600 p-3">
                      <div className="text-[10px] font-bold text-green-700 mb-0.5">PAID AMOUNT</div>
                      <div className="text-lg font-bold text-green-700">
                        ₹{(selectedInvoiceLedger.paidAmount || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className={`p-3 border-2 ${selectedInvoiceLedger.remainingBalance > 0 ? 'bg-red-50 border-red-600' : 'bg-slate-50 border-slate-300'}`}>
                      <div className={`text-[10px] font-bold mb-0.5 ${selectedInvoiceLedger.remainingBalance > 0 ? 'text-red-700' : 'text-slate-500'}`}>
                        BALANCE
                      </div>
                      <div className={`text-lg font-bold ${selectedInvoiceLedger.remainingBalance > 0 ? 'text-red-700' : 'text-slate-500'}`}>
                        ₹{(selectedInvoiceLedger.remainingBalance || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="bg-white border-2 border-slate-300 p-3">
                      <div className="text-[10px] font-bold text-slate-500 mb-0.5">STATUS</div>
                      <div className={`text-lg font-bold ${selectedInvoiceLedger.remainingBalance === 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {selectedInvoiceLedger.remainingBalance === 0 ? '✓ FULLY PAID' : '⏳ OUTSTANDING'}
                      </div>
                    </div>
                  </div>

                  {/* Invoice Date Info */}
                  {selectedInvoiceLedger.invoiceDate && (
                    <div className="mb-4 text-xs text-slate-500 bg-slate-50 p-2 border border-slate-200">
                      <span className="font-bold">Invoice Date:</span> {new Date(selectedInvoiceLedger.invoiceDate).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                  )}

                  {/* Payment History / Transactions */}
                  <div className="border border-slate-200 rounded-lg">
                    <div className="bg-gradient-to-r from-slate-50 to-slate-100 px-3 py-2 border-b border-slate-200">
                      <h3 className="font-bold text-sm text-black">📋 Payment History ({selectedInvoiceLedger.transactions?.length || 0} transactions)</h3>
                    </div>
                    
                    {(!selectedInvoiceLedger.transactions || selectedInvoiceLedger.transactions.length === 0) ? (
                      <div className="p-6 text-center text-slate-500 text-sm">
                        No payment transactions found for this invoice
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
                        <table className="w-full">
                          <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 sticky top-0">
                            <tr>
                              <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                              <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                              <th className="px-3 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount</th>
                              <th className="px-3 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Mode</th>
                              <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Source</th>
                              <th className="px-3 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Remarks</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedInvoiceLedger.transactions.map((txn, idx) => {
                              // Use transactionDate if available (for ICICI/UNION bank payments), otherwise use date or createdAt
                              const displayDate = txn.transactionDate || txn.date || txn.createdAt;
                              const isBankPayment = txn.paymentMode === 'ICICI' || txn.paymentMode === 'UNION';
                              
                              return (
                              <tr key={idx} className={`border-t border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                                <td className="px-3 py-2 text-xs text-slate-600">
                                  {displayDate ? new Date(displayDate).toLocaleDateString('en-IN') : '-'}
                                  {isBankPayment && txn.transactionDate && (
                                    <span className="text-[10px] text-blue-600 block">🏦 {txn.paymentMode}</span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-xs">
                                  <span className={`px-2 py-0.5 font-bold ${
                                    txn.transactionType === 'CREDIT_GIVEN' ? 'bg-blue-100 text-blue-800' :
                                    txn.transactionType === 'CREDIT_RECEIVED' ? 'bg-green-100 text-green-800' :
                                    txn.transactionType === 'CHEQUE_BOUNCE' ? 'bg-red-100 text-red-800' :
                                    txn.transactionType === 'BILL_CANCELLED' ? 'bg-orange-100 text-orange-800' :
                                    'bg-slate-100 text-slate-800'
                                  }`}>
                                    {txn.transactionType === 'CREDIT_GIVEN' ? '📤 Credit Given' :
                                     txn.transactionType === 'CREDIT_RECEIVED' ? '📥 Received' :
                                     txn.transactionType === 'ADVANCE_APPLIED' ? '↓ Advance Used' :
                                     txn.transactionType === 'CHEQUE_BOUNCE' ? '❌ Bounce' :
                                     txn.transactionType === 'BILL_CANCELLED' ? '🚫 Bill Cancelled' :
                                     txn.transactionType || txn.type || '-'}
                                  </span>
                                </td>
                                <td className={`px-3 py-2 text-xs text-right font-bold ${
                                  txn.transactionType === 'CREDIT_GIVEN' ? 'text-blue-700' :
                                  txn.transactionType === 'CREDIT_RECEIVED' ? 'text-green-700' :
                                  txn.transactionType === 'ADVANCE_APPLIED' ? 'text-purple-700' :
                                  txn.transactionType === 'CHEQUE_BOUNCE' ? 'text-red-700' :
                                  txn.transactionType === 'BILL_CANCELLED' ? 'text-orange-700' :
                                  'text-slate-600'
                                }`}>
                                  {txn.transactionType === 'CREDIT_RECEIVED' ? '+' : 
                                   txn.transactionType === 'ADVANCE_APPLIED' ? '+' :
                                   txn.transactionType === 'BILL_CANCELLED' ? '+' :
                                   txn.transactionType === 'CHEQUE_BOUNCE' ? '-' : ''}
                                  ₹{Math.abs(txn.amount || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="px-3 py-2 text-xs text-center">
                                  <span className="px-2 py-0.5 bg-slate-100 text-slate-600 font-medium">
                                    {txn.paymentMode || '-'}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-xs text-slate-500">{txn.source || '-'}</td>
                                <td className="px-3 py-2 text-xs text-slate-500">{txn.remarks || txn.description || '-'}</td>
                              </tr>
                            );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  No invoice data available
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t-2 border-slate-200 px-4 py-3 bg-slate-50 flex justify-end">
              <button
                onClick={() => {
                  setShowInvoiceLedgerModal(false);
                  setSelectedInvoiceLedger(null);
                }}
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 border border-slate-200 rounded-lg shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreditManagement;
