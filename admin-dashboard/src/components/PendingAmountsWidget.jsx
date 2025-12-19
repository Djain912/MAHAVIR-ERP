/**
 * Pending Amounts Widget
 * Displays overall pending amounts with color coding
 */

import React from 'react';
import { AlertCircle, Clock, CreditCard, DollarSign, Package } from 'lucide-react';

const PendingAmountsWidget = ({ pendingAmounts }) => {
  if (!pendingAmounts) {
    return null;
  }

  const {
    pendingCash = 0,
    pendingCheques = 0,
    pendingCredits = 0,
    pendingBounces = 0,
    pendingRGB = 0,
    overallPending = 0
  } = pendingAmounts;

  const hasPendingAmounts = overallPending > 0;

  const pendingItems = [
    {
      label: 'Pending Cash',
      amount: pendingCash,
      icon: DollarSign,
      color: pendingCash > 0 ? 'text-yellow-600' : 'text-green-600',
      bgColor: pendingCash > 0 ? 'bg-yellow-50' : 'bg-green-50'
    },
    {
      label: 'Pending Cheques',
      amount: pendingCheques,
      icon: CreditCard,
      color: pendingCheques > 0 ? 'text-blue-600' : 'text-green-600',
      bgColor: pendingCheques > 0 ? 'bg-blue-50' : 'bg-green-50'
    },
    {
      label: 'Pending Credits',
      amount: pendingCredits,
      icon: Clock,
      color: pendingCredits > 0 ? 'text-orange-600' : 'text-green-600',
      bgColor: pendingCredits > 0 ? 'bg-orange-50' : 'bg-green-50'
    },
    {
      label: 'Pending Bounces',
      amount: pendingBounces,
      icon: AlertCircle,
      color: pendingBounces > 0 ? 'text-red-600' : 'text-green-600',
      bgColor: pendingBounces > 0 ? 'bg-red-50' : 'bg-green-50'
    },
    {
      label: 'Pending RGB',
      amount: pendingRGB,
      icon: Package,
      color: pendingRGB > 0 ? 'text-purple-600' : 'text-green-600',
      bgColor: pendingRGB > 0 ? 'bg-purple-50' : 'bg-green-50'
    }
  ];

  return (
    <div className="bg-white rounded-sm shadow-sm border border-gray-300 p-4 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-gray-800 uppercase tracking-tight">Pending Amounts Summary</h2>
        {hasPendingAmounts && (
          <span className="px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded-sm text-xs font-bold uppercase tracking-wider">
            Action Required
          </span>
        )}
      </div>

      {/* Overall Pending */}
      <div className={`mb-4 p-3 rounded-sm border ${hasPendingAmounts ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className={hasPendingAmounts ? 'text-red-600' : 'text-green-600'} size={20} />
            <span className="text-base font-bold text-gray-700 uppercase">Overall Pending</span>
          </div>
          <span className={`text-xl font-bold ${hasPendingAmounts ? 'text-red-600' : 'text-green-600'}`}>
            ₹{overallPending.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* Individual Pending Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
        {pendingItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className={`p-3 rounded-sm ${item.bgColor} border border-gray-200 transition-all hover:shadow-sm`}
            >
              <div className="flex items-center space-x-2 mb-1">
                <Icon className={item.color} size={16} />
                <span className="text-xs font-bold text-gray-700 uppercase">{item.label}</span>
              </div>
              <div className={`text-lg font-bold ${item.color}`}>
                ₹{item.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Status Message */}
      <div className="mt-4 p-2 bg-gray-50 border border-gray-200 rounded-sm">
        <p className="text-xs text-gray-600">
          {hasPendingAmounts ? (
            <>
              <span className="font-bold text-red-600 uppercase">⚠️ Attention:</span> There are pending amounts that require reconciliation.
              Please review and resolve these items.
            </>
          ) : (
            <>
              <span className="font-bold text-green-600 uppercase">✓ All Clear:</span> No pending amounts. All collections are fully reconciled.
            </>
          )}
        </p>
      </div>
    </div>
  );
};

export default PendingAmountsWidget;
