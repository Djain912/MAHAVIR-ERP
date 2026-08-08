import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { toast } from 'react-toastify';
import { FaTimes, FaBoxOpen, FaChevronDown, FaChevronUp } from 'react-icons/fa';

const DriverPerformanceReport = () => {
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [managers, setManagers] = useState([]);
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    driverId: '',
    managerId: ''
  });
  
  // Picklist detail modal state
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [picklistDetail, setPicklistDetail] = useState(null);
  const [expandedCategories, setExpandedCategories] = useState({});
  const reportRequestRef = useRef(0);

  useEffect(() => {
    fetchDropdownData();
    fetchReport();
  }, []);

  const fetchDropdownData = async () => {
    try {
      const [driversRes, managersRes] = await Promise.all([
        api.get('/driver-performance/drivers'),
        api.get('/driver-performance/managers')
      ]);

      if (driversRes.data.success) {
        setDrivers(driversRes.data.data);
      }
      if (managersRes.data.success) {
        setManagers(managersRes.data.data);
      }
    } catch (error) {
      console.error('Error fetching dropdown data:', error);
    }
  };

  const fetchReport = async (filtersToUse = filters) => {
    const requestId = ++reportRequestRef.current;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      
      if (filtersToUse.startDate) params.append('startDate', filtersToUse.startDate);
      if (filtersToUse.endDate) params.append('endDate', filtersToUse.endDate);
      if (filtersToUse.driverId) params.append('driverId', filtersToUse.driverId);
      if (filtersToUse.managerId) params.append('managerId', filtersToUse.managerId);

      const response = await api.get(`/driver-performance/report?${params}`);
      if (requestId !== reportRequestRef.current) return;
      
      if (response.data.success) {
        setReportData(response.data.data);
      }
    } catch (error) {
      if (requestId !== reportRequestRef.current) return;
      console.error('Error fetching report:', error);
      toast.error('Failed to load performance report');
    } finally {
      if (requestId === reportRequestRef.current) {
        setLoading(false);
      }
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters({ ...filters, [key]: value });
  };

  const handleApplyFilters = () => {
    fetchReport();
  };

  const handleClearFilters = () => {
    const cleared = { startDate: '', endDate: '', driverId: '', managerId: '' };
    setFilters(cleared);
    fetchReport(cleared);
  };

  // Fetch picklist details when row is clicked
  const handleRowClick = async (pickListId) => {
    try {
      setDetailLoading(true);
      setShowDetailModal(true);
      setExpandedCategories({});
      
      const response = await api.get(`/driver-performance/picklist/${encodeURIComponent(pickListId)}`);
      
      if (response.data.success) {
        setPicklistDetail(response.data.data);
        // Expand all categories by default
        const expanded = {};
        response.data.data.categories.forEach(cat => {
          expanded[cat.category] = true;
        });
        setExpandedCategories(expanded);
      } else {
        toast.error('Failed to load picklist details');
        setShowDetailModal(false);
      }
    } catch (error) {
      console.error('Error fetching picklist details:', error);
      toast.error('Failed to load picklist details');
      setShowDetailModal(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleCategory = (category) => {
    setExpandedCategories(prev => ({
      ...prev,
      [category]: !prev[category]
    }));
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2
    }).format(amount);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-2">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 rounded-lg p-2 mb-0">
        <h1 className="text-center text-sm font-bold text-slate-800 tracking-wider">
          <span className="text-indigo-600 mr-1.5">■</span>Driver Performance Report
        </h1>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2 mb-0">
        <div className="grid grid-cols-6 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Salesman</label>
            <select
              value={filters.driverId}
              onChange={(e) => handleFilterChange('driverId', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">All Salesmen</option>
              {drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Manager</label>
            <select
              value={filters.managerId}
              onChange={(e) => handleFilterChange('managerId', e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="">All Managers</option>
              {managers.map(manager => (
                <option key={manager._id} value={manager._id}>
                  {manager.shopName || manager.companyName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">&nbsp;</label>
            <button
              onClick={handleApplyFilters}
              className="w-full px-2 py-1 bg-indigo-600 border border-indigo-600 rounded-lg shadow-sm text-[11px] font-bold text-white hover:bg-indigo-700 transition-colors"
            >
              Apply
            </button>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">&nbsp;</label>
            <button
              onClick={handleClearFilters}
              className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800 hover:bg-slate-100 transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-6 text-center bg-white">
            <div className="animate-spin rounded-full h-10 w-10 border-b-4 border-indigo-600 mx-auto"></div>
            <p className="mt-3 text-slate-600 text-[11px] font-bold">Loading performance report...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              {/* Header */}
              <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                <tr className="border-b-2 border-slate-200">
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">SR NO</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">LoadOut Date</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">MGR Names</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Salesmen Name</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Load QTY</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Check in</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Sale</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">Fill Ra %</th>
                  <th className="border-r border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">SALE VALUE</th>
                  <th className="px-2 py-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center">CS ITEM</th>
                </tr>
              </thead>

              {/* Body */}
              <tbody>
                {reportData?.performance?.length === 0 ? (
                  <tr className="bg-white">
                    <td colSpan="10" className="px-2 py-6 text-center text-slate-600 text-[11px] font-medium">
                      No performance data found
                    </td>
                  </tr>
                ) : (
                  reportData?.performance?.map((row, index) => (
                    <tr 
                      key={index} 
                      className={`border-b border-slate-200 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'} hover:bg-indigo-50/40 cursor-pointer transition-colors`}
                      onClick={() => handleRowClick(row.pickListId)}
                      title="Click to view item details"
                    >
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] text-center font-medium">{index + 1}</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] text-center">
                        {new Date(row.loadoutDate).toLocaleDateString('en-GB')}
                      </td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] font-medium">{row.managerName}</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] font-medium">{row.salesmanName}</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] text-right font-medium">{row.loadQty}</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] text-right font-medium">{row.checkIn}</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] text-right font-medium">{row.sale}</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] text-center font-bold">{row.fillRate}%</td>
                      <td className="border-r border-slate-200 px-2 py-1 text-[10px] text-right font-bold">{parseFloat(row.saleValue).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-2 py-1 text-[10px] text-right font-medium">{row.csItem || '0.00'}</td>
                    </tr>
                  ))
                )}
              </tbody>

              {/* Total Row */}
              {reportData?.summary && reportData?.performance?.length > 0 && (
                <tfoot>
                  <tr className="bg-indigo-600 border-t-2 border-slate-200">
                    <td colSpan="2" className="border-r border-indigo-500 px-2 py-1.5 text-[10px] font-bold text-white text-center">Total</td>
                    <td colSpan="2" className="border-r border-indigo-500 px-2 py-1.5 text-[10px] font-bold text-white text-center">Total</td>
                    <td className="border-r border-indigo-500 px-2 py-1.5 text-[10px] text-right font-bold text-white">{reportData.summary.totalLoadQty}</td>
                    <td className="border-r border-indigo-500 px-2 py-1.5 text-[10px] text-right font-bold text-white">{reportData.summary.totalCheckIn}</td>
                    <td className="border-r border-indigo-500 px-2 py-1.5 text-[10px] text-right font-bold text-white">{reportData.summary.totalSale}</td>
                    <td className="border-r border-indigo-500 px-2 py-1.5 text-[10px] text-center font-bold text-indigo-200">{reportData.summary.avgFillRate}%</td>
                    <td className="border-r border-indigo-500 px-2 py-1.5 text-[10px] text-right font-bold text-indigo-200 text-sm">
                      {parseFloat(reportData.summary.totalSaleValue).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-white text-[10px]">{reportData.summary.totalCsItem || '0.00'}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* Picklist Detail Modal */}
      {showDetailModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-indigo-600 text-white p-3 flex items-center justify-between rounded-t-lg">
              <div className="flex items-center gap-3">
                <FaBoxOpen className="text-indigo-200" />
                <div>
                  <h2 className="text-sm font-bold">Picklist Details</h2>
                  {picklistDetail && (
                    <p className="text-[10px] text-indigo-200">
                      {picklistDetail.picklistId} | {picklistDetail.salesmanName} | {new Date(picklistDetail.loadoutDate).toLocaleDateString('en-GB')}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setShowDetailModal(false)}
                className="p-1.5 hover:bg-indigo-700 rounded transition-colors"
              >
                <FaTimes />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-auto p-3">
              {detailLoading ? (
                <div className="flex items-center justify-center py-10">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-4 border-indigo-600"></div>
                  <p className="ml-3 text-slate-600 text-sm">Loading picklist details...</p>
                </div>
              ) : picklistDetail ? (
                <>
                  {/* Summary Cards */}
                  <div className="grid grid-cols-6 gap-2 mb-3">
                    <div className="bg-blue-50 border border-blue-300 rounded p-2 text-center">
                      <div className="text-[10px] text-blue-700 font-bold">Categories</div>
                      <div className="text-lg font-bold text-blue-800">{picklistDetail.summary.totalCategories}</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-center">
                      <div className="text-[10px] text-slate-600 font-bold">Total Items</div>
                      <div className="text-lg font-bold text-slate-800">{picklistDetail.summary.totalItems}</div>
                    </div>
                    <div className="bg-amber-50 border border-amber-300 rounded p-2 text-center">
                      <div className="text-[10px] text-amber-700 font-bold">Load Qty</div>
                      <div className="text-lg font-bold text-amber-800">{picklistDetail.summary.totalLoadQty.toFixed(2)}</div>
                    </div>
                    <div className="bg-green-50 border border-green-300 rounded p-2 text-center">
                      <div className="text-[10px] text-green-700 font-bold">Sell Qty</div>
                      <div className="text-lg font-bold text-green-800">{picklistDetail.summary.totalSellQty.toFixed(2)}</div>
                    </div>
                    <div className="bg-rose-50 border border-rose-300 rounded p-2 text-center">
                      <div className="text-[10px] text-rose-700 font-bold">Return Qty</div>
                      <div className="text-lg font-bold text-rose-800">{picklistDetail.summary.totalReturnQty.toFixed(2)}</div>
                    </div>
                    <div className="bg-purple-50 border border-purple-300 rounded p-2 text-center">
                      <div className="text-[10px] text-purple-700 font-bold">Fill Rate</div>
                      <div className="text-lg font-bold text-purple-800">{picklistDetail.summary.fillRate}%</div>
                    </div>
                  </div>

                  {/* Category-wise Breakdown */}
                  <div className="space-y-2">
                    {picklistDetail.categories.map((category) => (
                      <div key={category.category} className="border border-slate-200 rounded-lg overflow-hidden">
                        {/* Category Header */}
                        <div 
                          className="bg-slate-50 px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-slate-100 transition-colors"
                          onClick={() => toggleCategory(category.category)}
                        >
                          <div className="flex items-center gap-3">
                            {expandedCategories[category.category] ? <FaChevronUp className="text-slate-500 text-xs" /> : <FaChevronDown className="text-slate-500 text-xs" />}
                            <span className="font-bold text-[11px] text-slate-800">{category.category}</span>
                            <span className="text-[10px] text-slate-500">({category.items.length} items)</span>
                          </div>
                          <div className="flex gap-4 text-[10px]">
                            <span className="text-amber-700">Load: <b>{category.totalLoad.toFixed(2)}</b></span>
                            <span className="text-green-700">Sell: <b>{category.totalSell.toFixed(2)}</b></span>
                            <span className="text-rose-700">Return: <b>{category.totalReturn.toFixed(2)}</b></span>
                            <span className="text-purple-700">Value: <b>{formatCurrency(category.totalValue)}</b></span>
                          </div>
                        </div>

                        {/* Category Items Table */}
                        {expandedCategories[category.category] && (
                          <table className="w-full">
                            <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                              <tr className="border-t border-slate-200">
                                <th className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">Item Code</th>
                                <th className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-left">Item Name</th>
                                <th className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">MRP</th>
                                <th className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Load</th>
                                <th className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Sell</th>
                                <th className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Return</th>
                                <th className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-right">Value</th>
                              </tr>
                            </thead>
                            <tbody>
                              {category.items.map((item, idx) => (
                                <tr key={idx} className={`border-t border-slate-100 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'} hover:bg-indigo-50/40`}>
                                  <td className="px-2 py-1 text-[10px] text-slate-600">{item.itemCode}</td>
                                  <td className="px-2 py-1 text-[10px] font-medium">{item.itemName}</td>
                                  <td className="px-2 py-1 text-[10px] text-right">₹{item.mrp.toFixed(2)}</td>
                                  <td className="px-2 py-1 text-[10px] text-right font-medium text-amber-700">{item.loadQty}</td>
                                  <td className="px-2 py-1 text-[10px] text-right font-medium text-green-700">{item.sellQty}</td>
                                  <td className="px-2 py-1 text-[10px] text-right font-medium text-rose-700">{item.returnQty}</td>
                                  <td className="px-2 py-1 text-[10px] text-right font-bold">{formatCurrency(item.value)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-center py-10 text-slate-500">
                  No picklist data available
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-slate-200 p-3 bg-slate-50 rounded-b-lg flex justify-between items-center">
              {picklistDetail && (
                <div className="text-[11px] text-slate-600">
                  <span className="font-bold">Route:</span> {picklistDetail.route} | 
                  <span className="font-bold ml-2">Vehicle:</span> {picklistDetail.vehicleNo} |
                  <span className="font-bold ml-2">Total Value:</span> {formatCurrency(picklistDetail.summary.totalValue)}
                </div>
              )}
              <button
                onClick={() => setShowDetailModal(false)}
                className="px-4 py-1.5 bg-indigo-600 text-white text-[11px] font-bold rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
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

export default DriverPerformanceReport;
