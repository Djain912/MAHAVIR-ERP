import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCashCollections, updateCollectionDetails } from '../services/cashCollectionService';
import { createCheque } from '../services/chequeService';
import { getAllRetailers } from '../services/retailerService';
import Modal from '../components/Modal';
import Button from '../components/Button';
import Input from '../components/Input';

export default function DriverCollectionsManagement() {
  const navigate = useNavigate();
  const [collections, setCollections] = useState([]);
  const [filteredCollections, setFilteredCollections] = useState([]);
  const [retailers, setRetailers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    driverId: '',
    status: '',
    startDate: '',
    endDate: '',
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

  useEffect(() => {
    loadCollections();
    loadRetailers();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [collections, filters]);

  const loadCollections = async () => {
    try {
      setLoading(true);
      const response = await getCashCollections({
        page: 1,
        limit: 1000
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
        
        console.log(`✅ Filtered: ${response.data?.length || 0} total -> ${driverCollections.length} driver collections (excluded counter sale & credit payment collections)`);
        setCollections(driverCollections);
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
    if (filters.driverId) {
      filtered = filtered.filter(c => c.driverId?._id === filters.driverId);
    }

    // Status filter
    if (filters.status) {
      filtered = filtered.filter(c => c.status === filters.status);
    }

    // Date range filter
    if (filters.startDate) {
      filtered = filtered.filter(c => new Date(c.collectionDate) >= new Date(filters.startDate));
    }
    if (filters.endDate) {
      filtered = filtered.filter(c => new Date(c.collectionDate) <= new Date(filters.endDate));
    }

    // Search term (driver name or ID)
    if (filters.searchTerm) {
      filtered = filtered.filter(c => 
        c.driverId?.name?.toLowerCase().includes(filters.searchTerm.toLowerCase()) ||
        c.driverId?.phone?.includes(filters.searchTerm)
      );
    }

    setFilteredCollections(filtered);
  };

  const handleAddCheque = (collection) => {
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

  const uniqueDrivers = [...new Set(collections.map(c => c.driverId?._id))].filter(Boolean);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-xl">Loading collections...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">🚚</span>
          DRIVER COLLECTIONS MANAGEMENT
        </h1>
        <button onClick={loadCollections} className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 transition-colors">
          Refresh
        </button>
      </div>

        

        {/* Summary Cards - Picklist Only */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-3">
          <div className="bg-blue-50 border border-blue-300 rounded p-3">
            <div className="text-xs text-blue-700 font-bold mb-1">Total Collections</div>
            <div className="text-xl font-bold text-blue-900">{filteredCollections.length}</div>
          </div>
          <div className="bg-slate-50 border border-slate-300 rounded p-3">
            <div className="text-xs text-slate-700 font-bold mb-1">Expected (Picklist)</div>
            <div className="text-xl font-bold text-slate-900">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.expectedAmount || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
            <div className="text-xs text-emerald-700 font-bold mb-1">Cash (Picklist)</div>
            <div className="text-xl font-bold text-emerald-900">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.cashCollection?.totalCash || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-purple-50 border border-purple-300 rounded p-3">
            <div className="text-xs text-purple-700 font-bold mb-1">Cheque (Picklist)</div>
            <div className="text-xl font-bold text-purple-900">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.chequeAmount || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-amber-50 border border-amber-300 rounded p-3">
            <div className="text-xs text-amber-700 font-bold mb-1">Credit (Picklist)</div>
            <div className="text-xl font-bold text-amber-900">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.creditAmount || 0), 0).toLocaleString()}
            </div>
          </div>
          <div className="bg-rose-50 border border-rose-300 rounded p-3">
            <div className="text-xs text-rose-700 font-bold mb-1">Cancelled (Picklist)</div>
            <div className="text-xl font-bold text-rose-900">
              ₹{filteredCollections.reduce((sum, c) => sum + (c.picklistCollection?.totalBillCancelAmount || 0), 0).toLocaleString()}
            </div>
          </div>
        </div>
{/* Filters */}
        <div className="bg-gray-50 border border-gray-300 rounded p-3 mb-3">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Search Driver</label>
              <input
                type="text"
                placeholder="Name or Phone"
                value={filters.searchTerm}
                onChange={(e) => setFilters({ ...filters, searchTerm: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
              <select
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 bg-white"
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
              <label className="block text-xs font-bold text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1 invisible">Action</label>
              <button
                onClick={() => setFilters({ driverId: '', status: '', startDate: '', endDate: '', searchTerm: '' })}
                className="w-full px-3 py-2 bg-gray-600 text-white rounded text-xs font-bold hover:bg-gray-700 transition-colors"
              >
                Clear Filters
              </button>
            </div>
          </div>
        </div>
        {/* Collections Table */}
        <div className="border border-gray-300 rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-blue-50 border-b border-gray-300">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Date</th>
                  <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Driver</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Expected</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Cash</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Cheque</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Credit</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Cancelled</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Expense</th>
                  <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">RGB</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Actions</th>
                  <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredCollections.length === 0 ? (
                  <tr>
                    <td colSpan="11" className="px-3 py-4 text-center text-gray-600 text-xs">
                      No collections found
                    </td>
                  </tr>
                ) : (
                  filteredCollections.map((collection, index) => (
                    <tr key={collection._id} className="hover:bg-blue-50 transition-colors">
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-900">
                        {new Date(collection.collectionDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap border-r border-b border-[#d4d4d4]">
                        <div className="text-[13px] font-medium text-[#000]">{collection.driverId?.name}</div>
                        <div className="text-[11px] text-[#000]">{collection.driverId?.phone}</div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[13px] text-[#000] text-right currency-cell border-r border-b border-[#d4d4d4]">
                        ₹{(collection.picklistCollection?.expectedAmount || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[13px] text-[#107c10] text-right currency-cell border-r border-b border-[#d4d4d4]">
                        ₹{(collection.picklistCollection?.cashCollection?.totalCash || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[13px] text-[#8764b8] text-right currency-cell border-r border-b border-[#d4d4d4]">
                        ₹{(collection.picklistCollection?.chequeAmount || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[13px] text-[#d83b01] text-right currency-cell border-r border-b border-[#d4d4d4]">
                        ₹{(collection.picklistCollection?.creditAmount || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[13px] border-r border-b border-[#d4d4d4]">
                        {(collection.picklistCollection?.billCancelItems?.length > 0) ? (
                          <div className="group relative text-right">
                            <span className="text-[#c50f1f] font-medium cursor-help currency-cell">
                              ₹{(collection.picklistCollection?.totalBillCancelAmount || 0).toLocaleString()}
                              <span className="text-[11px] ml-1">({collection.picklistCollection?.billCancelItems?.length})</span>
                            </span>
                            {/* Tooltip with details */}
                            <div className="hidden group-hover:block absolute z-10 bg-white border-2 border-[#d4d4d4] p-2 left-0 top-full mt-1 min-w-[200px]" style={{boxShadow: '0 2px 8px rgba(0,0,0,0.15)'}}>
                              <div className="text-[13px] font-bold text-[#c50f1f] mb-1">Cancelled Products:</div>
                              {collection.picklistCollection?.billCancelItems?.map((item, idx) => (
                                <div key={idx} className="text-[11px] text-[#000] mb-1 border-b border-[#e0e0e0] pb-1">
                                  <div className="font-medium">{item.productName}</div>
                                  <div className="text-[#000]">Qty: {item.quantity} × ₹{item.price} = ₹{item.total}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#999] text-right block">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[13px] border-r border-b border-[#d4d4d4]">
                        {(collection.commonCollection?.expenses?.length > 0 || (collection.commonCollection?.dailyExpenseAmount > 0)) ? (
                          <div className="group relative text-right">
                            <span className="text-[#ca5010] font-medium cursor-help currency-cell">
                              ₹{((collection.commonCollection?.totalExpenseAmount || 0) + (collection.commonCollection?.dailyExpenseAmount || 0)).toLocaleString()}
                              <span className="text-[11px] ml-1">
                                ({(collection.commonCollection?.expenses?.length || 0) + (collection.commonCollection?.dailyExpenseAmount > 0 ? 1 : 0)})
                              </span>
                            </span>
                            {/* Tooltip with expense details */}
                            <div className="hidden group-hover:block absolute z-10 bg-white border-2 border-[#d4d4d4] p-2 left-0 top-full mt-1 min-w-[220px]" style={{boxShadow: '0 2px 8px rgba(0,0,0,0.15)'}}>
                              <div className="text-[13px] font-bold text-[#ca5010] mb-1">Expenses:</div>
                              {collection.commonCollection?.expenses?.map((expense, idx) => (
                                <div key={idx} className="text-[11px] text-[#000] mb-1 border-b border-[#e0e0e0] pb-1">
                                  <div className="font-medium">{expense.category}</div>
                                  <div className="text-[#000]">₹{expense.amount.toLocaleString()}</div>
                                  {expense.description && <div className="text-[#666] text-[10px]">{expense.description}</div>}
                                </div>
                              ))}
                              {/* Legacy expense if exists */}
                              {collection.commonCollection?.dailyExpenseAmount > 0 && (
                                <div className="text-[11px] text-[#000] mb-1 border-b border-[#e0e0e0] pb-1">
                                  <div className="font-medium">Daily Expense (Legacy)</div>
                                  <div className="text-[#000]">₹{collection.commonCollection.dailyExpenseAmount.toLocaleString()}</div>
                                  {collection.commonCollection?.expenseNotes && (
                                    <div className="text-[#666] text-[10px]">{collection.commonCollection.expenseNotes}</div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#999] text-right block">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[13px] text-[#0078d4] text-right number-cell border-r border-b border-[#d4d4d4]">
                        {collection.emptyBottlesReceived || 0}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-center border-r border-b border-[#d4d4d4]">
                        <button
                          onClick={() => navigate(`/collection-details/${collection._id}`)}
                          className="btn btn-primary px-3 py-1 text-white text-[13px] font-medium"
                          title="View & Bifurcate Details"
                        >
                          Settle Account
                        </button>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-center border-b border-[#d4d4d4]">
                        <span className={`px-2 py-0.5 inline-flex text-[11px] font-bold
                          ${collection.status === 'Verified' ? 'bg-[#dff6dd] text-[#107c10]' : 
                            collection.status === 'Reconciled' ? 'bg-[#e1dfdd] text-[#444]' : 
                            'bg-[#fff4ce] text-[#ca5010]'}`}
                          style={{border: '1px solid currentColor'}}>
                          {collection.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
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
