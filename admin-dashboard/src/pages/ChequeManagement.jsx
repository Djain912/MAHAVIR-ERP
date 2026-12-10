/**
 * Cheque Management Page
 * Manage all cheques with filters, bulk updates, and PDF reports
 */

import React, { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Loading from '../components/Loading';
import * as chequeService from '../services/chequeService';
import * as driverService from '../services/driverService';
import * as retailerService from '../services/retailerService';
import { formatDateDMY } from '../utils/excelDate';

const ChequeManagement = () => {
  // State
  const [cheques, setCheques] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [summary, setSummary] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [retailers, setRetailers] = useState([]);
  const [pagination, setPagination] = useState({});
  const chequeRequestRef = useRef(0);
  
  // View mode: 'list' (default), 'daywise', 'bounced'
  const [viewMode, setViewMode] = useState('list');
  
  // Bounced cheques tab state
  const [bouncedCheques, setBouncedCheques] = useState([]);
  const [bouncedLoading, setBouncedLoading] = useState(false);
  const [bouncedSearchTerm, setBouncedSearchTerm] = useState('');
  const [expandedBouncedRows, setExpandedBouncedRows] = useState(new Set());
  const [recoveryCheques, setRecoveryCheques] = useState({}); // Map of parentId -> recovery cheques
  const [bouncedFilter, setBouncedFilter] = useState('all'); // 'all', 'pending', 'recovered'
  const [selectedBouncedCheques, setSelectedBouncedCheques] = useState(new Set());
  const [downloadingBouncedPDF, setDownloadingBouncedPDF] = useState(false);
  const [editingFineChequeId, setEditingFineChequeId] = useState(null);
  const [editingFineValue, setEditingFineValue] = useState('');
  const [editingFineSaving, setEditingFineSaving] = useState(false);
  
  // Filters
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    // Start unfiltered so existing cheques remain visible after opening the tab.
    // Users can still narrow the list with the submit-date and status filters.
    submitStartDate: '',
    submitEndDate: '',
    status: '',
    statusDateFrom: '',
    statusDateTo: '',
    depositedDateFrom: '',
    depositedDateTo: '',
    bankName: '',
    customerName: '',
    driverId: '',
    chequeNumber: '',
    amount: '',
    amountMin: '',
    amountMax: '',
    page: 1,
    limit: 100
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);

  // Selection
  const [selectedCheques, setSelectedCheques] = useState(new Set());
  const [selectAll, setSelectAll] = useState(false);

  const selectedChequesTotalAmount = cheques
    .filter((cheque) => selectedCheques.has(cheque._id))
    .reduce((sum, cheque) => sum + Number(cheque.amount || 0), 0);

  // Keep the selection and export scoped to the currently displayed bounce
  // cases. Recovery entries are included with their selected parent cheque.
  const visibleBouncedCheques = bouncedCheques.filter((cheque) => {
    if (cheque.isRecoveryCheque || cheque.source === 'Bounce Recovery') return false;
    const hasRebouncedRecovery = (recoveryCheques[cheque._id] || [])
      .some((recovery) => recovery.bounceRecoveryMethod === 'Cheque' && recovery.status === 'Bounced');
    const outstanding = cheque.outstandingAmount ??
      (Number(cheque.amount || 0) + Number(cheque.bounceFine || 0) - Number(cheque.totalRecovered || 0));
    const fullyRecovered = outstanding <= 0 && !hasRebouncedRecovery;
    return bouncedFilter === 'pending' ? !fullyRecovered : bouncedFilter === 'recovered' ? fullyRecovered : true;
  });
  const selectedVisibleBouncedCheques = visibleBouncedCheques.filter((cheque) => selectedBouncedCheques.has(cheque._id));
  const allVisibleBouncedSelected = visibleBouncedCheques.length > 0 &&
    selectedVisibleBouncedCheques.length === visibleBouncedCheques.length;

  const toggleBouncedSelection = (id) => {
    setSelectedBouncedCheques((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllBouncedSelection = () => {
    setSelectedBouncedCheques(allVisibleBouncedSelected ? new Set() : new Set(visibleBouncedCheques.map((cheque) => cheque._id)));
  };

  // Bulk update modal
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkStatus, setBulkStatus] = useState('Cleared');
  const [bulkRemarks, setBulkRemarks] = useState('');
  const [bulkStatusDate, setBulkStatusDate] = useState(new Date().toLocaleDateString('en-CA'));

  // Bounce modal (NEW)
  const [showBounceModal, setShowBounceModal] = useState(false);
  const [selectedChequeForBounce, setSelectedChequeForBounce] = useState(null);
  const [bounceData, setBounceData] = useState({
    bounceReason: 'Insufficient Funds',
    bounceDate: new Date().toISOString().split('T')[0],
    bounceFine: 590,
    bouncedBy: null
  });

  // Bounce recovery modal
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [selectedChequeForRecovery, setSelectedChequeForRecovery] = useState(null);
  const [recoveryData, setRecoveryData] = useState({
    recoveryMethod: 'Online',
    recoveryAmount: '',
    recoveryDate: new Date().toISOString().split('T')[0],
    chequeNumber: '',
    chequeDate: '',
    bankName: '',
    remarks: ''
  });
  
  // Expanded rows for tree view
  const [expandedRows, setExpandedRows] = useState(new Set());

  // Add Counter Cheque modal
  const [showAddChequeModal, setShowAddChequeModal] = useState(false);
  const [addChequeForm, setAddChequeForm] = useState({
    chequeNumber: '',
    chequeDate: new Date().toLocaleDateString('en-CA'),
    submitDate: new Date().toLocaleDateString('en-CA'),
    retailerId: '',
    retailerName: '',
    bankName: '',
    amount: '',
    status: 'Pending',
    driverId: '',
    driverName: '',
    remarks: ''
  });
  const [isManualRetailerEntry, setIsManualRetailerEntry] = useState(false);
  const [addChequeSaving, setAddChequeSaving] = useState(false);

  const handleAddCounterCheque = async () => {
    if (!addChequeForm.chequeNumber.trim()) { alert('Cheque number is required'); return; }
    if (!addChequeForm.amount || Number(addChequeForm.amount) <= 0) { alert('Amount must be greater than 0'); return; }
    if (!addChequeForm.chequeDate) { alert('Cheque date is required'); return; }
    if (!addChequeForm.submitDate) { alert('Submit date is required'); return; }
    try {
      setAddChequeSaving(true);
      const d = drivers.find(dr => dr._id === addChequeForm.driverId);
      await chequeService.createCheque({
        chequeNumber: addChequeForm.chequeNumber.trim(),
        depositDate: addChequeForm.chequeDate,
        createdAt: addChequeForm.submitDate,
        amount: Number(addChequeForm.amount),
        bankName: addChequeForm.bankName.trim(),
        retailerId: addChequeForm.retailerId || null,
        retailerName: addChequeForm.retailerName.trim(),
        driverId: addChequeForm.driverId || null,
        driverName: d?.name || addChequeForm.driverName || '',
        status: addChequeForm.status,
        source: 'Manual Entry',
        remarks: addChequeForm.remarks.trim()
      });
      alert('Counter cheque entry added successfully');
      setShowAddChequeModal(false);
      setIsManualRetailerEntry(false);
      setAddChequeForm({ chequeNumber: '', chequeDate: new Date().toLocaleDateString('en-CA'), submitDate: new Date().toLocaleDateString('en-CA'), retailerId: '', retailerName: '', bankName: '', amount: '', status: 'Pending', driverId: '', driverName: '', remarks: '' });
      loadCheques();
      loadSummary();
    } catch (err) {
      alert(err?.response?.data?.message || err?.response?.data?.error || 'Failed to add cheque entry');
    } finally {
      setAddChequeSaving(false);
    }
  };

  // Load initial data
  useEffect(() => {
    loadDrivers();
    loadRetailers();
  }, []);

  useEffect(() => {
    loadCheques(appliedFilters);
  }, [appliedFilters]);

  useEffect(() => {
    loadSummary(appliedFilters);
  }, [appliedFilters.startDate, appliedFilters.endDate]);

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    setAppliedFilters(filters);
  };

  const handleClearFilters = () => {
    const cleared = {
      startDate: '',
      endDate: '',
      submitStartDate: '',
      submitEndDate: '',
      status: '',
      statusDateFrom: '',
      statusDateTo: '',
      depositedDateFrom: '',
      depositedDateTo: '',
      bankName: '',
      customerName: '',
      driverId: '',
      chequeNumber: '',
      amount: '',
      amountMin: '',
      amountMax: '',
      page: 1,
      limit: 100
    };
    setFilters(cleared);
    setAppliedFilters(cleared);
  };
  
  // Reload bounced cheques when switching to bounced tab
  useEffect(() => {
    if (viewMode === 'bounced') {
      loadBouncedCheques();
    }
  }, [viewMode]);

  const loadDrivers = async () => {
    try {
      const data = await driverService.getAllDrivers();
      setDrivers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading drivers:', error);
      setDrivers([]);
    }
  };

  const loadRetailers = async () => {
    try {
      const data = await retailerService.getAllRetailers();
      setRetailers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading retailers:', error);
      setRetailers([]);
    }
  };

  // Load bounced cheques with recovery payments
  const loadBouncedCheques = async () => {
    try {
      setBouncedLoading(true);
      setSelectedBouncedCheques(new Set());
      const result = await chequeService.searchBouncedCheques(bouncedSearchTerm);
      
      if (result?.cheques) {
        setBouncedCheques(result.cheques);
        
        // Load ALL recovery cheques in one batch query
        // Fetch both by isRecoveryCheque flag AND by source 'Bounce Recovery' for backward compat
        const [flagged, bySource] = await Promise.all([
          chequeService.getAllCheques({ isRecoveryCheque: 'true', limit: 500 }),
          chequeService.getAllCheques({ source: 'Bounce Recovery', limit: 500 })
        ]);
        
        // Group recovery cheques by parent ID, merging both sets
        const recoveryMap = {};
        const seen = new Set();
        const flaggedList = flagged?.cheques || flagged || [];
        const sourceList = bySource?.cheques || bySource || [];
        
        [...flaggedList, ...sourceList].forEach(recovery => {
          const id = recovery._id?.toString();
          if (seen.has(id)) return;
          seen.add(id);
          
          if (recovery.parentChequeId) {
            const parentId = typeof recovery.parentChequeId === 'object' 
              ? recovery.parentChequeId._id?.toString() 
              : recovery.parentChequeId.toString();
            if (!recoveryMap[parentId]) {
              recoveryMap[parentId] = [];
            }
            recoveryMap[parentId].push(recovery);
          }
        });
        
        setRecoveryCheques(recoveryMap);
      } else {
        setBouncedCheques([]);
      }
    } catch (error) {
      console.error('Error loading bounced cheques:', error);
      setBouncedCheques([]);
    } finally {
      setBouncedLoading(false);
    }
  };

  // Toggle bounced row expansion
  const toggleBouncedRow = (chequeId) => {
    const newExpanded = new Set(expandedBouncedRows);
    if (newExpanded.has(chequeId)) {
      newExpanded.delete(chequeId);
    } else {
      newExpanded.add(chequeId);
    }
    setExpandedBouncedRows(newExpanded);
  };

  const loadCheques = async (activeFilters = appliedFilters) => {
    const requestId = ++chequeRequestRef.current;
    try {
      setLoading(true);
      const data = await chequeService.getAllCheques({ ...activeFilters, excludeBounced: 'true', sortBy: 'createdAt', sortOrder: 'desc' });

      if (requestId !== chequeRequestRef.current) return;
      
      // Handle response structure
      if (data && data.cheques) {
        setCheques(data.cheques);
        setPagination(data.pagination);
      } else if (Array.isArray(data)) {
        // If data is directly an array
        setCheques(data);
        setPagination({ total: data.length, page: 1, pages: 1 });
      } else {
        // Empty response
        setCheques([]);
        setPagination({ total: 0, page: 1, pages: 1 });
      }
    } catch (error) {
      if (requestId !== chequeRequestRef.current) return;
      console.error('Error loading cheques:', error);
      setCheques([]);
      setPagination({ total: 0, page: 1, pages: 1 });
      alert('Failed to load cheques: ' + (error.message || 'Unknown error'));
    } finally {
      if (requestId === chequeRequestRef.current) {
        setLoading(false);
        setHasLoadedOnce(true);
      }
    }
  };

  const loadSummary = async (activeFilters = appliedFilters) => {
    try {
      const data = await chequeService.getChequeSummary(
        activeFilters.startDate,
        activeFilters.endDate
      );
      setSummary(data);
    } catch (error) {
      console.error('Error loading summary:', error);
      // Set default summary on error
      setSummary({
        totalCheques: 0,
        totalAmount: 0,
        pending: { count: 0, amount: 0 },
        deposited: { count: 0, amount: 0 },
        cleared: { count: 0, amount: 0 },
        bounced: { count: 0, amount: 0 }
      });
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({
      ...prev,
      [field]: value,
      page: 1 // Reset to first page on filter change
    }));
    setSelectedCheques(new Set());
    setSelectAll(false);
  };

  const handlePageChange = (page) => {
    if (page < 1 || page > (pagination.pages || 1) || page === pagination.page) return;
    const nextFilters = { ...appliedFilters, page };
    setFilters(prev => ({ ...prev, page }));
    setAppliedFilters(nextFilters);
    setSelectedCheques(new Set());
    setSelectAll(false);
  };

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedCheques(new Set());
    } else {
      const allIds = new Set(cheques.map(c => c._id));
      setSelectedCheques(allIds);
    }
    setSelectAll(!selectAll);
  };

  const handleSelectCheque = (chequeId) => {
    console.log('[Select] Cheque:', chequeId);
    const newSelected = new Set(selectedCheques);
    if (newSelected.has(chequeId)) {
      newSelected.delete(chequeId);
      console.log('[Select] Removed from selection');
    } else {
      newSelected.add(chequeId);
      console.log('[Select] Added to selection');
    }
    console.log('[Select] Total selected:', newSelected.size);
    setSelectedCheques(newSelected);
    setSelectAll(newSelected.size === cheques.length);
  };

  const deselectBounced = () => {
    const newSelected = new Set(selectedCheques);
    cheques.forEach(cheque => {
      if (cheque.status === 'Bounced') {
        newSelected.delete(cheque._id);
      }
    });
    setSelectedCheques(newSelected);
    setSelectAll(false);
  };

  const handleBulkUpdate = async () => {
    console.log('[BulkUpdate] Starting...');
    console.log('Selected cheques:', Array.from(selectedCheques));
    console.log('New status:', bulkStatus);
    console.log('Remarks:', bulkRemarks);
    
    if (selectedCheques.size === 0) {
      alert('Please select cheques to update');
      return;
    }

    try {
      setLoading(true);
      const result = await chequeService.bulkUpdateChequeStatus(
        Array.from(selectedCheques),
        bulkStatus,
        bulkRemarks,
        (bulkStatus === 'Deposited' || bulkStatus === 'Cleared') ? bulkStatusDate : ''
      );
      
      console.log('[BulkUpdate] Result:', result);
      
      const success = result?.success || 0;
      const failed = result?.failed || 0;
      const warnings = result?.warnings || [];
      
      let msg = `Updated ${success} cheques successfully${failed > 0 ? `, ${failed} failed` : ''}`;
      if (warnings.length > 0) {
        msg += `\n\n⚠️ Warnings:\n${warnings.join('\n')}`;
      }
      alert(msg);
      
      setShowBulkModal(false);
      setBulkRemarks('');
      setBulkStatusDate(new Date().toLocaleDateString('en-CA'));
      setSelectedCheques(new Set());
      setSelectAll(false);
      
      loadCheques();
      loadSummary();
    } catch (error) {
      console.error('[BulkUpdate] Error:', error);
      console.error('Error details:', error.response?.data);
      alert('Failed to update cheques: ' + (error.response?.data?.error || error.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  // NEW: Handle Bounce Cheque
  const handleBounceClick = (cheque) => {
    setSelectedChequeForBounce(cheque);
    setBounceData({
      bounceReason: 'Insufficient Funds',
      bounceDate: new Date().toISOString().split('T')[0],
      bounceFine: 590,
      bouncedBy: null
    });
    setShowBounceModal(true);
  };

  const handleBounceCheque = async () => {
    if (!selectedChequeForBounce) return;
    
    if (!window.confirm(`Mark cheque ${selectedChequeForBounce.chequeNumber} as bounced?`)) {
      return;
    }

    try {
      setLoading(true);
      console.log('[Bounce] Processing bounce for cheque:', selectedChequeForBounce._id);
      
      // Just update cheque status to Bounced - NO credit management effects
      const result = await chequeService.updateChequeStatus(
        selectedChequeForBounce._id, 
        'Bounced', 
        bounceData.bounceReason || 'Cheque bounced',
        parseFloat(bounceData.bounceFine) || 0
      );
      
      console.log('[Bounce] Result:', result);
      
      if (result.success) {
        const warnings = result.warnings || [];
        if (warnings.length > 0) {
          alert(`Cheque marked as bounced!\n\n⚠️ Warnings:\n${warnings.join('\n')}`);
        } else {
          alert('Cheque marked as bounced successfully!');
        }
        setShowBounceModal(false);
        setSelectedChequeForBounce(null);
        loadCheques();
        loadSummary();
      } else {
        alert('Failed to process bounce: ' + (result.message || 'Unknown error'));
      }
    } catch (error) {
      console.error('[Bounce] Error:', error);
      alert('Failed to bounce cheque: ' + (error.response?.data?.message || error.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    // Only download selected cheques
    if (selectedCheques.size === 0) {
      alert('Please select at least one cheque to download PDF');
      return;
    }
    
    try {
      setLoading(true);
      // Pass selected cheque IDs in the exact visible ERP table order.
      const selectedIds = cheques
        .filter((c) => selectedCheques.has(c._id))
        .map((c) => c._id);
      await chequeService.downloadChequePDF({ ...filters, chequeIds: selectedIds });
      alert('PDF downloaded successfully');
    } catch (error) {
      console.error('Error downloading PDF:', error);
      alert('Failed to download PDF');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadBouncedPDF = async () => {
    if (!selectedVisibleBouncedCheques.length || downloadingBouncedPDF) return;
    try {
      setDownloadingBouncedPDF(true);
      await chequeService.downloadBouncedRecoveryPDF(selectedVisibleBouncedCheques.map((cheque) => cheque._id));
    } catch (error) {
      console.error('Error downloading bounced recovery PDF:', error);
      // Blob responses may contain a JSON error instead of a PDF.
      let message = error?.error || error?.message || 'Failed to download bounced and recovery report. Please try again.';
      const errorBody = error instanceof Blob ? error : error.response?.data;
      if (errorBody instanceof Blob) {
        try { message = JSON.parse(await errorBody.text()).error || message; } catch { /* Use fallback message. */ }
      }
      alert(message);
    } finally {
      setDownloadingBouncedPDF(false);
    }
  };

  const handleDownloadExcel = () => {
    if (selectedCheques.size === 0) {
      alert('Please select at least one cheque to download Excel');
      return;
    }
    const rows = cheques
      .filter(c => selectedCheques.has(c._id))
      .map((c, i) => ({
        'Sr.':           i + 1,
        'Cheque Date':   formatDateDMY(c.collectionDate || c.depositDate),
        'Submit Date':   formatDateDMY(c.createdAt),
        'Cheque No.':    c.chequeNumber   || '',
        'Retailer':      c.retailerName   || c.retailerId?.name || '',
        'Bank':          c.bankName       || '',
        'Amount (₹)':   Math.round(c.amount || 0),
        'Driver':        c.driverId?.name || c.driverName || '',
      }));

    const ws = XLSX.utils.json_to_sheet(rows);

    // Column widths
    ws['!cols'] = [
      { wch: 5  },  // Sr.
      { wch: 14 },  // Cheque Date
      { wch: 14 },  // Submit Date
      { wch: 14 },  // Cheque No.
      { wch: 30 },  // Retailer
      { wch: 28 },  // Bank
      { wch: 14 },  // Amount
      { wch: 20 },  // Driver
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cheques');
    const dateStr = new Date().toLocaleDateString('en-CA');
    XLSX.writeFile(wb, `cheques_${dateStr}.xlsx`);
  };

  const handleImportFromSales = async () => {
    if (!window.confirm('Import all cheques from sales? This may take a while.')) {
      return;
    }

    try {
      setLoading(true);
      const result = await chequeService.importChequesFromSales();
      
      const imported = result?.imported || 0;
      alert(`Imported ${imported} cheques from sales`);
      
      loadCheques();
      loadSummary();
    } catch (error) {
      console.error('Error importing:', error);
      alert('Failed to import cheques: ' + (error.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const handleRecordRecovery = (cheque) => {
    const pwd = window.prompt('Enter password to record recovery:');
    if (pwd === null) return;
    if (pwd !== 'maha') {
      alert('Incorrect password');
      return;
    }

    setSelectedChequeForRecovery(cheque);
    setRecoveryData({
      recoveryMethod: 'Cash',
      recoveryAmount: '',
      recoveryDate: new Date().toISOString().split('T')[0],
      chequeNumber: '',
      chequeDate: '',
      bankName: '',
      remarks: ''
    });
    setShowRecoveryModal(true);
  };

  const handleSaveRecovery = async () => {
    if (!recoveryData.recoveryAmount || parseFloat(recoveryData.recoveryAmount) <= 0) {
      alert('Please enter a valid recovery amount');
      return;
    }

    const amount = parseFloat(recoveryData.recoveryAmount);
    // Use database outstandingAmount (includes bounce fine of ₹590)
    const bounceFine = selectedChequeForRecovery.bounceFine || 0;
    const outstandingAmount = selectedChequeForRecovery.outstandingAmount || ((selectedChequeForRecovery.amount + bounceFine) - (selectedChequeForRecovery.totalRecovered || 0));
    
    if (amount > outstandingAmount) {
      alert(`Recovery amount cannot exceed outstanding amount of ₹${outstandingAmount.toLocaleString()}`);
      return;
    }

    if (recoveryData.recoveryMethod === 'Cheque' && !recoveryData.chequeNumber) {
      alert('Please enter cheque number for cheque recovery');
      return;
    }

    try {
      setLoading(true);
      
      // Use the proper backend API that handles everything in a single transaction
      // This prevents duplicate recovery cheques and ensures data consistency
      const result = await chequeService.recordBounceRecovery(selectedChequeForRecovery._id, {
        recoveryMethod: recoveryData.recoveryMethod,
        amount: amount,
        chequeNumber: recoveryData.chequeNumber,
        chequeDate: recoveryData.chequeDate,
        bankName: recoveryData.bankName,
        collectionId: selectedChequeForRecovery.collectionId,
        remarks: recoveryData.remarks || ''
      });
      
      const parentResult = result.parentCheque || {};
      const remaining = parentResult.outstandingAmount || 0;
      
      alert(`Recovery recorded successfully! ${remaining > 0 ? `Remaining outstanding: ₹${remaining.toLocaleString()}` : 'Cheque fully recovered!'}`);
      setShowRecoveryModal(false);
      setSelectedChequeForRecovery(null);
      loadCheques();
      loadSummary();
      loadBouncedCheques(); // Refresh recovery tree data
    } catch (error) {
      console.error('Error recording recovery:', error);
      alert('Failed to record recovery: ' + (error.response?.data?.error || error.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const handleStartEditFine = (cheque) => {
    setEditingFineChequeId(cheque._id);
    setEditingFineValue(String(cheque.bounceFine || 0));
  };

  const handleCancelEditFine = () => {
    setEditingFineChequeId(null);
    setEditingFineValue('');
  };

  const handleSaveEditFine = async (cheque) => {
    const nextFine = Math.max(0, Number(editingFineValue || 0));
    if (Number.isNaN(nextFine)) {
      alert('Please enter a valid fine amount');
      return;
    }

    try {
      setEditingFineSaving(true);
      await chequeService.updateCheque(cheque._id, { bounceFine: nextFine });
      handleCancelEditFine();
      await Promise.all([loadBouncedCheques(), loadCheques(), loadSummary()]);
    } catch (error) {
      console.error('Error updating bounce fine:', error);
      alert(error?.response?.data?.error || 'Failed to update fine amount');
    } finally {
      setEditingFineSaving(false);
    }
  };

  const toggleRowExpansion = (chequeId) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(chequeId)) {
      newExpanded.delete(chequeId);
    } else {
      newExpanded.add(chequeId);
    }
    setExpandedRows(newExpanded);
  };

  // Group cheques by date for day-wise view
  const groupChequesByDate = (chequesList) => {
    const grouped = {};
    chequesList.forEach(cheque => {
      const date = cheque.chequeDate ? new Date(cheque.chequeDate).toISOString().split('T')[0] : 'No Date';
      if (!grouped[date]) {
        grouped[date] = {
          date,
          cheques: [],
          totalAmount: 0,
          statusCounts: { Pending: 0, Deposited: 0, Cleared: 0, Bounced: 0 }
        };
      }
      grouped[date].cheques.push(cheque);
      grouped[date].totalAmount += cheque.amount || 0;
      grouped[date].statusCounts[cheque.status] = (grouped[date].statusCounts[cheque.status] || 0) + 1;
    });
    
    return Object.values(grouped).sort((a, b) => new Date(b.date) - new Date(a.date));
  };

  const formatDate = (dateStr) => {
    if (!dateStr || dateStr === 'No Date') return 'No Date';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN')}`;
  };

  const handleDeleteCheque = async (cheque) => {
    const pwd = window.prompt('Enter password to delete this cheque:');
    if (pwd === null) return;
    if (pwd !== 'maha') {
      alert('Incorrect password');
      return;
    }

    if (!window.confirm(`Delete cheque ${cheque.chequeNumber}?`)) {
      return;
    }

    try {
      setLoading(true);
      await chequeService.deleteCheque(cheque._id);
      alert('Cheque deleted successfully');
      loadCheques();
      loadSummary();
      if (viewMode === 'bounced') {
        loadBouncedCheques();
      }
    } catch (error) {
      alert(error?.response?.data?.error || error?.message || 'Failed to delete cheque');
    } finally {
      setLoading(false);
    }
  };

  // ── Cheque Edit Modal ──────────────────────────────────────────────────────
  const [chequeEditModal, setChequeEditModal] = useState(null); // null | { cheque, form: {...} }
  const [chequeEditSaving, setChequeEditSaving] = useState(false);

  const openChequeEditModal = (cheque) => {
    const pwd = window.prompt('Enter password to edit this cheque:');
    if (pwd === null) return;
    if (pwd !== 'maha') { alert('Incorrect password'); return; }
    setChequeEditModal({
      cheque,
      form: {
        depositDate: cheque.depositDate ? new Date(cheque.depositDate).toLocaleDateString('en-CA') : '',
        createdAt: cheque.createdAt ? new Date(cheque.createdAt).toLocaleDateString('en-CA') : '',
        chequeNumber: cheque.chequeNumber || '',
        bankName: cheque.bankName || '',
        amount: String(cheque.amount || ''),
      },
    });
  };

  const handleChequeEditSave = async () => {
    if (!chequeEditModal) return;
    const { cheque, form } = chequeEditModal;
    setChequeEditSaving(true);
    try {
      const updateData = {};
      if (form.depositDate) {
        const d = new Date(form.depositDate);
        if (!isNaN(d.getTime())) updateData.depositDate = d;
      }
      if (form.createdAt) {
        const d = new Date(form.createdAt);
        if (!isNaN(d.getTime())) updateData.createdAt = d;
      }
      if (form.chequeNumber.trim()) updateData.chequeNumber = form.chequeNumber.trim();
      if (form.bankName.trim()) updateData.bankName = form.bankName.trim();
      const amt = parseFloat(form.amount);
      if (!isNaN(amt) && amt > 0) updateData.amount = amt;

      await chequeService.updateCheque(cheque._id, updateData);
      setChequeEditModal(null);
      loadCheques();
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || 'Failed to update');
    } finally {
      setChequeEditSaving(false);
    }
  };

  const getRecoveryCheques = (parentChequeId) => {
    const parentId = parentChequeId?.toString();
    // First check the dedicated recoveryCheques map (loaded in batch from API)
    const fromMap = recoveryCheques[parentId] || [];
    // Also check the main cheques array (for current page data)
    const fromCheques = cheques.filter(c => c.parentChequeId && c.parentChequeId.toString() === parentId);
    // Merge and deduplicate by _id
    const seen = new Set();
    const merged = [];
    [...fromMap, ...fromCheques].forEach(c => {
      const id = c._id?.toString();
      if (id && !seen.has(id)) {
        seen.add(id);
        merged.push(c);
      }
    });
    return merged;
  };

  const getStatusColor = (status) => {
    const colors = {
      'Pending': 'bg-amber-50 text-amber-700 border border-amber-200',
      'Deposited': 'bg-blue-50 text-blue-700 border border-blue-200',
      'Cleared': 'bg-green-50 text-green-700 border border-green-200',
      'Bounced': 'bg-red-50 text-red-700 border border-red-200',
      'Cancelled': 'bg-slate-100 text-slate-500 border border-slate-200'
    };
    return colors[status] || 'bg-slate-50 text-slate-600 border border-slate-200';
  };

  const getStatusDateValue = (cheque) => {
    if (!cheque) return null;
    if (cheque.status === 'Deposited') return cheque.depositedAt;
    if (cheque.status === 'Cleared') return cheque.clearedAt;
    return null;
  };

  const getStatusLabelWithDate = (cheque) => {
    const statusDate = getStatusDateValue(cheque);
    if (!statusDate) return cheque.status;
    return `${cheque.status} (${new Date(statusDate).toLocaleDateString('en-IN')})`;
  };

  if (loading && !hasLoadedOnce) {
    return <Loading />;
  }

  return (
    <div className="min-h-screen bg-slate-50 p-2 space-y-2">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 p-2 flex justify-between items-center rounded-lg">
        <h1 className="text-sm font-bold text-slate-800 tracking-wider"><span className="text-indigo-600 mr-1.5">■</span>Cheque Management</h1>
        <div className="flex gap-1">
          <button onClick={() => setShowAddChequeModal(true)} className="px-2 py-1 bg-green-600 hover:bg-green-700 rounded-lg shadow-sm text-[11px] font-bold text-white">
            + Add Counter Cheque
          </button>
          <button onClick={handleImportFromSales} className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm text-[11px] font-bold text-white">
            Import from Sales
          </button>
          {viewMode !== 'bounced' && <button onClick={handleDownloadExcel} className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm text-[11px] font-bold text-white">
            Download Excel
          </button>}
          {viewMode !== 'bounced' && <button onClick={handleDownloadPDF} className="px-2 py-1 bg-white border border-slate-200 rounded-lg shadow-sm text-sm font-medium text-slate-700 hover:bg-slate-50">
            Download PDF
          </button>}
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Total Cheques</div>
            <div className="text-lg font-bold text-slate-800">{summary.totalCheques}</div>
            <div className="text-[10px] text-slate-500">
              ₹{(summary.totalAmount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Pending</div>
            <div className="text-lg font-bold text-amber-600">
              {summary.pending.count}
            </div>
            <div className="text-[10px] text-slate-500">
              ₹{(summary.pending.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Deposited</div>
            <div className="text-lg font-bold text-indigo-600">
              {summary.deposited.count}
            </div>
            <div className="text-[10px] text-slate-500">
              ₹{(summary.deposited.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Cleared</div>
            <div className="text-lg font-bold text-green-600">
              {summary.cleared.count}
            </div>
            <div className="text-[10px] text-slate-500">
              ₹{(summary.cleared.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Bounced</div>
            <div className="text-lg font-bold text-rose-600">
              {summary.bounced.count}
            </div>
            <div className="text-[10px] text-slate-500">
              ₹{(summary.bounced.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      )}

      {/* View Mode Toggle Tabs */}
      <div className="flex gap-1 mb-2">
        <button
          onClick={() => setViewMode('list')}
          className={`px-3 py-1.5 text-[11px] font-bold flex items-center gap-1 transition-colors border rounded-lg ${
            viewMode === 'list'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          📋 All Cheques
        </button>
        <button
          onClick={() => setViewMode('bounced')}
          className={`px-3 py-1.5 text-[11px] font-bold flex items-center gap-1 transition-colors border rounded-lg ${
            viewMode === 'bounced'
              ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          ⚠️ Bounced & Recovery ({summary?.bounced?.count || 0})
        </button>
      </div>

      {/* Show filters only for list view */}
      {viewMode === 'list' && (
      <form onSubmit={handleApplyFilters} className="bg-white border border-slate-200 rounded-lg shadow-sm p-1.5 mb-2">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-1.5">
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Cheque Date From</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Cheque Date To</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Submit Date From</label>
            <input
              type="date"
              value={filters.submitStartDate}
              onChange={(e) => handleFilterChange('submitStartDate', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Submit Date To</label>
            <input
              type="date"
              value={filters.submitEndDate}
              onChange={(e) => handleFilterChange('submitEndDate', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Status</label>
            <select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              className="w-full px-1.5 py-0.5 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Deposited">Deposited</option>
              <option value="Cleared">Cleared</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Status Date From</label>
            <input
              type="date"
              value={filters.statusDateFrom}
              onChange={(e) => handleFilterChange('statusDateFrom', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Status Date To</label>
            <input
              type="date"
              value={filters.statusDateTo}
              onChange={(e) => handleFilterChange('statusDateTo', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Deposited Date From</label>
            <input
              type="date"
              value={filters.depositedDateFrom}
              onChange={(e) => handleFilterChange('depositedDateFrom', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Deposited Date To</label>
            <input
              type="date"
              value={filters.depositedDateTo}
              onChange={(e) => handleFilterChange('depositedDateTo', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Bank Name</label>
            <input
              type="text"
              placeholder="Search by bank..."
              value={filters.bankName}
              onChange={(e) => handleFilterChange('bankName', e.target.value)}
              className="w-full px-1.5 py-0.5 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Customer Name</label>
            <input
              type="text"
              placeholder="Search retailer/wholesaler..."
              value={filters.customerName}
              onChange={(e) => handleFilterChange('customerName', e.target.value)}
              className="w-full px-1.5 py-0.5 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Driver</label>
            <select
              value={filters.driverId}
              onChange={(e) => handleFilterChange('driverId', e.target.value)}
              className="w-full px-1.5 py-0.5 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
            >
              <option value="">All Drivers</option>
              {drivers.map(d => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          </div>
          
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Cheque Number</label>
            <input
              type="text"
              placeholder="Search by number..."
              value={filters.chequeNumber}
              onChange={(e) => handleFilterChange('chequeNumber', e.target.value)}
              className="w-full px-1.5 py-0.5 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Amount</label>
            <input
              type="text"
              placeholder="Search by amount..."
              value={filters.amount}
              onChange={(e) => handleFilterChange('amount', e.target.value)}
              className="w-full px-1.5 py-0.5 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          
          <div className="self-end">
            <button
              type="submit"
              className="w-full px-1.5 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold shadow-sm animate-pulse-once"
            >
              Enter ↵
            </button>
          </div>

          <div className="self-end">
            <button
              type="button"
              onClick={handleClearFilters}
              className="w-full px-1.5 py-0.5 border border-slate-200 rounded-lg text-[11px] text-slate-700 hover:bg-slate-50 bg-white font-semibold animate-pulse-once"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </form>
      )}

      {/* Bulk Actions - Only show for list view */}
      {viewMode === 'list' && selectedCheques.size > 0 && (
        <Card className="p-4 bg-white border border-slate-200 rounded-lg shadow-sm">
          <div className="flex justify-between items-center">
            <div className="text-slate-700">
              <span className="font-semibold text-slate-800">{selectedCheques.size}</span> cheques selected
              <span className="mx-2 text-slate-300">|</span>
              Total: <span className="font-semibold text-slate-800">₹{selectedChequesTotalAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={deselectBounced}
                variant="secondary"
                size="sm"
              >
                Deselect Bounced
              </Button>
              <Button
                onClick={() => setShowBulkModal(true)}
                size="sm"
              >
                Update Status
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Cheques Display - List, Bounced, or Day-wise */}
      {viewMode === 'list' && (
        // LIST VIEW
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
              <tr>
                <th className="px-3 py-2.5 text-left w-10">
                  <input
                    type="checkbox"
                    checked={selectAll}
                    onChange={handleSelectAll}
                    className="rounded border-slate-200 focus:ring-indigo-500/20"
                  />
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Cheque Date
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Submit Date
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Cheque No.
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Retailer
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Bank
                </th>
                <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Amount
                </th>
                <th className="px-3 py-2.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Status
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Driver
                </th>
                <th className="px-3 py-2.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {cheques.length === 0 ? (
                <tr>
                  <td colSpan="10" className="px-3 py-10 text-center text-sm text-slate-500">
                    No cheques match the current filters. Click “Clear Filters” to view all cheques.
                  </td>
                </tr>
              ) : cheques.map(cheque => {
                const recoveryCheques = getRecoveryCheques(cheque._id);
                const hasRecoveries = recoveryCheques.length > 0;
                const isExpanded = expandedRows.has(cheque._id);
                // Use database outstandingAmount (includes bounce fine of ₹590 for bounced cheques)
                // Fallback: amount + bounceFine - totalRecovered
                const bounceFine = cheque.bounceFine || 0;
                const outstandingAmount = cheque.outstandingAmount || ((cheque.amount + bounceFine) - (cheque.totalRecovered || 0));
                
                return (
                  <React.Fragment key={cheque._id}>
                    {/* Main Cheque Row */}
                    <tr className={`hover:bg-indigo-50/40 transition-colors`}>
                      <td className="px-3 py-2 border-r border-slate-200">
                        <div className="flex items-center gap-1.5">
                          {hasRecoveries && (
                            <button
                              onClick={() => toggleRowExpansion(cheque._id)}
                              className="text-slate-400 hover:text-slate-700 text-xs"
                            >
                              {isExpanded ? '▼' : '▶'}
                            </button>
                          )}
                          <input
                            type="checkbox"
                            checked={selectedCheques.has(cheque._id)}
                            onChange={() => handleSelectCheque(cheque._id)}
                            className="rounded border-slate-200 focus:ring-indigo-500/20"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-700 border-r border-slate-200">
                        {cheque.collectionDate ? new Date(cheque.collectionDate).toLocaleDateString() : new Date(cheque.depositDate).toLocaleDateString()}
                        {cheque.source && (
                          <div className="text-[10px] text-slate-400">{cheque.source}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-700 border-r border-slate-200">
                        {cheque.createdAt ? new Date(cheque.createdAt).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-3 py-2 text-sm font-semibold text-slate-700 border-r border-slate-200">
                        {cheque.chequeNumber}
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-700 border-r border-slate-200">
                        <div className="font-medium">{cheque.retailerName || cheque.retailerId?.name || '-'}</div>
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-700 border-r border-slate-200">
                        {cheque.bankName || '-'}
                      </td>
                      <td className="px-3 py-2 text-sm text-right border-r border-slate-200">
                        <div className="font-semibold text-slate-700">
                          ₹{cheque.amount.toLocaleString()}
                        </div>
                        {cheque.status === 'Bounced' && cheque.bounceFine > 0 && (
                          <div className="text-[10px] text-orange-600">
                            + Fine: ₹{cheque.bounceFine.toLocaleString()}
                          </div>
                        )}
                        {cheque.status === 'Bounced' && cheque.totalRecovered > 0 && (
                          <div className="text-[10px] text-green-600">
                            Recovered: ₹{cheque.totalRecovered.toLocaleString()}
                          </div>
                        )}
                        {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                          <div className="text-[10px] text-red-600 font-bold">
                            Due: ₹{outstandingAmount.toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center border-r border-slate-200">
                        <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${getStatusColor(cheque.status)}`}>
                          {getStatusLabelWithDate(cheque)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-700 border-r border-slate-200">
                        <div>{cheque.driverId?.name || cheque.driverName || '-'}</div>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <div className="flex flex-row flex-wrap gap-1 items-center justify-center">
                          {cheque.status === 'Pending' || cheque.status === 'Deposited' ? (
                            <button
                              onClick={() => handleBounceClick(cheque)}
                              className="px-2 py-1 text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 rounded hover:bg-red-100 transition-colors"
                            >
                              Bounce
                            </button>
                          ) : null}
                          {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                            <button
                              onClick={() => handleRecordRecovery(cheque)}
                              className="px-2 py-1 text-[10px] font-bold bg-green-50 text-green-600 border border-green-200 rounded hover:bg-green-100 transition-colors"
                            >
                              Recover
                            </button>
                          )}
                          <button
                            onClick={() => openChequeEditModal(cheque)}
                            title="Edit cheque details"
                            className="px-2 py-1 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded hover:bg-amber-100 transition-colors"
                          >
                            ✏️ Edit
                          </button>
                          <button
                            onClick={() => handleDeleteCheque(cheque)}
                            title="Delete cheque"
                            className="px-2 py-1 text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 rounded hover:bg-rose-100 transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                    
                    {/* Recovery Cheques (Nested Tree) */}
                    {isExpanded && hasRecoveries && recoveryCheques.map((recovery, idx) => {
                      const recoveryBounceFine = recovery.bounceFine || 0;
                      const recoveryOutstanding = recovery.status === 'Bounced' 
                        ? (recovery.outstandingAmount ?? ((recovery.amount + recoveryBounceFine) - (recovery.totalRecovered || 0)))
                        : recovery.amount - (recovery.totalRecovered || 0);
                      return (
                        <tr key={recovery._id} className={`${recovery.status === 'Bounced' ? 'bg-rose-50/30' : 'bg-green-50/30'} hover:bg-indigo-50/40`}>
                          <td className="px-3 py-1.5 border-r border-slate-200">
                            <div className="ml-6 flex items-center gap-1">
                              <span className="text-slate-300">└</span>
                              {recovery.bounceRecoveryMethod === 'Cheque' && (
                                <input
                                  type="checkbox"
                                  checked={selectedCheques.has(recovery._id)}
                                  onChange={() => handleSelectCheque(recovery._id)}
                                  className="rounded border-slate-200 focus:ring-indigo-500/20"
                                />
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-1.5 text-xs text-slate-500 border-r border-slate-200">
                            {new Date(recovery.recoveryDate || recovery.depositDate).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-1.5 text-xs text-slate-500 border-r border-slate-200">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold mr-1 ${recovery.bounceRecoveryMethod === 'Cash' ? 'bg-green-100 text-green-700' : recovery.bounceRecoveryMethod === 'Cheque' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                              {recovery.bounceRecoveryMethod}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-xs text-slate-600 border-r border-slate-200">
                            {recovery.chequeNumber || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-xs text-slate-500 border-r border-slate-200">
                            {recovery.retailerName || recovery.retailerId?.name || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-xs text-slate-500 border-r border-slate-200">
                            {recovery.bankName || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-xs text-right font-semibold border-r border-slate-200">
                            <span className={recovery.status === 'Bounced' ? 'text-red-600' : 'text-green-600'}>
                              ₹{recovery.recoveryAmount?.toLocaleString() || recovery.amount.toLocaleString()}
                            </span>
                            {recovery.status === 'Bounced' && recoveryBounceFine > 0 && (
                              <div className="text-[10px] text-orange-600">+ Fine: ₹{recoveryBounceFine.toLocaleString()}</div>
                            )}
                            {recovery.status === 'Bounced' && recoveryOutstanding > 0 && (
                              <div className="text-[10px] text-red-500">Due: ₹{recoveryOutstanding.toLocaleString()}</div>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-center border-r border-slate-200">
                            {recovery.bounceRecoveryMethod === 'Cheque' ? (
                              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${getStatusColor(recovery.status)}`}>
                                {getStatusLabelWithDate(recovery)}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-green-100 text-green-700">
                                Received
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-xs text-slate-500 border-r border-slate-200">
                            {recovery.driverId?.name || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            {recovery.bounceRecoveryMethod === 'Cheque' && (recovery.status === 'Pending' || recovery.status === 'Deposited') ? (
                              <button
                                onClick={() => handleBounceClick(recovery)}
                                className="px-2 py-0.5 text-[10px] font-bold bg-red-50 text-red-600 border border-red-200 rounded hover:bg-red-100 mr-1"
                              >
                                Bounce
                              </button>
                            ) : recovery.bounceRecoveryMethod === 'Cheque' && recovery.status === 'Bounced' && recoveryOutstanding > 0 ? (
                              <button
                                onClick={() => handleRecordRecovery(recovery)}
                                className="px-2 py-0.5 text-[10px] font-bold bg-green-50 text-green-600 border border-green-200 rounded hover:bg-green-100"
                              >
                                Recover
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400">{recovery.remarks || '-'}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {(pagination.pages || 0) > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span>
              Showing {((pagination.page || 1) - 1) * (pagination.limit || appliedFilters.limit || 100) + 1}–{Math.min((pagination.page || 1) * (pagination.limit || appliedFilters.limit || 100), pagination.total || 0)} of {pagination.total || 0} cheques
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePageChange((pagination.page || 1) - 1)}
                disabled={(pagination.page || 1) <= 1}
                className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <span>Page {pagination.page || 1} of {pagination.pages}</span>
              <button
                type="button"
                onClick={() => handlePageChange((pagination.page || 1) + 1)}
                disabled={(pagination.page || 1) >= pagination.pages}
                className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
        </div>
      )}

      {/* BOUNCED CHEQUES VIEW */}
      {viewMode === 'bounced' && (
        <div className="space-y-3">
          {/* Search and Refresh */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Search Bounced Cheques</label>
              <input
                type="text"
                placeholder="Search by cheque number, customer name, bank..."
                value={bouncedSearchTerm}
                onChange={(e) => setBouncedSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadBouncedCheques()}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <button
              onClick={loadBouncedCheques}
              disabled={bouncedLoading}
              className="px-4 py-2 bg-indigo-600 text-white text-sm font-bold rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {bouncedLoading ? 'Loading...' : 'Search'}
            </button>
          </div>

          {/* Filter: All / Pending / Recovered */}
          <div className="flex gap-2">
            {[
              { key: 'all', label: 'All', color: 'gray' },
              { key: 'pending', label: 'Pending Recovery', color: 'red' },
              { key: 'recovered', label: 'Fully Recovered', color: 'green' }
            ].map(f => (
              <button
                key={f.key}
                onClick={() => { setBouncedFilter(f.key); setSelectedBouncedCheques(new Set()); }}
                className={`px-3 py-1.5 text-xs font-bold rounded border transition-colors ${
                  bouncedFilter === f.key
                    ? f.color === 'red' ? 'bg-red-600 text-white border-red-600'
                    : f.color === 'green' ? 'bg-green-600 text-white border-green-600'
                    : 'bg-gray-700 text-white border-gray-700'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {selectedVisibleBouncedCheques.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3" role="status">
              <div>
                <div className="text-sm font-semibold text-slate-800">
                  {selectedVisibleBouncedCheques.length} cheques selected · Total ₹{selectedVisibleBouncedCheques.reduce((sum, cheque) => sum + Number(cheque.amount || 0), 0).toLocaleString('en-IN')}
                </div>
                <div className="mt-1 text-xs text-slate-600">The PDF includes each selected cheque and its full recovery history.</div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setSelectedBouncedCheques(new Set())} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Clear Selection</button>
                <button onClick={handleDownloadBouncedPDF} disabled={downloadingBouncedPDF || bouncedLoading} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
                  {downloadingBouncedPDF ? 'Preparing PDF...' : 'Download Selected PDF'}
                </button>
              </div>
            </div>
          )}
          {/* Summary Cards */}
          {(() => {
            const filteredCheques = visibleBouncedCheques;
            return (
          <div className="grid grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider">Total Bounced</div>
              <div className="text-2xl font-bold text-rose-700">{filteredCheques.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">Total Amount</div>
              <div className="text-2xl font-bold text-amber-700">
                ₹{filteredCheques.reduce((sum, c) => sum + (c.amount || 0), 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider">Total Recovered</div>
              <div className="text-2xl font-bold text-blue-700">
                ₹{filteredCheques.reduce((sum, c) => sum + (c.totalRecovered || 0), 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-red-600 uppercase tracking-wider">Outstanding</div>
              <div className="text-2xl font-bold text-red-700">
                ₹{filteredCheques.reduce((sum, c) => sum + (c.outstandingAmount || 0), 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
            );
          })()}

          {/* Bounced Cheques Table */}
          {bouncedLoading ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
              <div className="animate-spin h-8 w-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full mx-auto mb-2"></div>
              <div className="text-slate-600">Loading bounced cheques...</div>
            </div>
          ) : visibleBouncedCheques.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-slate-600">
              No bounced cheques found.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-x-auto">
              <table className="min-w-full border-collapse">
                <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 text-left w-16 border-r border-slate-200">
                      <input type="checkbox" aria-label="Select all visible bounced cheques" checked={allVisibleBouncedSelected}
                        ref={(input) => { if (input) input.indeterminate = selectedVisibleBouncedCheques.length > 0 && !allVisibleBouncedSelected; }}
                        onChange={toggleAllBouncedSelection} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                    </th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Bounce Date</th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Cheque No.</th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Customer</th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Bank</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Amount</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Fine</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Recovered</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Outstanding</th>
                    <th className="px-3 py-2.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Status</th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {visibleBouncedCheques.map((cheque) => {
                    const isExpanded = expandedBouncedRows.has(cheque._id);
                    const recoveries = recoveryCheques[cheque._id] || [];
                    const hasRebouncedRecovery = recoveries.some(r => r.bounceRecoveryMethod === 'Cheque' && r.status === 'Bounced');
                    const bounceFine = cheque.bounceFine || 0;
                    const totalWithFine = cheque.amount + bounceFine;
                    const outstanding = cheque.outstandingAmount ?? (totalWithFine - (cheque.totalRecovered || 0));
                    const isFullyRecovered = outstanding <= 0 && !hasRebouncedRecovery;
                    
                    return (
                      <React.Fragment key={cheque._id}>
                        {/* Parent Bounced Cheque Row */}
                        <tr className={`hover:bg-indigo-50/40 transition-colors ${isFullyRecovered ? 'bg-green-50/30' : ''}`}>
                          <td className="px-3 py-2 border-r border-slate-200">
                            <div className="flex items-center gap-2">
                            <input type="checkbox" aria-label={`Select bounced cheque ${cheque.chequeNumber}`} checked={selectedBouncedCheques.has(cheque._id)}
                              onChange={() => toggleBouncedSelection(cheque._id)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                            {recoveries.length > 0 && (
                              <button
                                onClick={() => toggleBouncedRow(cheque._id)}
                                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} recoveries for cheque ${cheque.chequeNumber}`}
                                className="text-slate-400 hover:text-slate-700 text-xs"
                              >
                                {isExpanded ? '▼' : '▶'}
                              </button>
                            )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-sm text-slate-700 border-r border-slate-200">
                            {cheque.bouncedAt ? new Date(cheque.bouncedAt).toLocaleDateString('en-IN') : '-'}
                          </td>
                          <td className="px-3 py-2 text-sm font-semibold text-slate-700 border-r border-slate-200">
                            {cheque.chequeNumber}
                          </td>
                          <td className="px-3 py-2 text-sm text-slate-700 border-r border-slate-200">
                            {cheque.customerName || cheque.retailerName || '-'}
                          </td>
                          <td className="px-3 py-2 text-sm text-slate-600 border-r border-slate-200">
                            {cheque.bankName}
                          </td>
                          <td className="px-3 py-2 text-sm text-right font-semibold text-slate-700 border-r border-slate-200">
                            ₹{(cheque.amount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="px-3 py-2 text-sm text-right text-rose-600 font-medium border-r border-slate-200">
                            {editingFineChequeId === cheque._id ? (
                              <div className="flex items-center justify-end gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  value={editingFineValue}
                                  onChange={(e) => setEditingFineValue(e.target.value)}
                                  className="w-20 px-1 py-0.5 text-xs border border-slate-200 rounded text-right"
                                />
                                <button
                                  onClick={() => handleSaveEditFine(cheque)}
                                  disabled={editingFineSaving}
                                  className="px-1.5 py-0.5 text-[9px] font-bold bg-green-50 text-green-700 border border-green-200 rounded hover:bg-green-100 disabled:opacity-50"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={handleCancelEditFine}
                                  disabled={editingFineSaving}
                                  className="px-1.5 py-0.5 text-[9px] font-bold bg-slate-50 text-slate-600 border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1">
                                <span>{bounceFine > 0 ? `₹${bounceFine}` : '-'}</span>
                                <button
                                  onClick={() => handleStartEditFine(cheque)}
                                  className="px-1.5 py-0.5 text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded hover:bg-amber-100"
                                >
                                  Edit
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-sm text-right text-blue-600 font-semibold border-r border-slate-200">
                            ₹{(cheque.totalRecovered || 0).toLocaleString('en-IN')}
                          </td>
                          <td className={`px-3 py-2 text-sm text-right font-bold border-r border-slate-200 ${outstanding > 0 ? 'text-red-600' : 'text-green-600'}`}>
                            ₹{outstanding.toLocaleString('en-IN')}
                          </td>
                          <td className="px-3 py-2 text-center border-r border-slate-200">
                            <div className="flex items-center justify-center gap-1.5">
                              {isFullyRecovered ? (
                                <span className="px-2 py-0.5 bg-green-50 text-green-700 text-[10px] font-bold rounded-full border border-green-200">
                                  RECOVERED
                                </span>
                              ) : hasRebouncedRecovery ? (
                                <span className="px-2 py-0.5 bg-red-50 text-red-700 text-[10px] font-bold rounded-full border border-red-200">
                                  BOUNCED
                                </span>
                              ) : (cheque.totalRecovered || 0) > 0 ? (
                                <span className="px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold rounded-full border border-amber-200">
                                  PARTIAL
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-red-50 text-red-700 text-[10px] font-bold rounded-full border border-red-200">
                                  PENDING
                                </span>
                              )}
                              {!isFullyRecovered && outstanding > 0 && (
                                <button
                                  onClick={() => handleRecordRecovery(cheque)}
                                  className="px-2 py-0.5 text-[10px] font-bold bg-green-50 text-green-600 border border-green-200 rounded hover:bg-green-100 transition-colors"
                                >
                                  Recover
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-sm text-slate-700">
                            {cheque.driverId?.name || cheque.driverName || '-'}
                          </td>
                        </tr>
                        
                        {/* Recovery Payments (Expanded) */}
                        {isExpanded && recoveries.length > 0 && (
                          recoveries.map((recovery, idx) => {
                            const rcvBounceFine = recovery.bounceFine || 0;
                            const rcvTotalWithFine = recovery.amount + rcvBounceFine;
                            const rcvOutstanding = recovery.status === 'Bounced'
                              ? (recovery.outstandingAmount ?? (rcvTotalWithFine - (recovery.totalRecovered || 0)))
                              : 0;
                            return (
                            <React.Fragment key={recovery._id}>
                            <tr className={`${recovery.status === 'Bounced' ? 'bg-rose-50/30' : 'bg-blue-50/30'} hover:bg-indigo-50/60`}>
                              <td className="px-3 py-1.5 border-r border-slate-200"></td>
                              <td className="px-3 py-1.5 text-xs text-slate-500 border-r border-slate-200">
                                <span className="text-slate-300 mr-1">└</span> {new Date(recovery.recoveryDate || recovery.depositDate).toLocaleDateString('en-IN')}
                              </td>
                              <td className="px-3 py-1.5 text-xs text-slate-600 border-r border-slate-200">
                                {recovery.chequeNumber || '-'}
                              </td>
                              <td colSpan="2" className="px-3 py-1.5 text-xs text-slate-500 border-r border-slate-200">
                                <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold mr-1 ${
                                  recovery.bounceRecoveryMethod === 'Cash' ? 'bg-green-100 text-green-700' :
                                  recovery.bounceRecoveryMethod === 'Cheque' ? 'bg-blue-100 text-blue-700' :
                                  'bg-gray-100 text-gray-700'
                                }`}>
                                  {recovery.bounceRecoveryMethod || 'Recovery'}
                                </span>
                                {recovery.bankName && ` ${recovery.bankName}`}
                              </td>
                              <td className="px-3 py-1.5 text-xs text-right font-semibold text-blue-700 border-r border-slate-200">
                                ₹{(recovery.amount || recovery.recoveryAmount || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="px-3 py-1.5 text-xs text-right border-r border-slate-200">
                                {recovery.status === 'Bounced' ? (
                                  editingFineChequeId === recovery._id ? (
                                    <div className="flex items-center justify-end gap-1">
                                      <input
                                        type="number"
                                        min="0"
                                        value={editingFineValue}
                                        onChange={(e) => setEditingFineValue(e.target.value)}
                                        className="w-16 px-1 py-0.5 text-[10px] border border-slate-200 rounded text-right"
                                      />
                                      <button
                                        onClick={() => handleSaveEditFine(recovery)}
                                        disabled={editingFineSaving}
                                        className="px-1 py-0.5 text-[8px] font-bold bg-green-50 text-green-700 border border-green-200 rounded hover:bg-green-100 disabled:opacity-50"
                                      >
                                        Save
                                      </button>
                                      <button
                                        onClick={handleCancelEditFine}
                                        disabled={editingFineSaving}
                                        className="px-1 py-0.5 text-[8px] font-bold bg-slate-50 text-slate-600 border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-end gap-1">
                                      <span className="text-rose-600 font-medium">₹{rcvBounceFine.toLocaleString('en-IN')}</span>
                                      <button
                                        onClick={() => handleStartEditFine(recovery)}
                                        className="px-1 py-0.5 text-[8px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded hover:bg-amber-100"
                                      >
                                        Edit
                                      </button>
                                    </div>
                                  )
                                ) : '-'}
                              </td>
                              <td className="px-3 py-1.5 text-xs text-right border-r border-slate-200">
                                {(recovery.totalRecovered || 0) > 0 ? (
                                  <span className="text-blue-600 font-semibold">₹{(recovery.totalRecovered || 0).toLocaleString('en-IN')}</span>
                                ) : '-'}
                              </td>
                              <td className={`px-3 py-1.5 text-xs text-right font-bold border-r border-slate-200 ${rcvOutstanding > 0 ? 'text-red-600' : ''}`}>
                                {recovery.status === 'Bounced' ? `₹${rcvOutstanding.toLocaleString('en-IN')}` : '-'}
                              </td>
                              <td className="px-3 py-1.5 text-center border-r border-slate-200">
                                <div className="flex items-center justify-center gap-1">
                                  <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded-full border ${
                                    recovery.status === 'Cleared' ? 'bg-green-50 text-green-700 border-green-200' :
                                    recovery.status === 'Bounced' ? 'bg-red-50 text-red-700 border-red-200' :
                                    'bg-gray-50 text-gray-700 border-gray-200'
                                  }`}>
                                    {getStatusLabelWithDate(recovery)}
                                  </span>
                                  {recovery.bounceRecoveryMethod === 'Cheque' && (recovery.status === 'Pending' || recovery.status === 'Deposited') && (
                                    <button
                                      onClick={() => handleBounceClick(recovery)}
                                      className="px-1.5 py-0.5 text-[9px] font-bold bg-red-50 text-red-600 border border-red-200 rounded hover:bg-red-100"
                                    >
                                      Bounce
                                    </button>
                                  )}
                                  {/* RECOVER BUTTON HIDDEN - Functionality commented out
                                  {recovery.bounceRecoveryMethod === 'Cheque' && recovery.status === 'Bounced' && (
                                    <button
                                      onClick={() => handleRecordRecovery(recovery)}
                                      className="px-1.5 py-0.5 text-[9px] font-bold bg-green-50 text-green-600 border border-green-200 rounded hover:bg-green-100"
                                    >
                                      Recover
                                    </button>
                                  )}
                                  */}
                                </div>
                              </td>
                              <td className="px-3 py-1.5 text-xs text-slate-700">
                                {recovery.driverId?.name || recovery.driverName || '-'}
                              </td>
                            </tr>

                          {/* Sub-Recovery Cheques (3rd level - recoveries of bounced recovery cheques) */}
                          {recovery.status === 'Bounced' && (recoveryCheques[recovery._id?.toString()] || recoveryCheques[recovery._id] || []).map((subRecovery) => {
                            const subFine = subRecovery.bounceFine || 0;
                            const subOutstanding = subRecovery.status === 'Bounced'
                              ? (subRecovery.outstandingAmount ?? ((subRecovery.amount + subFine) - (subRecovery.totalRecovered || 0)))
                              : 0;
                            return (
                              <tr key={subRecovery._id} className={`${subRecovery.status === 'Bounced' ? 'bg-rose-50/20' : 'bg-emerald-50/20'} hover:bg-indigo-50/40`}>
                                <td className="px-3 py-1 border-r border-slate-200"></td>
                                <td className="px-3 py-1 text-[10px] text-slate-500 border-r border-slate-200">
                                  <span className="text-slate-200 ml-4">└</span> {new Date(subRecovery.recoveryDate || subRecovery.depositDate).toLocaleDateString('en-IN')}
                                </td>
                                <td className="px-3 py-1 text-[10px] text-slate-600 border-r border-slate-200">
                                  {subRecovery.chequeNumber || '-'}
                                </td>
                                <td colSpan="2" className="px-3 py-1 text-[10px] text-slate-500 border-r border-slate-200">
                                  <span className={`inline-block px-1 py-0.5 rounded text-[8px] font-bold mr-1 ${
                                    subRecovery.bounceRecoveryMethod === 'Cash' ? 'bg-green-100 text-green-700' :
                                    subRecovery.bounceRecoveryMethod === 'Cheque' ? 'bg-blue-100 text-blue-700' :
                                    'bg-gray-100 text-gray-700'
                                  }`}>
                                    {subRecovery.bounceRecoveryMethod || 'Recovery'}
                                  </span>
                                  {subRecovery.bankName && ` ${subRecovery.bankName}`}
                                </td>
                                <td className="px-3 py-1 text-[10px] text-right font-semibold text-blue-600 border-r border-slate-200">
                                  ₹{(subRecovery.amount || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="px-3 py-1 text-[10px] text-right border-r border-slate-200">
                                  {subRecovery.status === 'Bounced' ? (
                                    editingFineChequeId === subRecovery._id ? (
                                      <div className="flex items-center justify-end gap-1">
                                        <input
                                          type="number"
                                          min="0"
                                          value={editingFineValue}
                                          onChange={(e) => setEditingFineValue(e.target.value)}
                                          className="w-14 px-1 py-0.5 text-[9px] border border-slate-200 rounded text-right"
                                        />
                                        <button
                                          onClick={() => handleSaveEditFine(subRecovery)}
                                          disabled={editingFineSaving}
                                          className="px-1 py-0.5 text-[8px] font-bold bg-green-50 text-green-700 border border-green-200 rounded hover:bg-green-100 disabled:opacity-50"
                                        >
                                          Save
                                        </button>
                                        <button
                                          onClick={handleCancelEditFine}
                                          disabled={editingFineSaving}
                                          className="px-1 py-0.5 text-[8px] font-bold bg-slate-50 text-slate-600 border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-end gap-1">
                                        <span className="text-rose-600 font-medium">₹{subFine.toLocaleString('en-IN')}</span>
                                        <button
                                          onClick={() => handleStartEditFine(subRecovery)}
                                          className="px-1 py-0.5 text-[8px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded hover:bg-amber-100"
                                        >
                                          Edit
                                        </button>
                                      </div>
                                    )
                                  ) : '-'}
                                </td>
                                <td className="px-3 py-1 text-[10px] text-right border-r border-slate-200">
                                  {(subRecovery.totalRecovered || 0) > 0 ? (
                                    <span className="text-blue-600 font-semibold">₹{(subRecovery.totalRecovered || 0).toLocaleString('en-IN')}</span>
                                  ) : '-'}
                                </td>
                                <td className={`px-3 py-1 text-[10px] text-right font-bold border-r border-slate-200 ${subOutstanding > 0 ? 'text-red-600' : ''}`}>
                                  {subRecovery.status === 'Bounced' ? `₹${subOutstanding.toLocaleString('en-IN')}` : '-'}
                                </td>
                                <td className="px-3 py-1 text-center border-r border-slate-200">
                                  <div className="flex items-center justify-center gap-1">
                                    <span className={`px-1 py-0.5 text-[8px] font-bold rounded-full border ${
                                      subRecovery.status === 'Cleared' ? 'bg-green-50 text-green-700 border-green-200' :
                                      subRecovery.status === 'Bounced' ? 'bg-red-50 text-red-700 border-red-200' :
                                      'bg-gray-50 text-gray-700 border-gray-200'
                                    }`}>
                                      {getStatusLabelWithDate(subRecovery)}
                                    </span>
                                    {subRecovery.bounceRecoveryMethod === 'Cheque' && (subRecovery.status === 'Pending' || subRecovery.status === 'Deposited') && (
                                      <button
                                        onClick={() => handleBounceClick(subRecovery)}
                                        className="px-1 py-0.5 text-[8px] font-bold bg-red-50 text-red-600 border border-red-200 rounded hover:bg-red-100"
                                      >
                                        Bounce
                                      </button>
                                    )}
                                    {subRecovery.bounceRecoveryMethod === 'Cheque' && subRecovery.status === 'Bounced' && (
                                      <button
                                        onClick={() => handleRecordRecovery(subRecovery)}
                                        className="px-1.5 py-0.5 text-[8px] font-bold bg-green-50 text-green-600 border border-green-200 rounded hover:bg-green-100"
                                      >
                                        Recover
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-1 text-[10px] text-slate-700">
                                  {subRecovery.driverId?.name || subRecovery.driverName || '-'}
                                </td>
                              </tr>
                            );
                          })}
                          </React.Fragment>
                          );})
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {viewMode === 'daywise' && (
        // DAY-WISE VIEW
        <div className="space-y-6">
          {groupChequesByDate(cheques).map((dayGroup) => (
            <div key={dayGroup.date} className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
              {/* Date Header */}
              <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-6 py-3 flex justify-between items-center rounded-t-lg">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">📅</span>
                  <h3 className="text-lg font-bold">{formatDate(dayGroup.date)}</h3>
                  <span className="text-sm opacity-80">({dayGroup.cheques.length} cheques)</span>
                </div>
                <div className="flex gap-6 text-sm">
                  <div>
                    <span className="opacity-80">Total:</span>{' '}
                    <span className="font-bold">{formatCurrency(dayGroup.totalAmount)}</span>
                  </div>
                  <div className="flex gap-3">
                    {dayGroup.statusCounts.Pending > 0 && (
                      <span className="bg-slate-200/20 text-white px-2 py-0.5 border border-white/30 rounded">
                        Pending: {dayGroup.statusCounts.Pending}
                      </span>
                    )}
                    {dayGroup.statusCounts.Cleared > 0 && (
                      <span className="bg-white/20 text-white px-2 py-0.5 rounded">
                        Cleared: {dayGroup.statusCounts.Cleared}
                      </span>
                    )}
                    {dayGroup.statusCounts.Bounced > 0 && (
                      <span className="bg-white/10 text-white px-2 py-0.5 border border-white/20 rounded-lg">
                        Bounced: {dayGroup.statusCounts.Bounced}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Cheques List */}
              <div className="divide-y divide-slate-200">
                {dayGroup.cheques.map((cheque) => {
                  const recoveryCheques = getRecoveryCheques(cheque._id);
                  const hasRecoveries = recoveryCheques.length > 0;
                  const isExpanded = expandedRows.has(cheque._id);
                  // Use database outstandingAmount (includes bounce fine of ₹590 for bounced cheques)
                  const outstandingAmount = cheque.outstandingAmount || ((cheque.amount + (cheque.bounceFine || 0)) - (cheque.totalRecovered || 0));
                  
                  return (
                    <div key={cheque._id} className="px-6 py-4 hover:bg-indigo-50/40">
                      {/* Main Cheque */}
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            {hasRecoveries && (
                              <button
                                onClick={() => toggleRowExpansion(cheque._id)}
                                className="text-slate-500 hover:text-slate-700 text-lg"
                              >
                                {isExpanded ? '▼' : '▶'}
                              </button>
                            )}
                            <input
                              type="checkbox"
                              checked={selectedCheques.has(cheque._id)}
                              onChange={() => handleSelectCheque(cheque._id)}
                              className="rounded border-slate-200 focus:ring-indigo-500/20"
                            />
                            <h4 className="text-[13px] font-bold text-slate-800">
                              {cheque.retailerName || cheque.retailerId?.name || 'N/A'}
                            </h4>
                            <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(cheque.status)}`}>
                              {getStatusLabelWithDate(cheque)}
                            </span>
                            {cheque.billReference && (
                              <span className="ml-2 text-xs bg-slate-50 text-slate-700 px-2 py-0.5 border border-slate-200 rounded">
                                {cheque.billReference.type}: {cheque.billReference.billNumber}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-4 gap-4 text-[13px]">
                            <div>
                              <span className="text-slate-500">Cheque #:</span>{' '}
                              <span className="font-semibold text-slate-700">{cheque.chequeNumber}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Bank:</span>{' '}
                              <span className="font-semibold text-slate-700">{cheque.bankName}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Driver:</span>{' '}
                              <span className="font-semibold text-slate-700">{cheque.driverId?.name || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Deposit:</span>{' '}
                              <span className="font-semibold text-slate-700">
                                {formatDate(cheque.depositDate)}
                              </span>
                            </div>
                          </div>
                          {cheque.status === 'Bounced' && cheque.totalRecovered > 0 && (
                            <div className="text-xs text-emerald-600 mt-2">
                              ✓ Recovered: {formatCurrency(cheque.totalRecovered)} | Outstanding: {formatCurrency(outstandingAmount)}
                            </div>
                          )}
                          {cheque.source && (
                            <div className="text-xs text-slate-500 mt-2 italic">Source: {cheque.source}</div>
                          )}
                          {cheque.remarks && (
                            <div className="text-xs text-slate-500 mt-2 italic">"{cheque.remarks}"</div>
                          )}
                        </div>
                        <div className="text-right ml-6">
                          <div className="text-[13px] text-slate-500 mb-1">Amount</div>
                          <div className="text-lg font-bold text-slate-800">{formatCurrency(cheque.amount)}</div>
                          {cheque.status === 'Bounced' && cheque.bounceFine > 0 && (
                            <div className="text-xs text-orange-600">+ Fine: ₹{cheque.bounceFine.toLocaleString()}</div>
                          )}
                          {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                            <div className="text-sm font-bold text-rose-600">Outstanding: ₹{outstandingAmount.toLocaleString()}</div>
                          )}
                          {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                            <button
                              onClick={() => handleRecordRecovery(cheque)}
                              className="mt-2 px-3 py-1 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                            >
                              Record Recovery
                            </button>
                          )}
                        </div>
                      </div>
                      
                      {/* Recovery Cheques */}
                      {isExpanded && hasRecoveries && (
                        <div className="ml-12 mt-3 space-y-2 border-l-2 border-slate-200 pl-4">
                          {recoveryCheques.map((recovery) => {
                            const recoveryBounceFine = recovery.bounceFine || 0;
                            const recoveryOutstanding = recovery.status === 'Bounced'
                              ? (recovery.outstandingAmount ?? ((recovery.amount + recoveryBounceFine) - (recovery.totalRecovered || 0)))
                              : recovery.amount - (recovery.totalRecovered || 0);
                            return (
                              <div key={recovery._id} className={`p-3 ${recovery.status === 'Bounced' ? 'bg-slate-50 border border-slate-200 rounded-lg' : 'bg-white border border-slate-200 rounded-lg'}`}>
                                <div className="flex justify-between items-start">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className={`text-slate-800 text-sm font-bold`}>
                                        └─ {recovery.bounceRecoveryMethod === 'Cash' && '💵 '}
                                        {recovery.bounceRecoveryMethod === 'Online' && '📱 '}
                                        {recovery.bounceRecoveryMethod === 'Cheque' && '📝 '}
                                        {recovery.bounceRecoveryMethod === 'Credit Adjustment' && '📋 '}
                                        {recovery.bounceRecoveryMethod === 'Other' && '⚙️ '}
                                        Recovery {recovery.bounceRecoveryMethod}
                                      </span>
                                      <span className={`px-2 py-0.5 text-xs font-bold ${getStatusColor(recovery.status)}`}>
                                        {recovery.bounceRecoveryMethod !== 'Cheque' ? 'Received' : getStatusLabelWithDate(recovery)}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      {recovery.bounceRecoveryMethod === 'Cheque' && (
                                        <>
                                          Cheque: {recovery.chequeNumber} | Bank: {recovery.bankName}
                                        </>
                                      )}
                                      {recovery.bounceRecoveryMethod !== 'Cheque' && recovery.recoveryDate && (
                                        <>
                                          Date: {new Date(recovery.recoveryDate).toLocaleDateString()}
                                        </>
                                      )}
                                      {recovery.remarks && ` | ${recovery.remarks}`}
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <div className="text-sm font-bold text-slate-800">{formatCurrency(recovery.amount)}</div>
                                    {recovery.status === 'Bounced' && recoveryBounceFine > 0 && (
                                      <div className="text-[10px] text-orange-600">+ Fine: ₹{recoveryBounceFine.toLocaleString()}</div>
                                    )}
                                    {recovery.status === 'Bounced' && recoveryOutstanding > 0 && (
                                      <div className="text-[10px] text-red-600 font-bold">Due: ₹{recoveryOutstanding.toLocaleString()}</div>
                                    )}
                                    {recovery.bounceRecoveryMethod === 'Cheque' && (recovery.status === 'Pending' || recovery.status === 'Deposited') && (
                                      <button
                                        onClick={() => handleBounceClick(recovery)}
                                        className="mt-1 px-2 py-0.5 text-xs bg-red-100 text-red-700 border border-red-200 hover:bg-red-200"
                                      >
                                        Bounce
                                      </button>
                                    )}
                                    {recovery.bounceRecoveryMethod === 'Cheque' && recovery.status === 'Bounced' && recoveryOutstanding > 0 && (
                                      <button
                                        onClick={() => handleRecordRecovery(recovery)}
                                        className="mt-1 px-2 py-0.5 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                                      >
                                        Recover
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bulk Update Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="w-full max-w-md rounded-lg shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-6 py-4 rounded-t-lg">
              <h3 className="text-lg font-semibold">
                Update {selectedCheques.size} Cheques
              </h3>
            </div>
            <div className="bg-white rounded-b-lg p-6">
            <div className="space-y-4">
              <Select
                label="New Status"
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
                options={[
                  { value: 'Deposited', label: 'Deposited' },
                  { value: 'Cleared', label: 'Cleared' },
                  { value: 'Bounced', label: 'Bounced' },
                  { value: 'Cancelled', label: 'Cancelled' }
                ]}
              />
              
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Remarks (Optional)
                </label>
                <textarea
                  value={bulkRemarks}
                  onChange={(e) => setBulkRemarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  rows="3"
                  placeholder="Enter remarks..."
                />
              </div>

              {(bulkStatus === 'Deposited' || bulkStatus === 'Cleared') && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Status Date
                  </label>
                  <input
                    type="date"
                    value={bulkStatusDate}
                    onChange={(e) => setBulkStatusDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              )}
              
              <div className="flex gap-2">
                <Button
                  onClick={handleBulkUpdate}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700"
                >
                  Update
                </Button>
                <Button
                  onClick={() => {
                    setShowBulkModal(false);
                    setBulkStatusDate(new Date().toLocaleDateString('en-CA'));
                  }}
                  variant="secondary"
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Cheque Edit Modal */}
      {chequeEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={() => setChequeEditModal(null)}>
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-3 rounded-t-xl flex justify-between items-center">
              <h3 className="text-sm font-bold text-white">✏️ Edit Cheque — {chequeEditModal.cheque.chequeNumber}</h3>
              <button onClick={() => setChequeEditModal(null)} className="text-white/80 hover:text-white text-lg font-bold leading-none">✕</button>
            </div>
            {/* Last Updated */}
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              Last Updated: {chequeEditModal.cheque.updatedAt ? new Date(chequeEditModal.cheque.updatedAt).toLocaleString('en-IN') : 'Unknown'}
            </div>
            {/* Fields */}
            <div className="px-4 py-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Deposit Date</label>
                <input type="date" value={chequeEditModal.form.depositDate}
                  onChange={e => setChequeEditModal(prev => ({ ...prev, form: { ...prev.form, depositDate: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Created Date</label>
                <input type="date" value={chequeEditModal.form.createdAt}
                  onChange={e => setChequeEditModal(prev => ({ ...prev, form: { ...prev.form, createdAt: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Cheque Number</label>
                <input type="text" value={chequeEditModal.form.chequeNumber}
                  onChange={e => setChequeEditModal(prev => ({ ...prev, form: { ...prev.form, chequeNumber: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹)</label>
                <input type="number" value={chequeEditModal.form.amount}
                  onChange={e => setChequeEditModal(prev => ({ ...prev, form: { ...prev.form, amount: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name</label>
                <input type="text" value={chequeEditModal.form.bankName}
                  onChange={e => setChequeEditModal(prev => ({ ...prev, form: { ...prev.form, bankName: e.target.value } }))}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
            </div>
            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button onClick={() => setChequeEditModal(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors">
                Cancel
              </button>
              <button onClick={handleChequeEditSave} disabled={chequeEditSaving}
                className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50">
                {chequeEditSaving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bounce Recovery Modal */}
      {showRecoveryModal && selectedChequeForRecovery && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg shadow-sm">
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-6 py-4 rounded-t-lg">
              <h3 className="text-lg font-semibold">
                Record Bounce Recovery
              </h3>
            </div>
            <div className="bg-white rounded-b-lg p-6">
            {/* Original Cheque Info */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-4">
              <h4 className="font-bold text-slate-800 mb-2">Bounced Cheque Details</h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-slate-500">Cheque #:</span>
                  <span className="ml-2 font-bold text-slate-800">{selectedChequeForRecovery.chequeNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Bank:</span>
                  <span className="ml-2 font-bold text-slate-800">{selectedChequeForRecovery.bankName}</span>
                </div>
                <div>
                  <span className="text-slate-500">Original Amount:</span>
                  <span className="ml-2 font-bold text-slate-800">₹{selectedChequeForRecovery.amount.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-slate-500">Total Recovered:</span>
                  <span className="ml-2 font-bold text-slate-800">
                    ₹{(selectedChequeForRecovery.totalRecovered || 0).toLocaleString()}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">Outstanding Amount:</span>
                  <span className="ml-2 font-bold text-slate-800">
                    ₹{((selectedChequeForRecovery.amount + (selectedChequeForRecovery.bounceFine || 0)) - (selectedChequeForRecovery.totalRecovered || 0)).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
            
            {/* Recovery Form */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Recovery Method"
                  value={recoveryData.recoveryMethod}
                  onChange={(e) => setRecoveryData({...recoveryData, recoveryMethod: e.target.value})}
                  options={[
                    { value: 'Online', label: 'Online' },
                    { value: 'Other', label: 'Other' }
                  ]}
                />
                
                <Input
                  label="Recovery Date"
                  type="date"
                  value={recoveryData.recoveryDate}
                  onChange={(e) => setRecoveryData({...recoveryData, recoveryDate: e.target.value})}
                />
              </div>
              
              <Input
                label="Recovery Amount"
                type="number"
                placeholder="Enter amount received"
                value={recoveryData.recoveryAmount}
                onChange={(e) => setRecoveryData({...recoveryData, recoveryAmount: e.target.value})}
                min="0"
                max={(selectedChequeForRecovery.amount + (selectedChequeForRecovery.bounceFine || 0)) - (selectedChequeForRecovery.totalRecovered || 0)}
              />
              
              {/* Cheque Details (shown only if recovery method is Cheque) */}
              {recoveryData.recoveryMethod === 'Cheque' && (
                <div className="bg-slate-50 p-4 rounded-lg space-y-4">
                  <h4 className="font-semibold text-slate-700">New Cheque Details</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      label="Cheque Number"
                      type="text"
                      placeholder="Enter cheque number"
                      value={recoveryData.chequeNumber}
                      onChange={(e) => setRecoveryData({...recoveryData, chequeNumber: e.target.value})}
                    />
                    
                    <Input
                      label="Cheque Date"
                      type="date"
                      value={recoveryData.chequeDate}
                      onChange={(e) => setRecoveryData({...recoveryData, chequeDate: e.target.value})}
                    />
                  </div>
                  
                  <Input
                    label="Bank Name"
                    type="text"
                    placeholder="Enter bank name"
                    value={recoveryData.bankName}
                    onChange={(e) => setRecoveryData({...recoveryData, bankName: e.target.value})}
                  />
                </div>
              )}
              
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Remarks (Optional)
                </label>
                <textarea
                  value={recoveryData.remarks}
                  onChange={(e) => setRecoveryData({...recoveryData, remarks: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  rows="3"
                  placeholder="Enter any additional remarks..."
                />
              </div>
              
              {/* Recovery Summary */}
              {recoveryData.recoveryAmount && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <h4 className="font-bold text-slate-800 mb-2">Recovery Summary</h4>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Recovery Amount:</span>
                      <span className="font-bold text-slate-800">₹{parseFloat(recoveryData.recoveryAmount).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">New Total Recovered:</span>
                      <span className="font-bold text-slate-800">
                        ₹{((selectedChequeForRecovery.totalRecovered || 0) + parseFloat(recoveryData.recoveryAmount)).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1">
                      <span className="text-slate-500">Remaining Outstanding:</span>
                      <span className="font-bold text-slate-800">
                        ₹{((selectedChequeForRecovery.amount + (selectedChequeForRecovery.bounceFine || 0)) - (selectedChequeForRecovery.totalRecovered || 0) - parseFloat(recoveryData.recoveryAmount)).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              )}
              
              <div className="flex gap-2 pt-4">
                <Button
                  onClick={handleSaveRecovery}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700"
                >
                  Save Recovery
                </Button>
                <Button
                  onClick={() => {
                    setShowRecoveryModal(false);
                    setSelectedChequeForRecovery(null);
                  }}
                  variant="secondary"
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* NEW: Bounce Cheque Modal */}
      {showBounceModal && selectedChequeForBounce && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="max-w-2xl w-full max-h-[90vh] overflow-y-auto rounded-lg shadow-sm">
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white px-6 py-4 rounded-t-lg flex justify-between items-center">
              <h2 className="text-lg font-semibold">Mark Cheque as Bounced</h2>
              <button
                onClick={() => {
                  setShowBounceModal(false);
                  setSelectedChequeForBounce(null);
                }}
                className="text-white/70 hover:text-white"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="bg-white rounded-b-lg p-6">

            {/* Cheque Details */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-6">
              <h3 className="font-bold text-slate-800 mb-3">Cheque Details</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-slate-500">Cheque Number:</span>
                  <span className="ml-2 font-bold">{selectedChequeForBounce.chequeNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Amount:</span>
                  <span className="ml-2 font-bold">₹{selectedChequeForBounce.amount?.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-slate-500">Customer:</span>
                  <span className="ml-2 font-bold">{selectedChequeForBounce.retailerName}</span>
                </div>
                <div>
                  <span className="text-slate-500">Bank:</span>
                  <span className="ml-2 font-bold">{selectedChequeForBounce.bankName}</span>
                </div>
              </div>
            </div>

            {/* Bounce Form */}
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Bounce Reason *
                </label>
                <select
                  value={bounceData.bounceReason}
                  onChange={(e) => setBounceData({...bounceData, bounceReason: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="Insufficient Funds">Insufficient Funds</option>
                  <option value="Account Closed">Account Closed</option>
                  <option value="Signature Mismatch">Signature Mismatch</option>
                  <option value="Stop Payment">Stop Payment</option>
                  <option value="Refer to Drawer">Refer to Drawer</option>
                  <option value="Post-Dated">Post-Dated Cheque</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Bounce Date
                </label>
                <Input
                  type="date"
                  value={bounceData.bounceDate}
                  onChange={(e) => setBounceData({...bounceData, bounceDate: e.target.value})}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Bounce Fine (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-semibold">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={bounceData.bounceFine}
                    onChange={(e) => setBounceData({...bounceData, bounceFine: e.target.value})}
                    className="w-full pl-7 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-500 text-sm font-semibold"
                    placeholder="590"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Fine added on top of cheque amount. Set 0 for no fine.</p>
                <div className="mt-1 text-xs font-semibold text-red-600">
                  Total Outstanding: ₹{((selectedChequeForBounce?.amount || 0) + (parseFloat(bounceData.bounceFine) || 0)).toLocaleString()}
                </div>
              </div>

              {/* Impact Warning */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <h4 className="font-bold text-slate-800 mb-2 flex items-center">
                  <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  This action will:
                </h4>
                <ul className="text-sm text-slate-700 space-y-1 ml-7">
                  <li>✓ Mark cheque status as "Bounced"</li>
                  <li className="text-slate-500">• No credit balance changes</li>
                  <li className="text-slate-500">• No ledger entries created</li>
                </ul>
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  onClick={handleBounceCheque}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700"
                >
                  Confirm Bounce
                </Button>
                <Button
                  onClick={() => {
                    setShowBounceModal(false);
                    setSelectedChequeForBounce(null);
                  }}
                  variant="secondary"
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Counter Cheque Modal */}
      {showAddChequeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-800">Add Counter Cheque</h2>
              <button onClick={() => { setShowAddChequeModal(false); setIsManualRetailerEntry(false); }} className="text-slate-400 hover:text-slate-700 text-lg">&times;</button>
            </div>

            {/* Body */}
            <div className="px-5 py-4 space-y-3">
              {/* Cheque Number */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Number *</label>
                <input
                  type="text"
                  value={addChequeForm.chequeNumber}
                  onChange={e => setAddChequeForm({ ...addChequeForm, chequeNumber: e.target.value })}
                  placeholder="e.g. 001234"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                />
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Date</label>
                  <input type="date" aria-label="Cheque Date" value={addChequeForm.chequeDate}
                    onChange={e => setAddChequeForm({ ...addChequeForm, chequeDate: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Submit Date</label>
                  <input type="date" aria-label="Submit Date" value={addChequeForm.submitDate}
                    onChange={e => setAddChequeForm({ ...addChequeForm, submitDate: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500" />
                </div>
              </div>

              {/* Retailer */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Retailer</label>
                <select
                  value={addChequeForm.retailerId}
                  onChange={e => {
                    const r = retailers.find(rt => rt._id === e.target.value);
                    setIsManualRetailerEntry(false);
                    setAddChequeForm({ ...addChequeForm, retailerId: e.target.value, retailerName: r?.shopName || r?.name || '' });
                  }}
                  className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
                >
                  <option value="">— Select Retailer —</option>
                  {retailers.map(r => <option key={r._id} value={r._id}>{r.shopName || r.name}</option>)}
                </select>
                <input
                  type="text"
                  value={addChequeForm.retailerName}
                  onDoubleClick={() => setIsManualRetailerEntry(true)}
                  onChange={e => {
                    if (!isManualRetailerEntry) return;
                    setAddChequeForm({ ...addChequeForm, retailerId: '', retailerName: e.target.value });
                  }}
                  readOnly={!isManualRetailerEntry}
                  placeholder={isManualRetailerEntry ? 'Type retailer name manually' : 'Double-click to type retailer name manually'}
                  className={`mt-2 w-full border rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 ${isManualRetailerEntry ? 'border-green-500 focus:border-green-500 bg-white' : 'border-slate-200 bg-slate-50 text-slate-500 cursor-text'}`}
                />
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">Double-click the box above to type retailer manually.</span>
                  {isManualRetailerEntry && (
                    <button
                      type="button"
                      onClick={() => setIsManualRetailerEntry(false)}
                      className="text-[10px] font-semibold text-green-700 hover:text-green-800"
                    >
                      Use dropdown
                    </button>
                  )}
                </div>
              </div>

              {/* Bank + Amount */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bank Name</label>
                  <input type="text" value={addChequeForm.bankName}
                    onChange={e => setAddChequeForm({ ...addChequeForm, bankName: e.target.value })}
                    placeholder="e.g. SBI"
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Amount *</label>
                  <input type="number" min="0" value={addChequeForm.amount}
                    onChange={e => setAddChequeForm({ ...addChequeForm, amount: e.target.value })}
                    placeholder="0"
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500" />
                </div>
              </div>

              {/* Status + Driver */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Status</label>
                  <select value={addChequeForm.status}
                    onChange={e => setAddChequeForm({ ...addChequeForm, status: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500">
                    <option value="Pending">Pending</option>
                    <option value="Deposited">Deposited</option>
                    <option value="Cleared">Cleared</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver</label>
                  <select value={addChequeForm.driverId}
                    onChange={e => setAddChequeForm({ ...addChequeForm, driverId: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500">
                    <option value="">— None —</option>
                    {drivers.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks (optional)</label>
                <input type="text" value={addChequeForm.remarks}
                  onChange={e => setAddChequeForm({ ...addChequeForm, remarks: e.target.value })}
                  placeholder="Optional note"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500" />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 rounded-b-xl">
              <button
                onClick={() => { setShowAddChequeModal(false); setIsManualRetailerEntry(false); }}
                className="px-4 py-1.5 bg-white text-slate-600 text-xs font-bold border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCounterCheque}
                disabled={addChequeSaving || !addChequeForm.chequeNumber.trim() || !addChequeForm.amount || Number(addChequeForm.amount) <= 0}
                className="px-4 py-1.5 bg-green-600 text-white text-xs font-bold rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {addChequeSaving ? 'Saving...' : 'Save Cheque'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChequeManagement;
