import React, { useState, useEffect, useMemo } from 'react';
import { getAllPickLists, getPickListById, getRGBTracking, getRGBItemsForReconciliation } from '../services/pickListExtractedService';

const RGBReconciliation = () => {
  const [pickLists, setPickLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPickList, setSelectedPickList] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [rgbTracking, setRgbTracking] = useState(null);
  const [loadingRGB, setLoadingRGB] = useState(false);

  useEffect(() => {
    fetchPickLists();
  }, []);

  const fetchPickLists = async () => {
    try {
      setLoading(true);
      // Fetch ONLY approved pick lists with RGB items
      const response = await getRGBItemsForReconciliation({ status: 'approved' });
      const pickListsArray = Array.isArray(response) ? response : response.data || [];
      
      // Filter to only include pick lists with RGB items
      const rgbFilteredPickLists = pickListsArray.filter(pl => {
        const rgbItems = pl.items?.filter(item => item.isRgb === true) || [];
        return rgbItems.length > 0;
      });
      
      // Sort by most recent first
      const sorted = rgbFilteredPickLists.sort((a, b) => 
        new Date(b.loadOutDate || b.createdAt) - new Date(a.loadOutDate || a.createdAt)
      );
      setPickLists(sorted);
    } catch (error) {
      console.error('Error fetching pick lists:', error);
      // Fallback to all approved pick lists if RGB endpoint fails
      try {
        const response = await getAllPickLists({ approvalStatus: 'approved' });
        const pickListsArray = response.data || response;
        const rgbFilteredPickLists = pickListsArray.filter(pl => {
          const rgbItems = pl.items?.filter(item => item.isRgb === true) || [];
          return rgbItems.length > 0;
        });
        const sorted = rgbFilteredPickLists.sort((a, b) => 
          new Date(b.createdAt) - new Date(a.createdAt)
        );
        setPickLists(sorted);
      } catch (fallbackError) {
        console.error('Fallback error:', fallbackError);
        alert('Failed to load RGB pick lists');
      }
    } finally {
      setLoading(false);
    }
  };
  
  // Get only RGB items from selected pick list
  const rgbItemsOnly = useMemo(() => {
    if (!selectedPickList?.items) return [];
    return selectedPickList.items.filter(item => item.isRgb === true);
  }, [selectedPickList]);

  // Calculate RGB-specific stats
  const stats = useMemo(() => {
    let totalRgbItems = 0;
    let totalRgbLoQty = 0;
    let totalRgbSellQty = 0;
    let totalRgbLiQty = 0;

    pickLists.forEach(pl => {
      const rgbItems = pl.items?.filter(item => item.isRgb === true) || [];
      totalRgbItems += rgbItems.length;
      rgbItems.forEach(item => {
        totalRgbLoQty += item.loQty || 0;
        totalRgbSellQty += item.sellQty || 0;
        totalRgbLiQty += item.liQty || 0;
      });
    });

    return {
      totalPickLists: pickLists.length,
      totalRgbItems,
      totalRgbLoQty,
      totalRgbSellQty,
      totalRgbLiQty
    };
  }, [pickLists]);
  
  // Count RGB items in a pick list
  const getRgbItemCount = (pickList) => {
    return pickList.items?.filter(item => item.isRgb === true).length || 0;
  };

  // Get total RGB LO Qty for a pick list
  const getRgbTotalQty = (pickList) => {
    return pickList.items
      ?.filter(item => item.isRgb === true)
      .reduce((sum, item) => sum + (item.loQty || 0), 0) || 0;
  };

  const handleViewDetails = async (pickList) => {
    setSelectedPickList(pickList);
    setShowDetails(true);
    setRgbTracking(null);
    
    // Fetch RGB tracking data for this pick list
    try {
      setLoadingRGB(true);
      const response = await getRGBTracking({ pickListId: pickList._id });
      if (response.data && response.data.length > 0) {
        setRgbTracking(response.data[0]); // Get the first (most recent) RGB tracking record
      }
    } catch (error) {
      console.error('Error fetching RGB tracking:', error);
    } finally {
      setLoadingRGB(false);
    }
  };

  const getStatusBadge = (pickList) => {
    if (pickList.approvalStatus === 'approved') {
      return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">Approved</span>;
    }
    if (pickList.stockReduced) {
      return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-800">Stock Reduced</span>;
    }
    if (pickList.rgbProcessed) {
      return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-purple-100 text-purple-800">RGB Processed</span>;
    }
    return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">Pending</span>;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto"></div>
          <p className="mt-4 text-slate-600">Loading RGB reconciliation data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-xl shadow-md p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                <span className="text-purple-600">🔮</span> RGB Reconciliation
              </h1>
              <p className="text-slate-600 mt-2">
                Track <span className="text-purple-600 font-semibold">RGB (Returnable Glass Bottles)</span> from approved pick lists only
              </p>
            </div>
            <button
              onClick={fetchPickLists}
              className="px-4 py-2 bg-purple-600 text-white rounded-xl hover:bg-purple-700 transition-colors flex items-center gap-2"
            >
              🔄 Refresh
            </button>
          </div>

          {/* RGB Stats Summary */}
          <div className="grid grid-cols-5 gap-4 mt-6">
            <div className="bg-purple-50 rounded-xl p-4 border border-purple-200">
              <p className="text-sm text-purple-600 font-semibold">Pick Lists with RGB</p>
              <p className="text-2xl font-bold text-purple-800">{stats.totalPickLists}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
              <p className="text-sm text-slate-600 font-semibold">Total RGB Items</p>
              <p className="text-2xl font-bold text-slate-800">{stats.totalRgbItems}</p>
            </div>
            <div className="bg-sky-50 rounded-xl p-4 border border-sky-200">
              <p className="text-sm text-sky-600 font-semibold">Total RGB LO Qty</p>
              <p className="text-2xl font-bold text-sky-800">{stats.totalRgbLoQty}</p>
            </div>
            <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-200">
              <p className="text-sm text-emerald-600 font-semibold">Total RGB Sell Qty</p>
              <p className="text-2xl font-bold text-emerald-800">{stats.totalRgbSellQty}</p>
            </div>
            <div className="bg-amber-50 rounded-xl p-4 border border-amber-200">
              <p className="text-sm text-amber-600 font-semibold">Total RGB LI Qty</p>
              <p className="text-2xl font-bold text-amber-800">{stats.totalRgbLiQty}</p>
            </div>
          </div>
        </div>

        {/* Pick Lists Table - Shows only pick lists with RGB items */}
        <div className="bg-white rounded-xl shadow-md overflow-hidden">
          <div className="p-4 bg-purple-50 border-b border-purple-200">
            <h2 className="font-semibold text-purple-800">📦 Approved Pick Lists with RGB Items</h2>
            <p className="text-sm text-purple-600">Only showing pick lists that have RGB products and are approved</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                    Pick List #
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                    Vehicle
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                    RGB Items
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                    RGB Total Qty
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {pickLists.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-8 text-center">
                      <div className="text-slate-500">
                        <span className="text-4xl">🔮</span>
                        <p className="mt-2 font-semibold">No RGB items found</p>
                        <p className="text-sm">Approved pick lists with RGB products will appear here</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pickLists.map((pickList) => (
                    <tr key={pickList._id} className="hover:bg-purple-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-800">
                          {pickList.pickListNumber}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-800">{pickList.vehicleNumber}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-purple-600">
                          {getRgbItemCount(pickList)}
                          <span className="text-slate-400 font-normal ml-1">
                            / {pickList.items?.length || 0} total
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-purple-600">{getRgbTotalQty(pickList)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(pickList)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-800">
                          {new Date(pickList.loadOutDate || pickList.createdAt).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => handleViewDetails(pickList)}
                          className="px-3 py-1 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-xs"
                        >
                          View RGB Items
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Details Modal - Shows ONLY RGB items */}
      {showDetails && selectedPickList && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-purple-200 bg-purple-50">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-purple-800 flex items-center gap-2">
                  <span>🔮</span> RGB Items: {selectedPickList.pickListNumber}
                </h2>
                <button
                  onClick={() => setShowDetails(false)}
                  className="text-slate-400 hover:text-slate-600 text-2xl"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="p-6">
              {/* Basic Info */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <p className="text-sm text-slate-600">Vehicle Number</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedPickList.vehicleNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Driver</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedPickList.salesMan || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Load Out Date</p>
                  <p className="text-lg font-semibold text-slate-800">
                    {new Date(selectedPickList.loadOutDate).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Total Items</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedPickList.items?.length || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Total Quantity</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedPickList.totalLoQty || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Expected Collection</p>
                  <p className="text-lg font-semibold text-emerald-600">₹{selectedPickList.totalCollectionAmt?.toLocaleString() || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">RGB Crates Loaded</p>
                  <p className="text-lg font-semibold text-slate-700">{selectedPickList.rgbCratesLoaded || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Load Out Type</p>
                  <p className="text-lg font-semibold text-slate-800">{selectedPickList.loadOutType || 'N/A'}</p>
                </div>
              </div>

              {/* Stock Reduction Status */}
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-slate-800 mb-2">Stock Reduction</h3>
                <div className="bg-slate-50 rounded-xl p-4">
                  {selectedPickList.stockReduced ? (
                    <div>
                      <p className="text-emerald-600 font-semibold">✅ Stock Reduced</p>
                      <p className="text-sm text-slate-600">
                        Reduced at: {new Date(selectedPickList.stockReducedAt).toLocaleString()}
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-amber-600 font-semibold">⚠️ Stock Not Yet Reduced</p>
                      {selectedPickList.stockReductionError && (
                        <p className="text-sm text-rose-600 mt-1">
                          Error: {selectedPickList.stockReductionError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* RGB Tracking Section */}
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-slate-800 mb-2">RGB (Returnable Glass Bottles) Tracking</h3>
                {loadingRGB ? (
                  <div className="bg-slate-50 rounded-xl p-4">
                    <p className="text-slate-600">Loading RGB data...</p>
                  </div>
                ) : rgbTracking ? (
                  <div className="bg-slate-50 rounded-xl p-4 space-y-4 border border-slate-200">
                    {/* RGB Status */}
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-slate-600">Status</p>
                        <span className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${
                          rgbTracking.status === 'verified' ? 'bg-emerald-100 text-emerald-800' :
                          rgbTracking.status === 'submitted' ? 'bg-slate-100 text-slate-800' :
                          rgbTracking.status === 'settled' ? 'bg-slate-100 text-slate-800' :
                          rgbTracking.status === 'disputed' ? 'bg-rose-100 text-rose-800' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {rgbTracking.status.toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm text-slate-600">Submitted</p>
                        <p className="text-sm font-semibold text-slate-800">
                          {rgbTracking.submittedAt ? new Date(rgbTracking.submittedAt).toLocaleString() : 'Not yet'}
                        </p>
                      </div>
                    </div>

                    {/* RGB Crates Info */}
                    <div className="grid grid-cols-3 gap-4">
                      <div className="bg-white rounded-xl p-3 border border-slate-200">
                        <p className="text-xs text-slate-600">Loaded Crates</p>
                        <p className="text-2xl font-bold text-slate-700">{rgbTracking.totalLoadedCrates}</p>
                      </div>
                      <div className="bg-white rounded-xl p-3 border border-slate-200">
                        <p className="text-xs text-slate-600">Sold Crates</p>
                        <p className="text-2xl font-bold text-emerald-600">{rgbTracking.totalSoldCrates}</p>
                      </div>
                      <div className="bg-white rounded-xl p-3 border border-slate-200">
                        <p className="text-xs text-slate-600">Returned Full</p>
                        <p className="text-2xl font-bold text-purple-600">{rgbTracking.returnedFullCrates}</p>
                      </div>
                    </div>

                    {/* Empty Bottles Reconciliation */}
                    <div className="bg-white rounded-xl p-4 border border-slate-200">
                      <h4 className="font-semibold mb-3 text-slate-800">Empty Bottles Reconciliation</h4>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-slate-600">Expected Empty Crates</p>
                          <p className="text-xl font-bold text-slate-800">{rgbTracking.expectedEmptyCrates}</p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-600">Returned Empty Crates</p>
                          <p className="text-xl font-bold text-emerald-600">{rgbTracking.returnedEmptyCrates}</p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-600">Missing Empty Crates</p>
                          <p className="text-xl font-bold text-rose-600">{rgbTracking.missingEmptyCrates}</p>
                        </div>
                        <div>
                          <p className="text-sm text-slate-600">Penalty Amount</p>
                          <p className="text-xl font-bold text-rose-600">₹{rgbTracking.penaltyAmount}</p>
                          <p className="text-xs text-slate-500">@ ₹{rgbTracking.emptyBottleValue} per crate</p>
                        </div>
                      </div>
                    </div>

                    {/* Notes if any */}
                    {rgbTracking.notes && (
                      <div className="bg-amber-50 rounded-xl p-3 border border-amber-200">
                        <p className="text-sm text-slate-600">Notes</p>
                        <p className="text-sm text-slate-800">{rgbTracking.notes}</p>
                      </div>
                    )}

                    {/* Dispute Info if any */}
                    {rgbTracking.status === 'disputed' && rgbTracking.disputeReason && (
                      <div className="bg-rose-50 rounded-xl p-3 border border-rose-200">
                        <p className="text-sm font-semibold text-rose-800">⚠️ Dispute Reason</p>
                        <p className="text-sm text-slate-800">{rgbTracking.disputeReason}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-50 rounded-xl p-4">
                    <p className="text-slate-600">ℹ️ No RGB tracking data yet. Driver needs to submit collection details.</p>
                  </div>
                )}
              </div>

              {/* Items List */}
              <div>
                <h3 className="text-lg font-semibold text-slate-800 mb-2">Items ({selectedPickList.items?.length || 0})</h3>
                <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-xl">
                  <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-slate-600 uppercase">Item Code</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-slate-600 uppercase">Item Name</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-slate-600 uppercase">LO Qty</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-slate-600 uppercase">Sell Qty</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                      {selectedPickList.items?.map((item, index) => (
                        <tr key={index} className="hover:bg-slate-50">
                          <td className="px-4 py-2 text-sm text-slate-800">{item.itemCode}</td>
                          <td className="px-4 py-2 text-sm text-slate-800">{item.itemName}</td>
                          <td className="px-4 py-2 text-sm text-slate-800">{item.loQty}</td>
                          <td className="px-4 py-2 text-sm text-slate-800">{item.sellQty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowDetails(false)}
                className="px-6 py-2 bg-slate-800 text-white rounded-xl hover:bg-slate-900"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RGBReconciliation;
