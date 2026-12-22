const FIXED_BASIS_START = 202612;
export const STANDARD_PAYROLL_DAYS = 30;

export function usesFixedPayrollBasis(year, month) {
  return Number(year) * 100 + Number(month) >= FIXED_BASIS_START;
}

export function payrollDays(year, month) {
  return usesFixedPayrollBasis(year, month)
    ? STANDARD_PAYROLL_DAYS
    : new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthlyPayDivisor(year, month, sundayWorking = true) {
  const days = payrollDays(year, month);
  if (usesFixedPayrollBasis(year, month) || sundayWorking) return days;
  let sundays = 0;
  for (let day = 1; day <= days; day++) {
    if (new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0) sundays++;
  }
  return days - sundays;
}

export function monthlyBasePay(monthlySalary, workingDays, year, month, sundayWorking) {
  const basePay = monthlySalary / monthlyPayDivisor(year, month, sundayWorking) * workingDays;
  return usesFixedPayrollBasis(year, month) ? Math.min(monthlySalary, basePay) : basePay;
}

// Read stored payroll amounts as recorded. The current rate can be displayed
// independently for an employee whose slip was created under the old basis.
export function savedSalaryFigures(slip) {
  const fields = [
    'salaryCalcType', 'basicSalary', 'attendance', 'leaveDetails', 'earnings', 'deductions',
    'grossSalary', 'totalDeductions', 'netSalary', 'paymentStatus', 'paidAmount',
    'paymentHistory', 'paymentDate', 'paymentMode', 'paymentReference', 'remarks', 'status'
  ];
  return Object.fromEntries(fields.filter(field => slip[field] !== undefined).map(field => [field, slip[field]]));
}
