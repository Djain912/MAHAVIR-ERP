/**
 * Salary Management Controller
 * Handles comprehensive salary operations including advances, leaves, and slip generation
 */

import mongoose from 'mongoose';
import SalarySlip from '../models/SalarySlip.js';
import SalaryAdvance from '../models/SalaryAdvance.js';
import Leave from '../models/Leave.js';
import Driver from '../models/Driver.js';
import Loader from '../models/Loader.js';
import Attendance from '../models/Attendance.js';
import CashCollection from '../models/CashCollection.js';
import DriverLoad from '../models/DriverLoad.js';
import Expense from '../models/Expense.js';
import CashManagement from '../models/CashManagement.js';
import ManualCashEntry from '../models/ManualCashEntry.js';
import { getCashAllocations, getDriverMonthlyStats } from '../services/cashCollectionService.js';
import {
  getDriverRateForMonth,
  getLatestDriverRate,
  getLatestRateEffectiveMonth,
  getMonthlyRateSchedule
} from '../utils/salaryRateSchedule.js';
import {
  getLatestLoaderRate,
  getLatestLoaderRateEffectiveMonth,
  getLoaderRateForMonth,
  getMonthlyLoaderRateSchedule
} from '../utils/loaderSalaryRateSchedule.js';

const NOTE_DENOMINATION_KEYS = ['note2000', 'note500', 'note200', 'note100', 'note50', 'note20', 'note10'];
const CARRY_FORWARD_REMARK = '__CARRY_FORWARD__';
const NOTE_DENOMINATION_VALUES = {
  note2000: 2000,
  note500: 500,
  note200: 200,
  note100: 100,
  note50: 50,
  note20: 20,
  note10: 10
};

const normalizeDenominations = (input = {}) => {
  const normalized = {
    note2000: 0,
    note500: 0,
    note200: 0,
    note100: 0,
    note50: 0,
    note20: 0,
    note10: 0,
    coins: 0
  };

  NOTE_DENOMINATION_KEYS.forEach((key) => {
    normalized[key] = Math.max(0, parseInt(input[key], 10) || 0);
  });

  normalized.coins = Math.max(0, parseFloat(input.coins) || 0);
  return normalized;
};

const calculateDenominationTotal = (denominations = {}) => {
  const notesTotal = NOTE_DENOMINATION_KEYS.reduce((sum, key) => {
    return sum + ((denominations[key] || 0) * NOTE_DENOMINATION_VALUES[key]);
  }, 0);

  return notesTotal + (parseFloat(denominations.coins) || 0);
};

const isAdvanceApplicableForPeriod = (advance, month, year) => {
  if (!advance?.advanceDate) return true;

  const advanceDate = new Date(advance.advanceDate);
  if (Number.isNaN(advanceDate.getTime())) return true;

  // Shift to IST (UTC + 5:30)
  const istDate = new Date(advanceDate.getTime() + (5.5 * 60 * 60 * 1000));
  const istYear = istDate.getUTCFullYear();
  const istMonth = istDate.getUTCMonth() + 1;

  if (istYear < year) return true;
  if (istYear > year) return false;
  return istMonth <= month;
};

const buildCashManagementDenominations = (denominations = {}) => {
  return NOTE_DENOMINATION_KEYS
    .filter((key) => (denominations[key] || 0) > 0)
    .map((key) => ({
      note: NOTE_DENOMINATION_VALUES[key],
      count: denominations[key],
      amount: denominations[key] * NOTE_DENOMINATION_VALUES[key]
    }));
};

const getAvailableCashDenominations = async () => {
  const collected = {
    note2000: 0, note500: 0, note200: 0, note100: 0,
    note50: 0, note20: 0, note10: 0
  };

  const used = {
    note2000: 0, note500: 0, note200: 0, note100: 0,
    note50: 0, note20: 0, note10: 0
  };

  const allocations = await getCashAllocations({});
  const rawItems = allocations?.items || [];

  const noteValueToKey = {
    2000: 'note2000',
    500: 'note500',
    200: 'note200',
    100: 'note100',
    50: 'note50',
    20: 'note20',
    10: 'note10'
  };

  let totalCoinsCollected = 0;
  for (const item of rawItems) {
    for (const denom of item.denominations || []) {
      const key = noteValueToKey[Number(denom.noteValue)];
      if (key) collected[key] += Number(denom.noteCount) || 0;
    }
    totalCoinsCollected += Number(item.coins) || 0;
  }

  const driverIds = await Driver.distinct('_id', { role: 'Driver' });

  const cashExpenses = await Expense.find({
    paymentMode: 'Cash',
    status: { $ne: 'Rejected' },
    $and: [
      { createdBy: { $nin: driverIds } },
      { remarks: { $not: /auto-created from cash collection bifurcation/i } },
      { description: { $not: /from driver collection/i } }
    ]
  }).select('denominations').lean();

  let totalCoinsUsed = 0;
  for (const expense of cashExpenses) {
    if (expense.denominations) {
      for (const key of NOTE_DENOMINATION_KEYS) {
        used[key] += expense.denominations[key] || 0;
      }
      if (expense.denominations.coins !== undefined && expense.denominations.coins > 0) {
        totalCoinsUsed += parseFloat(expense.denominations.coins) || 0;
      } else {
        totalCoinsUsed += (expense.denominations.coin10 || 0) * 10;
        totalCoinsUsed += (expense.denominations.coin5 || 0) * 5;
        totalCoinsUsed += (expense.denominations.coin2 || 0) * 2;
        totalCoinsUsed += (expense.denominations.coin1 || 0) * 1;
      }
    }
  }

  const available = {};
  NOTE_DENOMINATION_KEYS.forEach((key) => {
    available[key] = Math.max(0, (collected[key] || 0) - (used[key] || 0));
  });
  available.coins = Math.max(0, totalCoinsCollected - totalCoinsUsed);

  return available;
};

const validateCashDenominations = async (cashDenominations, amount) => {
  const normalized = normalizeDenominations(cashDenominations);
  const denominationsTotal = calculateDenominationTotal(normalized);
  if (Math.round(denominationsTotal) !== Math.round(amount)) {
    throw new Error(`Cash denominations total (₹${denominationsTotal}) must match paid amount (₹${amount})`);
  }

  const available = await getAvailableCashDenominations();

  for (const key of NOTE_DENOMINATION_KEYS) {
    if ((normalized[key] || 0) > (available[key] || 0)) {
      throw new Error(`Insufficient ${key.replace('note', '₹')} notes. Available: ${available[key] || 0}`);
    }
  }

  if ((normalized.coins || 0) > (available.coins || 0)) {
    throw new Error(`Insufficient coins. Available: ₹${available.coins || 0}`);
  }

  return normalized;
};

const validateIncomingCashDenominations = (cashDenominations, amount) => {
  const normalized = normalizeDenominations(cashDenominations);
  const denominationsTotal = calculateDenominationTotal(normalized);

  if (Math.round(denominationsTotal) !== Math.round(amount)) {
    throw new Error(`Cash denominations total (₹${denominationsTotal}) must match amount (₹${amount})`);
  }

  return normalized;
};

const buildManualEntryDenominations = (denominations = {}) => {
  return NOTE_DENOMINATION_KEYS
    .filter((key) => (denominations[key] || 0) > 0)
    .map((key) => ({
      noteValue: NOTE_DENOMINATION_VALUES[key],
      noteCount: denominations[key],
      totalAmount: denominations[key] * NOTE_DENOMINATION_VALUES[key]
    }));
};

const createSalaryExpenseEntry = async ({
  amount,
  paymentMode,
  paymentReference,
  employeeName,
  employeeType,
  month,
  year,
  cashDenominations,
  userId,
  paymentDate
}) => {
  // Use the user-specified payment date (backdate support); fall back to now
  const expenseDate = paymentDate ? new Date(paymentDate) : new Date();
  const expense = await Expense.create({
    date: expenseDate,
    category: 'Salary',
    subCategory: `${employeeType || 'Employee'} Salary`,
    description: `Salary paid to ${employeeName || 'Employee'} for ${month}/${year}`,
    amount,
    paymentMode,
    paymentReference: paymentReference || '',
    paidTo: employeeName || 'Employee',
    remarks: `Auto-created from salary payment (${month}/${year})`,
    status: 'Approved',
    denominations: paymentMode === 'Cash' ? cashDenominations : undefined,
    createdBy: userId
  });

  if (paymentMode === 'Cash' && amount > 0) {
    await CashManagement.create({
      expenseId: expense._id,
      transactionType: 'Expense',
      amount,
      collectionDate: expenseDate,
      source: 'Expense Deduction',
      reconciliationStatus: 'Verified',
      denominations: buildCashManagementDenominations(cashDenominations),
      coins: cashDenominations?.coins || 0,
      remarks: `Salary payment: ${employeeName || 'Employee'} (${month}/${year})`,
      createdBy: userId
    });
  }

  return expense;
};

const createAdvanceExpenseEntry = async ({
  amount,
  paymentMode,
  paymentReference,
  employeeName,
  employeeType,
  cashDenominations,
  userId,
  advanceId
}) => {
  const expense = await Expense.create({
    date: new Date(),
    category: 'Salary',
    subCategory: `${employeeType || 'Employee'} Advance`,
    description: `Advance paid to ${employeeName || 'Employee'}`,
    amount,
    paymentMode,
    paymentReference: paymentReference || '',
    paidTo: employeeName || 'Employee',
    remarks: `Auto-created from salary advance (${advanceId})`,
    status: 'Approved',
    denominations: paymentMode === 'Cash' ? cashDenominations : undefined,
    createdBy: userId
  });

  if (paymentMode === 'Cash' && amount > 0) {
    await CashManagement.create({
      expenseId: expense._id,
      transactionType: 'Expense',
      amount,
      collectionDate: new Date(),
      source: 'Expense Deduction',
      reconciliationStatus: 'Verified',
      denominations: buildCashManagementDenominations(cashDenominations),
      coins: cashDenominations?.coins || 0,
      remarks: `Salary advance payment: ${employeeName || 'Employee'}`,
      createdBy: userId
    });
  }

  return expense;
};

const buildSlipFromSettlementSnapshot = ({
  employeeId,
  employeeType,
  month,
  year,
  generatedBy,
  snapshot = {}
}) => {
  const attendance = snapshot.attendance || {};
  const leaveDetails = snapshot.leaveDetails || {};
  const earnings = snapshot.earnings || {};
  const deductions = snapshot.deductions || {};

  return new SalarySlip({
    employeeId,
    employeeType,
    month,
    year,
    generatedBy,
    salaryCalcType: snapshot.salaryCalcType || 'monthly',
    basicSalary: Number(
      snapshot.basicSalary
      ?? snapshot.monthlySalary
      ?? snapshot.dailyWage
      ?? snapshot.netSalary
      ?? 0
    ),
    attendance: {
      totalDays: Number(attendance.totalDays || 0),
      presentDays: Number(attendance.presentDays || 0),
      absentDays: Number(attendance.absentDays || 0),
      halfDays: Number(attendance.halfDays || 0),
      leaveDays: Number(attendance.leaveDays || 0),
      paidLeaveDays: Number(attendance.paidLeaveDays || 0),
      workingDays: Number(attendance.workingDays || 0)
    },
    leaveDetails: {
      sickLeave: Number(leaveDetails.sickLeave || 0),
      casualLeave: Number(leaveDetails.casualLeave || 0),
      paidLeave: Number(leaveDetails.paidLeave || 0),
      unpaidLeave: Number(leaveDetails.unpaidLeave || 0),
      halfDays: Number(leaveDetails.halfDays || 0)
    },
    earnings: {
      basicAmount: Number(earnings.basicAmount || 0),
      commission: Number(earnings.commission || 0),
      bonus: Number(earnings.bonus || 0),
      allowances: Number(earnings.allowances || 0),
      overtime: Number(earnings.overtime || 0)
    },
    deductions: {
      absentDeduction: Number(deductions.absentDeduction || 0),
      unpaidLeaveDeduction: Number(deductions.unpaidLeaveDeduction || 0),
      advanceDeduction: Number(deductions.advanceDeduction || 0),
      loanDeduction: Number(deductions.loanDeduction || 0),
      lateFine: Number(deductions.lateFine || 0),
      other: Number(deductions.other || 0)
    },
    grossSalary: Number(snapshot.grossSalary || 0),
    totalDeductions: Number(snapshot.totalDeductions || 0),
    netSalary: Number(snapshot.netSalary || 0),
    status: 'Draft',
    paymentStatus: 'Pending'
  });
};

const applySettlementSnapshotToSlip = (slip, snapshot = {}) => {
  const attendance = snapshot.attendance || {};
  const leaveDetails = snapshot.leaveDetails || {};
  const earnings = snapshot.earnings || {};
  const deductions = snapshot.deductions || {};

  slip.salaryCalcType = snapshot.salaryCalcType || slip.salaryCalcType || 'monthly';
  slip.basicSalary = Number(
    snapshot.basicSalary
    ?? snapshot.monthlySalary
    ?? snapshot.dailyWage
    ?? snapshot.netSalary
    ?? slip.basicSalary
    ?? 0
  );

  slip.attendance = {
    totalDays: Number(attendance.totalDays || 0),
    presentDays: Number(attendance.presentDays || 0),
    absentDays: Number(attendance.absentDays || 0),
    halfDays: Number(attendance.halfDays || 0),
    leaveDays: Number(attendance.leaveDays || 0),
    paidLeaveDays: Number(attendance.paidLeaveDays || 0),
    workingDays: Number(attendance.workingDays || 0)
  };

  slip.leaveDetails = {
    sickLeave: Number(leaveDetails.sickLeave || 0),
    casualLeave: Number(leaveDetails.casualLeave || 0),
    paidLeave: Number(leaveDetails.paidLeave || 0),
    unpaidLeave: Number(leaveDetails.unpaidLeave || 0),
    halfDays: Number(leaveDetails.halfDays || 0)
  };

  slip.earnings = {
    basicAmount: Number(earnings.basicAmount || 0),
    commission: Number(earnings.commission || 0),
    bonus: Number(earnings.bonus || 0),
    allowances: Number(earnings.allowances || 0),
    overtime: Number(earnings.overtime || 0)
  };

  slip.deductions = {
    absentDeduction: Number(deductions.absentDeduction || 0),
    unpaidLeaveDeduction: Number(deductions.unpaidLeaveDeduction || 0),
    advanceDeduction: Number(deductions.advanceDeduction || 0),
    loanDeduction: Number(deductions.loanDeduction || 0),
    lateFine: Number(deductions.lateFine || 0),
    other: Number(deductions.other || 0)
  };

  if (!slip.paymentStatus || slip.paymentStatus === 'Partially-Paid') {
    slip.paymentStatus = 'Pending';
  }
};

