import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Attendance from '../src/models/Attendance.js';
import Driver from '../src/models/Driver.js';
import Loader from '../src/models/Loader.js';
import SalarySlip from '../src/models/SalarySlip.js';
import AttendanceRemark from '../src/models/AttendanceRemark.js';
import {
  attendanceMonth, buildMonthlyRoster, planMonthlyAttendance, saveMonthlyMarking,
  addMonthlyAttendanceRemark, deleteMonthlyAttendanceRemark
} from '../src/services/monthlyAttendanceService.js';

const driver = { _id: 'driver', name: 'Driver', employeeType: 'Driver' };
const loader = { _id: 'loader', name: 'Loader', employeeType: 'Loader', shiftCount: 2, sundayWorking: false };
const dates = attendanceMonth('2026-12').dates;
const counts = (Present = 0, Absent = 0, halfDay = 0, Holiday = 0) =>
  ({ Present, Absent, 'Half-Day': halfDay, Holiday });
const entry = (employeeId, shift, values) => ({ employeeId, shift, counts: values });

test('monthly roster supports leap years, shift counts, approved history and saved slips', () => {
  assert.equal(attendanceMonth('2028-02').dates.length, 29);
  assert.throws(() => attendanceMonth('2026-13'), /valid month/);
  const rows = buildMonthlyRoster(dates, [driver, loader], [
    { employeeId: 'loader', shift: 'Shift-1', date: '2026-12-01', status: 'Leave' }
  ], [{ employeeId: 'driver' }]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].salaryLocked, true);
  assert.equal(rows[1].leave, 1);
  assert.equal(rows[1].remaining, 26);
  assert.equal(rows[2].remaining, 27);
});

test('monthly planning retains daily records and matches two shifts by date', () => {
  const history = [{ employeeId: 'loader', shift: 'Shift-1', date: '2026-12-02', status: 'Present' }];
  const before = structuredClone(history);
  const entries = [entry('loader', 'Shift-1', counts(2, 1)), entry('loader', 'Shift-2', counts(1, 2))];
  const { additions, token } = planMonthlyAttendance(dates, [loader], history, [], entries);
  assert.deepEqual(history, before);
  assert.equal(additions.length, 5);
  assert(!additions.some(row => row.date === '2026-12-02' && row.shift === 'Shift-1'));
  assert.equal(additions.find(row => row.date === '2026-12-02' && row.shift === 'Shift-2').status, 'Present');
  assert.equal(new Set(additions.map(row => row.date)).size, 3);
  assert.equal(planMonthlyAttendance(dates, [loader], history, [], [...entries].reverse()).token, token);
  const changed = [...history, { employeeId: 'loader', shift: 'Shift-1', date: '2026-12-20', status: 'Holiday' }];
  const changedEntries = [entry('loader', 'Shift-1', counts(2, 1, 0, 1)), entries[1]];
  assert.notEqual(planMonthlyAttendance(dates, [loader], changed, [], changedEntries).token, token);
});

test('invalid totals, duplicate rows, paid months and unsupported shifts are rejected', () => {
  const history = [{ employeeId: 'driver', shift: 'Shift-1', date: '2026-12-01', status: 'Present' }];
  const valid = entry('driver', 'Shift-1', counts(2));
  assert.throws(() => planMonthlyAttendance(dates, [driver], history, [], [entry('driver', 'Shift-1', counts())]), /recorded Present/);
  assert.throws(() => planMonthlyAttendance(dates, [driver], history, [], [entry('driver', 'Shift-1', counts(31, 1))]), /only 30/);
  assert.throws(() => planMonthlyAttendance(dates, [driver], history, [], [entry('driver', 'Shift-2', counts(1))]), /invalid/);
  assert.throws(() => planMonthlyAttendance(dates, [driver], history, [], [valid, valid]), /twice/);
  assert.throws(() => planMonthlyAttendance(dates, [driver], history, [{ employeeId: 'driver' }], [valid]), /already has a salary slip/);
});

