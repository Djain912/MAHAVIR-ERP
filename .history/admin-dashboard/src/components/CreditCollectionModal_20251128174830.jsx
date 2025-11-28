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
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-modal w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-slate-200 animate-scale-in">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-700 px-6 py-4 flex items-center justify-between sticky top-0">
          <h3 className="text-xl font-bold text-white flex items-center gap-2">
            <FaMoneyBillWave />
            Collect Credit from {shop.shopName || shop.name}
          </h3>
          <button
            onClick={onClose}
            className="text-white hover:text-emerald-200 transition-colors p-2 rounded-xl hover:bg-white/10"
          >
            <FaTimes className="text-xl" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          {/* Outstanding Summary */}
          <div className="bg-rose-50 border-l-4 border-rose-500 rounded-xl p-4 mb-6">
            <div className="flex justify-between items-center">
              <span className="text-slate-700 font-semibold">Total Outstanding:</span>
              <span className="text-3xl font-bold text-rose-600">
                ₹{getTotalOutstanding().toLocaleString()}
              </span>
            </div>
          </div>

          {/* Select Credits */}
          {creditItems.length > 0 && (
            <div className="mb-6">
              <label className="block text-sm font-semibold text-slate-700 mb-3">
                Collecting Against:
              </label>
              <div className="space-y-2 max-h-48 overflow-y-auto bg-slate-50 rounded-xl p-3 border border-slate-200">
                {creditItems.filter(c => c.outstanding > 0).map(credit => (
                  <label
                    key={credit.id}
                    className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 hover:border-emerald-500 cursor-pointer transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={formData.selectedCredits.includes(credit.id)}
                      onChange={() => toggleCredit(credit.id)}
                      className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                    />
                    <div className="flex-1">
                      <div className="flex justify-between items-start">
                        <span className="text-sm text-slate-700">
                          {new Date(credit.date).toLocaleDateString('en-IN')}
                        </span>
                        <span className="text-sm font-bold text-rose-600">
                          ₹{credit.outstanding.toLocaleString()}
                        </span>
                      </div>
                      {credit.received > 0 && (
                        <span className="text-xs text-slate-500">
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
          <div className="mb-6">
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Amount Received <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              value={formData.amount}
              onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
              className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 text-lg font-semibold focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all"
              placeholder="0.00"
              min="0"
              step="0.01"
              required
            />
            <p className="text-xs text-slate-500 mt-1.5">
              Maximum: ₹{getTotalOutstanding().toLocaleString()}
            </p>
          </div>

          {/* Payment Mode */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-slate-700 mb-3">
              Payment Mode <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-3">
              {['Cash', 'Cheque', 'Online'].map(mode => (
                <label
                  key={mode}
                  className={`flex items-center justify-center gap-2 p-4 border-2 rounded-xl cursor-pointer transition-all ${
                    formData.paymentMode === mode
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 hover:border-emerald-300'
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
                  <span className="font-semibold">{mode}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Cheque Details */}
          {formData.paymentMode === 'Cheque' && (
            <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <h4 className="font-semibold text-slate-800 mb-4">Cheque Details</h4>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Cheque Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.chequeNumber}
                    onChange={(e) => setFormData({ ...formData, chequeNumber: e.target.value })}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-slate-500 focus:border-slate-500 transition-all"
                    placeholder="6 digits"
                    maxLength="6"
                    pattern="\d{6}"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Cheque Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.chequeDate}
                    onChange={(e) => setFormData({ ...formData, chequeDate: e.target.value })}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-slate-500 focus:border-slate-500 transition-all"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Bank Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                  className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-slate-500 focus:border-slate-500 transition-all"
                  placeholder="Enter bank name"
                  required
                />
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Notes (Optional)
            </label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-slate-500 focus:border-slate-500 transition-all"
              rows="3"
              placeholder="Any additional notes..."
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border-2 border-slate-200 rounded-xl text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-700 transition-colors shadow-soft hover:shadow-card"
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
