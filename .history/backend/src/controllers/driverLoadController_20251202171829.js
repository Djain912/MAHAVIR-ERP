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

/**
 * Get all drivers (for dropdown)
 */
export const getDriversForAssignment = async (req, res) => {
  try {
    // Get all drivers with role='Driver' or all active drivers
    let drivers = await Driver.find({ role: 'Driver', active: true })
      .select('name phone vehicleNumber')
      .sort({ name: 1 });
    
    // If no drivers found with strict filter, try getting all active users
    if (drivers.length === 0) {
      drivers = await Driver.find({ active: { $ne: false } })
        .select('name phone vehicleNumber role')
        .sort({ name: 1 });
    }
    
    // If still no drivers, get all
    if (drivers.length === 0) {
      drivers = await Driver.find({})
        .select('name phone vehicleNumber role active')
        .sort({ name: 1 });
    }
    
    // Check which drivers have loads today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const todayLoads = await DriverLoad.find({
      loadDate: { $gte: today, $lt: tomorrow },
      status: { $in: ['Draft', 'Assigned', 'InProgress'] }
    }).select('driverId pickListNumber');
    
    const driverLoadMap = {};
    todayLoads.forEach(load => {
      driverLoadMap[load.driverId.toString()] = load.pickListNumber;
    });
    
    // Add hasLoadToday flag to each driver
    const driversWithStatus = drivers.map(d => ({
      ...d.toObject(),
      hasLoadToday: !!driverLoadMap[d._id.toString()],
      todayPicklist: driverLoadMap[d._id.toString()] || null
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

    // Check if picklist is already assigned
    if (picklist.assignedDriver) {
      return res.status(400).json({ 
        success: false, 
        message: `Picklist already assigned to ${picklist.assignedDriverName}` 
      });
    }

    // Check if driver already has an active load for today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let driverLoad = await DriverLoad.findOne({
      driverId,
      loadDate: { $gte: today, $lt: tomorrow },
      status: { $in: ['Draft', 'Assigned'] }
    });

    // Create or update driver load
    if (!driverLoad) {
      driverLoad = new DriverLoad({
        driverId,
        driverName: driver.name,
        driverPhone: driver.phone,
        loadDate: new Date(),
        scheduledDate: today, // Scheduled for today when assigning from picklist
        pickListId: picklist._id,
        pickListNumber: picklist.pickListNumber,
        vehicleNumber: picklist.vehicleNumber,
        route: picklist.route,
        status: 'Assigned',
        createdBy: req.user?._id
      });
    } else {
      // Update existing load with picklist
      if (driverLoad.pickListId) {
        return res.status(400).json({ 
          success: false, 
          message: `Driver "${driver.name}" already has picklist ${driverLoad.pickListNumber} assigned for today. Please select a different driver or use that existing load.`
        });
      }
      driverLoad.pickListId = picklist._id;
      driverLoad.pickListNumber = picklist.pickListNumber;
      driverLoad.vehicleNumber = picklist.vehicleNumber || driverLoad.vehicleNumber;
      driverLoad.route = picklist.route || driverLoad.route;
    }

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

    // Calculate picklist totals
    driverLoad.pickListTotals = {
      totalItems: picklist.items.length,
      totalLoQty: picklist.totalLoQty || picklist.items.reduce((sum, i) => sum + (i.loQty || 0), 0),
      totalSellQty: picklist.totalSellQty || picklist.items.reduce((sum, i) => sum + (i.sellQty || 0), 0),
      totalLoadInQty: picklist.totalLoadInQty || picklist.items.reduce((sum, i) => sum + (i.totalLoadInQty || 0), 0),
      totalMrpValue: picklist.items.reduce((sum, i) => sum + ((i.mrp || 0) * (i.sellQty || 0)), 0),
      rgbItems: picklist.items.filter(i => i.isRgb).length
    };

    await driverLoad.save();

    // Update picklist with driver assignment
    picklist.assignedDriver = driver._id;
    picklist.assignedDriverName = driver.name;
    picklist.assignedAt = new Date();
    picklist.assignedBy = req.user?._id;
    picklist.driverLoadId = driverLoad._id;
    await picklist.save();

    res.json({
      success: true,
      message: `Picklist assigned to ${driver.name}`,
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

      // Update order with driver assignment
      order.assignedDriver = driverLoad.driverId;
      order.assignedDriverName = driverLoad.driverName;
      order.assignedAt = new Date();
      order.driverLoadId = driverLoad._id;
      order.deliveryStatus = 'Assigned';
      await order.save();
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

    const driverLoads = await DriverLoad.find(filter)
      .populate('driverId', 'name phone')
      .sort({ loadDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await DriverLoad.countDocuments(filter);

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
 */
export const getDriverTodayLoads = async (req, res) => {
  try {
    const { driverId } = req.params;
    const { date } = req.query; // Optional date param, defaults to today

    // Parse date or use today
    let targetDate;
    if (date) {
      targetDate = new Date(date);
    } else {
      targetDate = new Date();
    }
    
    // Start and end of target day
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    console.log(`📅 Fetching loads for driver ${driverId} scheduled for ${startOfDay.toDateString()}`);

    const driverLoads = await DriverLoad.find({
      driverId,
      scheduledDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: ['Draft', 'Assigned', 'InProgress', 'Completed'] }
    })
      .populate('driverId', 'name phone')
      .populate('pickListId', 'pickListNumber vehicleNumber route salesMan expectedCollection totalCollected')
      .populate('manualProducts.productId', 'code name mrp')
      .populate('counterSaleOrders.orderId')
      .sort({ createdAt: -1 });

    console.log(`✅ Found ${driverLoads.length} loads for today`);

    res.json({
      success: true,
      date: startOfDay.toISOString().split('T')[0],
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

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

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
      return res.json({
        success: true,
        driverLoad: null,
        message: 'No active load found for today'
      });
    }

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
      .sort({ createdAt: -1 });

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
        .limit(50);
      parties.push(...retailers.map(r => ({ ...r.toObject(), partyType: 'Retailer' })));
    }
    
    if (!type || type === 'Wholesaler') {
      const wholesalers = await Wholesaler.find(
        search ? { name: { $regex: search, $options: 'i' } } : {}
      )
        .select('name phone address')
        .limit(50);
      parties.push(...wholesalers.map(w => ({ ...w.toObject(), partyType: 'Wholesaler' })));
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
      .sort({ name: 1 });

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
 */
export const createDriverLoad = async (req, res) => {
  try {
    const { driverId, vehicleNumber, route, notes, scheduledDate } = req.body;

    const driver = await Driver.findById(driverId);
    if (!driver) {
      return res.status(404).json({ success: false, message: 'Driver not found' });
    }

    // Parse scheduled date (defaults to today if not provided)
    let schedDate;
    if (scheduledDate) {
      schedDate = new Date(scheduledDate);
    } else {
      schedDate = new Date();
    }
    schedDate.setHours(0, 0, 0, 0);
    
    const schedEndDate = new Date(schedDate);
    schedEndDate.setHours(23, 59, 59, 999);

    // Check if driver already has a load for the scheduled date
    const existingLoad = await DriverLoad.findOne({
      driverId,
      scheduledDate: { $gte: schedDate, $lte: schedEndDate },
      status: { $in: ['Draft', 'Assigned', 'InProgress'] }
    });

    if (existingLoad) {
      return res.status(400).json({ 
        success: false, 
        message: `Driver already has an active load for ${schedDate.toDateString()}`,
        existingLoadId: existingLoad._id
      });
    }

    const driverLoad = new DriverLoad({
      driverId,
      driverName: driver.name,
      driverPhone: driver.phone,
      scheduledDate: schedDate,
      loadDate: new Date(), // When the load was created
      vehicleNumber,
      route,
      notes,
      status: 'Draft',
      createdBy: req.user?._id
    });

    await driverLoad.save();

    console.log(`✅ Created load ${driverLoad.loadNumber} for ${schedDate.toDateString()}`);

    res.status(201).json({
      success: true,
      message: `Driver load created for ${schedDate.toDateString()}`,
      driverLoad
    });
  } catch (error) {
    console.error('Create driver load error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Finalize driver load (mark as assigned and ready)
 */
export const finalizeDriverLoad = async (req, res) => {
  try {
    const { loadId } = req.params;

    const driverLoad = await DriverLoad.findById(loadId);
    if (!driverLoad) {
      return res.status(404).json({ success: false, message: 'Driver load not found' });
    }

    // Validate load has content
    const hasContent = 
      (driverLoad.pickListItems && driverLoad.pickListItems.length > 0) ||
      (driverLoad.manualProducts && driverLoad.manualProducts.length > 0) ||
      (driverLoad.counterSaleOrders && driverLoad.counterSaleOrders.length > 0);

    if (!hasContent) {
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot finalize empty load. Add picklist, products, or counter sales first.' 
      });
    }

    driverLoad.status = 'Assigned';
    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: 'Driver load finalized and ready for delivery',
      driverLoad
    });
  } catch (error) {
    console.error('Finalize driver load error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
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
        { assignedToDriver: { $exists: false } },
        { assignedToDriver: null }
      ]
    })
      .populate('items.productId', 'code name brandFullName')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({
      success: true,
      orders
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
    
    // Filter by scheduledDate
    if (scheduledDate) {
      const targetDate = new Date(scheduledDate);
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      filter.scheduledDate = { $gte: startOfDay, $lte: endOfDay };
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
      filter.$or = [
        { loadNumber: { $regex: search, $options: 'i' } },
        { driverName: { $regex: search, $options: 'i' } },
        { vehicleNumber: { $regex: search, $options: 'i' } }
      ];
    }

    const loads = await DriverLoad.find(filter)
      .populate('driverId', 'name phone')
      .populate('pickListId', 'pickListNumber')
      .sort({ scheduledDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    // Transform loads for frontend
    const transformedLoads = loads.map(load => ({
      _id: load._id,
      loadNumber: load.loadNumber,
      driverId: load.driverId,
      driverName: load.driverName,
      scheduledDate: load.scheduledDate,
      loadDate: load.loadDate,
      status: load.status,
      vehicleNumber: load.vehicleNumber,
      pickListItems: load.pickListItems || [],
      manualProducts: load.manualProducts || [],
      counterSaleOrders: load.counterSaleOrders || [],
      totalValue: (load.pickListTotals?.totalMrpValue || 0) + 
        (load.manualProducts || []).reduce((sum, p) => sum + ((p.mrp || 0) * (p.quantity || 0)), 0) +
        (load.counterSaleOrders || []).reduce((sum, o) => sum + (o.totalAmount || 0), 0)
    }));

    const total = await DriverLoad.countDocuments(filter);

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
    for (const order of orders) {
      // Check if already added
      const alreadyAdded = driverLoad.counterSaleOrders.some(
        o => o.orderId.toString() === order._id.toString()
      );
      if (alreadyAdded) continue;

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

      // Update order
      order.assignedToDriver = driverLoad.driverId;
      order.driverLoadId = driverLoad._id;
      await order.save();
      addedCount++;
    }

    driverLoad.updatedBy = req.user?._id;
    await driverLoad.save();

    res.json({
      success: true,
      message: `${addedCount} counter sale order(s) added to driver load`,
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
