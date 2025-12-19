/**
 * Daily Attendance Marking Page
 * Mark daily attendance for all employees
 */

import React, { useState, useEffect } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Select from '../components/Select';
import Loading from '../components/Loading';
import * as attendanceService from '../services/attendanceService';
import * as driverService from '../services/driverService';

const AttendanceMarking = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [employees, setEmployees] = useState([]);
  const [attendanceData, setAttendanceData] = useState({}); // Format: { employeeId: { shift1: {...}, shift2: {...} } }
  const [markedAttendance, setMarkedAttendance] = useState([]);
  const [summary, setSummary] = useState(null);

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

  if (loading) return <Loading />;

  return (
    <div className="min-h-screen bg-white p-4">
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">📅</span>
          DAILY ATTENDANCE
        </h1>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            max={new Date().toISOString().split('T')[0]}
          />
          <div className="text-xs text-gray-600 bg-blue-50 px-3 py-1 rounded border border-blue-200">{new Date(selectedDate).toLocaleDateString('en-IN')}</div>
        </div>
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
    </div>
  );
};

export default AttendanceMarking;
