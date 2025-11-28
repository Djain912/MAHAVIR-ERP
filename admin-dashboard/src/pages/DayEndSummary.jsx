/**
 * Day-End Summary Page
 * Shows all drivers' day-end collections with payment processing options
 */

import React, { useState, useEffect } from 'react';
import { FaCalendarAlt, FaUser, FaMoneyBillWave, FaCheckCircle, FaExclamationTriangle, FaSearch, FaChevronDown, FaChevronUp } from 'react-icons/fa';
import { toast } from 'react-toastify';
import api from '../services/api';

const DayEndSummary = () => {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [summaryData, setSummaryData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [expandedDrivers, setExpandedDrivers] = useState({});

  useEffect(() => {
    fetchDayEndSummary();
  }, [selectedDate]);

  const fetchDayEndSummary = async () => {
    try {
      setLoading(true);
      const response = await api.get('/cash-collections/day-end/summary', {
        params: { date: selectedDate }
      });

      if (response.data.success) {
        setSummaryData(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching day-end summary:', error);
      toast.error('Failed to load day-end summary');
    } finally {
      setLoading(false);
    }
  };

  const toggleDriverExpand = (driverId) => {
    setExpandedDrivers(prev => ({
      ...prev,
      [driverId]: !prev[driverId]
    }));
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Payment Processed':
        return 'text-emerald-600 bg-emerald-50';
      case 'Verified - Awaiting Payment Processing':
        return 'text-slate-600 bg-slate-100';
      case 'Partially Verified':
        return 'text-amber-600 bg-amber-50';
      default:
        return 'text-slate-600 bg-slate-50';
    }
  };

  const getVarianceColor = (variance) => {
    if (variance === 0) return 'text-emerald-600';
    if (variance > 0) return 'text-slate-600';
    return 'text-rose-600';
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  };

  if (loading && !summaryData) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-800"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-800">Day-End Summary</h1>
          <p className="text-slate-600 mt-1">Review and process driver collections</p>
        </div>

        {/* Date Selector */}
        <div className="flex items-center gap-2">
          <FaCalendarAlt className="text-slate-400" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-transparent"
          />
          <button
            onClick={fetchDayEndSummary}
            className="px-4 py-2 bg-slate-800 text-white rounded-xl hover:bg-slate-700 transition-colors flex items-center gap-2"
          >
            <FaSearch />
            <span>Load</span>
          </button>
        </div>
      </div>

      {/* Overall Summary Card */}
      {summaryData && (
        <div className="bg-gradient-to-r from-slate-800 to-slate-900 text-white rounded-xl p-6 shadow-lg">
          <h2 className="text-xl font-bold mb-4">
            Overall Summary - {new Date(summaryData.summary.date).toLocaleDateString('en-IN', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-slate-300 text-sm">Total Drivers</p>
              <p className="text-2xl font-bold">{summaryData.summary.totalDrivers}</p>
            </div>
            <div>
              <p className="text-slate-300 text-sm">Total Collections</p>
              <p className="text-2xl font-bold">{summaryData.summary.totalCollections}</p>
            </div>
            <div>
              <p className="text-slate-300 text-sm">Total Collected</p>
              <p className="text-2xl font-bold">{formatCurrency(summaryData.summary.totalCollected)}</p>
            </div>
            <div>
              <p className="text-slate-300 text-sm">Variance</p>
              <p className={`text-2xl font-bold ${getVarianceColor(summaryData.summary.totalVariance)}`}>
                {summaryData.summary.totalVariance >= 0 ? '+' : ''}{formatCurrency(summaryData.summary.totalVariance)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 pt-4 border-t border-slate-600">
            <div>
              <p className="text-slate-300 text-sm">Cash</p>
              <p className="text-lg font-semibold">{formatCurrency(summaryData.summary.totalCash)}</p>
            </div>
            <div>
              <p className="text-slate-300 text-sm">Cheques</p>
              <p className="text-lg font-semibold">{formatCurrency(summaryData.summary.totalCheque)}</p>
            </div>
            <div>
              <p className="text-slate-300 text-sm">Online</p>
              <p className="text-lg font-semibold">{formatCurrency(summaryData.summary.totalOnline)}</p>
            </div>
            <div>
              <p className="text-slate-300 text-sm">Credit</p>
              <p className="text-lg font-semibold">{formatCurrency(summaryData.summary.totalCredit)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Driver-wise Summary */}
      {summaryData && summaryData.drivers.length > 0 ? (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-slate-800">Driver Collections</h2>
          {summaryData.drivers.map((driver) => (
            <div key={driver.driverId} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {/* Driver Header */}
              <div 
                className="p-4 cursor-pointer hover:bg-slate-50 transition-colors"
                onClick={() => toggleDriverExpand(driver.driverId)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="bg-slate-800 text-white w-12 h-12 rounded-full flex items-center justify-center">
                      <FaUser size={20} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">{driver.driverName}</h3>
                      <p className="text-sm text-slate-600">{driver.driverPhone}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm text-slate-600">Total Collected</p>
                      <p className="text-xl font-bold text-slate-800">{formatCurrency(driver.totalCollected)}</p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(driver.status)}`}>
                      {driver.status}
                    </span>
                    {expandedDrivers[driver.driverId] ? (
                      <FaChevronUp className="text-slate-400" />
                    ) : (
                      <FaChevronDown className="text-slate-400" />
                    )}
                  </div>
                </div>
              </div>

              {/* Expanded Details */}
              {expandedDrivers[driver.driverId] && (
                <div className="border-t border-slate-200 bg-slate-50 p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div>
                      <p className="text-sm text-slate-600">Cash</p>
                      <p className="text-lg font-semibold text-slate-800">{formatCurrency(driver.totalCash)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Cheques</p>
                      <p className="text-lg font-semibold text-slate-800">{formatCurrency(driver.totalCheque)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Online</p>
                      <p className="text-lg font-semibold text-slate-800">{formatCurrency(driver.totalOnline)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Credit Given</p>
                      <p className="text-lg font-semibold text-slate-800">{formatCurrency(driver.totalCredit)}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
                    <div>
                      <p className="text-sm text-slate-600">Expected Total</p>
                      <p className="text-lg font-semibold text-slate-800">{formatCurrency(driver.expectedTotal)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Variance</p>
                      <p className={`text-lg font-semibold ${getVarianceColor(driver.variance)}`}>
                        {driver.variance >= 0 ? '+' : ''}{formatCurrency(driver.variance)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Collections</p>
                      <p className="text-lg font-semibold text-slate-800">{driver.collections.length}</p>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-4 border-t border-slate-200">
                    <button className="flex-1 px-4 py-2 bg-slate-800 text-white rounded-xl hover:bg-slate-700 transition-colors flex items-center justify-center gap-2">
                      <FaMoneyBillWave />
                      <span>Process Payment</span>
                    </button>
                    <button className="px-4 py-2 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors">
                      View Details
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-slate-50 rounded-xl">
          <FaExclamationTriangle className="mx-auto text-slate-400 text-5xl mb-4" />
          <p className="text-slate-600 text-lg">No collections found for this date</p>
          <p className="text-slate-500 text-sm mt-2">Try selecting a different date</p>
        </div>
      )}
    </div>
  );
};

export default DayEndSummary;