// ============= SALARY SLIP OPERATIONS =============

/**
 * Generate salary slip for an employee
 * POST /api/salary/generate
 */
export const generateSalarySlip = async (req, res) => {
  try {
    const { employeeId, month, year, commission, employeeType, saleQty } = req.body;

    if (!employeeId || !month || !year) {
      return res.status(400).json({
        success: false,
        message: 'Employee ID, month, and year are required'
      });
    }

    const salarySlip = await SalarySlip.generateSlip(
      employeeId,
      parseInt(month),
      parseInt(year),
      parseFloat(commission) || 0,
      req.user._id,
      employeeType || 'Driver',
      parseFloat(saleQty) || 0
    );

    res.status(201).json({
      success: true,
      message: 'Salary slip generated successfully',
      data: salarySlip
    });
  } catch (error) {
    console.error('Error generating salary slip:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to generate salary slip'
    });
  }
};

/**
 * Generate salary slips for all employees — BATCH OPTIMIZED
 * Fetches all data upfront (attendance, leaves, advances) then processes in-memory.
 * POST /api/salary/generate-all
 */
export const generateAllSalarySlips = async (req, res) => {
  try {
    const { month, year } = req.body;

    if (!month || !year) {
      return res.status(400).json({
        success: false,
        message: 'Month and year are required'
      });
    }

    const m = parseInt(month);
    const y = parseInt(year);
    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 0, 23, 59, 59, 999);
    const daysInMonth = endDate.getDate();
    const generatedBy = req.user._id;

    // ── Batch-fetch ALL data upfront (6 parallel queries instead of 6N sequential) ──
    const [drivers, loaders, allAttendance, allLeaves, allAdvances] = await Promise.all([
      Driver.find({}).lean(),
      Loader.find({}).lean(),
      Attendance.find({ date: { $gte: startDate, $lte: endDate } }).lean(),
      Leave.find({
        status: 'Approved',
        $or: [
          { fromDate: { $gte: startDate, $lte: endDate } },
          { toDate: { $gte: startDate, $lte: endDate } },
          { fromDate: { $lte: startDate }, toDate: { $gte: endDate } }
        ]
      }).lean(),
      SalaryAdvance.find({
        status: { $in: ['Approved', 'Recovering'] },
        'recovery.remainingAmount': { $gt: 0 }
      }).sort({ advanceDate: 1 }).lean()
    ]);

    // ── Build lookup maps ──
    // Attendance by employeeId
    const attendanceByEmp = {};
    allAttendance.forEach(a => {
      const key = a.employeeId.toString();
      if (!attendanceByEmp[key]) attendanceByEmp[key] = [];
      attendanceByEmp[key].push(a);
    });

    // Leaves by employeeId
    const leavesByEmp = {};
    allLeaves.forEach(l => {
      const key = l.employeeId.toString();
      if (!leavesByEmp[key]) leavesByEmp[key] = [];
      leavesByEmp[key].push(l);
    });

    // Advances by employeeId
    const advancesByEmp = {};
    allAdvances.forEach(a => {
      const key = a.employeeId.toString();
      if (!advancesByEmp[key]) advancesByEmp[key] = [];
      advancesByEmp[key].push(a);
    });

    // ── Helper: compute attendance summary from pre-fetched records ──
    // Groups by date first, then combines shift statuses (P+A → HD, P+P → P, A+A → A)
    const computeSummary = (empId) => {
      const records = attendanceByEmp[empId] || [];
      const summary = { present: 0, absent: 0, halfDay: 0, leave: 0, holiday: 0 };

      // Group by local date string (YYYY-MM-DD)
      const byDate = {};
      records.forEach(r => {
        const d = new Date(r.date);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!byDate[dateStr]) byDate[dateStr] = [];
        byDate[dateStr].push(r.status);
      });

      // Combine shift statuses per day and count
      Object.values(byDate).forEach(statuses => {
        const allPresent = statuses.every(s => s === 'Present');
        const allAbsent = statuses.every(s => s === 'Absent');
        const allHoliday = statuses.every(s => s === 'Holiday');
        const allLeave = statuses.every(s => s === 'Leave');
        const allHalfDay = statuses.every(s => s === 'Half-Day');
        const hasPresent = statuses.includes('Present');
        const hasAbsent = statuses.includes('Absent');

        let combined;
        if (allPresent) combined = 'Present';
        else if (allAbsent) combined = 'Absent';
        else if (allHoliday) combined = 'Holiday';
        else if (allLeave) combined = 'Leave';
        else if (allHalfDay) combined = 'Half-Day';
        else if (hasPresent && hasAbsent) combined = 'Half-Day';
        else if (hasPresent) combined = 'Present';
        else combined = 'Absent';

        const key = combined === 'Half-Day' ? 'halfDay' : combined.toLowerCase();
        if (summary[key] !== undefined) summary[key]++;
      });

      return summary;
    };

    // ── Helper: compute leave details from pre-fetched records ──
    const computeLeaveDetails = (empId) => {
      const empLeaves = leavesByEmp[empId] || [];
      const details = { sickLeave: 0, casualLeave: 0, paidLeave: 0, unpaidLeave: 0, halfDays: 0 };
      let unpaidDays = 0;
      empLeaves.forEach(leave => {
        switch (leave.leaveType) {
          case 'Sick Leave': details.sickLeave += leave.numberOfDays; break;
          case 'Casual Leave': details.casualLeave += leave.numberOfDays; break;
          case 'Paid Leave': details.paidLeave += leave.numberOfDays; break;
          case 'Unpaid Leave': details.unpaidLeave += leave.numberOfDays; unpaidDays += leave.numberOfDays; break;
          case 'Half Day': details.halfDays += leave.numberOfDays; break;
        }
      });
      return { details, unpaidDays };
    };

    // ── Build upsert operations for all employees ──
    const bulkOps = [];
    const results = [];
    const errors = [];

    const processEmployee = (employee, empType) => {
      try {
        const empId = employee._id.toString();
        const summary = computeSummary(empId);
        const { details: leaveDetails, unpaidDays } = computeLeaveDetails(empId);
        const paidLeaveDays = leaveDetails.sickLeave + leaveDetails.casualLeave + leaveDetails.paidLeave;
        const workingDays = summary.present + (summary.halfDay * 0.5) + paidLeaveDays;

        let salaryCalcType, basicSalary, dailyWageRate, commissionPerUnit, perDaySalary;
        if (empType === 'Loader') {
          const loaderRate = getLoaderRateForMonth(employee, m, y);
          if (loaderRate.salaryType === 'daily') {
            salaryCalcType = 'daily';
            basicSalary = 0;
            dailyWageRate = loaderRate.dailyWage;
            perDaySalary = dailyWageRate;
          } else {
            salaryCalcType = 'monthly';
            basicSalary = loaderRate.monthlySalary;
            dailyWageRate = 0;

            const sundayWorking = employee.sundayWorking !== false;
            let totalWorkableDays = daysInMonth;
            if (!sundayWorking) {
              let sundaysInMonth = 0;
              for (let d = 1; d <= daysInMonth; d++) {
                if (new Date(y, m - 1, d).getDay() === 0) sundaysInMonth++;
              }
              totalWorkableDays = daysInMonth - sundaysInMonth;
            }
            perDaySalary = basicSalary / totalWorkableDays;
          }
          commissionPerUnit = 0;
        } else {
          const monthlyRate = getDriverRateForMonth(employee, m, y);
          salaryCalcType = 'daily+commission';
          basicSalary = monthlyRate.salary;
          dailyWageRate = monthlyRate.dailyWage;
          commissionPerUnit = monthlyRate.commissionPerUnit;
          perDaySalary = dailyWageRate;
        }

        const basicAmount = salaryCalcType === 'monthly' ? perDaySalary * workingDays : dailyWageRate * workingDays;
        const calculatedCommission = salaryCalcType === 'daily+commission' ? (commissionPerUnit * 0) : 0; // saleQty=0 same as original
        const absentDeduction = perDaySalary * summary.absent;
        const unpaidLeaveDeduction = perDaySalary * unpaidDays;

        // Advance deductions
        const pendingAdvances = advancesByEmp[empId] || [];
        let totalAdvanceDeduction = 0;
        const advancePayments = [];
        for (const advance of pendingAdvances) {
          const remaining = advance.recovery?.remainingAmount || 0;
          if (remaining > 0) {
            const deductionAmount = Math.min(advance.recoveryPlan?.perMonthDeduction || 0, remaining);
            totalAdvanceDeduction += deductionAmount;
            advancePayments.push({ advanceId: advance._id, amount: deductionAmount, recoveryMonth: m, recoveryYear: y });
          }
        }

        const grossSalary = Math.round(basicAmount) + Math.round(calculatedCommission);
        const totalDeductions = Math.round(absentDeduction) + Math.round(unpaidLeaveDeduction) + Math.round(totalAdvanceDeduction);

        const slipData = {
          employeeType: empType,
          salaryCalcType,
          basicSalary: salaryCalcType === 'monthly' ? basicSalary : dailyWageRate,
          attendance: {
            totalDays: daysInMonth, presentDays: summary.present, absentDays: summary.absent,
            halfDays: summary.halfDay, leaveDays: paidLeaveDays, paidLeaveDays, workingDays
          },
          leaveDetails,
          earnings: { basicAmount: Math.round(basicAmount), commission: Math.round(calculatedCommission), bonus: 0, allowances: 0, overtime: 0 },
          deductions: {
            absentDeduction: Math.round(absentDeduction), unpaidLeaveDeduction: Math.round(unpaidLeaveDeduction),
            advanceDeduction: Math.round(totalAdvanceDeduction), loanDeduction: 0, lateFine: 0, other: 0
          },
          grossSalary, totalDeductions, netSalary: grossSalary - totalDeductions,
          advancePayments, generatedBy, status: 'Draft'
        };

        bulkOps.push({
          updateOne: {
            filter: { employeeId: employee._id, month: m, year: y },
            update: { $set: slipData },
            upsert: true
          }
        });

        results.push({ employeeId: empId, employeeName: employee.name, employeeType: empType, netSalary: slipData.netSalary });
      } catch (error) {
        errors.push({ employeeId: employee._id, employeeName: employee.name, employeeType: empType, error: error.message });
      }
    };

    drivers.forEach(d => processEmployee(d, 'Driver'));
    loaders.forEach(l => processEmployee(l, 'Loader'));

    // Single bulk upsert instead of N sequential findOneAndUpdate calls
    if (bulkOps.length > 0) {
      await SalarySlip.bulkWrite(bulkOps, { ordered: false });
    }

    res.status(201).json({
      success: true,
      message: `Generated ${results.length} salary slips`,
      data: {
        generated: results,
        errors: errors
      }
    });
  } catch (error) {
    console.error('Error generating salary slips:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to generate salary slips'
    });
  }
};

/**
 * Get all salary slips with filters
 * GET /api/salary/slips
 */
export const getAllSalarySlips = async (req, res) => {
  try {
    const { month, year, employeeId, status } = req.query;

    const filter = {};
    if (month) filter.month = parseInt(month);
    if (year) filter.year = parseInt(year);
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;

    const salarySlips = await SalarySlip.find(filter)
      .populate('employeeId', 'name phone role salary')
      .populate('generatedBy', 'name')
      .sort({ year: -1, month: -1, createdAt: -1 })
      .lean();  // OPTIMIZATION: Use lean() for read-only queries

    res.status(200).json({
      success: true,
      count: salarySlips.length,
      data: salarySlips
    });
  } catch (error) {
    console.error('Error fetching salary slips:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch salary slips'
    });
  }
};

/**
 * Get salary slip by ID
 * GET /api/salary/slips/:id
 */
export const getSalarySlipById = async (req, res) => {
  try {
    const salarySlip = await SalarySlip.findById(req.params.id)
      .populate('employeeId', 'name phone role salary')
      .populate('generatedBy', 'name')
      .populate('advancePayments.advanceId');

    if (!salarySlip) {
      return res.status(404).json({
        success: false,
        message: 'Salary slip not found'
      });
    }

    res.status(200).json({
      success: true,
      data: salarySlip
    });
  } catch (error) {
    console.error('Error fetching salary slip:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch salary slip'
    });
  }
};

/**
 * Update salary slip
 * PUT /api/salary/slips/:id
 */
export const updateSalarySlip = async (req, res) => {
  try {
    const updates = req.body;

    // Don't allow changing core fields
    delete updates.employeeId;
    delete updates.month;
    delete updates.year;
    delete updates.generatedBy;

    const salarySlip = await SalarySlip.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    ).populate('employeeId', 'name phone role salary');

    if (!salarySlip) {
      return res.status(404).json({
        success: false,
        message: 'Salary slip not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Salary slip updated successfully',
      data: salarySlip
    });
  } catch (error) {
    console.error('Error updating salary slip:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update salary slip'
    });
  }
};

/**
 * Mark salary as paid
 * POST /api/salary/slips/:id/pay
 */
export const markSalaryAsPaid = async (req, res) => {
  try {
    const { paymentMode, paymentReference, paidAmount, cashDenominations, paymentDate } = req.body;

    if (!paymentMode || !paidAmount) {
      return res.status(400).json({
        success: false,
        message: 'Payment mode and amount are required'
      });
    }

    const salarySlip = await SalarySlip.findById(req.params.id)
      .populate('employeeId', 'name phone role salary');

    if (!salarySlip) {
      return res.status(404).json({
        success: false,
        message: 'Salary slip not found'
      });
    }



    const amount = parseFloat(paidAmount);
    let normalizedCashDenominations = null;

    if (paymentMode === 'Cash') {
      normalizedCashDenominations = await validateCashDenominations(cashDenominations, amount);
    }

    const employeeName = salarySlip.employeeId?.name || 'Employee';
    const employeeType = salarySlip.employeeType || salarySlip.employeeId?.role || 'Employee';

    await createSalaryExpenseEntry({
      amount,
      paymentMode,
      paymentReference,
      employeeName,
      employeeType,
      month: salarySlip.month,
      year: salarySlip.year,
      cashDenominations: normalizedCashDenominations,
      userId: req.user?._id || req.user?.id,
      paymentDate: paymentDate || null
    });

    await salarySlip.markAsPaid(paymentMode, paymentReference, amount, paymentDate || null);

    // Update advance recovery records
    if (salarySlip.advancePayments && salarySlip.advancePayments.length > 0) {
      for (const payment of salarySlip.advancePayments) {
        const advance = await SalaryAdvance.findById(payment.advanceId);
        if (advance) {
          await advance.recordRecovery(
            salarySlip.month,
            salarySlip.year,
            payment.amount,
            salarySlip._id
          );
        }
      }
    }

    res.status(200).json({
      success: true,
      message: 'Salary marked as paid successfully',
      data: salarySlip
    });
  } catch (error) {
    console.error('Error marking salary as paid:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to mark salary as paid'
    });
  }
};

