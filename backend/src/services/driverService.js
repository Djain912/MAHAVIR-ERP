/**
 * Driver Service
 * Business logic for driver management
 */

import Driver from '../models/Driver.js';
import { generateToken } from '../utils/jwtUtils.js';
import {
  getInitialRateEffectiveMonth,
  getDriverRateForMonth,
  getLatestDriverRate,
  getMonthlyRateSchedule,
  normaliseDriverRate,
  toMonthKey
} from '../utils/salaryRateSchedule.js';

/**
 * Create a new driver. The salary values entered here become the first
 * month-based rate and cannot later be edited through user management.
 */
export const createDriver = async (driverData) => {
  const driver = new Driver(driverData);
  driver.salaryRateHistory = [{
    ...getInitialRateEffectiveMonth(driver),
    ...normaliseDriverRate(driverData),
    changedAt: new Date()
  }];
  await driver.save();
  return driver.toSafeObject();
};

/**
 * Get all drivers with optional filters and pagination
 */
export const getAllDrivers = async (filters = {}, page = 1, limit = 50) => {
  const query = {};

  if (filters.role) query.role = filters.role;
  if (filters.active !== undefined) query.active = filters.active;

  const skip = (page - 1) * limit;
  const [drivers, total] = await Promise.all([
    Driver.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Driver.countDocuments(query)
  ]);

  return {
    drivers,
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalRecords: total,
      hasNext: page < Math.ceil(total / limit),
      hasPrev: page > 1
    }
  };
};

/**
 * Get driver by ID
 */
export const getDriverById = async (driverId) => {
  const driver = await Driver.findById(driverId).select('-password').lean();
  if (!driver) throw new Error('Driver not found');
  return driver;
};

/**
 * Update non-salary driver details. A salary change is rejected here so every
 * rate change is tied to an explicit payroll month.
 */
export const updateDriver = async (driverId, updateData) => {
  const { password, ...rest } = updateData;
  const salaryFields = ['dailyWage', 'salary', 'commissionPerUnit', 'commissionSaleSource'];
  if (salaryFields.some(field => rest[field] !== undefined)) {
    const error = new Error('Salary rates can only be changed from the employee salary profile with an effective month.');
    error.statusCode = 400;
    throw error;
  }

  if (password) {
    const driver = await Driver.findById(driverId);
    if (!driver) throw new Error('Driver not found');
    Object.assign(driver, { ...rest, updatedAt: Date.now() });
    driver.password = password;
    await driver.save();
    return driver.toSafeObject();
  }

  const driver = await Driver.findByIdAndUpdate(
    driverId,
    { ...rest, updatedAt: Date.now() },
    { new: true, runValidators: true }
  ).select('-password').lean();

  if (!driver) throw new Error('Driver not found');
  return driver;
};

const previousMonth = (month, year) => (
  month === 1
    ? { effectiveMonth: 12, effectiveYear: year - 1 }
    : { effectiveMonth: month - 1, effectiveYear: year }
);

/**
 * Add or replace the driver's complete rate for one calendar month.
 * That rate remains active only until the next scheduled month, so previous
 * months never recalculate using a new commission or daily wage.
 */
