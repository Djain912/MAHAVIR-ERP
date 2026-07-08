/**
 * Attendance Model
 * Tracks daily attendance for drivers and loaders
 * Supports polymorphic employee references (Driver or Loader)
 */

import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema({
  // Employee reference - can be Driver or Loader
  employeeId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'employeeType'
  },
  
  // Employee type discriminator
  employeeType: {
    type: String,
    enum: ['Driver', 'Loader'],
    required: true,
    default: 'Driver'
  },
  
  // Attendance date
  date: {
    type: Date,
    required: true
  },
  
  // Shift information (Shift-1 or Shift-2)
  shift: {
    type: String,
    enum: ['Shift-1', 'Shift-2'],
    required: true
  },
  
  // Status: Present, Absent, Half-Day, Leave
  status: {
    type: String,
    enum: ['Present', 'Absent', 'Half-Day', 'Leave', 'Holiday'],
    required: true,
    default: 'Present'
  },
  
  // Check-in time (optional)
  checkInTime: {
    type: Date
  },
  
  // Check-out time (optional)
  checkOutTime: {
    type: Date
  },
  
  // Working hours calculated
  workingHours: {
    type: Number,
    default: 0
  },
  
  // Leave type if status is Leave
  leaveType: {
    type: String,
    enum: ['Sick', 'Casual', 'Paid', 'Unpaid'],
    required: function() {
      return this.status === 'Leave';
    }
  },
  
  // Remarks/Notes
  remarks: {
    type: String,
    trim: true
  },
  
  // Marked by (Admin/Supervisor)
  markedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  
  // Auto-marked or manually marked
  isAutoMarked: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Compound index to prevent duplicate entries for same employee on same date and shift
// Changed: Now allows multiple entries per day (for 2 shifts)
attendanceSchema.index({ employeeId: 1, date: 1, shift: 1 }, { unique: true });

// Index for date range queries
attendanceSchema.index({ date: 1 });

// Index for shift-based queries
attendanceSchema.index({ shift: 1 });

// Index for salary range calculations (employeeId + date range, without shift key)
attendanceSchema.index({ employeeId: 1, date: 1 });

// Indexes for scaling — list Driver vs Loader records, filter by status
attendanceSchema.index({ employeeType: 1, date: -1 }); // All Driver or Loader records by date
attendanceSchema.index({ status: 1, date: -1 }); // Absent/present filter across date range
attendanceSchema.index({ employeeId: 1, date: -1, status: 1 }); // Employee attendance with status filter

// Static method to mark attendance (Two-shift support, multi-type)
attendanceSchema.statics.markAttendance = async function(employeeId, date, status, markedBy, remarks = '', shift, employeeType = 'Driver') {
  if (!shift) {
    throw new Error('Shift is required (Shift-1 or Shift-2)');
  }
  
  const dateStr = typeof date === 'string' ? date.split('T')[0] : new Date(date).toISOString().split('T')[0];
  const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
  const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);
  
  const attendance = await this.findOneAndUpdate(
    { employeeId, date: { $gte: startOfDay, $lte: endOfDay }, shift },
    {
      status,
      markedBy,
      remarks,
      date: startOfDay,
      shift,
      employeeType
    },
    { upsert: true, new: true }
  ).populate('employeeId', 'name phone role salary shiftCount');
  
  return attendance;
};

// Static method to get attendance summary for employee
attendanceSchema.statics.getEmployeeSummary = async function(employeeId, startDate, endDate) {
  const startStr = typeof startDate === 'string' ? startDate.split('T')[0] : new Date(startDate).toISOString().split('T')[0];
  const endStr = typeof endDate === 'string' ? endDate.split('T')[0] : new Date(endDate).toISOString().split('T')[0];
  const start = new Date(`${startStr}T00:00:00.000Z`);
  const end = new Date(`${endStr}T23:59:59.999Z`);
  
  const attendance = await this.find({
    employeeId,
    date: { $gte: start, $lte: end }
  }).sort({ date: 1 });
  
  const summary = {
    totalDays: 0,
    present: 0,
    absent: 0,
    halfDay: 0,
    leave: 0,
    holiday: 0,
    workingDays: 0
  };

  // Group by date string (YYYY-MM-DD) — use local date components to avoid UTC timezone shift
  const recordsByDate = {};
  attendance.forEach(record => {
    const d = new Date(record.date);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!recordsByDate[dateStr]) {
      recordsByDate[dateStr] = [];
    }
    recordsByDate[dateStr].push(record.status);
  });
  
  // Helper to determine combined status
  const getCombinedStatus = (statuses) => {
    if (statuses.length === 1) return statuses[0];
    
    const hasPresent = statuses.includes('Present');
    const hasAbsent = statuses.includes('Absent');
    const hasHalfDay = statuses.includes('Half-Day');
    const hasLeave = statuses.includes('Leave');
    const hasHoliday = statuses.includes('Holiday');
    
    if (statuses.every(s => s === 'Present')) return 'Present';
    if (statuses.every(s => s === 'Absent')) return 'Absent';
    if (statuses.every(s => s === 'Holiday')) return 'Holiday';
    if (statuses.every(s => s === 'Leave')) return 'Leave';
    if (statuses.every(s => s === 'Half-Day')) return 'Half-Day';
    
    // Mixed:
    if (hasPresent && hasAbsent) return 'Half-Day';
    if (hasPresent && hasHalfDay) return 'Half-Day';
    if (hasPresent && (hasLeave || hasHoliday)) return 'Half-Day';
    if (hasAbsent && hasHalfDay) return 'Half-Day';
    if (hasAbsent && (hasHoliday || hasLeave)) return 'Absent';
    
    if (hasPresent) return 'Present';
    if (hasHalfDay) return 'Half-Day';
    if (hasLeave) return 'Leave';
    if (hasHoliday) return 'Holiday';
    return 'Absent';
  };
  
  // Calculate summary counts using daily combined status
  Object.values(recordsByDate).forEach(statuses => {
    const dailyStatus = getCombinedStatus(statuses);
    summary.totalDays++;
    summary[dailyStatus.toLowerCase().replace('-', '')]++;
    if (dailyStatus === 'Present') {
      summary.workingDays++;
    } else if (dailyStatus === 'Half-Day') {
      summary.workingDays += 0.5;
    }
  });
  
  return { attendance, summary };
};

