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
  const [attendanceByEmployee, setAttendanceByEmployee] = useState([]);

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
      setAttendanceByEmployee(data.attendanceByEmployee || []);
      
      // Initialize attendance data with shift support
      const initialData = {};
      employees.forEach(emp => {
        const empAttendance = data.attendanceByEmployee?.find(a => a.employee._id === emp._id);
        const shift1Data = empAttendance?.shifts?.find(s => s.shift === 'Shift-1');
        const shift2Data = empAttendance?.shifts?.find(s => s.shift === 'Shift-2');
        const singleData = empAttendance?.shifts?.find(s => s.shift === 'Single');
        
        initialData[emp._id] = {
          shift1: {
            enabled: !!shift1Data,
            status: shift1Data?.status || 'Present',
            remarks: shift1Data?.remarks || '',
            shiftStartTime: shift1Data?.shiftStartTime || '06:00',
            shiftEndTime: shift1Data?.shiftEndTime || '14:00',
            _id: shift1Data?._id
          },
          shift2: {
            enabled: !!shift2Data,
            status: shift2Data?.status || 'Present',
            remarks: shift2Data?.remarks || '',
            shiftStartTime: shift2Data?.shiftStartTime || '14:00',
            shiftEndTime: shift2Data?.shiftEndTime || '22:00',
            _id: shift2Data?._id
          },
          singleShift: {
            enabled: !!singleData || (!shift1Data && !shift2Data),
            status: singleData?.status || 'Present',
            remarks: singleData?.remarks || '',
            shiftStartTime: singleData?.shiftStartTime || '08:00',
            shiftEndTime: singleData?.shiftEndTime || '18:00',
            _id: singleData?._id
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

  const handleShiftToggle = (employeeId, shiftType) => {
    setAttendanceData(prev => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        [shiftType]: {
          ...prev[employeeId]?.[shiftType],
          enabled: !prev[employeeId]?.[shiftType]?.enabled
        },
        // Disable single shift if either shift1 or shift2 is enabled
        singleShift: {
          ...prev[employeeId]?.singleShift,
          enabled: shiftType === 'singleShift' ? !prev[employeeId]?.singleShift?.enabled : false
        }
      }
    }));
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

  const handleTimeChange = (employeeId, shiftType, timeType, value) => {
    setAttendanceData(prev => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        [shiftType]: { ...prev[employeeId]?.[shiftType], [timeType]: value }
      }
    }));
  };

  const handleBulkMarkAll = (status) => {
    const updated = {};
    employees.forEach(emp => {
      updated[emp._id] = {
        shift1: { enabled: false, status, remarks: '', shiftStartTime: '06:00', shiftEndTime: '14:00' },
        shift2: { enabled: false, status, remarks: '', shiftStartTime: '14:00', shiftEndTime: '22:00' },
        singleShift: { enabled: true, status, remarks: '', shiftStartTime: '08:00', shiftEndTime: '18:00' }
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
        
        // Add Shift-1 if enabled
        if (empData?.shift1?.enabled) {
          attendanceRecords.push({
            employeeId: emp._id,
            status: empData.shift1.status,
            remarks: empData.shift1.remarks || '',
            shift: 'Shift-1',
            shiftStartTime: empData.shift1.shiftStartTime,
            shiftEndTime: empData.shift1.shiftEndTime
          });
        }
        
        // Add Shift-2 if enabled
        if (empData?.shift2?.enabled) {
          attendanceRecords.push({
            employeeId: emp._id,
            status: empData.shift2.status,
            remarks: empData.shift2.remarks || '',
            shift: 'Shift-2',
            shiftStartTime: empData.shift2.shiftStartTime,
            shiftEndTime: empData.shift2.shiftEndTime
          });
        }
        
        // Add Single Shift if enabled (and no other shifts are enabled)
        if (empData?.singleShift?.enabled && !empData?.shift1?.enabled && !empData?.shift2?.enabled) {
          attendanceRecords.push({
            employeeId: emp._id,
            status: empData.singleShift.status,
            remarks: empData.singleShift.remarks || '',
            shift: 'Single',
            shiftStartTime: empData.singleShift.shiftStartTime,
            shiftEndTime: empData.singleShift.shiftEndTime
          });
        }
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
      case 'Present': return 'bg-green-100 text-green-800';
      case 'Absent': return 'bg-red-100 text-red-800';
      case 'Half-Day': return 'bg-yellow-100 text-yellow-800';
      case 'Leave': return 'bg-blue-100 text-blue-800';
      case 'Holiday': return 'bg-purple-100 text-purple-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Daily Attendance</h1>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          max={new Date().toISOString().split('T')[0]}
        />
      </div>

      {/* Summary */}
      {summary && (
        <Card className="p-4">
          <h3 className="font-semibold mb-3">Today's Summary</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-9 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-900">{summary.total}</div>
              <div className="text-xs text-gray-600">Total Employees</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-indigo-600">{summary.markedEmployees}</div>
              <div className="text-xs text-gray-600">Marked</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{summary.present}</div>
              <div className="text-xs text-gray-600">Present</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-red-600">{summary.absent}</div>
              <div className="text-xs text-gray-600">Absent</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-600">{summary.halfDay}</div>
              <div className="text-xs text-gray-600">Half Day</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{summary.leave}</div>
              <div className="text-xs text-gray-600">Leave</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-cyan-600">{summary.shift1}</div>
              <div className="text-xs text-gray-600">Shift-1</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">{summary.shift2}</div>
              <div className="text-xs text-gray-600">Shift-2</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-pink-600">{summary.singleShift}</div>
              <div className="text-xs text-gray-600">Single Shift</div>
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
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowSpan="2">#</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowSpan="2">Employee</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowSpan="2">Phone</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowSpan="2">Role</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase" colSpan="6">Shifts</th>
              </tr>
              <tr>
                <th className="px-2 py-2 text-center text-xs font-medium text-cyan-600 bg-cyan-50" colSpan="2">Shift-1 (Morning)</th>
                <th className="px-2 py-2 text-center text-xs font-medium text-orange-600 bg-orange-50" colSpan="2">Shift-2 (Evening)</th>
                <th className="px-2 py-2 text-center text-xs font-medium text-pink-600 bg-pink-50" colSpan="2">Single Shift</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {employees.map((employee, index) => {
                const empData = attendanceData[employee._id] || {};
                return (
                  <tr key={employee._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm">{index + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">{employee.name}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{employee.phone}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800">
                        {employee.role}
                      </span>
                    </td>
                    
                    {/* Shift-1 */}
                    <td className="px-2 py-3 bg-cyan-50 border-l border-cyan-200">
                      <div className="flex flex-col gap-1">
                        <label className="flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            checked={empData.shift1?.enabled || false}
                            onChange={() => handleShiftToggle(employee._id, 'shift1')}
                            className="rounded"
                          />
                          <span className="font-semibold">Enable</span>
                        </label>
                        {empData.shift1?.enabled && (
                          <>
                            <select
                              value={empData.shift1?.status || 'Present'}
                              onChange={(e) => handleStatusChange(employee._id, 'shift1', e.target.value)}
                              className={`px-2 py-1 text-xs rounded ${getStatusColor(empData.shift1?.status || 'Present')}`}
                            >
                              <option value="Present">Present</option>
                              <option value="Absent">Absent</option>
                              <option value="Half-Day">Half Day</option>
                              <option value="Leave">Leave</option>
                              <option value="Holiday">Holiday</option>
                            </select>
                            <div className="flex gap-1">
                              <input
                                type="time"
                                value={empData.shift1?.shiftStartTime || '06:00'}
                                onChange={(e) => handleTimeChange(employee._id, 'shift1', 'shiftStartTime', e.target.value)}
                                className="px-1 py-1 text-xs border rounded w-20"
                              />
                              <input
                                type="time"
                                value={empData.shift1?.shiftEndTime || '14:00'}
                                onChange={(e) => handleTimeChange(employee._id, 'shift1', 'shiftEndTime', e.target.value)}
                                className="px-1 py-1 text-xs border rounded w-20"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-3 bg-cyan-50 border-r border-cyan-200">
                      {empData.shift1?.enabled && (
                        <input
                          type="text"
                          value={empData.shift1?.remarks || ''}
                          onChange={(e) => handleRemarksChange(employee._id, 'shift1', e.target.value)}
                          placeholder="Remarks..."
                          className="px-2 py-1 text-xs border rounded w-full"
                        />
                      )}
                    </td>
                    
                    {/* Shift-2 */}
                    <td className="px-2 py-3 bg-orange-50 border-l border-orange-200">
                      <div className="flex flex-col gap-1">
                        <label className="flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            checked={empData.shift2?.enabled || false}
                            onChange={() => handleShiftToggle(employee._id, 'shift2')}
                            className="rounded"
                          />
                          <span className="font-semibold">Enable</span>
                        </label>
                        {empData.shift2?.enabled && (
                          <>
                            <select
                              value={empData.shift2?.status || 'Present'}
                              onChange={(e) => handleStatusChange(employee._id, 'shift2', e.target.value)}
                              className={`px-2 py-1 text-xs rounded ${getStatusColor(empData.shift2?.status || 'Present')}`}
                            >
                              <option value="Present">Present</option>
                              <option value="Absent">Absent</option>
                              <option value="Half-Day">Half Day</option>
                              <option value="Leave">Leave</option>
                              <option value="Holiday">Holiday</option>
                            </select>
                            <div className="flex gap-1">
                              <input
                                type="time"
                                value={empData.shift2?.shiftStartTime || '14:00'}
                                onChange={(e) => handleTimeChange(employee._id, 'shift2', 'shiftStartTime', e.target.value)}
                                className="px-1 py-1 text-xs border rounded w-20"
                              />
                              <input
                                type="time"
                                value={empData.shift2?.shiftEndTime || '22:00'}
                                onChange={(e) => handleTimeChange(employee._id, 'shift2', 'shiftEndTime', e.target.value)}
                                className="px-1 py-1 text-xs border rounded w-20"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-3 bg-orange-50 border-r border-orange-200">
                      {empData.shift2?.enabled && (
                        <input
                          type="text"
                          value={empData.shift2?.remarks || ''}
                          onChange={(e) => handleRemarksChange(employee._id, 'shift2', e.target.value)}
                          placeholder="Remarks..."
                          className="px-2 py-1 text-xs border rounded w-full"
                        />
                      )}
                    </td>
                    
                    {/* Single Shift */}
                    <td className="px-2 py-3 bg-pink-50 border-l border-pink-200">
                      <div className="flex flex-col gap-1">
                        <label className="flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            checked={empData.singleShift?.enabled || false}
                            onChange={() => handleShiftToggle(employee._id, 'singleShift')}
                            className="rounded"
                            disabled={empData.shift1?.enabled || empData.shift2?.enabled}
                          />
                          <span className="font-semibold">Enable</span>
                        </label>
                        {empData.singleShift?.enabled && (
                          <>
                            <select
                              value={empData.singleShift?.status || 'Present'}
                              onChange={(e) => handleStatusChange(employee._id, 'singleShift', e.target.value)}
                              className={`px-2 py-1 text-xs rounded ${getStatusColor(empData.singleShift?.status || 'Present')}`}
                            >
                              <option value="Present">Present</option>
                              <option value="Absent">Absent</option>
                              <option value="Half-Day">Half Day</option>
                              <option value="Leave">Leave</option>
                              <option value="Holiday">Holiday</option>
                            </select>
                            <div className="flex gap-1">
                              <input
                                type="time"
                                value={empData.singleShift?.shiftStartTime || '08:00'}
                                onChange={(e) => handleTimeChange(employee._id, 'singleShift', 'shiftStartTime', e.target.value)}
                                className="px-1 py-1 text-xs border rounded w-20"
                              />
                              <input
                                type="time"
                                value={empData.singleShift?.shiftEndTime || '18:00'}
                                onChange={(e) => handleTimeChange(employee._id, 'singleShift', 'shiftEndTime', e.target.value)}
                                className="px-1 py-1 text-xs border rounded w-20"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-3 bg-pink-50 border-r border-pink-200">
                      {empData.singleShift?.enabled && (
                        <input
                          type="text"
                          value={empData.singleShift?.remarks || ''}
                          onChange={(e) => handleRemarksChange(employee._id, 'singleShift', e.target.value)}
                          placeholder="Remarks..."
                          className="px-2 py-1 text-xs border rounded w-full"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex justify-end">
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
