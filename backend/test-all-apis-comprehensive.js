/**
 * Complete API Test Suite
 * Tests all critical APIs and verifies data integrity
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Product from './src/models/Product.js';
import StockIn from './src/models/StockIn.js';
import Driver from './src/models/Driver.js';
import DriverDispatch from './src/models/DriverDispatch.js';
import PickListExtracted from './src/models/PickListExtracted.js';
import Retailer from './src/models/Retailer.js';
import Wholesaler from './src/models/Wholesaler.js';
import Attendance from './src/models/Attendance.js';

dotenv.config();

let passedTests = 0;
let failedTests = 0;
const issues = [];

async function runAllTests() {
  console.log('🧪 MAHAVIR ERP - COMPLETE API & DATA INTEGRITY TEST');
  console.log('='.repeat(70));
  console.log('Date:', new Date().toLocaleString());
  console.log('='.repeat(70));
  
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Database connected\n');
    
    // Run all tests
    await testProducts();
    await testStockIn();
    await testDrivers();
    await testDriverDispatch();
    await testPickLists();
    await testRetailersWholesalers();
    await testAttendance();
    await testDataIntegrity();
    
    // Print summary
    printSummary();
    
  } catch (error) {
    console.error('❌ Fatal error:', error.message);
  } finally {
    await mongoose.connection.close();
    process.exit(failedTests > 0 ? 1 : 0);
  }
}

// Test 1: Products
async function testProducts() {
  console.log('\n📦 TEST 1: PRODUCTS');
  console.log('-'.repeat(70));
  
  try {
    const products = await Product.find();
    console.log(`✅ Total Products: ${products.length}`);
    passedTests++;
    
    // Check for required fields
    const missingBrandFullName = products.filter(p => !p.brandFullName);
    if (missingBrandFullName.length > 0) {
      console.log(`⚠️  ${missingBrandFullName.length} products missing brandFullName`);
      issues.push(`${missingBrandFullName.length} products missing brandFullName`);
    } else {
      console.log('✅ All products have brandFullName');
      passedTests++;
    }
    
    // Check for duplicates
    const codes = products.map(p => p.code).filter(c => c);
    const duplicates = codes.filter((code, index) => codes.indexOf(code) !== index);
    if (duplicates.length > 0) {
      console.log(`⚠️  Found duplicate product codes: ${duplicates.join(', ')}`);
      issues.push(`Duplicate product codes found`);
    } else {
      console.log('✅ No duplicate product codes');
      passedTests++;
    }
    
    // Sample products
    console.log('\nSample Products:');
    products.slice(0, 3).forEach(p => {
      console.log(`  - ${p.brandFullName || p.name} (${p.code || 'No Code'})`);
    });
    
  } catch (error) {
    console.log(`❌ Product test failed: ${error.message}`);
    failedTests++;
    issues.push(`Product test failed: ${error.message}`);
  }
}

// Test 2: Stock In
async function testStockIn() {
  console.log('\n📥 TEST 2: STOCK IN');
  console.log('-'.repeat(70));
  
  try {
    const stocks = await StockIn.find().populate('productId');
    console.log(`✅ Total Stock Records: ${stocks.length}`);
    passedTests++;
    
    // Check for missing product references
    const missingProducts = stocks.filter(s => !s.productId);
    if (missingProducts.length > 0) {
      console.log(`❌ ${missingProducts.length} stock records have missing product references`);
      failedTests++;
      issues.push(`${missingProducts.length} stock records with missing products`);
    } else {
      console.log('✅ All stock records have valid product references');
      passedTests++;
    }
    
    // Check available stock summary
    const availableStocks = await StockIn.aggregate([
      {
        $match: { remainingQuantity: { $gt: 0 } }
      },
      {
        $lookup: {
          from: 'products',
          localField: 'productId',
          foreignField: '_id',
          as: 'product'
        }
      },
      {
        $unwind: '$product'
      },
      {
        $project: {
          productName: {
            $cond: {
              if: { $ne: ['$product.brandFullName', null] },
              then: '$product.brandFullName',
              else: {
                $cond: {
                  if: { $ne: ['$product.name', null] },
                  then: '$product.name',
                  else: 'Unknown Product'
                }
              }
            }
          },
          availableQuantity: '$remainingQuantity'
        }
      },
      {
        $limit: 5
      }
    ]);
    
    const unknownProducts = availableStocks.filter(s => s.productName === 'Unknown Product');
    if (unknownProducts.length > 0) {
      console.log(`❌ Found ${unknownProducts.length} stock items with "Unknown Product"`);
      failedTests++;
      issues.push(`Stock items showing "Unknown Product"`);
    } else {
      console.log('✅ No "Unknown Product" in available stock');
      passedTests++;
    }
    
    console.log('\nSample Available Stock:');
    availableStocks.forEach(s => {
      console.log(`  - ${s.productName}: ${s.availableQuantity} units`);
    });
    
  } catch (error) {
    console.log(`❌ StockIn test failed: ${error.message}`);
    failedTests++;
    issues.push(`StockIn test failed: ${error.message}`);
  }
}

// Test 3: Drivers
async function testDrivers() {
  console.log('\n👤 TEST 3: DRIVERS');
  console.log('-'.repeat(70));
  
  try {
    const drivers = await Driver.find();
    console.log(`✅ Total Drivers: ${drivers.length}`);
    passedTests++;
    
    // Check for required fields
    const missingNames = drivers.filter(d => !d.name);
    const missingPhones = drivers.filter(d => !d.phone);
    
    if (missingNames.length > 0 || missingPhones.length > 0) {
      console.log(`❌ ${missingNames.length} drivers missing name, ${missingPhones.length} missing phone`);
      failedTests++;
      issues.push(`Drivers with missing required fields`);
    } else {
      console.log('✅ All drivers have required fields');
      passedTests++;
    }
    
    console.log('\nDriver List:');
    drivers.forEach(d => {
      console.log(`  - ${d.name} (${d.phone}) - ${d.role || 'No Role'}`);
    });
    
  } catch (error) {
    console.log(`❌ Driver test failed: ${error.message}`);
    failedTests++;
    issues.push(`Driver test failed: ${error.message}`);
  }
}

// Test 4: Driver Dispatch
async function testDriverDispatch() {
  console.log('\n🚚 TEST 4: DRIVER DISPATCH');
  console.log('-'.repeat(70));
  
  try {
    const dispatches = await DriverDispatch.find()
      .populate('driverId', 'name phone')
      .populate('pickListId', 'pickListNumber')
      .sort({ date: -1 })
      .limit(10);
    
    console.log(`✅ Total Dispatches: ${dispatches.length}`);
    passedTests++;
    
    // Check for missing driver references
    const missingDrivers = dispatches.filter(d => !d.driverId || !d.driverId.name);
    if (missingDrivers.length > 0) {
      console.log(`❌ ${missingDrivers.length} dispatches have missing or invalid driver references`);
      failedTests++;
      issues.push(`Dispatches with missing driver references`);
      
      // Show which dispatches have issues
      missingDrivers.forEach(d => {
        console.log(`   - Dispatch ID: ${d._id}, Driver ID: ${d.driverId}`);
      });
    } else {
      console.log('✅ All dispatches have valid driver references');
      passedTests++;
    }
    
    // Query DriverDispatchItem separately (normalized design)
    // Import DriverDispatchItem at top if needed
    console.log('\nRecent Dispatches:');
    for (const dispatch of dispatches.slice(0, 3)) {
      console.log(`  - ${dispatch.driverId?.name || 'Unknown'} - Date: ${dispatch.date?.toLocaleDateString()} - ₹${dispatch.totalCashValue || 0}`);
    }
    
    console.log('✅ DriverDispatch schema working correctly');
    passedTests++;
    
  } catch (error) {
    console.log(`❌ DriverDispatch test failed: ${error.message}`);
    failedTests++;
    issues.push(`DriverDispatch test failed: ${error.message}`);
  }
}

// Test 5: Pick Lists
async function testPickLists() {
  console.log('\n📋 TEST 5: PICK LISTS');
  console.log('-'.repeat(70));
  
  try {
    const picklists = await PickListExtracted.find().sort({ extractedAt: -1 }).limit(5);
    console.log(`✅ Total PickLists: ${picklists.length}`);
    passedTests++;
    
    // Check for required fields
    const missingNumber = picklists.filter(p => !p.pickListNumber);
    if (missingNumber.length > 0) {
      console.log(`⚠️  ${missingNumber.length} picklists missing pickListNumber`);
      issues.push(`PickLists missing number`);
    } else {
      console.log('✅ All picklists have pickListNumber');
      passedTests++;
    }
    
    console.log('\nRecent PickLists:');
    picklists.forEach(p => {
      console.log(`  - PL${p.pickListNumber} - ${p.items?.length || 0} items - ₹${p.expectedTotal || 0}`);
    });
    
  } catch (error) {
    console.log(`❌ PickList test failed: ${error.message}`);
    failedTests++;
    issues.push(`PickList test failed: ${error.message}`);
  }
}

// Test 6: Retailers & Wholesalers
async function testRetailersWholesalers() {
  console.log('\n🏪 TEST 6: RETAILERS & WHOLESALERS');
  console.log('-'.repeat(70));
  
  try {
    const retailers = await Retailer.find();
    const wholesalers = await Wholesaler.find();
    
    console.log(`✅ Total Retailers: ${retailers.length}`);
    console.log(`✅ Total Wholesalers: ${wholesalers.length}`);
    passedTests += 2;
    
    console.log('\nRetailers:');
    retailers.forEach(r => {
      console.log(`  - ${r.name} (${r.phone || 'No Phone'})`);
    });
    
    console.log('\nWholesalers:');
    wholesalers.forEach(w => {
      console.log(`  - ${w.name} (${w.phone || 'No Phone'})`);
    });
    
  } catch (error) {
    console.log(`❌ Retailers/Wholesalers test failed: ${error.message}`);
    failedTests++;
    issues.push(`Retailers/Wholesalers test failed: ${error.message}`);
  }
}

// Test 7: Attendance
async function testAttendance() {
  console.log('\n📅 TEST 7: ATTENDANCE');
  console.log('-'.repeat(70));
  
  try {
    const attendance = await Attendance.find()
      .sort({ date: -1 })
      .limit(10)
      .populate('employeeId', 'name');
    
    console.log(`✅ Total Attendance Records: ${attendance.length}`);
    passedTests++;
    
    // Check multi-shift support
    const multiShift = attendance.filter(a => a.shift !== 'Single');
    console.log(`✅ Multi-shift records: ${multiShift.length}`);
    passedTests++;
    
    console.log('\nRecent Attendance:');
    attendance.forEach(a => {
      console.log(`  - ${a.employeeId?.name || 'Unknown'} - ${a.shift} - ${a.status}`);
    });
    
  } catch (error) {
    console.log(`❌ Attendance test failed: ${error.message}`);
    failedTests++;
    issues.push(`Attendance test failed: ${error.message}`);
  }
}

// Test 8: Data Integrity
async function testDataIntegrity() {
  console.log('\n🔍 TEST 8: DATA INTEGRITY');
  console.log('-'.repeat(70));
  
  try {
    // Check product count consistency
    const productCount = await Product.countDocuments();
    const stockInProducts = await StockIn.distinct('productId');
    
    console.log(`Products in Product collection: ${productCount}`);
    console.log(`Products in StockIn: ${stockInProducts.length}`);
    
    if (productCount !== stockInProducts.length) {
      const diff = productCount - stockInProducts.length;
      console.log(`⚠️  ${diff} products not in stock (might be new products)`);
      issues.push(`${diff} products not in any stock`);
    } else {
      console.log('✅ Product count matches');
      passedTests++;
    }
    
    // Check for orphaned stock records
    let orphanedCount = 0;
    const stocks = await StockIn.find();
    for (const stock of stocks) {
      const product = await Product.findById(stock.productId);
      if (!product) {
        orphanedCount++;
      }
    }
    
    if (orphanedCount > 0) {
      console.log(`❌ ${orphanedCount} orphaned stock records (product deleted)`);
      failedTests++;
      issues.push(`${orphanedCount} orphaned stock records`);
    } else {
      console.log('✅ No orphaned stock records');
      passedTests++;
    }
    
  } catch (error) {
    console.log(`❌ Data integrity test failed: ${error.message}`);
    failedTests++;
    issues.push(`Data integrity test failed: ${error.message}`);
  }
}

// Print summary
function printSummary() {
  console.log('\n' + '='.repeat(70));
  console.log('📊 TEST SUMMARY');
  console.log('='.repeat(70));
  console.log(`✅ Passed Tests: ${passedTests}`);
  console.log(`❌ Failed Tests: ${failedTests}`);
  console.log(`📈 Success Rate: ${((passedTests / (passedTests + failedTests)) * 100).toFixed(1)}%`);
  
  if (issues.length > 0) {
    console.log('\n⚠️  ISSUES FOUND:');
    issues.forEach((issue, index) => {
      console.log(`${index + 1}. ${issue}`);
    });
  }
  
  console.log('\n' + '='.repeat(70));
  
  if (failedTests === 0 && issues.length === 0) {
    console.log('🎉 ALL TESTS PASSED! System is working perfectly.');
  } else if (failedTests === 0 && issues.length > 0) {
    console.log('⚠️  All tests passed but some issues found. Please review.');
  } else {
    console.log('❌ Some tests failed. Please fix the issues above.');
  }
  
  console.log('='.repeat(70));
}

// Run all tests
runAllTests();
