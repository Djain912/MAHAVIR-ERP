/**
 * Attendance Management Page
 * Mark daily attendance for Drivers (1 shift) and Loaders (1-2 shifts)
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Select from '../components/Select';
import Loading from '../components/Loading';
import MonthlyAttendanceMarking from '../components/MonthlyAttendanceMarking';
import * as attendanceService from '../services/attendanceService';
import { FaCalendarAlt, FaUser, FaChartBar, FaCheckCircle, FaTimesCircle, FaCalendarCheck, FaTruck, FaBoxes, FaLock, FaUnlock, FaEdit, FaShieldAlt, FaTimes } from 'react-icons/fa';

// ─── Change this to your desired attendance password ───────────────────────
const ATTENDANCE_PASSWORD = 'maha';
// ────────────────────────────────────────────────────────────────────────────

const AttendanceMarking = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [dateInputVal, setDateInputVal] = useState(selectedDate);
  const [employees, setEmployees] = useState([]); // Combined drivers + loaders
  const [attendanceData, setAttendanceData] = useState({}); // Format: { employeeId: { shift1: {...}, shift2: {...} } }
  const [markedAttendance, setMarkedAttendance] = useState([]);
  const [summary, setSummary] = useState(null);

  // Password modal state
  const [pwModal, setPwModal] = useState(null); // null | 'save' | 'edit'
  const [pwInput, setPwInput] = useState('');
  const [pwError, setPwError] = useState('');
  // Whether today's attendance was already saved (locks table)
  const [isAttendanceSaved, setIsAttendanceSaved] = useState(false);
  // Whether admin unlocked the table for editing
  const [isEditUnlocked, setIsEditUnlocked] = useState(false);
  const pwInputRef = useRef(null);

  // New state for tabs and employee-wise view
  const [activeTab, setActiveTab] = useState('monthlyMarking');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [selectedEmployeeType, setSelectedEmployeeType] = useState('Driver');
  const [employeeAttendance, setEmployeeAttendance] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [monthlyRegisterFilter, setMonthlyRegisterFilter] = useState('driver');
  const [loadingEmployee, setLoadingEmployee] = useState(false);

  const handleDateSearch = () => {
    if (dateInputVal) {
      setSelectedDate(dateInputVal);
    }
  };

  useEffect(() => {
    if (selectedDate && ['daily', 'employee'].includes(activeTab)) {
      loadDailyAttendance();
    }
  }, [selectedDate, activeTab]);

  const isLoaderShift1 = (employee) =>
    employee?.employeeType === 'Loader' && Number(employee?.shiftCount || 1) < 2;

  const isLoaderShift2 = (employee) =>
    employee?.employeeType === 'Loader' && Number(employee?.shiftCount || 1) >= 2;

  const loadDailyAttendance = async () => {
    try {
      setLoading(true);
      setIsEditUnlocked(false); // reset edit unlock on date change
      // Always fetch 'all' types from server; filter locally for display
      const data = await attendanceService.getDailyAttendance(selectedDate, 'all');
      
      setMarkedAttendance(data.marked || []);
      setSummary(data.summary || null);
      // If any records are marked for this date, treat it as saved
      setIsAttendanceSaved((data.marked || []).length > 0);
      
      const allEmps = data.allEmployees?.length > 0 ? data.allEmployees : employees;
      setEmployees(allEmps);
      
      // Initialize attendance data with shift support based on employee type
      const initialData = {};
      allEmps.forEach(emp => {
        const empIdStr = emp._id?.toString();
        const empAttendance = data.attendanceByEmployee?.find(a => {
          const aEmpId = (a.employee?._id || a.employee)?.toString();
          return aEmpId === empIdStr;
        });
        const shift1Data = empAttendance?.shifts?.find(s => s.shift === 'Shift-1');
        const shift2Data = empAttendance?.shifts?.find(s => s.shift === 'Shift-2');
        
        initialData[emp._id] = {
          shift1: {
            status: shift1Data?.status || 'Absent',
            remarks: shift1Data?.remarks || '',
            _id: shift1Data?._id
          },
          // Only initialize shift2 for employees who support it (Loaders with shiftCount >= 2)
          shift2: (emp.shiftCount >= 2) ? {
            status: shift2Data?.status || 'Absent',
            remarks: shift2Data?.remarks || '',
            _id: shift2Data?._id
          } : null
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
      
      // Find the employee to determine type
      const emp = employees.find(e => e._id === employeeId);
      const empType = emp?.employeeType || selectedEmployeeType || 'Driver';
      
      const data = await attendanceService.getEmployeeAttendance(employeeId, startDate, endDate, empType);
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

  const handleBulkMarkAll = (status) => {
    const updated = {};
    employees.forEach(emp => {
      updated[emp._id] = {
        shift1: { status, remarks: '' },
        shift2: (emp.shiftCount >= 2) ? { status, remarks: '' } : null
      };
    });
    setAttendanceData(updated);
  };

  // Open password modal — type is 'save' or 'edit'
  const openPasswordModal = (type) => {
    setPwModal(type);
    setPwInput('');
    setPwError('');
    setTimeout(() => pwInputRef.current?.focus(), 50);
  };

  const handlePasswordSubmit = () => {
    if (pwInput !== ATTENDANCE_PASSWORD) {
      setPwError('Incorrect password. Please try again.');
      setPwInput('');
      setTimeout(() => pwInputRef.current?.focus(), 50);
      return;
    }
    if (pwModal === 'save') {
      setPwModal(null);
      doSaveAttendance();
    } else if (pwModal === 'edit') {
      setPwModal(null);
      setIsEditUnlocked(true);
    }
  };

  const handleSaveAttendance = () => {
    // Always require password before saving
    openPasswordModal('save');
  };

  const doSaveAttendance = async () => {
    try {
      setSaving(true);
      
      const attendanceRecords = [];
      
      employees.forEach(emp => {
        const empData = attendanceData[emp._id];
        
        // Add Shift-1 record (all employees have Shift-1)
        attendanceRecords.push({
          employeeId: emp._id,
          employeeType: emp.employeeType || 'Driver',
          status: empData?.shift1?.status || 'Absent',
          remarks: empData?.shift1?.remarks || '',
          shift: 'Shift-1'
        });
        
        // Add Shift-2 record only for employees with shiftCount >= 2
        if (emp.shiftCount >= 2) {
          attendanceRecords.push({
            employeeId: emp._id,
            employeeType: emp.employeeType || 'Driver',
            status: empData?.shift2?.status || 'Absent',
            remarks: empData?.shift2?.remarks || '',
            shift: 'Shift-2'
          });
        }
      });

      await attendanceService.bulkMarkAttendance(selectedDate, attendanceRecords);
      
      setIsEditUnlocked(false);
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

  const drivers = employees.filter(e => e.employeeType === 'Driver');
  const loaderShift1 = employees.filter(isLoaderShift1);
  const loaderShift2 = employees.filter(isLoaderShift2);
  const combinedRowCount = Math.max(drivers.length, loaderShift1.length, loaderShift2.length);

  // Compute attendance counts from local state — counts each EMPLOYEE once, not each shift record.
  // For a 2-shift loader: both present = Present, both absent = Absent, mixed = Half-Day.
  const localAttendanceCounts = useMemo(() => {
    let present = 0, absent = 0, halfDay = 0, leave = 0, holiday = 0;
    employees.forEach(emp => {
      const empData = attendanceData[emp._id];
      if (!empData) return; // no data for this employee yet
      
      const statuses = [];
      if (empData.shift1?.status) statuses.push(empData.shift1.status);
      if (emp.shiftCount >= 2 && empData.shift2?.status) statuses.push(empData.shift2.status);
      if (statuses.length === 0) return;
      
      let dailyStatus = 'Absent';
      if (statuses.length === 1) {
        dailyStatus = statuses[0];
      } else {
        const hasPresent = statuses.includes('Present');
        const hasAbsent = statuses.includes('Absent');
        const hasHalfDay = statuses.includes('Half-Day');
        const hasLeave = statuses.includes('Leave');
        const hasHoliday = statuses.includes('Holiday');
        
        if (statuses.every(s => s === 'Present')) {
          dailyStatus = 'Present';
        } else if (statuses.every(s => s === 'Absent')) {
          dailyStatus = 'Absent';
        } else if (statuses.every(s => s === 'Holiday')) {
          dailyStatus = 'Holiday';
        } else if (statuses.every(s => s === 'Leave')) {
          dailyStatus = 'Leave';
        } else if (statuses.every(s => s === 'Half-Day')) {
          dailyStatus = 'Half-Day';
        } else if (hasPresent && hasAbsent) {
          dailyStatus = 'Half-Day';
        } else if (hasPresent && hasHalfDay) {
          dailyStatus = 'Half-Day';
        } else if (hasPresent && (hasLeave || hasHoliday)) {
          dailyStatus = 'Half-Day';
        } else if (hasAbsent && hasHalfDay) {
          dailyStatus = 'Half-Day';
        } else if (hasAbsent && (hasHoliday || hasLeave)) {
          dailyStatus = 'Absent';
        } else {
          if (hasPresent) dailyStatus = 'Present';
          else if (hasHalfDay) dailyStatus = 'Half-Day';
          else if (hasLeave) dailyStatus = 'Leave';
          else if (hasHoliday) dailyStatus = 'Holiday';
          else dailyStatus = 'Absent';
        }
      }
      
      if (dailyStatus === 'Present') present++;
      else if (dailyStatus === 'Absent') absent++;
      else if (dailyStatus === 'Half-Day') halfDay++;
      else if (dailyStatus === 'Leave') leave++;
      else if (dailyStatus === 'Holiday') holiday++;
    });
    return { present, absent, halfDay, leave, holiday };
  }, [employees, attendanceData]);

  if (loading && activeTab === 'daily') return <Loading />;

  // ─── Password Modal ────────────────────────────────────────────────────────
  const renderPasswordModal = () => {
    if (!pwModal) return null;
    const isSave = pwModal === 'save';
    return (
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[100] p-4"
        onClick={() => setPwModal(null)}
      >
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-6 flex flex-col gap-4"
          onClick={e => e.stopPropagation()}
        >
          {/* Icon + Title */}
          <div className="flex flex-col items-center gap-2">
            <div className={`w-14 h-14 rounded-full flex items-center justify-center ${isSave ? 'bg-blue-100' : 'bg-amber-100'}`}>
              {isSave
                ? <FaShieldAlt className="text-blue-500 text-2xl" />
                : <FaLock className="text-amber-500 text-2xl" />
              }
            </div>
            <div className="text-sm font-bold text-slate-800 text-center">
              {isSave ? 'Confirm Save Attendance' : 'Unlock for Editing'}
            </div>
            <div className="text-[11px] text-slate-500 text-center">
              {isSave
                ? 'Enter the attendance password to save records for this day.'
                : 'Enter the attendance password to unlock and edit saved records.'
              }
            </div>
          </div>

          {/* Password Input */}
          <div>
            <input
              ref={pwInputRef}
              type="password"
              value={pwInput}
              onChange={e => { setPwInput(e.target.value); setPwError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') handlePasswordSubmit(); }}
              placeholder="Enter password"
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 ${
                pwError ? 'border-red-400 bg-red-50' : 'border-slate-300'
              }`}
            />
            {pwError && (
              <div className="text-xs text-red-600 mt-1 font-medium">{pwError}</div>
            )}
          </div>

          {/* Buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => setPwModal(null)}
              className="flex-1 px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              onClick={handlePasswordSubmit}
              className={`flex-1 px-4 py-2 text-white text-xs font-bold rounded-lg transition-colors ${
                isSave ? 'bg-blue-600 hover:bg-blue-700' : 'bg-amber-500 hover:bg-amber-600'
              }`}
            >
              {isSave ? 'Save' : 'Unlock'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-white p-4">
      {renderPasswordModal()}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">📅</span>
          ATTENDANCE MANAGEMENT
        </h1>
        
        {/* Tab Navigation */}
        <div className="flex items-center gap-2">
          <div className="flex bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setActiveTab('monthlyMarking')}
              className={`px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-1 ${
                activeTab === 'monthlyMarking' ? 'bg-blue-600 text-white shadow' : 'text-gray-600 hover:bg-gray-200'
              }`}
            >
              <FaCalendarCheck /> Monthly Marking
            </button>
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

      {activeTab === 'monthlyMarking' && <MonthlyAttendanceMarking />}

      {/* Daily Marking Tab */}
      {activeTab === 'daily' && (
        <>
          <div className="mb-4 p-3 border border-gray-200 rounded-lg bg-slate-50 flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateInputVal}
                onChange={(e) => setDateInputVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleDateSearch();
                  }
                }}
                className="border border-gray-300 rounded-lg px-2.5 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                max={new Date().toISOString().split('T')[0]}
              />
              <button
                onClick={handleDateSearch}
                className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
              >
                Search
              </button>
            </div>
            <div className="text-xs font-semibold text-gray-700 bg-white px-3 py-2 rounded-lg border border-blue-200">{new Date(selectedDate).toLocaleDateString('en-IN')}</div>
            <div className="flex items-center gap-2 text-[11px] ml-auto flex-wrap">
              <span className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold flex items-center gap-1">
                <FaTruck /> Drivers: {drivers.length}
              </span>
              <span className="px-2.5 py-1.5 rounded-lg bg-violet-50 text-violet-700 border border-violet-200 font-bold flex items-center gap-1">
                <FaBoxes /> Loader Shift-1: {loaderShift1.length}
              </span>
              <span className="px-2.5 py-1.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 font-bold flex items-center gap-1">
                <FaBoxes /> Loader Shift-2: {loaderShift2.length}
              </span>
            </div>
          </div>

      {/* Summary */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-7 gap-2 mb-3">
          <div className="bg-blue-50 border border-blue-300 rounded-lg p-1.5 text-center">
            <div className="text-sm font-bold text-blue-900">{summary.total}</div>
            <div className="text-[9px] text-blue-700 font-bold">Total</div>
          </div>
          <div className="bg-indigo-50 border border-indigo-300 rounded-lg p-1.5 text-center">
            <div className="text-sm font-bold text-indigo-900">{summary.totalDrivers || 0}</div>
            <div className="text-[9px] text-indigo-700 font-bold">Drivers</div>
          </div>
          <div className="bg-violet-50 border border-violet-300 rounded-lg p-1.5 text-center">
            <div className="text-sm font-bold text-violet-900">{summary.shift1 || 0}</div>
            <div className="text-[9px] text-violet-700 font-bold">Loader S1</div>
          </div>
          <div className="bg-purple-50 border border-purple-300 rounded-lg p-1.5 text-center">
            <div className="text-sm font-bold text-purple-900">{summary.shift2 || 0}</div>
            <div className="text-[9px] text-purple-700 font-bold">Loader S2</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-1.5 text-center">
            <div className="text-sm font-bold text-emerald-900">{localAttendanceCounts.present}</div>
            <div className="text-[9px] text-emerald-700 font-bold">Present</div>
          </div>
          <div className="bg-rose-50 border border-rose-300 rounded-lg p-1.5 text-center">
            <div className="text-sm font-bold text-rose-900">{localAttendanceCounts.absent}</div>
            <div className="text-[9px] text-rose-700 font-bold">Absent</div>
          </div>
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-1.5 text-center">
            <div className="text-sm font-bold text-amber-900">{localAttendanceCounts.halfDay}</div>
            <div className="text-[9px] text-amber-700 font-bold">Half Day</div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="flex gap-2 mb-3 items-center justify-between">
        <div className="flex gap-2">
          <Button
            onClick={() => handleBulkMarkAll('Present')}
            disabled={isAttendanceSaved && !isEditUnlocked}
            className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs font-bold hover:bg-emerald-700 border border-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Mark All Present
          </Button>
          <Button
            onClick={() => handleBulkMarkAll('Absent')}
            disabled={isAttendanceSaved && !isEditUnlocked}
            className="px-2.5 py-1 bg-rose-600 text-white rounded text-xs font-bold hover:bg-rose-700 border border-rose-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Mark All Absent
          </Button>
          <Button
            onClick={() => handleBulkMarkAll('Holiday')}
            disabled={isAttendanceSaved && !isEditUnlocked}
            className="px-2.5 py-1 bg-gray-600 text-white rounded text-xs font-bold hover:bg-gray-700 border border-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Mark All Holiday
          </Button>
        </div>
        <div className="flex items-center gap-2">
          {isAttendanceSaved && !isEditUnlocked && (
            <button
              onClick={() => openPasswordModal('edit')}
              className="px-3 py-1.5 bg-amber-500 text-white text-xs font-bold rounded hover:bg-amber-600 flex items-center gap-1.5 transition-colors"
            >
              <FaEdit className="text-[10px]" /> Edit Attendance
            </button>
          )}
          {isEditUnlocked && (
            <span className="px-2.5 py-1.5 bg-amber-100 text-amber-700 border border-amber-300 text-xs font-bold rounded flex items-center gap-1">
              <FaUnlock className="text-[10px]" /> Edit Mode
            </span>
          )}
          <button
            onClick={handleSaveAttendance}
            disabled={saving || (isAttendanceSaved && !isEditUnlocked)}
            className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
          >
            <FaLock className="text-[10px]" />
            {saving ? 'Saving...' : 'Save Attendance'}
          </button>
        </div>
      </div>

      {/* Attendance Table with saved overlay */}
      <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm relative">
        {/* ── SAVED OVERLAY ── shown when attendance is saved and edit not unlocked */}
        {isAttendanceSaved && !isEditUnlocked && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-xl"
            style={{ background: 'rgba(100,116,139,0.55)', backdropFilter: 'blur(2px)' }}
          >
            <div className="bg-white rounded-2xl shadow-2xl px-8 py-6 flex flex-col items-center gap-3 border border-slate-200">
              <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center">
                <FaCheckCircle className="text-emerald-500 text-3xl" />
              </div>
              <div className="text-base font-bold text-slate-800">Attendance Saved</div>
              <div className="text-xs text-slate-500 text-center">
                Attendance for <span className="font-semibold text-slate-700">{new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span> has been recorded.
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-lg">
                  {localAttendanceCounts.present} Present
                </span>
                {localAttendanceCounts.absent > 0 && (
                  <span className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold rounded-lg">
                    {localAttendanceCounts.absent} Absent
                  </span>
                )}
                {localAttendanceCounts.halfDay > 0 && (
                  <span className="px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold rounded-lg">
                    {localAttendanceCounts.halfDay} Half-Day
                  </span>
                )}
                {localAttendanceCounts.holiday > 0 && (
                  <span className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold rounded-lg">
                    {localAttendanceCounts.holiday} Holiday
                  </span>
                )}
              </div>
              <button
                onClick={() => openPasswordModal('edit')}
                className="mt-2 px-5 py-2 bg-amber-500 text-white text-xs font-bold rounded-lg hover:bg-amber-600 transition-colors flex items-center gap-2 shadow-md"
              >
                <FaEdit /> Edit Attendance
                <FaLock className="text-[10px] opacity-70" />
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-100 border-b border-gray-300">
              <tr>
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-700 uppercase">Sr.No</th>
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-700 uppercase bg-indigo-50">Driver</th>
                <th className="px-2 py-2.5 text-center text-xs font-bold text-indigo-700 bg-indigo-50">Attendance</th>
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-700 uppercase bg-violet-50">Loader Shift 1</th>
                <th className="px-2 py-2.5 text-center text-xs font-bold text-violet-700 bg-violet-50">Attendance</th>
                <th className="px-3 py-2.5 text-left text-xs font-bold text-gray-700 uppercase bg-purple-50">Loader Shift 2</th>
                <th className="px-2 py-2.5 text-center text-xs font-bold text-blue-700 bg-blue-50">Attendance S1</th>
                <th className="px-2 py-2.5 text-center text-xs font-bold text-emerald-700 bg-emerald-50">Attendance S2</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {combinedRowCount === 0 ? (
                <tr>
                  <td colSpan="8" className="px-3 py-8 text-center text-xs text-gray-500">No employees found</td>
                </tr>
              ) : (
                [...Array(combinedRowCount)].map((_, index) => {
                  const driver = drivers[index];
                  const shift1Loader = loaderShift1[index];
                  const shift2Loader = loaderShift2[index];

                  return (
                    <tr key={`combined-row-${index}`} className={`${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-blue-50/40 transition-colors`}>
                      <td className="px-3 py-2 text-xs font-bold text-gray-700">{index + 1}</td>

                      {/* Driver */}
                      <td className="px-3 py-2 align-top">
                        {driver ? (
                          <>
                            <div className="font-bold text-xs text-gray-900">{driver.name}</div>
                            <div className="text-[10px] text-gray-600">₹{driver.dailyWage || 0}/day</div>
                            {driver.commissionPerUnit > 0 && (
                              <div className="text-[10px] text-teal-600">+₹{driver.commissionPerUnit}/unit</div>
                            )}
                          </>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>
                      <td className="px-1 py-1 align-top">
                        {driver ? (
                          <select
                            value={attendanceData[driver._id]?.shift1?.status || 'Present'}
                            onChange={(e) => handleStatusChange(driver._id, 'shift1', e.target.value)}
                            disabled={isAttendanceSaved && !isEditUnlocked}
                            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded-md border w-full focus:outline-none focus:ring-1 focus:ring-indigo-400 disabled:opacity-70 disabled:cursor-not-allowed ${getStatusColor(attendanceData[driver._id]?.shift1?.status || 'Present')}`}
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Holiday">Holiday</option>
                          </select>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>

                      {/* Loader Shift-1 */}
                      <td className="px-3 py-2 align-top">
                        {shift1Loader ? (
                          <>
                            <div className="font-bold text-xs text-gray-900">{shift1Loader.name}</div>
                            <div className="text-[10px] text-gray-600">
                              {shift1Loader.salaryType === 'daily'
                                ? `₹${shift1Loader.dailyWage || 0}/day`
                                : `₹${(shift1Loader.monthlySalary || shift1Loader.salary || 0).toLocaleString()}/mo`
                              }
                            </div>
                          </>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>
                      <td className="px-1 py-1 align-top">
                        {shift1Loader ? (
                          <select
                            value={attendanceData[shift1Loader._id]?.shift1?.status || 'Present'}
                            onChange={(e) => handleStatusChange(shift1Loader._id, 'shift1', e.target.value)}
                            disabled={isAttendanceSaved && !isEditUnlocked}
                            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded-md border w-full focus:outline-none focus:ring-1 focus:ring-violet-400 disabled:opacity-70 disabled:cursor-not-allowed ${getStatusColor(attendanceData[shift1Loader._id]?.shift1?.status || 'Present')}`}
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Holiday">Holiday</option>
                          </select>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>

                      {/* Loader Shift-2 */}
                      <td className="px-3 py-2 align-top">
                        {shift2Loader ? (
                          <>
                            <div className="font-bold text-xs text-gray-900">{shift2Loader.name}</div>
                            <div className="text-[10px] text-gray-600">
                              {shift2Loader.salaryType === 'daily'
                                ? `₹${shift2Loader.dailyWage || 0}/day`
                                : `₹${(shift2Loader.monthlySalary || shift2Loader.salary || 0).toLocaleString()}/mo`
                              }
                            </div>
                          </>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>
                      <td className="px-1 py-1 align-top">
                        {shift2Loader ? (
                          <select
                            value={attendanceData[shift2Loader._id]?.shift1?.status || 'Present'}
                            onChange={(e) => handleStatusChange(shift2Loader._id, 'shift1', e.target.value)}
                            disabled={isAttendanceSaved && !isEditUnlocked}
                            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded-md border w-full focus:outline-none focus:ring-1 focus:ring-blue-400 disabled:opacity-70 disabled:cursor-not-allowed ${getStatusColor(attendanceData[shift2Loader._id]?.shift1?.status || 'Present')}`}
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Holiday">Holiday</option>
                          </select>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>
                      <td className="px-1 py-1 align-top">
                        {shift2Loader ? (
                          <select
                            value={attendanceData[shift2Loader._id]?.shift2?.status || 'Present'}
                            onChange={(e) => handleStatusChange(shift2Loader._id, 'shift2', e.target.value)}
                            disabled={isAttendanceSaved && !isEditUnlocked}
                            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded-md border w-full focus:outline-none focus:ring-1 focus:ring-emerald-400 disabled:opacity-70 disabled:cursor-not-allowed ${getStatusColor(attendanceData[shift2Loader._id]?.shift2?.status || 'Present')}`}
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Holiday">Holiday</option>
                          </select>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Employee Wise Tab */}
      {activeTab === 'employee' && (
        <div className="space-y-4">
          {/* Employee Selection */}
          <div className="flex items-center gap-4 bg-gray-50 p-4 rounded-lg border border-gray-200 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-700">Employee:</label>
              <select
                value={selectedEmployee || ''}
                onChange={(e) => {
                  setSelectedEmployee(e.target.value);
                  // Determine employee type
                  const emp = employees.find(em => em._id === e.target.value);
                  if (emp) setSelectedEmployeeType(emp.employeeType || 'Driver');
                }}
                className="border border-gray-400 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 min-w-[250px]"
              >
                <option value="">Select Employee</option>
                {employees.filter(e => e.employeeType === 'Driver').length > 0 && (
                  <optgroup label="Drivers">
                    {employees.filter(e => e.employeeType === 'Driver').map(emp => (
                      <option key={emp._id} value={emp._id}>{emp.name} - {emp.role || 'Driver'}</option>
                    ))}
                  </optgroup>
                )}
                {employees.filter(e => e.employeeType === 'Loader').length > 0 && (
                  <optgroup label="Loaders">
                    {employees.filter(e => e.employeeType === 'Loader').map(emp => (
                      <option key={emp._id} value={emp._id}>{emp.name} - Loader ({emp.shiftCount}S)</option>
                    ))}
                  </optgroup>
                )}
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
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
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
          {/* Month/Year Selection + Filter */}
          <div className="flex items-center gap-4 bg-gray-50 p-4 rounded-lg border border-gray-200 flex-wrap">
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
            <div className="flex items-center gap-1 ml-auto">
              <span className="text-xs font-bold text-gray-600 mr-1">View:</span>
              {[{key:'driver',label:'Driver'},{key:'loader-s1',label:'Loader S1'},{key:'loader-s2',label:'Loader S2'}].map(opt => (
                <button
                  key={opt.key}
                  onClick={() => setMonthlyRegisterFilter(opt.key)}
                  className={`px-2.5 py-1 rounded text-xs font-bold border transition-colors ${
                    monthlyRegisterFilter === opt.key
                      ? opt.key === 'driver' ? 'bg-indigo-600 text-white border-indigo-600'
                        : opt.key === 'loader-s1' ? 'bg-violet-600 text-white border-violet-600'
                        : opt.key === 'loader-s2' ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {loading && <Loading />}

          {!loading && monthlyReport && (
            <div className="space-y-6">
              {(() => {
                const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
                const drivers = monthlyReport.report?.filter(e => e.employeeType === 'Driver') || [];
                const loaderS1 = monthlyReport.report?.filter(e => e.employeeType === 'Loader' && (!e.employee?.shiftCount || e.employee?.shiftCount < 2)) || [];
                const loaderS2 = monthlyReport.report?.filter(e => e.employeeType === 'Loader' && e.employee?.shiftCount >= 2) || [];

                // Generate date headers
                const dateHeaders = [...Array(daysInMonth)].map((_, i) => i + 1);

                // Register for each group
                const renderRegister = (data, title, type) => (
                  <div key={title} className="border border-gray-300 rounded-lg overflow-hidden">
                    <div className={`${type === 'driver' ? 'bg-indigo-50' : type === 'loader-s1' ? 'bg-violet-50' : 'bg-purple-50'} border-b border-gray-300 px-4 py-2`}>
                      <h3 className={`text-sm font-bold flex items-center gap-2 ${
                        type === 'driver' ? 'text-indigo-800' : type === 'loader-s1' ? 'text-violet-800' : 'text-purple-800'
                      }`}>
                        <FaChartBar /> {title}
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px]">
                        <thead className="bg-gray-100 border-b border-gray-300">
                          <tr>
                            <th className="px-1 py-1.5 text-center font-bold text-gray-700 w-6">Sr</th>
                            <th className="px-1 py-1.5 text-left font-bold text-gray-700 w-20">Name</th>
                            <th className="px-1.5 py-1.5 text-center font-bold text-emerald-700 w-8">P</th>
                            <th className="px-1.5 py-1.5 text-center font-bold text-rose-700 w-8">A</th>
                            <th className="px-1.5 py-1.5 text-center font-bold text-amber-700 w-8">HD</th>
                            {dateHeaders.map(day => (
                              <th key={day} className="px-0.5 py-1 text-center font-bold text-gray-600 w-5">{day}</th>
                            ))}
                            <th className="px-1.5 py-1.5 text-center font-bold text-blue-700 w-10">%</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {data.length > 0 ? (
                            data.map((emp, idx) => {
                              const totalDays = (emp.present || 0) + (emp.absent || 0) + (emp.halfDay || 0) + (emp.holiday || 0);
                              const effectivePresent = (emp.present || 0) + (emp.halfDay || 0) * 0.5;
                              const attendancePercent = totalDays > 0 ? Math.round((effectivePresent / totalDays) * 100) : 0;
                              
                              return (
                                <tr key={emp._id} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'} hover:bg-blue-50/30`}>
                                  <td className="px-1 py-1 font-bold text-center text-gray-700 w-6">{idx + 1}</td>
                                  <td className="px-1 py-1 font-bold text-gray-900 truncate w-20">{emp.employee?.name || 'Unknown'}</td>
                                  <td className="px-1.5 py-1 text-center bg-emerald-50 font-bold text-emerald-700">{emp.present || 0}</td>
                                  <td className="px-1.5 py-1 text-center bg-rose-50 font-bold text-rose-700">{emp.absent || 0}</td>
                                  <td className="px-1.5 py-1 text-center bg-amber-50 font-bold text-amber-700">{emp.halfDay || 0}</td>
                                  {dateHeaders.map(day => {
                                    const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                    const dayRecord = emp.dailyAttendance?.find(a => {
                                      const attDate = typeof a.date === 'string' ? a.date.split('T')[0] : new Date(a.date).toISOString().split('T')[0];
                                      return attDate === dateStr;
                                    });
                                    
                                    let status = '—';
                                    let bgColor = 'bg-gray-50';
                                    
                                    if (type === 'loader-s2' && dayRecord) {
                                      // For Loader S2: use combined shift logic
                                      const s1Status = dayRecord.shift1?.status;
                                      const s2Status = dayRecord.shift2?.status;
                                      const statuses = [s1Status, s2Status].filter(Boolean);

                                      const allPresent = statuses.length > 0 && statuses.every(s => s === 'Present');
                                      const allAbsent = statuses.length > 0 && statuses.every(s => s === 'Absent');
                                      const allHoliday = statuses.length > 0 && statuses.every(s => s === 'Holiday');
                                      const hasPresent = statuses.includes('Present');
                                      const hasAbsent = statuses.includes('Absent');

                                      if (allHoliday) {
                                        status = 'H';
                                        bgColor = 'bg-purple-100';
                                      } else if (allPresent) {
                                        status = ''; // Present — blank
                                        bgColor = 'bg-white';
                                      } else if (allAbsent) {
                                        status = 'A';
                                        bgColor = 'bg-rose-100';
                                      } else if (hasPresent && hasAbsent) {
                                        status = 'HD'; // Half Day
                                        bgColor = 'bg-amber-100';
                                      } else if (hasPresent) {
                                        // Only one shift recorded and it's Present
                                        status = '';
                                        bgColor = 'bg-white';
                                      } else if (hasAbsent) {
                                        status = 'A';
                                        bgColor = 'bg-rose-100';
                                      }
                                    } else if (dayRecord) {
                                      const st = dayRecord.shift1?.status;
                                      if (st === 'Present') {
                                        status = ''; // Hide P
                                        bgColor = 'bg-white';
                                      } else if (st === 'Absent') {
                                        status = 'A';
                                        bgColor = 'bg-rose-100';
                                      } else if (st === 'Holiday') {
                                        status = 'H';
                                        bgColor = 'bg-purple-100';
                                      } else if (st === 'Half-Day') {
                                        status = 'HD';
                                        bgColor = 'bg-amber-100';
                                      } else if (st === 'Leave') {
                                        status = 'L';
                                        bgColor = 'bg-slate-100';
                                      }
                                    }
                                    
                                    return (
                                      <td key={day} className={`px-0.5 py-1 text-center font-bold text-xs ${bgColor}`}>
                                        {status}
                                      </td>
                                    );
                                  })}
                                  <td className="px-1.5 py-1 text-center bg-blue-50 font-bold text-blue-700">{attendancePercent}%</td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={dateHeaders.length + 6} className="px-3 py-4 text-center text-gray-500">
                                No employees in this category
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );

                return (
                  <>
                    {monthlyRegisterFilter === 'driver' && renderRegister(drivers, '📋 Driver Register', 'driver')}
                    {monthlyRegisterFilter === 'loader-s1' && renderRegister(loaderS1, '📋 Loader Shift-1 Register', 'loader-s1')}
                    {monthlyRegisterFilter === 'loader-s2' && renderRegister(loaderS2, '📋 Loader Shift-2 Register (P/A/HD)', 'loader-s2')}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AttendanceMarking;
