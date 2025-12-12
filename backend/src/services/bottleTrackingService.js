/**
 * RGB Bottle Tracking Service
 * Handles bottle variance calculations and driver balance updates
 */

import PickListExtracted from '../models/PickListExtracted.js';
import Driver from '../models/Driver.js';
import mongoose from 'mongoose';

/**
 * Calculate RGB totals from picklist items
 * @param {Array} items - Picklist items
 * @returns {Object} - {totalRgbLoQty, totalRgbSellQty, expectedReturns}
 */
export const calculateRgbTotals = (items) => {
  let totalRgbLoQty = 0;
  let totalRgbSellQty = 0;

  items.forEach(item => {
    if (item.isRgb) {
      totalRgbLoQty += item.loQty || 0;
      totalRgbSellQty += item.sellQty || 0;
    }
  });

  const expectedReturns = totalRgbLoQty - totalRgbSellQty;

  return {
    totalRgbLoQty,
    totalRgbSellQty,
    expectedReturns
  };
};

/**
 * Initialize RGB tracking when picklist is approved
 * @param {String} pickListId - Picklist ID
 * @param {String} driverId - Driver ID (from vehicle/route mapping)
 * @returns {Object} - Updated picklist
 */
export const initializeRgbTracking = async (pickListId, driverId) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const picklist = await PickListExtracted.findById(pickListId).session(session);
    if (!picklist) {
      throw new Error('Picklist not found');
    }

    // Calculate RGB totals
    const { totalRgbLoQty, totalRgbSellQty, expectedReturns } = calculateRgbTotals(picklist.items);

    // Get driver's previous bottle balance
    const driver = await Driver.findById(driverId).session(session);
    if (!driver) {
      throw new Error('Driver not found');
    }

    const previousBalance = driver.bottleVariance || 0;

    // Update picklist RGB tracking
    picklist.rgbBottleTracking = {
      totalRgbLoQty,
      totalRgbSellQty,
      expectedReturns,
      actualReturns: 0, // Will be updated when driver returns
      shortBottles: 0,
      previousBalance,
      currentBalance: previousBalance, // No change until bottles returned
      returnedAt: null,
      notes: ''
    };

    await picklist.save({ session });

    console.log(`✅ RGB tracking initialized for picklist ${picklist.pickListNumber}`);
    console.log(`   RGB LO Qty: ${totalRgbLoQty}, Sell Qty: ${totalRgbSellQty}, Expected Returns: ${expectedReturns}`);
    console.log(`   Driver previous balance: ${previousBalance}`);

    await session.commitTransaction();
    return picklist;

  } catch (error) {
    await session.abortTransaction();
    console.error('❌ Error initializing RGB tracking:', error);
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Update bottle returns when driver submits collection
 * @param {String} pickListId - Picklist ID
 * @param {Number} actualReturns - Actual bottles returned
 * @param {String} notes - Optional notes
 * @returns {Object} - {picklist, driver, bottleVariance}
 */
export const updateBottleReturns = async (pickListId, actualReturns, notes = '') => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const picklist = await PickListExtracted.findById(pickListId).session(session);
    if (!picklist) {
      throw new Error('Picklist not found');
    }

    if (!picklist.rgbBottleTracking) {
      throw new Error('RGB tracking not initialized for this picklist');
    }

    const { expectedReturns, previousBalance } = picklist.rgbBottleTracking;

    // Calculate short bottles: Expected - Actual
    // Positive = Driver returned less (owes bottles)
    // Negative = Driver returned more (has excess)
    const shortBottles = expectedReturns - actualReturns;

    // Calculate new cumulative balance
    const currentBalance = previousBalance + shortBottles;

    // Update picklist
    picklist.rgbBottleTracking.actualReturns = actualReturns;
    picklist.rgbBottleTracking.shortBottles = shortBottles;
    picklist.rgbBottleTracking.currentBalance = currentBalance;
    picklist.rgbBottleTracking.returnedAt = new Date();
    picklist.rgbBottleTracking.notes = notes;

    await picklist.save({ session });

    // Update driver's cumulative bottle variance
    // Find driver by salesMan field (assuming salesMan maps to driver)
    const driver = await Driver.findOne({ name: picklist.salesMan }).session(session);
    
    if (driver) {
      driver.bottleVariance = currentBalance;
      driver.lastBottleUpdate = new Date();
      await driver.save({ session });

      console.log(`✅ Bottle returns updated for picklist ${picklist.pickListNumber}`);
      console.log(`   Expected: ${expectedReturns}, Actual: ${actualReturns}, Short: ${shortBottles}`);
      console.log(`   Previous balance: ${previousBalance}, New balance: ${currentBalance}`);
      console.log(`   Driver ${driver.name} bottle variance: ${currentBalance}`);
    } else {
      console.warn(`⚠️  Driver not found for salesMan: ${picklist.salesMan}`);
    }

    await session.commitTransaction();

    return {
      picklist,
      driver,
      bottleVariance: currentBalance,
      shortBottles,
      message: shortBottles > 0 
        ? `Short ${shortBottles} bottles` 
        : shortBottles < 0 
        ? `Excess ${Math.abs(shortBottles)} bottles` 
        : 'Bottles balanced'
    };

  } catch (error) {
    await session.abortTransaction();
    console.error('❌ Error updating bottle returns:', error);
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Get driver's bottle variance history
 * @param {String} driverId - Driver ID
 * @param {Number} limit - Number of records to return
 * @returns {Array} - History of bottle tracking
 */
export const getDriverBottleHistory = async (driverId, limit = 30) => {
  try {
    const driver = await Driver.findById(driverId);
    if (!driver) {
      throw new Error('Driver not found');
    }

    // Get all picklists for this driver (by salesMan name)
    const picklists = await PickListExtracted.find({
      salesMan: driver.name,
      'rgbBottleTracking.returnedAt': { $exists: true }
    })
    .sort({ loadOutDate: -1 })
    .limit(limit)
    .select('pickListNumber loadOutDate rgbBottleTracking');

    const history = picklists.map(p => ({
      pickListNumber: p.pickListNumber,
      date: p.loadOutDate,
      expectedReturns: p.rgbBottleTracking.expectedReturns,
      actualReturns: p.rgbBottleTracking.actualReturns,
      shortBottles: p.rgbBottleTracking.shortBottles,
      previousBalance: p.rgbBottleTracking.previousBalance,
      currentBalance: p.rgbBottleTracking.currentBalance,
      returnedAt: p.rgbBottleTracking.returnedAt,
      notes: p.rgbBottleTracking.notes
    }));

    return {
      driver: {
        id: driver._id,
        name: driver.name,
        currentBottleVariance: driver.bottleVariance,
        lastUpdate: driver.lastBottleUpdate
      },
      history
    };

  } catch (error) {
    console.error('❌ Error getting bottle history:', error);
    throw error;
  }
};

/**
 * Get current bottle variance for driver
 * @param {String} driverId - Driver ID
 * @returns {Object} - Current variance and status
 */
export const getDriverBottleVariance = async (driverId) => {
  try {
    const driver = await Driver.findById(driverId);
    if (!driver) {
      throw new Error('Driver not found');
    }

    const variance = driver.bottleVariance || 0;

    return {
      driverId: driver._id,
      driverName: driver.name,
      bottleVariance: variance,
      status: variance > 0 ? 'short' : variance < 0 ? 'excess' : 'balanced',
      statusMessage: variance > 0 
        ? `${variance} bottles short` 
        : variance < 0 
        ? `${Math.abs(variance)} extra bottles` 
        : 'Bottles balanced',
      lastUpdate: driver.lastBottleUpdate
    };

  } catch (error) {
    console.error('❌ Error getting bottle variance:', error);
    throw error;
  }
};

export default {
  calculateRgbTotals,
  initializeRgbTracking,
  updateBottleReturns,
  getDriverBottleHistory,
  getDriverBottleVariance
};
