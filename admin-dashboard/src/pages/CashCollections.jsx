/**
 * Cash Collections Page
 * Displays all cash allocations from daily cash collections
 * Two views: Day-wise and Overall
 * Shows bill-level detail linking and denomination tracking
 * UNDO
 */

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  FaMoneyBillWave, FaCalendarDay, FaList, FaSearch, 
  FaFilter, FaDownload, FaFileInvoice, FaTimes,
  FaCheckCircle, FaCoins, FaHistory, FaSort,
  FaSortUp, FaSortDown, FaEdit, FaPlus, FaTrash
} from 'react-icons/fa';
import api from '../services/api';
import { requestActionPassword } from '../utils/actionPassword';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

const STAFF_NAMES = ['VIPUL', 'TUSHAR', 'KAMLESH', 'DINESH', 'MAHAVIR', 'ASHOK', 'ACCOUNTANT'];

const CashCollections = () => {
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('overall'); // daywise, overall - default to overall view
  const [cashData, setCashData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [summary, setSummary] = useState({
    totalCashAllocated: 0,
    totalItems: 0,
    segregatedCount: 0,
    pendingBifurcationCount: 0
  });
  const [expenseDeductions, setExpenseDeductions] = useState(null); // Track expense deductions
  
  // Filters
  const [filters, setFilters] = useState({
    driverId: '',
    startDate: new Date().toLocaleDateString('en-CA'),
    endDate: new Date().toLocaleDateString('en-CA'),
    customerSearch: '',
    billNumber: ''
  });
  
  const [drivers, setDrivers] = useState([]);
  const [selectedCash, setSelectedCash] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });
  
  // Denomination edit modal
  const [showDenomEditModal, setShowDenomEditModal] = useState(false);
  const [denomEditData, setDenomEditData] = useState({});
  const [denomEditCoins, setDenomEditCoins] = useState(0);
  const [denomEditName, setDenomEditName] = useState('');
  const [denomEditRemarks, setDenomEditRemarks] = useState('');
  const [denomEditSaving, setDenomEditSaving] = useState(false);
  const [denomOriginalData, setDenomOriginalData] = useState(null);
  const [denomAdjustments, setDenomAdjustments] = useState([]);
  const filterRequestRef = useRef(0);

  // Add Counter Cash modal
  const DENOM_NOTES = [2000, 500, 200, 100, 50, 20, 10];
  const [showAddCashModal, setShowAddCashModal] = useState(false);
  const [addCashForm, setAddCashForm] = useState({
    customerName: '',
    customerType: 'Retailer',
    driverId: '',
    driverName: '',
    date: new Date().toLocaleDateString('en-CA'),
    billNumber: '',
    loadNumber: '',
    denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
    coins: 0,
    remarks: ''
  });
  const [addCashSaving, setAddCashSaving] = useState(false);

  // Row edit/delete modal (manual entries + credit-payment admin entries)
  const [showEditCashModal, setShowEditCashModal] = useState(false);
  const [editCashTarget, setEditCashTarget] = useState(null);
  const [editCashPassword, setEditCashPassword] = useState(null);
  const [editCashSaving, setEditCashSaving] = useState(false);
  const [editCashForm, setEditCashForm] = useState({
    customerName: '',
    customerType: 'Retailer',
    date: new Date().toLocaleDateString('en-CA'),
    billNumber: '',
    loadNumber: '',
    denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
    coins: 0,
    remarks: ''
  });

  const getAddCashTotal = () => {
    const denomTotal = DENOM_NOTES.reduce((sum, n) => sum + n * (Number(addCashForm.denominations[n]) || 0), 0);
    return denomTotal + (Number(addCashForm.coins) || 0);
  };

  const getEditCashTotal = () => {
    const denomTotal = DENOM_NOTES.reduce((sum, n) => sum + n * (Number(editCashForm.denominations[n]) || 0), 0);
    return denomTotal + (Number(editCashForm.coins) || 0);
  };

  const buildDenominationBreakdown = (items = []) => {
    const totals = new Map();
    let coins = 0;

    for (const item of items) {
      for (const denom of item?.denominations || []) {
        const noteValue = Number(denom.noteValue);
        const noteCount = Number(denom.noteCount) || 0;
        if (!noteValue || noteCount === 0) continue;

        const current = totals.get(noteValue) || { noteValue, noteCount: 0, totalAmount: 0 };
        current.noteCount += noteCount;
        current.totalAmount += noteValue * noteCount;
        totals.set(noteValue, current);
      }

      coins += Number(item?.coins) || 0;
    }

    const denominationBreakdown = [...totals.values()].sort((a, b) => b.noteValue - a.noteValue);
    return {
      denominationBreakdown,
      totalCoins: coins,
      totalFromDenominations: denominationBreakdown.reduce((sum, d) => sum + d.totalAmount, 0) + coins
    };
  };

  const computedCashTotals = buildDenominationBreakdown(cashData);

  // If a denomination adjustment exists for this date range, its 'after' snapshot
  // is the authoritative final state — use it instead of re-summing raw entries.
  const latestAdj = Boolean(filters.startDate && filters.endDate && filters.startDate === filters.endDate)
    && Array.isArray(denomAdjustments) && denomAdjustments.length > 0
    ? denomAdjustments[0]
    : null;

  const appliedAdjustments = (() => {
    let baseDenoms = computedCashTotals.denominationBreakdown.length > 0
      ? computedCashTotals.denominationBreakdown.map(d => ({ ...d }))
      : (summary.denominationBreakdown || []).map(d => ({ ...d }));
      
    let baseCoins = computedCashTotals.denominationBreakdown.length > 0
      ? computedCashTotals.totalCoins
      : (summary.totalCoins || 0);

    const isSingleDayFilter = Boolean(filters.startDate && filters.endDate && filters.startDate === filters.endDate);
    
    // Apply net deltas from all adjustments on top of the raw cash sum
    if (isSingleDayFilter && Array.isArray(denomAdjustments) && denomAdjustments.length > 0) {
      const netDeltas = {};
      let netCoinDelta = 0;

      denomAdjustments.forEach(adj => {
        (adj.before?.denominations || []).forEach(d => {
          netDeltas[d.noteValue] = (netDeltas[d.noteValue] || 0) - Number(d.noteCount);
        });
        (adj.after?.denominations || []).forEach(d => {
          netDeltas[d.noteValue] = (netDeltas[d.noteValue] || 0) + Number(d.noteCount);
        });
        
        netCoinDelta -= Number(adj.before?.coins || 0);
        netCoinDelta += Number(adj.after?.coins || 0);
      });

      const denomMap = new Map();
      baseDenoms.forEach(d => denomMap.set(Number(d.noteValue), Number(d.noteCount)));

      // Apply deltas
      Object.entries(netDeltas).forEach(([noteValue, delta]) => {
        const val = Number(noteValue);
        const newCount = Math.max(0, (denomMap.get(val) || 0) + delta);
        denomMap.set(val, newCount);
      });

      baseDenoms = Array.from(denomMap.entries()).map(([noteValue, noteCount]) => ({
        noteValue,
        noteCount,
        totalAmount: noteValue * noteCount
      })).filter(d => d.noteCount > 0).sort((a, b) => b.noteValue - a.noteValue);

      baseCoins = Math.max(0, baseCoins + netCoinDelta);
    }
    
    return { denoms: baseDenoms, coins: baseCoins };
  })();

  const displayDenominationBreakdown = appliedAdjustments.denoms;
  const displayTotalCoins = appliedAdjustments.coins;

  const displayTotalFromDenominations = displayDenominationBreakdown.reduce(
    (sum, d) => sum + d.totalAmount, 0
  ) + displayTotalCoins;

  const openEditCashModal = (cash) => {
    const password = requestActionPassword('edit this cash entry');
    if (!password) return;
    setEditCashPassword(password);
    const denoms = { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 };
    (cash.denominations || []).forEach((d) => {
      if (denoms[d.noteValue] !== undefined) {
        denoms[d.noteValue] = Number(d.noteCount) || 0;
      }
    });

    setEditCashTarget(cash);
    setEditCashForm({
      customerName: cash.customerName || '',
      customerType: cash.customerType || 'Retailer',
      date: (cash.date || cash.collectionDate)
        ? new Date(cash.date || cash.collectionDate).toLocaleDateString('en-CA')
        : new Date().toLocaleDateString('en-CA'),
      billNumber: cash.billNumber || '',
      loadNumber: cash.loadNumber || '',
      denominations: denoms,
      coins: Number(cash.coins) || 0,
      remarks: cash.remarks || ''
    });
    setShowEditCashModal(true);
  };

  const handleDeleteCashEntry = async (cash) => {
    if (!cash?.canDelete || !cash?.editableType) return;
    
    const password = requestActionPassword('delete this cash entry');
    if (!password) return;

    const confirmed = window.confirm('Delete this cash entry? This action cannot be undone.');
    if (!confirmed) return;

    try {
      if (cash.editableType === 'ManualEntry' && cash.editableManualEntryId) {
        await api.delete(`/cash-collections/manual-cash-entry/${cash.editableManualEntryId}`, { data: { actionPassword: password } });
      } else if (cash.editableType === 'CreditPayment' && cash.editableCollectionId && cash.editablePaymentId) {
        await api.delete(`/cash-collections/credit-payment-entry/${cash.editableCollectionId}/${cash.editablePaymentId}`, { data: { actionPassword: password } });
      } else {
        toast.error('This entry cannot be deleted');
        return;
      }

      toast.success('Cash entry deleted successfully');
      fetchCashData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete entry');
    }
  };

  const handleSaveEditedCashEntry = async () => {
    if (!editCashTarget) return;
    if (!editCashForm.customerName.trim()) { toast.error('Customer name is required'); return; }
    if (!editCashForm.date) { toast.error('Date is required'); return; }

    const total = getEditCashTotal();
    if (total <= 0) { toast.error('Amount must be greater than 0'); return; }

    const denomArray = DENOM_NOTES
      .filter(n => Number(editCashForm.denominations[n]) !== 0)
      .map(n => ({ noteValue: n, noteCount: Number(editCashForm.denominations[n]), totalAmount: n * Number(editCashForm.denominations[n]) }));

    try {
      setEditCashSaving(true);

      if (editCashTarget.editableType === 'ManualEntry' && editCashTarget.editableManualEntryId) {
        await api.put(`/cash-collections/manual-cash-entry/${editCashTarget.editableManualEntryId}`, {
          actionPassword: editCashPassword,
          customerName: editCashForm.customerName.trim(),
          customerType: editCashForm.customerType,
          date: editCashForm.date,
          billNumber: editCashForm.billNumber,
          loadNumber: editCashForm.loadNumber,
          amount: total,
          denominations: denomArray,
          coins: Number(editCashForm.coins) || 0,
          remarks: editCashForm.remarks
        });
      } else if (editCashTarget.editableType === 'CreditPayment' && editCashTarget.editableCollectionId && editCashTarget.editablePaymentId) {
        await api.put(`/cash-collections/credit-payment-entry/${editCashTarget.editableCollectionId}/${editCashTarget.editablePaymentId}`, {
          actionPassword: editCashPassword,
          customerName: editCashForm.customerName.trim(),
          customerType: editCashForm.customerType,
          date: editCashForm.date,
          amount: editCashTarget.amount,
          denominations: denomArray,
          coins: Number(editCashForm.coins) || 0,
          remarks: editCashForm.remarks
        });
      } else {
        toast.error('This entry cannot be edited');
        return;
      }

      toast.success('Cash entry updated successfully');
      setShowEditCashModal(false);
      setEditCashTarget(null);
      fetchCashData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update entry');
    } finally {
      setEditCashSaving(false);
    }
  };

  const handleAddCounterCash = async () => {
    if (!addCashForm.customerName.trim()) { toast.error('Customer name is required'); return; }
    if (!addCashForm.date) { toast.error('Date is required'); return; }
    const total = getAddCashTotal();
    if (total <= 0) { toast.error('Amount must be greater than 0'); return; }
    try {
      setAddCashSaving(true);
      const denomArray = DENOM_NOTES.filter(n => Number(addCashForm.denominations[n]) !== 0)
        .map(n => ({ noteValue: n, noteCount: Number(addCashForm.denominations[n]), totalAmount: n * Number(addCashForm.denominations[n]) }));
      await api.post('/cash-collections/manual-cash-entry', {
        customerName: addCashForm.customerName.trim(),
        customerType: addCashForm.customerType,
        driverId: addCashForm.driverId || null,
        driverName: addCashForm.driverName || '',
        date: addCashForm.date,
        billNumber: addCashForm.billNumber,
        loadNumber: addCashForm.loadNumber,
        amount: total,
        denominations: denomArray,
        coins: Number(addCashForm.coins) || 0,
        remarks: addCashForm.remarks
      });
      toast.success('Counter cash entry added successfully');
      setShowAddCashModal(false);
      setAddCashForm({ customerName: '', customerType: 'Retailer', driverId: '', driverName: '', date: new Date().toLocaleDateString('en-CA'), billNumber: '', loadNumber: '', denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 }, coins: 0, remarks: '' });
      fetchCashData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to add cash entry');
    } finally {
      setAddCashSaving(false);
    }
  };

  useEffect(() => {
    fetchDrivers();
  }, []);

  useEffect(() => {
    const requestId = ++filterRequestRef.current;
    const activeFilters = { ...filters };
    const timer = setTimeout(() => {
      Promise.allSettled([
        fetchCashData(activeFilters, requestId),
        fetchExpenseDeductions(activeFilters, requestId),
        fetchDenomAdjustments(activeFilters, requestId)
      ]);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.driverId, filters.startDate, filters.endDate]);

  useEffect(() => {
    applyFilters();
  }, [cashData, filters.customerSearch, filters.billNumber]);

  useEffect(() => {
    if (sortConfig.key) {
      const sorted = [...filteredData].sort((a, b) => {
        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];
        
        if (sortConfig.key === 'date' || sortConfig.key === 'collectionDate') {
          aValue = new Date(aValue || a.date || a.collectionDate);
          bValue = new Date(bValue || b.date || b.collectionDate);
        }
        
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
      setFilteredData(sorted);
    }
  }, [sortConfig]);

  const fetchDrivers = async () => {
    try {
      const response = await api.get('/drivers');
      if (response.data.success) {
        const driverList = Array.isArray(response.data.data) ? response.data.data : 
                          Array.isArray(response.data.drivers) ? response.data.drivers : [];
        setDrivers(driverList);
      }
    } catch (error) {
      console.error('Error fetching drivers:', error);
      setDrivers([]);
    }
  };

  const fetchCashData = async (activeFilters = filters, requestId = null) => {
    const activeRequestId = requestId ?? ++filterRequestRef.current;
    try {
      setLoading(true);
      
      const params = new URLSearchParams();
      if (activeFilters.driverId) params.append('driverId', activeFilters.driverId);
      if (activeFilters.startDate) params.append('startDate', activeFilters.startDate);
      if (activeFilters.endDate) params.append('endDate', activeFilters.endDate);
      
      const response = await api.get(`/cash-collections/cash-allocations?${params}`);
      
      if (response.data.success && activeRequestId === filterRequestRef.current) {
        const data = response.data.data || {};
        const items = Array.isArray(data.items) ? data.items : 
                      Array.isArray(data) ? data : [];
        setCashData(items);
        setSummary(current => data.summary || current);
        setFilteredData(items);
      }
    } catch (error) {
      console.error('Error fetching cash data:', error);
      if (activeRequestId === filterRequestRef.current) {
        toast.error('Failed to load cash collections');
      }
    } finally {
      if (activeRequestId === filterRequestRef.current) setLoading(false);
    }
  };

  // Fetch expense deductions - respects date filters when applied
  const fetchDenomAdjustments = async (activeFilters = filters, requestId = filterRequestRef.current) => {
    try {
      const params = new URLSearchParams();
      if (activeFilters.startDate) params.append('startDate', activeFilters.startDate);
      if (activeFilters.endDate) params.append('endDate', activeFilters.endDate);
      const res = await api.get(`/cash-collections/denomination-adjustment?${params}`);
      if (res.data.success && requestId === filterRequestRef.current) setDenomAdjustments(res.data.data || []);
    } catch (e) {
      console.error('Error fetching denom adjustments:', e);
    }
  };

  const fetchExpenseDeductions = async (activeFilters = filters, requestId = filterRequestRef.current) => {
    try {
      // Build query params to match current date filter
      const params = new URLSearchParams();
      if (activeFilters.driverId) params.append('driverId', activeFilters.driverId);
      if (activeFilters.startDate) params.append('startDate', activeFilters.startDate);
      if (activeFilters.endDate) params.append('endDate', activeFilters.endDate);
      
      const response = await api.get(`/expenses/available-denominations?${params}`);
      
      if (response.data.success && response.data.data && requestId === filterRequestRef.current) {
        const data = response.data.data;
        // Convert 'used' counts to amounts for notes, and get coins total
        const denominationValues = {
          note2000: 2000, note500: 500, note200: 200, note100: 100,
          note50: 50, note20: 20, note10: 10
        };
        
        let totalExpenseAmount = 0;
        for (const key of Object.keys(denominationValues)) {
          totalExpenseAmount += (data.used[key] || 0) * denominationValues[key];
        }
        // Add coins used (already in amount form from coinsTotal)
        totalExpenseAmount += data.used.coinsTotal || 0;
        
        // Count expenses - use filtered count from the same response
        const cashExpenseCount = data.expenseCount || 0;
        
        setExpenseDeductions({
          totalAmount: data.totals.totalUsed || totalExpenseAmount,
          netAvailable: data.totals.totalAvailable,
          cashExpenseCount,
          denominationsUsed: {
            ...data.used,
            coins: data.used.coinsTotal || 0  // Map coinsTotal to coins for display
          }
        });
      }
    } catch (error) {
      console.error('Error fetching expense deductions:', error);
      if (requestId === filterRequestRef.current) setExpenseDeductions(null);
    }
  };

  const applyFilters = () => {
    if (!Array.isArray(cashData)) {
      setFilteredData([]);
      return;
    }
    let filtered = [...cashData];
    
    if (filters.customerSearch) {
      const search = filters.customerSearch.toLowerCase();
      filtered = filtered.filter(item => 
        item.customerName?.toLowerCase().includes(search) ||
        item.customerPhone?.includes(search) ||
        item.driverName?.toLowerCase().includes(search)
      );
    }
    
    if (filters.billNumber) {
      const search = filters.billNumber.toLowerCase();
      filtered = filtered.filter(item => 
        item.billNumber?.toLowerCase().includes(search) ||
        item.pickListNumber?.toLowerCase().includes(search)
      );
    }
    
    setFilteredData(filtered);
  };

  const groupByDate = (items) => {
    if (!Array.isArray(items)) return [];
    const grouped = {};
    items.forEach(item => {
      const date = item.date || new Date(item.collectionDate).toISOString().split('T')[0];
      if (!grouped[date]) {
        grouped[date] = {
          date,
          items: [],
          totalCash: 0
        };
      }
      grouped[date].items.push(item);
      grouped[date].totalCash += item.amount || 0;
    });
    
    return Object.values(grouped).sort((a, b) => new Date(b.date) - new Date(a.date));
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN')}`;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const isSingleDayFilter = Boolean(filters.startDate && filters.endDate && filters.startDate === filters.endDate);

  const getLatestApplicableAdjustment = () => {
    if (!isSingleDayFilter) return null;
    return Array.isArray(denomAdjustments) && denomAdjustments.length > 0 ? denomAdjustments[0] : null;
  };

  const downloadDenominationBreakdown = () => {
    try {
      if (!displayDenominationBreakdown || displayDenominationBreakdown.length === 0) {
        toast.error('No denomination data available to download');
        return;
      }

      // Build denomination data
      const expenseKeyMap = {
        2000: 'note2000', 500: 'note500', 200: 'note200', 100: 'note100',
        50: 'note50', 20: 'note20', 10: 'note10'
      };

      const denomsByValue = new Map(
        (displayDenominationBreakdown || []).map((d) => [Number(d.noteValue), { ...d }])
      );

      const denomsToRender = [...denomsByValue.values()].sort((a, b) => b.noteValue - a.noteValue);

      // Generate HTML content
      const today = new Date();
      const dateStr = today.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const timeStr = today.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

      let denomRows = '';
      let totalAmount = 0;

      denomsToRender.forEach((denom) => {
        const expenseKey = expenseKeyMap[denom.noteValue];
        const expenseCount = Number(expenseDeductions?.denominationsUsed?.[expenseKey] || 0);
        const baseCount = Number(denom.noteCount || 0);
        const netCount = baseCount - expenseCount;
        const netAmount = netCount * denom.noteValue;

        denomRows += `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: center; font-size: 14px;">₹${denom.noteValue}</td>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: center; font-size: 14px;">${netCount}</td>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: right; font-size: 14px; font-weight: bold;">₹${netAmount.toLocaleString('en-IN')}</td>
          </tr>
        `;
        totalAmount += netAmount;
      });

      // Add coins if applicable
      if (displayTotalCoins > 0) {
        const coinsExpenseUsed = expenseDeductions?.denominationsUsed?.coins || 0;
        const netCoins = Math.max(0, displayTotalCoins - coinsExpenseUsed);

        denomRows += `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: center; font-size: 14px;">Coins</td>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: center; font-size: 14px;">-</td>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: right; font-size: 14px; font-weight: bold;">₹${netCoins.toLocaleString('en-IN')}</td>
          </tr>
        `;
        totalAmount += netCoins;
      }

      const netAvailable = expenseDeductions?.netAvailable ?? displayTotalFromDenominations ?? 0;

      const htmlContent = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Denomination Breakdown - Mahavir</title>
          <style>
            /* Strong, print-friendly styling for PDF export */
            body {
              font-family: Arial, Helvetica, sans-serif;
              margin: 0;
              padding: 20px;
              background-color: #ffffff;
              color: #000;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .container {
              max-width: 700px;
              margin: 0 auto;
              background-color: #ffffff;
              padding: 20px;
              border: 2px solid #000;
              box-shadow: none;
            }
            .header {
              text-align: center;
              margin-bottom: 18px;
              padding-bottom: 12px;
              border-bottom: 2px solid #000;
            }
            .header h1 {
              margin: 0;
              font-size: 26px;
              font-weight: 800;
              color: #000;
              letter-spacing: 1px;
            }
            .header p {
              margin: 6px 0 0 0;
              font-size: 13px;
              color: #000;
              font-weight: 700;
            }
            .date-time {
              text-align: right;
              margin-bottom: 10px;
              font-size: 12px;
              color: #000;
              font-weight: 700;
            }
            .title {
              font-size: 16px;
              font-weight: 800;
              margin-bottom: 12px;
              color: #000;
              text-align: center;
              background: #f8f8f8;
              padding: 8px 12px;
              border: 1px solid #000;
              display: inline-block;
            }
            .breakdown-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 14px;
            }
            .breakdown-table th,
            .breakdown-table td {
              padding: 10px 8px;
              border: 1px solid #000;
              font-size: 14px;
            }
            .breakdown-table th {
              background-color: #e9e9e9;
              text-align: center;
              font-weight: 800;
            }
            .breakdown-table td {
              background-color: #fff;
              font-weight: 700;
            }
            .denom-value {
              text-align: left;
              font-weight: 800;
            }
            .quantity {
              text-align: center;
              font-weight: 700;
            }
            .amount {
              text-align: right;
              font-weight: 800;
            }
            .total-section {
              margin-top: 20px;
              padding-top: 12px;
              border-top: 2px solid #000;
            }
            .total-row {
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 16px;
              font-weight: 900;
              margin-bottom: 8px;
            }
            .total-label { color: #000; }
            .total-amount { color: #000; font-size: 18px; }
            .footer {
              margin-top: 18px;
              padding-top: 10px;
              border-top: 1px solid #000;
              text-align: center;
              font-size: 11px;
              color: #000;
              font-weight: 700;
            }
            @media print {
              body { background-color: #ffffff; }
              .container { border: 2px solid #000; box-shadow: none; }
              .breakdown-table th, .breakdown-table td { border: 1px solid #000; }
              .title { background: #fff; }
              * { color: #000 !important; }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>MAHAVIR</h1>
              <p>Denomination Breakdown Report</p>
                 <div class="date-time">
              <strong>${dateStr} | ${timeStr}</strong>
            </div>
            </div>
            
         


            <table class="breakdown-table">
              <thead>
                <tr>
                  <th>Denomination</th>
                  <th>Quantity (pcs)</th>
                  <th>Total Amount</th>
                </tr>
              </thead>
              <tbody>
                ${denomRows}
              </tbody>
            </table>

            <div class="total-section">
              <div class="total-row">
                <span class="total-label">Net Available:</span>
                <span class="total-amount">₹${netAvailable.toLocaleString('en-IN')}</span>
              </div>
            </div>

          </div>
        </body>
        </html>
      `;

      // Render the HTML off-screen at full A4 width (794px ≈ 210mm @ 96dpi) so
      // html2canvas gets a properly laid-out document — not a squished 0×0 one.
      const printFrame = document.createElement('iframe');
      printFrame.style.position = 'fixed';
      printFrame.style.left = '-9999px';
      printFrame.style.top = '0';
      printFrame.style.width = '794px';   // A4 width at screen resolution
      printFrame.style.height = '1123px'; // A4 height (will auto-expand)
      printFrame.style.border = 'none';
      printFrame.style.opacity = '0';
      printFrame.style.pointerEvents = 'none';
      document.body.appendChild(printFrame);
      const frameDoc = printFrame.contentWindow.document;
      frameDoc.open();
      frameDoc.write(htmlContent);
      frameDoc.close();
      // Longer delay so fonts / layout fully settle inside the iframe
      setTimeout(() => {
        const docBody = printFrame.contentWindow.document.body;
        html2canvas(docBody, {
          scale: 2,
          useCORS: true,
          width: 794,
          windowWidth: 794
        }).then(canvas => {
          const imgData = canvas.toDataURL('image/png');
          const pdf = new jsPDF('p', 'mm', 'a4');
          const pdfWidth = pdf.internal.pageSize.getWidth();   // 210mm
          const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

          // If content overflows one page, add extra pages
          const pageHeight = pdf.internal.pageSize.getHeight(); // 297mm
          if (pdfHeight <= pageHeight) {
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
          } else {
            let yOffset = 0;
            while (yOffset < pdfHeight) {
              pdf.addImage(imgData, 'PNG', 0, -yOffset, pdfWidth, pdfHeight);
              yOffset += pageHeight;
              if (yOffset < pdfHeight) pdf.addPage();
            }
          }

          pdf.save(`denomination_breakdown_${new Date().toISOString().split('T')[0]}.pdf`);
          document.body.removeChild(printFrame);
          toast.success('PDF downloaded successfully');
        }).catch(err => {
          console.error('PDF Generation Error:', err);
          toast.error('Failed to generate PDF');
          document.body.removeChild(printFrame);
        });
      }, 600);
    } catch (error) {
      console.error('Error downloading denomination breakdown:', error);
      toast.error('Failed to download denomination breakdown');
    }
  };

  const getStatusBadge = (item) => {
    if (item.isSegregated) {
      return <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 rounded-md">Allocated</span>;
    }
    return <span className="px-2 py-0.5 bg-amber-50 text-amber-700 text-xs font-semibold border border-amber-200 rounded-md">Pending</span>;
  };

  const handleViewDetails = (cash) => {
    setSelectedCash(cash);
    setShowDetailsModal(true);
  };

  const getDenominationBreakdown = (denominations, coins = 0) => {
    if ((!denominations || denominations.length === 0) && !coins) return '-';
    let result = denominations ? denominations.map(d => `₹${d.noteValue}×${d.noteCount}`).join(', ') : '';
    if (coins !== 0) {
      result += result ? `, Coins ₹${coins}` : `Coins ₹${coins}`;
    }
    return result || '-';
  };

  // Open denomination edit modal — pre-populate with current breakdown
  const openDenomEditModal = () => {
    const allNotes = [2000, 500, 200, 100, 50, 20, 10];
    const currentCounts = {};
    allNotes.forEach(n => { currentCounts[n] = 0; });

    if (displayDenominationBreakdown) {
      for (const d of displayDenominationBreakdown) {
        // Apply expense deductions to show net counts
        // NOTE: Allow negative values (e.g., -1 pcs for ₹10 if denominations are short)
        const expenseKeyMap = { 2000: 'note2000', 500: 'note500', 200: 'note200', 100: 'note100', 50: 'note50', 20: 'note20', 10: 'note10' };
        const expKey = expenseKeyMap[d.noteValue];
        const expCount = expenseDeductions?.denominationsUsed?.[expKey] || 0;
        currentCounts[d.noteValue] = (d.noteCount || 0) - expCount;
      }
    }

    const coinsExpUsed = expenseDeductions?.denominationsUsed?.coins || 0;
    const netCoins = (displayTotalCoins || 0) - coinsExpUsed;

    setDenomOriginalData({ counts: { ...currentCounts }, coins: netCoins });
    setDenomEditData({ ...currentCounts });
    setDenomEditCoins(netCoins);
    setDenomEditName('');
    setDenomEditRemarks('');
    setShowDenomEditModal(true);
  };

  const getDenomEditTotal = () => {
    let total = 0;
    for (const [note, count] of Object.entries(denomEditData)) {
      total += Number(note) * Number(count || 0);
    }
    total += Number(denomEditCoins || 0);
    return total;
  };

  const getDenomOriginalTotal = () => {
    if (!denomOriginalData) return 0;
    let total = 0;
    for (const [note, count] of Object.entries(denomOriginalData.counts)) {
      total += Number(note) * Number(count || 0);
    }
    total += Number(denomOriginalData.coins || 0);
    return total;
  };

  const handleDenomEditSave = async () => {
    const newTotal = getDenomEditTotal();
    const origTotal = getDenomOriginalTotal();
    
    if (newTotal !== origTotal) {
      toast.error(`Total mismatch! New: ₹${newTotal.toLocaleString()} vs Original: ₹${origTotal.toLocaleString()}. Totals must match.`);
      return;
    }
    if (!denomEditName.trim()) {
      toast.error('Please enter the name of who is making this adjustment');
      return;
    }

    const beforeDenoms = Object.entries(denomOriginalData.counts)
      .filter(([_, count]) => count > 0)
      .map(([noteValue, noteCount]) => ({ noteValue: Number(noteValue), noteCount: Number(noteCount) }));
    
    const afterDenoms = Object.entries(denomEditData)
      .filter(([_, count]) => Number(count) > 0)
      .map(([noteValue, noteCount]) => ({ noteValue: Number(noteValue), noteCount: Number(noteCount) }));

    try {
      setDenomEditSaving(true);
      await api.post('/cash-collections/denomination-adjustment', {
        adjustedByName: denomEditName.trim(),
        before: { denominations: beforeDenoms, coins: denomOriginalData.coins },
        after: { denominations: afterDenoms, coins: Number(denomEditCoins || 0) },
        remarks: denomEditRemarks.trim(),
        adjustmentDate: new Date().toISOString()
      });
      toast.success('Denomination adjustment saved successfully');
      setShowDenomEditModal(false);
      fetchCashData();
      fetchExpenseDeductions();
      fetchDenomAdjustments();
    } catch (error) {
      console.error('Error saving denomination adjustment:', error);
      toast.error(error.response?.data?.message || 'Failed to save adjustment');
    } finally {
      setDenomEditSaving(false);
    }
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const SortIcon = ({ columnKey }) => {
    if (sortConfig.key !== columnKey) return <FaSort className="text-slate-400" />;
    return sortConfig.direction === 'asc' ? 
      <FaSortUp className="text-indigo-600" /> : 
      <FaSortDown className="text-indigo-600" />;
  };

  const renderDayWiseView = () => {
    const groupedData = groupByDate(filteredData);
    
    return (
      <div className="space-y-2">
        {groupedData.length === 0 ? (
          <div className="text-center py-12 bg-white border border-slate-200 rounded-lg shadow-sm">
            <FaMoneyBillWave className="mx-auto text-4xl text-slate-300 mb-4" />
            <p className="text-slate-500">No cash records found</p>
            <p className="text-slate-400 text-sm mt-1">Try adjusting your filters</p>
          </div>
        ) : (
          groupedData.map((dayGroup) => (
            <div key={dayGroup.date} className="bg-white border border-slate-200 rounded-lg shadow-sm">
              <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 flex justify-between items-center rounded-t-lg">
                <div className="flex items-center gap-2">
                  <FaCalendarDay className="text-sm text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-700">{formatDate(dayGroup.date)}</h3>
                  <span className="text-xs text-slate-500">({dayGroup.items.length} entries)</span>
                </div>
                <div className="text-xs font-bold text-slate-800">
                  Total: {formatCurrency(dayGroup.totalCash)}
                </div>
              </div>
              
              <div className="divide-y divide-slate-100">
                {dayGroup.items.map((cash, idx) => (
                  <div 
                    key={cash.id || cash._id || idx} 
                    className="px-4 py-2 hover:bg-indigo-50/40 cursor-pointer grid grid-cols-12 gap-2 items-center text-xs"
                    onClick={() => handleViewDetails(cash)}
                  >
                    <div className="col-span-3">
                      <div className="font-medium text-slate-800">{cash.customerName || cash.shopName || '-'}</div>
                      {cash.driverName && <div className="text-[10px] text-indigo-600 font-semibold">Driver: {cash.driverName}</div>}
                      {cash.customerPhone && <div className="text-[10px] text-slate-500">{cash.customerPhone}</div>}
                    </div>
                    <div className="col-span-2 text-slate-600">{cash.billNumber || cash.pickListNumber || '-'}</div>
                    <div className="col-span-2 text-slate-600">{cash.loadNumber || '-'}</div>
                    <div className="col-span-2 text-slate-600">{cash.customerType || cash.shopType || cash.billType || '-'}</div>
                    <div className="col-span-2">{getStatusBadge(cash)}</div>
                    <div className="col-span-1 text-right font-bold text-slate-800">{formatCurrency(cash.amount)}</div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    );
  };

  const renderOverallView = () => {
    return (
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
        <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 rounded-t-lg">
          <div className="grid grid-cols-12 gap-2 px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <div className="col-span-2">TYPE</div>
            <div className="col-span-2">PL NO / LOAD</div>
            <div className="col-span-2 flex items-center gap-1">
              <span>DATE</span>
              <button onClick={() => handleSort('date')}><SortIcon columnKey="date" /></button>
            </div>
            <div className="col-span-2 flex items-center gap-1">
              <span>CUSTOMER / DRIVER</span>
              <button onClick={() => handleSort('customerName')}><SortIcon columnKey="customerName" /></button>
            </div>
            <div className="col-span-1">DENOMS</div>
            <div className="col-span-1 flex items-center gap-1 justify-end">
              <span>AMOUNT</span>
              <button onClick={() => handleSort('amount')}><SortIcon columnKey="amount" /></button>
            </div>
            <div className="col-span-2 text-right">ACTIONS</div>
          </div>
        </div>
        
        <div className="divide-y divide-slate-100">
          {filteredData.length === 0 ? (
            <div className="text-center py-12">
              <FaMoneyBillWave className="mx-auto text-4xl text-slate-300 mb-4" />
              <p className="text-slate-500">No cash records found</p>
              <p className="text-slate-400 text-sm mt-1">Try adjusting your filters</p>
            </div>
          ) : (
            filteredData.map((cash, idx) => (
              <div 
                key={cash.id || cash._id || idx}
                className="grid grid-cols-12 gap-2 px-4 py-2 hover:bg-indigo-50/40 cursor-pointer text-xs"
                onClick={() => handleViewDetails(cash)}
              >
                <div className="col-span-2 self-center">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    cash.source === 'Picklist' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                    cash.source === 'Manual' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                    cash.source === 'CounterSale' ? 'bg-green-50 text-green-700 border border-green-200' :
                    cash.source === 'CreditReceived' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                    cash.source === 'BounceReceived' ? 'bg-red-50 text-red-700 border border-red-200' :
                    'bg-slate-50 text-slate-600 border border-slate-200'
                  }`}>{cash.customerType || cash.source || '-'}</span>
                </div>
                <div className="col-span-2 self-center">
                  {(cash.billNumber || cash.pickListNumber) ? (
                    <div className="font-medium text-slate-800 truncate" title={cash.billNumber || cash.pickListNumber}>{cash.billNumber || cash.pickListNumber}</div>
                  ) : null}
                  {cash.loadNumber && <div className="text-[10px] text-slate-500 truncate" title={cash.loadNumber}>Load: {cash.loadNumber}</div>}
                  {!cash.billNumber && !cash.pickListNumber && !cash.loadNumber && <span className="text-slate-400">-</span>}
                </div>
                <div className="col-span-2 text-slate-600 self-center">{formatDate(cash.date || cash.collectionDate)}</div>
                <div className="col-span-2 self-center">
                  <div className="font-medium text-slate-800">{cash.customerName || cash.shopName || '-'}</div>
                  {cash.driverName && <div className="text-[10px] text-indigo-600 font-semibold">Driver: {cash.driverName}</div>}
                  {cash.customerPhone && <div className="text-[10px] text-slate-500">{cash.customerPhone}</div>}
                </div>
                <div className="col-span-1 text-[10px] text-slate-500 self-center">
                  {cash.denominations && cash.denominations.length > 0 || cash.coins !== 0 ? (
                    <>
                      {getDenominationBreakdown(cash.denominations, cash.coins)}
                      {cash.isCombinedDenominations && (
                        <span className="ml-1 text-[8px] text-amber-500 font-medium">(Combined)</span>
                      )}
                    </>
                  ) : cash.isCombinedDenominations ? (
                    <span className="text-[8px] text-amber-500 font-medium">(Combined)</span>
                  ) : (
                    '-'
                  )}
                </div>
                <div className="col-span-1 text-right font-bold text-slate-800 self-center">{formatCurrency(cash.amount)}</div>
                <div className="col-span-2 flex justify-end gap-1.5 self-center">
                  {cash.canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditCashModal(cash);
                      }}
                      className="px-2 py-1 text-[10px] font-bold border border-indigo-200 bg-indigo-50 text-indigo-700 rounded hover:bg-indigo-100"
                      title="Edit cash entry"
                    >
                      <FaEdit className="inline mr-1" />
                      Edit
                    </button>
                  )}
                  {cash.canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCashEntry(cash);
                      }}
                      className="px-2 py-1 text-[10px] font-bold border border-red-200 bg-red-50 text-red-700 rounded hover:bg-red-100"
                      title="Delete cash entry"
                    >
                      <FaTrash className="inline mr-1" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50/50 p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-200">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <FaMoneyBillWave className="text-indigo-600" />
          Cash Collections
        </h1>
        <div className="text-xs text-slate-600 bg-white px-3 py-1.5 border border-slate-200 rounded-lg shadow-sm">
          {new Date().toLocaleDateString('en-IN')}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-6 gap-3 mb-4">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Cash Collected</div>
          <div className="text-xl font-bold text-emerald-600">{formatCurrency(summary.totalCashAllocated)}</div>
        </div>
        {/*
        {expenseDeductions && expenseDeductions.totalAmount > 0 && (
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Expenses Deducted</div>
            <div className="text-xl font-bold text-red-600">-{formatCurrency(expenseDeductions.totalAmount)}</div>
            <div className="text-[10px] text-slate-500">{expenseDeductions.cashExpenseCount} cash expenses</div>
          </div>
        )}
        */}
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Net Cash Available</div>
          <div className="text-xl font-bold text-indigo-600">
            {formatCurrency(expenseDeductions?.netAvailable ?? displayTotalFromDenominations ?? summary.totalCashAllocated ?? 0)}
            {/* Previous logic (kept commented): formatCurrency((summary.totalCashAllocated || 0) - (expenseDeductions?.totalAmount || 0)) */}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Allocations</div>
          <div className="text-xl font-bold text-slate-800">{summary.totalItems || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Segregated</div>
          <div className="text-xl font-bold text-slate-800">{summary.segregatedCount || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Pending</div>
          <div className="text-xl font-bold text-amber-600">{summary.pendingBifurcationCount || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            <FaCoins className="text-amber-500" /> Coins
          </div>
          <div className="text-xl font-bold text-slate-800">{formatCurrency(displayTotalCoins || 0)}</div>
        </div>
      </div>

      {/* Denomination Breakdown with Expense Deductions */}
      {displayDenominationBreakdown && Array.isArray(displayDenominationBreakdown) && displayDenominationBreakdown.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 mb-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <FaMoneyBillWave className="text-indigo-500" />
              Denomination Breakdown
              {/*
              {expenseDeductions && expenseDeductions.totalAmount > 0 && (
                <span className="ml-2 text-slate-500 normal-case">(After expense deductions: -₹{expenseDeductions.totalAmount.toLocaleString('en-IN')})</span>
              )}
              */}
            </div>
            <div className="text-xs text-slate-700 flex items-center gap-2">
              Net Available: <span className="font-bold">{formatCurrency(expenseDeductions?.netAvailable ?? displayTotalFromDenominations ?? 0)}</span>
              {/* Previous logic (kept commented): formatCurrency((summary.totalFromDenominations || 0) - (expenseDeductions?.totalAmount || 0)) */}
              <button
                onClick={downloadDenominationBreakdown}
                className="ml-2 px-2.5 py-1 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-lg text-[11px] font-semibold hover:bg-emerald-100 transition-colors flex items-center gap-1"
                title="Download denomination breakdown"
              >
                <FaDownload className="text-[10px]" />
                Download
              </button>
              <button
                onClick={openDenomEditModal}
                className="px-2.5 py-1 bg-indigo-50 text-indigo-600 border border-indigo-200 rounded-lg text-[11px] font-semibold hover:bg-indigo-100 transition-colors flex items-center gap-1"
                title="Adjust denominations (swap notes, same total)"
              >
                <FaEdit className="text-[10px]" />
                Edit
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(() => {
              const expenseKeyMap = {
                2000: 'note2000', 500: 'note500', 200: 'note200', 100: 'note100',
                50: 'note50', 20: 'note20', 10: 'note10'
              };

              const denomsByValue = new Map(
                (displayDenominationBreakdown || []).map((d) => [Number(d.noteValue), { ...d }])
              );

              // Include denominations that exist only as expense movement (e.g. returned change +1 note20).
              Object.entries(expenseKeyMap).forEach(([noteValueStr, expenseKey]) => {
                const noteValue = Number(noteValueStr);
                const expenseCount = Number(expenseDeductions?.denominationsUsed?.[expenseKey] || 0);
                if (!denomsByValue.has(noteValue) && expenseCount !== 0) {
                  denomsByValue.set(noteValue, {
                    noteValue,
                    noteCount: 0,
                    totalAmount: 0
                  });
                }
              });

              const denomsToRender = [...denomsByValue.values()].sort((a, b) => b.noteValue - a.noteValue);

              return denomsToRender.map((denom) => {
                const expenseKey = expenseKeyMap[denom.noteValue];
                const expenseCount = Number(expenseDeductions?.denominationsUsed?.[expenseKey] || 0);
                const baseCount = Number(denom.noteCount || 0);
                const netCount = baseCount - expenseCount;
                const netAmount = netCount * denom.noteValue;
                const movementLabel = expenseCount > 0
                  ? `-${expenseCount}`
                  : `+${Math.abs(expenseCount)}`;

                return (
                  <div key={denom.noteValue} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-center min-w-[70px]">
                    <div className="text-[10px] text-slate-500">₹{denom.noteValue}</div>
                    {expenseCount !== 0 ? (
                      <>
                        <div className="text-[9px] text-slate-400 line-through">{baseCount} pcs</div>
                        <div className="text-sm font-bold text-slate-800">{netCount} pcs</div>
                        <div className={`text-[9px] ${expenseCount > 0 ? 'text-red-400' : 'text-emerald-600'}`}>{movementLabel}</div>
                      </>
                    ) : (
                      <div className="text-sm font-bold text-slate-800">{baseCount} pcs</div>
                    )}
                    <div className="text-[10px] text-slate-600">{formatCurrency(netAmount)}</div>
                  </div>
                );
              });
            })()}
            {displayTotalCoins > 0 && (() => {
              // Calculate coins expense deduction - denominationsUsed.coins is total amount used
              const coinsExpenseUsed = expenseDeductions?.denominationsUsed?.coins || 0;
              const netCoins = Math.max(0, displayTotalCoins - coinsExpenseUsed);
              const baseCoins = displayTotalCoins;
              
              return (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-center min-w-[70px]">
                  <div className="text-[10px] text-amber-600">Coins</div>
                  {coinsExpenseUsed > 0 ? (
                    <>
                      <div className="text-[9px] text-slate-400 line-through">{formatCurrency(baseCoins)}</div>
                      <div className="text-sm font-bold text-slate-800">{formatCurrency(netCoins)}</div>
                      <div className="text-[9px] text-red-400">-{formatCurrency(coinsExpenseUsed)}</div>
                    </>
                  ) : (
                    <div className="text-sm font-bold text-slate-800">{formatCurrency(displayTotalCoins)}</div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Adjustment History */}
          {denomAdjustments.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                <FaHistory className="text-slate-400" />
                Denomination Adjustments
              </div>
              <div className="space-y-1.5">
                {denomAdjustments.map((adj) => {
                  const date = new Date(adj.createdAt);
                  const dateStr = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                  const timeStr = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
                  return (
                    <div key={adj._id} className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-indigo-700">{adj.adjustedByName}</span>
                          <span className="text-slate-400">{dateStr} {timeStr}</span>
                          {adj.remarks && <span className="text-slate-500 italic">"{adj.remarks}"</span>}
                        </div>
                        <span className="font-semibold text-emerald-600">₹{(adj.after?.total || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex gap-4 mt-1">
                        <div className="text-slate-500">
                          <span className="font-medium">Before: </span>
                          {(adj.before?.denominations || []).filter(d => d.noteCount > 0).map(d => `₹${d.noteValue}×${d.noteCount}`).join(', ') || '—'}
                          {(adj.before?.coins || 0) > 0 ? ` + Coins ₹${adj.before.coins}` : ''}
                        </div>
                        <div className="text-slate-700">
                          <span className="font-medium">After: </span>
                          {(adj.after?.denominations || []).filter(d => d.noteCount > 0).map(d => `₹${d.noteValue}×${d.noteCount}`).join(', ') || '—'}
                          {(adj.after?.coins || 0) > 0 ? ` + Coins ₹${adj.after.coins}` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* View Tabs and Filters */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex gap-1">
          {/* <button
            onClick={() => setActiveView('daywise')}
            className={`px-4 py-1.5 text-xs font-bold flex items-center gap-1 border rounded-lg transition-colors ${
              activeView === 'daywise'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FaCalendarDay className="text-xs" />
            Day-wise
          </button> */}
          <button
            onClick={() => setActiveView('overall')}
            className={`px-4 py-1.5 text-xs font-bold flex items-center gap-1 border rounded-lg transition-colors ${
              activeView === 'overall'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FaList className="text-xs" />
            Overall
          </button>
        </div>
        
        <div className="flex gap-2">
          <button
            onClick={() => setShowAddCashModal(true)}
            className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white border border-green-700 rounded-lg text-xs font-bold shadow-sm flex items-center gap-1 transition-colors"
          >
            <FaPlus className="text-xs" />
            Add Counter Cash
          </button>
          <button
            onClick={fetchCashData}
            className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 shadow-sm flex items-center gap-1"
          >
            <FaDownload className="text-xs" />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 mb-3">
        <div className="grid grid-cols-5 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver</label>
            <select
              value={filters.driverId}
              onChange={(e) => setFilters({ ...filters, driverId: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">All Drivers</option>
              {Array.isArray(drivers) && drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">From</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">To</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer</label>
            <input
              type="text"
              value={filters.customerSearch}
              onChange={(e) => setFilters({ ...filters, customerSearch: e.target.value })}
              placeholder="Search..."
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Number</label>
            <input
              type="text"
              value={filters.billNumber}
              onChange={(e) => setFilters({ ...filters, billNumber: e.target.value })}
              placeholder="Search..."
              className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center items-center py-8">
          <div className="animate-spin h-8 w-8 border-2 border-slate-200 border-t-indigo-600 rounded-full"></div>
        </div>
      ) : (
        <>
          {activeView === 'daywise' ? renderDayWiseView() : renderOverallView()}
        </>
      )}

      {/* Details Modal */}
      {showDetailsModal && selectedCash && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-slate-50 to-slate-100">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <FaFileInvoice className="text-indigo-600" />
                Cash Allocation Details
              </h3>
              <button 
                onClick={() => setShowDetailsModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-4">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Description</div>
                    <div className="text-sm font-bold text-slate-800">{selectedCash.customerName}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver</div>
                    <div className="text-sm font-bold text-indigo-600">{selectedCash.driverName || '-'}</div>
                  </div>
                  {selectedCash.customerPhone && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer Phone</div>
                    <div className="text-sm font-bold text-slate-800">{selectedCash.customerPhone}</div>
                  </div>
                  )}
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Type</div>
                    <div className="text-sm font-bold text-slate-800">{selectedCash.customerType || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date</div>
                    <div className="text-sm font-bold text-slate-800">{formatDate(selectedCash.date || selectedCash.collectionDate)}</div>
                  </div>
                  {selectedCash.billNumber && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill / Picklist Number</div>
                    <div className="text-sm font-bold text-slate-800">{selectedCash.billNumber}</div>
                  </div>
                  )}
                  {selectedCash.loadNumber && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Load Number</div>
                    <div className="text-sm font-bold text-slate-800">{selectedCash.loadNumber}</div>
                  </div>
                  )}
                </div>
                
                <div className="border-t border-slate-200 pt-3">
                  <h4 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Cash Amount</h4>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xl font-bold text-emerald-600">{formatCurrency(selectedCash.amount)}</div>
                  </div>
                </div>

                {(selectedCash.denominations && selectedCash.denominations.length > 0) || selectedCash.coins > 0 ? (
                  <div className="border-t border-slate-200 pt-3">
                    <h4 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <FaCoins className="text-amber-500" />
                      Denomination Breakdown
                    </h4>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="grid grid-cols-4 gap-2">
                        {selectedCash.denominations && selectedCash.denominations.map((denom, idx) => (
                          <div key={idx} className="bg-white rounded-lg border border-slate-200 p-2">
                            <div className="font-bold text-slate-800">₹{denom.noteValue}</div>
                            <div className="text-xs text-slate-500">×{denom.noteCount} = ₹{denom.totalValue}</div>
                          </div>
                        ))}
                        {selectedCash.coins > 0 && (
                          <div className="bg-white rounded-lg border border-slate-200 p-2">
                            <div className="font-bold text-slate-800">Coins</div>
                            <div className="text-xs text-slate-500">₹{selectedCash.coins}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* {selectedCash.remarks && (
                  <div className="border-t border-gray-300 pt-3">
                    <h4 className="text-xs font-bold text-gray-900 mb-2">Remarks</h4>
                    <div className="bg-gray-50 border border-gray-400 p-3">
                      <p className="text-xs text-gray-700 italic">"{selectedCash.remarks}"</p>
                    </div>
                  </div>
                )} */}
                
                {/* <div className="border-t border-gray-300 pt-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-900">Status</h4>
                    {getStatusBadge(selectedCash)}
                  </div>
                </div> */}
              </div>
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 rounded-b-lg">
              <button
                onClick={() => navigate(`/collections/${selectedCash.collectionId}`)}
                className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors flex items-center gap-1 rounded-lg shadow-sm"
              >
                <FaHistory />
                View Collection
              </button>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="px-3 py-1.5 bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200 transition-colors border border-slate-200 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Denomination Edit Modal — Vertical Layout */}
      {showDenomEditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-[380px] max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-indigo-50 to-slate-50 flex items-center justify-between rounded-t-xl">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <FaEdit className="text-indigo-600" />
                Adjust Denominations
              </h3>
              <button onClick={() => setShowDenomEditModal(false)} className="text-slate-400 hover:text-slate-600">
                <FaTimes />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Name dropdown */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Adjusted By *</label>
                <select
                  value={denomEditName}
                  onChange={(e) => setDenomEditName(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                  autoFocus
                >
                  <option value="">-- Select Name --</option>
                  {STAFF_NAMES.map(name => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>

              {/* Total display — shows match/mismatch */}
              {(() => {
                const origTotal = getDenomOriginalTotal();
                const newTotal = getDenomEditTotal();
                const isMatch = origTotal === newTotal;
                return (
                  <div className={`rounded-lg p-2.5 border text-center ${isMatch ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Total</div>
                    <div className={`text-lg font-bold ${isMatch ? 'text-emerald-600' : 'text-red-600'}`}>
                      {formatCurrency(newTotal)}
                    </div>
                    {!isMatch && (
                      <div className="text-[10px] text-red-500 font-medium mt-0.5">
                        Must equal {formatCurrency(origTotal)} (diff: {(newTotal - origTotal) > 0 ? '+' : ''}{formatCurrency(newTotal - origTotal)})
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Denomination rows — vertical stack */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Notes</div>
                {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => {
                  const count = Number(denomEditData[noteValue] || 0);
                  const origCount = denomOriginalData?.counts?.[noteValue] || 0;
                  const changed = count !== origCount;
                  const isNegative = count < 0;
                  return (
                    <div key={noteValue} className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${isNegative ? 'bg-red-50 border-red-200' : changed ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-100'}`}>
                      <div className="w-14 text-sm font-bold text-slate-700">₹{noteValue}</div>
                      <div className="flex items-center gap-1.5 flex-1">
                        <button
                          onClick={() => setDenomEditData(prev => ({ ...prev, [noteValue]: (Number(prev[noteValue]) || 0) - 1 }))}
                          className="w-7 h-7 flex items-center justify-center bg-white border border-slate-300 rounded-md text-slate-600 hover:bg-red-50 hover:border-red-300 hover:text-red-600 font-bold text-sm"
                        >−</button>
                        <input
                          type="number"
                          value={denomEditData[noteValue] || 0}
                          onChange={(e) => setDenomEditData(prev => ({ ...prev, [noteValue]: Number(e.target.value) || 0 }))}
                          className={`w-16 text-center border rounded-md px-1 py-1 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${isNegative ? 'bg-red-50 border-red-300' : 'bg-white border-slate-200'}`}
                        />
                        <button
                          onClick={() => setDenomEditData(prev => ({ ...prev, [noteValue]: (Number(prev[noteValue]) || 0) + 1 }))}
                          className="w-7 h-7 flex items-center justify-center bg-white border border-slate-300 rounded-md text-slate-600 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-600 font-bold text-sm"
                        >+</button>
                      </div>
                      <div className={`w-20 text-right text-xs font-medium tabular-nums ${isNegative ? 'text-red-600' : 'text-slate-600'}`}>
                        = {formatCurrency(noteValue * count)}
                      </div>
                      {changed && <div className={`text-[9px] font-medium w-8 text-right ${isNegative ? 'text-red-600' : 'text-amber-600'}`}>{count > origCount ? `+${count - origCount}` : `${count - origCount}`}</div>}
                    </div>
                  );
                })}

                {/* Coins row */}
                <div className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${Number(denomEditCoins) < 0 ? 'bg-red-50 border-red-200' : Number(denomEditCoins) !== (denomOriginalData?.coins || 0) ? 'bg-amber-50 border-amber-200' : 'bg-amber-50/50 border-amber-100'}`}>
                  <div className={`w-14 text-sm font-bold ${Number(denomEditCoins) < 0 ? 'text-red-700' : 'text-amber-700'}`}>Coins</div>
                  <div className="flex-1">
                    <input
                      type="number"
                      value={denomEditCoins}
                      onChange={(e) => setDenomEditCoins(Number(e.target.value) || 0)}
                      className="w-24 border border-slate-200 rounded-md px-2 py-1 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div className={`w-20 text-right text-xs font-medium tabular-nums ${Number(denomEditCoins) < 0 ? 'text-red-600' : 'text-slate-600'}`}>
                    = {formatCurrency(Number(denomEditCoins || 0))}
                  </div>
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks (optional)</label>
                <input
                  type="text"
                  value={denomEditRemarks}
                  onChange={(e) => setDenomEditRemarks(e.target.value)}
                  placeholder="e.g., Exchanged at bank"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 rounded-b-xl">
              <button
                onClick={() => setShowDenomEditModal(false)}
                className="px-4 py-1.5 bg-white text-slate-600 text-xs font-bold border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDenomEditSave}
                disabled={denomEditSaving || getDenomEditTotal() !== getDenomOriginalTotal() || !denomEditName.trim()}
                className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {denomEditSaving ? 'Saving...' : 'Save Adjustment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Cash Entry Modal */}
      {showEditCashModal && editCashTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FaEdit className="text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-800">Edit Cash Entry</h2>
              </div>
              <button onClick={() => setShowEditCashModal(false)} className="text-slate-400 hover:text-slate-700">
                <FaTimes />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer Name *</label>
                <input
                  type="text"
                  value={editCashForm.customerName}
                  onChange={e => setEditCashForm({ ...editCashForm, customerName: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Type</label>
                  <select
                    value={editCashForm.customerType}
                    onChange={e => setEditCashForm({ ...editCashForm, customerType: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="Retailer">Retailer</option>
                    <option value="Wholesaler">Wholesaler</option>
                    <option value="Counter Sale">Counter Sale</option>
                    <option value="Credit Received">Credit Received</option>
                    <option value="By Admin">By Admin</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date *</label>
                  <input
                    type="date"
                    value={editCashForm.date}
                    onChange={e => setEditCashForm({ ...editCashForm, date: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {editCashTarget.editableType === 'ManualEntry' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Number</label>
                    <input
                      type="text"
                      value={editCashForm.billNumber}
                      onChange={e => setEditCashForm({ ...editCashForm, billNumber: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Load Number</label>
                    <input
                      type="text"
                      value={editCashForm.loadNumber}
                      onChange={e => setEditCashForm({ ...editCashForm, loadNumber: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Denominations</label>
                <div className="space-y-1.5">
                  {DENOM_NOTES.map(note => (
                    <div key={`edit-${note}`} className="flex items-center gap-2">
                      <div className="w-16 text-xs font-bold text-slate-700 text-right">₹{note}</div>
                      <input
                        type="number"
                        value={editCashForm.denominations[note] || 0}
                        onChange={e => setEditCashForm(f => ({ ...f, denominations: { ...f.denominations, [note]: parseInt(e.target.value) || 0 } }))}
                        onWheel={e => e.target.blur()}
                        className="flex-1 text-center border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <div className="w-20 text-right text-xs text-slate-600 font-medium tabular-nums">
                        = ₹{(note * (Number(editCashForm.denominations[note]) || 0)).toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center gap-2">
                    <div className="w-16 text-xs font-bold text-slate-700 text-right">Coins</div>
                    <input
                      type="number"
                      value={editCashForm.coins || 0}
                      onChange={e => setEditCashForm(f => ({ ...f, coins: parseFloat(e.target.value) || 0 }))}
                      onWheel={e => e.target.blur()}
                      className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      placeholder="0"
                    />
                    <div className="w-20 text-right text-xs text-slate-600 font-medium tabular-nums">
                      = ₹{(Number(editCashForm.coins) || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-indigo-50 border border-indigo-200 rounded-lg px-4 py-2 flex justify-between items-center">
                <span className="text-xs font-semibold text-indigo-700">Total Amount</span>
                <span className="text-base font-bold text-indigo-700">₹{getEditCashTotal().toLocaleString('en-IN')}</span>
              </div>

              {editCashTarget.editableType === 'CreditPayment' && (
                <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Amount for invoice-report payment entries is fixed. Edit date/remarks/denominations while keeping the same total.
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                <input
                  type="text"
                  value={editCashForm.remarks}
                  onChange={e => setEditCashForm({ ...editCashForm, remarks: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 rounded-b-xl">
              <button
                onClick={() => setShowEditCashModal(false)}
                className="px-4 py-1.5 bg-white text-slate-600 text-xs font-bold border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEditedCashEntry}
                disabled={editCashSaving || !editCashForm.customerName.trim() || getEditCashTotal() <= 0}
                className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {editCashSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Counter Cash Modal */}
      {showAddCashModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FaPlus className="text-green-600" />
                <h2 className="text-sm font-bold text-slate-800">Add Counter Cash</h2>
              </div>
              <button onClick={() => setShowAddCashModal(false)} className="text-slate-400 hover:text-slate-700">
                <FaTimes />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 py-4 space-y-3">
              {/* Customer Name */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Customer Name *</label>
                <input
                  type="text"
                  value={addCashForm.customerName}
                  onChange={e => setAddCashForm({ ...addCashForm, customerName: e.target.value })}
                  placeholder="Enter customer / shop name"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                />
              </div>

              {/* Type + Driver row */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Type</label>
                  <select
                    value={addCashForm.customerType}
                    onChange={e => setAddCashForm({ ...addCashForm, customerType: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                  >
                    <option value="Retailer">Retailer</option>
                    <option value="Wholesaler">Wholesaler</option>
                    <option value="Counter Sale">Counter Sale</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver</label>
                  <select
                    value={addCashForm.driverId}
                    onChange={e => {
                      const d = drivers.find(dr => dr._id === e.target.value);
                      setAddCashForm({ ...addCashForm, driverId: e.target.value, driverName: d?.name || '' });
                    }}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                  >
                    <option value="">— None —</option>
                    {drivers.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                    {STAFF_NAMES.map(n => <option key={`staff-${n}`} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>

              {/* Date + Bill Number row */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date *</label>
                  <input
                    type="date"
                    value={addCashForm.date}
                    onChange={e => setAddCashForm({ ...addCashForm, date: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Number</label>
                  <input
                    type="text"
                    value={addCashForm.billNumber}
                    onChange={e => setAddCashForm({ ...addCashForm, billNumber: e.target.value })}
                    placeholder="Optional"
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                  />
                </div>
              </div>

              {/* Denominations */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Denominations</label>
                <div className="space-y-1.5">
                  {DENOM_NOTES.map(note => (
                    <div key={note} className="flex items-center gap-2">
                      <div className="w-16 text-xs font-bold text-slate-700 text-right">₹{note}</div>
                      <input
                        type="number"
                        value={(Number(addCashForm.denominations[note]) || 0) === 0 ? '' : addCashForm.denominations[note]}
                        onChange={e => setAddCashForm(f => ({ ...f, denominations: { ...f.denominations, [note]: parseInt(e.target.value) || 0 } }))}
                        onWheel={e => e.target.blur()}
                        className={`flex-1 text-center border rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${(Number(addCashForm.denominations[note]) || 0) < 0 ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200'}`}
                      />
                      <div className={`w-20 text-right text-xs font-medium tabular-nums ${(Number(addCashForm.denominations[note]) || 0) < 0 ? 'text-red-600' : 'text-slate-600'}`}>
                        = ₹{(note * (Number(addCashForm.denominations[note]) || 0)).toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                  {/* Coins */}
                  <div className="flex items-center gap-2">
                    <div className="w-16 text-xs font-bold text-slate-700 text-right">Coins</div>
                    <input
                      type="number"
                      value={(Number(addCashForm.coins) || 0) === 0 ? '' : addCashForm.coins}
                      onChange={e => setAddCashForm(f => ({ ...f, coins: parseFloat(e.target.value) || 0 }))}
                      onWheel={e => e.target.blur()}
                      className={`flex-1 border rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${(Number(addCashForm.coins) || 0) < 0 ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200'}`}
                      placeholder=""
                    />
                    <div className="w-20 text-right text-xs text-slate-600 font-medium tabular-nums">
                      = ₹{(Number(addCashForm.coins) || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              </div>

              {/* Total */}
              <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-2 flex justify-between items-center">
                <span className="text-xs font-semibold text-green-700">Total Amount</span>
                <span className="text-base font-bold text-green-700">₹{getAddCashTotal().toLocaleString('en-IN')}</span>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks (optional)</label>
                <input
                  type="text"
                  value={addCashForm.remarks}
                  onChange={e => setAddCashForm({ ...addCashForm, remarks: e.target.value })}
                  placeholder="Optional note"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 rounded-b-xl">
              <button
                onClick={() => setShowAddCashModal(false)}
                className="px-4 py-1.5 bg-white text-slate-600 text-xs font-bold border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCounterCash}
                disabled={addCashSaving || !addCashForm.customerName.trim() || getAddCashTotal() <= 0}
                className="px-4 py-1.5 bg-green-600 text-white text-xs font-bold rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {addCashSaving ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CashCollections;
