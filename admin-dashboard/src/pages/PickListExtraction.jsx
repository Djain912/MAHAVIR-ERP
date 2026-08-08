/**
 * PickList Extraction Management Page v3.0
 * Upload, view, approve/reject, and manage extracted pick lists from PDFs
 * - View Details shows tabular format matching PDF
 * - Admin approval workflow before stock deduction
 * - Stock deducts based on Sell Qty after approval
 * - RGB items filtered for reconciliation
 * - Driver assignment after approval
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Loading from '../components/Loading';
import Modal from '../components/Modal';
import Select from '../components/Select';
import * as pickListService from '../services/pickListExtractedService';
import * as driverLoadService from '../services/driverLoadService';

export default function PickListExtraction() {
  const [pickLists, setPickLists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedPickList, setSelectedPickList] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'pending', 'approved', 'rejected'
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState(null);
  const [processingAction, setProcessingAction] = useState(null);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalType, setApprovalType] = useState(null); // 'approve' or 'reject'
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    pages: 0
  });
  
  // Driver assignment states
  const [drivers, setDrivers] = useState([]);
  const [showDriverAssignModal, setShowDriverAssignModal] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [assigningDriver, setAssigningDriver] = useState(false);
  const [useQuickAssign, setUseQuickAssign] = useState(true); // Use fast combined API
  const listRequestRef = useRef(0);

  useEffect(() => {
    fetchStats();
    fetchDrivers();
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchPickLists, 300);
    return () => clearTimeout(timer);
  }, [searchTerm, activeTab, pagination.page]);

  const fetchDrivers = async () => {
    try {
      const response = await driverLoadService.getDriversForAssignment();
      setDrivers(response.drivers || response.data?.drivers || []);
    } catch (error) {
      console.error('Error fetching drivers:', error);
    }
  };

  const fetchPickLists = async () => {
    const requestId = ++listRequestRef.current;
    try {
      setLoading(true);
      const params = {
        search: searchTerm,
        page: pagination.page,
        limit: pagination.limit
      };
      
      // Filter by approval status based on active tab
      if (activeTab !== 'all') {
        params.approvalStatus = activeTab;
      }

      const response = await pickListService.getAllPickLists(params);
      if (requestId !== listRequestRef.current) return;
      const pickListsArray = Array.isArray(response.data) ? response.data : 
                             Array.isArray(response) ? response : [];
      setPickLists(pickListsArray);
      
      if (response.pagination) {
        setPagination(response.pagination);
      }
    } catch (error) {
      if (requestId !== listRequestRef.current) return;
      console.error('Error fetching pick lists:', error);
      setPickLists([]);
    } finally {
      if (requestId === listRequestRef.current) {
        setLoading(false);
      }
    }
  };

  const fetchStats = async () => {
    try {
      const response = await pickListService.getPickListStats();
      setStats(response.data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
    } else {
      alert('Please select a PDF file');
      e.target.value = '';
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      alert('Please select a PDF file first');
      return;
    }

    try {
      setUploading(true);
      const response = await pickListService.uploadAndExtractPickList(selectedFile);
      const pickList = response.data?.pickList || response.data;
      const pickListNumber = pickList.pickListNumber || 'N/A';
      const totalItems = pickList.items?.length || pickList.totalItems || 0;
      
      alert(`✅ Pick list extracted successfully!\n\nPick List #: ${pickListNumber}\nItems: ${totalItems}\n\n⚠️ Awaiting admin approval before stock deduction.`);
      
      setSelectedFile(null);
      document.querySelector('input[type="file"]').value = '';
      
      fetchPickLists();
      fetchStats();
    } catch (error) {
      console.error('Upload error:', error);
      alert(error.response?.data?.message || error.message || 'Failed to extract pick list');
    } finally {
      setUploading(false);
    }
  };

  const handleViewDetails = async (pickList) => {
    try {
      setLoading(true);
      const response = await pickListService.getPickListById(pickList._id);
      setSelectedPickList(response.data || response);
      setShowDetails(true);
    } catch (error) {
      console.error('Error fetching details:', error);
      alert('Failed to fetch pick list details');
    } finally {
      setLoading(false);
    }
  };

  const handleReExtract = async (pickList) => {
    if (!confirm('Re-extract data from PDF? This will update Expected Collection and Total Collected values.')) return;
    
    try {
      setProcessingAction(pickList._id);
      const response = await pickListService.reExtractPickList(pickList._id);
      alert(`✅ Re-extracted successfully!\n\nExpected Collection: ₹${response.expectedCollection?.toLocaleString() || 0}\nTotal Collected: ₹${response.totalCollected?.toLocaleString() || 0}`);
      fetchPickLists();
      if (showDetails && selectedPickList?._id === pickList._id) {
        setSelectedPickList(response);
      }
    } catch (error) {
      console.error('Re-extract error:', error);
      alert(error.response?.data?.message || 'Failed to re-extract');
    } finally {
      setProcessingAction(null);
    }
  };

  const openApprovalModal = (type, pickList) => {
    setSelectedPickList(pickList);
    setApprovalType(type);
    setApprovalNotes('');
    setShowApprovalModal(true);
    // Pre-fetch drivers for quick approval flow
    if (type === 'approve') {
      fetchDrivers();
    }
  };

  const handleApproval = async () => {
    if (!selectedPickList || !approvalType) return;
    
    try {
      setProcessingAction(selectedPickList._id);
      
      if (approvalType === 'approve') {
        // If quick assign is enabled and driver is selected, do it in one call
        if (useQuickAssign && selectedDriverId) {
          await pickListService.quickApproveAndAssign(selectedPickList._id, selectedDriverId, approvalNotes);
          const driverName = drivers.find(d => d._id === selectedDriverId)?.name || 'Driver';
          alert(`✅ Approved & assigned to ${driverName}!\n\nThe driver can now see this load in their app.`);
          setShowApprovalModal(false);
          setShowDetails(false);
          setSelectedDriverId('');
        } else {
          // Standard flow: approve first, then show driver modal
          await pickListService.approvePickList(selectedPickList._id, { notes: approvalNotes });
          alert(`✅ Pick list approved!\nStock validated.\n\n📋 Now assign a driver to this picklist.`);
          setShowApprovalModal(false);
          setShowDriverAssignModal(true);
        }
      } else {
        await pickListService.rejectPickList(selectedPickList._id, { reason: approvalNotes });
        alert('Pick list rejected.');
        setShowApprovalModal(false);
        setShowDetails(false);
      }
      
      fetchPickLists();
      fetchStats();
    } catch (error) {
      console.error('Approval error:', error);
      alert(error.response?.data?.message || `Failed to ${approvalType} pick list`);
    } finally {
      setProcessingAction(null);
    }
  };

  // Open driver assignment modal
  const openDriverAssignModal = async (pickList) => {
    setSelectedPickList(pickList);
    setSelectedDriverId('');
    setShowDriverAssignModal(true);
    // Refresh drivers when opening modal
    await fetchDrivers();
  };

  // Handle driver assignment
  const handleAssignDriver = async () => {
    if (!selectedPickList || !selectedDriverId) {
      alert('Please select a driver');
      return;
    }
    
    try {
      setAssigningDriver(true);
      await driverLoadService.assignDriverToPicklist(selectedPickList._id, selectedDriverId);
      
      const driverName = drivers.find(d => d._id === selectedDriverId)?.name || 'Driver';
      alert(`✅ Picklist assigned to ${driverName}!\n\nThe driver can now see this load in their app.`);
      
      setShowDriverAssignModal(false);
      setShowDetails(false);
      setSelectedDriverId('');
      fetchPickLists();
    } catch (error) {
      console.error('Driver assignment error:', error);
      alert(error.response?.data?.message || 'Failed to assign driver');
    } finally {
      setAssigningDriver(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this pick list?')) return;
    
    try {
      await pickListService.deletePickList(id);
      alert('Pick list deleted successfully');
      fetchPickLists();
      fetchStats();
    } catch (error) {
      alert('Failed to delete pick list');
    }
  };

  // Calculate totals for details view - USE PDF EXTRACTED VALUES, NOT MANUAL CALCULATION
  const detailsTotals = useMemo(() => {
    if (!selectedPickList?.items) return null;
    
    const items = selectedPickList.items;
    // Use stored PDF totals if available, otherwise fall back to calculation
    return {
      totalItems: selectedPickList.totalItems || items.length,
      totalLoQty: selectedPickList.totalLoQty || items.reduce((sum, item) => sum + (item.loQty || 0), 0),
      totalSellQty: selectedPickList.totalSellQty || items.reduce((sum, item) => sum + (item.sellQty || 0), 0),
      totalLoadInQty: selectedPickList.totalLoadInQty || items.reduce((sum, item) => sum + (item.totalLoadInQty || 0), 0),
      totalMrpValue: selectedPickList.expectedCollection || items.reduce((sum, item) => sum + ((item.mrp || 0) * (item.sellQty || 0)), 0)
    };
  }, [selectedPickList]);

  const getStatusBadge = (status) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      approved: 'bg-green-100 text-green-800 border-green-200',
      rejected: 'bg-red-100 text-red-800 border-red-200'
    };
    
    const icons = {
      pending: '⏳',
      approved: '✅',
      rejected: '❌'
    };
    
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full border ${styles[status] || styles.pending}`}>
        {icons[status] || '⏳'} {(status || 'pending').charAt(0).toUpperCase() + (status || 'pending').slice(1)}
      </span>
    );
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0
    }).format(amount || 0);
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Pick List</h1>
          {/* <p className="text-slate-500 text-sm">Upload PDFs, review details, and approve for stock deduction</p> */}
        </div>
      </div>

      {/* Upload Section */}
      {/* <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
        <div className="flex flex-col md:flex-row items-center gap-4">
          <div className="flex-1 w-full">
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Upload Pick List PDF
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileSelect}
                className="flex-1 text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-700 file:cursor-pointer"
                disabled={uploading}
              />
              <Button
                onClick={handleUpload}
                disabled={!selectedFile || uploading}
                className="bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
              >
                {uploading ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Extracting...
                  </span>
                ) : '📤 Upload & Extract'}
              </Button>
            </div>
            {selectedFile && (
              <p className="text-xs text-blue-600 mt-2">📎 {selectedFile.name}</p>
            )}
          </div>
        </div>
      </Card> */}

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <Card className="text-center p-4">
            <div className="text-2xl font-bold text-blue-600">{stats.totalPickLists || 0}</div>
            <div className="text-xs text-slate-500">Total Pick Lists</div>
          </Card>
          <Card className="text-center p-4">
            <div className="text-2xl font-bold text-indigo-600">{stats.totalItems || 0}</div>
            <div className="text-xs text-slate-500">Total Items</div>
          </Card>
          <Card className="text-center p-4">
            <div className="text-2xl font-bold text-amber-600">{stats.totalLoQty?.toFixed(0) || 0}</div>
            <div className="text-xs text-slate-500">Total LO Qty</div>
          </Card>
          <Card className="text-center p-4">
            <div className="text-2xl font-bold text-green-600">{stats.totalSellQty?.toFixed(0) || 0}</div>
            <div className="text-xs text-slate-500">Total Sell Qty</div>
          </Card>
          <Card className="text-center p-4">
            <div className="text-2xl font-bold text-purple-600">{stats.totalLoadInQty?.toFixed(0) || 0}</div>
            <div className="text-xs text-slate-500">Total LI Qty</div>
          </Card>
          <Card className="text-center p-4">
            <div className="text-2xl font-bold text-cyan-600">{stats.uniqueVehicles || 0}</div>
            <div className="text-xs text-slate-500">Unique Vehicles</div>
          </Card>
        </div>
      )}

      {/* Tabs & Search */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          {/* Tabs */}
          {/* <div className="flex gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto">
            {['all', 'pending', 'approved', 'rejected'].map(tab => (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  setPagination(prev => ({ ...prev, page: 1 }));
                }}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-all whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                {tab === 'all' && '📋 All'}
                {tab === 'pending' && '⏳ Pending'}
                {tab === 'approved' && '✅ Approved'}
                {tab === 'rejected' && '❌ Rejected'}
              </button>
            ))}
          </div> */}

          {/* Search */}
          <div className="w-full md:w-64">
            <input
              type="text"
              placeholder="Search pick lists..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Pick Lists Table */}
        {loading ? (
          <Loading />
        ) : pickLists.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            <div className="text-4xl mb-2">📋</div>
            <p>No pick lists found</p>
            <p className="text-xs mt-1">Upload a PDF to get started</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Pick List #</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Vehicle</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Sales Man</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Load Out Date</th>
                  <th className="text-center py-3 px-4 font-semibold text-slate-600">Items</th>
                  <th className="text-center py-3 px-4 font-semibold text-slate-600">Sell Qty</th>
                  <th className="text-center py-3 px-4 font-semibold text-slate-600">Status</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Assigned Driver</th>
                  <th className="text-center py-3 px-4 font-semibold text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pickLists.map((pickList) => (
                  <tr key={pickList._id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-blue-600">{pickList.pickListNumber}</td>
                    <td className="py-3 px-4">{pickList.vehicleNumber}</td>
                    <td className="py-3 px-4">{pickList.salesMan || '-'}</td>
                    <td className="py-3 px-4">{formatDate(pickList.loadOutDate)}</td>
                    <td className="py-3 px-4 text-center">{pickList.totalItems || pickList.items?.length || 0}</td>
                    <td className="py-3 px-4 text-center font-medium">{pickList.totalSellQty || 0}</td>
                    <td className="py-3 px-4 text-center">{getStatusBadge(pickList.approvalStatus)}</td>
                    <td className="py-3 px-4">
                      {pickList.assignedDriverName ? (
                        <span className="inline-flex items-center px-2 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">
                          🚗 {pickList.assignedDriverName}
                        </span>
                      ) : pickList.approvalStatus === 'approved' ? (
                        <button
                          onClick={() => openDriverAssignModal(pickList)}
                          className="inline-flex items-center px-2 py-1 bg-amber-100 text-amber-800 text-xs font-medium rounded-full hover:bg-amber-200 transition-colors"
                        >
                          + Assign Driver
                        </button>
                      ) : (
                        <span className="text-slate-400 text-xs">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleViewDetails(pickList)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="View Details"
                        >
                          👁️
                        </button>
                        {/* <button
                          onClick={() => handleReExtract(pickList)}
                          className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Re-extract from PDF (update Expected/Collected)"
                          disabled={processingAction === pickList._id}
                        >
                          🔄
                        </button> */}
                        {pickList.approvalStatus === 'pending' && (
                          <>
                            <button
                              onClick={() => openApprovalModal('approve', pickList)}
                              className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                              title="Approve"
                              disabled={processingAction === pickList._id}
                            >
                              ✅
                            </button>
                            <button
                              onClick={() => openApprovalModal('reject', pickList)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Reject"
                              disabled={processingAction === pickList._id}
                            >
                              ❌
                            </button>
                          </>
                        )}
                        {pickList.approvalStatus === 'approved' && !pickList.assignedDriver && (
                          <button
                            onClick={() => openDriverAssignModal(pickList)}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Assign Driver"
                          >
                            🚗
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(pickList._id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t">
            <span className="text-sm text-slate-500">
              Showing page {pagination.page} of {pagination.pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                disabled={pagination.page <= 1}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                disabled={pagination.page >= pagination.pages}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* View Details Modal - PDF Format */}
      <Modal
        isOpen={showDetails}
        onClose={() => {
          setShowDetails(false);
          setSelectedPickList(null);
        }}
        title="Pick List Details"
        size="large"
      >
        {selectedPickList && (
          <div className="space-y-6 max-h-[70vh] overflow-y-auto">
            {/* Header Info - Matching PDF Format */}
            <div className="bg-slate-50 rounded-lg p-4 border">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="text-slate-500">Pick List No:</span>
                  <span className="ml-2 font-bold text-blue-600">{selectedPickList.pickListNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Loadout No:</span>
                  <span className="ml-2 font-semibold">{selectedPickList.loadoutNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Vehicle:</span>
                  <span className="ml-2 font-semibold">{selectedPickList.vehicleNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Created Date:</span>
                  <span className="ml-2">{formatDate(selectedPickList.createdDate)}</span>
                </div>
                <div>
                  <span className="text-slate-500">Load Out Date:</span>
                  <span className="ml-2">{formatDate(selectedPickList.loadOutDate)}</span>
                </div>
                <div>
                  <span className="text-slate-500">Route:</span>
                  <span className="ml-2">{selectedPickList.route || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Sales Man:</span>
                  <span className="ml-2">{selectedPickList.salesMan || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Status:</span>
                  <span className="ml-2">{getStatusBadge(selectedPickList.approvalStatus)}</span>
                </div>
                {selectedPickList.stockReduced && (
                  <div>
                    <span className="text-slate-500">Stock Reduced:</span>
                    <span className="ml-2 text-green-600">✅ {formatDate(selectedPickList.stockReducedAt)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Summary Cards - Matching PDF Totals */}
            {detailsTotals && (
              <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                <div className="bg-blue-50 rounded-lg p-3 text-center border border-blue-200">
                  <div className="text-xl font-bold text-blue-700">{detailsTotals.totalItems}</div>
                  <div className="text-xs text-blue-600">Total Items</div>
                </div>
                <div className="bg-amber-50 rounded-lg p-3 text-center border border-amber-200">
                  <div className="text-xl font-bold text-amber-700">{detailsTotals.totalLoQty}</div>
                  <div className="text-xs text-amber-600">LO Qty</div>
                </div>
                <div className="bg-green-50 rounded-lg p-3 text-center border border-green-200">
                  <div className="text-xl font-bold text-green-700">{detailsTotals.totalSellQty}</div>
                  <div className="text-xs text-green-600">Sell Qty</div>
                </div>
                <div className="bg-purple-50 rounded-lg p-3 text-center border border-purple-200">
                  <div className="text-xl font-bold text-purple-700">{detailsTotals.totalLoadInQty}</div>
                  <div className="text-xs text-purple-600">Load In Qty</div>
                </div>
                <div className="bg-indigo-50 rounded-lg p-3 text-center border border-indigo-200">
                  <div className="text-xl font-bold text-indigo-700">
                    {formatCurrency(selectedPickList.expectedCollection || detailsTotals.totalMrpValue)}
                  </div>
                  <div className="text-xs text-indigo-600">Expected Collection</div>
                </div>
                <div className="bg-cyan-50 rounded-lg p-3 text-center border border-cyan-200">
                  <div className="text-xl font-bold text-cyan-700">
                    {formatCurrency(selectedPickList.totalCollected || 0)}
                  </div>
                  <div className="text-xs text-cyan-600">Total Collected</div>
                </div>
              </div>
            )}



            {/* Items Table - Matching PDF Format */}
            <div className="border rounded-lg overflow-hidden">
              <div className="bg-slate-800 text-white px-4 py-2 font-semibold text-sm">
                📋 Items ({selectedPickList.items?.length || 0})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-100 border-b">
                      <th className="text-left py-2 px-3 font-semibold text-slate-600">#</th>
                      <th className="text-left py-2 px-3 font-semibold text-slate-600">Item Code</th>
                      <th className="text-left py-2 px-3 font-semibold text-slate-600">Item Name</th>
                      <th className="text-right py-2 px-3 font-semibold text-slate-600">MRP</th>
                      <th className="text-right py-2 px-3 font-semibold text-slate-600 bg-amber-50">LO Qty</th>
                      <th className="text-right py-2 px-3 font-semibold text-slate-600 bg-green-50">Sell Qty</th>
                      <th className="text-right py-2 px-3 font-semibold text-slate-600 bg-purple-50">LI Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPickList.items?.map((item, index) => (
                      <tr 
                        key={index} 
                        className="border-b hover:bg-slate-50"
                      >
                        <td className="py-2 px-3 text-slate-400">{index + 1}</td>
                        <td className="py-2 px-3 font-mono text-xs">{item.itemCode}</td>
                        <td className="py-2 px-3 font-medium">{item.itemName}</td>
                        <td className="py-2 px-3 text-right">{formatCurrency(item.mrp)}</td>
                        <td className="py-2 px-3 text-right font-medium bg-amber-50">{item.loQty || 0}</td>
                        <td className="py-2 px-3 text-right font-medium bg-green-50 text-green-700">{item.sellQty || 0}</td>
                        <td className="py-2 px-3 text-right font-medium bg-purple-50">{item.totalLoadInQty || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan="4" className="py-2 px-3 text-right">TOTALS:</td>
                      <td className="py-2 px-3 text-right bg-amber-100">{detailsTotals?.totalLoQty || 0}</td>
                      <td className="py-2 px-3 text-right bg-green-100 text-green-700">{detailsTotals?.totalSellQty || 0}</td>
                      <td className="py-2 px-3 text-right bg-purple-100">{detailsTotals?.totalLoadInQty || 0}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Approval Actions */}
            {selectedPickList.approvalStatus === 'pending' && (
              <div className="flex gap-3 pt-4 border-t">
                <Button
                  onClick={() => openApprovalModal('approve', selectedPickList)}
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                >
                  ✅ Approve & Deduct Stock
                </Button>
                <Button
                  onClick={() => openApprovalModal('reject', selectedPickList)}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                >
                  ❌ Reject
                </Button>
              </div>
            )}

            {selectedPickList.approvalStatus === 'approved' && selectedPickList.approvalNotes && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm">
                <strong>Approval Notes:</strong> {selectedPickList.approvalNotes}
              </div>
            )}

            {selectedPickList.approvalStatus === 'rejected' && selectedPickList.approvalNotes && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm">
                <strong>Rejection Reason:</strong> {selectedPickList.approvalNotes}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Approval Confirmation Modal */}
      <Modal
        isOpen={showApprovalModal}
        onClose={() => setShowApprovalModal(false)}
        title={approvalType === 'approve' ? '⚡ Quick Approve & Assign' : '❌ Reject Pick List'}
        size="small"
      >
        <div className="space-y-4">
          {approvalType === 'approve' ? (
            <>
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <p className="text-sm text-green-800">
                  <strong>⚡ Quick Mode:</strong> Select a driver now to approve AND assign in one step!
                </p>
              </div>
              
              {/* Driver Selection in Approval Modal */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Select Driver (for quick assign)
                </label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Select Driver (or skip to assign later) --</option>
                  {drivers.map((driver) => (
                    <option key={driver._id} value={driver._id}>
                      {driver.name} {driver.vehicleNumber ? `(${driver.vehicleNumber})` : ''} 
                      {driver.todayLoadsCount > 0 ? ` [${driver.todayLoadsCount} load(s) today]` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedDriverId ? '⚡ Will approve AND assign driver in one click!' : 'Skip driver to assign later'}
                </p>
              </div>
            </>
          ) : (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-sm text-red-800">
                Please provide a reason for rejecting this pick list.
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {approvalType === 'approve' ? 'Notes (optional)' : 'Rejection Reason'}
            </label>
            <textarea
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              rows={2}
              placeholder={approvalType === 'approve' ? 'Add any notes...' : 'Enter rejection reason...'}
              required={approvalType === 'reject'}
            />
          </div>

          <div className="flex gap-3">
            <Button
              variant="secondary"
              onClick={() => setShowApprovalModal(false)}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleApproval}
              disabled={processingAction || (approvalType === 'reject' && !approvalNotes.trim())}
              className={`flex-1 ${
                approvalType === 'approve' 
                  ? 'bg-green-600 hover:bg-green-700' 
                  : 'bg-red-600 hover:bg-red-700'
              } text-white`}
            >
              {processingAction ? 'Processing...' : 
               approvalType === 'approve' ? (selectedDriverId ? '⚡ Approve & Assign' : 'Approve Only') : 'Reject'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Driver Assignment Modal */}
      <Modal
        isOpen={showDriverAssignModal}
        onClose={() => {
          setShowDriverAssignModal(false);
          setSelectedDriverId('');
        }}
        title="Assign Driver to Pick List"
      >
        <div className="space-y-4">
          {selectedPickList && (
            <div className="bg-blue-50 p-3 rounded-lg">
              <p className="text-sm text-blue-800">
                <span className="font-semibold">Pick List:</span> {selectedPickList.pickListNumber}
              </p>
              <p className="text-sm text-blue-800">
                <span className="font-semibold">Vehicle:</span> {selectedPickList.vehicleNumber}
              </p>
              <p className="text-sm text-blue-800">
                <span className="font-semibold">Total Items:</span> {selectedPickList.items?.length || selectedPickList.totalItems || 0}
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Select Driver <span className="text-red-500">*</span>
            </label>
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">-- Select Driver --</option>
              {drivers.map((driver) => (
                <option key={driver._id} value={driver._id}>
                  {driver.name} {driver.vehicleNumber ? `(${driver.vehicleNumber})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3 mt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowDriverAssignModal(false);
                setSelectedDriverId('');
              }}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAssignDriver}
              disabled={assigningDriver || !selectedDriverId}
              className="flex-1 bg-green-600 hover:bg-green-700 text-white"
            >
              {assigningDriver ? 'Assigning...' : 'Assign Driver'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
