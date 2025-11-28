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
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Pick List Extraction</h1>
      </div>

      {/* Statistics Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <div className="text-sm text-slate-600">Total Pick Lists</div>
            <div className="text-2xl font-bold text-slate-800">{stats.totalPickLists || 0}</div>
          </Card>
          <Card>
            <div className="text-sm text-slate-600">Total Items</div>
            <div className="text-2xl font-bold text-slate-800">{stats.totalItems || 0}</div>
          </Card>
          <Card>
            <div className="text-sm text-slate-600">Total Sell Qty</div>
            <div className="text-2xl font-bold text-slate-800">{stats.totalSellQty?.toFixed(2) || 0}</div>
          </Card>
          <Card>
            <div className="text-sm text-slate-600">Unique Vehicles</div>
            <div className="text-2xl font-bold text-slate-800">{stats.uniqueVehicles || 0}</div>
          </Card>
        </div>
      )}

      {/* Upload Section */}
      <Card>
        <h2 className="text-xl font-semibold mb-4">Upload Pick List PDF</h2>
        <div className="flex gap-4 items-end">
          <div className="flex-1">
            <label className="block text-sm font-medium mb-2">
              Select PDF File
            </label>
            <input
              id="pdfUpload"
              type="file"
              accept="application/pdf"
              onChange={handleFileSelect}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-slate-500 focus:border-slate-500"
              disabled={uploading}
            />
          </div>
          <Button
            onClick={handleUpload}
            disabled={!selectedFile || uploading}
          >
            {uploading ? 'Extracting...' : 'Upload & Extract'}
          </Button>
        </div>
        {selectedFile && (
          <div className="mt-2 text-sm text-slate-600">
            Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(2)} KB)
          </div>
        )}
      </Card>

      {/* Search and Filters */}
      <div className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Search</label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pick list, vehicle, salesman..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Vehicle Number</label>
            <input
              type="text"
              value={filter.vehicleNumber}
              onChange={(e) => setFilter({ ...filter, vehicleNumber: e.target.value })}
              placeholder="e.g., MH01CV8603"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Sales Man</label>
            <input
              type="text"
              value={filter.salesMan}
              onChange={(e) => setFilter({ ...filter, salesMan: e.target.value })}
              placeholder="Salesman name"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
            <select
              value={filter.active}
              onChange={(e) => setFilter({ ...filter, active: e.target.value === 'true' })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500 bg-white"
            >
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>
        </div>
      </div>

      {/* Pick Lists Table */}
      <Card>
        <h2 className="text-xl font-semibold mb-4">Extracted Pick Lists</h2>
        
        {loading ? (
          <Loading />
        ) : pickLists.length === 0 ? (
          <p className="text-slate-500 text-center py-8">No pick lists found</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Pick List #</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Loadout #</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Vehicle</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Route</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Sales Man</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Items</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Sell Qty</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {Array.isArray(pickLists) && pickLists.length > 0 ? (
                    pickLists.map((pickList) => (
                      <tr key={pickList._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-sm font-mono text-slate-800">{pickList.pickListNumber}</td>
                        <td className="px-4 py-3 text-sm text-slate-600">{pickList.loadoutNumber}</td>
                        <td className="px-4 py-3 text-sm font-semibold text-slate-800">{pickList.vehicleNumber}</td>
                        <td className="px-4 py-3 text-sm text-slate-600">{formatDate(pickList.loadOutDate)}</td>
                        <td className="px-4 py-3 text-sm text-slate-600">{pickList.route}</td>
                        <td className="px-4 py-3 text-sm text-slate-600">{pickList.salesMan}</td>
                        <td className="px-4 py-3 text-sm text-center text-slate-600">{pickList.totalItems}</td>
                        <td className="px-4 py-3 text-sm text-right font-semibold text-slate-800">{pickList.totalSellQty?.toFixed(2)}</td>
                        <td className="px-4 py-3 text-sm">
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleViewDetails(pickList)}
                              className="text-slate-700 hover:text-slate-900 font-medium"
                            >
                              View
                            </button>
                            <button
                              onClick={() => handleDelete(pickList._id)}
                              className="text-rose-600 hover:text-rose-800"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="9" className="px-4 py-8 text-center text-slate-500">
                        {loading ? 'Loading pick lists...' : 'No pick lists found'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-4 flex justify-between items-center">
              <div className="text-sm text-slate-600">
                Showing {pickLists.length} of {pagination.total} pick lists
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => setPagination({ ...pagination, page: pagination.page - 1 })}
                  disabled={pagination.page === 1}
                  variant="secondary"
                >
                  Previous
                </Button>
                <span className="px-4 py-2">
                  Page {pagination.page} of {pagination.pages}
                </span>
                <Button
                  onClick={() => setPagination({ ...pagination, page: pagination.page + 1 })}
                  disabled={pagination.page >= pagination.pages}
                  variant="secondary"
                >
                  Next
                </Button>
              </div>
            </div>
          </>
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