/**
 * Delete salary slip
 * DELETE /api/salary/slips/:id
 */
export const deleteSalarySlip = async (req, res) => {
  try {
    const salarySlip = await SalarySlip.findById(req.params.id);

    if (!salarySlip) {
      return res.status(404).json({
        success: false,
        message: 'Salary slip not found'
      });
    }

    // Only allow deleting draft slips
    if (salarySlip.status !== 'Draft') {
      return res.status(400).json({
        success: false,
        message: 'Only draft salary slips can be deleted'
      });
    }

    await salarySlip.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Salary slip deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting salary slip:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete salary slip'
    });
  }
};

/**
 * Get monthly salary report
 * GET /api/salary/report/:month/:year
 */
export const getMonthlySalaryReport = async (req, res) => {
  try {
    const { month, year } = req.params;

    const salarySlips = await SalarySlip.getMonthlyReport(
      parseInt(month),
      parseInt(year)
    );

    const summary = {
      totalEmployees: salarySlips.length,
      totalGrossSalary: 0,
      totalDeductions: 0,
      totalNetSalary: 0,
      totalPaid: 0,
      totalPending: 0,
      statusBreakdown: {
        draft: 0,
        approved: 0,
        paid: 0
      }
    };

    salarySlips.forEach(slip => {
      summary.totalGrossSalary += slip.grossSalary;
      summary.totalDeductions += slip.totalDeductions;
      summary.totalNetSalary += slip.netSalary;
      summary.totalPaid += slip.paidAmount || 0;
      summary.totalPending += (slip.netSalary - (slip.paidAmount || 0));
      summary.statusBreakdown[slip.status.toLowerCase()]++;
    });

    res.status(200).json({
      success: true,
      data: {
        summary,
        slips: salarySlips
      }
    });
  } catch (error) {
    console.error('Error fetching monthly report:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch monthly report'
    });
  }
};

// ============= SALARY ADVANCE OPERATIONS =============

/**
 * Create salary advance request
 * POST /api/salary/advances
 */
export const createAdvance = async (req, res) => {
  try {
    const {
      employeeId,
      employeeType,
      amount,
      reason,
      paymentMethod,
      paymentDetails,
      paymentReference,
      cashDenominations,
      disburseNow,
      ...restBody
    } = req.body;

    const amountValue = Math.max(0, Number(amount || 0));
    if (!employeeId || amountValue <= 0 || !reason) {
      return res.status(400).json({
        success: false,
        message: 'employeeId, amount and reason are required'
      });
    }

    const paymentMode = paymentMethod || 'Cash';
    const shouldDisburseNow = disburseNow !== false;
    let normalizedCashDenominations = null;

    if (paymentMode === 'Cash') {
      normalizedCashDenominations = await validateCashDenominations(cashDenominations, amountValue);
    }

    const empType = employeeType || 'Driver';
    const employee = empType === 'Loader'
      ? await Loader.findById(employeeId).select('name')
      : await Driver.findById(employeeId).select('name');

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    const advanceData = {
      ...restBody,
      employeeId,
      employeeType: empType,
      amount: amountValue,
      reason,
      paymentMethod: paymentMode,
      paymentDetails: {
        ...(paymentDetails || {}),
        referenceNumber: paymentReference || paymentDetails?.referenceNumber || ''
      },
      cashDenominations: paymentMode === 'Cash' ? normalizedCashDenominations : undefined,
      status: shouldDisburseNow ? 'Approved' : 'Pending',
      approvedBy: shouldDisburseNow ? req.user._id : undefined,
      approvedAt: shouldDisburseNow ? new Date() : undefined,
      createdBy: req.user._id
    };

    const advance = new SalaryAdvance(advanceData);
    await advance.save();

    if (shouldDisburseNow) {
      await createAdvanceExpenseEntry({
        amount: amountValue,
        paymentMode,
        paymentReference: paymentReference || paymentDetails?.referenceNumber || '',
        employeeName: employee.name,
        employeeType: empType,
        cashDenominations: normalizedCashDenominations,
        userId: req.user._id,
        advanceId: advance._id
      });
    }

    const populatedAdvance = await SalaryAdvance.findById(advance._id)
      .populate('employeeId', 'name phone role salary')
      .populate('createdBy', 'name');

    res.status(201).json({
      success: true,
      message: shouldDisburseNow ? 'Advance created and disbursed successfully' : 'Advance request created successfully',
      data: populatedAdvance
    });
  } catch (error) {
    console.error('Error creating advance:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create advance request'
    });
  }
};

/**
 * Get all advances with filters
 * GET /api/salary/advances
 */
export const getAllAdvances = async (req, res) => {
  try {
    const { employeeId, status, month, year } = req.query;

    const filter = {};
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;

    if (month && year) {
      const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
      const endDate = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59, 999);
      filter.advanceDate = { $gte: startDate, $lte: endDate };
    }

    const advances = await SalaryAdvance.find(filter)
      .populate('employeeId', 'name phone role salary')
      .populate('createdBy', 'name')
      .populate('approvedBy', 'name')
      .populate('recovery.recoveredMonths.salarySlipId')
      .sort({ advanceDate: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: advances.length,
      data: advances
    });
  } catch (error) {
    console.error('Error fetching advances:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch advances'
    });
  }
};

/**
 * Get advance by ID
 * GET /api/salary/advances/:id
 */
export const getAdvanceById = async (req, res) => {
  try {
    const advance = await SalaryAdvance.findById(req.params.id)
      .populate('employeeId', 'name phone role salary')
      .populate('createdBy', 'name')
      .populate('approvedBy', 'name')
      .populate('recovery.recoveredMonths.salarySlipId');

    if (!advance) {
      return res.status(404).json({
        success: false,
        message: 'Advance not found'
      });
    }

    res.status(200).json({
      success: true,
      data: advance
    });
  } catch (error) {
    console.error('Error fetching advance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch advance'
    });
  }
};

/**
 * Update advance
 * PUT /api/salary/advances/:id
 */
export const updateAdvance = async (req, res) => {
  try {
    const advance = await SalaryAdvance.findById(req.params.id);

    if (!advance) {
      return res.status(404).json({
        success: false,
        message: 'Advance not found'
      });
    }

    // Only pending advances can be updated
    if (advance.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Only pending advances can be updated'
      });
    }

    const updates = req.body;
    delete updates.status; // Status changes through approve/reject
    delete updates.createdBy;

    Object.assign(advance, updates);
    await advance.save();

    const populatedAdvance = await SalaryAdvance.findById(advance._id)
      .populate('employeeId', 'name phone role salary');

    res.status(200).json({
      success: true,
      message: 'Advance updated successfully',
      data: populatedAdvance
    });
  } catch (error) {
    console.error('Error updating advance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update advance'
    });
  }
};

/**
 * Approve advance
 * POST /api/salary/advances/:id/approve
 */
export const approveAdvance = async (req, res) => {
  try {
    const advance = await SalaryAdvance.findById(req.params.id);

    if (!advance) {
      return res.status(404).json({
        success: false,
        message: 'Advance not found'
      });
    }

    await advance.approve(req.user._id);

    const populatedAdvance = await SalaryAdvance.findById(advance._id)
      .populate('employeeId', 'name phone role salary')
      .populate('approvedBy', 'name');

    res.status(200).json({
      success: true,
      message: 'Advance approved successfully',
      data: populatedAdvance
    });
  } catch (error) {
    console.error('Error approving advance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to approve advance'
    });
  }
};

/**
 * Reject advance
 * POST /api/salary/advances/:id/reject
 */
export const rejectAdvance = async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required'
      });
    }

    const advance = await SalaryAdvance.findById(req.params.id);

    if (!advance) {
      return res.status(404).json({
        success: false,
        message: 'Advance not found'
      });
    }

    await advance.reject(req.user._id, reason);

    const populatedAdvance = await SalaryAdvance.findById(advance._id)
      .populate('employeeId', 'name phone role salary')
      .populate('approvedBy', 'name');

    res.status(200).json({
      success: true,
      message: 'Advance rejected successfully',
      data: populatedAdvance
    });
  } catch (error) {
    console.error('Error rejecting advance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reject advance'
    });
  }
};

/**
 * Return advance amount manually (partial or full)
 * POST /api/salary/advances/:id/return
 */
export const returnAdvance = async (req, res) => {
  try {
    const {
      amount,
      reason,
      paymentMode = 'Cash',
      paymentReference,
      cashDenominations,
      returnDate
    } = req.body;

    const returnAmount = Math.max(0, Number(amount || 0));
    if (returnAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Return amount must be greater than 0'
      });
    }

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Reason is required'
      });
    }

    const advance = await SalaryAdvance.findById(req.params.id)
      .populate('employeeId', 'name phone role');

    if (!advance) {
      return res.status(404).json({
        success: false,
        message: 'Advance not found'
      });
    }

    const remainingAmount = Number(advance?.recovery?.remainingAmount ?? advance?.amount ?? 0);
    if (remainingAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Advance is already fully recovered'
      });
    }

    if (!['Approved', 'Recovering'].includes(advance.status)) {
      return res.status(400).json({
        success: false,
        message: 'Only approved/recovering advances can be returned'
      });
    }

    if (returnAmount > remainingAmount) {
      return res.status(400).json({
        success: false,
        message: `Return amount cannot exceed remaining amount ₹${remainingAmount}`
      });
    }

    const normalizedReturnDate = returnDate ? new Date(returnDate) : new Date();
    const recoveryMonth = normalizedReturnDate.getMonth() + 1;
    const recoveryYear = normalizedReturnDate.getFullYear();

    let normalizedCashDenominations;
    if (paymentMode === 'Cash') {
      normalizedCashDenominations = validateIncomingCashDenominations(cashDenominations, returnAmount);
    }

    await advance.recordRecovery(
      recoveryMonth,
      recoveryYear,
      returnAmount,
      null,
      {
        source: 'ManualReturn',
        reason: String(reason).trim(),
        paymentMode,
        paymentReference: paymentReference || '',
        cashDenominations: normalizedCashDenominations,
        returnDate: normalizedReturnDate
      }
    );

    // For cash returns, create a ManualCashEntry so it appears in Cash Collections.
    if (paymentMode === 'Cash') {
      await ManualCashEntry.create({
        customerName: advance.employeeId?.name || 'Employee Advance Return',
        customerType: 'Other',
        driverId: null,
        driverName: '',
        date: normalizedReturnDate,
        billNumber: `ADV-RET-${advance._id.toString().slice(-6).toUpperCase()}`,
        loadNumber: '',
        amount: returnAmount,
        denominations: buildManualEntryDenominations(normalizedCashDenominations),
        coins: normalizedCashDenominations?.coins || 0,
        remarks: `Advance return by ${advance.employeeId?.name || 'Employee'}: ${String(reason).trim()}`,
        createdBy: req.user?.name || 'Admin'
      });
    }

    const updatedAdvance = await SalaryAdvance.findById(advance._id)
      .populate('employeeId', 'name phone role salary')
      .populate('createdBy', 'name')
      .populate('approvedBy', 'name')
      .populate('recovery.recoveredMonths.salarySlipId');

    return res.status(200).json({
      success: true,
      message: 'Advance return recorded successfully',
      data: updatedAdvance
    });
  } catch (error) {
    console.error('Error returning advance:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to record advance return'
    });
  }
};

/**
 * Get employee's pending advances
 * GET /api/salary/advances/employee/:employeeId/pending
 */
export const getEmployeePendingAdvances = async (req, res) => {
  try {
    const advances = await SalaryAdvance.getPendingAdvances(req.params.employeeId);
    const totalPending = await SalaryAdvance.getTotalPendingAmount(req.params.employeeId);

    res.status(200).json({
      success: true,
      data: {
        advances,
        totalPending
      }
    });
  } catch (error) {
    console.error('Error fetching pending advances:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch pending advances'
    });
  }
};

/**
 * Delete advance
 * DELETE /api/salary/advances/:id
 */
export const deleteAdvance = async (req, res) => {
  try {
    const advance = await SalaryAdvance.findById(req.params.id);

    if (!advance) {
      return res.status(404).json({
        success: false,
        message: 'Advance not found'
      });
    }

    // Support deleting approved/recovering advances if they have no recoveries yet
    if (['Approved', 'Recovering'].includes(advance.status)) {
      if (advance.recovery?.totalRecovered > 0) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete advance with active recoveries. Delete the recoveries first.'
        });
      }

      // Find and delete the expense and cash ledger entries
      const expense = await Expense.findOne({
        remarks: `Auto-created from salary advance (${advance._id})`
      });
      if (expense) {
        await CashManagement.deleteMany({ expenseId: expense._id });
        await expense.deleteOne();
      }
    } else if (!['Pending', 'Rejected'].includes(advance.status)) {
      return res.status(400).json({
        success: false,
        message: 'This advance status cannot be deleted'
      });
    }

    await advance.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Advance deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting advance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete advance'
    });
  }
};

/**
 * Delete advance return (recovery transaction)
 * DELETE /api/salary/advances/:id/return/:recoveryId
 */
export const deleteAdvanceReturn = async (req, res) => {
  try {
    const { id: advanceId, recoveryId } = req.params;

    const advance = await SalaryAdvance.findById(advanceId)
      .populate('employeeId', 'name phone role');
    if (!advance) {
      return res.status(404).json({ success: false, message: 'Advance not found' });
    }

    const recoveryIndex = advance.recovery.recoveredMonths.findIndex(
      (r) => r._id.toString() === recoveryId
    );

    if (recoveryIndex === -1) {
      return res.status(404).json({ success: false, message: 'Recovery transaction not found' });
    }

    const recovery = advance.recovery.recoveredMonths[recoveryIndex];

    // If it was a manual Cash return, delete the corresponding ManualCashEntry
    if (recovery.paymentMode === 'Cash' && recovery.source === 'ManualReturn') {
      const billNo = `ADV-RET-${advance._id.toString().slice(-6).toUpperCase()}`;
      await ManualCashEntry.deleteMany({
        billNumber: billNo,
        amount: recovery.amount
      });
    }

    // Remove the recovery transaction
    advance.recovery.recoveredMonths.splice(recoveryIndex, 1);

    // Recompute recovery statistics
    advance.recovery.totalRecovered = advance.recovery.recoveredMonths.reduce(
      (sum, r) => sum + r.amount,
      0
    );
    advance.recovery.remainingAmount = advance.amount - advance.recovery.totalRecovered;

    // Update status
    if (advance.recovery.remainingAmount <= 0) {
      advance.status = 'Recovered';
    } else if (advance.recovery.totalRecovered > 0) {
      advance.status = 'Recovering';
    } else {
      advance.status = 'Approved';
    }

    await advance.save();

    res.status(200).json({
      success: true,
      message: 'Advance return deleted successfully',
      data: advance
    });
  } catch (error) {
    console.error('Error deleting advance return:', error);
    res.status(500).json({ success: false, message: 'Failed to delete advance return' });
  }
};

