import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { toast } from 'react-toastify';
import { getCustomerLedger, getOutstandingInvoices, getPaidInvoices, getCustomerOutstandingInvoices, allocatePaymentToInvoices, getDayWiseInvoiceReport, getInvoiceDetails, getAllLedgerEntries, downloadAllLedgerPDF } from '../services/creditLedgerService';

const CreditManagement = () => {
  const navigate = useNavigate();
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
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  
  // NEW: Main Tab state - 'allLedger', 'invoices', or 'parties' (Invoice Report is default)
  const [mainTab, setMainTab] = useState('invoices');
  
  // NEW: Invoice Report state
  const [invoiceReportData, setInvoiceReportData] = useState(null);
  const [invoiceReportLoading, setInvoiceReportLoading] = useState(false);
  const [invoiceFilters, setInvoiceFilters] = useState({
    startDate: '',
    endDate: '',
    partyType: '',
    search: '',
    managerSearch: '', // MGR search filter
    paymentStatus: '' // 'outstanding' | 'paid' | '' (all)
  });
  const [invoiceViewMode, setInvoiceViewMode] = useState('all'); // 'all' | 'daywise'
  
  // NEW: All Ledger Tab state
  const [allLedgerEntries, setAllLedgerEntries] = useState([]);
  const [allLedgerLoading, setAllLedgerLoading] = useState(false);
  const [allLedgerPagination, setAllLedgerPagination] = useState({ page: 1, limit: 100, total: 0, pages: 0 });
  const [allLedgerFilters, setAllLedgerFilters] = useState({
    startDate: '',
    endDate: '',
    transactionType: '',
    paymentMode: '',
    customerType: '',
    search: '',
    bankPaymentStartDate: '',
    bankPaymentEndDate: ''
  });
  
  // PRELOAD STATE: Track if tabs are preloaded for instant switching
  const [preloadStatus, setPreloadStatus] = useState({
    allLedger: false,
    invoices: false,
    parties: false
  });
  
  // NEW: Invoice Ledger Modal state
  const [showInvoiceLedgerModal, setShowInvoiceLedgerModal] = useState(false);
  const [selectedInvoiceLedger, setSelectedInvoiceLedger] = useState(null);
  const [loadingInvoiceLedger, setLoadingInvoiceLedger] = useState(false);
  
  // NEW: Ledger state
  const [customerLedger, setCustomerLedger] = useState(null);
  const [outstandingInvoices, setOutstandingInvoices] = useState([]);
  const [paidInvoices, setPaidInvoices] = useState([]);
  const [ledgerView, setLedgerView] = useState('transactions'); // 'transactions' | 'outstanding' | 'paid'
  const [loadingLedger, setLoadingLedger] = useState(false);
  
  // NEW: Payment allocation state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [chequeDetails, setChequeDetails] = useState({ chequeNumber: '', chequeDate: '', bankName: '' });
  const [invoiceAllocations, setInvoiceAllocations] = useState([]);
  const [pendingInvoices, setPendingInvoices] = useState([]);
  const [loadingPendingInvoices, setLoadingPendingInvoices] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  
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
  const BANK_PASSWORD = 'xx';  // Simple password check
  
  // Bank payment date state (for ICICI/UNION - allows recording payment with specific date)
  const [bankPaymentDate, setBankPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  
  // Denomination field configuration - notes only
  const DENOMINATION_FIELDS = [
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

  // Re-fetch party-wise data when filters change (only if already visible or preloaded)
  useEffect(() => {
    if (mainTab === 'parties' || preloadStatus.parties) {
      fetchCreditRecords();
    }
  }, [filters]);

  const fetchCreditRecords = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      
      if (filters.partyType) params.append('partyType', filters.partyType);
      if (filters.creditStatus) params.append('creditStatus', filters.creditStatus);
      if (filters.search) params.append('search', filters.search);

      console.log('[Fetch] Credit records with params:', params.toString());
      const response = await api.get(`/credit-management?${params}`);
      console.log('[Fetch] Credit records response:', response.data);

      if (response.data.success) {
        console.log('[OK] Setting credit records:', response.data.data);
        setCreditRecords(response.data.data || []);
      } else {
        console.log('[WARN] Response not successful:', response.data);
      }
    } catch (error) {
      console.error('[ERR] Error fetching credit records:', error);
      toast.error('Failed to load credit records');
    } finally {
      setLoading(false);
    }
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
      case 'Active': return 'bg-gray-100 text-black';
      case 'Overdue': return 'bg-white text-gray-700 border border-gray-400';
      case 'Blocked': return 'bg-gray-900 text-white';
      case 'Cleared': return 'bg-gray-50 text-gray-700';
      default: return 'bg-gray-50 text-gray-700';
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

  // NEW: Fetch Invoice Report
  const fetchInvoiceReport = async () => {
    try {
      setInvoiceReportLoading(true);
      console.log('[InvoiceReport] Fetching with filters:', invoiceFilters);
      
      const result = await getDayWiseInvoiceReport(invoiceFilters);
      console.log('[InvoiceReport] Result:', result);
      
      if (result.success) {
        setInvoiceReportData(result.data);
      }
    } catch (error) {
      console.error('[InvoiceReport] Error:', error);
      toast.error('Failed to load invoice report');
    } finally {
      setInvoiceReportLoading(false);
    }
  };

  // NEW: Fetch All Ledger Entries
  const fetchAllLedgerEntries = async (page = 1) => {
    try {
      setAllLedgerLoading(true);
      console.log('[AllLedger] Fetching with filters:', allLedgerFilters, 'page:', page);
      
      const result = await getAllLedgerEntries({
        ...allLedgerFilters,
        page,
        limit: 100
      });
      console.log('[AllLedger] Result:', result);
      
      if (result.success) {
        setAllLedgerEntries(result.data.entries || []);
        setAllLedgerPagination(result.data.pagination || { page: 1, limit: 100, total: 0, pages: 0 });
      }
    } catch (error) {
      console.error('[AllLedger] Error:', error);
      toast.error('Failed to load ledger entries');
    } finally {
      setAllLedgerLoading(false);
    }
  };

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

  // BACKGROUND PRELOAD: Load ALL tabs data on component mount (non-blocking, parallel)
  // This ensures instant tab switching with no latency
  useEffect(() => {
    console.log('[Preload] Starting background preload of all tabs...');
    
    // Load all three tabs in parallel for instant switching
    const preloadAllTabs = async () => {
      // Parallel fetch for maximum speed
      const promises = [
        // All Ledger (default tab)
        fetchAllLedgerEntries(1).then(() => {
          setPreloadStatus(prev => ({ ...prev, allLedger: true }));
          console.log('[Preload] ✅ All Ledger ready');
        }),
        // Invoice Report
        fetchInvoiceReport().then(() => {
          setPreloadStatus(prev => ({ ...prev, invoices: true }));
          console.log('[Preload] ✅ Invoice Report ready');
        }),
        // Party-wise Credit (fetchCreditRecords)
        fetchCreditRecords().then(() => {
          setPreloadStatus(prev => ({ ...prev, parties: true }));
          console.log('[Preload] ✅ Party-wise Credit ready');
        })
      ];
      
      await Promise.allSettled(promises);
      console.log('[Preload] All tabs preloaded and ready for instant switching!');
    };
    
    preloadAllTabs();
    fetchSummary(); // Also load summary
  }, []); // Only on mount

  // Load all ledger when filters change (but don't block if already visible)
  useEffect(() => {
    if (mainTab === 'allLedger' || preloadStatus.allLedger) {
      fetchAllLedgerEntries(1);
    }
  }, [allLedgerFilters]);

  // Fetch invoice report when filters change
  useEffect(() => {
    if (mainTab === 'invoices' || preloadStatus.invoices) {
      fetchInvoiceReport();
    }
  }, [invoiceFilters]);

  // NEW: Load customer ledger
  const loadCustomerLedger = async (customerId, customerType) => {
    try {
      setLoadingLedger(true);
      console.log('[Ledger] Loading for customer:', customerId, customerType);
      
      // Validate customerId
      if (!customerId) {
        console.error('[Ledger] No customerId provided');
        toast.error('Invalid customer ID');
        return;
      }
      
      const result = await getCustomerLedger(customerId);
      console.log('[Ledger] Result:', result);
      
      if (result.success) {
        setCustomerLedger(result.data);
      }
      
      // Load outstanding invoices
      const invoicesResult = await getOutstandingInvoices({ customerId, customerType });
      console.log('[Outstanding Invoices] Result:', invoicesResult);
      
      if (invoicesResult.success) {
        setOutstandingInvoices(invoicesResult.data || []);
      }
      
      // Load paid invoices
      const paidResult = await getPaidInvoices({ customerId, customerType });
      console.log('[Paid Invoices] Result:', paidResult);
      
      if (paidResult.success) {
        setPaidInvoices(paidResult.data || []);
      }
    } catch (error) {
      console.error('[Ledger] Error:', error);
      console.error('[Ledger] Error details:', error.response?.data);
      console.error('[Ledger] Error status:', error.response?.status);
      console.error('[Ledger] Error URL:', error.config?.url);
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

  // NEW: Open payment allocation modal
  const handleReceivePayment = async (record) => {
    console.log('[handleReceivePayment] Opening payment modal for:', record);
    const customerId = typeof record.partyId === 'object' ? record.partyId._id : record.partyId;
    
    setSelectedRecord(record);
    setPaymentMode('CASH');
    setPaymentAmount('');
    setChequeDetails({ chequeNumber: '', chequeDate: '', bankName: '' });
    setInvoiceAllocations([]);
    // Reset denominations
    setDenominations({
      note2000: 0, note500: 0, note200: 0, note100: 0, note50: 0,
      note20: 0, note10: 0, coin10: 0, coin5: 0, coin2: 0, coin1: 0
    });
    // Reset bank payment date to today
    setBankPaymentDate(new Date().toISOString().split('T')[0]);
    setBankPassword('');
    setShowPaymentModal(true);
    
    // Load pending invoices for this customer
    try {
      setLoadingPendingInvoices(true);
      const result = await getCustomerOutstandingInvoices(customerId, record.partyType);
      console.log('[Pending Invoices] Result:', result);
      
      if (result.success) {
        setPendingInvoices(result.data?.invoices || []);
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
      if (existing) {
        if (!amount || parseFloat(amount) === 0) {
          return prev.filter(a => a.invoiceNumber !== invoiceNumber);
        }
        return prev.map(a => a.invoiceNumber === invoiceNumber ? { ...a, amount: parseFloat(amount) } : a);
      } else if (amount && parseFloat(amount) > 0) {
        return [...prev, { invoiceNumber, amount: parseFloat(amount) }];
      }
      return prev;
    });
  };

  // NEW: Calculate total allocated
  const totalAllocated = invoiceAllocations.reduce((sum, a) => sum + (parseFloat(a.amount) || 0), 0);

  // NEW: Process payment
  const handleProcessPayment = async () => {
    try {
      const customerId = typeof selectedRecord.partyId === 'object' ? selectedRecord.partyId._id : selectedRecord.partyId;
      const amount = parseFloat(paymentAmount);
      
      if (!amount || amount <= 0) {
        toast.error('Please enter a valid payment amount');
        return;
      }
      
      if (invoiceAllocations.length === 0) {
        toast.error('Please allocate payment to at least one invoice');
        return;
      }
      
      if (Math.abs(totalAllocated - amount) > 0.01) {
        toast.error(`Total allocated (₹${totalAllocated}) must equal payment amount (₹${amount})`);
        return;
      }
      
      if (paymentMode === 'CHEQUE') {
        if (!chequeDetails.chequeNumber || !chequeDetails.bankName) {
          toast.error('Please fill in cheque details');
          return;
        }
      }
      
      // Validate denominations for ALL cash payments
      if (paymentMode === 'CASH') {
        if (denominationTotal !== amount) {
          toast.error(`Denomination total (₹${denominationTotal}) must equal payment amount (₹${amount})`);
          return;
        }
      }
      
      // Validate password for bank payments (ICICI/Union)
      if (paymentMode === 'ICICI' || paymentMode === 'UNION') {
        if (bankPassword !== BANK_PASSWORD) {
          toast.error('Invalid password for bank payment');
          return;
        }
      }
      
      setProcessingPayment(true);
      
      // Get invoice numbers for description
      const invoiceNumbers = invoiceAllocations.map(a => a.invoiceNumber).join(', ');
      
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
      }
      
      const paymentData = {
        customerId,
        customerName: selectedRecord.partyName,
        customerType: selectedRecord.partyType,
        paymentMode,
        totalAmount: amount,
        allocations: invoiceAllocations,
        chequeDetails: paymentMode === 'CHEQUE' ? chequeDetails : null,
        // Include denominations for ALL cash payments
        denominations: paymentMode === 'CASH' ? {
          note500: denominations.note500 || 0,
          note200: denominations.note200 || 0,
          note100: denominations.note100 || 0,
          note50: denominations.note50 || 0,
          note20: denominations.note20 || 0,
          note10: denominations.note10 || 0,
          totalCoins: denominations.totalCoins || 0
        } : null,
        // Include payment date for ICICI/UNION bank payments
        paymentDate: (paymentMode === 'ICICI' || paymentMode === 'UNION') ? bankPaymentDate : null,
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
      }
    } catch (error) {
      console.error('[Process Payment] Error:', error);
      toast.error(error.response?.data?.message || error.message || 'Failed to process payment');
    } finally {
      setProcessingPayment(false);
    }
  };

  return (
    <div className="min-h-screen bg-white p-2">
      {/* Header - Spreadsheet Style */}
      <div className="flex justify-between items-center mb-2 pb-1 border-b-2 border-gray-200">
        <h1 className="text-sm font-bold text-black uppercase tracking-wide">
          CREDIT MANAGEMENT
        </h1>
        <div className="text-[10px] text-gray-600 bg-gray-100 px-2 py-0.5 border border-gray-300 rounded">
          {new Date().toLocaleDateString('en-IN')}
        </div>
      </div>

      {/* Main Tabs - Spreadsheet Style (Order: Invoice Report > Party-wise Credit > All Parties Ledger) */}
      <div className="flex gap-0 mb-2 border-b-2 border-gray-200">
        <button
          onClick={() => setMainTab('invoices')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-gray-200 -mb-[2px] ${
            mainTab === 'invoices'
              ? 'bg-white text-black border-b-2 border-b-white'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          📊 Invoice Report
        </button>
        <button
          onClick={() => setMainTab('parties')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-gray-200 -mb-[2px] ${
            mainTab === 'parties'
              ? 'bg-white text-black border-b-2 border-b-white'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          👥 Party-wise Ledger
        </button>
        <button
          onClick={() => setMainTab('allLedger')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-gray-200 -mb-[2px] ${
            mainTab === 'allLedger'
              ? 'bg-white text-black border-b-2 border-b-white'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          📋 All Parties Ledger
        </button>
      </div>

      {/* Invoice Report Tab Content */}
      {mainTab === 'invoices' && (
        <div className="mb-2">
          {/* Invoice Report Filters - Spreadsheet Style */}
          <div className="bg-gray-100 border border-gray-200 rounded-lg p-2 mb-2">
            <div className="grid grid-cols-8 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Start Date</label>
                <input
                  type="date"
                  value={invoiceFilters.startDate}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, startDate: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">End Date</label>
                <input
                  type="date"
                  value={invoiceFilters.endDate}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, endDate: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Party Type</label>
                <select
                  value={invoiceFilters.partyType}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, partyType: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                >
                  <option value="">All Types</option>
                  <option value="Retailer">Retailer</option>
                  <option value="Wholesaler">Wholesaler</option>
                  <option value="Counter Sale">Counter Sale</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Search</label>
                <input
                  type="text"
                  value={invoiceFilters.search}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, search: e.target.value })}
                  placeholder="Customer/Invoice..."
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">MGR Name</label>
                <input
                  type="text"
                  value={invoiceFilters.managerSearch}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, managerSearch: e.target.value })}
                  placeholder="Manager name..."
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Payment Status</label>
                <select
                  value={invoiceFilters.paymentStatus}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, paymentStatus: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                >
                  <option value="">All Invoices</option>
                  <option value="outstanding">Outstanding Only</option>
                  <option value="paid">Fully Paid Only</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">View</label>
                <select
                  value={invoiceViewMode}
                  onChange={(e) => setInvoiceViewMode(e.target.value)}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                >
                  <option value="all">All Invoices</option>
                  <option value="daywise">Day-wise Summary</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">&nbsp;</label>
                <button
                  onClick={() => setInvoiceFilters({ startDate: '', endDate: '', partyType: '', search: '', managerSearch: '', paymentStatus: '' })}
                  className="w-full px-2 py-1 bg-white border border-gray-200 rounded-lg text-[11px] font-bold text-black hover:bg-gray-100"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          {/* Invoice Summary - Spreadsheet Style */}
          {invoiceReportData?.summary && (
            <div className="grid grid-cols-5 gap-0 mb-2 border border-gray-200 rounded-lg">
              <div className="bg-white p-2 border-r border-gray-200">
                <div className="text-[10px] text-gray-600 font-bold">Invoice Amount</div>
                <div className="text-sm font-bold text-black">₹{(invoiceReportData.summary.totalInvoiceAmount || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white p-2 border-r border-gray-200">
                <div className="text-[10px] text-gray-600 font-bold">Credit Received</div>
                <div className="text-sm font-bold text-black">₹{(invoiceReportData.summary.totalCreditReceived || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-gray-100 p-2 border-r border-gray-200">
                <div className="text-[10px] text-black font-bold">Balance Amount</div>
                <div className="text-sm font-bold text-black">₹{(invoiceReportData.summary.totalBalance || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white p-2 border-r border-gray-200">
                <div className="text-[10px] text-gray-600 font-bold">Total Invoices</div>
                <div className="text-sm font-bold text-black">{invoiceReportData.summary.totalInvoices || 0}</div>
              </div>
              <div className="bg-white p-2">
                <div className="text-[10px] text-gray-600 font-bold">Days</div>
                <div className="text-sm font-bold text-black">{invoiceReportData.summary.totalDays || 0}</div>
              </div>
            </div>
          )}

          {/* Invoice Table */}
          <div className="border border-gray-300 overflow-hidden">
            {invoiceReportLoading ? (
              <div className="p-8 text-center bg-gray-50">
                <div className="animate-spin h-12 w-12 border-4 border-gray-200 border-t-gray-900 rounded-full mx-auto"></div>
                <p className="mt-4 text-gray-600 text-xs">Loading invoice report...</p>
              </div>
            ) : invoiceViewMode === 'daywise' ? (
              /* Day-wise View */
              <div className="max-h-[60vh] overflow-y-auto">
                {invoiceReportData?.dayWiseReport?.length === 0 ? (
                  <div className="p-8 text-center bg-gray-50">
                    <p className="text-gray-600 text-sm">No invoice data found</p>
                  </div>
                ) : (
                  invoiceReportData?.dayWiseReport?.map((day, dayIndex) => (
                    <div key={day.date} className="border-b border-gray-200 last:border-b-0">
                      {/* Day Header */}
                      <div className="bg-gray-100 border-b border-gray-300 px-3 py-2 flex justify-between items-center">
                        <span className="text-sm font-bold text-black">
                          📅 {new Date(day.date).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                        <div className="flex gap-4 text-xs">
                          <span className="text-gray-700">Invoice: <strong>₹{day.totalInvoiceAmount.toLocaleString('en-IN')}</strong></span>
                          <span className="text-black">Received: <strong>₹{day.totalCreditReceived.toLocaleString('en-IN')}</strong></span>
                          <span className="text-gray-600">Balance: <strong>₹{day.totalBalance.toLocaleString('en-IN')}</strong></span>
                          <span className="text-gray-600">({day.invoices.length} invoices)</span>
                        </div>
                      </div>
                      {/* Day Invoices */}
                      <table className="w-full">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-2 py-1 text-left text-xs font-bold text-gray-600">Invoice #</th>
                            <th className="px-2 py-1 text-left text-xs font-bold text-gray-600">Customer</th>
                            <th className="px-2 py-1 text-right text-xs font-bold text-gray-600">Invoice Amt</th>
                            <th className="px-2 py-1 text-right text-xs font-bold text-gray-600">Received</th>
                            <th className="px-2 py-1 text-center text-xs font-bold text-gray-600">Received Date</th>
                            <th className="px-2 py-1 text-right text-xs font-bold text-gray-600">Balance</th>
                            <th className="px-2 py-1 text-center text-xs font-bold text-gray-600">Status</th>
                            <th className="px-2 py-1 text-center text-xs font-bold text-gray-600">Salesman</th>
                            <th className="px-2 py-1 text-center text-xs font-bold text-gray-600">MGR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {day.invoices
                            .filter(inv => {
                              // Filter by payment status
                              const invoiceAmt = parseFloat(inv.invoiceAmount) || 0;
                              const receivedAmt = parseFloat(inv.creditReceivedAmount) || 0;
                              const isPaid = receivedAmt >= invoiceAmt - 0.01;
                              
                              if (invoiceFilters.paymentStatus === 'outstanding') {
                                return !isPaid;
                              } else if (invoiceFilters.paymentStatus === 'paid') {
                                return isPaid;
                              }
                              return true;
                            })
                            .map((inv, idx) => (
                            <tr 
                              key={inv.invoiceNumber} 
                              className={`hover:bg-yellow-50 cursor-pointer ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}
                              onClick={() => handleOpenInvoiceLedger({...inv, date: day.date})}
                              title="Click to view invoice ledger"
                            >
                              <td className="px-2 py-1.5 text-xs font-mono text-blue-600 underline">{inv.invoiceNumber}</td>
                              <td className="px-2 py-1.5 text-xs font-medium">{inv.customerName}</td>
                              <td className="px-2 py-1.5 text-xs text-right text-gray-700 font-bold">₹{inv.invoiceAmount.toLocaleString('en-IN')}</td>
                              <td className="px-2 py-1.5 text-xs text-right text-black font-bold">₹{inv.creditReceivedAmount.toLocaleString('en-IN')}</td>
                              <td className="px-2 py-1.5 text-xs text-center text-gray-600">
                                {inv.creditReceivedDate ? new Date(inv.creditReceivedDate).toLocaleDateString('en-IN') : '-'}
                              </td>
                              <td className="px-2 py-1.5 text-xs text-right font-bold text-gray-600">₹{inv.balanceAmount.toLocaleString('en-IN')}</td>
                              <td className="px-2 py-1.5 text-center">
                                {(parseFloat(inv.creditReceivedAmount) || 0) >= (parseFloat(inv.invoiceAmount) || 0) - 0.01 ? (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-green-100 text-green-800">PAID</span>
                                ) : (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-100 text-red-800">DUE</span>
                                )}
                              </td>
                              <td className="px-2 py-1.5 text-xs text-center text-gray-700">{inv.salesmanName}</td>
                              <td className="px-2 py-1.5 text-xs text-center text-gray-700">{inv.managerName || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))
                )}
              </div>
            ) : (
              /* All Invoices View */
              <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
                <table className="w-full">
                  <thead className="bg-gray-100 border-b border-gray-300 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Date</th>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Invoice #</th>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Customer Name</th>
                      <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Invoice Amt</th>
                      <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Credit Received</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Received Date</th>
                      <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Balance</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Status</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Salesman</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">MGR</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceReportData?.invoices?.length === 0 ? (
                      <tr>
                        <td colSpan="11" className="px-3 py-8 text-center text-gray-600 text-sm">
                          No invoices found
                        </td>
                      </tr>
                    ) : (
                      invoiceReportData?.invoices
                        ?.filter(inv => {
                          // Filter by payment status
                          // Compare received amount with invoice amount for accurate status
                          const invoiceAmt = parseFloat(inv.invoiceAmount) || 0;
                          const receivedAmt = parseFloat(inv.creditReceivedAmount) || 0;
                          const isPaid = receivedAmt >= invoiceAmt - 0.01; // Allow small tolerance
                          
                          if (invoiceFilters.paymentStatus === 'outstanding') {
                            return !isPaid;
                          } else if (invoiceFilters.paymentStatus === 'paid') {
                            return isPaid;
                          }
                          return true; // 'all' - show all
                        })
                        .map((inv, idx) => (
                        <tr 
                          key={inv.invoiceNumber} 
                          className={`border-b border-gray-200 hover:bg-yellow-50 cursor-pointer ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}
                          onClick={() => handleOpenInvoiceLedger(inv)}
                          title="Click to view invoice ledger"
                        >
                          <td className="px-3 py-2 text-xs text-gray-700">
                            {new Date(inv.date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-3 py-2 text-xs font-mono font-bold text-blue-600 underline">{inv.invoiceNumber}</td>
                          <td className="px-3 py-2 text-xs font-medium text-gray-900">{inv.customerName}</td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-gray-700">₹{inv.invoiceAmount.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-black">₹{inv.creditReceivedAmount.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-xs text-center text-gray-600">
                            {inv.creditReceivedDate ? new Date(inv.creditReceivedDate).toLocaleDateString('en-IN') : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-gray-600">₹{inv.balanceAmount.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-center">
                            {(parseFloat(inv.creditReceivedAmount) || 0) >= (parseFloat(inv.invoiceAmount) || 0) - 0.01 ? (
                              <span className="px-2 py-0.5 text-xs font-bold bg-green-100 text-green-800 border border-green-300">PAID</span>
                            ) : (
                              <span className="px-2 py-0.5 text-xs font-bold bg-red-100 text-red-800 border border-red-300">DUE</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs text-center text-gray-700">{inv.salesmanName}</td>
                          <td className="px-3 py-2 text-xs text-center text-gray-700">{inv.managerName || '-'}</td>
                          <td className="px-3 py-2 text-center">
                            <span className={`px-2 py-0.5 text-xs font-bold ${
                              inv.customerType === 'Retailer' ? 'bg-gray-100 text-gray-800 border border-gray-300' : 'bg-gray-200 text-black border border-gray-300 rounded'
                            }`}>
                              {inv.customerType}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {/* Summary Row */}
                  {invoiceReportData?.invoices?.length > 0 && (
                    <tfoot className="bg-gray-200 border-t-2 border-gray-200 sticky bottom-0">
                      <tr>
                        <td colSpan="3" className="px-3 py-2 text-xs font-bold text-black">TOTAL</td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-black">₹{(invoiceReportData.summary?.totalInvoiceAmount || 0).toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-black">₹{(invoiceReportData.summary?.totalCreditReceived || 0).toLocaleString('en-IN')}</td>
                        <td></td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-black">₹{(invoiceReportData.summary?.totalBalance || 0).toLocaleString('en-IN')}</td>
                        <td colSpan="4"></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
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
        <div className="mb-3 flex justify-end">
          <button
            onClick={handleSyncParties}
            disabled={syncing}
            className="px-3 py-1.5 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 transition-colors flex items-center gap-1 border border-gray-300 rounded disabled:opacity-50"
          >
            {syncing ? 'SYNCING...' : 'SYNC ALL PARTIES'}
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
        <div className="bg-gray-100 border border-gray-300 rounded p-3">
          <div className="text-xs text-black font-bold mb-1">Total Outstanding</div>
          <div className="text-xl font-bold text-black">₹{(summary.totalOutstanding || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-gray-100 border border-gray-300 rounded p-3">
          <div className="text-xs text-black font-bold mb-1">Active</div>
          <div className="text-xl font-bold text-black">{summary.activeAccounts || 0}</div>
        </div>
        <div className="bg-white border border-gray-400 p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Overdue</div>
          <div className="text-xl font-bold text-gray-700">{summary.overdueAccounts || 0}</div>
        </div>
        <div className="bg-gray-50 border border-gray-300 p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Blocked</div>
          <div className="text-xl font-bold text-gray-900">{summary.blockedAccounts || 0}</div>
        </div>
        <div className="bg-white border border-gray-400 p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Credit Given</div>
          <div className="text-xl font-bold text-gray-700">₹{(summary.totalCreditGiven || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-gray-100 border border-gray-300 rounded p-3">
          <div className="text-xs text-black font-bold mb-1">Received</div>
          <div className="text-xl font-bold text-black">₹{(summary.totalPaymentReceived || 0).toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 border border-gray-300 p-3 mb-3">
        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Search</label>
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search..."
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Party Type</label>
            <select
              value={filters.partyType}
              onChange={(e) => setFilters({ ...filters, partyType: e.target.value })}
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            >
              <option value="">All Types</option>
              <option value="Retailer">Retailer</option>
              <option value="Wholesaler">Wholesaler</option>
              <option value="Counter Sale">Counter Sale</option>
            </select>
          </div>
          {/* <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
            <select
              value={filters.creditStatus}
              onChange={(e) => setFilters({ ...filters, creditStatus: e.target.value })}
              className="w-full border border-gray-400 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-gray-400"
            >
              <option value="">All Status</option>
              <option value="Active">Active</option>
              <option value="Overdue">Overdue</option>
              <option value="Blocked">Blocked</option>
              <option value="Cleared">Cleared</option>
            </select>
          </div> */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Action</label>
            <button
              onClick={() => setFilters({ partyType: '', creditStatus: '', search: '' })}
              className="w-full px-2 py-1.5 bg-gray-100 border border-gray-300 rounded text-xs font-bold text-gray-700 hover:bg-gray-200"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Credit Records Table */}
      <div className="border border-gray-300 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center bg-gray-50">
            <div className="animate-spin h-12 w-12 border-4 border-gray-200 border-t-gray-900 rounded-full mx-auto"></div>
            <p className="mt-4 text-gray-600 text-xs">Loading credit records...</p>
          </div>
        ) : creditRecords.length === 0 ? (
          <div className="p-8 text-center bg-gray-50">
            <p className="text-gray-600 text-xs mb-3">No credit records found</p>
            <button
              onClick={handleSyncParties}
              className="px-3 py-1.5 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 border border-gray-300 rounded"
            >
              Sync Parties to Create Records
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-100 border-b border-gray-300">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Party</th>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Type</th>
                  {/* <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Limit</th> */}
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Given</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Received</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Outstanding</th>
                  {/* <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Status</th> */}
                  {/* <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Past Due</th> */}
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {/* Sort by outstanding balance descending (highest first) */}
                {[...creditRecords].sort((a, b) => (b.outstandingBalance || 0) - (a.outstandingBalance || 0)).map((record) => (
                  <tr key={record._id} className="border-b border-gray-200 hover:bg-gray-100 transition-colors">
                    <td className="px-3 py-2">
                      <div>
                        <p className="text-xs font-bold text-gray-900">{record.partyName}</p>
                        <p className="text-xs text-gray-600">{record.partyCode}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 text-xs font-bold ${
                        record.partyType === 'Retailer' 
                          ? 'bg-gray-100 text-gray-800 border border-gray-300' 
                          : record.partyType === 'Counter Sale'
                            ? 'bg-orange-100 text-orange-800 border border-orange-300'
                            : 'bg-gray-200 text-black border border-gray-300 rounded'
                      }`}>
                        {record.partyType}
                      </span>
                    </td>
                    {/* <td className="px-3 py-2 text-xs text-right text-gray-700">₹{(record.creditLimit || 0).toLocaleString('en-IN')}</td> */}
                    <td className="px-3 py-2 text-xs font-bold text-right text-gray-700">₹{(record.totalCreditGiven || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-xs font-bold text-right text-black">₹{(record.totalPaymentReceived || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2">
                      <span className={`text-xs font-bold ${
                        record.outstandingBalance > 0 ? 'text-gray-700' : 'text-black'
                      }`}>
                        ₹{(record.outstandingBalance || 0).toLocaleString('en-IN')}
                      </span>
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
                      <div className="flex gap-1 justify-center">
                        <button
                          onClick={() => handleViewLedger(record)}
                          className="px-2 py-1 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 transition-colors border border-gray-300 rounded"
                        >
                          Ledger
                        </button>
                        {record.outstandingBalance > 0 && (
                          <button
                            onClick={() => handleReceivePayment(record)}
                            className="px-2 py-1 bg-gray-200 text-black text-xs font-bold hover:bg-gray-300 transition-colors border border-gray-300 rounded"
                          >
                            Receive ₹
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* All Parties Ledger Tab Content */}
      {mainTab === 'allLedger' && (
        <div className="mb-2">
          {/* Filters - Row 1 */}
          <div className="bg-gray-100 border border-gray-200 rounded-lg p-2 mb-2">
            <div className="grid grid-cols-8 gap-2 mb-2">
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Entry Start</label>
                <input
                  type="date"
                  value={allLedgerFilters.startDate}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, startDate: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Entry End</label>
                <input
                  type="date"
                  value={allLedgerFilters.endDate}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, endDate: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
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
                <label className="block text-[10px] font-bold text-black mb-0.5">Transaction Type</label>
                <select
                  value={allLedgerFilters.transactionType}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, transactionType: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400 bg-white"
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
                <label className="block text-[10px] font-bold text-black mb-0.5">Payment Mode</label>
                <select
                  value={allLedgerFilters.paymentMode}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, paymentMode: e.target.value })}
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400 bg-white"
                >
                  <option value="">All Modes</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="ICICI">ICICI Bank</option>
                  <option value="UNION">Union Bank</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Search</label>
                <input
                  type="text"
                  value={allLedgerFilters.search}
                  onChange={(e) => setAllLedgerFilters({ ...allLedgerFilters, search: e.target.value })}
                  placeholder="Name / Invoice"
                  className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
                />
              </div>
              <div className="flex items-end gap-1">
                <button
                  onClick={() => fetchAllLedgerEntries(1)}
                  className="px-3 py-1 bg-gray-900 text-white text-[11px] font-bold hover:bg-gray-800 border border-gray-300 rounded"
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
                      bankPaymentStartDate: '',
                      bankPaymentEndDate: ''
                    });
                  }}
                  className="px-2 py-1 bg-white text-black text-[11px] font-bold hover:bg-gray-100 border border-gray-300 rounded"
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
            <div className="text-[11px] text-gray-600">
              Showing <strong>{allLedgerEntries.length}</strong> of <strong>{allLedgerPagination.total}</strong> entries
              {allLedgerPagination.pages > 1 && (
                <span className="ml-2">• Page {allLedgerPagination.page} of {allLedgerPagination.pages}</span>
              )}
            </div>
            {allLedgerPagination.pages > 1 && (
              <div className="flex gap-1">
                <button
                  onClick={() => fetchAllLedgerEntries(allLedgerPagination.page - 1)}
                  disabled={allLedgerPagination.page <= 1}
                  className="px-2 py-0.5 text-[10px] bg-gray-100 border border-gray-300 rounded disabled:opacity-50"
                >
                  ← Prev
                </button>
                <button
                  onClick={() => fetchAllLedgerEntries(allLedgerPagination.page + 1)}
                  disabled={allLedgerPagination.page >= allLedgerPagination.pages}
                  className="px-2 py-0.5 text-[10px] bg-gray-100 border border-gray-300 rounded disabled:opacity-50"
                >
                  Next →
                </button>
              </div>
            )}
          </div>

          {/* Ledger Table */}
          <div className="border border-gray-200 rounded-lg">
            {allLedgerLoading ? (
              <div className="py-12 text-center">
                <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full mx-auto mb-2"></div>
                <p className="text-xs text-gray-500">Loading ledger entries...</p>
              </div>
            ) : allLedgerEntries.length === 0 ? (
              <div className="py-12 text-center text-gray-500 text-sm">
                No ledger entries found. Try adjusting your filters.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[65vh]">
                <table className="w-full text-[11px]">
                  <thead className="bg-gray-200 sticky top-0 z-10">
                    <tr className="border-b-2 border-gray-200">
                      <th className="px-2 py-1.5 text-left font-bold text-black border-r border-gray-400">Entry Date</th>
                      <th className="px-2 py-1.5 text-left font-bold text-blue-700 border-r border-gray-400 bg-blue-50">🏦 Bank Date</th>
                      <th className="px-2 py-1.5 text-left font-bold text-black border-r border-gray-400">Customer</th>
                      <th className="px-2 py-1.5 text-left font-bold text-black border-r border-gray-400">Type</th>
                      <th className="px-2 py-1.5 text-left font-bold text-black border-r border-gray-400">Invoice</th>
                      <th className="px-2 py-1.5 text-right font-bold text-black border-r border-gray-400">Debit</th>
                      <th className="px-2 py-1.5 text-right font-bold text-black border-r border-gray-400">Credit</th>
                      <th className="px-2 py-1.5 text-left font-bold text-black border-r border-gray-400">Mode</th>
                      <th className="px-2 py-1.5 text-left font-bold text-black">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allLedgerEntries.map((entry, index) => {
                      const isDebit = entry.amount > 0;
                      const isBankPayment = entry.paymentMode === 'ICICI' || entry.paymentMode === 'UNION';
                      const hasBankDate = isBankPayment && entry.transactionDate;
                      
                      return (
                        <tr key={entry._id} className={`border-b border-gray-300 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-yellow-50`}>
                          <td className="px-2 py-1.5 border-r border-gray-200 whitespace-nowrap">
                            {new Date(entry.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                          </td>
                          <td className={`px-2 py-1.5 border-r border-gray-200 whitespace-nowrap ${hasBankDate ? 'bg-blue-50' : ''}`}>
                            {hasBankDate ? (
                              <span className="text-blue-700 font-medium">
                                {new Date(entry.transactionDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                              </span>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-gray-200">
                            <div className="font-medium text-black">{entry.customerName}</div>
                            <div className="text-[9px] text-gray-500">{entry.customerType}</div>
                          </td>
                          <td className="px-2 py-1.5 border-r border-gray-200">
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold ${
                              entry.transactionType === 'CREDIT_GIVEN' ? 'bg-blue-100 text-blue-800' :
                              entry.transactionType === 'CREDIT_RECEIVED' ? 'bg-green-100 text-green-800' :
                              entry.transactionType === 'CHEQUE_BOUNCE' ? 'bg-red-100 text-red-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {entry.transactionType === 'CREDIT_GIVEN' ? 'GIVEN' :
                               entry.transactionType === 'CREDIT_RECEIVED' ? 'RECEIVED' :
                               entry.transactionType === 'CHEQUE_BOUNCE' ? 'BOUNCE' :
                               entry.transactionType?.replace('_', ' ') || '-'}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 border-r border-gray-200 font-medium">
                            {entry.invoiceNumber || '-'}
                          </td>
                          <td className="px-2 py-1.5 border-r border-gray-200 text-right">
                            {isDebit && (
                              <span className="font-bold text-blue-700">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-gray-200 text-right">
                            {!isDebit && (
                              <span className="font-bold text-green-700">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-gray-200">
                            {entry.paymentMode && (
                              <span className={`px-1.5 py-0.5 text-[10px] ${
                                entry.paymentMode === 'CASH' ? 'bg-green-100 text-green-800' :
                                entry.paymentMode === 'CHEQUE' ? 'bg-yellow-100 text-yellow-800' :
                                entry.paymentMode === 'ICICI' ? 'bg-blue-100 text-blue-800' :
                                entry.paymentMode === 'UNION' ? 'bg-purple-100 text-purple-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {entry.paymentMode}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-gray-600 max-w-[200px] truncate" title={entry.description}>
                            {entry.description || entry.source || '-'}
                            {entry.chequeNumber && (
                              <span className="text-[9px] text-gray-500 block">Chq: {entry.chequeNumber}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transaction Modal */}
      {showTransactionModal && selectedRecord && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-200 rounded-lg max-w-6xl w-full max-h-[90vh] overflow-hidden">
            <div className="bg-gray-100 border-b border-gray-300 p-4 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold uppercase text-black">{selectedRecord.partyName}</h2>
                <p className="text-xs text-gray-600">{selectedRecord.partyCode} • {selectedRecord.partyType}</p>
              </div>
              <button
                onClick={() => {
                  setShowTransactionModal(false);
                  setCustomerLedger(null);
                  setOutstandingInvoices([]);
                }}
                className="text-gray-600 hover:text-gray-900 text-2xl font-bold"
              >
                ×
              </button>
            </div>
            
            {/* View Toggle */}
            <div className="bg-gray-100 border-b border-gray-300 px-4 py-2 flex gap-2">
              <button
                onClick={() => setLedgerView('transactions')}
                className={`px-4 py-1.5 text-xs font-bold transition-colors ${
                  ledgerView === 'transactions'
                    ? 'bg-gray-900 text-white border border-gray-300 rounded'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                📖 Transaction Ledger
              </button>
              {/* <button
                onClick={() => setLedgerView('outstanding')}
                className={`px-4 py-1.5 text-xs font-bold transition-colors ${
                  ledgerView === 'outstanding'
                    ? 'bg-gray-900 text-white border border-gray-300 rounded'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                📋 Outstanding Invoices
              </button> */}
              {/* <button
                onClick={() => setLedgerView('paid')}
                className={`px-4 py-1.5 text-xs font-bold transition-colors ${
                  ledgerView === 'paid'
                    ? 'bg-gray-800 text-white border border-gray-300 rounded'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                ✅ Paid Bills
              </button> */}
            </div>
            {/* Summary Cards in Modal */}
            <div className="p-4 border-b border-gray-300 bg-gray-50">
              <div className="grid grid-cols-5 gap-2">
                <div className="bg-gray-100 border border-gray-300 rounded p-2">
                  <p className="text-xs text-black font-bold">Current Balance</p>
                  <p className="text-lg font-bold text-black">₹{(customerLedger?.currentBalance || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-gray-100 border border-gray-300 rounded p-2">
                  <p className="text-xs text-black font-bold">Limit</p>
                  <p className="text-sm font-bold text-black">₹{(selectedRecord.creditLimit || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-white border border-gray-400 p-2">
                  <p className="text-xs text-gray-700 font-bold">Given</p>
                  <p className="text-sm font-bold text-gray-700">₹{(customerLedger?.totalCreditGiven || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-gray-100 border border-gray-300 rounded p-2">
                  <p className="text-xs text-black font-bold">Received</p>
                  <p className="text-sm font-bold text-black">₹{Math.abs(customerLedger?.totalCreditReceived || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-gray-50 border border-gray-400 p-2">
                  <p className="text-xs text-gray-700 font-bold">Transactions</p>
                  <p className="text-sm font-bold text-gray-700">{customerLedger?.totalEntries || 0}</p>
                </div>
              </div>
            </div>

            {/* Content Area */}
            <div className="p-4 overflow-y-auto max-h-[500px]">
              {loadingLedger ? (
                <div className="py-12 text-center">
                  <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full mx-auto mb-2"></div>
                  <p className="text-xs text-gray-500">Loading ledger...</p>
                </div>
              ) : ledgerView === 'transactions' ? (
                <>
                  <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-gray-300 pb-2 flex items-center justify-between">
                    <span>Transaction Ledger</span>
                    <span className="text-xs text-gray-600 font-normal">Running Balance System</span>
                  </h3>
                  
                  {(!customerLedger?.ledger || customerLedger.ledger.length === 0) ? (
                    <p className="text-xs text-gray-500 text-center py-8">No ledger entries yet</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-gray-100 border-y border-gray-300">
                          <tr>
                            <th className="px-2 py-2 text-left font-bold text-gray-700">Date</th>
                            <th className="px-2 py-2 text-left font-bold text-gray-700">Type</th>
                            <th className="px-2 py-2 text-left font-bold text-gray-700">Invoice #</th>
                            <th className="px-2 py-2 text-left font-bold text-gray-700">Details</th>
                            <th className="px-2 py-2 text-right font-bold text-gray-700">Debit</th>
                            <th className="px-2 py-2 text-right font-bold text-gray-700">Credit</th>
                            <th className="px-2 py-2 text-right font-bold text-gray-700">Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {customerLedger.ledger.map((entry, index) => {
                            const isDebit = entry.amount > 0;
                            const isCheque = entry.transactionType === 'CREDIT_RECEIVED' && entry.paymentMode === 'CHEQUE';
                            const isBounce = entry.transactionType === 'CHEQUE_BOUNCE';
                            const isBankPayment = entry.paymentMode === 'ICICI' || entry.paymentMode === 'UNION';
                            // Use transactionDate if available (for ICICI/UNION), otherwise use createdAt
                            const displayDate = entry.transactionDate || entry.createdAt;
                            
                            return (
                              <tr key={entry._id} className={`border-b border-gray-200 ${isBounce ? 'bg-gray-100' : 'hover:bg-gray-50'}`}>
                                <td className="px-2 py-2 text-gray-700">
                                  {new Date(displayDate).toLocaleDateString('en-IN')}
                                  {isBankPayment && entry.transactionDate && (
                                    <span className="text-[10px] text-blue-600 block">🏦 {entry.paymentMode}</span>
                                  )}
                                </td>
                                <td className="px-2 py-2">
                                  <span className={`px-2 py-0.5 text-xs font-bold ${
                                    entry.transactionType === 'CREDIT_GIVEN' ? 'bg-white text-gray-700 border border-gray-400' :
                                    entry.transactionType === 'CREDIT_RECEIVED' ? 'bg-gray-100 text-black border border-gray-300 rounded' :
                                    entry.transactionType === 'BILL_CANCELLED' ? 'bg-orange-100 text-orange-800 border border-orange-300 rounded' :
                                    'bg-gray-50 text-gray-600 border border-gray-300'
                                  }`}>
                                    {entry.transactionType === 'BILL_CANCELLED' ? '🚫 Bill Cancelled' : entry.transactionType.replace('_', ' ')}
                                  </span>
                                </td>
                                <td className="px-2 py-2 text-gray-700 font-medium">
                                  {entry.invoiceNumber || '-'}
                                </td>
                                <td className="px-2 py-2 text-gray-600">
                                  {isCheque && `Cheque: ${entry.chequeNumber} (${entry.bankName})`}
                                  {isBounce && `Bounce: ${entry.description}`}
                                  {!isCheque && !isBounce && (entry.description || entry.source)}
                                  {entry.driverName && <div className="text-xs text-gray-500">Driver: {entry.driverName}</div>}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {isDebit && <span className="font-bold text-gray-700">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {!isDebit && <span className="font-bold text-black">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>}
                                </td>
                                <td className="px-2 py-2 text-right font-bold text-black">
                                  ₹{entry.runningBalance.toLocaleString('en-IN')}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : ledgerView === 'outstanding' ? (
                <>
                  <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-gray-300 pb-2">Outstanding Invoices</h3>
                  
                  {outstandingInvoices.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-8">No outstanding invoices</p>
                  ) : (
                    <div className="space-y-3">
                      {outstandingInvoices.map((invoice, index) => (
                        <div key={index} className="border border-gray-400 bg-gray-50 p-3">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-bold text-black">Invoice #{invoice.invoiceNumber}</h4>
                              <p className="text-xs text-gray-600">Total Transactions: {invoice.transactions?.length || 0}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-gray-600">Total Amount</p>
                              <p className="text-lg font-bold text-black">₹{invoice.totalAmount.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-white p-2 border border-gray-300">
                              <p className="text-gray-600">Paid</p>
                              <p className="font-bold text-black">₹{invoice.paidAmount.toLocaleString('en-IN')}</p>
                            </div>
                            <div className="bg-white p-2 border border-gray-300">
                              <p className="text-gray-600">Remaining</p>
                              <p className="font-bold text-gray-700">₹{invoice.remainingBalance.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-gray-300 pb-2">✅ Paid Bills</h3>
                  
                  {paidInvoices.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-8">No paid invoices</p>
                  ) : (
                    <div className="space-y-3">
                      {paidInvoices.map((invoice, index) => (
                        <div key={index} className="border border-gray-300 rounded bg-gray-100 p-3">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-bold text-black flex items-center gap-2">
                                <span className="text-black">✓</span>
                                Invoice #{invoice.invoiceNumber}
                              </h4>
                              <p className="text-xs text-gray-600">Total Transactions: {invoice.transactions?.length || 0}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-black font-bold">FULLY PAID</p>
                              <p className="text-lg font-bold text-black">₹{invoice.totalAmount.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                          <div className="bg-white p-2 border border-gray-300 text-xs">
                            <div className="flex justify-between">
                              <span className="text-gray-600">Total Paid:</span>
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
            <div className="bg-gray-50 border-t border-gray-300 px-4 py-3 flex justify-end">
              <button
                onClick={() => setShowTransactionModal(false)}
                className="px-3 py-1.5 border border-gray-400 text-gray-700 rounded text-xs font-bold hover:bg-gray-100"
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
          <div className="bg-white border border-gray-200 rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-gray-100 border-b border-gray-300 p-4 flex justify-between items-center flex-shrink-0">
              <div>
                <h2 className="text-lg font-bold uppercase text-black">Receive Payment</h2>
                <p className="text-xs text-gray-600">{selectedRecord.partyName} • {selectedRecord.partyType}</p>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="text-gray-600 hover:text-gray-900 text-2xl font-bold"
              >
                ×
              </button>
            </div>
            
            {/* Payment Details */}
            <div className="p-4 border-b border-gray-300 bg-gray-50 flex-shrink-0">
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => {
                      setPaymentMode(e.target.value);
                      setBankPassword(''); // Reset password on mode change
                    }}
                    className="w-full border border-gray-400 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400"
                  >
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="ICICI">ICICI Bank</option>
                    <option value="UNION">Union Bank</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Total Amount (₹)</label>
                  <input
                    type="number"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="w-full border border-gray-400 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400"
                  />
                </div>
                <div className="bg-gray-100 border border-gray-300 rounded p-2">
                  <p className="text-xs text-black font-bold">Outstanding</p>
                  <p className="text-lg font-bold text-black">₹{(selectedRecord.outstandingBalance || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className={`${Math.abs(totalAllocated - parseFloat(paymentAmount || 0)) < 0.01 && totalAllocated > 0 ? 'bg-gray-100 border-gray-300' : 'bg-white border-gray-400'} border p-2`}>
                  <p className="text-xs font-bold">Allocated</p>
                  <p className="text-lg font-bold">₹{totalAllocated.toLocaleString('en-IN')}</p>
                </div>
              </div>
              
              {/* Cheque Details */}
              {paymentMode === 'CHEQUE' && (
                <div className="mt-3 grid grid-cols-3 gap-3 p-3 bg-gray-100 border border-gray-300 rounded">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Cheque Number *</label>
                    <input
                      type="text"
                      value={chequeDetails.chequeNumber}
                      onChange={(e) => setChequeDetails({...chequeDetails, chequeNumber: e.target.value})}
                      placeholder="Enter cheque number"
                      className="w-full border border-gray-400 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Cheque Date</label>
                    <input
                      type="date"
                      value={chequeDetails.chequeDate}
                      onChange={(e) => setChequeDetails({...chequeDetails, chequeDate: e.target.value})}
                      className="w-full border border-gray-400 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Bank Name *</label>
                    <input
                      type="text"
                      value={chequeDetails.bankName}
                      onChange={(e) => setChequeDetails({...chequeDetails, bankName: e.target.value})}
                      placeholder="Enter bank name"
                      className="w-full border border-gray-400 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400"
                    />
                  </div>
                </div>
              )}
              
              {/* Cash Denominations - Show for ALL cash payments */}
              {paymentMode === 'CASH' && (
                <div className="mt-3 p-3 bg-green-50 border border-green-400">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="text-xs font-bold text-green-800">💵 Cash Denominations</h4>
                    <div className={`text-sm font-bold px-2 py-1 rounded ${denominationTotal === parseFloat(paymentAmount || 0) ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      Total: ₹{denominationTotal.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {DENOMINATION_FIELDS.map(field => (
                      <div key={field.key} className="bg-white border border-gray-300 rounded p-2">
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-bold text-gray-700">{field.label}</label>
                          <span className="text-[10px] text-gray-500">× {denominations[field.key] || 0}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={denominations[field.key] || ''}
                          onChange={(e) => setDenominations(prev => ({ ...prev, [field.key]: parseInt(e.target.value) || 0 }))}
                          className="w-full border border-gray-400 px-2 py-1 text-sm text-center focus:outline-none focus:ring-1 focus:ring-green-500"
                          placeholder="0"
                        />
                        <div className="text-xs font-bold text-green-700 text-center mt-1">
                          ₹{((denominations[field.key] || 0) * field.value).toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Total Coins Field */}
                  <div className="mt-3 bg-white border border-gray-300 rounded p-2">
                    <div className="flex items-center gap-3">
                      <label className="text-xs font-bold text-gray-700 whitespace-nowrap">Coins</label>
                      <span className="text-gray-500">₹</span>
                      <input
                        type="number"
                        min="0"
                        value={denominations.totalCoins || ''}
                        onChange={(e) => setDenominations(prev => ({ ...prev, totalCoins: parseInt(e.target.value) || 0 }))}
                        className="flex-1 border border-gray-400 px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-green-500"
                        placeholder="Enter total coins amount"
                      />
                      <span className="text-xs font-bold text-green-700">₹{(denominations.totalCoins || 0).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                  {denominationTotal !== parseFloat(paymentAmount || 0) && parseFloat(paymentAmount) > 0 && (
                    <p className="text-xs text-red-600 mt-2">⚠️ Denomination total (₹{denominationTotal.toLocaleString('en-IN')}) doesn't match payment amount (₹{paymentAmount})</p>
                  )}
                </div>
              )}
              
              {/* ICICI/Union Bank Payment - Password Protected + Date Selection */}
              {(paymentMode === 'ICICI' || paymentMode === 'UNION') && (
                <div className="mt-3 p-3 bg-blue-50 border border-blue-400">
                  <h4 className="text-xs font-bold text-blue-800 mb-2">🏦 {paymentMode === 'ICICI' ? 'ICICI Bank' : 'Union Bank'} Payment</h4>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Payment Date *</label>
                      <input
                        type="date"
                        value={bankPaymentDate}
                        onChange={(e) => setBankPaymentDate(e.target.value)}
                        className="w-full border border-gray-400 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Enter Password *</label>
                      <input
                        type="password"
                        value={bankPassword}
                        onChange={(e) => setBankPassword(e.target.value)}
                        placeholder="Enter password to process"
                        className="w-full border border-gray-400 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex items-end">
                      {bankPassword === BANK_PASSWORD ? (
                        <span className="text-xs text-green-600 font-bold">✓ Password verified</span>
                      ) : bankPassword.length > 0 ? (
                        <span className="text-xs text-red-600 font-bold">✗ Invalid password</span>
                      ) : null}
                    </div>
                  </div>
                  <p className="text-[10px] text-blue-600 mt-2">* Payment will be recorded with date: <strong>{new Date(bankPaymentDate).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</strong></p>
                </div>
              )}
            </div>

            {/* Invoice Allocation */}
            <div className="flex-1 overflow-y-auto invoice-scroll-area min-h-0 p-4">
              <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-gray-300 pb-2 sticky top-0 bg-white z-10">
                Allocate to Invoices {pendingInvoices.length > 0 && `(${pendingInvoices.length})`}
              </h3>
              
              {loadingPendingInvoices ? (
                <div className="py-8 text-center">
                  <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full mx-auto mb-2"></div>
                  <p className="text-xs text-gray-500">Loading pending invoices...</p>
                </div>
              ) : pendingInvoices.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-8">No pending invoices found for this customer</p>
              ) : (
                <div className="space-y-2">
                  {pendingInvoices.map((invoice) => {
                    const allocation = invoiceAllocations.find(a => a.invoiceNumber === invoice.invoiceNumber);
                    const allocatedAmount = allocation?.amount || 0;
                    
                    return (
                      <div key={invoice.invoiceNumber} className="border border-gray-300 rounded p-3 bg-white hover:bg-gray-50">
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
                              <span className="text-gray-600">Total: <strong>₹{invoice.totalAmount.toLocaleString('en-IN')}</strong></span>
                              <span className="text-black">Paid: <strong>₹{invoice.paidAmount.toLocaleString('en-IN')}</strong></span>
                              <span className="text-gray-600">Pending: <strong>₹{invoice.pendingAmount.toLocaleString('en-IN')}</strong></span>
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
                                className="w-full border border-gray-400 px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-1 focus:ring-gray-400"
                              />
                            </div>
                            <button
                              onClick={() => handleAllocationChange(invoice.invoiceNumber, invoice.pendingAmount)}
                              className="px-2 py-1.5 bg-gray-200 text-gray-700 rounded text-xs font-bold hover:bg-gray-300 border border-gray-300"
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

            {/* Footer */}
            <div className="bg-gray-50 border-t border-gray-300 px-4 py-3 flex justify-between items-center flex-shrink-0">
              <div className="text-xs text-gray-600">
                {invoiceAllocations.length > 0 && (
                  <span>
                    Allocating to {invoiceAllocations.length} invoice(s) • 
                    Total: ₹{totalAllocated.toLocaleString('en-IN')}
                    {parseFloat(paymentAmount) > 0 && totalAllocated !== parseFloat(paymentAmount) && (
                      <span className="text-red-600 ml-2">
                        (Difference: ₹{Math.abs(totalAllocated - parseFloat(paymentAmount)).toLocaleString('en-IN')})
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="px-3 py-1.5 border border-gray-400 text-gray-700 rounded text-xs font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={handleProcessPayment}
                  disabled={processingPayment || invoiceAllocations.length === 0 || Math.abs(totalAllocated - parseFloat(paymentAmount || 0)) > 0.01}
                  className="px-4 py-1.5 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 transition-colors border border-gray-300 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {processingPayment ? 'Processing...' : 'Process Payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Ledger Modal */}
      {showInvoiceLedgerModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-200 rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="bg-gray-100 border-b-2 border-gray-200 px-4 py-3 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold text-black">
                  📄 Invoice Ledger: {selectedInvoiceLedger?.invoiceNumber || 'Loading...'}
                </h2>
                {selectedInvoiceLedger && (
                  <p className="text-xs text-gray-600 mt-0.5">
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
                className="text-2xl text-gray-600 hover:text-black font-bold"
              >
                ×
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4 overflow-y-auto flex-1">
              {loadingInvoiceLedger ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin h-8 w-8 border-2 border-gray-200 border-t-gray-900 rounded-full"></div>
                  <span className="ml-3 text-gray-600">Loading invoice ledger...</span>
                </div>
              ) : selectedInvoiceLedger ? (
                <>
                  {/* Invoice Summary Cards */}
                  <div className="grid grid-cols-4 gap-3 mb-4">
                    <div className="bg-gray-100 border border-gray-200 rounded-lg p-3">
                      <div className="text-[10px] font-bold text-gray-600 mb-0.5">INVOICE AMOUNT</div>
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
                    <div className={`p-3 border-2 ${selectedInvoiceLedger.remainingBalance > 0 ? 'bg-red-50 border-red-600' : 'bg-gray-50 border-gray-400'}`}>
                      <div className={`text-[10px] font-bold mb-0.5 ${selectedInvoiceLedger.remainingBalance > 0 ? 'text-red-700' : 'text-gray-600'}`}>
                        BALANCE
                      </div>
                      <div className={`text-lg font-bold ${selectedInvoiceLedger.remainingBalance > 0 ? 'text-red-700' : 'text-gray-600'}`}>
                        ₹{(selectedInvoiceLedger.remainingBalance || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="bg-white border-2 border-gray-400 p-3">
                      <div className="text-[10px] font-bold text-gray-600 mb-0.5">STATUS</div>
                      <div className={`text-lg font-bold ${selectedInvoiceLedger.remainingBalance === 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {selectedInvoiceLedger.remainingBalance === 0 ? '✓ FULLY PAID' : '⏳ OUTSTANDING'}
                      </div>
                    </div>
                  </div>

                  {/* Invoice Date Info */}
                  {selectedInvoiceLedger.invoiceDate && (
                    <div className="mb-4 text-xs text-gray-600 bg-gray-50 p-2 border border-gray-300">
                      <span className="font-bold">Invoice Date:</span> {new Date(selectedInvoiceLedger.invoiceDate).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                  )}

                  {/* Payment History / Transactions */}
                  <div className="border border-gray-200 rounded-lg">
                    <div className="bg-gray-200 px-3 py-2 border-b border-gray-200">
                      <h3 className="font-bold text-sm text-black">📋 Payment History ({selectedInvoiceLedger.transactions?.length || 0} transactions)</h3>
                    </div>
                    
                    {(!selectedInvoiceLedger.transactions || selectedInvoiceLedger.transactions.length === 0) ? (
                      <div className="p-6 text-center text-gray-500 text-sm">
                        No payment transactions found for this invoice
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
                        <table className="w-full">
                          <thead className="bg-gray-100 sticky top-0">
                            <tr>
                              <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Date</th>
                              <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Type</th>
                              <th className="px-3 py-2 text-right text-xs font-bold text-gray-700">Amount</th>
                              <th className="px-3 py-2 text-center text-xs font-bold text-gray-700">Mode</th>
                              <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Source</th>
                              <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Remarks</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedInvoiceLedger.transactions.map((txn, idx) => {
                              // Use transactionDate if available (for ICICI/UNION bank payments), otherwise use date or createdAt
                              const displayDate = txn.transactionDate || txn.date || txn.createdAt;
                              const isBankPayment = txn.paymentMode === 'ICICI' || txn.paymentMode === 'UNION';
                              
                              return (
                              <tr key={idx} className={`border-t border-gray-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                <td className="px-3 py-2 text-xs text-gray-700">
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
                                    'bg-gray-100 text-gray-800'
                                  }`}>
                                    {txn.transactionType === 'CREDIT_GIVEN' ? '📤 Credit Given' :
                                     txn.transactionType === 'CREDIT_RECEIVED' ? '📥 Received' :
                                     txn.transactionType === 'CHEQUE_BOUNCE' ? '❌ Bounce' :
                                     txn.transactionType === 'BILL_CANCELLED' ? '🚫 Bill Cancelled' :
                                     txn.transactionType || txn.type || '-'}
                                  </span>
                                </td>
                                <td className={`px-3 py-2 text-xs text-right font-bold ${
                                  txn.transactionType === 'CREDIT_GIVEN' ? 'text-blue-700' :
                                  txn.transactionType === 'CREDIT_RECEIVED' ? 'text-green-700' :
                                  txn.transactionType === 'CHEQUE_BOUNCE' ? 'text-red-700' :
                                  txn.transactionType === 'BILL_CANCELLED' ? 'text-orange-700' :
                                  'text-gray-700'
                                }`}>
                                  {txn.transactionType === 'CREDIT_RECEIVED' ? '+' : 
                                   txn.transactionType === 'BILL_CANCELLED' ? '+' :
                                   txn.transactionType === 'CHEQUE_BOUNCE' ? '-' : ''}
                                  ₹{Math.abs(txn.amount || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="px-3 py-2 text-xs text-center">
                                  <span className="px-2 py-0.5 bg-gray-100 text-gray-700 font-medium">
                                    {txn.paymentMode || '-'}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-xs text-gray-600">{txn.source || '-'}</td>
                                <td className="px-3 py-2 text-xs text-gray-600">{txn.remarks || txn.description || '-'}</td>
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
                <div className="text-center py-8 text-gray-500">
                  No invoice data available
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t-2 border-gray-200 px-4 py-3 bg-gray-50 flex justify-end">
              <button
                onClick={() => {
                  setShowInvoiceLedgerModal(false);
                  setSelectedInvoiceLedger(null);
                }}
                className="px-4 py-2 bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 border border-gray-300 rounded"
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
