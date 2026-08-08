/**
 * PickList Management Page
 * Upload, view, and manage picklist PDFs
 */

import { useState, useEffect, useRef } from 'react';
import * as pickListService from '../services/pickListService';
import Button from '../components/Button';
import Card from '../components/Card';
import Input from '../components/Input';
import Select from '../components/Select';
import Modal from '../components/Modal';
import Loading from '../components/Loading';
import RGBReconciliationModal from '../components/RGBReconciliationModal';

const PickListManagement = () => {
  const [pickLists, setPickLists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedPickList, setSelectedPickList] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showRGBModal, setShowRGBModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pickListToConfirm, setPickListToConfirm] = useState(null);
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [rgbData, setRgbData] = useState(null);
  const [stats, setStats] = useState(null);
  
  const [filter, setFilter] = useState({
    salesMan: '',
    status: '',
    startDate: new Date().toLocaleDateString('en-CA'),
    endDate: new Date().toLocaleDateString('en-CA')
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    pages: 0
  });
  const listRequestRef = useRef(0);

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchPickLists, 300);
    return () => clearTimeout(timer);
  }, [searchTerm, filter, pagination.page]);

  const fetchPickLists = async () => {
    const requestId = ++listRequestRef.current;
    try {
      setLoading(true);
      const response = await pickListService.getAllPickLists({
        search: searchTerm,
        ...filter,
        page: pagination.page,
        limit: pagination.limit
      });

      // Handle different response formats - response.data is the axios response data
      // Backend returns: { success, message, data: pickLists[], pagination }
      const pickListsData = response.data?.data || response.data || [];
      if (requestId !== listRequestRef.current) return;
      setPickLists(Array.isArray(pickListsData) ? pickListsData : []);
      
      if (response.data?.pagination) {
        setPagination(response.data.pagination);
      }
    } catch (error) {
      if (requestId !== listRequestRef.current) return;
      console.error('Error fetching picklists:', error);
      setPickLists([]); // Ensure it's always an array
    } finally {
      if (requestId === listRequestRef.current) {
        setLoading(false);
      }
    }
  };

  const fetchStats = async () => {
    try {
      const data = await pickListService.getPickListStats();
      setStats(data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.type !== 'application/pdf') {
        console.error('Invalid file type');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        console.error('File too large');
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      console.error('No file selected');
      return;
    }

    try {
      setUploading(true);
      const response = await pickListService.uploadPickList(selectedFile);
      console.log('✅ PickList uploaded successfully:', response);
      
      setSelectedFile(null);
      setShowUploadModal(false);
      
      // Show success notification
      setConfirmationResult({
        success: true,
        loadoutNo: response.data?.loadoutNo || 'N/A',
        message: 'PickList uploaded and extracted successfully!'
      });
      
      // Refresh lists
      await fetchPickLists();
      await fetchStats();
      
      // Reset file input
      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) fileInput.value = '';
      
      // Auto-hide notification after 5 seconds
      setTimeout(() => setConfirmationResult(null), 5000);
    } catch (error) {
      console.error('Upload error:', error);
      setConfirmationResult({
        success: false,
        error: error.response?.data?.message || error.message || 'Failed to upload picklist'
      });
      setTimeout(() => setConfirmationResult(null), 5000);
    } finally {
      setUploading(false);
    }
  };

  const handleViewDetails = async (pickList) => {
    try {
      const fullData = await pickListService.getPickListById(pickList._id);
      setSelectedPickList(fullData);
      setShowDetailsModal(true);
    } catch (error) {
      console.error('Error fetching details:', error);
    }
  };

  const handleDelete = async (id) => {
    // Delete directly - can add confirmation modal later if needed

    try {
      await pickListService.deletePickList(id);
      console.log('✅ PickList deleted');
      fetchPickLists();
      fetchStats();
    } catch (error) {
      console.error('Delete error:', error);
    }
  };

  const handleDownload = async (pickList) => {
    try {
      await pickListService.downloadPickList(pickList._id, pickList.fileName);
    } catch (error) {
      console.error('Download error:', error);
      alert('Failed to download PDF');
    }
  };

  const handleConfirm = async (pickList) => {
    if (pickList.status === 'confirmed') {
      return;
    }

    // Open confirmation modal
    setPickListToConfirm(pickList);
    setShowConfirmModal(true);
  };

  const confirmPickListAction = async () => {
    if (!pickListToConfirm) return;

    try {
      // Send the items that user sees and confirms from the frontend
      const result = await pickListService.confirmPickList(
        pickListToConfirm._id, 
        pickListToConfirm.items
      );
      
      console.log('✅ Confirmation result:', result);
      
      // Store result and close modals
      setConfirmationResult(result);
      setShowConfirmModal(false);
      setShowDetailsModal(false);
      setPickListToConfirm(null);
      
      // Refresh the list
      fetchPickLists();
      
      // Auto-hide result after 5 seconds
      setTimeout(() => setConfirmationResult(null), 5000);
    } catch (error) {
      console.error('❌ Confirm error:', error);
      setConfirmationResult({
        success: false,
        error: error.response?.data?.message || 'Failed to confirm picklist'
      });
      setShowConfirmModal(false);
      setPickListToConfirm(null);
      
      // Auto-hide error after 5 seconds
      setTimeout(() => setConfirmationResult(null), 5000);
    }
  };

  const handleViewRGBReconciliation = async (pickList) => {
    if (pickList.status !== 'confirmed') {
      return;
    }

    try {
      const data = await pickListService.getRGBReconciliation(pickList._id);
      setRgbData(data);
      setShowRGBModal(true);
    } catch (error) {
      console.error('RGB reconciliation error:', error);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">PickList Management</h1>
        <Button onClick={() => setShowUploadModal(true)}>
          📤 Upload PDF
        </Button>
      </div>

      {/* Confirmation Result Notification */}
      {confirmationResult && (
        <div className={`mb-4 p-4 rounded-xl ${
          confirmationResult.success 
            ? confirmationResult.errors?.length > 0
              ? 'bg-amber-50 border border-amber-200'
              : 'bg-emerald-50 border border-emerald-200'
            : 'bg-rose-50 border border-rose-200'
        }`}>
          <div className="flex items-start justify-between">
            <div className="flex-1">
              {confirmationResult.success ? (
                <>
                  <h3 className={`font-semibold ${
                    confirmationResult.errors?.length > 0 ? 'text-amber-800' : 'text-emerald-800'
                  }`}>
                    {confirmationResult.errors?.length > 0 ? '⚠️' : '✅'} {confirmationResult.message}
                  </h3>
                  <div className="mt-2 text-sm text-slate-700">
                    <p>📦 Loadout No: <strong>{confirmationResult.loadoutNo}</strong></p>
                    <p>✅ Items Processed: <strong>{confirmationResult.totalItemsProcessed}</strong></p>
                    <p>📉 Total Qty Deducted: <strong>{confirmationResult.totalQtyDeducted}</strong></p>
                    
                    {confirmationResult.errors?.length > 0 && (
                      <div className="mt-3 p-3 bg-white rounded-xl border border-amber-300">
                        <p className="font-semibold text-amber-800 mb-2">
                          ⚠️ {confirmationResult.errors.length} Items Need Stock
                        </p>
                        <div className="max-h-40 overflow-y-auto text-xs space-y-1">
                          {confirmationResult.errors.map((err, idx) => (
                            <div key={idx} className="p-2 bg-amber-50 rounded-xl">
                              <strong>{err.itemCode}</strong> - {err.itemName || 'Unknown'}
                              <br />
                              <span className="text-rose-600">{err.error}</span>
                              {err.required && (
                                <span className="text-slate-600">
                                  {' '}(Need: {err.required}, Available: {err.available || 0})
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 text-xs text-slate-600">
                          💡 Tip: Add stock for these products via <strong>StockIn/Purchase</strong> module first
                        </p>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h3 className="font-semibold text-rose-800">❌ Confirmation Failed</h3>
                  <p className="mt-1 text-sm text-rose-700">{confirmationResult.error}</p>
                </>
              )}
            </div>
            <button
              onClick={() => setConfirmationResult(null)}
              className="text-slate-400 hover:text-slate-600 ml-4"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Statistics Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <div className="text-sm text-slate-600">Total PickLists</div>
            <div className="text-2xl font-bold text-slate-800">{stats.totalPickLists}</div>
          </Card>
          <Card>
            <div className="text-sm text-slate-600">Total Items</div>
            <div className="text-2xl font-bold text-slate-800">{stats.totalItems}</div>
          </Card>
          <Card>
            <div className="text-sm text-slate-600">Total LO Qty</div>
            <div className="text-2xl font-bold text-slate-800">{stats.totalLOQty?.toFixed(2) || 0}</div>
          </Card>
          <Card>
            <div className="text-sm text-slate-600">Total Sales Qty</div>
            <div className="text-2xl font-bold text-slate-800">{stats.totalSalesQty?.toFixed(2) || 0}</div>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <Input
            placeholder="Search Loadout No, Sales Man, Vehicle..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Input
            type="text"
            placeholder="Sales Man"
            value={filter.salesMan}
            onChange={(e) => setFilter({ ...filter, salesMan: e.target.value })}
          />
          <Select
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value })}
          >
            <option value="">All Status</option>
            <option value="pending">Pending</option>
            <option value="processed">Processed</option>
            <option value="verified">Verified</option>
            <option value="confirmed">Confirmed</option>
            <option value="completed">Completed</option>
          </Select>
          <Input
            type="date"
            placeholder="Start Date"
            value={filter.startDate}
            onChange={(e) => setFilter({ ...filter, startDate: e.target.value })}
          />
          <Input
            type="date"
            placeholder="End Date"
            value={filter.endDate}
            onChange={(e) => setFilter({ ...filter, endDate: e.target.value })}
          />
        </div>
      </div>

      {/* PickLists Table */}
      <Card>
        {loading ? (
          <Loading />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Loadout No
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Sales Man
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Vehicle No
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Route
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Load Out Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Items
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      LO Qty
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Sales Qty
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {pickLists.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="px-6 py-4 text-center text-slate-500">
                        No picklists found. Upload a PDF to get started.
                      </td>
                    </tr>
                  ) : (
                    pickLists.map((pickList) => (
                      <tr key={pickList._id} className="hover:bg-slate-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-slate-800">
                            {pickList.loadoutNo}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-slate-800">{pickList.salesMan || '-'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-slate-800">{pickList.vehicleNo || '-'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-slate-800">{pickList.route || '-'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-slate-800">{formatDate(pickList.loadOutDate)}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-slate-800">{pickList.totalItems}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-slate-800">{pickList.totalLOQty?.toFixed(2) || '0'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-slate-800">{pickList.totalSalesQty?.toFixed(2) || '0'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 text-xs rounded-full ${
                            pickList.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' :
                            pickList.status === 'completed' ? 'bg-slate-700 text-white' :
                            pickList.status === 'verified' ? 'bg-purple-100 text-purple-800' :
                            pickList.status === 'processed' ? 'bg-amber-100 text-amber-800' :
                            'bg-slate-100 text-slate-800'
                          }`}>
                            {pickList.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex gap-2">
                          <button
                            onClick={() => handleViewDetails(pickList)}
                            className="text-slate-700 hover:text-slate-900"
                          >
                            View
                          </button>
                          {pickList.status !== 'confirmed' && (
                            <button
                              onClick={() => handleConfirm(pickList)}
                              className="text-emerald-600 hover:text-emerald-800"
                            >
                              Confirm
                            </button>
                          )}
                          {pickList.status === 'confirmed' && (
                            <button
                              onClick={() => handleViewRGBReconciliation(pickList)}
                              className="text-purple-600 hover:text-purple-800"
                            >
                              RGB
                            </button>
                          )}
                          <button
                            onClick={() => handleDownload(pickList)}
                            className="text-indigo-600 hover:text-indigo-800"
                          >
                            Download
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
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {pagination.pages > 1 && (
              <div className="flex justify-between items-center mt-4 px-6">
                <div className="text-sm text-slate-700">
                  Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
                  {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
                  {pagination.total} results
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setPagination({ ...pagination, page: pagination.page - 1 })}
                    disabled={pagination.page === 1}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setPagination({ ...pagination, page: pagination.page + 1 })}
                    disabled={pagination.page === pagination.pages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Upload Modal */}
      <Modal
        isOpen={showUploadModal}
        onClose={() => {
          setShowUploadModal(false);
          setSelectedFile(null);
        }}
        title="Upload PickList PDF"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Select PDF File
            </label>
            <input
              type="file"
              accept="application/pdf"
              onChange={handleFileSelect}
              className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
            />
            {selectedFile && (
              <p className="mt-2 text-sm text-slate-600">
                Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(2)} KB)
              </p>
            )}
          </div>
          
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <div className="text-sm text-amber-800">
              <p className="font-medium mb-2">📋 The system will automatically extract:</p>
              <ul className="list-disc list-inside ml-2">
                <li>Loadout Number (PL-XXXXX)</li>
                <li>Sales Man, Vehicle Number, Route</li>
                <li>Load Out Date</li>
                <li>Item Details (Code, Name, MRP, LO Qty, Category1, Category2, Sell Qty, Load In Qty)</li>
                <li>Expected Collection & Total Collected</li>
              </ul>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setShowUploadModal(false);
                setSelectedFile(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleUpload} disabled={!selectedFile || uploading}>
              {uploading ? 'Uploading...' : 'Upload & Process'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Details Modal */}
      <Modal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setSelectedPickList(null);
        }}
        title={`PickList Details - ${selectedPickList?.loadoutNo}`}
        size="large"
      >
        {selectedPickList && (
          <div className="space-y-6">
            {/* Header Info */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-xl">
              <div>
                <div className="text-xs text-slate-500">Loadout No</div>
                <div className="font-medium text-slate-800">{selectedPickList.loadoutNo}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Sales Man</div>
                <div className="font-medium text-slate-800">{selectedPickList.salesMan || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Vehicle No</div>
                <div className="font-medium text-slate-800">{selectedPickList.vehicleNo || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Load Out Date</div>
                <div className="font-medium text-slate-800">{formatDate(selectedPickList.loadOutDate)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Route</div>
                <div className="font-medium text-slate-800">{selectedPickList.route || '-'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total LO Qty</div>
                <div className="font-medium text-slate-800">{selectedPickList.totalLOQty?.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total Sales Qty</div>
                <div className="font-medium text-slate-800">{selectedPickList.totalSalesQty?.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Expected Collection</div>
                <div className="font-medium text-slate-800">₹{selectedPickList.expectedCollection?.toFixed(2) || 0}</div>
              </div>
            </div>

            {/* Items Table */}
            <div>
              <h3 className="font-semibold mb-3 text-slate-800">Items ({selectedPickList.totalItems})</h3>
              <div className="overflow-x-auto max-h-96 border border-slate-200 rounded-xl">
                <table className="min-w-full divide-y divide-slate-200">
                  <thead className="bg-slate-50 sticky top-0">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        Item Code
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        Item Name
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        MRP
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        LO Qty
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        Category1
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        Category2
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        Sell Qty
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase">
                        Tot Load In Qty
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-slate-200">
                    {selectedPickList.items.map((item, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        <td className="px-4 py-2 text-sm text-slate-700">{item.itemCode}</td>
                        <td className="px-4 py-2 text-sm text-slate-800">{item.itemName}</td>
                        <td className="px-4 py-2 text-sm text-right text-slate-700">₹{item.mrp?.toFixed(2) || '-'}</td>
                        <td className="px-4 py-2 text-sm text-right text-slate-600">{item.loQty?.toFixed(2) || 0}</td>
                        <td className="px-4 py-2 text-sm text-slate-600">{item.category1 || '-'}</td>
                        <td className="px-4 py-2 text-sm text-slate-600">{item.category2 || '-'}</td>
                        <td className="px-4 py-2 text-sm text-right text-slate-600">{item.sellQty?.toFixed(2) || 0}</td>
                        <td className="px-4 py-2 text-sm text-right text-slate-600">{item.totLoadInQty?.toFixed(2) || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 font-semibold">
                    <tr>
                      <td colSpan="3" className="px-4 py-2 text-sm text-right">Total:</td>
                      <td className="px-4 py-2 text-sm text-right">{selectedPickList.totalLOQty?.toFixed(2)}</td>
                      <td colSpan="2"></td>
                      <td className="px-4 py-2 text-sm text-right">{selectedPickList.totalSalesQty?.toFixed(2)}</td>
                      <td className="px-4 py-2 text-sm text-right">{selectedPickList.totalLIQty?.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Actions */}
            <div className="flex justify-between items-center pt-4 border-t border-slate-200">
              <div>
                {selectedPickList.status === 'confirmed' ? (
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-emerald-100 text-emerald-800">
                    ✓ Confirmed
                  </span>
                ) : (
                  <Button 
                    variant="primary" 
                    onClick={() => {
                      setPickListToConfirm(selectedPickList);
                      setShowConfirmModal(true);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700"
                  >
                    ✓ Confirm & Deduct Stock
                  </Button>
                )}
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => handleDownload(selectedPickList)}>
                  📥 Download PDF
                </Button>
                <Button variant="outline" onClick={() => setShowDetailsModal(false)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* RGB Reconciliation Modal */}
      <RGBReconciliationModal
        isOpen={showRGBModal}
        onClose={() => {
          setShowRGBModal(false);
          setRgbData(null);
        }}
        data={rgbData}
      />

      {/* Confirmation Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => {
          setShowConfirmModal(false);
          setPickListToConfirm(null);
        }}
        title="Confirm PickList"
        size="md"
      >
        {pickListToConfirm && (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <div className="flex items-start">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-amber-800">
                    Confirm Stock Deduction
                  </h3>
                  <div className="mt-2 text-sm text-amber-700">
                    <p>This action will deduct stock and cannot be undone.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex justify-between">
                <span className="text-sm font-medium text-slate-600">Loadout No:</span>
                <span className="text-sm font-semibold text-slate-800">{pickListToConfirm.loadoutNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm font-medium text-slate-600">Sales Man:</span>
                <span className="text-sm text-slate-800">{pickListToConfirm.salesMan}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm font-medium text-slate-600">Total Items:</span>
                <span className="text-sm text-slate-800">{pickListToConfirm.items?.length || 0}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="text-sm font-medium text-slate-600">Total Sell Qty to Deduct:</span>
                <span className="text-sm font-bold text-rose-600">
                  {pickListToConfirm.totalSalesQty?.toFixed(2)} units
                </span>
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
              <p className="text-sm text-rose-700 font-medium">
                ⚠️ Stock will be deducted using FIFO method based on Sell Qty values
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setShowConfirmModal(false);
                  setPickListToConfirm(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={confirmPickListAction}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Yes, Confirm & Deduct Stock
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default PickListManagement;