/**
 * Delete a single payment history entry from a salary slip
 * DELETE /api/salary/slips/:slipId/payment/:paymentHistoryId
 *
 * Steps:
 *  1. Remove the paymentHistory entry from the slip
 *  2. Recompute paidAmount / paymentStatus
 *  3. Delete the linked Expense (by expenseId stored in entry, or fuzzy match)
 *  4. Delete the linked CashManagement entry (if cash)
 */


/**
 * Reset salary payment (deletes/reverses payment on a salary slip)
 * DELETE /api/salary/slips/:id/payment
 */
export const resetSalaryPayment = async (req, res) => {
  try {
    const slip = await SalarySlip.findById(req.params.id);
    if (!slip) {
      return res.status(404).json({ success: false, message: 'Salary slip not found' });
    }

    if (Number(slip.paidAmount || 0) <= 0) {
      return res.status(400).json({ success: false, message: 'Salary slip has no payments to delete' });
    }

    // 1. Revert advance recovery entries
    const pendingAdvances = await SalaryAdvance.find({
      'recovery.recoveredMonths.salarySlipId': slip._id
    });

    for (const advance of pendingAdvances) {
      advance.recovery.recoveredMonths = advance.recovery.recoveredMonths.filter(
        (r) => !r.salarySlipId || r.salarySlipId.toString() !== slip._id.toString()
      );

      advance.recovery.totalRecovered = advance.recovery.recoveredMonths.reduce(
        (sum, r) => sum + r.amount,
        0
      );
      advance.recovery.remainingAmount = advance.amount - advance.recovery.totalRecovered;

      if (advance.recovery.remainingAmount <= 0) {
        advance.status = 'Recovered';
      } else if (advance.recovery.totalRecovered > 0) {
        advance.status = 'Recovering';
      } else {
        advance.status = 'Approved';
      }

      await advance.save();
    }

    // 2. Find and delete corresponding Expense and CashManagement entries
    const employee = slip.employeeId
      ? (slip.employeeType === 'Loader'
        ? await Loader.findById(slip.employeeId).select('name')
        : await Driver.findById(slip.employeeId).select('name'))
      : null;

    const employeeName = slip.employeeId?.name || employee?.name || 'Employee';
    const regexDesc = new RegExp(`Salary paid to ${employeeName}.* for ${slip.month}/${slip.year}`, 'i');

    const expense = await Expense.findOne({
      category: 'Salary',
      amount: slip.paidAmount,
      $or: [
        { description: { $regex: regexDesc } },
        { remarks: `Auto-created from salary payment (${slip.month}/${slip.year})` }
      ]
    });

    if (expense) {
      await CashManagement.deleteMany({ expenseId: expense._id });
      await expense.deleteOne();
    }

    // 3. Reset slip payment fields
    slip.paidAmount = 0;
    slip.paymentStatus = 'Pending';
    slip.paymentDate = undefined;
    slip.paymentMode = undefined;
    slip.paymentReference = undefined;
    slip.deductions.advanceDeduction = 0;
    slip.advancePayments = [];
    slip.paymentHistory = [];
    slip.remarks = undefined;

    await slip.save();

    res.status(200).json({
      success: true,
      message: 'Salary payment deleted successfully',
      data: slip
    });
  } catch (error) {
    console.error('Error resetting salary payment:', error);
    res.status(500).json({ success: false, message: 'Failed to delete salary payment' });
  }
};

/**
 * Delete a single payment history entry from a salary slip.
 * If the payment is linked to an expense (and potentially multiple slips via FIFO allocation),
 * it removes the payment entry from all slips, deletes the expense, and deletes cash entries.
 * DELETE /api/salary/slips/:slipId/payment/:paymentHistoryId
 */
export const deletePaymentEntry = async (req, res) => {
  try {
    const { slipId, paymentHistoryId } = req.params;

    // 1. Find the target salary slip
    const slip = await SalarySlip.findById(slipId);
    if (!slip) {
      return res.status(404).json({ success: false, message: 'Salary slip not found' });
    }

    // 2. Locate the specific payment entry in paymentHistory
    const payment = slip.paymentHistory.id(paymentHistoryId) || slip.paymentHistory.find(ph => ph._id.toString() === paymentHistoryId);
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment history entry not found' });
    }

    const expenseId = payment.expenseId;
    const amount = payment.amount;
    const paymentMode = payment.paymentMode;

    let slipsAffected = [];

    if (expenseId) {
      // 3a. Find all salary slips that contain payment history entries matching this expenseId
      slipsAffected = await SalarySlip.find({
        'paymentHistory.expenseId': expenseId
      });

      // For each affected slip, remove the payment history entries with the matching expenseId
      for (const affectedSlip of slipsAffected) {
        affectedSlip.paymentHistory = affectedSlip.paymentHistory.filter(
          (ph) => !ph.expenseId || ph.expenseId.toString() !== expenseId.toString()
        );

        // Recalculate paidAmount
        const newPaidAmount = affectedSlip.paymentHistory.reduce((sum, ph) => sum + ph.amount, 0);
        affectedSlip.paidAmount = newPaidAmount;

        // Recalculate paymentStatus
        const advanceAlreadyDeducted = Number(affectedSlip.deductions?.advanceDeduction || 0);
        const cashNetDue = Math.max(0, affectedSlip.netSalary - advanceAlreadyDeducted);

        if (newPaidAmount >= cashNetDue) {
          affectedSlip.paymentStatus = 'Paid';
        } else if (newPaidAmount > 0) {
          affectedSlip.paymentStatus = 'Partially-Paid';
        } else {
          affectedSlip.paymentStatus = 'Pending';
        }

        // Recalculate notes and overpaymentAmounts for the remaining payment history entries chronologically
        let runningTotalPaid = 0;
        affectedSlip.paymentHistory.forEach((ph) => {
          runningTotalPaid += ph.amount;
          if (runningTotalPaid > cashNetDue) {
            ph.note = 'Overpayment';
            ph.overpaymentAmount = runningTotalPaid - cashNetDue;
          } else if (runningTotalPaid < cashNetDue) {
            ph.note = 'Partial';
            ph.overpaymentAmount = 0;
          } else {
            ph.note = '';
            ph.overpaymentAmount = 0;
          }
        });

        // If the payment is completely cleared (no paidAmount), let's also restore/revert advance deduction if any
        if (newPaidAmount <= 0) {
          // Revert advance recoveries recorded for this slip
          const pendingAdvances = await SalaryAdvance.find({
            'recovery.recoveredMonths.salarySlipId': affectedSlip._id
          });

          for (const advance of pendingAdvances) {
            advance.recovery.recoveredMonths = advance.recovery.recoveredMonths.filter(
              (r) => !r.salarySlipId || r.salarySlipId.toString() !== affectedSlip._id.toString()
            );

            advance.recovery.totalRecovered = advance.recovery.recoveredMonths.reduce(
              (sum, r) => sum + r.amount,
              0
            );
            advance.recovery.remainingAmount = advance.amount - advance.recovery.totalRecovered;

            if (advance.recovery.remainingAmount <= 0) {
              advance.status = 'Recovered';
            } else if (advance.recovery.totalRecovered > 0) {
              advance.status = 'Recovering';
            } else {
              advance.status = 'Approved';
            }

            await advance.save();
          }

          affectedSlip.deductions.advanceDeduction = 0;
          affectedSlip.advancePayments = [];
        }

        await affectedSlip.save();
      }

      // 4. Delete the linked Expense
      await Expense.findByIdAndDelete(expenseId);

      // 5. Delete corresponding CashManagement entries
      await CashManagement.deleteMany({ expenseId });

    } else {
      // 3b. Legacy payment history entry without expenseId
      slip.paymentHistory = slip.paymentHistory.filter(
        (ph) => ph._id.toString() !== paymentHistoryId
      );

      const newPaidAmount = slip.paymentHistory.reduce((sum, ph) => sum + ph.amount, 0);
      slip.paidAmount = newPaidAmount;

      const advanceAlreadyDeducted = Number(slip.deductions?.advanceDeduction || 0);
      const cashNetDue = Math.max(0, slip.netSalary - advanceAlreadyDeducted);

      if (newPaidAmount >= cashNetDue) {
        slip.paymentStatus = 'Paid';
      } else if (newPaidAmount > 0) {
        slip.paymentStatus = 'Partially-Paid';
      } else {
        slip.paymentStatus = 'Pending';
      }

      // Recalculate notes and overpaymentAmounts for the remaining payment history entries chronologically
      let runningTotalPaid = 0;
      slip.paymentHistory.forEach((ph) => {
        runningTotalPaid += ph.amount;
        if (runningTotalPaid > cashNetDue) {
          ph.note = 'Overpayment';
          ph.overpaymentAmount = runningTotalPaid - cashNetDue;
        } else if (runningTotalPaid < cashNetDue) {
          ph.note = 'Partial';
          ph.overpaymentAmount = 0;
        } else {
          ph.note = '';
          ph.overpaymentAmount = 0;
        }
      });

      if (newPaidAmount <= 0) {
        // Revert advance recoveries recorded for this slip
        const pendingAdvances = await SalaryAdvance.find({
          'recovery.recoveredMonths.salarySlipId': slip._id
        });

        for (const advance of pendingAdvances) {
          advance.recovery.recoveredMonths = advance.recovery.recoveredMonths.filter(
            (r) => !r.salarySlipId || r.salarySlipId.toString() !== slip._id.toString()
          );

          advance.recovery.totalRecovered = advance.recovery.recoveredMonths.reduce(
            (sum, r) => sum + r.amount,
            0
          );
          advance.recovery.remainingAmount = advance.amount - advance.recovery.totalRecovered;

          if (advance.recovery.remainingAmount <= 0) {
            advance.status = 'Recovered';
          } else if (advance.recovery.totalRecovered > 0) {
            advance.status = 'Recovering';
          } else {
            advance.status = 'Approved';
          }

          await advance.save();
        }

        slip.deductions.advanceDeduction = 0;
        slip.advancePayments = [];
      }

      await slip.save();
      slipsAffected.push(slip);

      // Try a fuzzy match to clean up Expense/Cash if it exists
      const employee = slip.employeeId
        ? (slip.employeeType === 'Loader'
          ? await Loader.findById(slip.employeeId).select('name')
          : await Driver.findById(slip.employeeId).select('name'))
        : null;

      const employeeName = slip.employeeId?.name || employee?.name || 'Employee';
      const regexDesc = new RegExp(`Salary paid to ${employeeName}.* for ${slip.month}/${slip.year}`, 'i');

      const expense = await Expense.findOne({
        category: 'Salary',
        amount: amount,
        $or: [
          { description: { $regex: regexDesc } },
          { remarks: `Auto-created from salary payment (${slip.month}/${slip.year})` }
        ]
      });

      if (expense) {
        await CashManagement.deleteMany({ expenseId: expense._id });
        await expense.deleteOne();
      }
    }

    res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully, amounts recalculated',
      slipsAffectedCount: slipsAffected.length
    });
  } catch (error) {
    console.error('Error deleting payment entry:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to delete transaction' });
  }
};




// ============= LEAVE OPERATIONS =============

/**
 * Create leave application
 * POST /api/salary/leaves
 */
export const createLeave = async (req, res) => {
  try {
    const leave = new Leave(req.body);
    await leave.save();

    const populatedLeave = await Leave.findById(leave._id)
      .populate('employeeId', 'name phone role');

    res.status(201).json({
      success: true,
      message: 'Leave application created successfully',
      data: populatedLeave
    });
  } catch (error) {
    console.error('Error creating leave:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create leave application'
    });
  }
};

/**
 * Get all leaves with filters
 * GET /api/salary/leaves
 */
export const getAllLeaves = async (req, res) => {
  try {
    const { employeeId, status, month, year, leaveType } = req.query;

    const filter = {};
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;
    if (leaveType) filter.leaveType = leaveType;

    if (month && year) {
      const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
      const endDate = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59, 999);
      filter.$or = [
        { fromDate: { $gte: startDate, $lte: endDate } },
        { toDate: { $gte: startDate, $lte: endDate } },
        { fromDate: { $lte: startDate }, toDate: { $gte: endDate } }
      ];
    }

    const leaves = await Leave.find(filter)
      .populate('employeeId', 'name phone role')
      .populate('approvedBy', 'name')
      .sort({ appliedDate: -1 });

    res.status(200).json({
      success: true,
      count: leaves.length,
      data: leaves
    });
  } catch (error) {
    console.error('Error fetching leaves:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch leaves'
    });
  }
};

/**
 * Get leave by ID
 * GET /api/salary/leaves/:id
 */
export const getLeaveById = async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id)
      .populate('employeeId', 'name phone role')
      .populate('approvedBy', 'name');

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave not found'
      });
    }

    res.status(200).json({
      success: true,
      data: leave
    });
  } catch (error) {
    console.error('Error fetching leave:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch leave'
    });
  }
};

/**
 * Update leave
 * PUT /api/salary/leaves/:id
 */
export const updateLeave = async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id);

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave not found'
      });
    }

    // Only pending leaves can be updated
    if (leave.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Only pending leaves can be updated'
      });
    }

    const updates = req.body;
    delete updates.status; // Status changes through approve/reject

    Object.assign(leave, updates);
    await leave.save();

    const populatedLeave = await Leave.findById(leave._id)
      .populate('employeeId', 'name phone role');

    res.status(200).json({
      success: true,
      message: 'Leave updated successfully',
      data: populatedLeave
    });
  } catch (error) {
    console.error('Error updating leave:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update leave'
    });
  }
};

/**
 * Approve leave
 * POST /api/salary/leaves/:id/approve
 */
export const approveLeave = async (req, res) => {
  try {
    const { remarks } = req.body;

    const leave = await Leave.findById(req.params.id);

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave not found'
      });
    }

    await leave.approve(req.user._id, remarks);

    const populatedLeave = await Leave.findById(leave._id)
      .populate('employeeId', 'name phone role')
      .populate('approvedBy', 'name');

    res.status(200).json({
      success: true,
      message: 'Leave approved successfully',
      data: populatedLeave
    });
  } catch (error) {
    console.error('Error approving leave:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to approve leave'
    });
  }
};

/**
 * Reject leave
 * POST /api/salary/leaves/:id/reject
 */
