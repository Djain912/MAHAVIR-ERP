import Loader from '../models/Loader.js';
import {
  getInitialLoaderRateEffectiveMonth,
  getLatestLoaderRate,
  getLoaderRateForMonth,
  getMonthlyLoaderRateSchedule,
  normaliseLoaderRate
} from '../utils/loaderSalaryRateSchedule.js';
import { toMonthKey } from '../utils/salaryRateSchedule.js';

const previousMonth = (month, year) => (
  month === 1
    ? { effectiveMonth: 12, effectiveYear: year - 1 }
    : { effectiveMonth: month - 1, effectiveYear: year }
);

/** Add or replace one complete loader rate, effective from a payroll month. */
export const updateLoaderSalaryRates = async (loaderId, rateData, changedBy = null) => {
  const loader = await Loader.findById(loaderId);
  if (!loader) throw new Error('Loader not found');

  const effectiveMonth = Number(rateData.effectiveMonth);
  const effectiveYear = Number(rateData.effectiveYear);
  if (!Number.isInteger(effectiveMonth) || effectiveMonth < 1 || effectiveMonth > 12 || !Number.isInteger(effectiveYear) || effectiveYear < 2000) {
    const error = new Error('A valid effective month and year are required.');
    error.statusCode = 400;
    throw error;
  }

  const requestedKey = toMonthKey(effectiveYear, effectiveMonth);
  let schedule = getMonthlyLoaderRateSchedule(loader).map(entry => ({
    effectiveMonth: Number(entry.effectiveMonth),
    effectiveYear: Number(entry.effectiveYear),
    ...normaliseLoaderRate(entry),
    changedAt: entry.changedAt,
    changedBy: entry.changedBy || null
  }));

  // Legacy loaders need a baseline before their first scheduled change.
  if (schedule.length === 0) {
    let basePeriod = getInitialLoaderRateEffectiveMonth(loader);
    if (toMonthKey(basePeriod.effectiveYear, basePeriod.effectiveMonth) >= requestedKey) {
      basePeriod = previousMonth(effectiveMonth, effectiveYear);
    }
    schedule.push({
      ...basePeriod,
      ...getLoaderRateForMonth(loader, basePeriod.effectiveMonth, basePeriod.effectiveYear),
      changedAt: loader.updatedAt || loader.createdAt || new Date(),
      changedBy: null
    });
  }

  schedule = schedule.filter(entry => toMonthKey(entry.effectiveYear, entry.effectiveMonth) !== requestedKey);
  schedule.push({
    effectiveMonth,
    effectiveYear,
    ...normaliseLoaderRate(rateData),
    changedAt: new Date(),
    changedBy: changedBy || null
  });
  schedule.sort((a, b) => toMonthKey(a.effectiveYear, a.effectiveMonth) - toMonthKey(b.effectiveYear, b.effectiveMonth));

  loader.salaryRateHistory = schedule;
  Object.assign(loader, getLatestLoaderRate({ salaryRateHistory: schedule }), { updatedAt: Date.now() });
  loader.markModified('salaryRateHistory');
  await loader.save();
  return loader.toSafeObject();
};
