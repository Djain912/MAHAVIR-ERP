/**
 * Month-based salary rate schedule helpers for drivers.
 *
 * A schedule entry is effective for its entire calendar month and remains in
 * effect until another entry is scheduled.  This deliberately avoids dates:
 * changing June's rate can affect June onwards, but can never affect May.
 */

export const toMonthKey = (year, month) => (Number(year) * 100) + Number(month);

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const normaliseDriverRate = (rate = {}) => ({
  salary: Math.max(0, toNumber(rate.salary)),
  dailyWage: Math.max(0, toNumber(rate.dailyWage)),
  commissionPerUnit: Math.max(0, toNumber(rate.commissionPerUnit)),
  commissionSaleSource: ['both', 'picklist', 'counter'].includes(rate.commissionSaleSource)
    ? rate.commissionSaleSource
    : 'both'
});

export const hasValidEffectiveMonth = (entry = {}) => {
  const month = Number(entry.effectiveMonth);
  const year = Number(entry.effectiveYear);
  return Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 2000;
};

export const getMonthlyRateSchedule = (driver = {}) => (
  (driver.salaryRateHistory || [])
    .filter(hasValidEffectiveMonth)
    .slice()
    .sort((a, b) => toMonthKey(a.effectiveYear, a.effectiveMonth) - toMonthKey(b.effectiveYear, b.effectiveMonth))
);

const getLegacyRateForMonth = (driver, month, year) => {
  const requestedKey = toMonthKey(year, month);
  const changes = (driver.salaryHistory || [])
    .filter(entry => entry?.effectiveDate && !Number.isNaN(new Date(entry.effectiveDate).getTime()))
    .slice()
    .sort((a, b) => new Date(a.effectiveDate) - new Date(b.effectiveDate));

  // A legacy entry stores the values that existed immediately before that
  // change. The first change after the requested month therefore preserves the
  // correct older rate. Changes inside the requested month are intentionally
  // ignored because the new payroll rule is month-based, not day-based.
  for (const entry of changes) {
    const changedAt = new Date(entry.effectiveDate);
    const changedKey = toMonthKey(changedAt.getUTCFullYear(), changedAt.getUTCMonth() + 1);
    if (requestedKey < changedKey) return normaliseDriverRate(entry);
  }

  return normaliseDriverRate(driver);
};

/**
 * Resolve exactly one rate for a payroll month.
 * Legacy drivers without a monthly schedule continue to use their existing
 * stored rates until their first month-based change creates the schedule.
 */
export const getDriverRateForMonth = (driver, month, year) => {
  const schedule = getMonthlyRateSchedule(driver);
  if (schedule.length === 0) return getLegacyRateForMonth(driver, month, year);
  const requestedKey = toMonthKey(year, month);
  let selected = null;

  for (const entry of schedule) {
    if (toMonthKey(entry.effectiveYear, entry.effectiveMonth) <= requestedKey) {
      selected = entry;
    } else {
      break;
    }
  }

  // A payroll month before the first known schedule is never allowed to use a
  // future rate. The first entry is the preserved legacy/base rate.
  if (!selected && schedule.length > 0) selected = schedule[0];

  return normaliseDriverRate(selected);
};

export const getLatestDriverRate = (driver) => {
  const schedule = getMonthlyRateSchedule(driver);
  return normaliseDriverRate(schedule[schedule.length - 1] || driver);
};

export const getLatestRateEffectiveMonth = (driver) => {
  const schedule = getMonthlyRateSchedule(driver);
  const latest = schedule[schedule.length - 1];
  return latest
    ? { effectiveMonth: latest.effectiveMonth, effectiveYear: latest.effectiveYear }
    : null;
};

export const getInitialRateEffectiveMonth = (driver = {}) => {
  const createdAt = driver.createdAt ? new Date(driver.createdAt) : new Date();
  const validDate = Number.isNaN(createdAt.getTime()) ? new Date() : createdAt;
  return {
    effectiveMonth: validDate.getUTCMonth() + 1,
    effectiveYear: validDate.getUTCFullYear()
  };
};