export const rejectLeave = async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required'
      });
    }

    const leave = await Leave.findById(req.params.id);

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave not found'
      });
    }

    await leave.reject(req.user._id, reason);

    const populatedLeave = await Leave.findById(leave._id)
      .populate('employeeId', 'name phone role')
      .populate('approvedBy', 'name');

    res.status(200).json({
      success: true,
      message: 'Leave rejected successfully',
      data: populatedLeave
    });
  } catch (error) {
    console.error('Error rejecting leave:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reject leave'
    });
  }
};

/**
 * Get employee leave balance
 * GET /api/salary/leaves/employee/:employeeId/balance
 */
export const getEmployeeLeaveBalance = async (req, res) => {
  try {
    const { year } = req.query;
    const currentYear = year ? parseInt(year) : new Date().getFullYear();

    const balance = await Leave.getLeaveBalance(req.params.employeeId, currentYear);

    res.status(200).json({
      success: true,
      data: balance
    });
  } catch (error) {
    console.error('Error fetching leave balance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch leave balance'
    });
  }
};

/**
 * Delete leave
 * DELETE /api/salary/leaves/:id
 */
export const deleteLeave = async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id);

    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave not found'
      });
    }

    // Only pending or rejected leaves can be deleted
    if (!['Pending', 'Rejected'].includes(leave.status)) {
      return res.status(400).json({
        success: false,
        message: 'Only pending or rejected leaves can be deleted'
      });
    }

    await leave.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Leave deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting leave:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete leave'
    });
  }
};

export const calculateSingleEmployeeSalarySnapshot = async (employee, employeeType, m, y) => {
  const startDate = new Date(y, m - 1, 1);
  const endDate = new Date(y, m, 0, 23, 59, 59, 999);
  const daysInMonth = endDate.getDate();

  // Get attendance records
  let empAttendance = await Attendance.find({
    employeeId: employee._id,
    date: { $gte: startDate, $lte: endDate }
  }).lean();

  const loaderShiftCount = employeeType === 'Loader' ? (employee.shiftCount || 2) : 1;
  if (loaderShiftCount === 1) {
    empAttendance = empAttendance.filter(a => a.shift === 'Shift-1');
  }

  const dateMap = {};
  empAttendance.forEach(a => {
    const d = new Date(a.date);
    const istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
    const dateKey = `${istTime.getUTCFullYear()}-${String(istTime.getUTCMonth() + 1).padStart(2, '0')}-${String(istTime.getUTCDate()).padStart(2, '0')}`;
    if (!dateMap[dateKey]) dateMap[dateKey] = [];
    dateMap[dateKey].push(a);
  });

  const sundayWorking = employeeType === 'Loader' ? (employee.sundayWorking !== false) : true;
  let present = 0, absent = 0, halfDay = 0, leave = 0, holiday = 0;

  Object.entries(dateMap).forEach(([dateStr, shifts]) => {
    const d = new Date(dateStr);
    const isSunday = d.getUTCDay() === 0;
    if (isSunday && !sundayWorking) return;

    const statuses = shifts.map(s => s.status);
    const allPresent = statuses.every(s => s === 'Present');
    const allAbsent = statuses.every(s => s === 'Absent');
    const allHoliday = statuses.every(s => s === 'Holiday');
    const allLeave = statuses.every(s => s === 'Leave');
    const allHalfDay = statuses.every(s => s === 'Half-Day');
    const hasPresent = statuses.includes('Present');
    const hasAbsent = statuses.includes('Absent');

    if (allPresent) present++;
    else if (allAbsent) absent++;
    else if (allHoliday) holiday++;
    else if (allLeave) leave++;
    else if (allHalfDay) halfDay++;
    else if (hasPresent && hasAbsent) halfDay++;
    else if (hasPresent) present++;
    else absent++;
  });

  // Get approved leaves
  const allLeaves = await Leave.find({
    employeeId: employee._id,
    status: 'Approved',
    $or: [
      { fromDate: { $gte: startDate, $lte: endDate } },
      { toDate: { $gte: startDate, $lte: endDate } },
      { fromDate: { $lte: startDate }, toDate: { $gte: endDate } }
    ]
  }).lean();

  const leaveDetails = { sickLeave: 0, casualLeave: 0, paidLeave: 0, unpaidLeave: 0, halfDays: 0 };
  let unpaidDays = 0;
  allLeaves.forEach(l => {
    switch (l.leaveType) {
      case 'Sick Leave': leaveDetails.sickLeave += l.numberOfDays; break;
      case 'Casual Leave': leaveDetails.casualLeave += l.numberOfDays; break;
      case 'Paid Leave': leaveDetails.paidLeave += l.numberOfDays; break;
      case 'Unpaid Leave': leaveDetails.unpaidLeave += l.numberOfDays; unpaidDays += l.numberOfDays; break;
      case 'Half Day': leaveDetails.halfDays += l.numberOfDays; break;
    }
  });

  const paidLeaveDays = leaveDetails.sickLeave + leaveDetails.casualLeave + leaveDetails.paidLeave;
  const workingDays = present + (halfDay * 0.5) + paidLeaveDays;

  const dailyWageRate = employee.dailyWage || 0;
  let commissionPerUnitForMonth = 0;
  let commissionSaleSourceForMonth;
  let basicAmount, commission = 0, grossSalary, perDaySalary;
  if (employeeType === 'Driver') {
    // Calculate RGB quantities from CashCollections for commission
    const cashCollections = await CashCollection.find({
      driverId: employee._id,
      segregationStatus: 'Fully Segregated',
      collectionDate: { $gte: startDate, $lte: endDate }
    }).lean();

    const driverLoadIds = [...new Set(cashCollections.map(cc => cc.driverLoadId).filter(Boolean).map(String))];
    const driverLoads = driverLoadIds.length > 0
      ? await DriverLoad.find({ _id: { $in: driverLoadIds } }).select('pickListTotals counterSalesTotals').lean()
      : [];
    const driverLoadMap = {};
    driverLoads.forEach(dl => { driverLoadMap[dl._id.toString()] = dl; });
    cashCollections.forEach(cc => {
      if (cc.driverLoadId) cc.driverLoadId = driverLoadMap[cc.driverLoadId.toString()] || null;
    });

    let picklistQty = 0, counterQty = 0;
    const nonCrateQty = (items = []) => items
      .filter(item => !/(crate|crt)/i.test(String(item?.productName || item?.productCode || '')))
      .reduce((sum, item) => sum + (item.quantity || 0), 0);

    cashCollections.forEach(cc => {
      const picklistSellQty = cc.driverLoadId?.pickListTotals?.totalSellQty || 0;
      const counterSaleItemCount = cc.driverLoadId?.counterSalesTotals?.totalItems ||
        cc.counterSalesCollection?.orders?.reduce((sum, o) => sum + (o.items?.length || 0), 0) || 0;
      const plBCItems = cc.picklistCollection?.billCancelItems || [];
      const csBCItems = cc.counterSalesCollection?.billCancelItems || [];
      const topLevelBCItems = cc.billCancelItems || [];
      let picklistBillCancelQty, csBillCancelQty;
      if (plBCItems.length > 0 || csBCItems.length > 0) {
        picklistBillCancelQty = nonCrateQty(plBCItems);
        csBillCancelQty = nonCrateQty(csBCItems);
      } else {
        picklistBillCancelQty = nonCrateQty(topLevelBCItems);
        csBillCancelQty = 0;
      }
      picklistQty += (picklistSellQty - picklistBillCancelQty);
      counterQty += (counterSaleItemCount - csBillCancelQty);
    });

    // Salary Management's table uses the Driver Short/More monthly totals as
    // the authoritative commission quantity. Use that same source here so a
    // profile never differs from the row that opened it (especially where
    // sales overrides or split bill-cancel adjustments are present).
    const monthlyDriverStats = await getDriverMonthlyStats(y, m);
    const driverMonthlySales = (monthlyDriverStats?.drivers || [])
      .find((stats) => String(stats.driverId) === String(employee._id));
    if (driverMonthlySales) {
      picklistQty = Number(driverMonthlySales.monthlyPicklistSalesTotal || 0);
      counterQty = Number(driverMonthlySales.monthlyCounterSalesTotal || 0);
    }

    const commissionSaleSource = employee.commissionSaleSource || 'both';
    const saleQty = commissionSaleSource === 'picklist' ? picklistQty
      : commissionSaleSource === 'counter' ? counterQty
        : picklistQty + counterQty;

    // ── Locked-Rate Logic for Employee Profile View ──
    // Retrieve any existing slip for this month to determine if we should lock rates.
    // If no saved slip exists, look up the rates that were active at the start of this month.
    const monthlyRate = getDriverRateForMonth(employee, m, y);
    const dailyWageForMonth = monthlyRate.dailyWage;
    commissionPerUnitForMonth = monthlyRate.commissionPerUnit;
    commissionSaleSourceForMonth = monthlyRate.commissionSaleSource;

    const finalSaleQty = commissionSaleSourceForMonth === 'picklist' ? picklistQty
      : commissionSaleSourceForMonth === 'counter' ? counterQty
        : picklistQty + counterQty;

    basicAmount = Math.round(dailyWageForMonth * workingDays);
    commission = Math.round(commissionPerUnitForMonth * finalSaleQty);
    grossSalary = basicAmount + commission;
    perDaySalary = dailyWageForMonth;
  } else {
    // Loader
    const loaderRate = getLoaderRateForMonth(employee, m, y);
    if (loaderRate.salaryType === 'daily') {
      perDaySalary = loaderRate.dailyWage;
      basicAmount = Math.round(loaderRate.dailyWage * workingDays);
    } else {
      const monthlySalary = loaderRate.monthlySalary;
      let totalWorkableDays = daysInMonth;
      if (!sundayWorking) {
        let sundaysInMonth = 0;
        for (let d = 1; d <= daysInMonth; d++) {
          if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0) sundaysInMonth++;
        }
        totalWorkableDays = daysInMonth - sundaysInMonth;
      }
      perDaySalary = monthlySalary / totalWorkableDays;
      basicAmount = Math.round(perDaySalary * workingDays);
    }
    grossSalary = basicAmount;
  }

  const unpaidLeaveDeduction = Math.round(perDaySalary * unpaidDays);
  const netSalary = grossSalary - unpaidLeaveDeduction;

  return {
    employeeId: {
      _id: employee._id,
      name: employee.name,
      phone: employee.phone,
      role: employeeType,
      salary: employeeType === 'Driver' ? employee.salary : getLoaderRateForMonth(employee, m, y).monthlySalary
    },
    employeeType,
    salaryCalcType: employeeType === 'Driver' ? 'daily+commission' : getLoaderRateForMonth(employee, m, y).salaryType,
    month: m,
    year: y,
    basicSalary: employeeType === 'Driver' ? perDaySalary : (getLoaderRateForMonth(employee, m, y).salaryType === 'monthly' ? getLoaderRateForMonth(employee, m, y).monthlySalary : getLoaderRateForMonth(employee, m, y).dailyWage),
    attendance: {
      totalDays: daysInMonth,
      presentDays: present,
      absentDays: absent,
      halfDays: halfDay,
      leaveDays: leave,
      paidLeaveDays,
      workingDays: Math.round(workingDays * 100) / 100
    },
    leaveDetails,
    earnings: {
      basicAmount,
      commission,
      commissionPerUnit: employeeType === 'Driver' ? commissionPerUnitForMonth : 0,
      commissionSaleSource: employeeType === 'Driver' ? commissionSaleSourceForMonth : undefined,
      bonus: 0,
      allowances: 0,
      overtime: 0
    },
    deductions: {
      absentDeduction: 0,
      unpaidLeaveDeduction,
      advanceDeduction: 0,
      loanDeduction: 0,
      lateFine: 0,
      other: 0
    },
    grossSalary,
    totalDeductions: unpaidLeaveDeduction,
    netSalary,
    paymentStatus: 'Pending',
    paidAmount: 0,
    paymentHistory: [],
    remarks: 'Calculated from attendance',
    status: 'Calculated',
    isVirtual: true
  };
};

const syncSavedSlips = async (employeeId, year, employee, employeeType) => {
  try {
    const slips = await SalarySlip.find({ employeeId, year });
    for (const slip of slips) {
      // Overwrite employee object values with what's locked in the saved slip
      // to ensure sync calculation doesn't use newer rates.
      // Call toObject() on Mongoose document to get a clean JS object clone
      const employeeClone = typeof employee.toObject === 'function' ? employee.toObject() : JSON.parse(JSON.stringify(employee));
      if (employeeType === 'Driver') {
        employeeClone.dailyWage = Number(slip.basicSalary);
        employeeClone.commissionPerUnit = Number(slip.earnings?.commission / (slip.attendance?.workingDays || 1)) || 0;
      }

      // Let's modify calculateSingleEmployeeSalarySnapshot to accept override rates or use the clone.
      // Better yet, calculateSingleEmployeeSalarySnapshot itself finds the existing slip and locks dailyWage.
      // But commissionPerUnit was calculated using the live employee.commissionPerUnit in calculateSingleEmployeeSalarySnapshot.
      // Let's check calculateSingleEmployeeSalarySnapshot lines 2252-2283:
      // We fixed it to look up rates at start of month.
      // However, if a saved slip exists, BOTH dailyWage AND commissionPerUnit should be locked to what's in that slip!
      // Let's check: slip.basicSalary is daily wage.
      // Does slip store the commission rate? It stores slip.earnings.commission.
      // If we recalculate, we should lock the commission rate to whatever was in effect.
      // Let's fetch the snapshot with the driver clone holding rates from the saved slip:
      if (employeeType === 'Driver') {
        // If there's a saved slip, we want to recalculate attendance changes but keep the exact rate.
        // Let's assign the saved slip rates to the clone so recalculate snapshot uses them:
        employeeClone.dailyWage = Number(slip.basicSalary);
        // We can get commissionPerUnit by checking the slip's commission rate or historical lookup.
        // Actually, if we use the clone, calculateSingleEmployeeSalarySnapshot will use the rates on the clone.
        // Let's make sure calculateSingleEmployeeSalarySnapshot uses the clone's dailyWage and commissionPerUnit
        // if they are overridden, or if we pass them.
      }

      const calculated = await calculateSingleEmployeeSalarySnapshot(employeeClone, employeeType, slip.month, year);

      const hasChanges =
        slip.attendance?.workingDays !== calculated.attendance?.workingDays ||
        slip.attendance?.presentDays !== calculated.attendance?.presentDays ||
        slip.attendance?.absentDays !== calculated.attendance?.absentDays ||
        slip.attendance?.halfDays !== calculated.attendance?.halfDays ||
        Number(slip.basicSalary || 0) !== Number(calculated.basicSalary || 0) ||
        Number(slip.earnings?.basicAmount || 0) !== Number(calculated.earnings?.basicAmount || 0) ||
        Number(slip.earnings?.commission || 0) !== Number(calculated.earnings?.commission || 0);

      if (hasChanges) {
        slip.salaryCalcType = calculated.salaryCalcType;
        slip.basicSalary = calculated.basicSalary;
        slip.attendance = calculated.attendance;
        slip.leaveDetails = calculated.leaveDetails;
        slip.earnings = calculated.earnings;
        slip.deductions.absentDeduction = calculated.deductions.absentDeduction || 0;
        slip.deductions.unpaidLeaveDeduction = calculated.deductions.unpaidLeaveDeduction || 0;

        await slip.save();

        const advanceAlreadyDeducted = Number(slip.deductions?.advanceDeduction || 0);
        const cashNetDue = Math.max(0, slip.netSalary - advanceAlreadyDeducted);
        const paid = Number(slip.paidAmount || 0);

        if (paid >= cashNetDue && cashNetDue > 0) {
          slip.paymentStatus = 'Paid';
        } else if (paid > 0) {
          slip.paymentStatus = 'Partially-Paid';
        } else {
          slip.paymentStatus = 'Pending';
        }

        if (slip.paymentStatus === 'Paid') {
          slip.status = 'Paid';
        }

        await slip.save();
        console.log(`[DEBUG syncSavedSlips] Synced slip for month ${slip.month}/${year}. Net: ${slip.netSalary}, Paid: ${slip.paidAmount}, Status: ${slip.paymentStatus}`);
      }
    }
  } catch (error) {
    console.error('[ERROR syncSavedSlips] Failed to sync slips:', error);
  }
};

