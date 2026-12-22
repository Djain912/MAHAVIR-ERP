import test from 'node:test';
import assert from 'node:assert/strict';
import Attendance from '../src/models/Attendance.js';
import Driver from '../src/models/Driver.js';
import Leave from '../src/models/Leave.js';
import Loader from '../src/models/Loader.js';
import SalaryAdvance from '../src/models/SalaryAdvance.js';
import SalarySlip from '../src/models/SalarySlip.js';
import { generateAllSalarySlips } from '../src/controllers/salaryController.js';
import { monthlyBasePay, monthlyPayDivisor, payrollDays, savedSalaryFigures } from '../src/utils/payrollMonth.js';

test('monthly payroll keeps its old rules through November 2026', () => {
  assert.equal(payrollDays(2026, 10), 31);
  assert.equal(monthlyPayDivisor(2026, 11), 30);
  assert.equal(monthlyPayDivisor(2026, 11, false), 25);
  assert.equal(payrollDays(2024, 2), 29);
  assert.equal(monthlyBasePay(15000, 28, 2026, 11, true), 14000);
});

test('starting December 2026 the monthly rate uses 30 days', () => {
  for (const [year, month] of [[2026, 12], [2027, 1], [2027, 2], [2028, 2]]) {
    assert.equal(payrollDays(year, month), 30);
    assert.equal(15000 / monthlyPayDivisor(year, month), 500);
    assert.equal(monthlyPayDivisor(year, month, false), 30);
    assert.equal(monthlyBasePay(15000, 28, year, month, true), 14000);
    assert.equal(monthlyBasePay(15000, 31, year, month, true), 15000);
  }
});

test('saved salary figures include zero values and exclude the displayed daily rate', () => {
  const saved = { netSalary: 0, paidAmount: 1000, attendance: { totalDays: 31, presentDays: 0 } };
  assert.deepEqual(savedSalaryFigures({ ...saved, dailyWage: 484 }), saved);
});

test('December payroll generation pays 28 days at the fixed rate and keeps existing slips', async t => {
  const employees = ['new-slip', 'saved-slip'].map(_id => ({
    _id, name: _id, salaryType: 'monthly', monthlySalary: 15000
  }));
  const attendance = Array.from({ length: 30 }, (_, index) => ({
    employeeId: 'new-slip', date: new Date(Date.UTC(2026, 11, index + 1)),
    status: index < 28 ? 'Present' : 'Absent'
  }));
  const query = rows => ({ select() { return this; }, sort() { return this; }, async lean() { return rows; } });
  t.mock.method(Driver, 'find', () => query([]));
  t.mock.method(Loader, 'find', () => query(employees));
  t.mock.method(Attendance, 'find', () => query(attendance));
  t.mock.method(Leave, 'find', () => query([]));
  t.mock.method(SalaryAdvance, 'find', () => query([]));
  t.mock.method(SalarySlip, 'find', () => query([{ employeeId: 'saved-slip', netSalary: 12345 }]));
  const write = t.mock.method(SalarySlip, 'bulkWrite', async () => ({ upsertedCount: 1 }));
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };

  await generateAllSalarySlips({ body: { month: 12, year: 2026 }, user: { _id: 'admin' } }, res);
  assert.equal(res.code, 201);
  const [operations] = write.mock.calls[0].arguments;
  assert.equal(operations.length, 1);
  const { filter, update } = operations[0].updateOne;
  assert.equal(filter.employeeId, 'new-slip');
  assert.deepEqual(Object.keys(update), ['$setOnInsert']);
  assert.equal(update.$setOnInsert.attendance.totalDays, 30);
  assert.equal(update.$setOnInsert.netSalary, 14000);
  assert.equal(res.body.data.generated.find(row => row.preserved).netSalary, 12345);
});
