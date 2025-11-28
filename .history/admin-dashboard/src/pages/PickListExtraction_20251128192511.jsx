/**
 * PickList Extraction Management Page v2.0
 * Upload, view, approve/reject, and manage extracted pick lists from PDFs
 * - View Details shows tabular format matching PDF
 * - Admin approval workflow before stock deduction
 * - Stock deducts based on Sell Qty after approval
 * - RGB items filtered for reconciliation
 */

import { useState, useEffect, useMemo } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Loading from '../components/Loading';
import Modal from '../components/Modal';
import * as pickListService from '../services/pickListExtractedService';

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

  useEffect(() => {
    fetchPickLists();
    fetchStats();
  }, [searchTerm, activeTab, pagination.page]);

  const fetchPickLists = async () => {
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
      const pickListsArray = Array.isArray(response.data) ? response.data : 
                             Array.isArray(response) ? response : [];
      setPickLists(pickListsArray);
      
      if (response.pagination) {
        setPagination(response.pagination);
      }
    } catch (error) {
      console.error('Error fetching pick lists:', error);
      setPickLists([]);
    } finally {
      setLoading(false);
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

  const openApprovalModal = (type, pickList) => {
    setSelectedPickList(pickList);
    setApprovalType(type);
    setApprovalNotes('');
    setShowApprovalModal(true);
  };

  const handleApproval = async () => {
    if (!selectedPickList || !approvalType) return;
    
    try {
      setProcessingAction(selectedPickList._id);
      
      if (approvalType === 'approve') {
        await pickListService.approvePickList(selectedPickList._id, { notes: approvalNotes });
        alert(`✅ Pick list approved!\nStock has been deducted based on Sell Qty.`);
      } else {
        await pickListService.rejectPickList(selectedPickList._id, { reason: approvalNotes });
        alert('Pick list rejected.');
      }
      
      setShowApprovalModal(false);
      setShowDetails(false);
      fetchPickLists();
      fetchStats();
    } catch (error) {
      console.error('Approval error:', error);
      alert(error.response?.data?.message || `Failed to ${approvalType} pick list`);
    } finally {
      setProcessingAction(null);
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

  // Calculate totals for details view
  const detailsTotals = useMemo(() => {
    if (!selectedPickList?.items) return null;
    
    const items = selectedPickList.items;
    return {
      totalItems: items.length,
      totalLoQty: items.reduce((sum, item) => sum + (item.loQty || 0), 0),
      totalSellQty: items.reduce((sum, item) => sum + (item.sellQty || 0), 0),
      totalLoadInQty: items.reduce((sum, item) => sum + (item.totalLoadInQty || 0), 0),
      totalMrpValue: items.reduce((sum, item) => sum + ((item.mrp || 0) * (item.sellQty || 0)), 0),
      rgbItems: items.filter(item => item.isRgb).length,
      nonRgbItems: items.filter(item => !item.isRgb).length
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
          <h1 className="text-2xl font-bold text-slate-800">Pick List Extraction</h1>
          <p className="text-slate-500 text-sm">Upload PDFs, review details, and approve for stock deduction</p>
        </div>
      </div>

      {/* Upload Section */}
      <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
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
      </Card>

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
          <div className="flex gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto">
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
          </div>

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
                    <td className="py-3 px-4 text-center font-medium">{pickList.totalSellQty?.toFixed(0) || 0}</td>
                    <td className="py-3 px-4 text-center">{getStatusBadge(pickList.approvalStatus)}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleViewDetails(pickList)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="View Details"
                        >
                          👁️
                        </button>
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

      {/* Details Modal */}
      {showDetails && selectedPickList && (
        <Modal
          isOpen={showDetails}
          onClose={() => {
            setShowDetails(false);
            setSelectedPickList(null);
          }}
          title="Pick List Details"
          size="large"
        >
          <div className="space-y-6">
            {/* Header Info */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl">
              <div>
                <div className="text-xs text-slate-500">Pick List Number</div>
                <div className="font-semibold font-mono text-slate-800">{selectedPickList.pickListNumber}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Loadout Number</div>
                <div className="font-semibold text-slate-800">{selectedPickList.loadoutNumber}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Vehicle Number</div>
                <div className="font-semibold text-slate-800">{selectedPickList.vehicleNumber}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Load Out Date</div>
                <div className="font-semibold text-slate-800">{formatDate(selectedPickList.loadOutDate)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Route</div>
                <div className="font-semibold text-slate-800">{selectedPickList.route}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Sales Man</div>
                <div className="font-semibold text-slate-800">{selectedPickList.salesMan}</div>
              </div>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-4 gap-4">
              <div className="bg-slate-100 p-3 rounded-xl">
                <div className="text-xs text-slate-600">Total Items</div>
                <div className="text-xl font-bold text-slate-800">{selectedPickList.totalItems}</div>
              </div>
              <div className="bg-emerald-50 p-3 rounded-xl">
                <div className="text-xs text-emerald-600">LO Qty</div>
                <div className="text-xl font-bold text-emerald-700">{selectedPickList.totalLoQty?.toFixed(2)}</div>
              </div>
              <div className="bg-purple-50 p-3 rounded-xl">
                <div className="text-xs text-purple-600">Sell Qty</div>
                <div className="text-xl font-bold text-purple-700">{selectedPickList.totalSellQty?.toFixed(2)}</div>
              </div>
              <div className="bg-amber-50 p-3 rounded-xl">
                <div className="text-xs text-amber-600">Load In Qty</div>
                <div className="text-xl font-bold text-amber-700">{selectedPickList.totalLoadInQty?.toFixed(2)}</div>
              </div>
            </div>

            {/* Items Table */}
            <div>
              <h3 className="font-semibold mb-3 text-slate-800">Items ({selectedPickList.items?.length})</h3>
              <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-xl">
                <table className="w-full">
                  <thead className="bg-slate-100 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Code</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Name</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Category1</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Category2</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">MRP</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">LO Qty</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Sell Qty</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-slate-500">Load In</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {selectedPickList.items?.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono text-xs text-slate-700">{item.itemCode}</td>
                        <td className="px-3 py-2 font-medium text-slate-800">{item.itemName}</td>
                        <td className="px-3 py-2 text-slate-600">{item.category1}</td>
                        <td className="px-3 py-2 text-slate-600">{item.category2}</td>
                        <td className="px-3 py-2 text-right text-slate-700">₹{item.mrp?.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{item.loQty?.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-600">{item.sellQty?.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{item.totalLoadInQty?.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
