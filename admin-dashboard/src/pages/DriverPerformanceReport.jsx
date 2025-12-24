import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { toast } from 'react-toastify';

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

  return (
    <div className="min-h-screen bg-gray-100 p-2">
      {/* Header */}
      <div className="bg-black border-2 border-black p-2 mb-0">
        <h1 className="text-center text-sm font-bold uppercase text-white tracking-wider">
          DRIVER PERFORMANCE REPORT
        </h1>
      </div>

      {/* Filters */}
      <div className="bg-white border-x-2 border-black p-2 mb-0">
        <div className="grid grid-cols-6 gap-2">
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">Salesman</label>
            <select
              value={filters.driverId}
              onChange={(e) => handleFilterChange('driverId', e.target.value)}
              className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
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
              className="w-full border border-black px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-rose-400"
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
              className="w-full px-2 py-1 bg-rose-600 border border-black text-[11px] font-bold text-white hover:bg-rose-700 transition-colors"
            >
              Apply
            </button>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-black mb-0.5">&nbsp;</label>
            <button
              onClick={handleClearFilters}
              className="w-full px-2 py-1 bg-white border border-black text-[11px] font-bold text-black hover:bg-gray-100 transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Report Table */}
      <div className="border-2 border-black border-t-0 overflow-hidden">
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
                <tr className="border-b-2 border-black">
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">SR NO</th>
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">LoadOut Date</th>
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">MGR Names</th>
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">Salesmen Name</th>
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">Load QTY</th>
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">Check in</th>
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">Sale</th>
                  <th className="border-r border-black px-2 py-1.5 text-[10px] font-bold text-black text-center">Fill Ra %</th>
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
                      className={`border-b border-gray-300 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-rose-50`}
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
                  <tr className="bg-black border-t-2 border-black">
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
    </div>
  );
};

export default DriverPerformanceReport;
