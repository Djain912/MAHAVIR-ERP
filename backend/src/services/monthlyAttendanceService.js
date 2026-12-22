import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import Attendance from '../models/Attendance.js';
import Driver from '../models/Driver.js';
import Loader from '../models/Loader.js';
import SalarySlip from '../models/SalarySlip.js';
import AttendanceRemark from '../models/AttendanceRemark.js';
import { monthlyPayDivisor, payrollDays } from '../utils/payrollMonth.js';
import { getDriverRateForMonth } from '../utils/salaryRateSchedule.js';
import { getLoaderRateForMonth } from '../utils/loaderSalaryRateSchedule.js';

export const monthlyStatuses = ['Present', 'Absent', 'Half-Day', 'Holiday'];
const shifts = ['Shift-1', 'Shift-2'];
const dateKey = date => new Date(date).toISOString().slice(0, 10);
const rowKey = (employeeId, shift) => `${employeeId}:${shift}`;
const countStatuses = records => Object.fromEntries(
  monthlyStatuses.map(status => [status, records.filter(record => record.status === status).length])
);

export function attendanceMonth(value) {
  if (typeof value !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new Error('Select a valid month and year.');
  }
  const [year, month] = value.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const dates = Array.from({ length: new Date(Date.UTC(year, month, 0)).getUTCDate() },
    (_, index) => dateKey(Date.UTC(year, month - 1, index + 1)));
  return { year, month, start, end, dates, basisDays: payrollDays(year, month) };
}

export function buildMonthlyRoster(dates, employees, attendance, salarySlips, basisDays = dates.length) {
  const lockedIds = new Set(salarySlips.map(slip => String(slip.employeeId)));
  const byShift = new Map();
  for (const record of attendance) {
    const key = rowKey(record.employeeId, record.shift);
    if (!byShift.has(key)) byShift.set(key, []);
    byShift.get(key).push(record);
  }
  return employees.flatMap(employee => {
    const employeeId = String(employee._id);
    const twoShifts = employee.employeeType === 'Loader' && Number(employee.shiftCount ?? 2) === 2;
    const validDates = employee.employeeType === 'Loader' && employee.sundayWorking === false
      ? dates.filter(date => new Date(date).getUTCDay() !== 0) : dates;
    const salaryLocked = lockedIds.has(employeeId);
    return shifts.slice(0, twoShifts ? 2 : 1).map(shift => {
      const records = byShift.get(rowKey(employeeId, shift)) || [];
      const occupied = new Set(records.map(record => dateKey(record.date)));
      const available = validDates.filter(date => !occupied.has(date));
      return {
        employeeId, employeeType: employee.employeeType, name: employee.name, shift, twoShifts,
        counts: countStatuses(records), leave: records.filter(record => record.status === 'Leave').length,
        recordedDays: occupied.size,
        remaining: Math.max(0, Math.min(available.length, basisDays - occupied.size)),
        salaryLocked
      };
    });
  });
}

