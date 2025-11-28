/**
 * RGB Tracking Tab Component
 * Handles RGB (Returnable Glass Bottles) tracking and inventory management
 */

import React, { useState, useEffect } from 'react';
import { FaCheckCircle, FaTimesCircle, FaClock, FaRecycle, FaExclamationTriangle } from 'react-icons/fa';
import { toast } from 'react-toastify';
import api from '../services/api';

const RGBTrackingTab = ({ selectedDate }) => {
  const [rgbTracking, setRgbTracking] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchRGBTracking();
    fetchPendingApprovals();
  }, [selectedDate]);

  const fetchRGBTracking = async () => {
    try {
      setLoading(true);
      // You may need to create a new endpoint for fetching RGB tracking by date
      // For now, using existing endpoint
      const response = await api.get('/returned-stock/pending-approvals', {
        params: { date: selectedDate }
      });

      if (response.data.success) {
        setRgbTracking(response.data.data.rgbTracking.items);
      }
    } catch (error) {
      console.error('Error fetching RGB tracking:', error);
      toast.error('Failed to load RGB tracking');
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
        setPendingApprovals(response.data.data.rgbTracking.items.filter(
          item => item.approvalStatus === 'pending'
        ));
      }
    } catch (error) {
      console.error('Error fetching pending approvals:', error);
    }
  };

  const handleApproveRGB = async (rgbTrackingId) => {
    try {
      const response = await api.post(`/returned-stock/rgb/approve/${rgbTrackingId}`);
      
      if (response.data.success) {
        toast.success('RGB stock approved and added to inventory!');
        fetchRGBTracking();
        fetchPendingApprovals();
      }
    } catch (error) {
      console.error('Error approving RGB:', error);
      toast.error(error.response?.data?.message || 'Failed to approve RGB stock');
    }
  };

  const handleRejectRGB = async (rgbTrackingId) => {
    const reason = prompt('Enter rejection reason:');
    if (!reason) return;

    try {
      const response = await api.post(`/returned-stock/rgb/reject/${rgbTrackingId}`, {
        reason
      });
      
      if (response.data.success) {
        toast.success('RGB stock rejected');
        fetchRGBTracking();
        fetchPendingApprovals();
      }
    } catch (error) {
      console.error('Error rejecting RGB:', error);
      toast.error(error.response?.data?.message || 'Failed to reject RGB stock');
    }
  };

  const getStatusBadge = (rgb) => {
    if (rgb.addedToInventory) {
      return (
        <span className="px-3 py-1 rounded-full text-sm bg-emerald-100 text-emerald-700 flex items-center gap-1">
          <FaCheckCircle />
          <span>Added to Inventory</span>
        </span>
      );
    }
    
    if (rgb.approvalStatus === 'approved') {
      return (
        <span className="px-3 py-1 rounded-full text-sm bg-slate-100 text-slate-700 flex items-center gap-1">
          <FaCheckCircle />
          <span>Approved</span>
        </span>
      );
    }
    
    if (rgb.approvalStatus === 'rejected') {
      return (
        <span className="px-3 py-1 rounded-full text-sm bg-rose-100 text-rose-700 flex items-center gap-1">
          <FaTimesCircle />
          <span>Rejected</span>
        </span>
      );
    }
    
    return (
      <span className="px-3 py-1 rounded-full text-sm bg-amber-100 text-amber-700 flex items-center gap-1">
        <FaClock />
        <span>Pending Approval</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Pending Approvals Section */}
      {pendingApprovals.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
          <h3 className="text-lg font-bold text-amber-800 mb-4 flex items-center gap-2">
            <FaClock />
            <span>Pending RGB Approvals ({pendingApprovals.length})</span>
          </h3>
          
          <div className="space-y-3">
            {pendingApprovals.map((rgb) => (
              <div key={rgb._id} className="bg-white rounded-xl p-4 shadow-sm">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="font-semibold text-slate-800">Pick List: {rgb.pickListNumber}</p>
                    <p className="text-sm text-slate-600">Driver: {rgb.driverName}</p>
                    <p className="text-sm text-slate-600">Vehicle: {rgb.vehicleNumber}</p>
                    <div className="mt-2 grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-slate-500">Loaded</p>
                        <p className="font-semibold text-slate-800">{rgb.totalLoadedCrates} crates</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Sold</p>
                        <p className="font-semibold text-slate-800">{rgb.totalSoldCrates} crates</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Returned</p>
                        <p className="font-semibold text-emerald-600">{rgb.returnedFullCrates} crates</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApproveRGB(rgb._id)}
                      className="px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors text-sm"
                    >
                      Approve & Add to Inventory
                    </button>
                    <button
                      onClick={() => handleRejectRGB(rgb._id)}
                      className="px-4 py-2 bg-rose-600 text-white rounded-xl hover:bg-rose-700 transition-colors text-sm"
                    >
                      Reject
                    </button>
                  </div>
                </div>
                
                {/* Show RGB items details */}
                {rgb.rgbItems && rgb.rgbItems.length > 0 && (
                  <div className="border-t border-slate-200 pt-3 mt-3">
                    <p className="text-sm font-semibold text-slate-700 mb-2">RGB Items:</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {rgb.rgbItems.map((item, index) => (
                        <div key={index} className="text-sm bg-slate-50 p-2 rounded-xl">
                          <p className="font-medium text-slate-800">{item.productName}</p>
                          <p className="text-slate-600">Returned: {item.rgbReturned}</p>
                          <p className="text-xs text-slate-500">Load: {item.rgbLoad} | Sell: {item.rgbSell}</p>
                          {item.damaged > 0 && (
                            <p className="text-xs text-rose-600 flex items-center gap-1">
                              <FaExclamationTriangle />
                              <span>Damaged: {item.damaged}</span>
                            </p>
                          )}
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

      {/* RGB Tracking Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="p-6">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <FaRecycle />
            <span>RGB Tracking ({rgbTracking.length})</span>
          </h3>
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center p-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-800"></div>
          </div>
        ) : rgbTracking.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            <FaRecycle className="mx-auto text-4xl mb-3 text-slate-400" />
            <p>No RGB tracking data found for this date</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Pick List #</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Driver</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Loaded</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Sold</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Returned</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {rgbTracking.map((rgb) => (
                  <tr key={rgb._id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-800">
                      {rgb.pickListNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      <div>
                        <p className="font-medium">{rgb.driverName}</p>
                        <p className="text-xs text-slate-500">{rgb.vehicleNumber}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {new Date(rgb.date).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {rgb.totalLoadedCrates} crates
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {rgb.totalSoldCrates} crates
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-emerald-600">
                      {rgb.returnedFullCrates} crates
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(rgb)}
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

export default RGBTrackingTab;