// Static method to get monthly attendance report (multi-type support)
attendanceSchema.statics.getMonthlyReport = async function(year, month) {
  const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  
  const attendance = await this.find({
    date: { $gte: startDate, $lte: endDate }
  }).lean();
  
  // Group by employee and then date
  const employeeData = {};
  attendance.forEach(record => {
    const empId = record.employeeId.toString();
    if (!employeeData[empId]) {
      employeeData[empId] = {
        employeeId: record.employeeId,
        employeeType: record.employeeType,
        dailyAttendance: {} // YYYY-MM-DD -> { shift1, shift2 }
      };
    }
    
    const recDate = new Date(record.date);
    const dateStr = `${recDate.getFullYear()}-${String(recDate.getMonth() + 1).padStart(2, '0')}-${String(recDate.getDate()).padStart(2, '0')}`;
    if (!employeeData[empId].dailyAttendance[dateStr]) {
      employeeData[empId].dailyAttendance[dateStr] = {};
    }
    
    if (record.shift === 'Shift-1') {
      employeeData[empId].dailyAttendance[dateStr].shift1 = record;
    } else {
      employeeData[empId].dailyAttendance[dateStr].shift2 = record;
    }
  });
  
  // Helper to determine combined status
  const getCombinedStatus = (statuses) => {
    if (statuses.length === 1) return statuses[0];
    
    const hasPresent = statuses.includes('Present');
    const hasAbsent = statuses.includes('Absent');
    const hasHalfDay = statuses.includes('Half-Day');
    const hasLeave = statuses.includes('Leave');
    const hasHoliday = statuses.includes('Holiday');
    
    if (statuses.every(s => s === 'Present')) return 'Present';
    if (statuses.every(s => s === 'Absent')) return 'Absent';
    if (statuses.every(s => s === 'Holiday')) return 'Holiday';
    if (statuses.every(s => s === 'Leave')) return 'Leave';
    if (statuses.every(s => s === 'Half-Day')) return 'Half-Day';
    
    // Mixed:
    if (hasPresent && hasAbsent) return 'Half-Day';
    if (hasPresent && hasHalfDay) return 'Half-Day';
    if (hasPresent && (hasLeave || hasHoliday)) return 'Half-Day';
    if (hasAbsent && hasHalfDay) return 'Half-Day';
    if (hasAbsent && (hasHoliday || hasLeave)) return 'Absent';
    
    if (hasPresent) return 'Present';
    if (hasHalfDay) return 'Half-Day';
    if (hasLeave) return 'Leave';
    if (hasHoliday) return 'Holiday';
    return 'Absent';
  };
  
  // Compute summary stats for each employee
  const report = [];
  for (const [empIdStr, data] of Object.entries(employeeData)) {
    let present = 0, absent = 0, halfDay = 0, leave = 0, holiday = 0;
    const dailyRecordsForFE = [];
    
    for (const [dateStr, shifts] of Object.entries(data.dailyAttendance)) {
      const statuses = [];
      if (shifts.shift1) statuses.push(shifts.shift1.status);
      if (shifts.shift2) statuses.push(shifts.shift2.status);
      
      const combinedStatus = getCombinedStatus(statuses);


      if (combinedStatus === 'Present') present++;
      else if (combinedStatus === 'Absent') absent++;
      else if (combinedStatus === 'Half-Day') halfDay++;
      else if (combinedStatus === 'Leave') leave++;
      else if (combinedStatus === 'Holiday') holiday++;
      
      dailyRecordsForFE.push({
        date: dateStr,
        shift1: shifts.shift1 ? { status: shifts.shift1.status, remarks: shifts.shift1.remarks } : null,
        shift2: shifts.shift2 ? { status: shifts.shift2.status, remarks: shifts.shift2.remarks } : null
      });
    }

    
    report.push({
      _id: data.employeeId,
      employeeType: data.employeeType,
      present,
      absent,
      halfDay,
      leave,
      holiday,
      totalWorkingDays: present + (halfDay * 0.5),
      dailyAttendance: dailyRecordsForFE
    });
  }
  
  // Populate employee details from correct collection
  const populatedAttendance = [];
  for (const record of report) {
    const collectionName = record.employeeType === 'Loader' ? 'loaders' : 'drivers';
    const projection = collectionName === 'loaders'
      ? { name: 1, phone: 1, salary: 1, salaryType: 1, monthlySalary: 1, dailyWage: 1, shiftCount: 1 }
      : { name: 1, phone: 1, role: 1, salary: 1, dailyWage: 1, commissionPerUnit: 1 };
    const employeeData = await mongoose.connection.db.collection(collectionName).findOne(
      { _id: record._id },
      { projection }
    );
    
    if (employeeData) {
      populatedAttendance.push({
        ...record,
        employee: employeeData
      });
    }
  }
  
  return populatedAttendance;
};

const Attendance = mongoose.model('Attendance', attendanceSchema);

export default Attendance;