export const updateDriverSalaryRates = async (driverId, rateData, changedBy = null) => {
  const driver = await Driver.findById(driverId);
  if (!driver) throw new Error('Driver not found');

  const effectiveMonth = Number(rateData.effectiveMonth);
  const effectiveYear = Number(rateData.effectiveYear);
  if (!Number.isInteger(effectiveMonth) || effectiveMonth < 1 || effectiveMonth > 12 || !Number.isInteger(effectiveYear) || effectiveYear < 2000) {
    const error = new Error('A valid effective month and year are required.');
    error.statusCode = 400;
    throw error;
  }

  const requestedKey = toMonthKey(effectiveYear, effectiveMonth);
  let schedule = getMonthlyRateSchedule(driver).map(entry => ({
    effectiveMonth: Number(entry.effectiveMonth),
    effectiveYear: Number(entry.effectiveYear),
    ...normaliseDriverRate(entry),
    changedAt: entry.changedAt,
    changedBy: entry.changedBy || null
  }));

  // Drivers created before this feature have only date-based audit records.
  // Preserve their current rate as a base rate before the selected month the
  // first time they use the new schedule.
  if (schedule.length === 0) {
    let basePeriod = getInitialRateEffectiveMonth(driver);
    if (toMonthKey(basePeriod.effectiveYear, basePeriod.effectiveMonth) >= requestedKey) {
      basePeriod = previousMonth(effectiveMonth, effectiveYear);
    }
    const baseRate = getDriverRateForMonth(driver, basePeriod.effectiveMonth, basePeriod.effectiveYear);
    schedule.push({
      ...basePeriod,
      ...baseRate,
      changedAt: driver.updatedAt || driver.createdAt || new Date(),
      changedBy: null
    });
  }

  schedule = schedule.filter(entry => toMonthKey(entry.effectiveYear, entry.effectiveMonth) !== requestedKey);
  schedule.push({
    effectiveMonth,
    effectiveYear,
    ...normaliseDriverRate(rateData),
    changedAt: new Date(),
    changedBy: changedBy || null
  });
  schedule.sort((a, b) => toMonthKey(a.effectiveYear, a.effectiveMonth) - toMonthKey(b.effectiveYear, b.effectiveMonth));

  driver.salaryRateHistory = schedule;
  // Keep the existing top-level fields aligned with the latest scheduled rate
  // for existing consumers that still read them outside payroll.
  Object.assign(driver, getLatestDriverRate({ salaryRateHistory: schedule }), { updatedAt: Date.now() });
  driver.markModified('salaryRateHistory');
  await driver.save();
  return driver.toSafeObject();
};

/**
 * Delete (deactivate) driver
 */
export const deleteDriver = async (driverId) => {
  const driver = await Driver.findByIdAndUpdate(
    driverId,
    { active: false, updatedAt: Date.now() },
    { new: true }
  ).select('-password').lean();

  if (!driver) throw new Error('Driver not found');
  return driver;
};

/**
 * Update driver password
 */
export const updateDriverPassword = async (driverId, newPassword) => {
  const driver = await Driver.findById(driverId);
  if (!driver) throw new Error('Driver not found');

  driver.password = newPassword;
  await driver.save();
  return driver.toSafeObject();
};

/**
 * Authenticate driver (login)
 */
export const authenticateDriver = async (phone, password) => {
  const driver = await Driver.findOne({ phone }).select('+password');
  if (!driver) {
    const error = new Error('Invalid phone number or password');
    error.statusCode = 401;
    throw error;
  }
  if (!driver.active) {
    const error = new Error('Account is deactivated. Contact administrator.');
    error.statusCode = 403;
    throw error;
  }

  const isPasswordValid = await driver.comparePassword(password);
  if (!isPasswordValid) {
    const error = new Error('Invalid phone number or password');
    error.statusCode = 401;
    throw error;
  }

  return {
    token: generateToken({ id: driver._id, phone: driver.phone, role: driver.role }),
    user: driver.toSafeObject()
  };
};

/**
 * Get driver statistics
 */
export const getDriverStats = async () => {
  const totalDrivers = await Driver.countDocuments();
  const activeDrivers = await Driver.countDocuments({ active: true });
  const adminCount = await Driver.countDocuments({ role: 'Admin' });
  const supervisorCount = await Driver.countDocuments({ role: 'Supervisor' });
  const driverCount = await Driver.countDocuments({ role: 'Driver' });

  return {
    totalDrivers,
    activeDrivers,
    inactiveDrivers: totalDrivers - activeDrivers,
    roleDistribution: { admins: adminCount, supervisors: supervisorCount, drivers: driverCount }
  };
};
