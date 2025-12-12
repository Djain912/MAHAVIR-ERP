/**
 * COMPREHENSIVE PROJECT AUDIT SCRIPT
 * Mahavir ERP - Bug Detection & Testing Suite
 * Run this script to identify potential issues in the codebase
 * 
 * Usage: node comprehensive-audit.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// ========== BUG CATEGORIES ==========
const AUDIT_RESULTS = {
  critical: [],
  high: [],
  medium: [],
  low: [],
  suggestions: []
};

// ========== HELPER FUNCTIONS ==========
const log = (level, category, message, details = null) => {
  const entry = {
    timestamp: new Date().toISOString(),
    category,
    message,
    details
  };
  AUDIT_RESULTS[level].push(entry);
  const icon = { critical: '🔴', high: '🟠', medium: '🟡', low: '🟢', suggestions: '💡' }[level];
  console.log(`${icon} [${level.toUpperCase()}] ${category}: ${message}`);
  if (details) console.log(`   Details: ${JSON.stringify(details)}`);
};

// ========== DATABASE CONNECTION ==========
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp');
    console.log(`\n✅ MongoDB Connected: ${conn.connection.host}\n`);
    return true;
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    return false;
  }
};

// ========== AUDIT FUNCTIONS ==========

// 1. Check for Orphaned Records
const checkOrphanedRecords = async () => {
  console.log('\n📋 Checking for Orphaned Records...\n');
  
  try {
    // Import models dynamically
    const CashCollection = (await import('./src/models/CashCollection.js')).default;
    const DriverLoad = (await import('./src/models/DriverLoad.js')).default;
    const Driver = (await import('./src/models/Driver.js')).default;
    const CounterSaleOrder = (await import('./src/models/CounterSaleOrder.js')).default;
    
    // Check for CashCollections with non-existent drivers
    const cashCollections = await CashCollection.find({}).select('driverId');
    const driverIds = [...new Set(cashCollections.map(c => c.driverId?.toString()).filter(Boolean))];
    
    for (const driverId of driverIds) {
      const driver = await Driver.findById(driverId);
      if (!driver) {
        log('high', 'Orphaned Records', `CashCollection references non-existent driver`, { driverId });
      }
    }
    
    // Check for DriverLoads with non-existent drivers
    const driverLoads = await DriverLoad.find({}).select('driverId');
    const loadDriverIds = [...new Set(driverLoads.map(l => l.driverId?.toString()).filter(Boolean))];
    
    for (const driverId of loadDriverIds) {
      const driver = await Driver.findById(driverId);
      if (!driver) {
        log('high', 'Orphaned Records', `DriverLoad references non-existent driver`, { driverId });
      }
    }
    
    // Check for Counter Sale Orders assigned to non-existent drivers
    const counterSales = await CounterSaleOrder.find({ assignedDriver: { $exists: true, $ne: null } })
      .select('assignedDriver orderNumber');
    
    for (const order of counterSales) {
      if (order.assignedDriver) {
        const driver = await Driver.findById(order.assignedDriver);
        if (!driver) {
          log('high', 'Orphaned Records', `CounterSaleOrder assigned to non-existent driver`, { 
            orderNumber: order.orderNumber, 
            driverId: order.assignedDriver 
          });
        }
      }
    }
    
    console.log('   ✅ Orphaned records check complete\n');
  } catch (error) {
    log('critical', 'Orphaned Records', `Check failed: ${error.message}`);
  }
};

// 2. Check for Data Integrity Issues
const checkDataIntegrity = async () => {
  console.log('\n📋 Checking Data Integrity...\n');
  
  try {
    const CashCollection = (await import('./src/models/CashCollection.js')).default;
    const DriverLoad = (await import('./src/models/DriverLoad.js')).default;
    const CounterSaleOrder = (await import('./src/models/CounterSaleOrder.js')).default;
    
    // Check for negative amounts in CashCollections
    const negativeAmounts = await CashCollection.find({
      $or: [
        { 'grandTotals.totalExpected': { $lt: 0 } },
        { 'grandTotals.totalCollected': { $lt: 0 } },
        { 'grandTotals.totalCash': { $lt: 0 } }
      ]
    }).countDocuments();
    
    if (negativeAmounts > 0) {
      log('high', 'Data Integrity', `Found ${negativeAmounts} CashCollections with negative amounts`);
    }
    
    // Check for Counter Sale Orders with zero/negative total
    const invalidOrders = await CounterSaleOrder.find({
      status: { $in: ['Approved', 'Completed'] },
      totalAmount: { $lte: 0 }
    }).select('orderNumber totalAmount status');
    
    if (invalidOrders.length > 0) {
      log('medium', 'Data Integrity', `Found ${invalidOrders.length} approved orders with zero/negative total`, {
        orders: invalidOrders.map(o => o.orderNumber)
      });
    }
    
    // Check for DriverLoads with mismatched totals
    const driverLoads = await DriverLoad.find({}).limit(100);
    for (const load of driverLoads) {
      const calculatedPicklistTotal = (load.pickListItems || []).reduce(
        (sum, item) => sum + (item.sellQty || 0) * (item.mrp || 0), 0
      );
      
      const storedTotal = load.pickListTotals?.totalMrpValue || 0;
      
      if (Math.abs(calculatedPicklistTotal - storedTotal) > 1) {
        log('medium', 'Data Integrity', `DriverLoad picklist total mismatch`, {
          loadNumber: load.loadNumber,
          calculated: calculatedPicklistTotal,
          stored: storedTotal,
          difference: calculatedPicklistTotal - storedTotal
        });
      }
    }
    
    console.log('   ✅ Data integrity check complete\n');
  } catch (error) {
    log('critical', 'Data Integrity', `Check failed: ${error.message}`);
  }
};

// 3. Check for Duplicate Records
const checkDuplicates = async () => {
  console.log('\n📋 Checking for Duplicate Records...\n');
  
  try {
    const Driver = (await import('./src/models/Driver.js')).default;
    const Retailer = (await import('./src/models/Retailer.js')).default;
    const Product = (await import('./src/models/Product.js')).default;
    
    // Check for duplicate phone numbers in Drivers
    const duplicatePhones = await Driver.aggregate([
      { $group: { _id: '$phone', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]);
    
    if (duplicatePhones.length > 0) {
      log('high', 'Duplicates', `Found ${duplicatePhones.length} duplicate phone numbers in Drivers`, {
        phones: duplicatePhones.map(d => d._id)
      });
    }
    
    // Check for duplicate retailer codes
    const duplicateRetailers = await Retailer.aggregate([
      { $match: { retailerCode: { $exists: true, $ne: null } } },
      { $group: { _id: '$retailerCode', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]);
    
    if (duplicateRetailers.length > 0) {
      log('medium', 'Duplicates', `Found ${duplicateRetailers.length} duplicate retailer codes`, {
        codes: duplicateRetailers.map(r => r._id)
      });
    }
    
    // Check for duplicate product codes
    const duplicateProducts = await Product.aggregate([
      { $match: { code: { $exists: true, $ne: null } } },
      { $group: { _id: '$code', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]);
    
    if (duplicateProducts.length > 0) {
      log('high', 'Duplicates', `Found ${duplicateProducts.length} duplicate product codes`, {
        codes: duplicateProducts.map(p => p._id).slice(0, 10) // First 10
      });
    }
    
    console.log('   ✅ Duplicate records check complete\n');
  } catch (error) {
    log('critical', 'Duplicates', `Check failed: ${error.message}`);
  }
};

// 4. Check for Missing Required Fields
const checkMissingFields = async () => {
  console.log('\n📋 Checking for Missing Required Fields...\n');
  
  try {
    const Driver = (await import('./src/models/Driver.js')).default;
    const Product = (await import('./src/models/Product.js')).default;
    const CounterSaleOrder = (await import('./src/models/CounterSaleOrder.js')).default;
    
    // Drivers without phone
    const driversNoPhone = await Driver.countDocuments({ 
      $or: [{ phone: { $exists: false } }, { phone: null }, { phone: '' }] 
    });
    if (driversNoPhone > 0) {
      log('high', 'Missing Fields', `${driversNoPhone} drivers without phone number`);
    }
    
    // Products without MRP
    const productsNoMrp = await Product.countDocuments({
      active: true,
      $or: [{ mrp: { $exists: false } }, { mrp: null }, { mrp: 0 }]
    });
    if (productsNoMrp > 0) {
      log('medium', 'Missing Fields', `${productsNoMrp} active products without MRP`);
    }
    
    // Counter Sale Orders without items
    const ordersNoItems = await CounterSaleOrder.countDocuments({
      status: { $ne: 'Cancelled' },
      $or: [{ items: { $exists: false } }, { items: { $size: 0 } }]
    });
    if (ordersNoItems > 0) {
      log('high', 'Missing Fields', `${ordersNoItems} non-cancelled orders without items`);
    }
    
    console.log('   ✅ Missing fields check complete\n');
  } catch (error) {
    log('critical', 'Missing Fields', `Check failed: ${error.message}`);
  }
};

// 5. Check for Stale/Stuck Records
const checkStaleRecords = async () => {
  console.log('\n📋 Checking for Stale/Stuck Records...\n');
  
  try {
    const DriverLoad = (await import('./src/models/DriverLoad.js')).default;
    const CounterSaleOrder = (await import('./src/models/CounterSaleOrder.js')).default;
    const CashCollection = (await import('./src/models/CashCollection.js')).default;
    
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
    
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    
    // DriverLoads stuck in 'InProgress' for more than 3 days
    const stuckLoads = await DriverLoad.countDocuments({
      status: 'InProgress',
      loadDate: { $lt: threeDaysAgo }
    });
    if (stuckLoads > 0) {
      log('medium', 'Stale Records', `${stuckLoads} DriverLoads stuck in InProgress for 3+ days`);
    }
    
    // Counter Sale Orders pending for more than a week
    const oldPendingOrders = await CounterSaleOrder.countDocuments({
      status: 'Pending',
      createdAt: { $lt: oneWeekAgo }
    });
    if (oldPendingOrders > 0) {
      log('low', 'Stale Records', `${oldPendingOrders} Counter Sale Orders pending for 7+ days`);
    }
    
    // CashCollections pending segregation for more than 3 days
    const pendingSegregation = await CashCollection.countDocuments({
      segregationStatus: 'Pending',
      collectionDate: { $lt: threeDaysAgo }
    });
    if (pendingSegregation > 0) {
      log('medium', 'Stale Records', `${pendingSegregation} CashCollections pending segregation for 3+ days`);
    }
    
    console.log('   ✅ Stale records check complete\n');
  } catch (error) {
    log('critical', 'Stale Records', `Check failed: ${error.message}`);
  }
};

// 6. Check Stock Consistency
const checkStockConsistency = async () => {
  console.log('\n📋 Checking Stock Consistency...\n');
  
  try {
    const StockIn = (await import('./src/models/StockIn.js')).default;
    
    // Check for negative stock
    const negativeStock = await StockIn.countDocuments({
      currentQuantity: { $lt: 0 }
    });
    if (negativeStock > 0) {
      log('critical', 'Stock Consistency', `${negativeStock} stock entries have negative quantity`);
    }
    
    // Check for stock with currentQuantity > originalQuantity
    const overStock = await StockIn.find({
      $expr: { $gt: ['$currentQuantity', '$originalQuantity'] }
    }).select('productId currentQuantity originalQuantity batchNumber');
    
    if (overStock.length > 0) {
      log('high', 'Stock Consistency', `${overStock.length} stock entries have current > original quantity`, {
        samples: overStock.slice(0, 5).map(s => ({
          batch: s.batchNumber,
          current: s.currentQuantity,
          original: s.originalQuantity
        }))
      });
    }
    
    console.log('   ✅ Stock consistency check complete\n');
  } catch (error) {
    log('critical', 'Stock Consistency', `Check failed: ${error.message}`);
  }
};

// 7. Check for Common Code Issues
const checkCodeIssues = () => {
  console.log('\n📋 Documenting Known Code Issues...\n');
  
  // These are static checks based on code review
  
  log('suggestions', 'Code Quality', 'Consider adding input sanitization for phone number fields');
  log('suggestions', 'Code Quality', 'Add rate limiting to API endpoints to prevent abuse');
  log('suggestions', 'Code Quality', 'Consider adding database transaction support for multi-document updates');
  log('suggestions', 'Code Quality', 'Add comprehensive validation middleware for all API inputs');
  log('suggestions', 'Security', 'Ensure JWT tokens have appropriate expiration times');
  log('suggestions', 'Performance', 'Add database indexes for frequently queried fields like collectionDate, status');
  log('suggestions', 'UX', 'Consider adding loading states for all async operations in frontend');
  
  console.log('   ✅ Code issues documented\n');
};

// 8. API Endpoint Testing
const testAPIEndpoints = async () => {
  console.log('\n📋 Testing Critical API Endpoints...\n');
  
  // This would require the server to be running
  // For now, document the endpoints that should be tested
  
  const criticalEndpoints = [
    { method: 'POST', path: '/api/auth/login', description: 'Driver authentication' },
    { method: 'GET', path: '/api/driver-loads/my-load', description: 'Get driver\'s current load' },
    { method: 'POST', path: '/api/cash-collections', description: 'Submit cash collection' },
    { method: 'GET', path: '/api/cash-collections/credit-report/:driverId', description: 'Get driver credit report' },
    { method: 'POST', path: '/api/counter-sale/orders', description: 'Create counter sale order' },
    { method: 'PUT', path: '/api/counter-sale/admin/orders/:id/approve', description: 'Approve order' },
    { method: 'POST', path: '/api/driver-loads/:loadId/counter-sales', description: 'Add counter sales to load' },
  ];
  
  log('suggestions', 'API Testing', `${criticalEndpoints.length} critical endpoints should be regularly tested`, {
    endpoints: criticalEndpoints.map(e => `${e.method} ${e.path}`)
  });
  
  console.log('   ✅ API endpoint documentation complete\n');
};

// ========== MAIN EXECUTION ==========
const runAudit = async () => {
  console.log('═'.repeat(60));
  console.log('   MAHAVIR ERP - COMPREHENSIVE PROJECT AUDIT');
  console.log('   Generated: ' + new Date().toISOString());
  console.log('═'.repeat(60));
  
  const connected = await connectDB();
  if (!connected) {
    console.log('\n❌ Cannot proceed without database connection\n');
    process.exit(1);
  }
  
  // Run all checks
  await checkOrphanedRecords();
  await checkDataIntegrity();
  await checkDuplicates();
  await checkMissingFields();
  await checkStaleRecords();
  await checkStockConsistency();
  checkCodeIssues();
  await testAPIEndpoints();
  
  // Summary
  console.log('\n' + '═'.repeat(60));
  console.log('   AUDIT SUMMARY');
  console.log('═'.repeat(60));
  console.log(`\n🔴 CRITICAL Issues: ${AUDIT_RESULTS.critical.length}`);
  console.log(`🟠 HIGH Priority: ${AUDIT_RESULTS.high.length}`);
  console.log(`🟡 MEDIUM Priority: ${AUDIT_RESULTS.medium.length}`);
  console.log(`🟢 LOW Priority: ${AUDIT_RESULTS.low.length}`);
  console.log(`💡 Suggestions: ${AUDIT_RESULTS.suggestions.length}`);
  
  const totalIssues = AUDIT_RESULTS.critical.length + AUDIT_RESULTS.high.length + 
                      AUDIT_RESULTS.medium.length + AUDIT_RESULTS.low.length;
  
  console.log(`\n📊 Total Issues Found: ${totalIssues}`);
  
  if (AUDIT_RESULTS.critical.length > 0) {
    console.log('\n⚠️  CRITICAL ISSUES REQUIRE IMMEDIATE ATTENTION!');
    AUDIT_RESULTS.critical.forEach((issue, i) => {
      console.log(`   ${i + 1}. ${issue.category}: ${issue.message}`);
    });
  }
  
  console.log('\n' + '═'.repeat(60));
  
  // Close database connection
  await mongoose.connection.close();
  console.log('\n✅ Audit complete. Database connection closed.\n');
};

// Run the audit
runAudit().catch(error => {
  console.error('Audit failed:', error);
  process.exit(1);
});
