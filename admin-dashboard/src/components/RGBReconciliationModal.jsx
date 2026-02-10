/**
 * RGB Reconciliation Modal
 * Shows RGB items from confirmed picklist with variance analysis
 */

import React from 'react';
import Modal from './Modal';

const RGBReconciliationModal = ({ isOpen, onClose, rgbData }) => {
  if (!rgbData) return null;

  const getVarianceColor = (variance) => {
    const absVariance = Math.abs(variance);
    if (absVariance < 0.01) return 'text-gray-500';
    if (absVariance < 1) return 'text-gray-700';
    return 'text-black';
  };

  const getVarianceIcon = (variance) => {
    const absVariance = Math.abs(variance);
    if (absVariance < 0.01) return '✓';
    if (absVariance < 1) return '!';
    return '✗';
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`RGB Reconciliation - ${rgbData.loadoutNo}`}
      size="large"
    >
      <div className="space-y-6">
        {/* Header Info */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-gray-50 p-4">
          <div>
            <div className="text-xs text-gray-500">Loadout No</div>
            <div className="font-medium">{rgbData.loadoutNo}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Vehicle No</div>
            <div className="font-medium">{rgbData.vehicleNo || '-'}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Sales Man</div>
            <div className="font-medium">{rgbData.salesMan || '-'}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Load Out Date</div>
            <div className="font-medium">
              {new Date(rgbData.loadOutDate).toLocaleDateString('en-IN')}
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-gray-50 p-4">
            <div className="text-sm text-gray-600 font-medium">Total RGB Items</div>
            <div className="text-2xl font-bold text-black">
              {rgbData.summary.totalRGBItems}
            </div>
          </div>
          <div className="bg-gray-100 p-4">
            <div className="text-sm text-gray-600 font-medium">Dispatched</div>
            <div className="text-2xl font-bold text-black">
              {rgbData.summary.totalDispatched.toFixed(2)}
            </div>
          </div>
          <div className="bg-gray-50 p-4">
            <div className="text-sm text-gray-600 font-medium">Sold</div>
            <div className="text-2xl font-bold text-black">
              {rgbData.summary.totalSold.toFixed(2)}
            </div>
          </div>
          <div className="bg-gray-100 p-4">
            <div className="text-sm text-gray-600 font-medium">Returned</div>
            <div className="text-2xl font-bold text-black">
              {rgbData.summary.totalReturned.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Variance Alert */}
        {rgbData.summary.itemsNeedingReconciliation > 0 && (
          <div className="bg-gray-100 border border-gray-300 rounded p-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl text-black font-bold">!</span>
              <div>
                <div className="font-semibold text-black">
                  Variance Detected
                </div>
                <div className="text-sm text-gray-700">
                  {rgbData.summary.itemsNeedingReconciliation} items have variance. 
                  Total Variance: {Math.abs(rgbData.summary.totalVariance).toFixed(2)} units
                </div>
              </div>
            </div>
          </div>
        )}

        {/* RGB Items Table */}
        <div>
          <h3 className="font-semibold mb-3 flex items-center justify-between">
            <span>RGB Items ({rgbData.rgbItems.length})</span>
            <span className="text-sm text-gray-500 font-normal">
              Formula: Variance = Dispatched - Sold - Returned
            </span>
          </h3>
          
          <div className="overflow-x-auto max-h-96 border border-gray-300">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Item Code
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Item Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Category
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                    Dispatched (LO)
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                    Sold
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                    Returned (LI)
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                    Variance
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {rgbData.rgbItems.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="px-4 py-8 text-center text-gray-500">
                      No RGB items found in this picklist
                    </td>
                  </tr>
                ) : (
                  rgbData.rgbItems.map((item, index) => (
                    <tr 
                      key={index} 
                      className={`hover:bg-gray-50 ${
                        item.needsReconciliation ? 'bg-gray-100' : ''
                      }`}
                    >
                      <td className="px-4 py-3 text-sm font-mono">
                        {item.itemCode}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {item.itemName}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {item.category1}
                        {item.category2 && ` - ${item.category2}`}
                      </td>
                      <td className="px-4 py-3 text-sm text-right font-medium">
                        {item.loQty.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-sm text-right font-medium text-black">
                        {item.sellQty.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-sm text-right font-medium text-gray-700">
                        {item.totLoadInQty.toFixed(2)}
                      </td>
                      <td className={`px-4 py-3 text-sm text-right font-bold ${getVarianceColor(item.variance)}`}>
                        {item.variance > 0 ? '+' : ''}{item.variance.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-center text-xl">
                        {getVarianceIcon(item.variance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {rgbData.rgbItems.length > 0 && (
                <tfoot className="bg-gray-50 font-semibold">
                  <tr>
                    <td colSpan="3" className="px-4 py-3 text-sm text-right">
                      Total:
                    </td>
                    <td className="px-4 py-3 text-sm text-right">
                      {rgbData.summary.totalDispatched.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-black">
                      {rgbData.summary.totalSold.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">
                      {rgbData.summary.totalReturned.toFixed(2)}
                    </td>
                    <td className={`px-4 py-3 text-sm text-right ${getVarianceColor(rgbData.summary.totalVariance)}`}>
                      {rgbData.summary.totalVariance > 0 ? '+' : ''}
                      {rgbData.summary.totalVariance.toFixed(2)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Legend */}
        <div className="bg-gray-50 p-4">
          <div className="text-sm font-semibold mb-2">Legend:</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-xl text-gray-500 font-bold">✓</span>
              <span>Perfect match (variance &lt; 0.01)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xl text-gray-700 font-bold">!</span>
              <span>Minor variance (&lt; 1 unit)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xl text-black font-bold">✗</span>
              <span>Major variance (≥ 1 unit)</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t">
          <button
            onClick={onClose}
            className="px-6 py-2 border border-gray-300 rounded hover:bg-gray-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default RGBReconciliationModal;