/**
 * Get employee salary summary
 * GET /api/salary/employee/:employeeId/summary
 */
export const getEmployeeSalarySummary = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { year } = req.query;
    const currentYear = year ? parseInt(year) : new Date().getFullYear();
    const empObjId = new mongoose.Types.ObjectId(employeeId);

    // Get employee details (check both Driver and Loader)
    let employee = await Driver.findById(empObjId);
    let employeeType = 'Driver';
    if (!employee) {
      employee = await Loader.findById(empObjId);
      employeeType = 'Loader';
    }

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    // Sync any saved slips for this year first
    await syncSavedSlips(empObjId, currentYear, employee, employeeType);

    // Build monthly breakdown: always use LIVE calculation for salary numbers,
    // then overlay DB payment data (paidAmount, paymentHistory etc.) from any saved slip.
    // This ensures attendance changes are always reflected immediately in the profile.
    const salarySlips = [];
    for (let m = 1; m <= 12; m++) {
      const startDate = new Date(currentYear, m - 1, 1);
      const endDate = new Date(currentYear, m, 0, 23, 59, 59, 999);

      // Check if employee had any activity this month
      const hasAttendance = await Attendance.exists({
        employeeId: empObjId,
        date: { $gte: startDate, $lte: endDate }
      });
      const hasCollections = employeeType === 'Driver'
        ? await CashCollection.exists({ driverId: empObjId, collectionDate: { $gte: startDate, $lte: endDate } })
        : false;

      // Check for existing DB slip (to get payment data)
      const dbSlip = await SalarySlip.findOne({
        employeeId: empObjId,
        month: m,
        year: currentYear
      }).lean();

      if (dbSlip || hasAttendance || hasCollections) {
        // Always recalculate salary from live attendance
        const calculated = await calculateSingleEmployeeSalarySnapshot(employee, employeeType, m, currentYear);

        if (dbSlip) {
          // Merge: fresh salary numbers + DB payment data
          salarySlips.push({
            ...calculated,
            _id: dbSlip._id,
            paidAmount: dbSlip.paidAmount || 0,
            paymentStatus: dbSlip.paymentStatus || 'Pending',
            paymentHistory: dbSlip.paymentHistory || [],
            paymentDate: dbSlip.paymentDate || null,
            paymentMode: dbSlip.paymentMode || null,
            paymentReference: dbSlip.paymentReference || null,
            remarks: dbSlip.remarks || calculated.remarks,
            status: dbSlip.status || 'Draft',
            deductions: {
              ...calculated.deductions,
              advanceDeduction: dbSlip.deductions?.advanceDeduction || 0
            }
          });
        } else {
          // No DB slip yet — pure live calculation
          salarySlips.push(calculated);
        }
      }
    }


    // Get pending advances
    const pendingAdvances = await SalaryAdvance.getPendingAdvances(empObjId);
    const totalPendingAdvance = await SalaryAdvance.getTotalPendingAmount(empObjId);

    // Get leave balance
    const leaveBalance = await Leave.getLeaveBalance(employeeId, currentYear);

    // Calculate summary
    const summary = {
      employee: {
        id: employee._id,
        name: employee.name,
        phone: employee.phone,
        role: employee.role || employeeType,
        employeeType, // 'Driver' or 'Loader'
        basicSalary: employeeType === 'Driver' ? getLatestDriverRate(employee).salary : getLatestLoaderRate(employee).monthlySalary,
        // Pass these so the Profile modal card displays them
        dailyWage: employeeType === 'Driver' ? getLatestDriverRate(employee).dailyWage : getLatestLoaderRate(employee).dailyWage,
        currentDailyWage: employeeType === 'Driver' ? getLatestDriverRate(employee).dailyWage : getLatestLoaderRate(employee).dailyWage,
        commissionPerUnit: employeeType === 'Driver' ? getLatestDriverRate(employee).commissionPerUnit : 0,
        commissionSaleSource: employeeType === 'Driver' ? getLatestDriverRate(employee).commissionSaleSource : 'both',
        salaryType: employeeType === 'Loader' ? getLatestLoaderRate(employee).salaryType : undefined,
        monthlySalary: employeeType === 'Loader' ? getLatestLoaderRate(employee).monthlySalary : undefined,
        salaryRateHistory: employeeType === 'Driver' ? getMonthlyRateSchedule(employee).slice().reverse() : getMonthlyLoaderRateSchedule(employee).slice().reverse(),
        currentRateEffectiveMonth: employeeType === 'Driver' ? getLatestRateEffectiveMonth(employee) : getLatestLoaderRateEffectiveMonth(employee)
      },
      year: currentYear,
      totalGrossSalary: 0,
      totalDeductions: 0,
      totalNetSalary: 0,
      totalPaid: 0,
      totalPending: 0,
      totalAdvanceDeducted: 0,
      pendingAdvanceAmount: totalPendingAdvance,
      monthlyBreakdown: salarySlips,
      pendingAdvances,
      leaveBalance
    };

    salarySlips.forEach(slip => {
      summary.totalGrossSalary += slip.grossSalary;
      summary.totalDeductions += slip.totalDeductions;
      summary.totalNetSalary += slip.netSalary;
      summary.totalPaid += slip.paidAmount || 0;
      summary.totalPending += (slip.netSalary - (slip.paidAmount || 0));
      summary.totalAdvanceDeducted += slip.deductions?.advanceDeduction || 0;
    });

    res.status(200).json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Error fetching employee salary summary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch employee salary summary'
    });
  }
};

// ============= AUTO-CALCULATE ALL SALARIES (NO SAVE) =============

/**
 * Calculate salary for ALL active employees for a given month/year
 * Returns calculated data without saving — admin just marks paid/unpaid
 * GET /api/salary/calculate-all?month=2&year=2026
 */