export function planMonthlyAttendance(dates, employees, attendance, salarySlips, entries, basisDays = dates.length) {
  const rows = buildMonthlyRoster(dates, employees, attendance, salarySlips, basisDays);
  const roster = new Map(rows.map(row => [rowKey(row.employeeId, row.shift), row]));
  const employeeById = new Map(employees.map(employee => [String(employee._id), employee]));
  const calendar = new Map(attendance.map(record => [
    `${rowKey(record.employeeId, record.shift)}:${dateKey(record.date)}`, record.status
  ]));

  if (!Array.isArray(entries) || !entries.length) {
    throw new Error('Enter monthly counts for at least one employee.');
  }
  if (entries.length > rows.length) throw new Error('An employee or shift is invalid or listed twice.');
  const seen = new Set();
  const requested = entries.map(entry => {
    const { employeeId, shift, counts } = entry || {};
    const key = rowKey(employeeId, shift);
    const row = roster.get(key);
    if (!row || seen.has(key)) throw new Error('An employee or shift is invalid or listed twice.');
    seen.add(key);
    if (row.salaryLocked) throw new Error(`${row.name} already has a salary slip for this month.`);
    const additions = monthlyStatuses.map(status => {
      const total = counts?.[status];
      if (!Number.isInteger(total) || total < row.counts[status] || total > dates.length) {
        throw new Error(`${row.name} · ${shift} must keep the already recorded ${status} count.`);
      }
      return [status, total - row.counts[status]];
    });
    if (additions.reduce((sum, [, count]) => sum + count, 0) > row.remaining) {
      throw new Error(`${row.name} · ${shift} has only ${row.remaining} unmarked working dates.`);
    }
    return { row, additions };
  });

  const additions = [];
  const automatic = new Set();
  // Plan shift 1 before shift 2. Match the other shift's status where possible
  // so these totals do not introduce avoidable mixed-shift payroll days.
  requested.sort((a, b) => a.row.employeeId.localeCompare(b.row.employeeId) || a.row.shift.localeCompare(b.row.shift));
  for (const { row, additions: statuses } of requested) {
    const { employeeId, shift, employeeType, name } = row;
    const employee = employeeById.get(employeeId);
    const key = rowKey(employeeId, shift);
    const otherKey = rowKey(employeeId, shift === 'Shift-1' ? 'Shift-2' : 'Shift-1');
    const available = dates.filter(date => !calendar.has(`${key}:${date}`) &&
      (employeeType !== 'Loader' || employee.sundayWorking !== false || new Date(date).getUTCDay() !== 0));
    const matchingDates = new Map(monthlyStatuses.map(status => [
      status, available.filter(date => calendar.get(`${otherKey}:${date}`) === status).sort((a, b) =>
        Number(automatic.has(`${otherKey}:${a}`)) - Number(automatic.has(`${otherKey}:${b}`)) || a.localeCompare(b))
    ]));
    const usedDates = new Set();
    const add = (date, status) => {
      additions.push({ employeeId, employeeType, name, shift, date, status });
      calendar.set(`${key}:${date}`, status);
      automatic.add(`${key}:${date}`);
      usedDates.add(date);
    };
    const unmatched = [];
    for (const [status, count] of statuses) {
      const matching = matchingDates.get(status).slice(0, count);
      matching.forEach(date => add(date, status));
      unmatched.push([status, count - matching.length]);
    }
    // Keep both shifts on the same dates where possible, then use any
    // remaining dates. This keeps partial months from spanning extra days.
    const remainingDates = available.filter(date => !usedDates.has(date)).sort((a, b) =>
      Number(calendar.has(`${otherKey}:${b}`)) - Number(calendar.has(`${otherKey}:${a}`)) || a.localeCompare(b));
    let index = 0;
    for (const [status, count] of unmatched) {
      for (let i = 0; i < count; i++) add(remainingDates[index++], status);
    }
  }
  if (!additions.length) throw new Error('There are no new attendance days to add.');
  const existing = attendance.map(record => [
    String(record.employeeId), record.shift, dateKey(record.date), record.status
  ]).sort();
  const token = createHash('sha256').update(JSON.stringify([dates[0], existing, additions])).digest('hex');
  return { additions, token };
}

async function loadMonth(period, session = null) {
  const { start, end, month, year } = period;
  // Execute queries in sequence inside a MongoDB transaction.
  const drivers = await Driver.find({ active: true }).select('name').sort({ name: 1 }).session(session).lean();
  const loaders = await Loader.find({ active: true }).select('name shiftCount sundayWorking').sort({ name: 1 }).session(session).lean();
  const employees = [
    ...drivers.map(driver => ({ ...driver, employeeType: 'Driver' })),
    ...loaders.map(loader => ({ ...loader, employeeType: 'Loader' }))
  ];
  const ids = employees.map(employee => employee._id);
  const attendance = await Attendance.find({ employeeId: { $in: ids }, date: { $gte: start, $lt: end } })
    .select('employeeId date shift status').session(session).lean();
  const salarySlips = await SalarySlip.find({ employeeId: { $in: ids }, month, year })
    .select('employeeId').session(session).lean();
  return { employees, attendance, salarySlips };
}

export async function getMonthlyMarking(month) {
  const period = attendanceMonth(month);
  const { employees, attendance, salarySlips } = await loadMonth(period);
  return {
    month, days: period.basisDays,
    rows: buildMonthlyRoster(period.dates, employees, attendance, salarySlips, period.basisDays)
  };
}

