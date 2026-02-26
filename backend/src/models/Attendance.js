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
  
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);
  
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
  const attendance = await this.find({
    employeeId,
    date: { $gte: new Date(startDate), $lte: new Date(endDate) }
  }).sort({ date: 1 });
  
  const summary = {
    totalDays: attendance.length,
    present: 0,
    absent: 0,
    halfDay: 0,
    leave: 0,
    holiday: 0,
    workingDays: 0
  };
  
  attendance.forEach(record => {
    summary[record.status.toLowerCase().replace('-', '')]++;
    if (record.status === 'Present') {
      summary.workingDays++;
    } else if (record.status === 'Half-Day') {
      summary.workingDays += 0.5;
    }
  });
  
  return { attendance, summary };
};

// Static method to get monthly attendance report (multi-type support)
attendanceSchema.statics.getMonthlyReport = async function(year, month) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59, 999);
  
  const attendance = await this.aggregate([
    {
      $match: {
        date: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: { employeeId: '$employeeId', employeeType: '$employeeType' },
        present: {
          $sum: { $cond: [{ $eq: ['$status', 'Present'] }, 1, 0] }
        },
        absent: {
          $sum: { $cond: [{ $eq: ['$status', 'Absent'] }, 1, 0] }
        },
        halfDay: {
          $sum: { $cond: [{ $eq: ['$status', 'Half-Day'] }, 1, 0] }
        },
        leave: {
          $sum: { $cond: [{ $eq: ['$status', 'Leave'] }, 1, 0] }
        },
        holiday: {
          $sum: { $cond: [{ $eq: ['$status', 'Holiday'] }, 1, 0] }
        },
        totalWorkingDays: {
          $sum: {
            $cond: [
              { $eq: ['$status', 'Present'] }, 1,
              { $cond: [{ $eq: ['$status', 'Half-Day'] }, 0.5, 0] }
            ]
          }
        }
      }
    }
  ]);
  
  // Resolve employee details from correct collection
  const populatedAttendance = [];
  for (const record of attendance) {
    const collectionName = record._id.employeeType === 'Loader' ? 'loaders' : 'drivers';
    const projection = collectionName === 'loaders'
      ? { name: 1, phone: 1, salary: 1, salaryType: 1, monthlySalary: 1, dailyWage: 1, shiftCount: 1 }
      : { name: 1, phone: 1, role: 1, salary: 1, dailyWage: 1, commissionPerUnit: 1 };
    const employeeData = await mongoose.connection.db.collection(collectionName).findOne(
      { _id: record._id.employeeId },
      { projection }
    );
    
    if (employeeData) {
      populatedAttendance.push({
        ...record,
        _id: record._id.employeeId,
        employeeType: record._id.employeeType,
        employee: employeeData
      });
    }
  }
  
  return populatedAttendance;
};

const Attendance = mongoose.model('Attendance', attendanceSchema);

export default Attendance;
