import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { toast } from 'react-toastify';
import { getCustomerLedger, getOutstandingInvoices, getPaidInvoices, getCustomerOutstandingInvoices, allocatePaymentToInvoices, getDayWiseInvoiceReport } from '../services/creditLedgerService';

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
  
  // NEW: Main Tab state - 'parties' or 'invoices'
  const [mainTab, setMainTab] = useState('parties');
  
  // NEW: Invoice Report state
  const [invoiceReportData, setInvoiceReportData] = useState(null);
  const [invoiceReportLoading, setInvoiceReportLoading] = useState(false);
  const [invoiceFilters, setInvoiceFilters] = useState({
    startDate: '',
    endDate: '',
    partyType: '',
    search: '',
    managerSearch: '' // MGR search filter
  });
  const [invoiceViewMode, setInvoiceViewMode] = useState('all'); // 'all' | 'daywise'
  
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
  
  // Get user role from localStorage
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isAdmin = user.role === 'Admin';
  
  console.log('[CreditManagement] loaded - User:', user, 'isAdmin:', isAdmin);

  useEffect(() => {
    fetchCreditRecords();
    fetchSummary();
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
      case 'Active': return 'bg-emerald-100 text-emerald-800';
      case 'Overdue': return 'bg-rose-100 text-rose-800';
      case 'Blocked': return 'bg-slate-800 text-white';
      case 'Cleared': return 'bg-slate-100 text-slate-800';
      default: return 'bg-slate-100 text-slate-800';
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

  // Fetch invoice report when tab changes or filters change
  useEffect(() => {
    if (mainTab === 'invoices') {
      fetchInvoiceReport();
    }
  }, [mainTab, invoiceFilters]);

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
      
      setProcessingPayment(true);
      
      const paymentData = {
        customerId,
        customerName: selectedRecord.partyName,
        customerType: selectedRecord.partyType,
        paymentMode,
        totalAmount: amount,
        allocations: invoiceAllocations,
        chequeDetails: paymentMode === 'CHEQUE' ? chequeDetails : null,
        source: 'MANUAL_ADJUSTMENT',
        description: `Payment received via ${paymentMode}`
      };
      
      console.log('[Process Payment] Sending:', paymentData);
      const result = await allocatePaymentToInvoices(paymentData);
      console.log('[Process Payment] Result:', result);
      
      if (result.success) {
        toast.success(result.message || 'Payment processed successfully!');
        setShowPaymentModal(false);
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
      <div className="flex justify-between items-center mb-2 pb-1 border-b-2 border-black">
        <h1 className="text-sm font-bold text-black uppercase tracking-wide">
          CREDIT MANAGEMENT
        </h1>
        <div className="text-[10px] text-gray-600 bg-gray-100 px-2 py-0.5 border border-black">
          {new Date().toLocaleDateString('en-IN')}
        </div>
      </div>

      {/* Main Tabs - Spreadsheet Style */}
      <div className="flex gap-0 mb-2 border-b-2 border-black">
        <button
          onClick={() => setMainTab('parties')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-black -mb-[2px] ${
            mainTab === 'parties'
              ? 'bg-white text-black border-b-2 border-b-white'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          Party-wise Credit
        </button>
        <button
          onClick={() => setMainTab('invoices')}
          className={`px-4 py-1.5 text-[11px] font-bold border-t border-l border-r border-black -mb-[2px] ${
            mainTab === 'invoices'
              ? 'bg-white text-black border-b-2 border-b-white'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          Invoice Report
        </button>
      </div>

      {/* Invoice Report Tab Content */}
      {mainTab === 'invoices' && (
        <div className="mb-2">
          {/* Invoice Report Filters - Spreadsheet Style */}
          <div className="bg-gray-100 border-2 border-black p-2 mb-2">
            <div className="grid grid-cols-7 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Start Date</label>
                <input
                  type="date"
                  value={invoiceFilters.startDate}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, startDate: e.target.value })}
                  className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">End Date</label>
                <input
                  type="date"
                  value={invoiceFilters.endDate}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, endDate: e.target.value })}
                  className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Party Type</label>
                <select
                  value={invoiceFilters.partyType}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, partyType: e.target.value })}
                  className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
                >
                  <option value="">All Types</option>
                  <option value="Retailer">Retailer</option>
                  <option value="Wholesaler">Wholesaler</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">Search</label>
                <input
                  type="text"
                  value={invoiceFilters.search}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, search: e.target.value })}
                  placeholder="Customer/Invoice..."
                  className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">MGR Name</label>
                <input
                  type="text"
                  value={invoiceFilters.managerSearch}
                  onChange={(e) => setInvoiceFilters({ ...invoiceFilters, managerSearch: e.target.value })}
                  placeholder="Manager name..."
                  className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">View</label>
                <select
                  value={invoiceViewMode}
                  onChange={(e) => setInvoiceViewMode(e.target.value)}
                  className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
                >
                  <option value="all">All Invoices</option>
                  <option value="daywise">Day-wise Summary</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-black mb-0.5">&nbsp;</label>
                <button
                  onClick={() => setInvoiceFilters({ startDate: '', endDate: '', partyType: '', search: '' })}
                  className="w-full px-2 py-1 bg-white border-2 border-black text-[11px] font-bold text-black hover:bg-gray-100"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          {/* Invoice Summary - Spreadsheet Style */}
          {invoiceReportData?.summary && (
            <div className="grid grid-cols-5 gap-0 mb-2 border-2 border-black">
              <div className="bg-white p-2 border-r border-black">
                <div className="text-[10px] text-gray-600 font-bold">Invoice Amount</div>
                <div className="text-sm font-bold text-black">₹{(invoiceReportData.summary.totalInvoiceAmount || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white p-2 border-r border-black">
                <div className="text-[10px] text-gray-600 font-bold">Credit Received</div>
                <div className="text-sm font-bold text-green-700">₹{(invoiceReportData.summary.totalCreditReceived || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-rose-50 p-2 border-r border-black">
                <div className="text-[10px] text-rose-700 font-bold">Balance Amount</div>
                <div className="text-sm font-bold text-rose-700">₹{(invoiceReportData.summary.totalBalance || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="bg-white p-2 border-r border-black">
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
          <div className="border border-gray-300 rounded overflow-hidden">
            {invoiceReportLoading ? (
              <div className="p-8 text-center bg-gray-50">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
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
                      <div className="bg-yellow-100 border-b border-yellow-300 px-3 py-2 flex justify-between items-center">
                        <span className="text-sm font-bold text-yellow-800">
                          📅 {new Date(day.date).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                        <div className="flex gap-4 text-xs">
                          <span className="text-amber-700">Invoice: <strong>₹{day.totalInvoiceAmount.toLocaleString('en-IN')}</strong></span>
                          <span className="text-emerald-700">Received: <strong>₹{day.totalCreditReceived.toLocaleString('en-IN')}</strong></span>
                          <span className="text-rose-700">Balance: <strong>₹{day.totalBalance.toLocaleString('en-IN')}</strong></span>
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
                            <th className="px-2 py-1 text-center text-xs font-bold text-gray-600">Salesman</th>
                            <th className="px-2 py-1 text-center text-xs font-bold text-gray-600">MGR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {day.invoices.map((inv, idx) => (
                            <tr key={inv.invoiceNumber} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                              <td className="px-2 py-1.5 text-xs font-mono text-blue-600">{inv.invoiceNumber}</td>
                              <td className="px-2 py-1.5 text-xs font-medium">{inv.customerName}</td>
                              <td className="px-2 py-1.5 text-xs text-right text-amber-700 font-bold">₹{inv.invoiceAmount.toLocaleString('en-IN')}</td>
                              <td className="px-2 py-1.5 text-xs text-right text-emerald-600 font-bold">₹{inv.creditReceivedAmount.toLocaleString('en-IN')}</td>
                              <td className="px-2 py-1.5 text-xs text-center text-gray-600">
                                {inv.creditReceivedDate ? new Date(inv.creditReceivedDate).toLocaleDateString('en-IN') : '-'}
                              </td>
                              <td className="px-2 py-1.5 text-xs text-right font-bold text-rose-600">₹{inv.balanceAmount.toLocaleString('en-IN')}</td>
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
                  <thead className="bg-yellow-100 border-b border-yellow-300 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Date</th>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Invoice #</th>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Customer Name</th>
                      <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Invoice Amt</th>
                      <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Credit Received</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Received Date</th>
                      <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Balance</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Salesman</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">MGR</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceReportData?.invoices?.length === 0 ? (
                      <tr>
                        <td colSpan="10" className="px-3 py-8 text-center text-gray-600 text-sm">
                          No invoices found
                        </td>
                      </tr>
                    ) : (
                      invoiceReportData?.invoices?.map((inv, idx) => (
                        <tr key={inv.invoiceNumber} className={`border-b border-gray-200 hover:bg-blue-50 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                          <td className="px-3 py-2 text-xs text-gray-700">
                            {new Date(inv.date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-3 py-2 text-xs font-mono font-bold text-blue-600">{inv.invoiceNumber}</td>
                          <td className="px-3 py-2 text-xs font-medium text-gray-900">{inv.customerName}</td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-amber-700">₹{inv.invoiceAmount.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-emerald-600">₹{inv.creditReceivedAmount.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-xs text-center text-gray-600">
                            {inv.creditReceivedDate ? new Date(inv.creditReceivedDate).toLocaleDateString('en-IN') : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-rose-600">₹{inv.balanceAmount.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-xs text-center text-gray-700">{inv.salesmanName}</td>
                          <td className="px-3 py-2 text-xs text-center text-gray-700">{inv.managerName || '-'}</td>
                          <td className="px-3 py-2 text-center">
                            <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                              inv.customerType === 'Retailer' ? 'bg-gray-100 text-gray-800 border border-gray-300' : 'bg-purple-100 text-purple-800 border border-purple-300'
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
                    <tfoot className="bg-yellow-200 border-t-2 border-yellow-400 sticky bottom-0">
                      <tr>
                        <td colSpan="3" className="px-3 py-2 text-xs font-bold text-gray-800">TOTAL</td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-amber-800">₹{(invoiceReportData.summary?.totalInvoiceAmount || 0).toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-emerald-800">₹{(invoiceReportData.summary?.totalCreditReceived || 0).toLocaleString('en-IN')}</td>
                        <td></td>
                        <td className="px-3 py-2 text-xs text-right font-bold text-rose-800">₹{(invoiceReportData.summary?.totalBalance || 0).toLocaleString('en-IN')}</td>
                        <td colSpan="2"></td>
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
            className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 transition-colors flex items-center gap-1 border border-blue-700 disabled:opacity-50"
          >
            {syncing ? 'SYNCING...' : 'SYNC ALL PARTIES'}
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Total Outstanding</div>
          <div className="text-xl font-bold text-blue-900">₹{(summary.totalOutstanding || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
          <div className="text-xs text-emerald-700 font-bold mb-1">Active</div>
          <div className="text-xl font-bold text-emerald-900">{summary.activeAccounts || 0}</div>
        </div>
        <div className="bg-rose-50 border border-rose-300 rounded p-3">
          <div className="text-xs text-rose-700 font-bold mb-1">Overdue</div>
          <div className="text-xl font-bold text-rose-900">{summary.overdueAccounts || 0}</div>
        </div>
        <div className="bg-gray-50 border border-gray-300 rounded p-3">
          <div className="text-xs text-gray-700 font-bold mb-1">Blocked</div>
          <div className="text-xl font-bold text-gray-900">{summary.blockedAccounts || 0}</div>
        </div>
        <div className="bg-amber-50 border border-amber-300 rounded p-3">
          <div className="text-xs text-amber-700 font-bold mb-1">Credit Given</div>
          <div className="text-xl font-bold text-amber-900">₹{(summary.totalCreditGiven || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-blue-50 border border-blue-300 rounded p-3">
          <div className="text-xs text-blue-700 font-bold mb-1">Received</div>
          <div className="text-xl font-bold text-blue-900">₹{(summary.totalPaymentReceived || 0).toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 border border-gray-300 rounded p-3 mb-3">
        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Search</label>
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search..."
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Party Type</label>
            <select
              value={filters.partyType}
              onChange={(e) => setFilters({ ...filters, partyType: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Types</option>
              <option value="Retailer">Retailer</option>
              <option value="Wholesaler">Wholesaler</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
            <select
              value={filters.creditStatus}
              onChange={(e) => setFilters({ ...filters, creditStatus: e.target.value })}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Status</option>
              <option value="Active">Active</option>
              <option value="Overdue">Overdue</option>
              <option value="Blocked">Blocked</option>
              <option value="Cleared">Cleared</option>
            </select>
          </div>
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
      <div className="border border-gray-300 rounded overflow-hidden">
        {loading ? (
          <div className="p-8 text-center bg-gray-50">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600 text-xs">Loading credit records...</p>
          </div>
        ) : creditRecords.length === 0 ? (
          <div className="p-8 text-center bg-gray-50">
            <p className="text-gray-600 text-xs mb-3">No credit records found</p>
            <button
              onClick={handleSyncParties}
              className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 border border-blue-700"
            >
              Sync Parties to Create Records
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-blue-50 border-b border-gray-300">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Party</th>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Type</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Limit</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Given</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Received</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Outstanding</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Status</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Past Due</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {creditRecords.map((record) => (
                  <tr key={record._id} className="border-b border-gray-200 hover:bg-blue-50 transition-colors">
                    <td className="px-3 py-2">
                      <div>
                        <p className="text-xs font-bold text-gray-900">{record.partyName}</p>
                        <p className="text-xs text-gray-600">{record.partyCode}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                        record.partyType === 'Retailer' ? 'bg-gray-100 text-gray-800 border border-gray-300' : 'bg-purple-100 text-purple-800 border border-purple-300'
                      }`}>
                        {record.partyType}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-right text-gray-700">₹{(record.creditLimit || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-xs font-bold text-right text-amber-600">₹{(record.totalCreditGiven || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-xs font-bold text-right text-emerald-600">₹{(record.totalPaymentReceived || 0).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2">
                      <span className={`text-xs font-bold ${
                        record.outstandingBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}>
                        ₹{(record.outstandingBalance || 0).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-0.5 text-xs font-bold rounded ${getStatusColor(record.creditStatus)}`}>
                        {getStatusIcon(record.creditStatus)} {record.creditStatus}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      {record.daysPastDue > 0 ? (
                        <span className="text-xs font-bold text-rose-600">{record.daysPastDue} days</span>
                      ) : (
                        <span className="text-xs text-gray-500">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="flex gap-1 justify-center">
                        <button
                          onClick={() => handleViewLedger(record)}
                          className="px-2 py-1 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 transition-colors border border-blue-700"
                        >
                          Ledger
                        </button>
                        {record.outstandingBalance > 0 && (
                          <button
                            onClick={() => handleReceivePayment(record)}
                            className="px-2 py-1 bg-emerald-600 text-white rounded text-xs font-bold hover:bg-emerald-700 transition-colors border border-emerald-700"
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

      {/* Transaction Modal */}
      {showTransactionModal && selectedRecord && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-gray-400 rounded max-w-6xl w-full max-h-[90vh] overflow-hidden">
            <div className="bg-blue-50 border-b border-gray-300 p-4 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold uppercase text-gray-900">{selectedRecord.partyName}</h2>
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
                className={`px-4 py-1.5 rounded text-xs font-bold transition-colors ${
                  ledgerView === 'transactions'
                    ? 'bg-blue-600 text-white border border-blue-700'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                📖 Transaction Ledger
              </button>
              <button
                onClick={() => setLedgerView('outstanding')}
                className={`px-4 py-1.5 rounded text-xs font-bold transition-colors ${
                  ledgerView === 'outstanding'
                    ? 'bg-blue-600 text-white border border-blue-700'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                📋 Outstanding Invoices
              </button>
              <button
                onClick={() => setLedgerView('paid')}
                className={`px-4 py-1.5 rounded text-xs font-bold transition-colors ${
                  ledgerView === 'paid'
                    ? 'bg-emerald-600 text-white border border-emerald-700'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                ✅ Paid Bills
              </button>
            </div>
            {/* Summary Cards in Modal */}
            <div className="p-4 border-b border-gray-300 bg-gray-50">
              <div className="grid grid-cols-5 gap-2">
                <div className="bg-blue-50 border border-blue-300 rounded p-2">
                  <p className="text-xs text-blue-700 font-bold">Current Balance</p>
                  <p className="text-lg font-bold text-blue-900">₹{(customerLedger?.currentBalance || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-blue-50 border border-blue-300 rounded p-2">
                  <p className="text-xs text-blue-700 font-bold">Limit</p>
                  <p className="text-sm font-bold text-blue-900">₹{(selectedRecord.creditLimit || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-amber-50 border border-amber-300 rounded p-2">
                  <p className="text-xs text-amber-700 font-bold">Given</p>
                  <p className="text-sm font-bold text-amber-900">₹{(customerLedger?.totalCreditGiven || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-emerald-50 border border-emerald-300 rounded p-2">
                  <p className="text-xs text-emerald-700 font-bold">Received</p>
                  <p className="text-sm font-bold text-emerald-900">₹{Math.abs(customerLedger?.totalCreditReceived || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-purple-50 border border-purple-300 rounded p-2">
                  <p className="text-xs text-purple-700 font-bold">Transactions</p>
                  <p className="text-sm font-bold text-purple-900">{customerLedger?.totalEntries || 0}</p>
                </div>
              </div>
            </div>

            {/* Content Area */}
            <div className="p-4 overflow-y-auto max-h-[500px]">
              {loadingLedger ? (
                <div className="py-12 text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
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
                            
                            return (
                              <tr key={entry._id} className={`border-b border-gray-200 ${isBounce ? 'bg-red-50' : 'hover:bg-gray-50'}`}>
                                <td className="px-2 py-2 text-gray-700">
                                  {new Date(entry.createdAt).toLocaleDateString('en-IN')}
                                </td>
                                <td className="px-2 py-2">
                                  <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                                    entry.transactionType === 'CREDIT_GIVEN' ? 'bg-red-100 text-red-800 border border-red-300' :
                                    entry.transactionType === 'CREDIT_RECEIVED' ? 'bg-green-100 text-green-800 border border-green-300' :
                                    'bg-yellow-100 text-yellow-800 border border-yellow-300'
                                  }`}>
                                    {entry.transactionType.replace('_', ' ')}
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
                                  {isDebit && <span className="font-bold text-red-600">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {!isDebit && <span className="font-bold text-green-600">₹{Math.abs(entry.amount).toLocaleString('en-IN')}</span>}
                                </td>
                                <td className="px-2 py-2 text-right font-bold text-blue-600">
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
                        <div key={index} className="border border-orange-300 bg-orange-50 rounded p-3">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-bold text-gray-900">Invoice #{invoice.invoiceNumber}</h4>
                              <p className="text-xs text-gray-600">Total Transactions: {invoice.transactions?.length || 0}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-gray-600">Total Amount</p>
                              <p className="text-lg font-bold text-gray-900">₹{invoice.totalAmount.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-white rounded p-2 border border-gray-300">
                              <p className="text-gray-600">Paid</p>
                              <p className="font-bold text-green-600">₹{invoice.paidAmount.toLocaleString('en-IN')}</p>
                            </div>
                            <div className="bg-white rounded p-2 border border-gray-300">
                              <p className="text-gray-600">Remaining</p>
                              <p className="font-bold text-red-600">₹{invoice.remainingBalance.toLocaleString('en-IN')}</p>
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
                        <div key={index} className="border border-emerald-300 bg-emerald-50 rounded p-3">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-bold text-gray-900 flex items-center gap-2">
                                <span className="text-emerald-600">✓</span>
                                Invoice #{invoice.invoiceNumber}
                              </h4>
                              <p className="text-xs text-gray-600">Total Transactions: {invoice.transactions?.length || 0}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-emerald-700 font-bold">FULLY PAID</p>
                              <p className="text-lg font-bold text-gray-900">₹{invoice.totalAmount.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                          <div className="bg-white rounded p-2 border border-gray-300 text-xs">
                            <div className="flex justify-between">
                              <span className="text-gray-600">Total Paid:</span>
                              <span className="font-bold text-emerald-600">₹{invoice.paidAmount.toLocaleString('en-IN')}</span>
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
          <div className="bg-white border border-gray-400 rounded max-w-4xl w-full max-h-[90vh] overflow-hidden">
            <div className="bg-emerald-50 border-b border-gray-300 p-4 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold uppercase text-gray-900">Receive Payment</h2>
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
            <div className="p-4 border-b border-gray-300 bg-gray-50">
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="ONLINE">Online</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Total Amount (₹)</label>
                  <input
                    type="number"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div className="bg-blue-50 border border-blue-300 rounded p-2">
                  <p className="text-xs text-blue-700 font-bold">Outstanding</p>
                  <p className="text-lg font-bold text-blue-900">₹{(selectedRecord.outstandingBalance || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className={`${Math.abs(totalAllocated - parseFloat(paymentAmount || 0)) < 0.01 && totalAllocated > 0 ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300'} border rounded p-2`}>
                  <p className="text-xs font-bold">Allocated</p>
                  <p className="text-lg font-bold">₹{totalAllocated.toLocaleString('en-IN')}</p>
                </div>
              </div>
              
              {/* Cheque Details */}
              {paymentMode === 'CHEQUE' && (
                <div className="mt-3 grid grid-cols-3 gap-3 p-3 bg-blue-50 border border-blue-200 rounded">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Cheque Number *</label>
                    <input
                      type="text"
                      value={chequeDetails.chequeNumber}
                      onChange={(e) => setChequeDetails({...chequeDetails, chequeNumber: e.target.value})}
                      placeholder="Enter cheque number"
                      className="w-full border border-gray-400 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Cheque Date</label>
                    <input
                      type="date"
                      value={chequeDetails.chequeDate}
                      onChange={(e) => setChequeDetails({...chequeDetails, chequeDate: e.target.value})}
                      className="w-full border border-gray-400 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Bank Name *</label>
                    <input
                      type="text"
                      value={chequeDetails.bankName}
                      onChange={(e) => setChequeDetails({...chequeDetails, bankName: e.target.value})}
                      placeholder="Enter bank name"
                      className="w-full border border-gray-400 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Invoice Allocation */}
            <div className="p-4 overflow-y-auto max-h-[400px]">
              <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 border-b border-gray-300 pb-2">
                Allocate to Invoices
              </h3>
              
              {loadingPendingInvoices ? (
                <div className="py-8 text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600 mx-auto mb-2"></div>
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
                              <span className="text-emerald-600">Paid: <strong>₹{invoice.paidAmount.toLocaleString('en-IN')}</strong></span>
                              <span className="text-red-600">Pending: <strong>₹{invoice.pendingAmount.toLocaleString('en-IN')}</strong></span>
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
                                className="w-full border border-gray-400 rounded px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
            <div className="bg-gray-50 border-t border-gray-300 px-4 py-3 flex justify-between items-center">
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
                  className="px-4 py-1.5 bg-emerald-600 text-white rounded text-xs font-bold hover:bg-emerald-700 transition-colors border border-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {processingPayment ? 'Processing...' : 'Process Payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreditManagement;
