/**
 * Driver Service
 * Business logic for driver management
 */

import Driver from '../models/Driver.js';
import { generateToken } from '../utils/jwtUtils.js';

/**
 * Create a new driver
 */
export const createDriver = async (driverData) => {
  const driver = new Driver(driverData);
  await driver.save();
  return driver.toSafeObject();
};

/**
 * Get all drivers with optional filters and pagination
 */
export const getAllDrivers = async (filters = {}, page = 1, limit = 50) => {
  const query = {};
  
  if (filters.role) {
    query.role = filters.role;
  }
  
  if (filters.active !== undefined) {
    query.active = filters.active;
  }
  
  const skip = (page - 1) * limit;
  
  // Execute query with pagination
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
  const driver = await Driver.findById(driverId).select('-password +salaryHistory').lean();
  
  if (!driver) {
    throw new Error('Driver not found');
  }
  
  return driver;
};

/**
 * Update driver
 * Automatically appends a salaryHistory entry whenever salary-related
 * fields change (dailyWage, salary, commissionPerUnit, commissionSaleSource).
 */
export const updateDriver = async (driverId, updateData) => {
  const { password, ...rest } = updateData;

  // Salary-related fields that trigger a history entry
  const SALARY_FIELDS = ['dailyWage', 'salary', 'commissionPerUnit', 'commissionSaleSource'];

  const salaryFieldsChanged = SALARY_FIELDS.some(
    f => rest[f] !== undefined
  );

  // If password is being changed, use .save() to trigger bcrypt pre-save hook
  if (password) {
    const driver = await Driver.findById(driverId).select('+salaryHistory');
    if (!driver) throw new Error('Driver not found');

    // Log salary history BEFORE applying the new values
    if (salaryFieldsChanged) {
      appendSalaryHistory(driver, rest);
    }

    Object.assign(driver, { ...rest, updatedAt: Date.now() });
    driver.password = password; // will be hashed by pre-save hook
    await driver.save();
    return driver.toSafeObject();
  }

  // No password change — check if we need to log salary history
  if (salaryFieldsChanged) {
    const driver = await Driver.findById(driverId).select('+salaryHistory');
    if (!driver) throw new Error('Driver not found');

    // Log the history entry (old values → effective now)
    appendSalaryHistory(driver, rest);

    Object.assign(driver, { ...rest, updatedAt: Date.now() });
    await driver.save();
    return driver.toSafeObject();
  }

  // Safe to use findByIdAndUpdate for non-salary changes
  const driver = await Driver.findByIdAndUpdate(
    driverId,
    { ...rest, updatedAt: Date.now() },
    { new: true, runValidators: true }
  ).select('-password').lean();

  if (!driver) {
    throw new Error('Driver not found');
  }

  return driver;
};

/**
 * Helper: append a salaryHistory entry capturing current rates
 * before the update is applied.
 * @param {Document} driver - The mongoose Driver document (not yet updated)
 * @param {Object}   newData - The incoming update payload
 */
function appendSalaryHistory(driver, newData) {
  console.log('[DEBUG appendSalaryHistory] Old Values:', {
    dailyWage: driver.dailyWage,
    salary: driver.salary,
    commissionPerUnit: driver.commissionPerUnit,
    commissionSaleSource: driver.commissionSaleSource
  });
  console.log('[DEBUG appendSalaryHistory] New Data:', newData);

  const numericChanged = ['dailyWage', 'salary', 'commissionPerUnit'].some(f => {
    if (newData[f] === undefined) return false;
    const oldVal = Number(driver[f]) || 0;
    const newVal = Number(newData[f]) || 0;
    console.log(`[DEBUG appendSalaryHistory] Field ${f}: old=${oldVal}, new=${newVal}, changed=${oldVal !== newVal}`);
    return oldVal !== newVal;
  });

  const sourceChanged =
    newData.commissionSaleSource !== undefined &&
    newData.commissionSaleSource !== (driver.commissionSaleSource || 'both');

  console.log('[DEBUG appendSalaryHistory] Change flags:', { numericChanged, sourceChanged });

  if (!numericChanged && !sourceChanged) {
    console.log('[DEBUG appendSalaryHistory] No change detected. Skipping history push.');
    return;
  }

  if (!Array.isArray(driver.salaryHistory)) {
    driver.salaryHistory = [];
  }

  const historyEntry = {
    effectiveDate: new Date(),
    dailyWage:            Number(driver.dailyWage)            || 0,
    salary:               Number(driver.salary)               || 0,
    commissionPerUnit:    Number(driver.commissionPerUnit)     || 0,
    commissionSaleSource: driver.commissionSaleSource         || 'both',
    note: `Changed to ₹${newData.dailyWage !== undefined ? newData.dailyWage : driver.dailyWage}/day`
  };

  driver.salaryHistory.push(historyEntry);
  driver.markModified('salaryHistory');
  console.log('[DEBUG appendSalaryHistory] History entry pushed successfully:', historyEntry);
}

/**
 * Delete (deactivate) driver
 */
export const deleteDriver = async (driverId) => {
  const driver = await Driver.findByIdAndUpdate(
    driverId,
    { active: false, updatedAt: Date.now() },
    { new: true }
  ).select('-password').lean();
  
  if (!driver) {
    throw new Error('Driver not found');
  }
  
  return driver;
};

/**
 * Update driver password
 */
export const updateDriverPassword = async (driverId, newPassword) => {
  const driver = await Driver.findById(driverId);
  
  if (!driver) {
    throw new Error('Driver not found');
  }
  
  driver.password = newPassword;
  await driver.save();
  
  return driver.toSafeObject();
};

/**
 * Authenticate driver (login)
 */
export const authenticateDriver = async (phone, password) => {
  // Find driver by phone and include password field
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
  
  // Check password
  const isPasswordValid = await driver.comparePassword(password);
  
  if (!isPasswordValid) {
    const error = new Error('Invalid phone number or password');
    error.statusCode = 401;
    throw error;
  }
  
  // Generate JWT token
  const token = generateToken({
    id: driver._id,
    phone: driver.phone,
    role: driver.role
  });
  
  return {
    token,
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
    roleDistribution: {
      admins: adminCount,
      supervisors: supervisorCount,
      drivers: driverCount
    }
  };
};
