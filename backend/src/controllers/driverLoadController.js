/**
 * DriverLoad Controller
 * Manages driver load operations - combining picklists, manual products, and counter sales
 */

import DriverLoad from '../models/DriverLoad.js';
import PickListExtracted from '../models/PickListExtracted.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import Driver from '../models/Driver.js';
import Product from '../models/Product.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import mongoose from 'mongoose';
import * as stockService from '../services/stockService.js';

/**
 * Get IST timezone dates for consistent date handling
 * This function ensures dates are calculated in IST timezone regardless of server timezone.
 * 
 * For servers running in IST (like local development in India):
 *   - new Date() already gives IST time
 *   - setHours(0,0,0,0) gives IST midnight
 *   - MongoDB stores as UTC automatically
 * 
 * For servers running in UTC (like Render, AWS, etc.):
 *   - We need to manually calculate IST time
 *   - IST = UTC + 5:30
 */
const getISTDates = () => {
  const now = new Date();
  const timezoneOffsetMinutes = now.getTimezoneOffset(); // negative for IST (-330), 0 for UTC
  const IST_OFFSET_MINUTES = -330; // IST is UTC+5:30 = -330 minutes
  
  let todayMidnight, tomorrowMidnight;
  
  if (timezoneOffsetMinutes === IST_OFFSET_MINUTES) {
    // Server is already in IST - simple calculation
    todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);
    
    tomorrowMidnight = new Date(todayMidnight);
    tomorrowMidnight.setDate(tomorrowMidnight.getDate() + 1);
  } else {
    // Server is in different timezone (likely UTC on Render/AWS)
    // IST is UTC + 5:30, so midnight IST = previous day 18:30 UTC
    
    // Get current time in UTC
    const utcNow = new Date();
    
    // Calculate what time it is in IST
    // IST = UTC + 5h 30m
    const istHours = utcNow.getUTCHours() + 5;
    const istMinutes = utcNow.getUTCMinutes() + 30;
    
    // Determine the IST date
    let istDate = utcNow.getUTCDate();
    let istMonth = utcNow.getUTCMonth();
    let istYear = utcNow.getUTCFullYear();
    
    // Adjust for minute overflow
    let adjustedHours = istHours + Math.floor(istMinutes / 60);
    
    // Adjust for hour overflow (past midnight)
    if (adjustedHours >= 24) {
      adjustedHours -= 24;
      // Need to increment the date
      const tempDate = new Date(Date.UTC(istYear, istMonth, istDate + 1));
      istDate = tempDate.getUTCDate();
      istMonth = tempDate.getUTCMonth();
      istYear = tempDate.getUTCFullYear();
    }
    
    // IST midnight in UTC = IST date at 00:00 - 5:30 = previous day 18:30 UTC
    // Create midnight IST as UTC timestamp
    todayMidnight = new Date(Date.UTC(istYear, istMonth, istDate - 1, 18, 30, 0, 0));
    tomorrowMidnight = new Date(Date.UTC(istYear, istMonth, istDate, 18, 30, 0, 0));
  }
  
  console.log(`📅 IST Dates: Server TZ offset=${timezoneOffsetMinutes}min, today=${todayMidnight.toISOString()}, tomorrow=${tomorrowMidnight.toISOString()}`);
  
  return {
    today: todayMidnight,
    tomorrow: tomorrowMidnight,
    now: now
  };
};

/**
 * Auto-Cleanup Abandoned Draft Loads
 * Removes draft loads older than 24 hours
 * Called periodically or on-demand
 */
