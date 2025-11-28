/**
 * Pick Lists Tab Component
 * Handles PDF upload, extraction, and returned stock management
 */

import React, { useState, useEffect } from 'react';
import { FaUpload, FaFilePdf, FaCheckCircle, FaTimesCircle, FaClock, FaBox } from 'react-icons/fa';
import { toast } from 'react-toastify';
import api from '../services/api';

const PickListsTab = ({ selectedDate }) => {
  const [pickLists, setPickLists] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploadingPDF, setUploadingPDF] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);

  useEffect(() => {
    fetchPickLists();
    fetchPendingApprovals();
  }, [selectedDate]);

  const fetchPickLists = async () => {
    try {
      setLoading(true);
      const response = await api.get('/picklists-extracted', {
        params: {
          date: selectedDate,
          page: 1,
          limit: 50
        }
      });

      if (response.data.success) {
        setPickLists(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching pick lists:', error);
      toast.error('Failed to load pick lists');
    } finally {
      setLoading(false);
    }
  };

  const fetchPendingApprovals = async () => {
    try {
      const response = await api.get('/returned-stock/pending-approvals', {
        params: { date: selectedDate }
      });

      if (response.data.success) {
        setPendingApprovals(response.data.data.pickLists.items);
      }
    } catch (error) {
      console.error('Error fetching pending approvals:', error);
    }
  };

  const handleFileSelect = (event) => {
    const file = event.target.files[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
    } else {
      toast.error('Please select a valid PDF file');
    }
  };

  const handleUploadAndExtract = async () => {
    if (!selectedFile) {
      toast.error('Please select a PDF file');
      return;
    }

    try {
      setUploadingPDF(true);
      
      // Upload PDF
      const formData = new FormData();
      formData.append('pdf', selectedFile);
      
      const uploadResponse = await api.post('/picklists-extracted/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (uploadResponse.data.success) {
        const pickListId = uploadResponse.data.data._id;
        
        // Prepare returned stock
        await api.post(`/returned-stock/prepare/${pickListId}`);
        
        toast.success('PDF uploaded and returned stock calculated!');
        setSelectedFile(null);
        fetchPickLists();
        fetchPendingApprovals();
      }
    } catch (error) {
      console.error('Error uploading PDF:', error);
      toast.error(error.response?.data?.message || 'Failed to upload PDF');
    } finally {
      setUploadingPDF(false);
    }
  };

  const handleApproveReturnedStock = async (pickListId) => {
    try {
      const response = await api.post(`/returned-stock/approve/${pickListId}`);
      
      if (response.data.success) {
        toast.success('Returned stock approved and added to inventory!');
        fetchPickLists();
        fetchPendingApprovals();
      }
    } catch (error) {
      console.error('Error approving returned stock:', error);
      toast.error(error.response?.data?.message || 'Failed to approve returned stock');
    }
  };

  const handleRejectReturnedStock = async (pickListId) => {
    const reason = prompt('Enter rejection reason:');
    if (!reason) return;

    try {
      const response = await api.post(`/returned-stock/reject/${pickListId}`, {
        reason
      });
      
      if (response.data.success) {
        toast.success('Returned stock rejected');
        fetchPickLists();
        fetchPendingApprovals();
      }
    } catch (error) {
      console.error('Error rejecting returned stock:', error);
      toast.error(error.response?.data?.message || 'Failed to reject returned stock');
    }
  };

  const getStatusBadge = (pickList) => {
    if (pickList.addedToInventory) {
      return (
        <span className="px-3 py-1 rounded-full text-sm bg-emerald-100 text-emerald-700 flex items-center gap-1">
          <FaCheckCircle />
          <span>Added to Inventory</span>
        </span>
      );
    }
    
    if (pickList.approvalStatus === 'approved') {
      return (
        <span className="px-3 py-1 rounded-full text-sm bg-slate-100 text-slate-700 flex items-center gap-1">
          <FaCheckCircle />
          <span>Approved</span>
        </span>
      );
    }
    
    if (pickList.approvalStatus === 'rejected') {
      return (
        <span className="px-3 py-1 rounded-full text-sm bg-rose-100 text-rose-700 flex items-center gap-1">
          <FaTimesCircle />
          <span>Rejected</span>
        </span>
      );
    }
    
    if (pickList.approvalStatus === 'pending' && pickList.returnedStock?.length > 0) {
      return (
        <span className="px-3 py-1 rounded-full text-sm bg-amber-100 text-amber-700 flex items-center gap-1">
          <FaClock />
          <span>Pending Approval</span>
        </span>
      );
    }
    
    return (
      <span className="px-3 py-1 rounded-full text-sm bg-slate-100 text-slate-700">
        No Returns
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <div className="bg-white rounded-xl shadow-md p-6">
        <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
          <FaUpload />
          <span>Upload Pick List PDF</span>
        </h3>
        
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <label className="flex-1">
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:border-slate-800 transition-colors cursor-pointer">
                <FaFilePdf className="mx-auto text-4xl text-rose-500 mb-2" />
                <p className="text-slate-600">
                  {selectedFile ? selectedFile.name : 'Click to select PDF file'}
                </p>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>
            </label>
          </div>
          
          <button
            onClick={handleUploadAndExtract}
            disabled={!selectedFile || uploadingPDF}
            className="w-full px-6 py-3 bg-slate-800 text-white rounded-xl hover:bg-slate-900 transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {uploadingPDF ? (
              <>
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                <span>Uploading & Extracting...</span>
              </>
            ) : (
              <>
                <FaUpload />
                <span>Upload & Extract</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Pending Approvals Section */}
      {pendingApprovals.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
          <h3 className="text-lg font-bold text-amber-800 mb-4 flex items-center gap-2">
            <FaClock />
            <span>Pending Approvals ({pendingApprovals.length})</span>
          </h3>
          
          <div className="space-y-3">
            {pendingApprovals.map((pickList) => (
              <div key={pickList._id} className="bg-white rounded-xl p-4 shadow-sm">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="font-semibold text-slate-800">{pickList.pickListNumber}</p>
                    <p className="text-sm text-slate-600">Vehicle: {pickList.vehicleNumber}</p>
                    <p className="text-sm text-slate-600">
                      Total Returned: {pickList.returnedStock?.reduce((sum, item) => sum + item.returnedQty, 0) || 0} units
                    </p>
                  </div>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApproveReturnedStock(pickList._id)}
                      className="px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors text-sm"
                    >
                      Approve & Add to Inventory
                    </button>
                    <button
                      onClick={() => handleRejectReturnedStock(pickList._id)}
                      className="px-4 py-2 bg-rose-600 text-white rounded-xl hover:bg-rose-700 transition-colors text-sm"
                    >
                      Reject
                    </button>
                  </div>
                </div>
                
                {/* Show returned stock details */}
                {pickList.returnedStock && pickList.returnedStock.length > 0 && (
                  <div className="border-t pt-3 mt-3">
                    <p className="text-sm font-semibold text-slate-700 mb-2">Returned Items:</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {pickList.returnedStock.map((item, index) => (
                        <div key={index} className="text-sm bg-slate-50 p-2 rounded">
                          <p className="font-medium text-slate-800">{item.itemName}</p>
                          <p className="text-slate-600">Returned: {item.returnedQty}</p>
                          <p className="text-xs text-slate-500">Load: {item.loadQty} | Sell: {item.sellQty}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pick Lists Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="p-6">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <FaBox />
            <span>Pick Lists ({pickLists.length})</span>
          </h3>
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center p-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-800"></div>
          </div>
        ) : pickLists.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            <FaBox className="mx-auto text-4xl mb-3 text-slate-400" />
            <p>No pick lists found for this date</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Pick List #</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Vehicle</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Items</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Returned Stock</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {pickLists.map((pickList) => (
                  <tr key={pickList._id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-800">
                      {pickList.pickListNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {pickList.vehicleNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {new Date(pickList.loadOutDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {pickList.totalItems || pickList.items?.length || 0}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900 font-medium">
                      {pickList.returnedStock?.reduce((sum, item) => sum + item.returnedQty, 0) || 0} units
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(pickList)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default PickListsTab;