export const calculateAllSalaries = async (req, res) => {
  try {
    const { month, year } = req.query;
    if (!month || !year) {
      return res.status(400).json({ success: false, message: 'Month and year are required' });
    }
    const m = parseInt(month);
    const y = parseInt(year);
    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 0, 23, 59, 59, 999);
    const daysInMonth = endDate.getDate();

    // Independent month datasets run together. Narrow projections avoid
    // hydrating unrelated employee fields during every payroll refresh.
    const monthlyDriverStatsPromise = getDriverMonthlyStats(y, m);
    const [drivers, loaders, allAttendance, allLeaves, allAdvances, existingSlips, priorSlips] = await Promise.all([
      // Salary Management must show every account in the driver collection,
      // including inactive drivers and admin/supervisor accounts listed there.
      // Attendance remains separately restricted to active employees.
      Driver.find({})
        .select('name phone active salary dailyWage commissionPerUnit commissionSaleSource salaryHistory salaryRateHistory createdAt')
        .lean(),
      Loader.find({})
        .select('name phone active salary monthlySalary dailyWage salaryType salaryRateHistory sundayWorking shiftCount createdAt')
        .lean(),
      Attendance.find({ date: { $gte: startDate, $lte: endDate } })
        .select('employeeId employeeType date shift status')
        .lean(),
      Leave.find({
        status: 'Approved',
        $or: [
          { fromDate: { $gte: startDate, $lte: endDate } },
          { toDate: { $gte: startDate, $lte: endDate } },
          { fromDate: { $lte: startDate }, toDate: { $gte: endDate } }
        ]
      }).select('employeeId leaveType numberOfDays fromDate toDate').lean(),
      SalaryAdvance.find({
        status: { $in: ['Approved', 'Recovering'] },
        'recovery.remainingAmount': { $gt: 0 },
        advanceDate: { $lte: endDate }
      }).select('employeeId amount recovery advanceDate reason').sort({ advanceDate: -1 }).lean(),
      SalarySlip.find({ month: m, year: y }).lean(),
      SalarySlip.find({
        $or: [
          { year: { $lt: y } },
          { year: y, month: { $lt: m } }
        ],
        remarks: CARRY_FORWARD_REMARK
      }).select('employeeId netSalary paidAmount remarks').lean()
    ]);
    const slipMap = {};
    existingSlips.forEach(s => { slipMap[s.employeeId.toString()] = s; });

    // Carry-forward: pick up ALL slips from previous months
    // that were explicitly carry-forwarded (remarks === CARRY_FORWARD_REMARK).
    const carryForwardMap = {};
    priorSlips.forEach((slip) => {
      const employeeKey = slip.employeeId?.toString();
      if (!employeeKey) return;

      const pendingForSlip = Math.max(0, Number(slip.netSalary || 0) - Number(slip.paidAmount || 0));
      if (pendingForSlip <= 0) return;

      carryForwardMap[employeeKey] = (carryForwardMap[employeeKey] || 0) + pendingForSlip;
    });

    // Get driver RGB sale quantities from CashCollections for the month
    // Uses same formula as RGB Reconciliation: totalPicklistSellQty - picklistBillCancelItems + totalCounterSaleItems - csBillCancelItems
    // Batch lookup: fetch collections first, then batch-fetch DriverLoads (avoids N populate sub-queries)
    // Driver Short/More is the authoritative monthly sales source below. Keep
    // empty fallback maps for legacy drivers without a stats row, without
    // scanning the same CashCollection month a second time here.
    const cashCollections = [];

    // Batch-fetch all referenced DriverLoads in one query
    const driverLoadIds = [...new Set(cashCollections.map(cc => cc.driverLoadId).filter(Boolean).map(String))];
    const driverLoads = driverLoadIds.length > 0
      ? await DriverLoad.find({ _id: { $in: driverLoadIds } }).select('pickListTotals counterSalesTotals').lean()
      : [];
    const driverLoadMap = {};
    driverLoads.forEach(dl => { driverLoadMap[dl._id.toString()] = dl; });
    // Attach to cash collections
    cashCollections.forEach(cc => {
      if (cc.driverLoadId) cc.driverLoadId = driverLoadMap[cc.driverLoadId.toString()] || null;
    });

    // Track picklist and counter sale quantities separately per driver
    // so per-driver commissionSaleSource ('both'|'picklist'|'counter') can pick the right qty
    const driverPicklistQtyMap = {};
    const driverCounterQtyMap = {};
    // Match both "Crate" and "CRT" product codes (substring match)
    const nonCrateQty = (items = []) => items
      .filter(item => !/(crate|crt)/i.test(String(item?.productName || item?.productCode || '')))
      .reduce((sum, item) => sum + (item.quantity || 0), 0);

    cashCollections.forEach(cc => {
      const dId = cc.driverId?.toString();
      if (!dId) return;

      // Picklist Sell Qty
      const picklistSellQty = cc.driverLoadId?.pickListTotals?.totalSellQty || 0;
      // Counter Sale Items count
      const counterSaleItemCount = cc.driverLoadId?.counterSalesTotals?.totalItems ||
        cc.counterSalesCollection?.orders?.reduce((sum, o) => sum + (o.items?.length || 0), 0) || 0;
      // Bill Cancel Items - split by picklist vs counter sale
      const plBCItems = cc.picklistCollection?.billCancelItems || [];
      const csBCItems = cc.counterSalesCollection?.billCancelItems || [];
      const topLevelBCItems = cc.billCancelItems || [];
      let picklistBillCancelQty, csBillCancelQty;
      if (plBCItems.length > 0 || csBCItems.length > 0) {
        picklistBillCancelQty = nonCrateQty(plBCItems);
        csBillCancelQty = nonCrateQty(csBCItems);
      } else {
        picklistBillCancelQty = nonCrateQty(topLevelBCItems);
        csBillCancelQty = 0;
      }

      // Net quantities per sale type (same RGB formula, split)
      const netPicklistQty = picklistSellQty - picklistBillCancelQty;
      const netCounterQty = counterSaleItemCount - csBillCancelQty;

      if (!driverPicklistQtyMap[dId]) driverPicklistQtyMap[dId] = 0;
      if (!driverCounterQtyMap[dId]) driverCounterQtyMap[dId] = 0;
      driverPicklistQtyMap[dId] += netPicklistQty;
      driverCounterQtyMap[dId] += netCounterQty;
    });

    // Use the exact signed monthly sales totals from Driver Short/More.
    // This keeps Salary Management aligned with salesQtyOverrides, bill-cancel
    // exclusions, and the selected Picklist/Counter commission source.
    const monthlyDriverStats = await monthlyDriverStatsPromise;
    const monthlySalesMap = {};
    (monthlyDriverStats?.drivers || []).forEach((driverStats) => {
      monthlySalesMap[driverStats.driverId] = {
        picklist: Number(driverStats.monthlyPicklistSalesTotal || 0),
        counter: Number(driverStats.monthlyCounterSalesTotal || 0),
        total: Number(driverStats.monthlySalesTotal || 0)
      };
    });

    // Build attendance map: { employeeId: { present, absent, halfDay, leave, holiday } }
    // shiftCount=1 → only Shift-1 records are used (drivers, loader-shift1)
    // shiftCount=2 → both shifts are combined per day (loader-shift2 only)
    const buildAttendanceSummary = (empId, empType, sundayWorking = true, shiftCount = 1) => {
      let empAttendance = allAttendance.filter(a =>
        a.employeeId.toString() === empId.toString() && a.employeeType === empType
      );

      // For single-shift employees, ONLY consider Shift-1 records.
      // This prevents stale/extra Shift-2 records from being combined and
      // incorrectly producing Half-Day status for drivers / loader-shift1.
      if (shiftCount === 1) {
        empAttendance = empAttendance.filter(a => a.shift === 'Shift-1');
      }

      let present = 0, absent = 0, halfDay = 0, leave = 0, holiday = 0;
      // Group by date to count unique days
      const dateMap = {};
      empAttendance.forEach(a => {
        // Convert to IST calendar date (shift UTC by 5.5 hours)
        const d = new Date(a.date);
        const istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
        const dateKey = `${istTime.getUTCFullYear()}-${String(istTime.getUTCMonth() + 1).padStart(2, '0')}-${String(istTime.getUTCDate()).padStart(2, '0')}`;
        if (!dateMap[dateKey]) dateMap[dateKey] = [];
        dateMap[dateKey].push(a);
      });

      // Count statuses — combine shifts per day using correct logic
      Object.entries(dateMap).forEach(([dateStr, shifts]) => {
        // Check if this is a Sunday (dateStr is YYYY-MM-DD, parse as UTC)
        const d = new Date(dateStr);
        const isSunday = d.getUTCDay() === 0;

        // If Sunday and this employee doesn't work Sundays, skip counting
        if (isSunday && !sundayWorking) return;

        const statuses = shifts.map(s => s.status);
        const allPresent = statuses.every(s => s === 'Present');
        const allAbsent = statuses.every(s => s === 'Absent');
        const allHoliday = statuses.every(s => s === 'Holiday');
        const allLeave = statuses.every(s => s === 'Leave');
        const allHalfDay = statuses.every(s => s === 'Half-Day');
        const hasPresent = statuses.includes('Present');
        const hasAbsent = statuses.includes('Absent');

        if (allPresent) present++;
        else if (allAbsent) absent++;
        else if (allHoliday) holiday++;
        else if (allLeave) leave++;
        else if (allHalfDay) halfDay++;
        else if (hasPresent && hasAbsent) halfDay++;  // mixed shift day = half-day (only for shiftCount=2)
        else if (hasPresent) present++;
        else absent++;
      });

      return { present, absent, halfDay, leave, holiday };
    };

    // Calculate leave details for an employee
    const getLeaveDetails = (empId) => {
      const empLeaves = allLeaves.filter(l => l.employeeId.toString() === empId.toString());
      const details = { sickLeave: 0, casualLeave: 0, paidLeave: 0, unpaidLeave: 0, halfDays: 0 };
      let unpaidDays = 0;
      empLeaves.forEach(leave => {
        switch (leave.leaveType) {
          case 'Sick Leave': details.sickLeave += leave.numberOfDays; break;
          case 'Casual Leave': details.casualLeave += leave.numberOfDays; break;
          case 'Paid Leave': details.paidLeave += leave.numberOfDays; break;
          case 'Unpaid Leave': details.unpaidLeave += leave.numberOfDays; unpaidDays += leave.numberOfDays; break;
          case 'Half Day': details.halfDays += leave.numberOfDays; break;
        }
      });
      return { details, unpaidDays };
    };

    // Get most recent unused advance for an employee
    const getLatestAdvance = (empId) => {
      const empAdvances = allAdvances.filter(a => a.employeeId.toString() === empId.toString());
      return empAdvances.length > 0 ? empAdvances[0] : null; // Already sorted by advanceDate desc
    };

    const results = [];

    for (const driver of drivers) {
      const empId = driver._id.toString();
      // Drivers are always single-shift (shiftCount=1) — only use Shift-1 records
      const summary = buildAttendanceSummary(empId, 'Driver', true, 1);
      const { details: leaveDetails, unpaidDays } = getLeaveDetails(empId);
      const paidLeaveDays = leaveDetails.sickLeave + leaveDetails.casualLeave + leaveDetails.paidLeave;
      const workingDays = summary.present + (summary.halfDay * 0.5) + paidLeaveDays;

      const latestRate = getLatestDriverRate(driver);
      const latestEffectiveMonth = getLatestRateEffectiveMonth(driver);
      const currentDailyWage = latestRate.dailyWage;

      // ── Locked-Rate Approach (prevents retroactive salary changes) ──
      // Both daily wage AND commission are locked to the historically-correct rate
      // for the start of this month. If a saved slip exists, the daily wage is
      // ALSO locked to what was stored in that slip (basicSalary) for extra safety.
      //
      // This prevents: changing a rate today from changing salary calculations
      // for months that have already been calculated (with or without a saved slip).
      const existingSlip = slipMap[empId];
      const rateAtMonthStart = getDriverRateForMonth(driver, m, y);

      let dailyWageForMonth;
      if (existingSlip && Number(existingSlip.basicSalary) > 0) {
        // Past month with saved slip — additionally locked to the rate in the slip
        dailyWageForMonth = Number(existingSlip.basicSalary);
      } else {
        // No existing slip — use the historically-correct rate for this month's start
        dailyWageForMonth = rateAtMonthStart.dailyWage;
      }

      // Commission: ALWAYS locked to the historically-correct rate for the month start.
      // Using currentCommission here was the bug — it caused retroactive recalculation
      // whenever the commission rate was changed.
      // The effective-month schedule is authoritative even when this month's
      // slip was already saved; only earlier months remain on earlier rates.
      dailyWageForMonth = rateAtMonthStart.dailyWage;
      const commissionPerUnit = rateAtMonthStart.commissionPerUnit;
      const commissionSaleSource = rateAtMonthStart.commissionSaleSource;

      const basicAmount = Math.round(dailyWageForMonth * workingDays);
      const unpaidLeaveDeduction = Math.round(dailyWageForMonth * unpaidDays);

      const monthlySales = monthlySalesMap[empId];
      const picklistQty = monthlySales ? monthlySales.picklist : (driverPicklistQtyMap[empId] || 0);
      const counterQty = monthlySales ? monthlySales.counter : (driverCounterQtyMap[empId] || 0);
      const saleQty = commissionSaleSource === 'picklist' ? picklistQty
        : commissionSaleSource === 'counter' ? counterQty
          : picklistQty + counterQty; // 'both'
      const commission = Math.round(commissionPerUnit * saleQty);
      const grossSalary = basicAmount + commission;

      const latestAdvance = getLatestAdvance(empId);

      results.push({
        employeeId: empId,
        employeeName: driver.name,
        employeePhone: driver.phone,
        employeeType: 'Driver',
        active: driver.active !== false,
        salaryCalcType: 'daily+commission',
        dailyWage: dailyWageForMonth,        // rate used for this month (may differ from current)
        monthlyBaseSalary: rateAtMonthStart.salary,
        currentDailyWage,                    // current driver rate (for display in profile)
        currentSalary: latestRate.salary,
        currentCommissionPerUnit: latestRate.commissionPerUnit,
        currentCommissionSaleSource: latestRate.commissionSaleSource,
        commissionPerUnit,
        commissionSaleSource,
        saleQty: Math.round(saleQty * 100) / 100,
        picklistSaleQty: Math.round(picklistQty * 100) / 100,
        counterSaleQty: Math.round(counterQty * 100) / 100,
        attendance: {
          totalDays: daysInMonth,
          presentDays: summary.present,
          absentDays: summary.absent,
          halfDays: summary.halfDay,
          leaveDays: summary.leave,
          paidLeaveDays,
          workingDays: Math.round(workingDays * 100) / 100,
          holidayDays: summary.holiday
        },
        leaveDetails,
        earnings: { basicAmount, commission, bonus: 0, allowances: 0, overtime: 0 },
        deductions: { unpaidLeaveDeduction, advanceDeduction: 0 },
        grossSalary,
        totalDeductions: unpaidLeaveDeduction,
        netSalary: grossSalary - unpaidLeaveDeduction,
        pendingAdvance: latestAdvance ? {
          _id: latestAdvance._id,
          amount: latestAdvance.amount,
          remainingAmount: latestAdvance.recovery?.remainingAmount || latestAdvance.amount,
          advanceDate: latestAdvance.advanceDate,
          reason: latestAdvance.reason
        } : null,
        carryForwardSalary: Number(carryForwardMap[empId] || 0),
        carryForwarded: existingSlip?.remarks === CARRY_FORWARD_REMARK,
        paymentStatus: existingSlip?.paymentStatus || 'Pending',
        paidAmount: existingSlip?.paidAmount || 0,
        advanceDeductionOnSlip: Number(existingSlip?.deductions?.advanceDeduction || 0),
        paymentDate: existingSlip?.paymentDate || null,
        slipId: existingSlip?._id || null,
        // Salary rate history for Employee Profile "Salary Structure" card
        salaryRateHistory: getMonthlyRateSchedule(driver).slice().reverse(),
        currentRateEffectiveMonth: latestEffectiveMonth
      });
    }

    for (const loader of loaders) {
      const empId = loader._id.toString();
      const loaderRate = getLoaderRateForMonth(loader, m, y);
      const latestLoaderRate = getLatestLoaderRate(loader);
      const sundayWorking = loader.sundayWorking !== false;
      const loaderShiftCount = loader.shiftCount || 2; // default 2 for backward compat
      // shiftCount=1 → only Shift-1 records used (no half-day from cross-shift mixing)
      // shiftCount=2 → both shifts combined per day (half-day logic applies)
      const summary = buildAttendanceSummary(empId, 'Loader', sundayWorking, loaderShiftCount);
      const { details: leaveDetails, unpaidDays } = getLeaveDetails(empId);
      const paidLeaveDays = leaveDetails.sickLeave + leaveDetails.casualLeave + leaveDetails.paidLeave;
      const workingDays = summary.present + (summary.halfDay * 0.5) + paidLeaveDays;

      let salaryCalcType, dailyWageRate, basicAmount, perDaySalary;
      if (loaderRate.salaryType === 'daily') {
        salaryCalcType = 'daily';
        dailyWageRate = loaderRate.dailyWage;
        perDaySalary = dailyWageRate;
        basicAmount = Math.round(dailyWageRate * workingDays);
      } else {
        salaryCalcType = 'monthly';
        const monthlySalary = loaderRate.monthlySalary;
        // Count actual working days in month (excluding Sundays if loader doesn't work Sundays)
        let totalWorkableDays = daysInMonth;
        if (!sundayWorking) {
          let sundaysInMonth = 0;
          for (let d = 1; d <= daysInMonth; d++) {
            if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0) sundaysInMonth++;
          }
          totalWorkableDays = daysInMonth - sundaysInMonth;
        }
        perDaySalary = monthlySalary / totalWorkableDays;
        dailyWageRate = perDaySalary;
        basicAmount = Math.round(perDaySalary * workingDays);
      }

      const grossSalary = basicAmount;
      const unpaidLeaveDeduction = Math.round(perDaySalary * unpaidDays);
      const latestAdvance = getLatestAdvance(empId);
      const existingSlip = slipMap[empId];

      results.push({
        employeeId: empId,
        employeeName: loader.name,
        employeePhone: loader.phone,
        employeeType: 'Loader',
        active: loader.active !== false,
        salaryCalcType,
        dailyWage: Math.round(dailyWageRate * 100) / 100,
        monthlySalary: loaderRate.monthlySalary,
        salaryType: loaderRate.salaryType,
        currentDailyWage: latestLoaderRate.dailyWage,
        currentMonthlySalary: latestLoaderRate.monthlySalary,
        currentSalaryType: latestLoaderRate.salaryType,
        salaryRateHistory: getMonthlyLoaderRateSchedule(loader).slice().reverse(),
        currentRateEffectiveMonth: getLatestLoaderRateEffectiveMonth(loader),
        sundayWorking,
        shiftCount: loader.shiftCount || 2,
        attendance: {
          totalDays: daysInMonth,
          presentDays: summary.present,
          absentDays: summary.absent,
          halfDays: summary.halfDay,
          leaveDays: summary.leave,
          paidLeaveDays,
          workingDays: Math.round(workingDays * 100) / 100,
          holidayDays: summary.holiday
        },
        leaveDetails,
        earnings: { basicAmount, commission: 0, bonus: 0, allowances: 0, overtime: 0 },
        deductions: { unpaidLeaveDeduction, advanceDeduction: 0 },
        grossSalary,
        totalDeductions: unpaidLeaveDeduction,
        netSalary: grossSalary - unpaidLeaveDeduction,
        pendingAdvance: latestAdvance ? {
          _id: latestAdvance._id,
          amount: latestAdvance.amount,
          remainingAmount: latestAdvance.recovery?.remainingAmount || latestAdvance.amount,
          advanceDate: latestAdvance.advanceDate,
          reason: latestAdvance.reason
        } : null,
        carryForwardSalary: Number(carryForwardMap[empId] || 0),
        carryForwarded: existingSlip?.remarks === CARRY_FORWARD_REMARK,
        paymentStatus: existingSlip?.paymentStatus || 'Pending',
        paidAmount: existingSlip?.paidAmount || 0,
        advanceDeductionOnSlip: Number(existingSlip?.deductions?.advanceDeduction || 0),
        paymentDate: existingSlip?.paymentDate || null,
        slipId: existingSlip?._id || null
      });
    }

    // Sync changed slips in one write instead of two sequential saves per employee.
    const calculatedByEmployee = new Map(results.map(result => [result.employeeId, result]));
    const slipSyncOps = [];
    for (const slip of existingSlips) {
      const calculated = calculatedByEmployee.get(slip.employeeId.toString());
      if (calculated) {
        const hasChanges =
          slip.netSalary !== calculated.netSalary ||
          slip.attendance?.workingDays !== calculated.attendance?.workingDays ||
          slip.attendance?.presentDays !== calculated.attendance?.presentDays ||
          slip.attendance?.absentDays !== calculated.attendance?.absentDays ||
          slip.attendance?.halfDays !== calculated.attendance?.halfDays;

        if (hasChanges) {
          const deductions = {
            ...(slip.deductions || {}),
            absentDeduction: calculated.deductions.absentDeduction || 0,
            unpaidLeaveDeduction: calculated.deductions.unpaidLeaveDeduction || 0
          };
          const grossSalary = Object.values(calculated.earnings || {})
            .reduce((sum, value) => sum + (Number(value) || 0), 0);
          const totalDeductions = Object.values(deductions)
            .reduce((sum, value) => sum + (Number(value) || 0), 0);
          const netSalary = grossSalary - totalDeductions;
          const advanceAlreadyDeducted = Number(deductions.advanceDeduction || 0);
          const cashNetDue = Math.max(0, netSalary - advanceAlreadyDeducted);
          const paid = Number(slip.paidAmount || 0);
          let paymentStatus;

          if (paid >= cashNetDue && cashNetDue > 0) {
            paymentStatus = 'Paid';
          } else if (paid > 0) {
            paymentStatus = 'Partially-Paid';
          } else {
            paymentStatus = 'Pending';
          }

          slipSyncOps.push({
            updateOne: {
              filter: { _id: slip._id },
              update: {
                $set: {
                  attendance: calculated.attendance,
                  leaveDetails: calculated.leaveDetails,
                  earnings: calculated.earnings,
                  deductions,
                  grossSalary,
                  totalDeductions,
                  netSalary,
                  paymentStatus,
                  ...(paymentStatus === 'Paid' ? { status: 'Paid' } : {})
                }
              }
            }
          });

          // update the calculated object in results with updated fields
          calculated.paymentStatus = paymentStatus;
          calculated.paidAmount = paid;
        }
      }
    }
    if (slipSyncOps.length > 0) {
      await SalarySlip.bulkWrite(slipSyncOps, { ordered: false });
    }

    // Sort: Drivers first, then Loaders, alphabetically
    results.sort((a, b) => {
      if (a.employeeType !== b.employeeType) return a.employeeType === 'Driver' ? -1 : 1;
      return a.employeeName.localeCompare(b.employeeName);
    });

    // Summary
    const totalGross = results.reduce((s, r) => s + r.grossSalary, 0);
    const totalDeductions = results.reduce((s, r) => s + r.totalDeductions, 0);
    const totalNet = results.reduce((s, r) => s + r.netSalary, 0);
    const totalPaid = results.reduce((s, r) => s + r.paidAmount, 0);

    res.status(200).json({
      success: true,
      data: {
        month: m,
        year: y,
        daysInMonth,
        employees: results,
        summary: {
          totalEmployees: results.length,
          totalDrivers: drivers.length,
          totalLoaders: loaders.length,
          totalGrossSalary: totalGross,
          totalDeductions,
          totalNetSalary: totalNet,
          totalPaid,
          totalPending: totalNet - totalPaid
        }
      }
    });
  } catch (error) {
    console.error('Error calculating salaries:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to calculate salaries' });
  }
};

