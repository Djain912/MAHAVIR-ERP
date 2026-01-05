/**
 * Attendance Management Page
 * Mark daily attendance and view employee-wise attendance summary
 */

import React, { useState, useEffect } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Select from '../components/Select';
import Loading from '../components/Loading';
import * as attendanceService from '../services/attendanceService';
import * as driverService from '../services/driverService';
import { FaCalendarAlt, FaUser, FaChartBar, FaCheckCircle, FaTimesCircle, FaCalendarCheck } from 'react-icons/fa';

const AttendanceMarking = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [employees, setEmployees] = useState([]);
  const [attendanceData, setAttendanceData] = useState({}); // Format: { employeeId: { shift1: {...}, shift2: {...} } }
  const [markedAttendance, setMarkedAttendance] = useState([]);
  const [summary, setSummary] = useState(null);
  
  // New state for tabs and employee-wise view
  const [activeTab, setActiveTab] = useState('daily'); // 'daily' or 'employee'
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [employeeAttendance, setEmployeeAttendance] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [loadingEmployee, setLoadingEmployee] = useState(false);

  useEffect(() => {
    loadEmployees();
  }, []);

  useEffect(() => {
    if (selectedDate) {
      loadDailyAttendance();
    }
  }, [selectedDate]);

  const loadEmployees = async () => {
    try {
      const data = await driverService.getAllDrivers();
      console.log('=== EMPLOYEES DEBUG ===');
      console.log('Raw response:', data);
      console.log('Is array?', Array.isArray(data));
      console.log('Count:', data?.length);
      console.log('=====================');
      
      const filteredEmployees = Array.isArray(data) ? data.filter(d => d.active) : [];
      console.log('Filtered active employees:', filteredEmployees.length);
      setEmployees(filteredEmployees);
    } catch (error) {
      console.error('Error loading employees:', error);
      alert('Failed to load employees');
      setEmployees([]);
    }
  };

  const loadDailyAttendance = async () => {
    try {
      setLoading(true);
      const data = await attendanceService.getDailyAttendance(selectedDate);
      
      setMarkedAttendance(data.marked || []);
      setSummary(data.summary || null);
      
      // Initialize attendance data with shift support
      const initialData = {};
      employees.forEach(emp => {
        const empAttendance = data.attendanceByEmployee?.find(a => a.employee._id === emp._id);
        const shift1Data = empAttendance?.shifts?.find(s => s.shift === 'Shift-1');
        const shift2Data = empAttendance?.shifts?.find(s => s.shift === 'Shift-2');
        
        initialData[emp._id] = {
          shift1: {
            status: shift1Data?.status || 'Present',
            remarks: shift1Data?.remarks || '',
            _id: shift1Data?._id
          },
          shift2: {
            status: shift2Data?.status || 'Present',
            remarks: shift2Data?.remarks || '',
            _id: shift2Data?._id
          }
        };
      });
      
      setAttendanceData(initialData);
    } catch (error) {
      console.error('Error loading attendance:', error);
    } finally {
      setLoading(false);
    }
  };

  // Load employee-wise attendance
  const loadEmployeeAttendance = async (employeeId) => {
    if (!employeeId) return;
    try {
      setLoadingEmployee(true);
      const startDate = new Date(selectedYear, selectedMonth - 1, 1).toISOString().split('T')[0];
      const endDate = new Date(selectedYear, selectedMonth, 0).toISOString().split('T')[0];
      
      const data = await attendanceService.getEmployeeAttendance(employeeId, startDate, endDate);
      setEmployeeAttendance(data);
    } catch (error) {
      console.error('Error loading employee attendance:', error);
      alert('Failed to load employee attendance');
    } finally {
      setLoadingEmployee(false);
    }
  };

  // Load monthly report
  const loadMonthlyReport = async () => {
    try {
      setLoading(true);
      const data = await attendanceService.getMonthlyReport(selectedMonth, selectedYear);
      setMonthlyReport(data);
    } catch (error) {
      console.error('Error loading monthly report:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'employee' && selectedEmployee) {
      loadEmployeeAttendance(selectedEmployee);
    }
  }, [selectedEmployee, selectedMonth, selectedYear]);

  useEffect(() => {
    if (activeTab === 'monthly') {
      loadMonthlyReport();
    }
  }, [activeTab, selectedMonth, selectedYear]);

  // Get days in month
  const getDaysInMonth = (year, month) => {
    return new Date(year, month, 0).getDate();
  };

  // Generate calendar days for employee view
  const generateCalendarDays = () => {
    const days = [];
    const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
    
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayOfWeek = new Date(selectedYear, selectedMonth - 1, day).getDay();
      const isSunday = dayOfWeek === 0;
      
      // Find attendance for this day
      const dayAttendance = employeeAttendance?.attendance?.filter(a => {
        const attDate = new Date(a.date).toISOString().split('T')[0];
        return attDate === dateStr;
      }) || [];
      
      days.push({
        day,
        dateStr,
        dayOfWeek,
        isSunday,
        shift1: dayAttendance.find(a => a.shift === 'Shift-1'),
        shift2: dayAttendance.find(a => a.shift === 'Shift-2')
      });
    }
    return days;
  };

  const handleStatusChange = (employeeId, shiftType, status) => {
    setAttendanceData(prev => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        [shiftType]: { ...prev[employeeId]?.[shiftType], status }
      }
    }));
  };

  const handleRemarksChange = (employeeId, shiftType, remarks) => {
    setAttendanceData(prev => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        [shiftType]: { ...prev[employeeId]?.[shiftType], remarks }
      }
    }));
  };

  const handleBulkMarkAll = (status) => {
    const updated = {};
    employees.forEach(emp => {
      updated[emp._id] = {
        shift1: { status, remarks: '' },
        shift2: { status, remarks: '' }
      };
    });
    setAttendanceData(updated);
  };

  const handleSaveAttendance = async () => {
    try {
      setSaving(true);
      
      const attendanceRecords = [];
      
      employees.forEach(emp => {
        const empData = attendanceData[emp._id];
        
        // Add Shift-1 record
        attendanceRecords.push({
          employeeId: emp._id,
          status: empData?.shift1?.status || 'Present',
          remarks: empData?.shift1?.remarks || '',
          shift: 'Shift-1'
        });
        
        // Add Shift-2 record
        attendanceRecords.push({
          employeeId: emp._id,
          status: empData?.shift2?.status || 'Present',
          remarks: empData?.shift2?.remarks || '',
          shift: 'Shift-2'
        });
      });

      await attendanceService.bulkMarkAttendance(selectedDate, attendanceRecords);
      
      alert('Attendance marked successfully!');
      loadDailyAttendance();
    } catch (error) {
      console.error('Error saving attendance:', error);
      alert('Failed to save attendance: ' + (error.message || 'Unknown error'));
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Present': return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Absent': return 'bg-rose-100 text-rose-800 border-rose-300';
      case 'Half-Day': return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Leave': return 'bg-gray-100 text-gray-800 border-gray-300';
      case 'Holiday': return 'bg-purple-100 text-purple-800 border-purple-300';
      default: return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  if (loading && activeTab === 'daily') return <Loading />;

  return (
    <div className="min-h-screen bg-white p-4">
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">📅</span>
          ATTENDANCE MANAGEMENT
        </h1>
        
        {/* Tab Navigation */}
        <div className="flex items-center gap-2">
          <div className="flex bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setActiveTab('daily')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${
                activeTab === 'daily'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-gray-600 hover:bg-gray-200'
              }`}
            >
              <FaCalendarAlt /> Daily Marking
            </button>
            <button
              onClick={() => setActiveTab('employee')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${
                activeTab === 'employee'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-gray-600 hover:bg-gray-200'
              }`}
            >
              <FaUser /> Employee Wise
            </button>
            <button
              onClick={() => setActiveTab('monthly')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${
                activeTab === 'monthly'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-gray-600 hover:bg-gray-200'
              }`}
            >
              <FaChartBar /> Monthly Report
            </button>
          </div>
        </div>
      </div>

      {/* Daily Marking Tab */}
      {activeTab === 'daily' && (
        <>
          <div className="flex items-center gap-2 mb-4">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              max={new Date().toISOString().split('T')[0]}
            />
            <div className="text-xs text-gray-600 bg-blue-50 px-3 py-1 rounded border border-blue-200">{new Date(selectedDate).toLocaleDateString('en-IN')}</div>
          </div>

      {/* Summary */}
      {summary && (
        <div className="grid grid-cols-4 md:grid-cols-8 gap-3 mb-4">
          <div className="bg-blue-50 border border-blue-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-blue-900">{summary.total}</div>
            <div className="text-xs text-blue-700 font-bold">Total</div>
          </div>
          <div className="bg-gray-50 border border-gray-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-gray-900">{summary.markedEmployees}</div>
            <div className="text-xs text-gray-700 font-bold">Marked</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-emerald-900">{summary.present}</div>
            <div className="text-xs text-emerald-700 font-bold">Present</div>
          </div>
          <div className="bg-rose-50 border border-rose-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-rose-900">{summary.absent}</div>
            <div className="text-xs text-rose-700 font-bold">Absent</div>
          </div>
          <div className="bg-amber-50 border border-amber-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-amber-900">{summary.halfDay}</div>
            <div className="text-xs text-amber-700 font-bold">Half Day</div>
          </div>
          <div className="bg-gray-50 border border-gray-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-gray-900">{summary.leave}</div>
            <div className="text-xs text-gray-700 font-bold">Leave</div>
          </div>
          <div className="bg-blue-50 border border-blue-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-blue-900">{summary.shift1}</div>
            <div className="text-xs text-blue-700 font-bold">Shift-1</div>
          </div>
          <div className="bg-amber-50 border border-amber-300 rounded p-3 text-center">
            <div className="text-xl font-bold text-amber-900">{summary.shift2}</div>
            <div className="text-xs text-amber-700 font-bold">Shift-2</div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="flex gap-2 mb-3">
        <Button onClick={() => handleBulkMarkAll('Present')} className="px-3 py-1.5 bg-emerald-600 text-white rounded text-xs font-bold hover:bg-emerald-700 border border-emerald-700">
          Mark All Present
        </Button>
        <Button onClick={() => handleBulkMarkAll('Absent')} className="px-3 py-1.5 bg-rose-600 text-white rounded text-xs font-bold hover:bg-rose-700 border border-rose-700">
          Mark All Absent
        </Button>
        <Button onClick={() => handleBulkMarkAll('Holiday')} className="px-3 py-1.5 bg-gray-600 text-white rounded text-xs font-bold hover:bg-gray-700 border border-gray-700">
          Mark All Holiday
        </Button>
      </div>

      {/* Attendance Table */}
      <div className="border border-gray-300 rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-blue-50 border-b border-gray-300">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase" rowSpan="2">#</th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase" rowSpan="2">Employee</th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase" rowSpan="2">Phone</th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase" rowSpan="2">Role</th>
                <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase" colSpan="3">Shift-1 (Morning)</th>
                <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase" colSpan="3">Shift-2 (Evening)</th>
              </tr>
              <tr>
                <th className="px-2 py-2 text-center text-xs font-bold text-blue-700 bg-blue-50">Status</th>
                <th className="px-2 py-2 text-center text-xs font-bold text-blue-700 bg-blue-50">Remarks</th>
                <th className="px-2 py-2 text-center text-xs font-bold text-emerald-700 bg-emerald-50">Status</th>
                <th className="px-2 py-2 text-center text-xs font-bold text-emerald-700 bg-emerald-50">Remarks</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {employees.map((employee, index) => {
                const empData = attendanceData[employee._id] || {};
                return (
                  <tr key={employee._id} className="hover:bg-blue-50 transition-colors">
                    <td className="px-3 py-2 text-xs">{index + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-xs text-gray-900">{employee.name}</div>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">{employee.phone}</td>
                    <td className="px-3 py-2 text-xs">
                      <span className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-800 border border-gray-300">
                        {employee.role}
                      </span>
                    </td>
                    
                    {/* Shift-1 Status */}
                    <td className="px-2 py-2 bg-blue-50 border-l border-blue-200">
                      <select
                        value={empData.shift1?.status || 'Present'}
                        onChange={(e) => handleStatusChange(employee._id, 'shift1', e.target.value)}
                        className={`px-2 py-1 text-xs rounded w-full ${getStatusColor(empData.shift1?.status || 'Present')}`}
                      >
                        <option value="Present">Present</option>
                        <option value="Absent">Absent</option>
                        <option value="Half-Day">Half Day</option>
                        <option value="Leave">Leave</option>
                        <option value="Holiday">Holiday</option>
                      </select>
                    </td>
                    
                    {/* Shift-1 Remarks */}
                    <td className="px-2 py-2 bg-blue-50 border-r border-blue-200">
                      <input
                        type="text"
                        value={empData.shift1?.remarks || ''}
                        onChange={(e) => handleRemarksChange(employee._id, 'shift1', e.target.value)}
                        placeholder="Remarks..."
                        className="px-2 py-1 text-xs border border-gray-300 rounded w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </td>
                    
                    {/* Shift-2 Status */}
                    <td className="px-2 py-2 bg-emerald-50 border-l border-emerald-200">
                      <select
                        value={empData.shift2?.status || 'Present'}
                        onChange={(e) => handleStatusChange(employee._id, 'shift2', e.target.value)}
                        className={`px-2 py-1 text-xs rounded w-full ${getStatusColor(empData.shift2?.status || 'Present')}`}
                      >
                        <option value="Present">Present</option>
                        <option value="Absent">Absent</option>
                        <option value="Half-Day">Half Day</option>
                        <option value="Leave">Leave</option>
                        <option value="Holiday">Holiday</option>
                      </select>
                    </td>
                    
                    {/* Shift-2 Remarks */}
                    <td className="px-2 py-2 bg-emerald-50 border-r border-emerald-200">
                      <input
                        type="text"
                        value={empData.shift2?.remarks || ''}
                        onChange={(e) => handleRemarksChange(employee._id, 'shift2', e.target.value)}
                        placeholder="Remarks..."
                        className="px-2 py-1 text-xs border rounded w-full"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-3 py-3 bg-gray-50 border-t border-gray-300 flex justify-end">
          <button
            onClick={handleSaveAttendance}
            disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            {saving ? 'Saving...' : 'Save Attendance'}
          </button>
        </div>
      </div>
        </>
      )}

      {/* Employee Wise Tab */}
      {activeTab === 'employee' && (
        <div className="space-y-4">
          {/* Employee Selection */}
          <div className="flex items-center gap-4 bg-gray-50 p-4 rounded-lg border border-gray-200">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-700">Employee:</label>
              <select
                value={selectedEmployee || ''}
                onChange={(e) => setSelectedEmployee(e.target.value)}
                className="border border-gray-400 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 min-w-[200px]"
              >
                <option value="">Select Employee</option>
                {employees.map(emp => (
                  <option key={emp._id} value={emp._id}>{emp.name} - {emp.role}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-700">Month:</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="border border-gray-400 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {[...Array(12)].map((_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {new Date(2024, i, 1).toLocaleString('en-IN', { month: 'long' })}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-700">Year:</label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="border border-gray-400 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {[2024, 2025, 2026].map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>
          </div>

          {loadingEmployee && <Loading />}

          {!loadingEmployee && selectedEmployee && employeeAttendance && (
            <>
              {/* Employee Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <div className="bg-blue-50 border border-blue-300 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-blue-900">{employeeAttendance.summary?.workingDays || 0}</div>
                  <div className="text-xs text-blue-700 font-bold">Working Days</div>
                </div>
                <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-emerald-900">{employeeAttendance.summary?.present || 0}</div>
                  <div className="text-xs text-emerald-700 font-bold">Present</div>
                </div>
                <div className="bg-rose-50 border border-rose-300 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-rose-900">{employeeAttendance.summary?.absent || 0}</div>
                  <div className="text-xs text-rose-700 font-bold">Absent</div>
                </div>
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-amber-900">{employeeAttendance.summary?.halfDay || 0}</div>
                  <div className="text-xs text-amber-700 font-bold">Half Day</div>
                </div>
                <div className="bg-gray-50 border border-gray-300 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-gray-900">{employeeAttendance.summary?.leave || 0}</div>
                  <div className="text-xs text-gray-700 font-bold">Leave</div>
                </div>
                <div className="bg-purple-50 border border-purple-300 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-purple-900">{employeeAttendance.summary?.holiday || 0}</div>
                  <div className="text-xs text-purple-700 font-bold">Holidays</div>
                </div>
              </div>

              {/* Attendance Calendar Grid */}
              <div className="border border-gray-300 rounded-lg overflow-hidden">
                <div className="bg-blue-50 border-b border-gray-300 px-4 py-2">
                  <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                    <FaCalendarAlt className="text-blue-600" />
                    {new Date(selectedYear, selectedMonth - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' })} - Daily Attendance
                  </h3>
                </div>
                <div className="p-4">
                  <div className="grid grid-cols-7 gap-2 mb-2">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                      <div key={day} className="text-center text-xs font-bold text-gray-600 py-1">{day}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {/* Empty cells for days before the 1st */}
                    {[...Array(new Date(selectedYear, selectedMonth - 1, 1).getDay())].map((_, i) => (
                      <div key={`empty-${i}`} className="h-16"></div>
                    ))}
                    {/* Calendar days */}
                    {generateCalendarDays().map(day => (
                      <div 
                        key={day.day} 
                        className={`h-16 border rounded-lg p-1 text-center ${
                          day.isSunday ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'
                        }`}
                      >
                        <div className={`text-xs font-bold mb-1 ${day.isSunday ? 'text-red-600' : 'text-gray-700'}`}>
                          {day.day}
                        </div>
                        <div className="space-y-0.5">
                          {day.shift1 && (
                            <div className={`text-[9px] px-1 rounded ${getStatusColor(day.shift1.status)}`}>
                              S1: {day.shift1.status.substring(0, 3)}
                            </div>
                          )}
                          {day.shift2 && (
                            <div className={`text-[9px] px-1 rounded ${getStatusColor(day.shift2.status)}`}>
                              S2: {day.shift2.status.substring(0, 3)}
                            </div>
                          )}
                          {!day.shift1 && !day.shift2 && (
                            <div className="text-[9px] text-gray-400">-</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Detailed Attendance List */}
              <div className="border border-gray-300 rounded-lg overflow-hidden">
                <div className="bg-gray-50 border-b border-gray-300 px-4 py-2">
                  <h3 className="text-sm font-bold text-gray-800">Detailed Attendance Records</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-blue-50 border-b border-gray-300">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Date</th>
                        <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Day</th>
                        <th className="px-3 py-2 text-center text-xs font-bold text-gray-700">Shift</th>
                        <th className="px-3 py-2 text-center text-xs font-bold text-gray-700">Status</th>
                        <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {employeeAttendance.attendance?.length > 0 ? (
                        employeeAttendance.attendance.map((record, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="px-3 py-2 text-xs">
                              {new Date(record.date).toLocaleDateString('en-IN')}
                            </td>
                            <td className="px-3 py-2 text-xs">
                              {new Date(record.date).toLocaleDateString('en-IN', { weekday: 'long' })}
                            </td>
                            <td className="px-3 py-2 text-center text-xs">
                              <span className="px-2 py-1 bg-gray-100 rounded">{record.shift || 'Shift-1'}</span>
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span className={`px-2 py-1 text-xs rounded ${getStatusColor(record.status)}`}>
                                {record.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-xs text-gray-600">{record.remarks || '-'}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="5" className="px-3 py-8 text-center text-gray-500">
                            No attendance records found for this period
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {!selectedEmployee && (
            <div className="text-center py-12 bg-gray-50 rounded-lg border border-gray-200">
              <FaUser className="text-4xl text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600">Select an employee to view their attendance details</p>
            </div>
          )}
        </div>
      )}

      {/* Monthly Report Tab */}
      {activeTab === 'monthly' && (
        <div className="space-y-4">
          {/* Month/Year Selection */}
          <div className="flex items-center gap-4 bg-gray-50 p-4 rounded-lg border border-gray-200">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-700">Month:</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="border border-gray-400 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {[...Array(12)].map((_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {new Date(2024, i, 1).toLocaleString('en-IN', { month: 'long' })}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-700">Year:</label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="border border-gray-400 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {[2024, 2025, 2026].map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>
            <div className="text-sm font-bold text-blue-600">
              {new Date(selectedYear, selectedMonth - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' })}
            </div>
          </div>

          {loading && <Loading />}

          {!loading && monthlyReport && (
            <div className="border border-gray-300 rounded-lg overflow-hidden">
              <div className="bg-blue-50 border-b border-gray-300 px-4 py-2">
                <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                  <FaChartBar className="text-blue-600" />
                  Monthly Attendance Report - All Employees
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-300">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">#</th>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Employee</th>
                      <th className="px-3 py-2 text-left text-xs font-bold text-gray-700">Role</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-emerald-700 bg-emerald-50">Present</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-rose-700 bg-rose-50">Absent</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-amber-700 bg-amber-50">Half Day</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 bg-gray-50">Leave</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-purple-700 bg-purple-50">Holiday</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-blue-700 bg-blue-50">Working Days</th>
                      <th className="px-3 py-2 text-center text-xs font-bold text-blue-700 bg-blue-50">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {monthlyReport.report?.length > 0 ? (
                      monthlyReport.report.map((emp, idx) => {
                        const totalDays = emp.present + emp.absent + emp.halfDay + emp.leave + emp.holiday;
                        const attendancePercent = totalDays > 0 
                          ? Math.round(((emp.present + (emp.halfDay * 0.5)) / (totalDays - emp.holiday - emp.leave)) * 100) 
                          : 0;
                        return (
                          <tr key={emp._id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 text-xs">{idx + 1}</td>
                            <td className="px-3 py-2 text-xs font-bold">{emp.employee?.name || 'Unknown'}</td>
                            <td className="px-3 py-2 text-xs">
                              <span className="px-2 py-1 bg-gray-100 rounded text-gray-700">{emp.employee?.role || '-'}</span>
                            </td>
                            <td className="px-3 py-2 text-center bg-emerald-50">
                              <span className="text-xs font-bold text-emerald-700">{emp.present}</span>
                            </td>
                            <td className="px-3 py-2 text-center bg-rose-50">
                              <span className="text-xs font-bold text-rose-700">{emp.absent}</span>
                            </td>
                            <td className="px-3 py-2 text-center bg-amber-50">
                              <span className="text-xs font-bold text-amber-700">{emp.halfDay}</span>
                            </td>
                            <td className="px-3 py-2 text-center bg-gray-50">
                              <span className="text-xs font-bold text-gray-700">{emp.leave}</span>
                            </td>
                            <td className="px-3 py-2 text-center bg-purple-50">
                              <span className="text-xs font-bold text-purple-700">{emp.holiday}</span>
                            </td>
                            <td className="px-3 py-2 text-center bg-blue-50">
                              <span className="text-xs font-bold text-blue-700">{emp.totalWorkingDays?.toFixed(1) || '0'}</span>
                            </td>
                            <td className="px-3 py-2 text-center bg-blue-50">
                              <span className={`text-xs font-bold ${
                                attendancePercent >= 90 ? 'text-emerald-700' :
                                attendancePercent >= 75 ? 'text-amber-700' : 'text-rose-700'
                              }`}>
                                {isNaN(attendancePercent) ? 'N/A' : `${attendancePercent}%`}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan="10" className="px-3 py-8 text-center text-gray-500">
                          No attendance data found for this month
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AttendanceMarking;