export const cleanupAbandonedDrafts = async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    await session.startTransaction();

    // Find draft loads older than 24 hours
    const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const abandonedDrafts = await DriverLoad.find({
      isDraft: true,
      status: 'Draft',
      createdAt: { $lt: cutoffTime }
    }).session(session);

    console.log(`🧹 Found ${abandonedDrafts.length} abandoned draft loads to cleanup...`);

    let cleanedCount = 0;
    for (const draft of abandonedDrafts) {
      // Unassign counter sales
      if (draft.counterSaleOrders && draft.counterSaleOrders.length > 0) {
        const orderIds = draft.counterSaleOrders.map(o => o.orderId);
        await CounterSaleOrder.updateMany(
          { _id: { $in: orderIds } },
          {
            $unset: { assignedDriver: 1, assignedDriverName: 1, assignedAt: 1, driverLoadId: 1 },
            deliveryStatus: 'NotAssigned'
          },
          { session }
        );
      }

      // Delete the draft load
      await DriverLoad.findByIdAndDelete(draft._id, { session });
      cleanedCount++;
      console.log(`  ✓ Cleaned up draft: ${draft.loadNumber} (${draft.driverName})`);
    }

    await session.commitTransaction();
    
    console.log(`✅ Cleanup completed: ${cleanedCount} drafts removed`);

    if (res) {
      res.json({
        success: true,
        message: `Cleanup completed: ${cleanedCount} abandoned drafts removed`,
        cleanedCount
      });
    }

    return cleanedCount;
  } catch (error) {
    await session.abortTransaction();
    console.error('Cleanup error:', error);
    if (res) {
      res.status(500).json({ success: false, message: error.message });
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const normalizeDateToISTMidnight = (dateValue) => {
  if (!dateValue) return null;

  const value = String(dateValue).trim();
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  // Store the selected IST day as the corresponding UTC instant for 00:00 IST.
  return new Date(Date.UTC(year, month - 1, day - 1, 18, 30, 0, 0));
};

/**
 * Get all drivers (for dropdown)
 */
export const getDriversForAssignment = async (req, res) => {
  try {
    // Get all drivers with role='Driver' or all active drivers
    let drivers = await Driver.find({ role: 'Driver', active: true })
      .select('name phone vehicleNumber')
      .sort({ name: 1 })
      .lean();
    
    // If no drivers found with strict filter, try getting all active users
    if (drivers.length === 0) {
      drivers = await Driver.find({ active: { $ne: false } })
        .select('name phone vehicleNumber role')
        .sort({ name: 1 })
        .lean();
    }
    
    // If still no drivers, get all
    if (drivers.length === 0) {
      drivers = await Driver.find({})
        .select('name phone vehicleNumber role active')
        .sort({ name: 1 })
        .lean();
    }
    
    // Check which drivers have loads today (now supports multiple loads) - using IST timezone
    const { today, tomorrow } = getISTDates();
    
    const todayLoads = await DriverLoad.find({
      loadDate: { $gte: today, $lt: tomorrow },
      status: { $in: ['Draft', 'Assigned', 'InProgress'] }
    }).select('driverId pickListNumber loadNumber status').lean();
    
    // Map driver to their loads (now returns array of loads)
    const driverLoadsMap = {};
    todayLoads.forEach(load => {
      const driverId = load.driverId.toString();
      if (!driverLoadsMap[driverId]) {
        driverLoadsMap[driverId] = [];
      }
      driverLoadsMap[driverId].push({
        loadNumber: load.loadNumber,
        pickListNumber: load.pickListNumber,
        status: load.status
      });
    });
    
    // Add load info to each driver (now shows count and active loads)
    const driversWithStatus = drivers.map(d => ({
      ...d,  // Already plain object from .lean()
      hasLoadToday: !!driverLoadsMap[d._id.toString()],
      todayLoadsCount: driverLoadsMap[d._id.toString()]?.length || 0,
      todayLoads: driverLoadsMap[d._id.toString()] || [],
      // Legacy field for backward compatibility
      todayPicklist: driverLoadsMap[d._id.toString()]?.[0]?.pickListNumber || null
    }));
    
    console.log('Drivers found:', drivers.length);
    
    res.json({
      success: true,
      drivers: driversWithStatus,
      count: drivers.length
    });
  } catch (error) {
    console.error('Get drivers error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Assign driver to a picklist and create/update driver load
 */
export const assignDriverToPicklist = async (req, res) => {
  try {
    const { picklistId } = req.params;
    const { driverId } = req.body;

    // Validate picklist
    const picklist = await PickListExtracted.findById(picklistId);
    if (!picklist) {
      return res.status(404).json({ success: false, message: 'Picklist not found' });
    }

    if (picklist.approvalStatus !== 'approved') {
      return res.status(400).json({ success: false, message: 'Only approved picklists can be assigned to drivers' });
    }

    // Validate driver
    const driver = await Driver.findById(driverId);
    if (!driver) {
      return res.status(404).json({ success: false, message: 'Driver not found' });
    }

    // Check if picklist is already FINALIZED (not just in a draft)
    // We allow re-assignment if previous load was cancelled (draft deleted)
    const existingFinalizedLoad = await DriverLoad.findOne({
      pickListId: picklist._id,
      isDraft: false,
      status: { $nin: ['Cancelled'] }
    });

    if (existingFinalizedLoad) {
      return res.status(400).json({ 
        success: false, 
        message: `Picklist already finalized and assigned to ${existingFinalizedLoad.driverName}` 
      });
    }

    // Check if driver already has an active load for today (using IST timezone)
    const { today, tomorrow } = getISTDates();

    // Check if this picklist is already in a draft load
    const existingDraftLoad = await DriverLoad.findOne({
      pickListId: picklist._id,
      status: 'Draft',
      isDraft: true
    });

    if (existingDraftLoad) {
      return res.status(400).json({ 
        success: false, 
        message: `Picklist is already in a draft load for ${existingDraftLoad.driverName}. Please finalize or cancel that load first.` 
      });
    }

    // Create a new draft load for this picklist
    // Multiple loads per day are now allowed - each picklist gets its own load
    let driverLoad = new DriverLoad({
      driverId,
      driverName: driver.name,
      driverPhone: driver.phone,
      loadDate: new Date(),
      scheduledDate: today, // Scheduled for today when assigning from picklist
      pickListId: picklist._id,
      pickListNumber: picklist.pickListNumber,
      vehicleNumber: picklist.vehicleNumber,
      route: picklist.route,
      status: 'Draft',
      isDraft: true,
      createdBy: req.user?._id
    });

    // Copy picklist items to driver load
    driverLoad.pickListItems = picklist.items.map(item => ({
      itemCode: item.itemCode,
      itemName: item.itemName,
      fullItemCode: item.fullItemCode,
      category1: item.category1,
      category2: item.category2,
      mrp: item.mrp,
      loQty: item.loQty,
      sellQty: item.sellQty,
      totalLoadInQty: item.totalLoadInQty,
      isRgb: item.isRgb
    }));

    // Calculate picklist totals - USE PDF EXTRACTED VALUES, DO NOT RECALCULATE
    // The totals from PDF are more accurate than summing items (due to rounding/decimal issues)
    console.log(`📊 Using PDF Totals - LO: ${picklist.totalLoQty}, Sell: ${picklist.totalSellQty}, LoadIn: ${picklist.totalLoadInQty}`);
    driverLoad.pickListTotals = {
      totalItems: picklist.totalItems || picklist.items.length,
      // ALWAYS use PDF extracted totals - they are pre-calculated in the original PDF
      totalLoQty: picklist.totalLoQty || 0,
      totalSellQty: picklist.totalSellQty || 0,
      totalLoadInQty: picklist.totalLoadInQty || 0,
      totalMrpValue: picklist.expectedCollection || picklist.items.reduce((sum, i) => sum + ((i.mrp || 0) * (i.sellQty || 0)), 0),
      totalCollected: picklist.totalCollected || 0,  // Use totalCollected from picklist
      rgbItems: picklist.items.filter(i => i.isRgb).length,
      // RGB Total from "Total of RGB" row in PDF (for RGB bottle tracking)
      rgbTotalSellQty: picklist.rgbTotalSellQty || 0,
      rgbTotalLoQty: picklist.rgbTotalLoQty || 0
    };

    await driverLoad.save();

    // DO NOT UPDATE PICKLIST YET - Will be done on finalize
    // This keeps the load in DRAFT mode
    // Picklist remains unassigned until admin finalizes the load

    res.json({
      success: true,
      message: `Picklist assigned to ${driver.name} (DRAFT - not finalized yet)`,
      driverLoad: await DriverLoad.findById(driverLoad._id)
        .populate('driverId', 'name phone')
        .populate('pickListId', 'pickListNumber vehicleNumber')
    });
  } catch (error) {
    console.error('Assign driver to picklist error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Add manual products to driver load
 */
export const addManualProducts = async (req, res) => {
  try {
    const { loadId } = req.params;
    const { products } = req.body; // Array of { productId, quantity, partyType, partyId }

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status === 'Completed' || driverLoad.status === 'Settled') {
      return res.status(400).json({ success: false, message: 'Cannot modify completed loads' });
    }

    // Validate and process products
    for (const item of products) {
      const product = await Product.findById(item.productId);
      if (!product) continue;

      // Get party details
      let partyName = '', partyPhone = '';
      if (item.partyType === 'Retailer') {
        const retailer = await Retailer.findById(item.partyId);
        if (retailer) {
          partyName = retailer.name;
          partyPhone = retailer.phone;
        }
      } else if (item.partyType === 'Wholesaler') {
        const wholesaler = await Wholesaler.findById(item.partyId);
        if (wholesaler) {
          partyName = wholesaler.name;
          partyPhone = wholesaler.phone;
        }
      }

      driverLoad.manualProducts.push({
        productId: product._id,
        productCode: product.code,
        productName: product.name || product.brandFullName || product.brandName,
        quantity: item.quantity,
        mrp: product.mrp || product.pricePerUnit || 0,
        partyType: item.partyType,
        partyId: item.partyId,
        partyName,
        partyPhone,
        deliveryStatus: 'Pending',
        notes: item.notes
      });
    }

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: 'Products added to driver load',
      driverLoad
    });
  } catch (error) {
    console.error('Add manual products error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Remove manual product from driver load
 */
export const removeManualProduct = async (req, res) => {
  try {
    const { loadId, productIndex } = req.params;

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status === 'Completed' || driverLoad.status === 'Settled') {
      return res.status(400).json({ success: false, message: 'Cannot modify completed loads' });
    }

    driverLoad.manualProducts.splice(productIndex, 1);
    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: 'Product removed from driver load',
      driverLoad
    });
  } catch (error) {
    console.error('Remove manual product error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Assign counter sale orders to driver load
 */
export const assignCounterSalesToDriver = async (req, res) => {
  try {
    const { loadId } = req.params;
    const { orderIds } = req.body; // Array of counter sale order IDs

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status === 'Completed' || driverLoad.status === 'Settled') {
      return res.status(400).json({ success: false, message: 'Cannot modify completed loads' });
    }

    // Get counter sale orders
    const orders = await CounterSaleOrder.find({
      _id: { $in: orderIds },
      status: 'Approved',
      deliveryStatus: { $in: ['NotAssigned', null] }
    }).populate('items.productId', 'code name brandFullName');

    for (const order of orders) {
      // Add to driver load
      driverLoad.counterSaleOrders.push({
        orderId: order._id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerType: order.customerType,
        items: order.items.map(item => ({
          productId: item.productId?._id || item.productId,
          productCode: item.productCode || item.productId?.code,
          productName: item.productName || item.productId?.brandFullName || item.productId?.name,
          quantity: item.quantity,
          pricePerUnit: item.pricePerUnit
        })),
        totalAmount: order.totalAmount,
        deliveryStatus: 'Pending'
      });

      // DO NOT UPDATE ORDER YET - Will be done on finalize
      // This keeps counter sales unassigned until admin finalizes the load
    }

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: `${orders.length} counter sale orders assigned to driver`,
      driverLoad
    });
  } catch (error) {
    console.error('Assign counter sales error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Remove counter sale from driver load
 */
export const removeCounterSaleFromLoad = async (req, res) => {
  try {
    const { loadId, orderId } = req.params;

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status === 'Completed' || driverLoad.status === 'Settled') {
      return res.status(400).json({ success: false, message: 'Cannot modify completed loads' });
    }

    // Remove from driver load
    driverLoad.counterSaleOrders = driverLoad.counterSaleOrders.filter(
      o => o.orderId.toString() !== orderId
    );

    // Update counter sale order
    await CounterSaleOrder.findByIdAndUpdate(orderId, {
      $unset: { assignedDriver: 1, assignedDriverName: 1, assignedAt: 1, driverLoadId: 1 },
      deliveryStatus: 'NotAssigned'
    });

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: 'Counter sale order removed from driver load',
      driverLoad
    });
  } catch (error) {
    console.error('Remove counter sale error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get driver load by ID
 */
export const getDriverLoadById = async (req, res) => {
  try {
    const { id } = req.params;

    const driverLoad = await DriverLoad.findById(id)
      .populate('driverId', 'name phone')
      .populate('pickListId', 'pickListNumber vehicleNumber route')
      .populate('manualProducts.productId', 'code name mrp')
      .populate('counterSaleOrders.orderId', 'orderNumber totalAmount');

    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    res.json({
      success: true,
      load: driverLoad
    });
  } catch (error) {
    console.error('Get driver load error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get all driver loads with filters
 */
export const getAllDriverLoads = async (req, res) => {
  try {
    const { driverId, status, date, page = 1, limit = 20 } = req.query;

    const filter = {};
    if (driverId) filter.driverId = driverId;
    if (status) filter.status = status;
    if (date) {
      const startDate = new Date(date);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 1);
      filter.loadDate = { $gte: startDate, $lt: endDate };
    }

    const [driverLoads, total] = await Promise.all([
      DriverLoad.find(filter)
        .populate('driverId', 'name phone')
        .sort({ loadDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit))
        .lean(),
      DriverLoad.countDocuments(filter)
    ]);

    res.json({
      success: true,
      driverLoads,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get all driver loads error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get driver's loads for TODAY (based on scheduledDate)
 * Driver app uses this to show today's loads
 * Uses IST timezone for consistent date handling
 */
export const getDriverTodayLoads = async (req, res) => {
  try {
    const { driverId } = req.params;
    const { date } = req.query; // Optional date param, defaults to today

    // Use IST timezone for consistent date handling
    let startOfDay, endOfDay;
    const istOffset = 5.5 * 60 * 60 * 1000; // 5 hours 30 minutes in ms
    
    if (date) {
      // If date is provided (YYYY-MM-DD format), parse it as IST date
      // Example: "2026-02-05" should be Feb 5 00:00 IST to Feb 5 23:59 IST
      const [year, month, day] = date.split('-').map(Number);
      
      // Create IST midnight for this date, then convert to UTC
      // IST 00:00:00 = UTC -5:30 = previous day 18:30:00 UTC
      const istMidnight = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
      startOfDay = new Date(istMidnight.getTime() - istOffset);
      
      // IST 23:59:59.999 = UTC -5:30 = same day 18:29:59.999 UTC
      const istEndOfDay = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
      endOfDay = new Date(istEndOfDay.getTime() - istOffset);
    } else {
      // No date provided - use today in IST
      const { today, tomorrow } = getISTDates();
      startOfDay = today;
      endOfDay = new Date(tomorrow.getTime() - 1); // 1ms before midnight tomorrow
    }

    console.log(`📅 Fetching loads for driver ${driverId} scheduled between ${startOfDay.toISOString()} and ${endOfDay.toISOString()}`);
    console.log(`   Requested date: ${date || 'not provided (using today)'}`);

    // Only show FINALIZED loads to driver (Draft loads are not visible until finalized)
    // Draft = load being built, Assigned = finalized and ready for driver
    const driverLoads = await DriverLoad.find({
      driverId,
      scheduledDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: ['Assigned', 'InProgress', 'Completed'] },
      isDraft: { $ne: true } // Extra safety: exclude any draft loads
    })
      .populate('driverId', 'name phone')
      .populate('pickListId', 'pickListNumber vehicleNumber route salesMan expectedCollection totalCollected')
      .populate('manualProducts.productId', 'code name mrp')
      .populate('counterSaleOrders.orderId')
      .sort({ createdAt: -1 });

    console.log(`✅ Found ${driverLoads.length} loads for driver ${driverId}`);
    if (driverLoads.length > 0) {
      driverLoads.forEach(l => console.log(`   - ${l.loadNumber} | ${l.status} | scheduled: ${l.scheduledDate?.toISOString()}`));
    }

    res.json({
      success: true,
      date: date || startOfDay.toISOString().split('T')[0],
      count: driverLoads.length,
      driverLoads
    });
  } catch (error) {
    console.error('Get driver today loads error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get driver's current load (for driver app) - Legacy method
 */
export const getDriverCurrentLoad = async (req, res) => {
  try {
    const { driverId } = req.params;

    // Use IST timezone for consistent date handling
    const { today, tomorrow } = getISTDates();

    console.log(`🔍 Searching for driver ${driverId} load between ${today.toISOString()} and ${tomorrow.toISOString()}`);

    // Use scheduledDate instead of loadDate
    const driverLoad = await DriverLoad.findOne({
      driverId,
      scheduledDate: { $gte: today, $lt: tomorrow },
      status: { $in: ['Assigned', 'InProgress'] }
    })
      .populate('driverId', 'name phone')
      .populate('pickListId', 'pickListNumber vehicleNumber route salesMan expectedCollection totalCollected')
      .populate('manualProducts.productId', 'code name mrp')
      .populate('counterSaleOrders.orderId');

    if (!driverLoad) {
      console.log(`❌ No active load found for driver ${driverId} for today (IST)`);
      return res.json({
        success: true,
        driverLoad: null,
        message: 'No active load found for today'
      });
    }

    console.log(`✅ Found load ${driverLoad.loadNumber} for driver ${driverId}`);
    res.json({
      success: true,
      driverLoad
    });
  } catch (error) {
    console.error('Get driver current load error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Start driver load (driver begins delivery)
 */
export const startDriverLoad = async (req, res) => {
  try {
    const { loadId } = req.params;

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status !== 'Assigned') {
      return res.status(400).json({ success: false, message: 'Load cannot be started' });
    }

    driverLoad.status = 'InProgress';
    driverLoad.startedAt = new Date();
    await driverLoad.save();

    res.json({
      success: true,
      message: 'Delivery started',
      driverLoad
    });
  } catch (error) {
    console.error('Start driver load error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get unassigned approved counter sale orders
 */
export const getUnassignedCounterSales = async (req, res) => {
  try {
    const orders = await CounterSaleOrder.find({
      status: 'Approved',
      deliveryStatus: { $in: ['NotAssigned', null] }
    })
      .populate('items.productId', 'code name brandFullName')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      orders
    });
  } catch (error) {
    console.error('Get unassigned counter sales error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get parties (retailers/wholesalers) for product assignment
 */
export const getPartiesForAssignment = async (req, res) => {
  try {
    const { search, type } = req.query;

    let parties = [];
    
    if (!type || type === 'Retailer') {
      const retailers = await Retailer.find(
        search ? { name: { $regex: search, $options: 'i' } } : {}
      )
        .select('name phone address')
        .limit(50)
        .lean();
      parties.push(...retailers.map(r => ({ ...r, partyType: 'Retailer' })));
    }
    
    if (!type || type === 'Wholesaler') {
      const wholesalers = await Wholesaler.find(
        search ? { name: { $regex: search, $options: 'i' } } : {}
      )
        .select('name phone address')
        .limit(50)
        .lean();
      parties.push(...wholesalers.map(w => ({ ...w, partyType: 'Wholesaler' })));
    }

    res.json({
      success: true,
      parties
    });
  } catch (error) {
    console.error('Get parties error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get products for manual product selection
 */
export const getProductsForSelection = async (req, res) => {
  try {
    const { search } = req.query;

    const query = search 
      ? { 
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { brandName: { $regex: search, $options: 'i' } },
            { brandFullName: { $regex: search, $options: 'i' } },
            { code: { $regex: search, $options: 'i' } }
          ]
        }
      : {};

    const products = await Product.find(query)
      .select('name brandName brandFullName code mrp pricePerUnit category')
      .limit(50)
      .sort({ name: 1 })
      .lean();

    res.json({
      success: true,
      products
    });
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Create empty driver load (without picklist)
 * Admin can schedule load for a future date using scheduledDate
 * Uses IST timezone for consistent date handling
 */
export const createDriverLoad = async (req, res) => {
  try {
    const { driverId, vehicleNumber, route, notes, scheduledDate } = req.body;

    const driver = await Driver.findById(driverId);
    if (!driver) {
      return res.status(404).json({ success: false, message: 'Driver not found' });
    }

    // Parse scheduled date (defaults to today if not provided) - using IST timezone
    let schedDateUTC;
    if (scheduledDate) {
      schedDateUTC = normalizeDateToISTMidnight(scheduledDate);
      if (!schedDateUTC) {
        return res.status(400).json({
          success: false,
          message: 'Invalid scheduled date format'
        });
      }
    } else {
      // No date provided - use today in IST
      const { today } = getISTDates();
      schedDateUTC = today;
    }

    // Multiple loads per day are now allowed for drivers
    // No longer checking for existing loads on the same day

    const driverLoad = new DriverLoad({
      driverId,
      driverName: driver.name,
      driverPhone: driver.phone,
      scheduledDate: schedDateUTC,
      loadDate: new Date(), // When the load was created
      vehicleNumber,
      route,
      notes,
      status: 'Draft',
      createdBy: req.user?._id
    });

    // Retry up to 5 times on loadNumber duplicate key — can happen when two loads
    // are created at the exact same moment causing the pre-save hook to pick the
    // same sequence number before either document has been written.
    let saveRetries = 5;
    while (true) {
      try {
        await driverLoad.save();
        break;
      } catch (err) {
        if (err.code === 11000 && err.message.includes('loadNumber') && saveRetries > 1) {
          saveRetries--;
          driverLoad.loadNumber = undefined; // trigger pre-save regeneration
        } else {
          throw err;
        }
      }
    }

    console.log(`✅ Created load ${driverLoad.loadNumber} scheduled for ${schedDateUTC.toISOString()}`);

    res.status(201).json({
      success: true,
      message: `Driver load created`,
      driverLoad
    });
  } catch (error) {
    console.error('Create driver load error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Finalize driver load (mark as assigned and ready)
 * THIS IS WHERE ACTUAL DB CHANGES HAPPEN:
 * - Deduct stock for picklist items
 * - Update picklist with driver assignment
 * - Update counter sale orders with driver assignment
 * - Change load status from Draft to Assigned
 * All operations are atomic using MongoDB transactions
 * Includes retry logic for write conflicts
 */
export const finalizeDriverLoad = async (req, res) => {
  const MAX_RETRIES = 3;
  let retryCount = 0;
  
  while (retryCount < MAX_RETRIES) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const { loadId } = req.params;

      const driverLoad = await DriverLoad.findById(loadId).session(session);
      if (!driverLoad) {
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ success: false, message: 'Driver load not found' });
      }

      // Check if already finalized
      if (driverLoad.status !== 'Draft' || driverLoad.isDraft === false) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ 
          success: false, 
          message: 'Load is already finalized or not in draft mode' 
        });
      }

      // Validate load has content
      const hasContent = 
        (driverLoad.pickListItems && driverLoad.pickListItems.length > 0) ||
        (driverLoad.manualProducts && driverLoad.manualProducts.length > 0) ||
        (driverLoad.counterSaleOrders && driverLoad.counterSaleOrders.length > 0);

      if (!hasContent) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ 
          success: false, 
          message: 'Cannot finalize empty load. Add picklist, products, or counter sales first.' 
        });
      }

      // Step 1: Deduct stock for picklist items (only if not already deducted)
      if (driverLoad.pickListId && driverLoad.pickListItems.length > 0) {
        // Check if picklist is already assigned (REJECT if already assigned)
      const existingPicklist = await PickListExtracted.findById(driverLoad.pickListId).session(session);
      const alreadyAssigned = existingPicklist && existingPicklist.status === 'Assigned';
      
      if (alreadyAssigned) {
        await session.abortTransaction();
        return res.status(400).json({
          success: false,
          message: `Picklist ${driverLoad.pickListNumber} is already assigned to another driver. Cannot finalize this load.`,
          reason: 'picklist_already_assigned'
        });
      }
      
      // ======== SMART STOCK DEDUCTION FOR PICKLIST ========
      // Only deduct if NOT already deducted (prevent double deduction)
      if (existingPicklist && existingPicklist.stockReduced) {
        console.log(`  ⏭️ Skipping stock deduction for picklist ${driverLoad.pickListNumber} (already deducted at ${existingPicklist.stockReducedAt})`);
      } else {
        console.log(`Finalizing load: Deducting stock for picklist ${driverLoad.pickListNumber}`);
        
        // Convert picklist items to stock deduction format (use sellQty, NOT loQty)
        const picklistItemsForStock = driverLoad.pickListItems.map(item => ({
          itemCode: item.itemCode || item.productCode,
          itemName: item.itemName || item.productName,
          sellQty: item.sellQty,  // ← IMPORTANT: Use sellQty (what was sold)
          mrp: item.mrp || 0
        }));
        
        // Use OPTIMIZED bulk stock reduction (2-10x faster than individual updates)
        const stockResult = await stockService.reduceStockForItemsBulk(picklistItemsForStock, session);
        
        if (!stockResult.success) {
          await session.abortTransaction();
          return res.status(400).json({
            success: false,
            message: 'Picklist stock deduction failed: ' + stockResult.message,
            insufficientItems: stockResult.insufficientItems
          });
        }
        
        console.log(`  ⚡ Stock deducted in ${stockResult.timeMs}ms (bulk operation)`);
        
        // Mark picklist as stock reduced to prevent future double deduction
        await PickListExtracted.findByIdAndUpdate(
          driverLoad.pickListId,
          {
            stockReduced: true,
            stockReducedAt: new Date()
          },
          { session }
        );
        
        console.log(`  ✅ Deducted stock for ${driverLoad.pickListItems.length} picklist items (sellQty based)`);
      }

      // Step 2: Update picklist with driver assignment
      await PickListExtracted.findByIdAndUpdate(
        driverLoad.pickListId,
        {
          assignedDriver: driverLoad.driverId,
          assignedDriverName: driverLoad.driverName,
          assignedAt: new Date(),
          assignedBy: req.user?._id,
          driverLoadId: driverLoad._id,
          status: 'Assigned'
        },
        { session }
      );
    }

    // Step 3: Update counter sale orders with driver assignment
    if (driverLoad.counterSaleOrders && driverLoad.counterSaleOrders.length > 0) {
      console.log(`Finalizing load: Processing ${driverLoad.counterSaleOrders.length} counter sale orders`);
      
      const orderIds = driverLoad.counterSaleOrders.map(o => o.orderId);
      
      // Fetch full counter sale orders to get items for stock deduction
      const counterSaleOrders = await CounterSaleOrder.find({ _id: { $in: orderIds } }).session(session);
      
      // Check if any orders are already assigned (REJECT if already assigned)
      const alreadyAssignedOrders = counterSaleOrders.filter(order => order.deliveryStatus === 'Assigned');
      
      if (alreadyAssignedOrders.length > 0) {
        const assignedOrderNumbers = alreadyAssignedOrders.map(o => o.orderNumber).join(', ');
        await session.abortTransaction();
        return res.status(400).json({
          success: false,
          message: `${alreadyAssignedOrders.length} counter sale order(s) already assigned: ${assignedOrderNumbers}. Cannot finalize this load.`,
          reason: 'counter_sales_already_assigned',
          alreadyAssignedOrders: alreadyAssignedOrders.map(o => ({
            orderNumber: o.orderNumber,
            assignedDriver: o.assignedDriverName
          }))
        });
      }
      
      // ======== SMART STOCK DEDUCTION FOR COUNTER SALES ========
      // Only deduct stock for orders that haven't had their stock deducted yet
      // Orders that received partial/full payment already had stock deducted
      const ordersNeedingStockDeduction = counterSaleOrders.filter(order => !order.stockDeducted);
      const ordersAlreadyDeducted = counterSaleOrders.filter(order => order.stockDeducted);
      
      if (ordersAlreadyDeducted.length > 0) {
        console.log(`  ⏭️ Skipping stock deduction for ${ordersAlreadyDeducted.length} orders (already deducted on payment)`);
        ordersAlreadyDeducted.forEach(order => {
          console.log(`     - ${order.orderNumber} (deducted at ${order.stockDeductedAt})`);
        });
      }
      
      // Deduct stock only for orders that need it
      if (ordersNeedingStockDeduction.length > 0) {
        const allCounterSaleItems = [];
        const orderIdsToMarkDeducted = [];
        
        ordersNeedingStockDeduction.forEach(order => {
          orderIdsToMarkDeducted.push(order._id);
          if (order.items && order.items.length > 0) {
            order.items.forEach(item => {
              allCounterSaleItems.push({
                itemCode: item.productCode || item.productName,
                itemName: item.productName,
                sellQty: item.quantity,
                mrp: item.mrp || 0
              });
            });
          }
        });
        
        if (allCounterSaleItems.length > 0) {
          console.log(`  📦 Deducting stock for ${allCounterSaleItems.length} items from ${ordersNeedingStockDeduction.length} orders`);
          // Pass session for transaction support - prevents double deduction on retry
          const counterSaleStockResult = await stockService.reduceStockForItems(allCounterSaleItems, session);
          
          if (!counterSaleStockResult.success) {
            await session.abortTransaction();
            return res.status(400).json({
              success: false,
              message: 'Counter sale stock deduction failed: ' + counterSaleStockResult.message,
              insufficientItems: counterSaleStockResult.insufficientItems
            });
          }
          console.log(`  ✅ Deducted stock for ${allCounterSaleItems.length} counter sale items`);
          
          // Mark these orders as having stock deducted
          await CounterSaleOrder.updateMany(
            { _id: { $in: orderIdsToMarkDeducted } },
            {
              stockDeducted: true,
              stockDeductedAt: new Date(),
              stockDeductedBy: req.user?._id
            },
            { session }
          );
        }
      } else {
        console.log(`  ✅ All ${counterSaleOrders.length} counter sale orders already had stock deducted`);
      }
      // ======== END SMART STOCK DEDUCTION ========
      
      // Update counter sale orders with driver assignment
      await CounterSaleOrder.updateMany(
        { _id: { $in: orderIds } },
        {
          assignedDriver: driverLoad.driverId,
          assignedDriverName: driverLoad.driverName,
          assignedAt: new Date(),
          driverLoadId: driverLoad._id,
          deliveryStatus: 'Assigned'
        },
        { session }
      );
    }

    // Step 3.5: Deduct stock for manual products
    if (driverLoad.manualProducts && driverLoad.manualProducts.length > 0) {
      console.log(`Finalizing load: Deducting stock for ${driverLoad.manualProducts.length} manual products`);
      
      // Convert manual products to the format expected by reduceStockForItems
      const manualProductsForStock = driverLoad.manualProducts.map(mp => ({
        itemCode: mp.productCode || mp.productName,
        itemName: mp.productName,
        sellQty: mp.quantity,
        mrp: mp.mrp || 0
      }));
      
      // Pass session for transaction support - prevents double deduction on retry
      const manualStockResult = await stockService.reduceStockForItems(manualProductsForStock, session);
      
      if (!manualStockResult.success) {
        await session.abortTransaction();
        return res.status(400).json({
          success: false,
          message: 'Manual products stock deduction failed: ' + manualStockResult.message,
          insufficientItems: manualStockResult.insufficientItems
        });
      }
    }

    // Step 4: Update driver load status
    driverLoad.status = 'Assigned';
    driverLoad.isDraft = false;
    driverLoad.finalizedAt = new Date();
    driverLoad.finalizedBy = req.user?._id;
    driverLoad.updatedBy = req.user?._id;
    
    await driverLoad.save({ session });

    // Commit transaction
    await session.commitTransaction();
    session.endSession();

    console.log(`✅ Driver load ${driverLoad.loadNumber} finalized successfully`);
    console.log(`   - Picklist stock deducted: ${driverLoad.pickListItems?.length || 0} items`);
    console.log(`   - Manual products stock deducted: ${driverLoad.manualProducts?.length || 0} items`);
    console.log(`   - Counter sales stock deducted: ${driverLoad.counterSaleOrders?.length || 0} orders`);
    console.log(`   - Status changed: Draft → Assigned`);

    return res.json({
      success: true,
      message: 'Driver load finalized successfully! All stock deducted, assignments updated.',
      driverLoad: await DriverLoad.findById(loadId)
        .populate('driverId', 'name phone')
        .populate('pickListId', 'pickListNumber vehicleNumber')
    });
    
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      
      // Check if it's a write conflict error - retry
      if (error.message && error.message.includes('Write conflict') && retryCount < MAX_RETRIES - 1) {
        retryCount++;
        console.log(`⚠️ Write conflict detected, retrying... (attempt ${retryCount + 1}/${MAX_RETRIES})`);
        // Small delay before retry
        await new Promise(resolve => setTimeout(resolve, 100 * retryCount));
        continue; // Retry the while loop
      }
      
      console.error('Finalize driver load error:', error);
      return res.status(500).json({ 
        success: false, 
        message: 'Finalization failed: ' + error.message 
      });
    }
  }
  
  // If we've exhausted all retries
  return res.status(500).json({ 
    success: false, 
    message: 'Finalization failed after multiple retries. Please try again.' 
  });
};

/**
 * Get driver load statistics
 */
export const getDriverLoadStats = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const [activeLoads, completedLoads, totalLoads] = await Promise.all([
      DriverLoad.countDocuments({ status: { $in: ['Draft', 'Assigned', 'InProgress'] } }),
      DriverLoad.countDocuments({ status: 'Completed' }),
      DriverLoad.countDocuments()
    ]);

    // Count manual products and counter sales
    const aggregation = await DriverLoad.aggregate([
      {
        $group: {
          _id: null,
          totalManualProducts: { $sum: { $size: { $ifNull: ['$manualProducts', []] } } },
          totalCounterSales: { $sum: { $size: { $ifNull: ['$counterSaleOrders', []] } } }
        }
      }
    ]);

    const stats = aggregation[0] || { totalManualProducts: 0, totalCounterSales: 0 };

    res.json({
      success: true,
      stats: {
        activeLoads,
        completedLoads,
        totalLoads,
        totalManualProducts: stats.totalManualProducts,
        totalCounterSales: stats.totalCounterSales
      }
    });
  } catch (error) {
    console.error('Get driver load stats error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Complete driver load
 */
export const completeDriverLoad = async (req, res) => {
  try {
    const { loadId } = req.params;

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status === 'Completed' || driverLoad.status === 'Settled') {
      return res.status(400).json({ success: false, message: 'Load is already completed' });
    }

    driverLoad.status = 'Completed';
    driverLoad.completedAt = new Date();
    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: 'Driver load completed',
      driverLoad
    });
  } catch (error) {
    console.error('Complete driver load error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get available counter sales (approved, not assigned to any driver)
 */
export const getAvailableCounterSales = async (req, res) => {
  try {
    const orders = await CounterSaleOrder.find({
      status: 'Approved',
      $or: [
        { assignedDriver: { $exists: false } },
        { assignedDriver: null },
        { deliveryStatus: 'NotAssigned' }
      ],
      // Exclude those already assigned to a driver load
      driverLoadId: { $exists: false }
    })
      .populate('items.productId', 'code name brandFullName')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({
      success: true,
      orders,
      count: orders.length
    });
  } catch (error) {
    console.error('Get available counter sales error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get driver loads with filters (for management page)
 */
export const getDriverLoads = async (req, res) => {
  try {
    const { status, search, page = 1, limit = 20, scheduledDate, scheduledFuture } = req.query;

    const filter = {};
    
    // Filter by scheduledDate - use IST-aware range since loads are stored as IST midnight in UTC
    if (scheduledDate) {
      // Parse YYYY-MM-DD parts to avoid locale-dependent Date parsing
      const parts = scheduledDate.split('-').map(Number); // [YYYY, MM, DD]
      const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
      // IST midnight = UTC midnight of that date minus 5.5 hours
      const startOfDayIST = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0) - IST_OFFSET_MS);
      const endOfDayIST   = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999) - IST_OFFSET_MS);
      filter.scheduledDate = { $gte: startOfDayIST, $lte: endOfDayIST };
    }
    
    // Filter for future scheduled loads only
    if (scheduledFuture === 'true') {
      const today = new Date();
      today.setHours(23, 59, 59, 999); // End of today
      filter.scheduledDate = { $gt: today };
      filter.status = { $in: ['Draft', 'Assigned'] }; // Future loads should be pending
    }
    
    if (status && status !== 'all' && !scheduledFuture) {
      if (status === 'active') {
        filter.status = { $in: ['Draft', 'Assigned', 'InProgress'] };
      } else if (status === 'completed') {
        filter.status = 'Completed';
      } else {
        filter.status = status;
      }
    }

    if (search) {
      const safeSearch = String(search).replace(/[|\\{}()[\]^$+*?.-]/g, '\\$&');
      filter.$or = [
        { loadNumber: { $regex: safeSearch, $options: 'i' } },
        { driverName: { $regex: safeSearch, $options: 'i' } },
        { vehicleNumber: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const [loads, total] = await Promise.all([
      DriverLoad.find(filter)
        .select('loadNumber driverId driverName scheduledDate loadDate status vehicleNumber pickListId pickListItems pickListTotals manualProducts counterSaleOrders collectionId collectionStatus')
        .populate('driverId', 'name phone')
        .populate('pickListId', 'pickListNumber loadoutNumber')
        .sort({ scheduledDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit))
        .lean(),
      DriverLoad.countDocuments(filter)
    ]);

    // Get all load IDs to check for existing settlements
    const loadIds = loads.map(l => l._id);
    
    // Find CashCollections that reference these driver loads (fallback for old data)
    const CashCollection = (await import('../models/CashCollection.js')).default;
    const existingSettlements = await CashCollection.find({
      driverLoadId: { $in: loadIds }
    }).select('_id driverLoadId').lean();
    
    // Create a map of driverLoadId -> collectionId for quick lookup
    const settlementMap = {};
    existingSettlements.forEach(s => {
      settlementMap[s.driverLoadId.toString()] = s._id;
    });

    // Transform loads for frontend
    const transformedLoads = loads.map(load => {
      // Check if collectionId exists on load OR if there's a CashCollection referencing this load
      const hasSettlement = load.collectionId || settlementMap[load._id.toString()];
      
      return {
        _id: load._id,
        loadNumber: load.loadNumber,
        loadoutNumber: load.pickListId?.loadoutNumber || null,
        driverId: load.driverId,
        driverName: load.driverName,
        scheduledDate: load.scheduledDate,
        loadDate: load.loadDate,
        status: load.status,
        vehicleNumber: load.vehicleNumber,
        pickListItems: load.pickListItems || [],
        manualProducts: load.manualProducts || [],
        counterSaleOrders: load.counterSaleOrders || [],
        collectionId: hasSettlement || null, // If exists, settlement is saved
        collectionStatus: load.collectionStatus || 'Pending',
        totalValue: (load.pickListTotals?.totalMrpValue || 0) + 
          (load.manualProducts || []).reduce((sum, p) => sum + ((p.mrp || 0) * (p.quantity || 0)), 0) +
          (load.counterSaleOrders || []).reduce((sum, o) => sum + (o.totalAmount || 0), 0)
      };
    });

    res.json({
      success: true,
      loads: transformedLoads,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get driver loads error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Add counter sales to driver load (simplified version)
 */
export const addCounterSales = async (req, res) => {
  try {
    const { loadId } = req.params;
    const { orderIds } = req.body;

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status === 'Completed' || driverLoad.status === 'Settled') {
      return res.status(400).json({ success: false, message: 'Cannot modify completed loads' });
    }

    // Get counter sale orders
    const orders = await CounterSaleOrder.find({
      _id: { $in: orderIds },
      status: 'Approved'
    }).populate('items.productId', 'code name brandFullName');

    let addedCount = 0;
    const skippedOrders = [];
    const alreadyAssignedOrders = [];

    for (const order of orders) {
      // Check if already added to THIS load
      const alreadyInThisLoad = driverLoad.counterSaleOrders.some(
        o => o.orderId.toString() === order._id.toString()
      );
      if (alreadyInThisLoad) {
        skippedOrders.push(order.orderNumber);
        continue;
      }

      // Check if already assigned to ANOTHER driver load (like picklist)
      if (order.driverLoadId && order.driverLoadId.toString() !== loadId) {
        alreadyAssignedOrders.push({
          orderNumber: order.orderNumber,
          assignedTo: order.assignedDriverName || 'Another Driver'
        });
        continue;
      }

      // Check by deliveryStatus - if not 'NotAssigned', it's already assigned
      if (order.deliveryStatus && order.deliveryStatus !== 'NotAssigned') {
        alreadyAssignedOrders.push({
          orderNumber: order.orderNumber,
          status: order.deliveryStatus
        });
        continue;
      }

      driverLoad.counterSaleOrders.push({
        orderId: order._id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerType: order.customerType,
        items: order.items.map(item => ({
          productId: item.productId?._id || item.productId,
          productCode: item.productCode || item.productId?.code,
          productName: item.productName || item.productId?.brandFullName || item.productId?.name,
          quantity: item.quantity,
          pricePerUnit: item.pricePerUnit
        })),
        totalAmount: order.totalAmount,
        deliveryStatus: 'Pending'
      });

      // ⚠️ DRAFT MODE: Do NOT fully assign the order yet
      // Just link it to the draft load - full assignment happens on finalize
      order.driverLoadId = driverLoad._id; // Link to draft (for tracking)
      
      // DO NOT update these fields in draft mode (done on finalize):
      // - order.assignedDriver
      // - order.assignedDriverName  
      // - order.deliveryStatus
      // - order.assignedAt
      
      await order.save();
      addedCount++;
    }

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    // Build response message
    let message = `${addedCount} counter sale order(s) added to driver load`;
    if (skippedOrders.length > 0) {
      message += `. ${skippedOrders.length} already in this load.`;
    }
    if (alreadyAssignedOrders.length > 0) {
      message += `. ${alreadyAssignedOrders.length} already assigned to other drivers.`;
    }

    res.json({
      success: true,
      message,
      addedCount,
      skippedOrders,
      alreadyAssignedOrders,
      driverLoad
    });
  } catch (error) {
    console.error('Add counter sales error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Add manual products (simplified - accepts raw product data without lookup)
 */
export const addManualProductsSimple = async (req, res) => {
  try {
    const { loadId } = req.params;
    const { products } = req.body; // Array of { partyName, productName, productCode, quantity, mrp, isRgb }

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    if (driverLoad.status === 'Completed' || driverLoad.status === 'Settled') {
      return res.status(400).json({ success: false, message: 'Cannot modify completed loads' });
    }

    for (const product of products) {
      if (!product.partyName || !product.productName || !product.quantity) continue;

      driverLoad.manualProducts.push({
        partyName: product.partyName,
        productName: product.productName,
        productCode: product.productCode || '',
        quantity: product.quantity,
        mrp: product.mrp || 0,
        isRgb: product.isRgb || false,
        deliveryStatus: 'Pending',
        addedAt: new Date()
      });
    }

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: `${products.length} product(s) added to driver load`,
      driverLoad
    });
  } catch (error) {
    console.error('Add manual products error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Cancel/Delete Draft Driver Load - COMPLETE ROLLBACK WITH TRANSACTION
 * Only works for Draft loads - atomically removes all associations and deletes the load
 * ACID-compliant: Either everything rolls back or nothing changes
 */
export const cancelDriverLoad = async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const { loadId } = req.params;

    // Start transaction for atomic rollback
    await session.startTransaction();

    const driverLoad = await DriverLoad.findById(loadId).session(session);
    if (!driverLoad) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    // Can only cancel draft loads
    if (driverLoad.status !== 'Draft' || driverLoad.isDraft === false) {
      await session.abortTransaction();
      return res.status(400).json({ 
        success: false, 
        message: 'Can only cancel draft loads. This load is already finalized.' 
      });
    }

    console.log(`🔄 Rolling back draft load ${driverLoad.loadNumber}...`);

    // Step 1: Un-assign counter sale orders (if any were added)
    if (driverLoad.counterSaleOrders && driverLoad.counterSaleOrders.length > 0) {
      const orderIds = driverLoad.counterSaleOrders.map(o => o.orderId);
      const updateResult = await CounterSaleOrder.updateMany(
        { _id: { $in: orderIds } },
        {
          $unset: { assignedDriver: 1, assignedDriverName: 1, assignedAt: 1, driverLoadId: 1 },
          $set: { deliveryStatus: 'NotAssigned' }
        },
        { session }
      );
      console.log(`  ✓ Unassigned ${updateResult.modifiedCount} counter sale orders`);
    }

    // Step 2: Clear picklist assignment (if any)
    if (driverLoad.pickListId) {
      // Note: We DON'T update the picklist here because in draft mode,
      // the picklist was never updated in the first place
      console.log(`  ✓ Picklist ${driverLoad.pickListNumber} was never assigned (draft mode)`);
    }

    // Step 3: Manual products - just log (they're deleted with the load document)
    if (driverLoad.manualProducts && driverLoad.manualProducts.length > 0) {
      console.log(`  ✓ ${driverLoad.manualProducts.length} manual products removed`);
    }

    // Step 4: Delete the load document
    await DriverLoad.findByIdAndDelete(loadId, { session });
    console.log(`  ✓ Load document deleted`);

    // Commit transaction - all or nothing
    await session.commitTransaction();
    
    console.log(`✅ Draft load ${driverLoad.loadNumber} rolled back successfully`);

    res.json({
      success: true,
      message: 'Draft driver load cancelled and deleted successfully. No data was committed.',
      rollbackSummary: {
        counterSalesReleased: (driverLoad.counterSaleOrders || []).length,
        manualProductsRemoved: (driverLoad.manualProducts || []).length,
        picklistFreed: driverLoad.pickListNumber || null
      }
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Cancel driver load error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Transaction rolled back due to error: ' + error.message 
    });
  } finally {
    session.endSession();
  }
};

/**
 * DELETE Driver Load - Complete removal with stock restoration
 * Works for BOTH Draft and Finalized loads
 * - Restores stock (if deducted)
 * - Resets counter sale orders to NotAssigned
 * - Clears picklist assignment
 * - Deletes the load record
 * ACID-compliant: Uses transaction
 */
export const deleteDriverLoad = async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const { loadId } = req.params;

    await session.startTransaction();

    const driverLoad = await DriverLoad.findById(loadId).session(session);
    if (!driverLoad) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    // ========== SETTLEMENT CHECK: Prevent deletion if settlement exists ==========
    // Check both: collectionId on DriverLoad AND CashCollection with driverLoadId (fallback for old data)
    const CashCollection = (await import('../models/CashCollection.js')).default;
    const existingSettlement = await CashCollection.findOne({ driverLoadId: loadId }).session(session);
    
    if (driverLoad.collectionId || existingSettlement) {
      await session.abortTransaction();
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot delete this load - settlement has already been saved. Please delete the settlement first from Driver Collections.' 
      });
    }

    console.log(`\n🗑️ DELETING Driver Load ${driverLoad.loadNumber} (Status: ${driverLoad.status}, isDraft: ${driverLoad.isDraft})...`);

    const rollbackSummary = {
      loadNumber: driverLoad.loadNumber,
      wasFinalized: !driverLoad.isDraft,
      picklistRestored: false,
      picklistStockRestored: false,
      counterSalesReleased: 0,
      counterSalesStockRestored: 0,
      manualProductsStockRestored: 0
    };

    // ========== STEP 1: RESTORE PICKLIST STOCK (if finalized) ==========
    if (driverLoad.pickListId) {
      const picklist = await PickListExtracted.findById(driverLoad.pickListId).session(session);
      
      if (picklist) {
        // If stock was reduced (finalized load), restore it
        if (picklist.stockReduced && driverLoad.pickListItems && driverLoad.pickListItems.length > 0) {
          console.log(`  📦 Restoring stock for ${driverLoad.pickListItems.length} picklist items...`);
          
          const picklistItemsForStock = driverLoad.pickListItems.map(item => ({
            itemCode: item.itemCode || item.productCode,
            itemName: item.itemName || item.productName,
            sellQty: item.sellQty,
            mrp: item.mrp || 0
          }));
          
          const restoreResult = await stockService.restoreStockForItemsBulk(picklistItemsForStock, session);
          
          if (restoreResult.success) {
            rollbackSummary.picklistStockRestored = true;
            rollbackSummary.picklistItemsRestored = restoreResult.itemsProcessed;
            console.log(`  ✅ Picklist stock restored for ${restoreResult.itemsProcessed} items`);
          } else {
            console.log(`  ⚠️ Picklist stock restoration issue: ${restoreResult.message}`);
          }
        }
        
        // Reset picklist assignment status
        await PickListExtracted.findByIdAndUpdate(
          driverLoad.pickListId,
          {
            $unset: { 
              assignedDriver: 1, 
              assignedDriverName: 1, 
              assignedAt: 1, 
              assignedBy: 1,
              driverLoadId: 1 
            },
            $set: { 
              status: picklist.approvalStatus === 'approved' ? 'approved' : 'pending',
              stockReduced: false,
              stockReducedAt: null
            }
          },
          { session }
        );
        rollbackSummary.picklistRestored = true;
        console.log(`  ✅ Picklist ${picklist.pickListId || driverLoad.pickListNumber} reset to available`);
      }
    }

    // ========== STEP 2: RESTORE COUNTER SALE STOCK & RELEASE ORDERS ==========
    if (driverLoad.counterSaleOrders && driverLoad.counterSaleOrders.length > 0) {
      const orderIds = driverLoad.counterSaleOrders.map(o => o.orderId);
      
      // Fetch full counter sale orders to check stock status
      const counterSaleOrders = await CounterSaleOrder.find({ _id: { $in: orderIds } }).session(session);
      
      // Find orders that had stock deducted during finalization
      const ordersWithStockDeducted = counterSaleOrders.filter(order => order.stockDeducted);
      
      if (ordersWithStockDeducted.length > 0) {
        console.log(`  📦 Restoring stock for ${ordersWithStockDeducted.length} counter sale orders...`);
        
        const allCounterSaleItems = [];
        ordersWithStockDeducted.forEach(order => {
          if (order.items && order.items.length > 0) {
            order.items.forEach(item => {
              allCounterSaleItems.push({
                itemCode: item.productCode || item.productName,
                itemName: item.productName,
                sellQty: item.quantity,
                mrp: item.mrp || 0
              });
            });
          }
        });
        
        if (allCounterSaleItems.length > 0) {
          const restoreResult = await stockService.restoreStockForItems(allCounterSaleItems, session);
          
          if (restoreResult.success) {
            rollbackSummary.counterSalesStockRestored = restoreResult.itemsProcessed;
            console.log(`  ✅ Counter sale stock restored for ${restoreResult.itemsProcessed} items`);
          }
        }
      }
      
      // Reset ALL counter sale orders to NotAssigned
      await CounterSaleOrder.updateMany(
        { _id: { $in: orderIds } },
        {
          $unset: { 
            assignedDriver: 1, 
            assignedDriverName: 1, 
            assignedAt: 1, 
            driverLoadId: 1 
          },
          $set: { 
            deliveryStatus: 'NotAssigned',
            stockDeducted: false,
            stockDeductedAt: null,
            stockDeductedBy: null
          }
        },
        { session }
      );
      rollbackSummary.counterSalesReleased = counterSaleOrders.length;
      console.log(`  ✅ ${counterSaleOrders.length} counter sale orders released`);
    }

    // ========== STEP 3: RESTORE MANUAL PRODUCTS STOCK (if finalized) ==========
    if (!driverLoad.isDraft && driverLoad.manualProducts && driverLoad.manualProducts.length > 0) {
      console.log(`  📦 Restoring stock for ${driverLoad.manualProducts.length} manual products...`);
      
      const manualProductsForStock = driverLoad.manualProducts.map(mp => ({
        itemCode: mp.productCode || mp.productName,
        itemName: mp.productName,
        sellQty: mp.quantity,
        mrp: mp.mrp || 0
      }));
      
      const restoreResult = await stockService.restoreStockForItems(manualProductsForStock, session);
      
      if (restoreResult.success) {
        rollbackSummary.manualProductsStockRestored = restoreResult.itemsProcessed;
        console.log(`  ✅ Manual products stock restored for ${restoreResult.itemsProcessed} items`);
      }
    }

    // ========== STEP 4: DELETE THE LOAD ==========
    await DriverLoad.findByIdAndDelete(loadId, { session });
    console.log(`  ✅ Driver load document deleted`);

    // Commit transaction
    await session.commitTransaction();
    
    console.log(`\n✅ Driver Load ${driverLoad.loadNumber} DELETED successfully with full rollback`);

    res.json({
      success: true,
      message: `Driver load ${driverLoad.loadNumber} deleted successfully. All associated data has been restored.`,
      rollbackSummary
    });

  } catch (error) {
    await session.abortTransaction();
    console.error('Delete driver load error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to delete driver load: ' + error.message 
    });
  } finally {
    session.endSession();
  }
};

/**
 * Create Driver Load with Counter Sales Only
 * Allows assigning counter sales independently (like picklist assignment)
 */
export const createLoadWithCounterSales = async (req, res) => {
  try {
    const { driverId, counterSaleIds, scheduledDate } = req.body;

    // Validate driver
    const driver = await Driver.findById(driverId);
    if (!driver) {
      return res.status(404).json({ success: false, message: 'Driver not found' });
    }

    // Get counter sale orders
    const orders = await CounterSaleOrder.find({
      _id: { $in: counterSaleIds },
      status: 'Approved',
      deliveryStatus: { $in: ['NotAssigned', null] }
    }).populate('items.productId', 'code name brandFullName');

    if (orders.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No available counter sale orders found' 
      });
    }

    // Set scheduled date using IST timezone
    let schedDateUTC;
    if (scheduledDate) {
      schedDateUTC = normalizeDateToISTMidnight(scheduledDate);
      if (!schedDateUTC) {
        return res.status(400).json({
          success: false,
          message: 'Invalid scheduled date format'
        });
      }
    } else {
      const { today } = getISTDates();
      schedDateUTC = today;
    }

    // Check if driver already has a draft load for this date
    const { tomorrow } = getISTDates();
    const tomorrowFromSched = scheduledDate ? 
      new Date(schedDateUTC.getTime() + 24 * 60 * 60 * 1000) : tomorrow;
    
    let driverLoad = await DriverLoad.findOne({
      driverId,
      scheduledDate: { $gte: schedDateUTC, $lt: tomorrowFromSched },
      status: 'Draft'
    });

    if (driverLoad) {
      // Add to existing draft load
      for (const order of orders) {
        driverLoad.counterSaleOrders.push({
          orderId: order._id,
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          customerType: order.customerType,
          items: order.items.map(item => ({
            productId: item.productId?._id || item.productId,
            productCode: item.productCode || item.productId?.code,
            productName: item.productName || item.productId?.brandFullName || item.productId?.name,
            quantity: item.quantity,
            pricePerUnit: item.pricePerUnit
          })),
          totalAmount: order.totalAmount,
          deliveryStatus: 'Pending'
        });
      }
    } else {
      // Create new load
      driverLoad = new DriverLoad({
        driverId,
        driverName: driver.name,
        driverPhone: driver.phone,
        loadDate: new Date(),
        scheduledDate: schedDateUTC,
        status: 'Draft',
        isDraft: true,
        notes: 'Counter Sales Only',
        counterSaleOrders: orders.map(order => ({
          orderId: order._id,
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          customerType: order.customerType,
          items: order.items.map(item => ({
            productId: item.productId?._id || item.productId,
            productCode: item.productCode || item.productId?.code,
            productName: item.productName || item.productId?.brandFullName || item.productId?.name,
            quantity: item.quantity,
            pricePerUnit: item.pricePerUnit
          })),
          totalAmount: order.totalAmount,
          deliveryStatus: 'Pending'
        })),
        createdBy: req.user?._id
      });
    }

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: `${orders.length} counter sale order(s) assigned to ${driver.name} (DRAFT - not finalized)`,
      driverLoad: await DriverLoad.findById(driverLoad._id)
        .populate('driverId', 'name phone')
    });
  } catch (error) {
    console.error('Create load with counter sales error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Create Driver Load with Manual Products Only
 * Allows assigning manual products independently (like picklist/counter sales)
 */
export const createLoadWithManualProducts = async (req, res) => {
  try {
    const { driverId, products, scheduledDate } = req.body;
    // products: [{ partyName, partyType, partyId, productName, productCode, quantity, mrp, isRgb }]

    // Validate driver
    const driver = await Driver.findById(driverId);
    if (!driver) {
      return res.status(404).json({ success: false, message: 'Driver not found' });
    }

    if (!products || products.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No products provided' 
      });
    }

    // Set scheduled date using IST timezone
    let schedDateUTC;
    if (scheduledDate) {
      schedDateUTC = normalizeDateToISTMidnight(scheduledDate);
      if (!schedDateUTC) {
        return res.status(400).json({
          success: false,
          message: 'Invalid scheduled date format'
        });
      }
    } else {
      const { today } = getISTDates();
      schedDateUTC = today;
    }

    // Check if driver already has a draft load for this date
    const tomorrowFromSched = new Date(schedDateUTC.getTime() + 24 * 60 * 60 * 1000);
    
    let driverLoad = await DriverLoad.findOne({
      driverId,
      scheduledDate: { $gte: schedDateUTC, $lt: tomorrowFromSched },
      status: 'Draft'
    });

    // Prepare manual products
    const manualProducts = products.map(product => ({
      productId: product.productId || null,
      productCode: product.productCode || '',
      productName: product.productName,
      quantity: product.quantity,
      mrp: product.mrp || 0,
      isRgb: product.isRgb || false,
      partyType: product.partyType,
      partyId: product.partyId || null,
      partyName: product.partyName,
      partyPhone: product.partyPhone || '',
      deliveryStatus: 'Pending',
      addedAt: new Date(),
      notes: product.notes || ''
    }));

    if (driverLoad) {
      // Add to existing draft load
      driverLoad.manualProducts.push(...manualProducts);
    } else {
      // Create new load
      driverLoad = new DriverLoad({
        driverId,
        driverName: driver.name,
        driverPhone: driver.phone,
        loadDate: new Date(),
        scheduledDate: schedDateUTC,
        status: 'Draft',
        isDraft: true,
        notes: 'Manual Products Only',
        manualProducts: manualProducts,
        createdBy: req.user?._id
      });
    }

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: `${products.length} manual product(s) assigned to ${driver.name} (DRAFT - not finalized)`,
      driverLoad: await DriverLoad.findById(driverLoad._id)
        .populate('driverId', 'name phone')
    });
  } catch (error) {
    console.error('Create load with manual products error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
