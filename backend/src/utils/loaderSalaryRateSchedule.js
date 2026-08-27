/**
 * Month-based salary schedules for loaders.
 *
 * A rate contains both the salary type and the matching amount. This lets a
 * loader move between monthly and daily pay without changing already closed
 * (or earlier) payroll months.
 */

import { getInitialRateEffectiveMonth, toMonthKey } from './salaryRateSchedule.js';

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const normaliseLoaderRate = (rate = {}) => {
  const salaryType = rate.salaryType === 'daily' ? 'daily' : 'monthly';
  const monthlySalary = Math.max(0, toNumber(rate.monthlySalary ?? rate.salary));

  return {
    salaryType,
    monthlySalary,
    // Keep the legacy field available to consumers that still read `salary`.
    salary: monthlySalary,
    dailyWage: Math.max(0, toNumber(rate.dailyWage))
  };
};

export const hasValidLoaderEffectiveMonth = (entry = {}) => {
  const month = Number(entry.effectiveMonth);
  const year = Number(entry.effectiveYear);
  return Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 2000;
};

export const getMonthlyLoaderRateSchedule = (loader = {}) => (
  (loader.salaryRateHistory || [])
    .filter(hasValidLoaderEffectiveMonth)
    .slice()
    .sort((a, b) => toMonthKey(a.effectiveYear, a.effectiveMonth) - toMonthKey(b.effectiveYear, b.effectiveMonth))
);

export const getLoaderRateForMonth = (loader, month, year) => {
  const schedule = getMonthlyLoaderRateSchedule(loader);
  if (schedule.length === 0) return normaliseLoaderRate(loader);

  const requestedKey = toMonthKey(year, month);
  let selected = null;
  for (const entry of schedule) {
    if (toMonthKey(entry.effectiveYear, entry.effectiveMonth) <= requestedKey) selected = entry;
    else break;
  }

  // The first entry is a preserved legacy/base rate, so historical months
  // never fall forward to a newer edit.
  return normaliseLoaderRate(selected || schedule[0]);
};

export const getLatestLoaderRate = (loader) => {
  const schedule = getMonthlyLoaderRateSchedule(loader);
  return normaliseLoaderRate(schedule[schedule.length - 1] || loader);
};

export const getLatestLoaderRateEffectiveMonth = (loader) => {
  const schedule = getMonthlyLoaderRateSchedule(loader);
  const latest = schedule[schedule.length - 1];
  return latest ? { effectiveMonth: latest.effectiveMonth, effectiveYear: latest.effectiveYear } : null;
};

export const getInitialLoaderRateEffectiveMonth = getInitialRateEffectiveMonth;
