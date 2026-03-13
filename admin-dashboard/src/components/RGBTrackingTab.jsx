/**
 * RGB Tracking Tab Component
 * Handles RGB (Returnable Glass Bottles) tracking and inventory management
 */

import React, { useState, useEffect } from 'react';
import { FaCheckCircle, FaTimesCircle, FaClock, FaRecycle, FaExclamationTriangle, FaUser, FaChartBar } from 'react-icons/fa';
import { toast } from 'react-toastify';
import api from '../services/api';

const RGBTrackingTab = ({ selectedDate }) => {
  const [rgbTracking, setRgbTracking] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [driverRGBStats, setDriverRGBStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeView, setActiveView] = useState('drivers'); // 'drivers' or 'tracking'

  useEffect(() => {
    fetchRGBTracking();
    fetchPendingApprovals();
    fetchDriverRGBStats();
  }, [selectedDate]);

  const fetchDriverRGBStats = async () => {
    try {
      const response = await api.get('/cash-collections/rgb-stats/driver-wise', {
        params: { 
          startDate: selectedDate,
          endDate: selectedDate 
        }
      });

      if (response.data.success) {
        setDriverRGBStats(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching driver RGB stats:', error);
    }
  };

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
        <span className="px-3 py-1 text-sm bg-gray-200 text-black flex items-center gap-1">
          <FaCheckCircle />
          <span>Added to Inventory</span>
        </span>
      );
    }
    
    if (rgb.approvalStatus === 'approved') {
      return (
        <span className="px-3 py-1 text-sm bg-gray-100 text-gray-700 flex items-center gap-1">
          <FaCheckCircle />
          <span>Approved</span>
        </span>
      );
    }
    
    if (rgb.approvalStatus === 'rejected') {
      return (
        <span className="px-3 py-1 text-sm bg-gray-200 text-black flex items-center gap-1">
          <FaTimesCircle />
          <span>Rejected</span>
        </span>
      );
    }
    
    return (
      <span className="px-3 py-1 text-sm bg-gray-100 text-black flex items-center gap-1">
        <FaClock />
        <span>Pending Approval</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* View Toggle */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveView('drivers')}
          className={`px-4 py-2 text-sm font-medium flex items-center gap-2 transition-colors ${
            activeView === 'drivers' 
              ? 'bg-gray-900 text-white' 
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <FaUser />
          Driver-wise RGB
        </button>
        <button
          onClick={() => setActiveView('tracking')}
          className={`px-4 py-2 text-sm font-medium flex items-center gap-2 transition-colors ${
            activeView === 'tracking' 
              ? 'bg-gray-900 text-white' 
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <FaRecycle />
          RGB Tracking
        </button>
      </div>

      {/* Driver-wise RGB Stats */}
      {activeView === 'drivers' && (
        <div className="bg-white border border-gray-300 overflow-hidden">
          <div className="p-6 border-b border-gray-200">
            <h3 className="text-lg font-bold text-black flex items-center gap-2">
              <FaChartBar />
              <span>Driver-wise RGB Status</span>
            </h3>
            {driverRGBStats?.totals && (
              <div className="mt-4 grid grid-cols-5 gap-4">
                <div className="bg-gray-50 p-3 text-center">
                  <p className="text-2xl font-bold text-black">{driverRGBStats.totals.totalLoaded}</p>
                  <p className="text-xs text-gray-700">Total Loaded</p>
                </div>
                <div className="bg-gray-100 p-3 text-center">
                  <p className="text-2xl font-bold text-black">{driverRGBStats.totals.totalSold}</p>
                  <p className="text-xs text-gray-700">Total Sold</p>
                </div>
                <div className="bg-gray-50 p-3 text-center">
                  <p className="text-2xl font-bold text-black">{driverRGBStats.totals.totalReturned}</p>
                  <p className="text-xs text-gray-700">Total Returned</p>
                </div>
                <div className={`p-3 text-center ${driverRGBStats.totals.totalDayWiseShort > 0 ? 'bg-gray-200' : 'bg-gray-50'}`}>
                  <p className={`text-2xl font-bold ${driverRGBStats.totals.totalDayWiseShort > 0 ? 'text-black' : 'text-gray-600'}`}>
                    {driverRGBStats.totals.totalDayWiseShort > 0 ? '+' : ''}{driverRGBStats.totals.totalDayWiseShort}
                  </p>
                  <p className={`text-xs ${driverRGBStats.totals.totalDayWiseShort > 0 ? 'text-black' : 'text-gray-700'}`}>Day Short (Selected Date)</p>
                </div>
                <div className={`p-3 text-center ${driverRGBStats.totals.totalCumulativeShort > 0 ? 'bg-gray-200' : 'bg-gray-50'}`}>
                  <p className={`text-2xl font-bold ${driverRGBStats.totals.totalCumulativeShort > 0 ? 'text-black' : 'text-gray-600'}`}>
                    {driverRGBStats.totals.totalCumulativeShort > 0 ? '+' : ''}{driverRGBStats.totals.totalCumulativeShort}
                  </p>
                  <p className={`text-xs ${driverRGBStats.totals.totalCumulativeShort > 0 ? 'text-black' : 'text-gray-700'}`}>Cumulative (Month to Date)</p>
                </div>
              </div>
            )}
          </div>
          
          {driverRGBStats?.drivers && driverRGBStats.drivers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Driver</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loaded</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sold</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Returned</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Day Short</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cumulative (Month to Date)</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Collections</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {driverRGBStats.drivers.map((driver) => (
                    <tr key={driver.driverId} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <p className="font-medium text-black">{driver.driverName}</p>
                          <p className="text-xs text-gray-500">{driver.driverPhone}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-black">{driver.totalLoaded}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-black">{driver.totalSold}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-black font-medium">{driver.totalReturned}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 text-xs font-medium ${
                          driver.totalDayWiseShort > 0 
                            ? 'bg-gray-200 text-black' 
                            : driver.totalDayWiseShort < 0 
                              ? 'bg-gray-100 text-gray-700' 
                              : 'bg-gray-50 text-gray-600'
                        }`}>
                          {driver.totalDayWiseShort > 0 ? '+' : ''}{driver.totalDayWiseShort}
                          {driver.totalDayWiseShort > 0 ? ' Short' : driver.totalDayWiseShort < 0 ? ' Extra' : ' OK'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 text-xs font-medium ${
                          driver.latestCumulativeShort > 0 
                            ? 'bg-gray-200 text-black' 
                            : driver.latestCumulativeShort < 0 
                              ? 'bg-gray-100 text-gray-700' 
                              : 'bg-gray-50 text-gray-600'
                        }`}>
                          {driver.latestCumulativeShort > 0 ? '+' : ''}{driver.latestCumulativeShort}
                          {driver.latestCumulativeShort > 0 ? ' Pending' : driver.latestCumulativeShort < 0 ? ' Excess' : ' Clear'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{driver.collectionsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              <FaUser className="mx-auto text-4xl mb-3 text-gray-400" />
              <p>No driver RGB data found for this date</p>
            </div>
          )}
        </div>
      )}

      {/* Pending Approvals Section */}
      {activeView === 'tracking' && pendingApprovals.length > 0 && (
        <div className="bg-gray-100 border border-gray-300 p-6">
          <h3 className="text-lg font-bold text-black mb-4 flex items-center gap-2">
            <FaClock />
            <span>Pending RGB Approvals ({pendingApprovals.length})</span>
          </h3>
          
          <div className="space-y-3">
            {pendingApprovals.map((rgb) => (
              <div key={rgb._id} className="bg-white p-4 border border-gray-200">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="font-semibold text-black">Pick List: {rgb.pickListNumber}</p>
                    <p className="text-sm text-gray-600">Driver: {rgb.driverName}</p>
                    <p className="text-sm text-gray-600">Vehicle: {rgb.vehicleNumber}</p>
                    <div className="mt-2 grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-gray-500">Loaded</p>
                        <p className="font-semibold text-black">{rgb.totalLoadedCrates} crates</p>
                      </div>
                      <div>
                        <p className="text-gray-500">Sold</p>
                        <p className="font-semibold text-black">{rgb.totalSoldCrates} crates</p>
                      </div>
                      <div>
                        <p className="text-gray-500">Returned</p>
                        <p className="font-semibold text-black">{rgb.returnedFullCrates} crates</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApproveRGB(rgb._id)}
                      className="px-4 py-2 bg-gray-900 text-white hover:bg-gray-800 transition-colors text-sm"
                    >
                      Approve & Add to Inventory
                    </button>
                    <button
                      onClick={() => handleRejectRGB(rgb._id)}
                      className="px-4 py-2 bg-white border border-gray-300 rounded text-black hover:bg-gray-100 transition-colors text-sm"
                    >
                      Reject
                    </button>
                  </div>
                </div>
                
                {/* Show RGB items details */}
                {rgb.rgbItems && rgb.rgbItems.length > 0 && (
                  <div className="border-t border-gray-200 pt-3 mt-3">
                    <p className="text-sm font-semibold text-gray-700 mb-2">RGB Items:</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {rgb.rgbItems.map((item, index) => (
                        <div key={index} className="text-sm bg-gray-50 p-2">
                          <p className="font-medium text-black">{item.productName}</p>
                          <p className="text-gray-600">Returned: {item.rgbReturned}</p>
                          <p className="text-xs text-gray-500">Load: {item.rgbLoad} | Sell: {item.rgbSell}</p>
                          {item.damaged > 0 && (
                            <p className="text-xs text-black flex items-center gap-1">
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
      {activeView === 'tracking' && (
      <div className="bg-white border border-gray-300 overflow-hidden">
        <div className="p-6">
          <h3 className="text-lg font-bold text-black mb-4 flex items-center gap-2">
            <FaRecycle />
            <span>RGB Tracking ({rgbTracking.length})</span>
          </h3>
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center p-8">
            <div className="animate-spin h-8 w-8 border-b-2 border-gray-200"></div>
          </div>
        ) : rgbTracking.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <FaRecycle className="mx-auto text-4xl mb-3 text-gray-400" />
            <p>No RGB tracking data found for this date</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Pick List #</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Driver</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loaded</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sold</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Returned</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {rgbTracking.map((rgb) => (
                  <tr key={rgb._id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-black">
                      {rgb.pickListNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-black">
                      <div>
                        <p className="font-medium">{rgb.driverName}</p>
                        <p className="text-xs text-gray-500">{rgb.vehicleNumber}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(rgb.date).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-black">
                      {rgb.totalLoadedCrates} crates
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-black">
                      {rgb.totalSoldCrates} crates
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-black">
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
      )}
    </div>
  );
};

export default RGBTrackingTab;
