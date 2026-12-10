import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { getCashCollections, updateCollectionDetails, deleteCashCollection } from '../services/cashCollectionService';
import { createCheque } from '../services/chequeService';
import { getAllRetailers } from '../services/retailerService';
import Modal from '../components/Modal';
import Button from '../components/Button';
import Input from '../components/Input';
import { formatSalesQty, getSettlementSalesQty } from '../utils/settlementSales';

function SettlementSales({ collection }) {
  const [position, setPosition] = useState(null);
  const { picklistSold, picklistBillCancel, counterSold, counterBillCancel, totalNet } = getSettlementSalesQty(collection);
  const tooltipId = `settlement-sales-${collection._id}`;

  const showBreakdown = ({ currentTarget }) => {
    const rect = currentTarget.getBoundingClientRect();
    const above = window.innerHeight - rect.bottom < 160;
    setPosition({
      left: Math.max(8, Math.min(rect.right - 176, window.innerWidth - 184)),
      top: above ? rect.top - 6 : rect.bottom + 6,
      transform: above ? 'translateY(-100%)' : undefined
    });
  };
  const hideBreakdown = () => setPosition(null);

  useEffect(() => {
    if (!position) return;
    window.addEventListener('scroll', hideBreakdown, true);
    window.addEventListener('resize', hideBreakdown);
    return () => {
      window.removeEventListener('scroll', hideBreakdown, true);
      window.removeEventListener('resize', hideBreakdown);
    };
  }, [position]);

  if (!collection.salesQtySource) return '—';

  return (
    <>
      <span
        tabIndex={0}
        aria-describedby={position ? tooltipId : undefined}
        className="cursor-help underline decoration-dotted underline-offset-4"
        onMouseEnter={showBreakdown}
        onMouseLeave={hideBreakdown}
        onFocus={showBreakdown}
        onBlur={hideBreakdown}
        onKeyDown={event => { if (event.key === 'Escape') hideBreakdown(); }}
      >
        {formatSalesQty(totalNet)}
      </span>
      {position && createPortal(
        <dl
          id={tooltipId}
          role="tooltip"
          style={position}
          className="pointer-events-none fixed z-50 w-44 space-y-1 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg"
        >
          <div className="flex justify-between gap-3"><dt>Picklist</dt><dd>{formatSalesQty(picklistSold)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Picklist BC</dt><dd>{formatSalesQty(picklistBillCancel)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Counter</dt><dd>{formatSalesQty(counterSold)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Counter BC</dt><dd>{formatSalesQty(counterBillCancel)}</dd></div>
          <div className="flex justify-between gap-3 border-t border-slate-200 pt-1 font-bold"><dt>Net Total</dt><dd>{formatSalesQty(totalNet)}</dd></div>
        </dl>,
        document.body
      )}
    </>
  );
}

export default function DriverCollectionsManagement() {
  const navigate = useNavigate();
  const location = useLocation();
  const defaultDate = location?.state?.filterDate || new Date().toLocaleDateString('en-CA');
  const [collections, setCollections] = useState([]);
  const [filteredCollections, setFilteredCollections] = useState([]);
  const [retailers, setRetailers] = useState([]);
  const [collectionPage, setCollectionPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 100, total: 0, pages: 0 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    driverId: '',
    status: '',
    startDate: defaultDate,
    endDate: defaultDate,
    searchTerm: ''
  });

  // Modal states
  const [showChequeModal, setShowChequeModal] = useState(false);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [showBounceModal, setShowBounceModal] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState(null);

  // Form states
  const [chequeForm, setChequeForm] = useState({
    chequeNumber: '',
    bankName: '',
    amount: '',
    chequeDate: '',
    partyName: ''
  });

  const [creditForm, setCreditForm] = useState({
    creditAmount: '',
    creditReason: '',
    retailerName: '',
    creditType: 'cash' // cash or cheque
  });

  const [bounceForm, setBounceForm] = useState({
    bounceAmount: '',
    bounceReason: '',
    chequeNumber: '',
    bankName: '',
    bounceType: 'cash' // cash or cheque
  });

  const [deletingId, setDeletingId] = useState(null);

  const [appliedFilters, setAppliedFilters] = useState(filters);

  // Re-fetch from server when date range changes
  useEffect(() => {
    setCollectionPage(1);
    loadCollections(appliedFilters, 1);
  }, [appliedFilters]);

  useEffect(() => {
    applyFilters();
  }, [collections, appliedFilters]);

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    setCollectionPage(1);
    setAppliedFilters(filters);
  };

  const handleClearFilters = () => {
    const cleared = { driverId: '', status: '', startDate: '', endDate: '', searchTerm: '' };
    setFilters(cleared);
    setAppliedFilters(cleared);
  };

  const loadCollections = async (activeFilters = appliedFilters, page = collectionPage) => {
    try {
      setLoading(true);
      const response = await getCashCollections({
        page,
        limit: 100,
        includeSalesQty: true,
        driverId: activeFilters.driverId,
        status: activeFilters.status,
        startDate: activeFilters.startDate || defaultDate,
        endDate: activeFilters.endDate || defaultDate
      });
      
      console.log('Collections response:', response);
      console.log('Response data:', response.data);
      console.log('First collection:', response.data?.[0]);
      console.log('First collection driverId:', response.data?.[0]?.driverId);
      
      if (response.success) {
        // ✅ Filter out counter sale collections AND credit payment collections
        // These belong to Cash Collections page, not Driver Collections
        // A collection should be filtered out if:
        // 1. isCounterSaleCollection is explicitly true, OR
        // 2. isCreditPaymentCollection is explicitly true, OR
        // 3. It has creditPayments array (created from Credit Management), OR
        // 4. It has counter sales orders but NO picklist/manual products data
        const driverCollections = (response.data || []).filter(c => {
          // Explicitly marked as counter sale collection
          if (c.isCounterSaleCollection === true) {
            console.log(`🚫 Filtering out counter sale collection: ${c._id}`);
            return false;
          }
          
          // Explicitly marked as credit payment collection
          if (c.isCreditPaymentCollection === true) {
            console.log(`🚫 Filtering out credit payment collection: ${c._id}`);
            return false;
          }
          
          // Has credit payments (from Credit Management receive payment)
          if (c.creditPayments && c.creditPayments.length > 0 && !c.driverLoadId && !c.dispatchId) {
            console.log(`🚫 Filtering out collection with credit payments only: ${c._id}`);
            return false;
          }
          
          // Check if this is a "counter sale only" collection (has counter sales but no real driver data)
          const hasCounterSalesOrders = c.counterSalesCollection?.orders?.length > 0;
          const hasPicklistData = c.picklistCollection?.expectedAmount > 0 || 
                                  c.picklistCollection?.cashCollection?.totalCash > 0;
          const hasManualProductsData = c.manualProductsCollection?.expectedAmount > 0 || 
                                        c.manualProductsCollection?.cashCollection?.totalCash > 0;
          const hasDriverLoadId = !!c.driverLoadId;
          
          // If it has counter sales but NO other driver-related data, filter it out
          if (hasCounterSalesOrders && !hasPicklistData && !hasManualProductsData && !hasDriverLoadId) {
            console.log(`🚫 Filtering out counter-sale-only collection: ${c._id}`);
            return false;
          }
          
          return true;
        });
        
        setCollections(driverCollections);
        setCollectionPage(response.pagination?.page || page);
        setPagination(response.pagination || { page, limit: 100, total: driverCollections.length, pages: 1 });
      }
    } catch (error) {
      console.error('Error loading collections:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadRetailers = async () => {
    try {
      const response = await getAllRetailers();
      setRetailers(response || []);
    } catch (error) {
      console.error('Error loading retailers:', error);
    }
  };

  const applyFilters = () => {
    let filtered = [...collections];

    // ✅ FIRST: Exclude counter sale collections - they belong to Cash Collections page, not here
    filtered = filtered.filter(c => c.isCounterSaleCollection !== true);

    // Driver filter
    if (appliedFilters.driverId) {
      filtered = filtered.filter(c => c.driverId?._id === appliedFilters.driverId);
    }

    // Status filter
    if (appliedFilters.status) {
      filtered = filtered.filter(c => c.status === appliedFilters.status);
    }

    // Date range filter
    if (appliedFilters.startDate) {
      const startDate = new Date(appliedFilters.startDate);
      startDate.setHours(0, 0, 0, 0);
      filtered = filtered.filter(c => new Date(c.collectionDate) >= startDate);
    }
    if (appliedFilters.endDate) {
      const endDate = new Date(appliedFilters.endDate);
      endDate.setHours(23, 59, 59, 999);
      filtered = filtered.filter(c => new Date(c.collectionDate) <= endDate);
    }

    // Search term (driver name or ID)
    if (appliedFilters.searchTerm) {
      filtered = filtered.filter(c => 
        c.driverId?.name?.toLowerCase().includes(appliedFilters.searchTerm.toLowerCase()) ||
        c.driverId?.phone?.includes(appliedFilters.searchTerm)
      );
    }

    setFilteredCollections(filtered);
  };

  const handleAddCheque = (collection) => {
    if (retailers.length === 0) loadRetailers();
    setSelectedCollection(collection);
    setChequeForm({
      chequeNumber: '',
      bankName: '',
      amount: collection.totalChequeReceived || '',
      chequeDate: new Date().toISOString().split('T')[0],
      partyName: collection.driverId?.name || ''
    });
    setShowChequeModal(true);
  };

  const handleAddCredit = (collection) => {
    if (retailers.length === 0) loadRetailers();
    setSelectedCollection(collection);
    setCreditForm({
      creditAmount: collection.totalCreditGiven || '',
      creditReason: '',
      retailerName: '',
      creditType: 'cash'
    });
    setShowCreditModal(true);
  };

  const handleAddBounce = (collection) => {
    setSelectedCollection(collection);
    setBounceForm({
      bounceAmount: '',
      bounceReason: '',
      chequeNumber: '',
      bankName: '',
      bounceType: 'cash'
    });
    setShowBounceModal(true);
  };

  const submitCheque = async () => {
    try {
      if (!chequeForm.chequeNumber || !chequeForm.bankName || !chequeForm.amount) {
        alert('Please fill all required fields');
        return;
      }

      const chequeData = {
        chequeNumber: chequeForm.chequeNumber,
        amount: parseFloat(chequeForm.amount),
        bankName: chequeForm.bankName,
        partyName: chequeForm.partyName || selectedCollection.driverId?.name,
        partyType: 'Driver',
        partyId: selectedCollection.driverId?._id,
        chequeDate: chequeForm.chequeDate,
        receivedDate: selectedCollection.collectionDate,
        status: 'Received',
        collectionId: selectedCollection._id
      };

      await createCheque(chequeData);
      
      alert('Cheque details saved successfully!');
      setShowChequeModal(false);
      loadCollections();
    } catch (error) {
      console.error('Error saving cheque:', error);
      alert('Error saving cheque details');
    }
  };

  const submitCredit = async () => {
    try {
      if (!creditForm.creditAmount) {
        alert('Please enter credit amount');
        return;
      }

      const creditData = {
        creditAmount: parseFloat(creditForm.creditAmount),
        creditReason: creditForm.creditReason,
        retailerName: creditForm.retailerName,
        creditType: creditForm.creditType,
        collectionId: selectedCollection._id
      };

      // Update collection with credit details
      await updateCollectionDetails(selectedCollection._id, {
        creditDetails: creditData
      });

      alert('Credit details saved successfully!');
      setShowCreditModal(false);
      loadCollections();
    } catch (error) {
      console.error('Error saving credit:', error);
      alert('Error saving credit details');
    }
  };

  const submitBounce = async () => {
    try {
      if (!bounceForm.bounceAmount) {
        alert('Please enter bounce amount');
        return;
      }

      const bounceData = {
        bounceAmount: parseFloat(bounceForm.bounceAmount),
        bounceReason: bounceForm.bounceReason,
        chequeNumber: bounceForm.chequeNumber,
        bankName: bounceForm.bankName,
        bounceType: bounceForm.bounceType,
        collectionId: selectedCollection._id
      };

      // Update collection with bounce details
      await updateCollectionDetails(selectedCollection._id, {
        bounceDetails: bounceData
      });

      alert('Bounce details saved successfully!');
      setShowBounceModal(false);
      loadCollections();
    } catch (error) {
      console.error('Error saving bounce:', error);
      alert('Error saving bounce details');
    }
  };

  const getVarianceColor = (variance) => {
    if (variance === 0) return 'text-emerald-600';
    if (Math.abs(variance) < 100) return 'text-amber-500';
    return variance > 0 ? 'text-emerald-600' : 'text-rose-600';
  };

  // Delete unsettled collection so driver can re-submit
  const handleDeleteCollection = async (collectionId) => {
    try {
      await deleteCashCollection(collectionId);
      setDeletingId(null);
      alert('Collection deleted successfully! Driver can re-submit.');
      loadCollections();
    } catch (error) {
      console.error('Delete failed:', error);
      alert(error?.response?.data?.message || error.message || 'Failed to delete collection');
    }
  };

  const uniqueDrivers = [...new Set(collections.map(c => c.driverId?._id))].filter(Boolean);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin h-8 w-8 border-3 border-indigo-200 border-t-indigo-600 rounded-full"></div>
          <div className="text-sm text-slate-500 font-medium">Loading collections...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2.5">
            <span className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600">🚚</span>
            Driver Collections
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 ml-[42px]">Manage and settle driver cash collections</p>
        </div>
        <button onClick={() => loadCollections()} className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 transition-all shadow-sm">
          ↻ Refresh
        </button>
      </div>

        

        {/* Summary Cards - Picklist Only */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm hover:shadow-md transition-shadow">
            <div className="text-[11px] text-slate-500 font-semibold mb-1 uppercase tracking-wider">Collections</div>
            <div className="text-xl font-bold text-indigo-600">{filteredCollections.length}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm hover:shadow-md transition-shadow">
            <div className="text-[11px] text-slate-500 font-semibold mb-1 uppercase tracking-wider">Expected</div>
            <div className="text-xl font-bold text-slate-800">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.expectedAmount || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm hover:shadow-md transition-shadow">
            <div className="text-[11px] text-emerald-600 font-semibold mb-1 uppercase tracking-wider">Cash</div>
            <div className="text-xl font-bold text-emerald-600">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.cashCollection?.totalCash || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm hover:shadow-md transition-shadow">
            <div className="text-[11px] text-violet-600 font-semibold mb-1 uppercase tracking-wider">Cheque</div>
            <div className="text-xl font-bold text-violet-600">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.chequeAmount || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm hover:shadow-md transition-shadow">
            <div className="text-[11px] text-amber-600 font-semibold mb-1 uppercase tracking-wider">Credit</div>
            <div className="text-xl font-bold text-amber-600">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.creditAmount || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm hover:shadow-md transition-shadow">
            <div className="text-[11px] text-rose-600 font-semibold mb-1 uppercase tracking-wider">Cancelled</div>
            <div className="text-xl font-bold text-rose-500">
              ₹{filteredCollections.reduce((sum, c) => {
                const picklistCancel = c.picklistCollection?.totalBillCancelAmount || 0;
                const counterCancel = c.counterSalesCollection?.totalBillCancelAmount || 0;
                return sum + picklistCancel + counterCancel;
              }, 0).toLocaleString()}
            </div>
          </div>
        </div>
{/* Filters */}
        <form onSubmit={handleApplyFilters} className="bg-white border border-slate-200 rounded-lg p-3.5 mb-4 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">Search Driver</label>
              <input
                type="text"
                placeholder="Name or Phone"
                value={filters.searchTerm}
                onChange={(e) => setFilters({ ...filters, searchTerm: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">Status</label>
              <select
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white transition-all"
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              >
                <option value="">All Status</option>
                <option value="Submitted">Submitted</option>
                <option value="Verified">Verified</option>
                <option value="Reconciled">Reconciled</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">Start Date</label>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">End Date</label>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1.5 invisible">Apply</label>
              <button
                type="submit"
                className="w-full px-3 py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 transition-all shadow-sm"
              >
                Enter ↵
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1.5 invisible">Action</label>
              <button
                type="button"
                onClick={handleClearFilters}
                className="w-full px-3 py-2 bg-slate-600 text-white rounded-lg text-xs font-semibold hover:bg-slate-700 transition-all"
              >
                Clear Filters
              </button>
            </div>
          </div>
        </form>
        {/* Collections Table */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Sales (Qty)</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Cash</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Cheque</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Credit</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Cancelled</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Expense</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">CS Collection</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Short/More</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Cash Short/More</th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                  {/* <th className="px-3 py-2.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th> */}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {filteredCollections.length === 0 ? (
                  <tr>
                    <td colSpan="12" className="px-3 py-8 text-center text-slate-400 text-sm">
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-2xl opacity-50">📭</span>
                        <span>No collections found</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredCollections.map((collection, index) => (
                    <tr key={collection._id} className="hover:bg-indigo-50/40 transition-colors">
                      <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-600 font-medium">
                        {new Date(collection.collectionDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="text-[13px] font-semibold text-slate-800">{collection.driverId?.name}</div>
                        <div className="text-[11px] text-slate-400">{collection.driverId?.phone}</div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-right font-semibold tabular-nums text-indigo-700">
                        <SettlementSales collection={collection} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-emerald-600 text-right font-semibold tabular-nums">
                        ₹{(collection.picklistCollection?.cashCollection?.totalCash || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-violet-600 text-right font-medium tabular-nums">
                        ₹{(collection.picklistCollection?.chequeAmount || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-amber-600 text-right font-medium tabular-nums">
                        ₹{(collection.picklistCollection?.creditAmount || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px]">
                        {((collection.picklistCollection?.billCancelItems?.length > 0) || (collection.counterSalesCollection?.billCancelItems?.length > 0)) ? (
                          <div className="group relative text-right">
                            <span className="text-rose-600 font-medium cursor-help tabular-nums">
                              ₹{((collection.picklistCollection?.totalBillCancelAmount || 0) + (collection.counterSalesCollection?.totalBillCancelAmount || 0)).toLocaleString()}
                              <span className="text-[10px] ml-1 text-rose-400">
                                ({(collection.picklistCollection?.billCancelItems?.length || 0) + (collection.counterSalesCollection?.billCancelItems?.length || 0)})
                              </span>
                            </span>
                            {/* Tooltip with details */}
                            <div className="hidden group-hover:block absolute z-10 bg-white border border-slate-200 p-3 left-0 top-full mt-1 min-w-[280px] rounded-lg" style={{boxShadow: '0 10px 25px rgba(0,0,0,0.12)'}}>
                              <div className="text-[12px] font-bold text-rose-600 mb-2">Cancelled Products</div>
                              {/* Picklist Bill Cancels */}
                              {(collection.picklistCollection?.billCancelItems || [])
                                .filter(item => !item.orderId) // Only picklist items
                                .map((item, idx) => (
                                  <div key={`picklist-${idx}`} className="text-[11px] text-slate-700 mb-1.5 border-b border-slate-100 pb-1.5">
                                    <div className="font-medium">{item.productName}</div>
                                    <div className="text-slate-500">Qty: {item.quantity} × ₹{item.price || ((item.total && item.quantity) ? (item.total / item.quantity).toFixed(2) : 0)} = ₹{item.total || (item.quantity || 0) * (item.price || 0)}</div>
                                  </div>
                                ))
                              }
                              {/* Counter Sales Bill Cancels - with (CS) marker */}
                              {(collection.counterSalesCollection?.billCancelItems || []).map((item, idx) => (
                                <div key={`counter-${idx}`} className="text-[11px] text-slate-700 mb-1.5 border-b border-slate-100 pb-1.5 bg-blue-50 p-1.5 rounded">
                                  <div className="font-medium text-blue-700">{item.productName} <span className="text-xs font-bold text-blue-600">(CS)</span></div>
                                  <div className="text-slate-500">Qty: {item.quantity} × ₹{item.price || ((item.total && item.quantity) ? (item.total / item.quantity).toFixed(2) : 0)} = ₹{item.total || (item.quantity || 0) * (item.price || 0)}</div>
                                </div>
                              ))}
                              {/* Root-level counter sales items (if any stored at root with orderId) */}
                              {(collection.picklistCollection?.billCancelItems || [])
                                .filter(item => item.orderId) // Counter sales items stored in picklist
                                .map((item, idx) => (
                                  <div key={`root-${idx}`} className="text-[11px] text-slate-700 mb-1.5 border-b border-slate-100 pb-1.5 bg-blue-50 p-1.5 rounded">
                                    <div className="font-medium text-blue-700">{item.productName} <span className="text-xs font-bold text-blue-600">(CS)</span></div>
                                    <div className="text-slate-500">Qty: {item.quantity} × ₹{item.price || ((item.total && item.quantity) ? (item.total / item.quantity).toFixed(2) : 0)} = ₹{item.total || (item.quantity || 0) * (item.price || 0)}</div>
                                  </div>
                                ))
                              }
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-300 text-right block">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px]">
                        {(collection.commonCollection?.expenses?.length > 0) ? (
                          <div className="group relative text-right">
                            <span className="text-orange-600 font-medium cursor-help tabular-nums">
                              ₹{(collection.commonCollection?.totalExpenseAmount || 0).toLocaleString()}
                              <span className="text-[10px] ml-1 text-orange-400">
                                ({collection.commonCollection?.expenses?.length || 0})
                              </span>
                            </span>
                            {/* Tooltip with expense details */}
                            <div className="hidden group-hover:block absolute z-10 bg-white border border-slate-200 p-3 left-0 top-full mt-1 min-w-[240px] rounded-lg" style={{boxShadow: '0 10px 25px rgba(0,0,0,0.12)'}}>
                              <div className="text-[12px] font-bold text-orange-600 mb-2">Expenses</div>
                              {collection.commonCollection?.expenses?.map((expense, idx) => (
                                <div key={idx} className="text-[11px] text-slate-700 mb-1.5 border-b border-slate-100 pb-1.5">
                                  <div className="font-medium">{expense.category}</div>
                                  <div className="text-slate-600">₹{expense.amount.toLocaleString()}</div>
                                  {expense.description && <div className="text-slate-400 text-[10px]">{expense.description}</div>}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-300 text-right block">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-right font-medium tabular-nums text-indigo-600">
                        {(() => {
                          const csTotal = collection.commonCollection?.totalCounterSales || 
                            ((collection.commonCollection?.counterSalesCash || 0) + (collection.commonCollection?.counterSalesCheque || 0));
                          return csTotal > 0 ? `₹${csTotal.toLocaleString()}` : <span className="text-slate-300">—</span>;
                        })()}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-right font-medium tabular-nums text-slate-700">
                        {collection.rgbCalculation?.dayWiseShort !== undefined && collection.rgbCalculation?.dayWiseShort !== null
                          ? collection.rgbCalculation.dayWiseShort.toFixed(2)
                          : '0.00'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[13px] text-right font-bold tabular-nums">
                        {(() => {
                          const plExp = collection.picklistCollection?.expectedAmount || 0;
                          const plCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
                          const plCheque = collection.picklistCollection?.chequeAmount || 0;
                          const plCredit = collection.picklistCollection?.creditAmount || 0;
                          const plBCamt = collection.picklistCollection?.totalBillCancelAmount || collection.picklistCollection?.billCancelAmount || 0;
                          const plExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;
                          const cashSM = plExp - (plBCamt + plCash + plCheque + plCredit + plExpense);
                          
                          // Format cashShortMore similar to the request: e.g. -₹0.45 or ₹0.00
                          const formattedVal = Math.abs(cashSM).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          const isNegative = cashSM > 0; // expected > collections = short (negative for cash balance)
                          // Note: In our metrics, cashShortMore = plExp - sum(collections).
                          // If cashSM > 0, it means expected was greater than collected, which is a SHORT (negative).
                          // If cashSM < 0, it means collected was greater than expected, which is MORE (positive).
                          const sign = isNegative ? '-' : '';
                          const color = cashSM === 0 ? 'text-slate-600' : (isNegative ? 'text-rose-600' : 'text-emerald-600');
                          return <span className={color}>{sign}₹{formattedVal}</span>;
                        })()}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-center">
                        {(() => {
                          // Only consider bifurcation complete if segregationStatus is 'Fully Segregated'
                          // OR if it's already been verified/reconciled by admin
                          const isBifurcationComplete = collection.segregationStatus === 'Fully Segregated' || 
                            ['Verified', 'Reconciled'].includes(collection.status);
                          const isPartiallyDone = collection.segregationStatus === 'Partially Segregated';
                          
                          let buttonText = 'Settle Account';
                          let buttonClass = 'bg-indigo-600 hover:bg-indigo-700';
                          
                          if (isBifurcationComplete) {
                            buttonText = 'Submitted ✓';
                            buttonClass = 'bg-emerald-600 hover:bg-emerald-700';
                          } else if (isPartiallyDone) {
                            buttonText = 'Continue ⚠';
                            buttonClass = 'bg-amber-500 hover:bg-amber-600';
                          }
                          
                          return (
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => navigate(`/collection-details/${collection._id}`)}
                                className={`px-4 py-1.5 text-white text-[12px] font-semibold rounded-lg transition-all shadow-sm ${buttonClass}`}
                                title={isPartiallyDone ? 'Bifurcation incomplete - click to continue' : 'View & Bifurcate Details'}
                              >
                                {buttonText}
                              </button>
                              {/* Delete button — only if NOT settled/bifurcated */}
                              {!isBifurcationComplete && (
                                deletingId === collection._id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => handleDeleteCollection(collection._id)}
                                      className="px-2 py-1.5 bg-rose-600 text-white text-[11px] font-bold rounded-lg hover:bg-rose-700 transition-all"
                                      title="Confirm delete"
                                    >
                                      Yes, Delete
                                    </button>
                                    <button
                                      onClick={() => setDeletingId(null)}
                                      className="px-2 py-1.5 bg-slate-300 text-slate-700 text-[11px] font-bold rounded-lg hover:bg-slate-400 transition-all"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setDeletingId(collection._id)}
                                    className="px-2.5 py-1.5 bg-rose-100 text-rose-600 text-[11px] font-semibold rounded-lg hover:bg-rose-200 transition-all border border-rose-200"
                                    title="Delete collection so driver can re-submit"
                                  >
                                    🗑
                                  </button>
                                )
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      {/* <td className="px-3 py-2 whitespace-nowrap text-center border-b border-[#d4d4d4]">
                        <span className={`px-2 py-0.5 inline-flex text-[11px] font-bold
                          ${collection.status === 'Verified' ? 'bg-[#dff6dd] text-[#107c10]' : 
                            collection.status === 'Reconciled' ? 'bg-[#e1dfdd] text-[#444]' : 
                            'bg-[#fff4ce] text-[#ca5010]'}`}
                          style={{border: '1px solid currentColor'}}>
                          {collection.status}
                        </span>
                      </td> */}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {(pagination.pages || 0) > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span>
                Showing {(collectionPage - 1) * (pagination.limit || 100) + 1}–{Math.min(collectionPage * (pagination.limit || 100), pagination.total || 0)} of {pagination.total || 0} collections
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadCollections(appliedFilters, collectionPage - 1)}
                  disabled={collectionPage <= 1 || loading}
                  className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <span>Page {collectionPage} of {pagination.pages}</span>
                <button
                  type="button"
                  onClick={() => loadCollections(appliedFilters, collectionPage + 1)}
                  disabled={collectionPage >= pagination.pages || loading}
                  className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Cheque Modal */}
        {showChequeModal && (
          <Modal
            isOpen={showChequeModal}
            onClose={() => setShowChequeModal(false)}
            title="Add Cheque Details"
          >
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Driver</label>
                <Input
                  type="text"
                  value={selectedCollection?.driverId?.name}
                  disabled
                  className="bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Cheque Number *</label>
                <Input
                  type="text"
                  value={chequeForm.chequeNumber}
                  onChange={(e) => setChequeForm({ ...chequeForm, chequeNumber: e.target.value })}
                  placeholder="Enter cheque number"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Bank Name *</label>
                <Input
                  type="text"
                  value={chequeForm.bankName}
                  onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })}
                  placeholder="Enter bank name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Amount *</label>
                <Input
                  type="number"
                  value={chequeForm.amount}
                  onChange={(e) => setChequeForm({ ...chequeForm, amount: e.target.value })}
                  placeholder="Enter amount"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Cheque Date *</label>
                <Input
                  type="date"
                  value={chequeForm.chequeDate}
                  onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Party Name</label>
                <Input
                  type="text"
                  value={chequeForm.partyName}
                  onChange={(e) => setChequeForm({ ...chequeForm, partyName: e.target.value })}
                  placeholder="Enter party name (optional)"
                />
              </div>
              <div className="flex gap-3 mt-6">
                <Button onClick={submitCheque} className="flex-1">
                  Save Cheque
                </Button>
                <Button variant="secondary" onClick={() => setShowChequeModal(false)} className="flex-1">
                  Cancel
                </Button>
              </div>
            </div>
          </Modal>
        )}

        {/* Credit Modal */}
        {showCreditModal && (
          <Modal
            isOpen={showCreditModal}
            onClose={() => setShowCreditModal(false)}
            title="Add Credit Details"
          >
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Driver</label>
                <Input
                  type="text"
                  value={selectedCollection?.driverId?.name}
                  disabled
                  className="bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Credit Type *</label>
                <select
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  value={creditForm.creditType}
                  onChange={(e) => setCreditForm({ ...creditForm, creditType: e.target.value })}
                >
                  <option value="cash">Cash Credit</option>
                  <option value="cheque">Cheque Credit</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Credit Amount *</label>
                <Input
                  type="number"
                  value={creditForm.creditAmount}
                  onChange={(e) => setCreditForm({ ...creditForm, creditAmount: e.target.value })}
                  placeholder="Enter credit amount"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Retailer Name</label>
                <input
                  type="text"
                  list="retailers-list"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  value={creditForm.retailerName}
                  onChange={(e) => setCreditForm({ ...creditForm, retailerName: e.target.value })}
                  placeholder="Search and select retailer"
                />
                <datalist id="retailers-list">
                  {retailers.map((retailer) => (
                    <option key={retailer._id} value={retailer.name}>
                      {retailer.name} - {retailer.phone}
                    </option>
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Reason</label>
                <textarea
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="3"
                  value={creditForm.creditReason}
                  onChange={(e) => setCreditForm({ ...creditForm, creditReason: e.target.value })}
                  placeholder="Enter reason for credit"
                />
              </div>
              <div className="flex gap-3 mt-6">
                <Button onClick={submitCredit} className="flex-1">
                  Save Credit
                </Button>
                <Button variant="secondary" onClick={() => setShowCreditModal(false)} className="flex-1">
                  Cancel
                </Button>
              </div>
            </div>
          </Modal>
        )}

        {/* Bounce Modal */}
        {showBounceModal && (
          <Modal
            isOpen={showBounceModal}
            onClose={() => setShowBounceModal(false)}
            title="Add Bounce Details"
          >
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Driver</label>
                <Input
                  type="text"
                  value={selectedCollection?.driverId?.name}
                  disabled
                  className="bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Bounce Type *</label>
                <select
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  value={bounceForm.bounceType}
                  onChange={(e) => setBounceForm({ ...bounceForm, bounceType: e.target.value })}
                >
                  <option value="cash">Cash Bounce</option>
                  <option value="cheque">Cheque Bounce</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Bounce Amount *</label>
                <Input
                  type="number"
                  value={bounceForm.bounceAmount}
                  onChange={(e) => setBounceForm({ ...bounceForm, bounceAmount: e.target.value })}
                  placeholder="Enter bounce amount"
                />
              </div>
              {bounceForm.bounceType === 'cheque' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Cheque Number</label>
                    <Input
                      type="text"
                      value={bounceForm.chequeNumber}
                      onChange={(e) => setBounceForm({ ...bounceForm, chequeNumber: e.target.value })}
                      placeholder="Enter cheque number"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Bank Name</label>
                    <Input
                      type="text"
                      value={bounceForm.bankName}
                      onChange={(e) => setBounceForm({ ...bounceForm, bankName: e.target.value })}
                      placeholder="Enter bank name"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Bounce Reason</label>
                <textarea
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="3"
                  value={bounceForm.bounceReason}
                  onChange={(e) => setBounceForm({ ...bounceForm, bounceReason: e.target.value })}
                  placeholder="Enter reason for bounce"
                />
              </div>
              <div className="flex gap-3 mt-6">
                <Button onClick={submitBounce} className="flex-1">
                  Save Bounce
                </Button>
                <Button variant="secondary" onClick={() => setShowBounceModal(false)} className="flex-1">
                  Cancel
                </Button>
              </div>
            </div>
          </Modal>
        )}
    </div>
  );
}