/**
 * Mark salary as paid for an employee — saves/updates salary slip and optionally deducts advance
 * POST /api/salary/mark-paid
 */
export const markSalaryPaid = async (req, res) => {
  try {
    const { employeeId, employeeType, month, year, paymentMode, paymentReference, paidAmount, deductAdvance, advanceId, advanceDeductionAmount, cashDenominations, carryForwardOnly, salarySnapshot, paymentDate } = req.body;

    if (!employeeId || !month || !year) {
      return res.status(400).json({ success: false, message: 'employeeId, month, year required' });
    }

    const m = parseInt(month);
    const y = parseInt(year);
    const empType = employeeType || 'Driver';
    const empObjId = new mongoose.Types.ObjectId(employeeId);

    // Find existing slip first (avoids 6 unnecessary queries from generateSlip)
    let slip = await SalarySlip.findOne({ employeeId: empObjId, month: m, year: y });
    console.log('[DEBUG markSalaryPaid] Request:', { employeeId, month: m, year: y, paidAmount });
    console.log('[DEBUG markSalaryPaid] Found slip:', slip ? { _id: slip._id, month: slip.month, year: slip.year, paidAmount: slip.paidAmount, paymentStatus: slip.paymentStatus, remarks: slip.remarks } : null);

    if (!slip) {
      if (salarySnapshot && Number(salarySnapshot.netSalary || 0) > 0) {
        slip = buildSlipFromSettlementSnapshot({
          employeeId: empObjId,
          employeeType: empType,
          month: m,
          year: y,
          generatedBy: req.user._id,
          snapshot: salarySnapshot
        });
        await slip.save();
        console.log('[DEBUG markSalaryPaid] Created new slip:', { _id: slip._id, month: slip.month, year: slip.year });

      } else {
        // Fallback for flows that don't send settlement data
        const employee = empType === 'Loader'
          ? await Loader.findById(empObjId)
          : await Driver.findById(empObjId);
        if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

        const generated = await SalarySlip.generateSlip(empObjId, m, y, 0, req.user._id, empType, 0);
        slip = await SalarySlip.findById(generated._id);
      }
    }



    if (salarySnapshot) {
      applySettlementSnapshotToSlip(slip, salarySnapshot);
    }

    let advanceDeducted = null;
    const applyAdvanceDeduction = async () => {
      let pendingAdvances = [];
      if (advanceId) {
        const selectedAdvance = await SalaryAdvance.findById(advanceId);
        if (selectedAdvance && selectedAdvance.recovery?.remainingAmount > 0 && isAdvanceApplicableForPeriod(selectedAdvance, m, y)) {
          pendingAdvances = [selectedAdvance];
        }
      } else {
        pendingAdvances = await SalaryAdvance.find({
          employeeId: empObjId,
          employeeType: empType,
          status: { $in: ['Approved', 'Recovering'] },
          'recovery.remainingAmount': { $gt: 0 },
          advanceDate: { $lte: new Date(y, m, 0, 23, 59, 59, 999) }
        }).sort({ advanceDate: 1 });
      }

      const totalPendingAdvance = pendingAdvances.reduce(
        (sum, advance) => sum + (advance.recovery?.remainingAmount || 0),
        0
      );

      let deductionToApply = Math.max(0, Number(advanceDeductionAmount || 0));
      if (deductionToApply <= 0) {
        deductionToApply = totalPendingAdvance;
      }
      deductionToApply = Math.min(deductionToApply, totalPendingAdvance);

      let remainingToRecover = deductionToApply;
      const appliedRecoveries = [];
      for (const advance of pendingAdvances) {
        if (remainingToRecover <= 0) break;
        const remainingAmount = advance.recovery?.remainingAmount || 0;
        if (remainingAmount <= 0) continue;

        const recoveryAmount = Math.min(remainingAmount, remainingToRecover);
        await advance.recordRecovery(m, y, recoveryAmount, slip._id);

        appliedRecoveries.push({
          advanceId: advance._id,
          amount: recoveryAmount,
          recoveryMonth: m,
          recoveryYear: y
        });

        remainingToRecover -= recoveryAmount;
      }

      const recoveredNow = appliedRecoveries.reduce((sum, rec) => sum + rec.amount, 0);
      if (recoveredNow > 0) {
        advanceDeducted = { amount: recoveredNow, count: appliedRecoveries.length };
        slip.deductions.advanceDeduction = recoveredNow;
        slip.advancePayments = appliedRecoveries;
        await slip.save();
      }
    };

    if (carryForwardOnly) {
      if (deductAdvance) {
        await applyAdvanceDeduction();
      }

      if (!slip.paymentStatus) {
        slip.paymentStatus = 'Pending';
      }
      slip.status = 'Approved';
      slip.remarks = CARRY_FORWARD_REMARK;
      await slip.save();

      return res.status(200).json({
        success: true,
        message: 'Salary moved to carry forward',
        data: {
          slip,
          advanceDeducted,
          paymentAllocations: [],
          unallocatedAmount: 0,
          carryForwardOnly: true
        }
      });
    }

    // Handle advance deduction if requested (single or multiple pending advances)
    if (deductAdvance) {
      await applyAdvanceDeduction();
    }

    // Mark as paid
    const amount = Math.max(0, parseFloat(paidAmount) || slip.netSalary);

    let normalizedCashDenominations = null;
    if ((paymentMode || 'Cash') === 'Cash') {
      normalizedCashDenominations = await validateCashDenominations(cashDenominations, amount);
    }

    const employee = empType === 'Loader'
      ? await Loader.findById(empObjId)
      : await Driver.findById(empObjId);
    if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

    // Create a single expense entry representing this cash/bank transaction
    const salaryExpense = await createSalaryExpenseEntry({
      amount,
      paymentMode: paymentMode || 'Cash',
      paymentReference: paymentReference || '',
      employeeName: employee.name || 'Employee',
      employeeType: empType,
      month: m,
      year: y,
      cashDenominations: normalizedCashDenominations,
      userId: req.user?._id || req.user?.id,
      paymentDate: paymentDate || null
    });
    const salaryExpenseId = salaryExpense?._id || null;

    // Find all monthly slips (saved or dynamic) chronologically up to m/y
    const targetSlips = [];
    for (let yr = 2025; yr <= y; yr++) {
      const maxM = (yr === y) ? m : 12;
      for (let mnth = 1; mnth <= maxM; mnth++) {
        // Find existing slip
        let slipObj = await SalarySlip.findOne({ employeeId: empObjId, month: mnth, year: yr });
        if (slipObj) {
          targetSlips.push(slipObj);
        } else {
          // If no slip, check if they worked
          const startDate = new Date(yr, mnth - 1, 1);
          const endDate = new Date(yr, mnth, 0, 23, 59, 59, 999);
          const hasAttendance = await Attendance.exists({
            employeeId: empObjId,
            date: { $gte: startDate, $lte: endDate }
          });
          const hasCollections = empType === 'Driver'
            ? await CashCollection.exists({ driverId: empObjId, collectionDate: { $gte: startDate, $lte: endDate } })
            : false;

          if (hasAttendance || hasCollections) {
            const calculated = await calculateSingleEmployeeSalarySnapshot(employee, empType, mnth, yr);
            const tempSlip = buildSlipFromSettlementSnapshot({
              employeeId: empObjId,
              employeeType: empType,
              month: mnth,
              year: yr,
              generatedBy: req.user?._id || req.user?.id,
              snapshot: {
                salaryCalcType: calculated.salaryCalcType || (empType === 'Driver' ? 'DriverDaily' : 'LoaderMonthly'),
                basicSalary: calculated.basicSalary || 0,
                monthlySalary: calculated.monthlySalary || 0,
                dailyWage: calculated.dailyWage || 0,
                attendance: calculated.attendance || {},
                leaveDetails: calculated.leaveDetails || {},
                earnings: calculated.earnings || {},
                deductions: calculated.deductions || {},
                grossSalary: calculated.grossSalary || 0,
                totalDeductions: calculated.totalDeductions || 0,
                netSalary: calculated.netSalary || 0
              }
            });
            targetSlips.push(tempSlip);
          }
        }
      }
    }

    // Perform FIFO allocation on targetSlips
    let amountRemaining = amount;
    const paymentAllocations = [];

    for (const targetSlip of targetSlips) {
      if (amountRemaining <= 0) break;

      const advanceAlreadyDeducted = Number(targetSlip.deductions?.advanceDeduction || 0);
      const cashNetDue = Math.max(0, targetSlip.netSalary - advanceAlreadyDeducted);
      const paid = Number(targetSlip.paidAmount || 0);
      const pending = Math.max(0, cashNetDue - paid);

      if (pending > 0) {
        const alloc = Math.min(amountRemaining, pending);
        amountRemaining -= alloc;

        if (targetSlip.isNew) {
          await targetSlip.save();
        }

        await targetSlip.markAsPaid(paymentMode || 'Cash', paymentReference || '', alloc, paymentDate || null, salaryExpenseId);

        paymentAllocations.push({
          salarySlipId: targetSlip._id,
          month: targetSlip.month,
          year: targetSlip.year,
          amount: alloc
        });
      }
    }

    // If there is still amount remaining, allocate it to the requested month's slip (current slip)
    if (amountRemaining > 0) {
      let currentSlip = targetSlips.find(s => s.month === m && s.year === y);
      if (!currentSlip) {
        currentSlip = buildSlipFromSettlementSnapshot({
          employeeId: empObjId,
          employeeType: empType,
          month: m,
          year: y,
          generatedBy: req.user?._id || req.user?.id,
          snapshot: salarySnapshot || { netSalary: 0 }
        });
      }

      if (currentSlip.isNew) {
        await currentSlip.save();
      }

      await currentSlip.markAsPaid(paymentMode || 'Cash', paymentReference || '', amountRemaining, paymentDate || null, salaryExpenseId);

      paymentAllocations.push({
        salarySlipId: currentSlip._id,
        month: currentSlip.month,
        year: currentSlip.year,
        amount: amountRemaining
      });
      amountRemaining = 0;
    }

    res.status(200).json({
      success: true,
      message: 'Salary marked as paid with FIFO allocation',
      data: {
        advanceDeducted,
        paymentAllocations,
        unallocatedAmount: amountRemaining
      }
    });
  } catch (error) {
    console.error('Error marking salary paid:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to mark salary as paid' });
  }
};

/**
 * Reset Sanjay's salary history, slips, advances, and related expenses for clean testing.
 * POST /api/salary/reset-sanjay
 */
export const resetSanjayData = async (req, res) => {
  try {
    const sanjay = await Driver.findOne({ name: /Sanjay/i });
    if (!sanjay) {
      return res.status(404).json({ success: false, message: 'Driver Sanjay not found' });
    }
    const empId = sanjay._id;

    const slipRes = await SalarySlip.deleteMany({ employeeId: empId });
    const advRes = await SalaryAdvance.deleteMany({ employeeId: empId });
    const expRes = await Expense.deleteMany({
      $or: [
        { paidTo: /Sanjay/i },
        { description: /Sanjay/i },
        { remarks: /Sanjay/i }
      ]
    });
    const cashRes = await CashManagement.deleteMany({
      remarks: /Sanjay/i
    });

    res.status(200).json({
      success: true,
      message: 'Sanjay data reset successfully',
      data: {
        slipsDeleted: slipRes.deletedCount,
        advancesDeleted: advRes.deletedCount,
        expensesDeleted: expRes.deletedCount,
        cashTransactionsDeleted: cashRes.deletedCount
      }
    });
  } catch (error) {
    console.error('Error resetting Sanjay data:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Reset all salary slips, advances, expenses, and cash management entries for all employees.
 * POST /api/salary/reset-all
 */
export const resetAllSalaryData = async (req, res) => {
  try {
    // 1. Delete all salary slips
    const slipRes = await SalarySlip.deleteMany({});

    // 2. Delete all salary advances
    const advRes = await SalaryAdvance.deleteMany({});

    // 3. Delete all expenses related to salary
    const expRes = await Expense.deleteMany({
      $or: [
        { category: 'Salary' },
        { subCategory: /Salary/i },
        { remarks: /Auto-created from salary payment/i }
      ]
    });

    // 4. Delete all cash management entries related to salary
    const cashRes = await CashManagement.deleteMany({
      $or: [
        { remarks: /Salary payment/i },
        { remarks: /Advance payment/i },
        { remarks: /Advance return/i }
      ]
    });

    res.status(200).json({
      success: true,
      message: 'All salary data reset successfully',
      data: {
        slipsDeleted: slipRes.deletedCount,
        advancesDeleted: advRes.deletedCount,
        expensesDeleted: expRes.deletedCount,
        cashTransactionsDeleted: cashRes.deletedCount
      }
    });
  } catch (error) {
    console.error('Error resetting all salary data:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
