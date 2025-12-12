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
      case 'Present': return 'bg-emerald-100 text-emerald-800';
      case 'Absent': return 'bg-rose-100 text-rose-800';
      case 'Half-Day': return 'bg-amber-100 text-amber-800';
      case 'Leave': return 'bg-slate-100 text-slate-800';
      case 'Holiday': return 'bg-purple-100 text-purple-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center mb-3 pb-3 border-b-2 border-gray-800">
        <h1 className="text-xl font-bold text-gray-900 uppercase">DAILY ATTENDANCE</h1>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-2 py-1 border border-gray-400 text-xs"
            max={new Date().toISOString().split('T')[0]}
          />
          <div className="text-sm text-gray-600">{new Date(selectedDate).toLocaleDateString('en-IN')}</div>
        </div>
      </div>

      {/* Summary */}
      {summary && (
        <Card className="p-4">
          <h3 className="font-semibold mb-3 text-slate-800">Today's Summary</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-slate-800">{summary.total}</div>
              <div className="text-xs text-slate-600">Total Employees</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-slate-700">{summary.markedEmployees}</div>
              <div className="text-xs text-slate-600">Marked</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-emerald-600">{summary.present}</div>
              <div className="text-xs text-slate-600">Present</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-rose-600">{summary.absent}</div>
              <div className="text-xs text-slate-600">Absent</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-amber-500">{summary.halfDay}</div>
              <div className="text-xs text-slate-600">Half Day</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-slate-600">{summary.leave}</div>
              <div className="text-xs text-slate-600">Leave</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-cyan-600">{summary.shift1}</div>
              <div className="text-xs text-slate-600">Shift-1</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">{summary.shift2}</div>
              <div className="text-xs text-slate-600">Shift-2</div>
            </div>
          </div>
        </Card>
      )}

      {/* Quick Actions */}
      <Card className="p-4">
        <div className="flex gap-2 flex-wrap">
          <Button onClick={() => handleBulkMarkAll('Present')} size="sm" variant="secondary">
            Mark All Present
          </Button>
          <Button onClick={() => handleBulkMarkAll('Absent')} size="sm" variant="secondary">
            Mark All Absent
          </Button>
          <Button onClick={() => handleBulkMarkAll('Holiday')} size="sm" variant="secondary">
            Mark All Holiday
          </Button>
        </div>
      </Card>

      {/* Attendance Table */}
      <Card className="overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase" rowSpan="2">#</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase" rowSpan="2">Employee</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase" rowSpan="2">Phone</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase" rowSpan="2">Role</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase" colSpan="3">Shift-1 (Morning)</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase" colSpan="3">Shift-2 (Evening)</th>
              </tr>
              <tr>
                <th className="px-2 py-2 text-center text-xs font-medium text-cyan-600 bg-cyan-50">Status</th>
                <th className="px-2 py-2 text-center text-xs font-medium text-cyan-600 bg-cyan-50">Remarks</th>
                <th className="px-2 py-2 text-center text-xs font-medium text-orange-600 bg-orange-50">Status</th>
                <th className="px-2 py-2 text-center text-xs font-medium text-orange-600 bg-orange-50">Remarks</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {employees.map((employee, index) => {
                const empData = attendanceData[employee._id] || {};
                return (
                  <tr key={employee._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm">{index + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{employee.name}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{employee.phone}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className="px-2 py-1 text-xs rounded-full bg-slate-100 text-slate-800">
                        {employee.role}
                      </span>
                    </td>
                    
                    {/* Shift-1 Status */}
                    <td className="px-2 py-3 bg-cyan-50 border-l border-cyan-200">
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
                    <td className="px-2 py-3 bg-cyan-50 border-r border-cyan-200">
                      <input
                        type="text"
                        value={empData.shift1?.remarks || ''}
                        onChange={(e) => handleRemarksChange(employee._id, 'shift1', e.target.value)}
                        placeholder="Remarks..."
                        className="px-2 py-1 text-xs border rounded w-full"
                      />
                    </td>
                    
                    {/* Shift-2 Status */}
                    <td className="px-2 py-3 bg-orange-50 border-l border-orange-200">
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
                    <td className="px-2 py-3 bg-orange-50 border-r border-orange-200">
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

        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <Button
            onClick={handleSaveAttendance}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Attendance'}
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default AttendanceMarking;
