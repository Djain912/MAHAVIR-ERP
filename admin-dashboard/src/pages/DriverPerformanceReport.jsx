import React, { useState, useEffect } from 'react';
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

  const fetchReport = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      if (filters.driverId) params.append('driverId', filters.driverId);
      if (filters.managerId) params.append('managerId', filters.managerId);

      const response = await api.get(`/driver-performance/report?${params}`);
      
      if (response.data.success) {
        setReportData(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching report:', error);
      toast.error('Failed to load performance report');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters({ ...filters, [key]: value });
  };

  const handleApplyFilters = () => {
    fetchReport();
  };

  const handleClearFilters = () => {
    setFilters({ startDate: '', endDate: '', driverId: '', managerId: '' });
    setTimeout(fetchReport, 100);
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
    <div className="min-h-screen bg-gray-100 p-2">
      {/* Header */}
      <div className="bg-gray-900 border border-gray-200 rounded-lg p-2 mb-0">
        <h1 className="text-center text-sm font-bold uppercase text-white tracking-wider">
          DRIVER PERFORMANCE REPORT
        </h1>
      </div>

      {/* Filters */}
      <div className="bg-white border-x border-gray-200 p-2 mb-0">
        <div className="grid grid-cols-6 gap-2">
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Salesman</label>
            <select
              value={filters.driverId}
              onChange={(e) => handleFilterChange('driverId', e.target.value)}
              className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
            >
              <option value="">All Salesmen</option>
              {drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Manager</label>
            <select
              value={filters.managerId}
              onChange={(e) => handleFilterChange('managerId', e.target.value)}
              className="w-full border border-gray-300 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-gray-400"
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
            <label className="block text-[10px] font-bold text-black mb-0.5">&nbsp;</label>
            <button
              onClick={handleApplyFilters}
              className="w-full px-2 py-1 bg-rose-600 border border-gray-300 rounded text-[11px] font-bold text-white hover:bg-rose-700 transition-colors"
            >
              Apply
            </button>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">&nbsp;</label>
            <button
              onClick={handleClearFilters}
              className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-[11px] font-bold text-black hover:bg-gray-100 transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Report Table */}
      <div className="border border-gray-200 rounded-lg border-t-0 overflow-hidden">
        {loading ? (
          <div className="p-6 text-center bg-white">
            <div className="animate-spin rounded-full h-10 w-10 border-b-4 border-rose-600 mx-auto"></div>
            <p className="mt-3 text-gray-600 text-[11px] font-bold">Loading performance report...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              {/* Header */}
              <thead className="bg-gray-200">
                <tr className="border-b-2 border-gray-200">
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">SR NO</th>
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">LoadOut Date</th>
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">MGR Names</th>
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">Salesmen Name</th>
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">Load QTY</th>
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">Check in</th>
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">Sale</th>
                  <th className="border-r border-gray-200 px-2 py-1.5 text-[10px] font-bold text-black text-center">Fill Ra %</th>
                  <th className="px-2 py-1.5 text-[10px] font-bold text-black text-center">SALE VALUE</th>
                </tr>
              </thead>

              {/* Body */}
              <tbody>
                {reportData?.performance?.length === 0 ? (
                  <tr className="bg-white">
                    <td colSpan="9" className="px-2 py-6 text-center text-gray-600 text-[11px] font-medium">
                      No performance data found
                    </td>
                  </tr>
                ) : (
                  reportData?.performance?.map((row, index) => (
                    <tr 
                      key={index} 
                      className={`border-b border-gray-300 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-rose-100 cursor-pointer transition-colors`}
                      onClick={() => handleRowClick(row.pickListId)}
                      title="Click to view item details"
                    >
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] text-center font-medium">{index + 1}</td>
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] text-center">
                        {new Date(row.loadoutDate).toLocaleDateString('en-GB')}
                      </td>
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] font-medium">{row.managerName}</td>
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] font-medium">{row.salesmanName}</td>
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] text-right font-medium">{row.loadQty}</td>
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] text-right font-medium">{row.checkIn}</td>
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] text-right font-medium">{row.sale}</td>
                      <td className="border-r border-gray-300 px-2 py-1 text-[10px] text-center font-bold">{row.fillRate}%</td>
                      <td className="px-2 py-1 text-[10px] text-right font-bold">{parseFloat(row.saleValue).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))
                )}
              </tbody>

              {/* Total Row */}
              {reportData?.summary && reportData?.performance?.length > 0 && (
                <tfoot>
                  <tr className="bg-gray-900 border-t-2 border-gray-200">
                    <td colSpan="2" className="border-r border-gray-600 px-2 py-1.5 text-[10px] font-bold text-white text-center">Total</td>
                    <td colSpan="2" className="border-r border-gray-600 px-2 py-1.5 text-[10px] font-bold text-white text-center">Total</td>
                    <td className="border-r border-gray-600 px-2 py-1.5 text-[10px] text-right font-bold text-white">{reportData.summary.totalLoadQty}</td>
                    <td className="border-r border-gray-600 px-2 py-1.5 text-[10px] text-right font-bold text-white">{reportData.summary.totalCheckIn}</td>
                    <td className="border-r border-gray-600 px-2 py-1.5 text-[10px] text-right font-bold text-white">{reportData.summary.totalSale}</td>
                    <td className="border-r border-gray-600 px-2 py-1.5 text-[10px] text-center font-bold text-rose-400">{reportData.summary.avgFillRate}%</td>
                    <td className="px-2 py-1.5 text-right font-bold text-rose-400 text-sm">
                      {parseFloat(reportData.summary.totalSaleValue).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </td>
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
            <div className="bg-gray-900 text-white p-3 flex items-center justify-between rounded-t-lg">
              <div className="flex items-center gap-3">
                <FaBoxOpen className="text-rose-400" />
                <div>
                  <h2 className="text-sm font-bold">PICKLIST DETAILS</h2>
                  {picklistDetail && (
                    <p className="text-[10px] text-gray-300">
                      {picklistDetail.picklistId} | {picklistDetail.salesmanName} | {new Date(picklistDetail.loadoutDate).toLocaleDateString('en-GB')}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setShowDetailModal(false)}
                className="p-1.5 hover:bg-gray-700 rounded transition-colors"
              >
                <FaTimes />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-auto p-3">
              {detailLoading ? (
                <div className="flex items-center justify-center py-10">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-4 border-rose-600"></div>
                  <p className="ml-3 text-gray-600 text-sm">Loading picklist details...</p>
                </div>
              ) : picklistDetail ? (
                <>
                  {/* Summary Cards */}
                  <div className="grid grid-cols-6 gap-2 mb-3">
                    <div className="bg-blue-50 border border-blue-300 rounded p-2 text-center">
                      <div className="text-[10px] text-blue-700 font-bold">Categories</div>
                      <div className="text-lg font-bold text-blue-800">{picklistDetail.summary.totalCategories}</div>
                    </div>
                    <div className="bg-gray-100 border border-gray-300 rounded p-2 text-center">
                      <div className="text-[10px] text-gray-600 font-bold">Total Items</div>
                      <div className="text-lg font-bold text-gray-800">{picklistDetail.summary.totalItems}</div>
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
                      <div key={category.category} className="border border-gray-300 rounded overflow-hidden">
                        {/* Category Header */}
                        <div 
                          className="bg-gray-100 px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-gray-200 transition-colors"
                          onClick={() => toggleCategory(category.category)}
                        >
                          <div className="flex items-center gap-3">
                            {expandedCategories[category.category] ? <FaChevronUp className="text-gray-500 text-xs" /> : <FaChevronDown className="text-gray-500 text-xs" />}
                            <span className="font-bold text-[11px] text-black">{category.category}</span>
                            <span className="text-[10px] text-gray-500">({category.items.length} items)</span>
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
                            <thead className="bg-gray-50">
                              <tr className="border-t border-gray-200">
                                <th className="px-2 py-1 text-[9px] font-bold text-gray-600 text-left">Item Code</th>
                                <th className="px-2 py-1 text-[9px] font-bold text-gray-600 text-left">Item Name</th>
                                <th className="px-2 py-1 text-[9px] font-bold text-gray-600 text-right">MRP</th>
                                <th className="px-2 py-1 text-[9px] font-bold text-gray-600 text-right">Load</th>
                                <th className="px-2 py-1 text-[9px] font-bold text-gray-600 text-right">Sell</th>
                                <th className="px-2 py-1 text-[9px] font-bold text-gray-600 text-right">Return</th>
                                <th className="px-2 py-1 text-[9px] font-bold text-gray-600 text-right">Value</th>
                              </tr>
                            </thead>
                            <tbody>
                              {category.items.map((item, idx) => (
                                <tr key={idx} className={`border-t border-gray-100 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                  <td className="px-2 py-1 text-[10px] text-gray-600">{item.itemCode}</td>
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
                <div className="text-center py-10 text-gray-500">
                  No picklist data available
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 p-3 bg-gray-50 rounded-b-lg flex justify-between items-center">
              {picklistDetail && (
                <div className="text-[11px] text-gray-600">
                  <span className="font-bold">Route:</span> {picklistDetail.route} | 
                  <span className="font-bold ml-2">Vehicle:</span> {picklistDetail.vehicleNo} |
                  <span className="font-bold ml-2">Total Value:</span> {formatCurrency(picklistDetail.summary.totalValue)}
                </div>
              )}
              <button
                onClick={() => setShowDetailModal(false)}
                className="px-4 py-1.5 bg-gray-900 text-white text-[11px] font-bold rounded hover:bg-gray-800 transition-colors"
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
