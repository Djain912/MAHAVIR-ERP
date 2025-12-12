/**
 * Draft Loads Manager Component
 * Shows all draft driver loads with Finalize and Cancel options
 */

import { useState, useEffect } from 'react';
import { FaCheckCircle, FaTimesCircle, FaTruck, FaBox, FaExclamationTriangle } from 'react-icons/fa';
import * as driverLoadService from '../services/driverLoadService';
import Card from './Card';
import Button from './Button';

export default function DraftLoadsManager({ onLoadFinalized, onLoadCanceled }) {
  const [draftLoads, setDraftLoads] = useState([]);
  const [loading, setLoading] = useState(false);
  const [processingLoadId, setProcessingLoadId] = useState(null);

  useEffect(() => {
    fetchDraftLoads();
  }, []);

  const fetchDraftLoads = async () => {
    try {
      setLoading(true);
      const response = await driverLoadService.getDriverLoads();
      // Filter for draft loads
      const drafts = (response.loads || []).filter(load => load.isDraft === true);
      setDraftLoads(drafts);
    } catch (error) {
      console.error('Error fetching draft loads:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFinalize = async (loadId) => {
    if (!window.confirm('⚠️ FINALIZE LOAD\n\nThis will:\n• Deduct stock from inventory\n• Assign orders to driver\n• Change status to Assigned\n\nThis action CANNOT be undone. Continue?')) {
      return;
    }

    try {
      setProcessingLoadId(loadId);
      await driverLoadService.finalizeDriverLoad(loadId);
      alert('✅ Load finalized successfully!\n\nStock deducted and orders assigned.');
      
      // Refresh list
      fetchDraftLoads();
      
      // Notify parent
      if (onLoadFinalized) {
        onLoadFinalized(loadId);
      }
    } catch (error) {
      console.error('Error finalizing load:', error);
      alert('❌ Error: ' + (error.response?.data?.message || error.message));
    } finally {
      setProcessingLoadId(null);
    }
  };

  const handleCancel = async (loadId) => {
    if (!window.confirm('🗑️ CANCEL DRAFT LOAD\n\nThis will delete the draft load.\nNo stock will be deducted, no orders will be assigned.\n\nContinue?')) {
      return;
    }

    try {
      setProcessingLoadId(loadId);
      await driverLoadService.cancelDriverLoad(loadId);
      alert('✅ Draft load canceled successfully.');
      
      // Refresh list
      fetchDraftLoads();
      
      // Notify parent
      if (onLoadCanceled) {
        onLoadCanceled(loadId);
      }
    } catch (error) {
      console.error('Error canceling load:', error);
      alert('❌ Error: ' + (error.response?.data?.message || error.message));
    } finally {
      setProcessingLoadId(null);
    }
  };

  if (loading) {
    return (
      <Card>
        <div className="p-8 text-center text-slate-500">
          Loading draft loads...
        </div>
      </Card>
    );
  }

  if (draftLoads.length === 0) {
    return (
      <Card>
        <div className="p-8 text-center">
          <FaCheckCircle className="mx-auto text-green-500 mb-3" size={48} />
          <p className="text-slate-600 font-medium">No Draft Loads</p>
          <p className="text-slate-400 text-sm mt-1">All loads have been finalized</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Warning Banner */}
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3">
        <FaExclamationTriangle className="text-yellow-600 flex-shrink-0 mt-0.5" size={20} />
        <div>
          <h3 className="font-semibold text-yellow-900">Draft Loads Pending</h3>
          <p className="text-sm text-yellow-700 mt-1">
            These loads are in DRAFT mode. No stock has been deducted yet. 
            Click <strong>Finalize</strong> to commit all changes or <strong>Cancel</strong> to discard.
          </p>
        </div>
      </div>

      {/* Draft Loads List */}
      {draftLoads.map(load => (
        <Card key={load._id}>
          <div className="p-6">
            {/* Header */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-lg font-semibold text-slate-800">{load.loadNumber || 'Draft Load'}</h3>
                  <span className="px-2.5 py-0.5 bg-yellow-100 text-yellow-700 text-xs font-semibold rounded-full">
                    DRAFT
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <FaTruck />
                  <span>{load.driverId?.name || 'Unknown Driver'}</span>
                  <span>•</span>
                  <span>{new Date(load.scheduledDate).toLocaleDateString()}</span>
                </div>
              </div>
            </div>

            {/* Load Details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4 p-4 bg-slate-50 rounded-lg">
              {/* Picklist Items */}
              {load.picklistId && (
                <div>
                  <div className="text-xs text-slate-500 mb-1">From Picklist</div>
                  <div className="font-medium text-slate-700">
                    {load.picklistItems?.length || 0} items
                  </div>
                </div>
              )}

              {/* Counter Sales */}
              {load.counterSaleOrders && load.counterSaleOrders.length > 0 && (
                <div>
                  <div className="text-xs text-slate-500 mb-1">Counter Sales</div>
                  <div className="font-medium text-slate-700">
                    {load.counterSaleOrders.length} orders
                  </div>
                </div>
              )}

              {/* Manual Products */}
              {load.manualProducts && load.manualProducts.length > 0 && (
                <div>
                  <div className="text-xs text-slate-500 mb-1">Manual Products</div>
                  <div className="font-medium text-slate-700">
                    {load.manualProducts.length} items
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={() => handleFinalize(load._id)}
                disabled={processingLoadId === load._id}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
              >
                <FaCheckCircle />
                {processingLoadId === load._id ? 'Finalizing...' : 'Finalize Load'}
              </button>

              <button
                onClick={() => handleCancel(load._id)}
                disabled={processingLoadId === load._id}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-white border-2 border-red-300 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
              >
                <FaTimesCircle />
                {processingLoadId === load._id ? 'Canceling...' : 'Cancel Draft'}
              </button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