test('December opens with a 30-day budget and preserves older or already recorded calendar dates', () => {
  const december = attendanceMonth('2026-12');
  const october = attendanceMonth('2026-10');
  assert.equal(december.basisDays, 30);
  assert.equal(october.basisDays, 31);
  assert.equal(december.dates.length, 31);
  const entries = [entry('driver', 'Shift-1', counts(28, 2))];
  const plan = planMonthlyAttendance(december.dates, [driver], [], [], entries, december.basisDays);
  assert.equal(new Set(plan.additions.map(row => row.date)).size, 30);
  assert.throws(() => planMonthlyAttendance(december.dates, [driver], [], [],
    [entry('driver', 'Shift-1', counts(29, 2))], december.basisDays), /only 30/);
  const existing = december.dates.map(date => ({ employeeId: 'driver', shift: 'Shift-1', date, status: 'Present' }));
  const [row] = buildMonthlyRoster(december.dates, [driver], existing, [], december.basisDays);
  assert.equal(row.counts.Present, 31);
  assert.equal(row.remaining, 0);
});

test('attendance remarks are validated and scoped to their employee and month', async t => {
  const employeeId = new mongoose.Types.ObjectId().toString();
  const remarkId = new mongoose.Types.ObjectId().toString();
  const createdAt = new Date('2026-12-20T00:00:00Z');
  t.mock.method(Driver, 'findById', () => ({
    select() { return this; },
    async lean() { return driver; }
  }));
  const create = t.mock.method(AttendanceRemark, 'create', async data => ({ ...data, _id: remarkId, createdAt }));
  const remove = t.mock.method(AttendanceRemark, 'deleteOne', async query => ({
    deletedCount: Number(query.employeeId === employeeId && query._id === remarkId && query.month === '2026-12')
  }));
  await assert.rejects(addMonthlyAttendanceRemark('2026-12', employeeId, ' '), /1,000/);
  assert.deepEqual(await addMonthlyAttendanceRemark('2026-12', employeeId, '  Approved late arrival  ', employeeId),
    { _id: remarkId, text: 'Approved late arrival', createdAt });
  assert.deepEqual(create.mock.calls[0].arguments[0], {
    employeeId, employeeType: 'Driver', month: '2026-12', text: 'Approved late arrival', createdBy: employeeId
  });
  await assert.rejects(deleteMonthlyAttendanceRemark('2027-01', employeeId, remarkId), /not found/);
  assert.deepEqual(await deleteMonthlyAttendanceRemark('2026-12', employeeId, remarkId), { deleted: true });
  assert.deepEqual(remove.mock.calls[1].arguments[0], { _id: remarkId, employeeId, month: '2026-12' });
});

test('saving inserts only new attendance within a transaction and rechecks salary protection', async t => {
  const session = {};
  const history = [{ employeeId: 'driver', shift: 'Shift-1', date: '2026-12-01', status: 'Present' }];
  const slips = [];
  const query = data => ({
    select() { return this; },
    sort() { return this; },
    session(received) { assert.equal(received, session); return this; },
    async lean() { return data; }
  });
  t.mock.method(Driver, 'find', () => query([driver]));
  t.mock.method(Loader, 'find', () => query([]));
  t.mock.method(Attendance, 'find', () => query(history));
  t.mock.method(SalarySlip, 'find', () => query(slips));
  t.mock.method(mongoose.connection, 'transaction', fn => fn(session));
  const insert = t.mock.method(Attendance, 'insertMany', async (rows, options) => {
    assert.equal(options.session, session);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].date.toISOString(), '2026-12-02T00:00:00.000Z');
    assert.equal(rows[0].status, 'Present');
  });
  const entries = [entry('driver', 'Shift-1', counts(2))];
  const { token } = planMonthlyAttendance(dates, [driver], history, [], entries);
  await assert.rejects(saveMonthlyMarking('2026-12', entries, 'stale-token', 'admin'), /fresh preview/);
  assert.deepEqual(await saveMonthlyMarking('2026-12', entries, token, 'admin'), { added: 1 });
  slips.push({ employeeId: 'driver' });
  await assert.rejects(saveMonthlyMarking('2026-12', entries, token, 'admin'), /already has a salary slip/);
  assert.equal(insert.mock.callCount(), 1);
});