async function findAttendanceEmployee(employeeId) {
  if (!mongoose.isObjectIdOrHexString(employeeId)) throw new Error('Invalid employee.');
  const common = 'name active phone salary dailyWage salaryRateHistory createdAt';
  const driver = await Driver.findById(employeeId)
    .select(`${common} mgr role commissionPerUnit commissionSaleSource salaryHistory`).lean();
  if (driver) return { ...driver, employeeType: 'Driver' };
  const loader = await Loader.findById(employeeId)
    .select(`${common} address joiningDate shiftCount sundayWorking salaryType monthlySalary`).lean();
  if (!loader) throw new Error('Employee not found.');
  return { ...loader, employeeType: 'Loader' };
}

export async function getMonthlyAttendanceProfile(month, employeeId) {
  const period = attendanceMonth(month);
  const employee = await findAttendanceEmployee(employeeId);
  const { employeeType, name, phone, role, active, mgr, address, joiningDate, sundayWorking } = employee;
  const [attendance, salarySlips, remarks] = await Promise.all([
    Attendance.find({ employeeId, date: { $gte: period.start, $lt: period.end } }).select('date shift status remarks').sort({ date: 1, shift: 1 }).lean(),
    SalarySlip.find({ employeeId, month: period.month, year: period.year }).select('employeeId').lean(),
    AttendanceRemark.find({ employeeId, month }).select('text createdAt').sort({ createdAt: -1 }).lean()
  ]);
  const rate = employeeType === 'Loader'
    ? getLoaderRateForMonth(employee, period.month, period.year)
    : getDriverRateForMonth(employee, period.month, period.year);
  const dailyRate = rate.salaryType === 'monthly'
    ? rate.monthlySalary / monthlyPayDivisor(period.year, period.month, sundayWorking !== false)
    : rate.dailyWage;
  return {
    employee: { employeeType, name, phone, role, active, mgr, address, joiningDate, sundayWorking, ...rate, dailyRate },
    rows: buildMonthlyRoster(period.dates, [employee], attendance.map(record => ({ ...record, employeeId })),
      salarySlips, period.basisDays),
    attendance, remarks
  };
}

export async function addMonthlyAttendanceRemark(month, employeeId, text, createdBy) {
  attendanceMonth(month);
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 1000) {
    throw new Error('Enter a remark between 1 and 1,000 characters.');
  }
  const { employeeType } = await findAttendanceEmployee(employeeId);
  const remark = await AttendanceRemark.create({ employeeId, employeeType, month, text: text.trim(), createdBy });
  return { _id: remark._id, text: remark.text, createdAt: remark.createdAt };
}

export async function deleteMonthlyAttendanceRemark(month, employeeId, remarkId) {
  attendanceMonth(month);
  if (![employeeId, remarkId].every(id => mongoose.isObjectIdOrHexString(id))) throw new Error('Invalid remark.');
  const { deletedCount } = await AttendanceRemark.deleteOne({ _id: remarkId, employeeId, month });
  if (!deletedCount) throw new Error('Remark not found for this employee and month.');
  return { deleted: true };
}

export async function previewMonthlyMarking(month, entries) {
  const period = attendanceMonth(month);
  const { employees, attendance, salarySlips } = await loadMonth(period);
  return planMonthlyAttendance(period.dates, employees, attendance, salarySlips, entries, period.basisDays);
}

export async function saveMonthlyMarking(month, entries, expectedToken, markedBy) {
  const period = attendanceMonth(month);
  if (typeof expectedToken !== 'string') throw new Error('Review the planned dates before saving.');
  return mongoose.connection.transaction(async session => {
    const { employees, attendance, salarySlips } = await loadMonth(period, session);
    const plan = planMonthlyAttendance(period.dates, employees, attendance, salarySlips, entries, period.basisDays);
    if (plan.token !== expectedToken) throw new Error('Attendance changed. Review a fresh preview before saving.');

    await Attendance.insertMany(plan.additions.map(({ employeeId, employeeType, date, shift, status }) => ({
      employeeId, employeeType, date: new Date(date), shift, status, markedBy,
      remarks: 'Entered as a monthly total. Date assigned from unmarked days.'
    })), { session, ordered: true });
    return { added: plan.additions.length };
  });
}
