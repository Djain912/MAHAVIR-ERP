/**
 * Shop Credit History Modal
 * Shows detailed credit history, payment timeline, and collection actions for a shop
 */

import React, { useState, useEffect } from 'react';
import { 
  FaTimes, FaStore, FaPhone, FaMapMarkerAlt, FaMoneyBillWave,
  FaCreditCard, FaCheckCircle, FaExclamationCircle, FaClock,
  FaFileInvoiceDollar, FaWhatsapp, FaBan, FaHistory
} from 'react-icons/fa';
import { toast } from 'react-toastify';

const ShopCreditHistoryModal = ({ shop, onClose, onCollect }) => {
  const [activeTab, setActiveTab] = useState('timeline');
  const [creditHistory, setCreditHistory] = useState([]);
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (shop) {
      fetchCreditHistory();
    }
  }, [shop]);

  const fetchCreditHistory = async () => {
    try {
      setLoading(true);
      // TODO: Replace with actual API call
      // const response = await getCreditHistoryByShop(shop.shopId || shop._id);
      
      // Mock data for now
      const mockCredits = [
        {
          id: 1,
          date: new Date('2025-11-20'),
          amount: 1000,
          received: 0,
          outstanding: 1000,
          driverName: 'Ravi Kumar',
          collectionId: 'COL001',
          status: 'Pending',
          daysOld: 1
        },
        {
          id: 2,
          date: new Date('2025-11-18'),
          amount: 800,
          received: 300,
          outstanding: 500,
          driverName: 'Amit Singh',
          collectionId: 'COL002',
          status: 'Partial',
          daysOld: 3
        },
        {
          id: 3,
          date: new Date('2025-11-15'),
          amount: 700,
          received: 700,
          outstanding: 0,
          driverName: 'Ravi Kumar',
          collectionId: 'COL003',
          status: 'Paid',
          daysOld: 6
        }
      ];

      const mockPayments = [
        {
          id: 1,
          date: new Date('2025-11-19'),
          amount: 300,
          mode: 'Cash',
          againstCredit: 'COL002',
          receivedBy: 'Amit Singh'
        },
        {
          id: 2,
          date: new Date('2025-11-16'),
          amount: 700,
          mode: 'Cheque',
          chequeNumber: '123456',
          bankName: 'HDFC Bank',
          againstCredit: 'COL003',
          receivedBy: 'Ravi Kumar'
        }
      ];

      setCreditHistory(mockCredits);
      setPaymentHistory(mockPayments);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching credit history:', error);
      toast.error('Failed to load credit history');
      setLoading(false);
    }
  };

  const getTotalOutstanding = () => {
    return creditHistory.reduce((sum, credit) => sum + credit.outstanding, 0);
  };

  const getTotalReceived = () => {
    return creditHistory.reduce((sum, credit) => sum + credit.received, 0);
  };

  const getTotalCredit = () => {
    return creditHistory.reduce((sum, credit) => sum + credit.amount, 0);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Paid': return 'text-emerald-600 bg-emerald-50';
      case 'Partial': return 'text-slate-600 bg-slate-100';
      case 'Pending': return 'text-rose-600 bg-rose-50';
      default: return 'text-slate-600 bg-slate-50';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Paid': return <FaCheckCircle className="text-emerald-600" />;
      case 'Partial': return <FaClock className="text-slate-600" />;
      case 'Pending': return <FaExclamationCircle className="text-rose-600" />;
      default: return null;
    }
  };

  const getDaysColor = (days) => {
    if (days > 30) return 'text-rose-600 font-bold';
    if (days > 15) return 'text-amber-600 font-semibold';
    if (days > 7) return 'text-amber-500';
    return 'text-emerald-600';
  };

  const handleSendReminder = () => {
    toast.info('WhatsApp reminder feature coming soon!');
  };

  const handleBlockCredit = () => {
    toast.warning('Block credit feature coming soon!');
  };

  const handleGenerateStatement = () => {
    toast.info('Generate statement feature coming soon!');
  };

  if (!shop) return null;

  const totalOutstanding = getTotalOutstanding();
  const firstCreditDays = creditHistory.length > 0 ? Math.max(...creditHistory.map(c => c.daysOld)) : 0;
  const lastPaymentDays = paymentHistory.length > 0 ? 
    Math.floor((new Date() - new Date(paymentHistory[0].date)) / (1000 * 60 * 60 * 24)) : 0;

  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col border border-slate-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-800 to-slate-900 px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4 flex-1">
            <div className="bg-white/20 p-3 rounded-xl">
              <FaStore className="text-3xl text-white" />
            </div>
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-white mb-1">
                {shop.shopName || shop.name}
              </h2>
              <div className="flex items-center gap-4 text-sm text-slate-300">
                <span className="flex items-center gap-1">
                  <FaPhone className="text-xs" />
                  {shop.shopPhone || shop.phone}
                </span>
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  shop.shopType === 'Retailer' 
                    ? 'bg-slate-600 text-white' 
                    : 'bg-slate-500 text-white'
                }`}>
                  {shop.shopType || 'Retailer'}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:text-slate-300 transition-colors p-2"
          >
            <FaTimes className="text-2xl" />
          </button>
        </div>

        {/* Summary Cards */}
        <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-4 shadow-sm border-l-4 border-rose-500">
              <p className="text-xs text-slate-600 mb-1">Total Outstanding</p>
              <p className="text-2xl font-bold text-rose-600">
                ₹{totalOutstanding.toLocaleString()}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 shadow-sm border-l-4 border-emerald-500">
              <p className="text-xs text-slate-600 mb-1">Total Received</p>
              <p className="text-2xl font-bold text-emerald-600">
                ₹{getTotalReceived().toLocaleString()}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 shadow-sm border-l-4 border-slate-500">
              <p className="text-xs text-slate-600 mb-1">First Credit</p>
              <p className="text-2xl font-bold text-slate-700">
                {firstCreditDays} days ago
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 shadow-sm border-l-4 border-amber-500">
              <p className="text-xs text-slate-600 mb-1">Last Payment</p>
              <p className="text-2xl font-bold text-amber-600">
                {lastPaymentDays > 0 ? `${lastPaymentDays} days ago` : 'No payments'}
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-6">
          <button
            onClick={() => setActiveTab('timeline')}
            className={`px-6 py-3 font-semibold transition-colors ${
              activeTab === 'timeline'
                ? 'text-slate-800 border-b-2 border-slate-800'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <FaHistory className="inline mr-2" />
            Credit Timeline
          </button>
          <button
            onClick={() => setActiveTab('payments')}
            className={`px-6 py-3 font-semibold transition-colors ${
              activeTab === 'payments'
                ? 'text-slate-800 border-b-2 border-slate-800'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <FaMoneyBillWave className="inline mr-2" />
            Payment History
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="text-slate-500">Loading credit history...</div>
            </div>
          ) : (
            <>
              {/* Timeline Tab */}
              {activeTab === 'timeline' && (
                <div className="space-y-4">
                  {creditHistory.length === 0 ? (
                    <div className="text-center py-12 text-slate-500">
                      <FaCreditCard className="text-6xl mx-auto mb-4 opacity-30" />
                      <p>No credit history found</p>
                    </div>
                  ) : (
                    creditHistory.map((credit) => (
                      <div
                        key={credit.id}
                        className={`border-l-4 ${
                          credit.status === 'Pending' ? 'border-rose-500' :
                          credit.status === 'Partial' ? 'border-slate-500' :
                          'border-emerald-500'
                        } bg-white rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow`>
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            {getStatusIcon(credit.status)}
                            <div>
                              <p className="font-semibold text-slate-900">
                                {new Date(credit.date).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric'
                                })}
                              </p>
                              <p className="text-xs text-slate-500">
                                {credit.daysOld} days ago • Driver: {credit.driverName}
                              </p>
                            </div>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(credit.status)}`}>
                            {credit.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-4 mb-3">
                          <div>
                            <p className="text-xs text-slate-600">Credit Amount</p>
                            <p className="text-lg font-bold text-slate-900">
                              ₹{credit.amount.toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-600">Received</p>
                            <p className="text-lg font-bold text-emerald-600">
                              ₹{credit.received.toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-600">Outstanding</p>
                            <p className={`text-lg font-bold ${
                              credit.outstanding > 0 ? 'text-rose-600' : 'text-slate-400'
                            }`}>
                              ₹{credit.outstanding.toLocaleString()}
                            </p>
                          </div>
                        </div>

                        {credit.outstanding > 0 && (
                          <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                            <span className={`text-xs ${getDaysColor(credit.daysOld)}`}>
                              <FaClock className="inline mr-1" />
                              {credit.daysOld > 30 ? '⚠️ Overdue' : 
                               credit.daysOld > 15 ? 'Due soon' : 
                               'Recent'}
                            </span>
                            <span className="text-xs text-slate-400">•</span>
                            <span className="text-xs text-slate-600">
                              Collection ID: {credit.collectionId}
                            </span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Payments Tab */}
              {activeTab === 'payments' && (
                <div className="space-y-4">
                  {paymentHistory.length === 0 ? (
                    <div className="text-center py-12 text-slate-500">
                      <FaMoneyBillWave className="text-6xl mx-auto mb-4 opacity-30" />
                      <p>No payment history found</p>
                    </div>
                  ) : (
                    paymentHistory.map((payment) => (
                      <div
                        key={payment.id}
                        className="bg-emerald-50 border-l-4 border-emerald-500 rounded-xl p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <FaCheckCircle className="text-2xl text-emerald-600" />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {new Date(payment.date).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </p>
                              <p className="text-xs text-slate-600">
                                Received by: {payment.receivedBy}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-emerald-600">
                              ₹{payment.amount.toLocaleString()}
                            </p>
                            <span className={`text-xs px-2 py-1 rounded-lg ${
                              payment.mode === 'Cash' ? 'bg-emerald-100 text-emerald-800' :
                              payment.mode === 'Cheque' ? 'bg-slate-100 text-slate-800' :
                              'bg-slate-200 text-slate-800'
                            }`}>
                              {payment.mode}
                            </span>
                          </div>
                        </div>

                        {payment.mode === 'Cheque' && (
                          <div className="bg-white rounded-lg p-3 text-sm">
                            <p className="text-slate-600">
                              <strong>Cheque No:</strong> {payment.chequeNumber} • 
                              <strong> Bank:</strong> {payment.bankName}
                            </p>
                          </div>
                        )}

                        <div className="mt-2 text-xs text-slate-600">
                          Against: {payment.againstCredit}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200">
          <div className="flex flex-wrap gap-3">
            {totalOutstanding > 0 && (
              <button
                onClick={() => onCollect(shop)}
                className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 text-white px-6 py-3 rounded-xl hover:bg-emerald-700 font-semibold transition-colors"
              >
                <FaMoneyBillWave />
                Collect ₹{totalOutstanding.toLocaleString()}
              </button>
            )}
            <button
              onClick={handleSendReminder}
              className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-3 rounded-xl hover:bg-emerald-600 transition-colors"
            >
              <FaWhatsapp />
              Send Reminder
            </button>
            <button
              onClick={handleGenerateStatement}
              className="flex items-center gap-2 bg-slate-700 text-white px-4 py-3 rounded-xl hover:bg-slate-800 transition-colors"
            >
              <FaFileInvoiceDollar />
              Statement
            </button>
            {totalOutstanding > 1000 && (
              <button
                onClick={handleBlockCredit}
                className="flex items-center gap-2 bg-rose-600 text-white px-4 py-3 rounded-xl hover:bg-rose-700 transition-colors"
              >
                <FaBan />
                Block Credit
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShopCreditHistoryModal;
