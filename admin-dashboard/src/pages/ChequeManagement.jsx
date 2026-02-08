/**
 * Cheque Management Page
 * Manage all cheques with filters, bulk updates, and PDF reports
 */

import React, { useState, useEffect } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Loading from '../components/Loading';
import * as chequeService from '../services/chequeService';
import * as driverService from '../services/driverService';
import * as retailerService from '../services/retailerService';

const ChequeManagement = () => {
  // State
  const [cheques, setCheques] = useState([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [retailers, setRetailers] = useState([]);
  const [pagination, setPagination] = useState({});
  
  // View mode: 'list' (default), 'daywise'
  const [viewMode, setViewMode] = useState('list');
  
  // Filters
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    status: '',
    bankName: '',
    retailerId: '',
    driverId: '',
    chequeNumber: '',
    amountMin: '',
    amountMax: '',
    page: 1,
    limit: 50
  });

  // Selection
  const [selectedCheques, setSelectedCheques] = useState(new Set());
  const [selectAll, setSelectAll] = useState(false);

  // Bulk update modal
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkStatus, setBulkStatus] = useState('Cleared');
  const [bulkRemarks, setBulkRemarks] = useState('');

  // Bounce modal (NEW)
  const [showBounceModal, setShowBounceModal] = useState(false);
  const [selectedChequeForBounce, setSelectedChequeForBounce] = useState(null);
  const [bounceData, setBounceData] = useState({
    bounceReason: 'Insufficient Funds',
    bounceDate: new Date().toISOString().split('T')[0],
    bouncedBy: null
  });

  // Bounce recovery modal
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [selectedChequeForRecovery, setSelectedChequeForRecovery] = useState(null);
  const [recoveryData, setRecoveryData] = useState({
    recoveryMethod: 'Cash',
    recoveryAmount: '',
    recoveryDate: new Date().toISOString().split('T')[0],
    chequeNumber: '',
    chequeDate: '',
    bankName: '',
    remarks: ''
  });
  
  // Expanded rows for tree view
  const [expandedRows, setExpandedRows] = useState(new Set());

  // Load initial data
  useEffect(() => {
    loadDrivers();
    loadRetailers();
  }, []);

  useEffect(() => {
    loadCheques();
    loadSummary();
  }, [filters]);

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

  const loadCheques = async () => {
    try {
      setLoading(true);
      const data = await chequeService.getAllCheques(filters);
      
      console.log('=== CHEQUE DEBUG ===');
      console.log('API Response:', data);
      console.log('Has cheques property?', data && data.cheques);
      console.log('Is array?', Array.isArray(data));
      console.log('Cheques count:', data?.cheques?.length || 0);
      console.log('==================');
      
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
      console.error('Error loading cheques:', error);
      setCheques([]);
      setPagination({ total: 0, page: 1, pages: 1 });
      alert('Failed to load cheques: ' + (error.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const data = await chequeService.getChequeSummary(
        filters.startDate,
        filters.endDate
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
        bulkRemarks
      );
      
      console.log('[BulkUpdate] Result:', result);
      
      const success = result?.success || 0;
      const failed = result?.failed || 0;
      
      alert(`Updated ${success} cheques successfully${failed > 0 ? `, ${failed} failed` : ''}`);
      
      setShowBulkModal(false);
      setBulkRemarks('');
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
        bounceData.bounceReason || 'Cheque bounced'
      );
      
      console.log('[Bounce] Result:', result);
      
      if (result.success) {
        alert('Cheque marked as bounced successfully!');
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
      // Pass selected cheque IDs to the service
      const selectedIds = Array.from(selectedCheques);
      await chequeService.downloadChequePDF({ ...filters, chequeIds: selectedIds });
      alert('PDF downloaded successfully');
    } catch (error) {
      console.error('Error downloading PDF:', error);
      alert('Failed to download PDF');
    } finally {
      setLoading(false);
    }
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
      
      // Update parent cheque with recovery tracking
      const newTotalRecovered = (selectedChequeForRecovery.totalRecovered || 0) + amount;
      // Calculate new outstanding from current outstandingAmount (which includes bounce fine)
      const currentBounceFine = selectedChequeForRecovery.bounceFine || 0;
      const currentOutstanding = selectedChequeForRecovery.outstandingAmount || ((selectedChequeForRecovery.amount + currentBounceFine) - (selectedChequeForRecovery.totalRecovered || 0));
      const newOutstanding = currentOutstanding - amount;
      
      await chequeService.updateCheque(selectedChequeForRecovery._id, {
        totalRecovered: newTotalRecovered,
        outstandingAmount: newOutstanding,
        status: newOutstanding === 0 ? 'Cleared' : 'Bounced'
      });
      
      // If recovery by cheque, create a new cheque entry
      if (recoveryData.recoveryMethod === 'Cheque') {
        const recoveryChequeData = {
          parentChequeId: selectedChequeForRecovery._id,
          isRecoveryCheque: true,
          bounceRecoveryMethod: recoveryData.recoveryMethod,
          recoveryAmount: amount,
          recoveryDate: recoveryData.recoveryDate,
          recoveryCollectionId: selectedChequeForRecovery.collectionId,
          
          // New cheque details
          chequeNumber: recoveryData.chequeNumber,
          chequeDate: recoveryData.chequeDate,
          bankName: recoveryData.bankName,
          depositDate: recoveryData.chequeDate || recoveryData.recoveryDate,
          status: 'Pending',
          
          // Copy parent cheque details
          retailerId: selectedChequeForRecovery.retailerId?._id || selectedChequeForRecovery.retailerId,
          retailerName: selectedChequeForRecovery.retailerName,
          shopType: selectedChequeForRecovery.shopType,
          driverId: selectedChequeForRecovery.driverId?._id || selectedChequeForRecovery.driverId,
          collectionId: selectedChequeForRecovery.collectionId,
          source: 'Bounce Recovery',
          amount: amount,
          remarks: recoveryData.remarks || `Recovery for bounced cheque ${selectedChequeForRecovery.chequeNumber}`
        };

        // Create the recovery cheque
        await chequeService.createCheque(recoveryChequeData);
      } else {
        // For Cash/Online/Credit Adjustment, also create a recovery record to show in tree
        const recoveryRecordData = {
          parentChequeId: selectedChequeForRecovery._id,
          isRecoveryCheque: true,
          bounceRecoveryMethod: recoveryData.recoveryMethod,
          recoveryAmount: amount,
          recoveryDate: recoveryData.recoveryDate,
          recoveryCollectionId: selectedChequeForRecovery.collectionId,
          
          // No cheque number for cash/online recovery
          chequeNumber: `CASH-${Date.now().toString().slice(-6)}`, // Generate unique identifier
          depositDate: recoveryData.recoveryDate,
          bankName: recoveryData.recoveryMethod === 'Cash' ? 'CASH' : (recoveryData.recoveryMethod === 'Online' ? 'ONLINE' : 'CREDIT ADJ'),
          status: 'Cleared', // Cash/Online is immediately cleared
          
          // Copy parent cheque details
          retailerId: selectedChequeForRecovery.retailerId?._id || selectedChequeForRecovery.retailerId,
          retailerName: selectedChequeForRecovery.retailerName,
          shopType: selectedChequeForRecovery.shopType,
          driverId: selectedChequeForRecovery.driverId?._id || selectedChequeForRecovery.driverId,
          collectionId: selectedChequeForRecovery.collectionId,
          source: 'Bounce Recovery',
          amount: amount,
          remarks: recoveryData.remarks || `${recoveryData.recoveryMethod} recovery for bounced cheque ${selectedChequeForRecovery.chequeNumber}`
        };

        // Create the cash/online recovery record
        await chequeService.createCheque(recoveryRecordData);
      }
      
      alert(`Recovery recorded successfully! ${newOutstanding > 0 ? `Remaining outstanding: ₹${newOutstanding.toLocaleString()}` : 'Cheque fully recovered!'}`);
      setShowRecoveryModal(false);
      setSelectedChequeForRecovery(null);
      loadCheques();
      loadSummary();
    } catch (error) {
      console.error('Error recording recovery:', error);
      alert('Failed to record recovery: ' + (error.response?.data?.error || error.message || 'Unknown error'));
    } finally {
      setLoading(false);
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

  const getRecoveryCheques = (parentChequeId) => {
    return cheques.filter(c => c.parentChequeId === parentChequeId);
  };

  const getStatusColor = (status) => {
    const colors = {
      'Pending': 'bg-gray-200 text-black border border-black',
      'Deposited': 'bg-gray-100 text-black border border-black',
      'Cleared': 'bg-black text-white',
      'Bounced': 'bg-white text-black border-2 border-black',
      'Cancelled': 'bg-gray-100 text-gray-600 border border-gray-400'
    };
    return colors[status] || 'bg-gray-100 text-black border border-black';
  };

  if (loading && cheques.length === 0) {
    return <Loading />;
  }

  return (
    <div className="min-h-screen bg-gray-100 p-2 space-y-2">
      {/* Header */}
      <div className="bg-black p-2 flex justify-between items-center">
        <h1 className="text-sm font-bold text-white uppercase tracking-wider">Cheque Management</h1>
        <div className="flex gap-1">
          <button onClick={handleImportFromSales} className="px-2 py-1 bg-white border border-black text-[11px] font-bold text-black hover:bg-gray-100">
            Import from Sales
          </button>
          <button onClick={handleDownloadPDF} className="px-2 py-1 bg-black border border-black text-sm font-medium text-white hover:bg-gray-800">
            Download PDF
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <div className="bg-white border-2 border-black p-2">
            <div className="text-[10px] text-black font-bold mb-0.5">Total Cheques</div>
            <div className="text-lg font-bold text-black">{summary.totalCheques}</div>
            <div className="text-[10px] text-gray-600">
              ₹{(summary.totalAmount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-white border-2 border-black p-2">
            <div className="text-[10px] text-black font-bold mb-0.5">Pending</div>
            <div className="text-lg font-bold text-black">
              {summary.pending.count}
            </div>
            <div className="text-[10px] text-gray-600">
              ₹{(summary.pending.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-gray-100 border-2 border-black p-2">
            <div className="text-[10px] text-black font-bold mb-0.5">Deposited</div>
            <div className="text-lg font-bold text-black">
              {summary.deposited.count}
            </div>
            <div className="text-[10px] text-gray-600">
              ₹{(summary.deposited.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-white border-2 border-black p-2">
            <div className="text-[10px] text-black font-bold mb-0.5">Cleared</div>
            <div className="text-lg font-bold text-black">
              {summary.cleared.count}
            </div>
            <div className="text-[10px] text-gray-600">
              ₹{(summary.cleared.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
          
          <div className="bg-white border-2 border-black p-2">
            <div className="text-[10px] text-black font-bold mb-0.5">Bounced</div>
            <div className="text-lg font-bold text-black">
              {summary.bounced.count}
            </div>
            <div className="text-[10px] text-gray-600">
              ₹{(summary.bounced.amount || 0).toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      )}

      {/* View Mode Toggle */}
      {/* <div className="flex gap-1 mb-2">
        <button
          onClick={() => setViewMode('list')}
          className={`px-2 py-1 text-[11px] font-bold flex items-center gap-1 transition-colors border ${
            viewMode === 'list'
              ? 'bg-black text-white border-black'
              : 'bg-white text-black border-black hover:bg-gray-100'
          }`}
        >
          LIST
        </button>
        <button
          onClick={() => setViewMode('daywise')}
          className={`px-2 py-1 text-[11px] font-bold flex items-center gap-1 transition-colors border ${
            viewMode === 'daywise'
              ? 'bg-black text-white border-black'
              : 'bg-white text-black border-black hover:bg-gray-100'
          }`}
        >
          DAY-WISE
        </button>
      </div> */}

      {/* Filters */}
      <div className="bg-white border-2 border-black p-2 mb-2">
        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Status</label>
            <select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              className="w-full px-1.5 py-1 border border-black text-[11px] focus:ring-1 focus:ring-rose-400 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Deposited">Deposited</option>
              <option value="Cleared">Cleared</option>
              <option value="Bounced">Bounced</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Bank Name</label>
            <input
              type="text"
              placeholder="Search by bank..."
              value={filters.bankName}
              onChange={(e) => handleFilterChange('bankName', e.target.value)}
              className="w-full px-1.5 py-1 border border-black text-sm focus:ring-1 focus:ring-black"
            />
          </div>
          
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Retailer</label>
            <select
              value={filters.retailerId}
              onChange={(e) => handleFilterChange('retailerId', e.target.value)}
              className="w-full px-1.5 py-1 border border-black text-[11px] focus:ring-1 focus:ring-rose-400 bg-white"
            >
              <option value="">All Retailers</option>
              {retailers.map(r => (
                <option key={r._id} value={r._id}>{r.name}</option>
              ))}
            </select>
          </div>
          
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Driver</label>
            <select
              value={filters.driverId}
              onChange={(e) => handleFilterChange('driverId', e.target.value)}
              className="w-full px-1.5 py-1 border border-black text-[11px] focus:ring-1 focus:ring-rose-400 bg-white"
            >
              <option value="">All Drivers</option>
              {drivers.map(d => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          </div>
          
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Cheque Number</label>
            <input
              type="text"
              placeholder="Search by number..."
              value={filters.chequeNumber}
              onChange={(e) => handleFilterChange('chequeNumber', e.target.value)}
              className="w-full px-3 py-2 border border-black text-sm focus:ring-1 focus:ring-black"
            />
          </div>
          
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1 invisible">Action</label>
            <button
              onClick={() => setFilters({
                startDate: '',
                endDate: '',
                status: '',
                bankName: '',
                retailerId: '',
                driverId: '',
                chequeNumber: '',
                amountMin: '',
                amountMax: '',
                page: 1,
                limit: 50
              })}
              className="w-full px-3 py-2 border border-black text-sm text-black hover:bg-gray-50 bg-white"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      Bulk Actions
      {selectedCheques.size > 0 && (
        <Card className="p-4 bg-gray-100">
          <div className="flex justify-between items-center">
            <div className="text-black">
              <span className="font-semibold text-black">{selectedCheques.size}</span> cheques selected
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

      {/* Cheques Display - List or Day-wise */}
      {viewMode === 'list' ? (
        // LIST VIEW
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={selectAll}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 focus:ring-slate-500"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Date
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Cheque Date
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Cheque Number
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Retailer
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Bank
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Amount
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Driver
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {cheques.filter(c => !c.isRecoveryCheque).map(cheque => {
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
                    <tr className={`hover:bg-slate-50 ${cheque.status === 'Bounced' ? 'bg-rose-50' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {hasRecoveries && (
                            <button
                              onClick={() => toggleRowExpansion(cheque._id)}
                              className="text-slate-500 hover:text-slate-700"
                            >
                              {isExpanded ? '▼' : '▶'}
                            </button>
                          )}
                          <input
                            type="checkbox"
                            checked={selectedCheques.has(cheque._id)}
                            onChange={() => handleSelectCheque(cheque._id)}
                            className="rounded border-slate-300 focus:ring-slate-500"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div>{cheque.collectionDate ? new Date(cheque.collectionDate).toLocaleDateString() : new Date(cheque.depositDate).toLocaleDateString()}</div>
                        {cheque.source && (
                          <div className="text-xs text-slate-500">{cheque.source}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {cheque.chequeDate ? new Date(cheque.chequeDate).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-800">
                        {cheque.chequeNumber}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-medium">{cheque.retailerName || cheque.retailerId?.name || '-'}</div>
                        {(cheque.retailerId?.phone || cheque.retailerPhone) && (
                          <div className="text-xs text-slate-500">{cheque.retailerId?.phone || cheque.retailerPhone}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-medium">{cheque.bankName || '-'}</div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-medium text-slate-800">₹{cheque.amount.toLocaleString()}</div>
                        {cheque.status === 'Bounced' && cheque.bounceFine > 0 && (
                          <div className="text-xs text-orange-600 mt-1">
                            + Fine: ₹{cheque.bounceFine.toLocaleString()}
                          </div>
                        )}
                        {cheque.status === 'Bounced' && cheque.totalRecovered > 0 && (
                          <div className="text-xs text-emerald-600 mt-1">
                            Recovered: ₹{cheque.totalRecovered.toLocaleString()}
                          </div>
                        )}
                        {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                          <div className="text-xs text-rose-600 mt-1 font-bold">
                            Outstanding: ₹{outstandingAmount.toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(cheque.status)}`}>
                          {cheque.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-medium">{cheque.driverId?.name || cheque.driverName || '-'}</div>
                        {cheque.driverId?.phone && (
                          <div className="text-xs text-slate-500">{cheque.driverId.phone}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {cheque.status === 'Pending' || cheque.status === 'Deposited' ? (
                          <Button
                            onClick={() => handleBounceClick(cheque)}
                            size="sm"
                            className="bg-red-600 hover:bg-red-700 text-white mr-2"
                          >
                            Mark Bounced
                          </Button>
                        ) : null}
                        {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                          <Button
                            onClick={() => handleRecordRecovery(cheque)}
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700"
                          >
                            Record Recovery
                          </Button>
                        )}
                      </td>
                    </tr>
                    
                    {/* Recovery Cheques (Nested Tree) */}
                    {isExpanded && hasRecoveries && recoveryCheques.map((recovery, idx) => {
                      const recoveryOutstanding = recovery.amount - (recovery.totalRecovered || 0);
                      return (
                        <tr key={recovery._id} className={`hover:bg-emerald-100 ${recovery.status === 'Bounced' ? 'bg-rose-50' : 'bg-emerald-50'}`}>
                          <td className="px-4 py-3">
                            <div className="ml-8 flex items-center">
                              <span className={`${recovery.status === 'Bounced' ? 'text-rose-600' : 'text-emerald-600'} mr-2`}>└─</span>
                              {recovery.bounceRecoveryMethod === 'Cheque' && (
                                <input
                                  type="checkbox"
                                  checked={selectedCheques.has(recovery._id)}
                                  onChange={() => handleSelectCheque(recovery._id)}
                                  className="rounded border-slate-300 focus:ring-slate-500 ml-2"
                                />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm">
                            {new Date(recovery.recoveryDate || recovery.depositDate).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <div className="flex items-center">
                              <span className={`${recovery.status === 'Bounced' ? 'text-rose-600' : 'text-emerald-600'} mr-2`}>↳</span>
                              <div>
                                <div className={`font-medium ${recovery.status === 'Bounced' ? 'text-rose-700' : 'text-emerald-700'}`}>
                                  Recovery #{idx + 1}
                                </div>
                                <div className={`text-xs ${recovery.status === 'Bounced' ? 'text-rose-600' : 'text-emerald-600'}`}>
                                  {recovery.bounceRecoveryMethod === 'Cash' && '💵 '}
                                  {recovery.bounceRecoveryMethod === 'Online' && '📱 '}
                                  {recovery.bounceRecoveryMethod === 'Cheque' && '📝 '}
                                  {recovery.bounceRecoveryMethod === 'Credit Adjustment' && '📋 '}
                                  {recovery.bounceRecoveryMethod}
                                  {recovery.bounceRecoveryMethod === 'Cheque' && recovery.chequeNumber && ` - ${recovery.chequeNumber}`}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-500">
                            {recovery.retailerName || recovery.retailerId?.name || 'Same'}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-500">
                            {recovery.bankName || 'N/A'}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <div className={`font-medium ${recovery.status === 'Bounced' ? 'text-rose-700' : 'text-emerald-700'}`}>
                              ₹{recovery.recoveryAmount?.toLocaleString() || recovery.amount.toLocaleString()}
                            </div>
                            {recovery.status === 'Bounced' && recovery.totalRecovered > 0 && (
                              <div className="text-xs text-emerald-600 mt-1">
                                Recovered: ₹{recovery.totalRecovered.toLocaleString()}
                              </div>
                            )}
                            {recovery.status === 'Bounced' && recoveryOutstanding > 0 && (
                              <div className="text-xs text-rose-600 mt-1">
                                Outstanding: ₹{recoveryOutstanding.toLocaleString()}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {recovery.bounceRecoveryMethod === 'Cheque' ? (
                              <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(recovery.status)}`}>
                                {recovery.status}
                              </span>
                            ) : (
                              <span className="px-2 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                                Received
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-500">
                            {recovery.driverId?.name || 'Same'}
                          </td>
                          <td className="px-4 py-3">
                            {recovery.bounceRecoveryMethod === 'Cheque' && recovery.status === 'Bounced' && recoveryOutstanding > 0 ? (
                              <Button
                                onClick={() => handleRecordRecovery(recovery)}
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-xs"
                              >
                                Record Recovery
                              </Button>
                            ) : (
                              <span className="text-sm text-slate-500">{recovery.remarks}</span>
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

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex justify-between items-center">
            <div className="text-sm text-slate-700">
              Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
              {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
              {pagination.total} results
            </div>
            <div className="space-x-2">
              <Button
                onClick={() => handleFilterChange('page', filters.page - 1)}
                disabled={filters.page === 1}
                size="sm"
                variant="secondary"
              >
                Previous
              </Button>
              <span className="px-3 py-1">
                Page {pagination.page} of {pagination.pages}
              </span>
              <Button
                onClick={() => handleFilterChange('page', filters.page + 1)}
                disabled={filters.page === pagination.pages}
                size="sm"
                variant="secondary"
              >
                Next
              </Button>
            </div>
          </div>
        )}
        </Card>
      ) : (
        // DAY-WISE VIEW
        <div className="space-y-6">
          {groupChequesByDate(cheques.filter(c => !c.isRecoveryCheque)).map((dayGroup) => (
            <div key={dayGroup.date} className="bg-white border-2 border-slate-200 rounded-xl overflow-hidden shadow-sm">
              {/* Date Header */}
              <div className="bg-slate-800 text-white px-6 py-3 flex justify-between items-center">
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
                      <span className="bg-gray-200 text-black px-2 py-0.5 border border-black">
                        Pending: {dayGroup.statusCounts.Pending}
                      </span>
                    )}
                    {dayGroup.statusCounts.Cleared > 0 && (
                      <span className="bg-black text-white px-2 py-0.5">
                        Cleared: {dayGroup.statusCounts.Cleared}
                      </span>
                    )}
                    {dayGroup.statusCounts.Bounced > 0 && (
                      <span className="bg-white text-black px-2 py-0.5 border-2 border-black">
                        Bounced: {dayGroup.statusCounts.Bounced}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Cheques List */}
              <div className="divide-y divide-slate-100">
                {dayGroup.cheques.map((cheque) => {
                  const recoveryCheques = getRecoveryCheques(cheque._id);
                  const hasRecoveries = recoveryCheques.length > 0;
                  const isExpanded = expandedRows.has(cheque._id);
                  // Use database outstandingAmount (includes bounce fine of ₹590 for bounced cheques)
                  const outstandingAmount = cheque.outstandingAmount || ((cheque.amount + (cheque.bounceFine || 0)) - (cheque.totalRecovered || 0));
                  
                  return (
                    <div key={cheque._id} className="px-6 py-4 hover:bg-slate-50">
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
                              className="rounded border-slate-300 focus:ring-slate-500"
                            />
                            <h4 className="text-[13px] font-bold text-slate-900">
                              {cheque.retailerName || cheque.retailerId?.name || 'N/A'}
                            </h4>
                            <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(cheque.status)}`}>
                              {cheque.status}
                            </span>
                            {cheque.billReference && (
                              <span className="ml-2 text-xs bg-gray-100 text-black px-2 py-0.5 border border-black">
                                {cheque.billReference.type}: {cheque.billReference.billNumber}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-4 gap-4 text-[13px]">
                            <div>
                              <span className="text-slate-500">Cheque #:</span>{' '}
                              <span className="font-semibold text-slate-900">{cheque.chequeNumber}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Bank:</span>{' '}
                              <span className="font-semibold text-slate-900">{cheque.bankName}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Driver:</span>{' '}
                              <span className="font-semibold text-slate-900">{cheque.driverId?.name || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Deposit:</span>{' '}
                              <span className="font-semibold text-slate-900">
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
                            <div className="text-xs text-slate-600 mt-2 italic">"{cheque.remarks}"</div>
                          )}
                        </div>
                        <div className="text-right ml-6">
                          <div className="text-[13px] text-slate-500 mb-1">Amount</div>
                          <div className="text-lg font-bold text-slate-900">{formatCurrency(cheque.amount)}</div>
                          {cheque.status === 'Bounced' && cheque.bounceFine > 0 && (
                            <div className="text-xs text-orange-600">+ Fine: ₹{cheque.bounceFine.toLocaleString()}</div>
                          )}
                          {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                            <div className="text-sm font-bold text-rose-600">Outstanding: ₹{outstandingAmount.toLocaleString()}</div>
                          )}
                          {cheque.status === 'Bounced' && outstandingAmount > 0 && (
                            <button
                              onClick={() => handleRecordRecovery(cheque)}
                              className="mt-2 px-3 py-1 text-xs bg-black text-white hover:bg-gray-800"
                            >
                              Record Recovery
                            </button>
                          )}
                        </div>
                      </div>
                      
                      {/* Recovery Cheques */}
                      {isExpanded && hasRecoveries && (
                        <div className="ml-12 mt-3 space-y-2 border-l-2 border-black pl-4">
                          {recoveryCheques.map((recovery) => {
                            const recoveryOutstanding = recovery.amount - (recovery.totalRecovered || 0);
                            return (
                              <div key={recovery._id} className={`p-3 ${recovery.status === 'Bounced' ? 'bg-gray-100 border-2 border-black' : 'bg-gray-50 border border-black'}`}>
                                <div className="flex justify-between items-start">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className={`text-black text-sm font-bold`}>
                                        └─ {recovery.bounceRecoveryMethod === 'Cash' && '💵 '}
                                        {recovery.bounceRecoveryMethod === 'Online' && '📱 '}
                                        {recovery.bounceRecoveryMethod === 'Cheque' && '📝 '}
                                        {recovery.bounceRecoveryMethod === 'Credit Adjustment' && '📋 '}
                                        Recovery {recovery.bounceRecoveryMethod}
                                      </span>
                                      <span className={`px-2 py-0.5 text-xs font-bold ${getStatusColor(recovery.status)}`}>
                                        {recovery.bounceRecoveryMethod !== 'Cheque' ? 'Received' : recovery.status}
                                      </span>
                                    </div>
                                    <div className="text-xs text-gray-600">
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
                                    <div className="text-sm font-bold text-black">{formatCurrency(recovery.amount)}</div>
                                    {recovery.bounceRecoveryMethod === 'Cheque' && recovery.status === 'Bounced' && recoveryOutstanding > 0 && (
                                      <button
                                        onClick={() => handleRecordRecovery(recovery)}
                                        className="mt-1 px-2 py-0.5 text-xs bg-black text-white hover:bg-gray-800"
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
          <Card className="w-full max-w-md p-6">
            <h3 className="text-lg font-semibold mb-4">
              Update {selectedCheques.size} Cheques
            </h3>
            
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
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Remarks (Optional)
                </label>
                <textarea
                  value={bulkRemarks}
                  onChange={(e) => setBulkRemarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="3"
                  placeholder="Enter remarks..."
                />
              </div>
              
              <div className="flex gap-2">
                <Button
                  onClick={handleBulkUpdate}
                  className="flex-1"
                >
                  Update
                </Button>
                <Button
                  onClick={() => setShowBulkModal(false)}
                  variant="secondary"
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Bounce Recovery Modal */}
      {showRecoveryModal && selectedChequeForRecovery && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <Card className="w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">
              Record Bounce Recovery
            </h3>
            
            {/* Original Cheque Info */}
            <div className="bg-gray-100 border-2 border-black p-4 mb-4">
              <h4 className="font-bold text-black mb-2">Bounced Cheque Details</h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-gray-600">Cheque #:</span>
                  <span className="ml-2 font-bold text-black">{selectedChequeForRecovery.chequeNumber}</span>
                </div>
                <div>
                  <span className="text-gray-600">Bank:</span>
                  <span className="ml-2 font-bold text-black">{selectedChequeForRecovery.bankName}</span>
                </div>
                <div>
                  <span className="text-gray-600">Original Amount:</span>
                  <span className="ml-2 font-bold text-black">₹{selectedChequeForRecovery.amount.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-gray-600">Total Recovered:</span>
                  <span className="ml-2 font-bold text-black">
                    ₹{(selectedChequeForRecovery.totalRecovered || 0).toLocaleString()}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-600">Outstanding Amount:</span>
                  <span className="ml-2 font-bold text-black">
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
                    { value: 'Cash', label: 'Cash' },
                    { value: 'Cheque', label: 'Cheque' },
                    { value: 'Online', label: 'Online Transfer' },
                    { value: 'Credit Adjustment', label: 'Credit Adjustment' }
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
                <div className="bg-slate-100 p-4 rounded-xl space-y-4">
                  <h4 className="font-semibold text-slate-800">New Cheque Details</h4>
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
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Remarks (Optional)
                </label>
                <textarea
                  value={recoveryData.remarks}
                  onChange={(e) => setRecoveryData({...recoveryData, remarks: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="3"
                  placeholder="Enter any additional remarks..."
                />
              </div>
              
              {/* Recovery Summary */}
              {recoveryData.recoveryAmount && (
                <div className="bg-gray-50 border-2 border-black p-4">
                  <h4 className="font-bold text-black mb-2">Recovery Summary</h4>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Recovery Amount:</span>
                      <span className="font-bold text-black">₹{parseFloat(recoveryData.recoveryAmount).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">New Total Recovered:</span>
                      <span className="font-bold text-black">
                        ₹{((selectedChequeForRecovery.totalRecovered || 0) + parseFloat(recoveryData.recoveryAmount)).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-black pt-1">
                      <span className="text-gray-600">Remaining Outstanding:</span>
                      <span className="font-bold text-black">
                        ₹{((selectedChequeForRecovery.amount + (selectedChequeForRecovery.bounceFine || 0)) - (selectedChequeForRecovery.totalRecovered || 0) - parseFloat(recoveryData.recoveryAmount)).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              )}
              
              <div className="flex gap-2 pt-4">
                <Button
                  onClick={handleSaveRecovery}
                  className="flex-1 bg-black hover:bg-gray-800"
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
          </Card>
        </div>
      )}

      {/* NEW: Bounce Cheque Modal */}
      {showBounceModal && selectedChequeForBounce && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <Card className="max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-slate-800">Mark Cheque as Bounced</h2>
              <button
                onClick={() => {
                  setShowBounceModal(false);
                  setSelectedChequeForBounce(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Cheque Details */}
            <div className="bg-gray-100 border-2 border-black p-4 mb-6">
              <h3 className="font-bold text-black mb-3">Cheque Details</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-gray-600">Cheque Number:</span>
                  <span className="ml-2 font-bold">{selectedChequeForBounce.chequeNumber}</span>
                </div>
                <div>
                  <span className="text-gray-600">Amount:</span>
                  <span className="ml-2 font-bold">₹{selectedChequeForBounce.amount?.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-gray-600">Customer:</span>
                  <span className="ml-2 font-bold">{selectedChequeForBounce.retailerName}</span>
                </div>
                <div>
                  <span className="text-gray-600">Bank:</span>
                  <span className="ml-2 font-bold">{selectedChequeForBounce.bankName}</span>
                </div>
              </div>
            </div>

            {/* Bounce Form */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Bounce Reason *
                </label>
                <select
                  value={bounceData.bounceReason}
                  onChange={(e) => setBounceData({...bounceData, bounceReason: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500"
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
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Bounce Date
                </label>
                <Input
                  type="date"
                  value={bounceData.bounceDate}
                  onChange={(e) => setBounceData({...bounceData, bounceDate: e.target.value})}
                />
              </div>

              {/* Impact Warning */}
              <div className="bg-gray-50 border-2 border-black p-4">
                <h4 className="font-bold text-black mb-2 flex items-center">
                  <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  This action will:
                </h4>
                <ul className="text-sm text-black space-y-1 ml-7">
                  <li>✓ Mark cheque status as "Bounced"</li>
                  <li className="text-gray-500">• No credit balance changes</li>
                  <li className="text-gray-500">• No ledger entries created</li>
                </ul>
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  onClick={handleBounceCheque}
                  className="flex-1 bg-black hover:bg-gray-800"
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
          </Card>
        </div>
      )}
    </div>
  );
};

export default ChequeManagement;
