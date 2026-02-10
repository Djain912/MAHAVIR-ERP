/**
 * Credit Collection Modal
 * Modal for recording credit collection from shops
 */

import React, { useState } from 'react';
import { FaTimes, FaMoneyBillWave, FaCheckCircle } from 'react-icons/fa';
import { toast } from 'react-toastify';

const CreditCollectionModal = ({ shop, creditItems = [], onClose, onSubmit }) => {
  const [formData, setFormData] = useState({
    amount: '',
    paymentMode: 'Cash',
    chequeNumber: '',
    bankName: '',
    chequeDate: '',
    notes: '',
    selectedCredits: creditItems.filter(c => c.outstanding > 0).map(c => c.id)
  });

  const getTotalOutstanding = () => {
    return creditItems
      .filter(c => formData.selectedCredits.includes(c.id))
      .reduce((sum, c) => sum + c.outstanding, 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const amount = parseFloat(formData.amount);
    
    if (!amount || amount <= 0) {
      toast.error('Please enter a valid amount');
      return;
    }

    if (amount > getTotalOutstanding()) {
      toast.error(`Amount cannot exceed outstanding balance of ₹${getTotalOutstanding()}`);
      return;
    }

    if (formData.paymentMode === 'Cheque') {
      if (!/^\d{6}$/.test(formData.chequeNumber)) {
        toast.error('Cheque number must be exactly 6 digits');
        return;
      }
      if (!formData.bankName) {
        toast.error('Bank name is required for cheque payment');
        return;
      }
      if (!formData.chequeDate) {
        toast.error('Cheque date is required');
        return;
      }
    }

    const collectionData = {
      shopId: shop.shopId || shop._id,
      shopName: shop.shopName || shop.name,
      shopType: shop.shopType,
      shopPhone: shop.shopPhone || shop.phone,
      amount,
      paymentMode: formData.paymentMode,
      selectedCredits: formData.selectedCredits,
      notes: formData.notes,
      ...(formData.paymentMode === 'Cheque' && {
        chequeNumber: formData.chequeNumber,
        bankName: formData.bankName,
        chequeDate: formData.chequeDate
      })
    };

    onSubmit(collectionData);
  };

  const toggleCredit = (creditId) => {
    setFormData(prev => ({
      ...prev,
      selectedCredits: prev.selectedCredits.includes(creditId)
        ? prev.selectedCredits.filter(id => id !== creditId)
        : [...prev.selectedCredits, creditId]
    }));
  };

  if (!shop) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-gray-300 rounded">
        {/* Header */}
        <div className="bg-gray-900 px-4 py-3 flex items-center justify-between sticky top-0">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <FaMoneyBillWave />
            Collect Credit from {shop.shopName || shop.name}
          </h3>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-300 transition-colors p-1"
          >
            <FaTimes />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4">
          {/* Outstanding Summary */}
          <div className="bg-gray-100 border border-gray-300 rounded p-4 mb-4">
            <div className="flex justify-between items-center">
              <span className="text-black font-medium">Total Outstanding:</span>
              <span className="text-xl font-bold text-black">
                ₹{getTotalOutstanding().toLocaleString()}
              </span>
            </div>
          </div>

          {/* Select Credits */}
          {creditItems.length > 0 && (
            <div className="mb-4">
              <label className="block text-sm font-medium text-black mb-2">
                Collecting Against:
              </label>
              <div className="space-y-2 max-h-48 overflow-y-auto bg-gray-50 p-3 border border-gray-300 rounded">
                {creditItems.filter(c => c.outstanding > 0).map(credit => (
                  <label
                    key={credit.id}
                    className="flex items-center gap-3 p-3 bg-white border border-gray-300 hover:border-gray-400 cursor-pointer transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={formData.selectedCredits.includes(credit.id)}
                      onChange={() => toggleCredit(credit.id)}
                      className="w-4 h-4 text-gray-700 border-gray-300 focus:ring-gray-400"
                    />
                    <div className="flex-1">
                      <div className="flex justify-between items-start">
                        <span className="text-sm text-black">
                          {new Date(credit.date).toLocaleDateString('en-IN')}
                        </span>
                        <span className="text-sm font-bold text-black">
                          ₹{credit.outstanding.toLocaleString()}
                        </span>
                      </div>
                      {credit.received > 0 && (
                        <span className="text-xs text-gray-600">
                          (₹{credit.received} already received)
                        </span>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Amount */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-black mb-1">
              Amount Received <span className="text-black">*</span>
            </label>
            <input
              type="number"
              value={formData.amount}
              onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
              className="w-full border border-gray-300 rounded px-3 py-2 text-lg font-semibold focus:outline-none focus:ring-1 focus:ring-gray-400"
              placeholder="0.00"
              min="0"
              step="0.01"
              required
            />
            <p className="text-xs text-gray-600 mt-1">
              Maximum: ₹{getTotalOutstanding().toLocaleString()}
            </p>
          </div>

          {/* Payment Mode */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-black mb-2">
              Payment Mode <span className="text-black">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['Cash', 'Cheque', 'Online'].map(mode => (
                <label
                  key={mode}
                  className={`flex items-center justify-center gap-2 p-3 border cursor-pointer transition-all ${
                    formData.paymentMode === mode
                      ? 'border-gray-900 bg-gray-900 text-white'
                      : 'border-gray-300 hover:border-gray-400 text-black'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMode"
                    value={mode}
                    checked={formData.paymentMode === mode}
                    onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
                    className="sr-only"
                  />
                  <span className="font-medium text-sm">{mode}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Cheque Details */}
          {formData.paymentMode === 'Cheque' && (
            <div className="mb-4 p-4 bg-gray-50 border border-gray-300 rounded">
              <h4 className="font-medium text-black mb-3">Cheque Details</h4>
              
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-sm font-medium text-black mb-1">
                    Cheque Number <span className="text-black">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.chequeNumber}
                    onChange={(e) => setFormData({ ...formData, chequeNumber: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-1 focus:ring-gray-400"
                    placeholder="6 digits"
                    maxLength="6"
                    pattern="\d{6}"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-black mb-1">
                    Cheque Date <span className="text-black">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.chequeDate}
                    onChange={(e) => setFormData({ ...formData, chequeDate: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-1 focus:ring-gray-400"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-black mb-1">
                  Bank Name <span className="text-black">*</span>
                </label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-1 focus:ring-gray-400"
                  placeholder="Enter bank name"
                  required
                />
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-black mb-1">
              Notes (Optional)
            </label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-1 focus:ring-gray-400"
              rows="3"
              placeholder="Any additional notes..."
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded text-black font-medium hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-900 text-white font-medium hover:bg-gray-800 transition-colors"
            >
              <FaCheckCircle />
              Record Collection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreditCollectionModal;
