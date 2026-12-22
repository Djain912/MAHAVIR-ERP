/**
 * Attendance Controller
 * Handles attendance marking and reports for Drivers and Loaders
 */

import Attendance from '../models/Attendance.js';
import Driver from '../models/Driver.js';
import Loader from '../models/Loader.js';
import mongoose from 'mongoose';
import {
  getMonthlyMarking, previewMonthlyMarking, saveMonthlyMarking, getMonthlyAttendanceProfile,
  addMonthlyAttendanceRemark, deleteMonthlyAttendanceRemark
} from '../services/monthlyAttendanceService.js';

export const getMonthlyEmployeeProfile = async (req, res) => {
  try {
    res.json(await getMonthlyAttendanceProfile(req.params.month, req.params.employeeId));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const addMonthlyEmployeeRemark = async (req, res) => {
  try {
    res.status(201).json(await addMonthlyAttendanceRemark(
      req.params.month, req.params.employeeId, req.body.text, req.user._id
    ));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const deleteMonthlyEmployeeRemark = async (req, res) => {
  try {
    const { month, employeeId, remarkId } = req.params;
    res.json(await deleteMonthlyAttendanceRemark(month, employeeId, remarkId));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const getMonthlyMarkingRoster = async (req, res) => {
  try {
    res.json(await getMonthlyMarking(req.query.month));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const previewMonthlyAttendance = async (req, res) => {
  try {
    res.json(await previewMonthlyMarking(req.body.month, req.body.entries));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const saveMonthlyAttendance = async (req, res) => {
  try {
    const { month, entries, token } = req.body;
    res.json(await saveMonthlyMarking(month, entries, token, req.user._id));
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'Attendance changed during saving. Refresh the month before trying again.' });
    }
    res.status(400).json({ error: error.message });
  }
};

/**
 * Mark daily attendance
 * POST /api/attendance/mark
 */
export const markAttendance = async (req, res) => {
  try {
    const { employeeId, date, status, remarks, shift, employeeType } = req.body;
    const markedBy = req.user.id;
    const type = employeeType || 'Driver';
    
    // Validate employee exists in correct collection
    let employee;
    if (type === 'Loader') {
      employee = await Loader.findById(employeeId);
    } else {
      employee = await Driver.findById(employeeId);
    }
    
    if (!employee) {
      return res.status(404).json({ error: `${type} not found` });
    }
    
    // Validate shift
    if (!shift || !['Shift-1', 'Shift-2'].includes(shift)) {
      return res.status(400).json({ error: 'Valid shift is required (Shift-1 or Shift-2)' });
    }
    
    const attendance = await Attendance.markAttendance(
      employeeId,
      date,
      status,
      markedBy,
      remarks,
      shift,
      type
    );
    
    res.json(attendance);
  } catch (error) {
    console.error('Error marking attendance:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Bulk mark attendance for multiple employees (drivers + loaders)
 * POST /api/attendance/bulk-mark
 */
export const bulkMarkAttendance = async (req, res) => {
  try {
    const { date, attendanceRecords } = req.body;
    // attendanceRecords = [{ employeeId, status, remarks, shift, employeeType }, ...]
    
    const markedBy = req.user.id;

    // Validate all records up-front (no DB calls)
    const validRecords = [];
    const errorResults = [];
    for (const record of attendanceRecords) {
      if (!record.shift || !['Shift-1', 'Shift-2'].includes(record.shift)) {
        errorResults.push({ 
          success: false, 
          employeeId: record.employeeId, 
          error: 'Valid shift is required (Shift-1 or Shift-2)' 
        });
        continue;
      }
      validRecords.push(record);
    }

    if (validRecords.length === 0) {
      return res.json({ results: errorResults });
    }

    // Build date boundaries once (normalized to UTC to avoid server timezone offset conflicts)
    const dateStr = typeof date === 'string' ? date.split('T')[0] : new Date(date).toISOString().split('T')[0];
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    // Single bulkWrite instead of N sequential findOneAndUpdate calls
    const bulkOps = validRecords.map(record => {
      const empId = new mongoose.Types.ObjectId(record.employeeId);
      const markedByObj = markedBy ? new mongoose.Types.ObjectId(markedBy) : null;
      return {
        updateOne: {
          filter: {
            employeeId: empId,
            date: { $gte: startOfDay, $lte: endOfDay },
            shift: record.shift
          },
          update: {
            $set: {
              status: record.status,
              markedBy: markedByObj,
              remarks: record.remarks || '',
              date: startOfDay,
              shift: record.shift,
              employeeType: record.employeeType || 'Driver',
              employeeId: empId
            }
          },
          upsert: true
        }
      };
    });

    const bulkResult = await Attendance.bulkWrite(bulkOps, { ordered: false });

    // Return compact success response (frontend already has employee details)
    const results = [
      ...validRecords.map(r => ({ success: true, employeeId: r.employeeId, shift: r.shift, status: r.status })),
      ...errorResults
    ];

    res.json({
      results,
      bulkSummary: {
        matched: bulkResult.matchedCount,
        modified: bulkResult.modifiedCount,
        upserted: bulkResult.upsertedCount
      }
    });
  } catch (error) {
    console.error('Error in bulk attendance marking:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get attendance for a specific date (includes both Drivers and Loaders)
 * GET /api/attendance/daily?date=2025-10-25&type=all|drivers|loaders
 */
export const getDailyAttendance = async (req, res) => {
  try {
    const { date, type } = req.query;
    
    // Normalize to UTC to avoid server timezone offset conflicts
    const dateStr = typeof date === 'string' ? date.split('T')[0] : new Date(date).toISOString().split('T')[0];
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);
    
    // Build query based on type filter
    const attendanceQuery = { date: { $gte: startOfDay, $lte: endOfDay } };
    if (type === 'drivers') {
      attendanceQuery.employeeType = 'Driver';
    } else if (type === 'loaders') {
      attendanceQuery.employeeType = 'Loader';
    }
    
    const attendance = await Attendance.find(attendanceQuery)
      .sort({ employeeType: 1, shift: 1 })
      .lean();
    
    // Batch-populate employees from correct collections (replaces N sequential findById calls)
    const driverIds = [...new Set(attendance.filter(r => r.employeeType !== 'Loader').map(r => r.employeeId.toString()))];
    const loaderIds = [...new Set(attendance.filter(r => r.employeeType === 'Loader').map(r => r.employeeId.toString()))];
    
    const [driverDocs, loaderDocs, allDrivers, allLoaders] = await Promise.all([
      driverIds.length > 0 ? Driver.find({ _id: { $in: driverIds } }).select('name phone role salary active').lean() : [],
      loaderIds.length > 0 ? Loader.find({ _id: { $in: loaderIds } }).select('name phone salary shiftCount sundayWorking active').lean() : [],
      (type !== 'loaders') ? Driver.find({ active: true }).select('name phone role salary dailyWage commissionPerUnit').lean() : [],
      (type !== 'drivers') ? Loader.find({ active: true }).select('name phone salary salaryType monthlySalary dailyWage shiftCount sundayWorking').lean() : []
    ]);

    // Build lookup maps
    const driverMap = {};
    driverDocs.forEach(d => { driverMap[d._id.toString()] = d; });
    const loaderMap = {};
    loaderDocs.forEach(l => { loaderMap[l._id.toString()] = l; });

    // Assign populated employee to each record
    for (const record of attendance) {
      const empIdStr = record.employeeId.toString();
      record.employeeId = record.employeeType === 'Loader' ? loaderMap[empIdStr] : driverMap[empIdStr];
    }

    // Filter out records where employee no longer exists
    const validAttendance = attendance.filter(a => a.employeeId);
    
    // Add employeeType tag for frontend
    const taggedDrivers = allDrivers.map(d => ({ ...d, employeeType: 'Driver', shiftCount: 1 }));
    const taggedLoaders = allLoaders.map(l => ({ ...l, employeeType: 'Loader' }));
    const allEmployees = [...taggedDrivers, ...taggedLoaders];
    
    // Group attendance by employee and shift
    const attendanceByEmployee = {};
    validAttendance.forEach(a => {
      const empId = a.employeeId._id.toString();
      if (!attendanceByEmployee[empId]) {
        attendanceByEmployee[empId] = {
          employee: { ...a.employeeId, employeeType: a.employeeType },
          employeeType: a.employeeType,
          shifts: []
        };
      }
      attendanceByEmployee[empId].shifts.push({
        shift: a.shift,
        status: a.status,
        checkInTime: a.checkInTime,
        checkOutTime: a.checkOutTime,
        workingHours: a.workingHours,
        remarks: a.remarks,
        _id: a._id
      });
    });
    
    // Find employees without attendance marked
    const markedEmployeeIds = validAttendance.map(a => a.employeeId._id.toString());
    const uniqueMarkedEmployeeIds = [...new Set(markedEmployeeIds)];
    const unmarkedEmployees = allEmployees.filter(
      emp => !uniqueMarkedEmployeeIds.includes(emp._id.toString())
    );

    // Calculate unique employee counts
    let presentCount = 0;
    let absentCount = 0;
    let halfDayCount = 0;
    let leaveCount = 0;
    let holidayCount = 0;

    Object.values(attendanceByEmployee).forEach(empRecord => {
      const statuses = empRecord.shifts.map(s => s.status);
      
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
      
      if (dailyStatus === 'Present') presentCount++;
      else if (dailyStatus === 'Absent') absentCount++;
      else if (dailyStatus === 'Half-Day') halfDayCount++;
      else if (dailyStatus === 'Leave') leaveCount++;
      else if (dailyStatus === 'Holiday') holidayCount++;
    });
    
    res.json({
      date: startOfDay,
      marked: validAttendance,
      attendanceByEmployee: Object.values(attendanceByEmployee),
      unmarked: unmarkedEmployees,
      allEmployees,
      summary: {
        totalDrivers: allDrivers.length,
        totalLoaders: allLoaders.length,
        total: allEmployees.length,
        markedEmployees: uniqueMarkedEmployeeIds.length,
        totalShifts: validAttendance.length,
        unmarked: unmarkedEmployees.length,
        present: presentCount,
        absent: absentCount,
        halfDay: halfDayCount,
        leave: leaveCount,
        holiday: holidayCount,
        shift1: validAttendance.filter(a => a.shift === 'Shift-1').length,
        shift2: validAttendance.filter(a => a.shift === 'Shift-2').length
      }
    });
  } catch (error) {
    console.error('Error fetching daily attendance:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get employee attendance summary (supports both Driver and Loader)
 * GET /api/attendance/employee/:employeeId?startDate=2025-10-01&endDate=2025-10-31&employeeType=Driver
 */
export const getEmployeeAttendance = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { startDate, endDate, employeeType } = req.query;
    const type = employeeType || 'Driver';
    
    let employee;
    if (type === 'Loader') {
      employee = await Loader.findById(employeeId).select('name phone salary shiftCount');
    } else {
      employee = await Driver.findById(employeeId).select('name phone role salary');
    }
    
    if (!employee) {
      return res.status(404).json({ error: `${type} not found` });
    }
    
    const { attendance, summary } = await Attendance.getEmployeeSummary(
      employeeId,
      startDate,
      endDate
    );
    
    res.json({
      employee: { ...employee.toObject(), employeeType: type },
      attendance,
      summary,
      dateRange: { startDate, endDate }
    });
  } catch (error) {
    console.error('Error fetching employee attendance:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get monthly attendance report
 * GET /api/attendance/monthly?month=10&year=2025
 */
export const getMonthlyReport = async (req, res) => {
  try {
    const { month, year } = req.query;
    
    const report = await Attendance.getMonthlyReport(
      parseInt(year),
      parseInt(month)
    );
    
    res.json({
      month: parseInt(month),
      year: parseInt(year),
      report
    });
  } catch (error) {
    console.error('Error fetching monthly report:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Update attendance (supports both Driver and Loader)
 * PUT /api/attendance/:id
 */
export const updateAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, remarks, shift } = req.body;
    
    const updateData = { status, remarks };
    if (shift) {
      if (!['Shift-1', 'Shift-2'].includes(shift)) {
        return res.status(400).json({ error: 'Valid shift is required (Shift-1 or Shift-2)' });
      }
      updateData.shift = shift;
    }
    
    const attendance = await Attendance.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    );
    
    if (!attendance) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }
    
    // Manually populate from correct collection
    let employee;
    if (attendance.employeeType === 'Loader') {
      employee = await Loader.findById(attendance.employeeId).select('name phone shiftCount salary');
    } else {
      employee = await Driver.findById(attendance.employeeId).select('name phone role salary');
    }
    
    const result = attendance.toObject();
    result.employeeId = employee || { _id: attendance.employeeId, name: 'Unknown' };
    
    res.json(result);
  } catch (error) {
    console.error('Error updating attendance:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Delete attendance record
 * DELETE /api/attendance/:id
 */
export const deleteAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    
    const attendance = await Attendance.findByIdAndDelete(id);
    
    if (!attendance) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }
    
    res.json({ message: 'Attendance record deleted successfully' });
  } catch (error) {
    console.error('Error deleting attendance:', error);
    res.status(500).json({ error: error.message });
  }
};

export default {
  markAttendance,
  bulkMarkAttendance,
  getDailyAttendance,
  getEmployeeAttendance,
  getMonthlyReport,
  updateAttendance,
  deleteAttendance
};
