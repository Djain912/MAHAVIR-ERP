/**
 * Comprehensive API Test Script
 * Tests ALL API endpoints and reports issues
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Colors for console output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

const results = {
  passed: [],
  failed: [],
  warnings: []
};

async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log(`${colors.green}✓ Connected to database${colors.reset}\n`);
    return true;
  } catch (error) {
    console.log(`${colors.red}✗ Database connection failed: ${error.message}${colors.reset}\n`);
    return false;
  }
}

async function testProductSchema() {
  console.log(`${colors.blue}═══ TESTING PRODUCT SCHEMA ═══${colors.reset}`);
  
  try {
    const { default: Product } = await import('./src/models/Product.js');
    
    // Get a sample product
    const product = await Product.findOne();
    
    if (!product) {
      results.warnings.push('No products found in database');
      console.log(`${colors.yellow}⚠ No products in database${colors.reset}`);
      return;
    }
    
    console.log(`${colors.green}✓ Product found${colors.reset}`);
    console.log('  Fields present:', Object.keys(product.toObject()).join(', '));
    
    // Check critical fields
    const requiredFields = ['brandFullName', 'ml', 'type', 'brand', 'code'];
    const missingFields = requiredFields.filter(field => !product[field]);
    
    if (missingFields.length > 0) {
      results.warnings.push(`Product missing fields: ${missingFields.join(', ')}`);
      console.log(`${colors.yellow}⚠ Missing fields: ${missingFields.join(', ')}${colors.reset}`);
    } else {
      results.passed.push('Product schema complete');
      console.log(`${colors.green}✓ All required fields present${colors.reset}`);
    }
    
    // Display sample data
    console.log('\n  Sample Product:');
    console.log(`    Brand Full Name: ${product.brandFullName || 'NULL'}`);
    console.log(`    ML: ${product.ml || 'NULL'}`);
    console.log(`    Type: ${product.type || 'NULL'}`);
    console.log(`    Brand: ${product.brand || 'NULL'}`);
    console.log(`    Code: ${product.code || 'NULL'}`);
    
  } catch (error) {
    results.failed.push(`Product schema test: ${error.message}`);
    console.log(`${colors.red}✗ Error: ${error.message}${colors.reset}`);
  }
  
  console.log('');
}

async function testStockPopulation() {
  console.log(`${colors.blue}═══ TESTING STOCK POPULATION ═══${colors.reset}`);
  
  try {
    const { default: StockIn } = await import('./src/models/StockIn.js');
    
    // Test with populate
    const stock = await StockIn.findOne()
      .populate('productId')
      .lean();
    
    if (!stock) {
      results.warnings.push('No stock records found');
      console.log(`${colors.yellow}⚠ No stock records in database${colors.reset}`);
      return;
    }
    
    console.log(`${colors.green}✓ Stock record found${colors.reset}`);
    
    // Check if product populated correctly
    if (!stock.productId) {
      results.failed.push('Product not populated in stock record');
      console.log(`${colors.red}✗ Product reference missing or invalid${colors.reset}`);
    } else {
      console.log(`${colors.green}✓ Product populated successfully${colors.reset}`);
      console.log('\n  Product Data:');
      console.log(`    ID: ${stock.productId._id}`);
      console.log(`    Brand Full Name: ${stock.productId.brandFullName || 'NULL'}`);
      console.log(`    Name field: ${stock.productId.name || 'NULL'}`);
      console.log(`    Category field: ${stock.productId.category || 'NULL (DOESN\'T EXIST!)'}`);
      console.log(`    ML: ${stock.productId.ml || 'NULL'}`);
      console.log(`    Type: ${stock.productId.type || 'NULL'}`);
      
      // Check if 'category' field exists
      if (stock.productId.category === undefined) {
        results.warnings.push('Product model has no "category" field - using "type" instead');
        console.log(`\n${colors.yellow}⚠ WARNING: Product.category doesn't exist!${colors.reset}`);
        console.log(`  ${colors.yellow}  Should use Product.type or Product.brand instead${colors.reset}`);
      }
      
      results.passed.push('Stock population working');
    }
    
  } catch (error) {
    results.failed.push(`Stock population test: ${error.message}`);
    console.log(`${colors.red}✗ Error: ${error.message}${colors.reset}`);
  }
  
  console.log('');
}

async function testDriverPopulation() {
  console.log(`${colors.blue}═══ TESTING DRIVER POPULATION ═══${colors.reset}`);
  
  try {
    const { default: DriverDispatch } = await import('./src/models/DriverDispatch.js');
    const { default: Driver } = await import('./src/models/Driver.js');
    
    // First check if drivers exist
    const driverCount = await Driver.countDocuments();
    console.log(`  Total Drivers in DB: ${driverCount}`);
    
    if (driverCount === 0) {
      results.warnings.push('No drivers found in database');
      console.log(`${colors.yellow}⚠ No drivers in database${colors.reset}`);
      return;
    }
    
    // Check driver fields
    const sampleDriver = await Driver.findOne().lean();
    console.log(`\n  Sample Driver:`);
    console.log(`    ID: ${sampleDriver._id}`);
    console.log(`    Name: ${sampleDriver.name || 'NULL'}`);
    console.log(`    Phone: ${sampleDriver.phone || 'NULL'}`);
    console.log(`    Role: ${sampleDriver.role || 'NULL'}`);
    
    // Test dispatch population
    const dispatchCount = await DriverDispatch.countDocuments();
    console.log(`\n  Total Dispatches in DB: ${dispatchCount}`);
    
    if (dispatchCount === 0) {
      results.warnings.push('No driver dispatches found');
      console.log(`${colors.yellow}⚠ No dispatches in database${colors.reset}`);
      return;
    }
    
    const dispatch = await DriverDispatch.findOne()
      .populate('driverId', 'name phone role')
      .lean();
    
    console.log(`\n  Sample Dispatch:`);
    console.log(`    ID: ${dispatch._id}`);
    console.log(`    Driver ID Field: ${dispatch.driverId?._id || 'NULL'}`);
    console.log(`    Driver Name: ${dispatch.driverId?.name || 'NULL (NOT POPULATED!)'}`);
    
    if (!dispatch.driverId || !dispatch.driverId.name) {
      results.failed.push('Driver not populating in dispatch records');
      console.log(`${colors.red}✗ Driver not populated correctly!${colors.reset}`);
      
      // Check if driverId is valid ObjectId
      if (typeof dispatch.driverId === 'string') {
        const driverExists = await Driver.findById(dispatch.driverId);
        if (!driverExists) {
          console.log(`${colors.red}  Driver ID ${dispatch.driverId} doesn't exist!${colors.reset}`);
        }
      }
    } else {
      results.passed.push('Driver population working');
      console.log(`${colors.green}✓ Driver populated successfully${colors.reset}`);
    }
    
  } catch (error) {
    results.failed.push(`Driver population test: ${error.message}`);
    console.log(`${colors.red}✗ Error: ${error.message}${colors.reset}`);
  }
  
  console.log('');
}

async function testDataIntegrity() {
  console.log(`${colors.blue}═══ TESTING DATA INTEGRITY ═══${colors.reset}`);
  
  try {
    const { default: Product } = await import('./src/models/Product.js');
    const { default: StockIn } = await import('./src/models/StockIn.js');
    
    // Check product count
    const productCount = await Product.countDocuments();
    console.log(`  Total Products: ${productCount}`);
    
    // Check for duplicate product codes
    const duplicates = await Product.aggregate([
      { $group: { _id: '$code', count: { $sum: 1 }, ids: { $push: '$_id' } } },
      { $match: { count: { $gt: 1 } } }
    ]);
    
    if (duplicates.length > 0) {
      results.warnings.push(`Found ${duplicates.length} duplicate product codes`);
      console.log(`${colors.yellow}⚠ Duplicate product codes found: ${duplicates.length}${colors.reset}`);
      duplicates.forEach(dup => {
        console.log(`    Code: ${dup._id}, Count: ${dup.count}`);
      });
    } else {
      results.passed.push('No duplicate products');
      console.log(`${colors.green}✓ No duplicate product codes${colors.reset}`);
    }
    
    // Check orphaned stock records
    const stockRecords = await StockIn.find().limit(100);
    let orphaned = 0;
    
    for (const stock of stockRecords) {
      const productExists = await Product.findById(stock.productId);
      if (!productExists) {
        orphaned++;
      }
    }
    
    if (orphaned > 0) {
      results.warnings.push(`Found ${orphaned} orphaned stock records`);
      console.log(`${colors.yellow}⚠ Orphaned stock records: ${orphaned}${colors.reset}`);
    } else {
      results.passed.push('No orphaned stock records');
      console.log(`${colors.green}✓ No orphaned stock records${colors.reset}`);
    }
    
  } catch (error) {
    results.failed.push(`Data integrity test: ${error.message}`);
    console.log(`${colors.red}✗ Error: ${error.message}${colors.reset}`);
  }
  
  console.log('');
}

async function testRGBTracking() {
  console.log(`${colors.blue}═══ TESTING RGB TRACKING ═══${colors.reset}`);
  
  try {
    const { default: PickListExtracted } = await import('./src/models/PickListExtracted.js');
    const { default: RGBTracking } = await import('./src/models/RGBTracking.js');
    
    const pickListCount = await PickListExtracted.countDocuments();
    const rgbCount = await RGBTracking.countDocuments();
    
    console.log(`  Pick Lists Extracted: ${pickListCount}`);
    console.log(`  RGB Tracking Records: ${rgbCount}`);
    
    if (pickListCount > 0) {
      const pickList = await PickListExtracted.findOne().lean();
      console.log(`\n  Sample Pick List:`);
      console.log(`    Pick List ID: ${pickList.pickListId || 'NULL'}`);
      console.log(`    RGB Crates Loaded: ${pickList.rgbCratesLoaded || 'NULL'}`);
      console.log(`    Items Count: ${pickList.items?.length || 0}`);
      
      if (!pickList.rgbCratesLoaded) {
        results.warnings.push('Pick lists missing RGB crates loaded field');
        console.log(`${colors.yellow}⚠ RGB crates loaded not set${colors.reset}`);
      } else {
        results.passed.push('RGB crates loaded field present');
        console.log(`${colors.green}✓ RGB crates loaded field present${colors.reset}`);
      }
    }
    
    if (rgbCount > 0) {
      const rgb = await RGBTracking.findOne().lean();
      console.log(`\n  Sample RGB Tracking:`);
      console.log(`    Crates Loaded: ${rgb.cratesLoaded || 'NULL'}`);
      console.log(`    Crates Returned Full: ${rgb.cratesReturnedFull || 'NULL'}`);
      console.log(`    Empty Bottles Returned: ${rgb.emptyBottlesReturned || 'NULL'}`);
      console.log(`    Status: ${rgb.status || 'NULL'}`);
      
      results.passed.push('RGB tracking records exist');
      console.log(`${colors.green}✓ RGB tracking functional${colors.reset}`);
    } else {
      results.warnings.push('No RGB tracking records found');
      console.log(`${colors.yellow}⚠ No RGB tracking records yet${colors.reset}`);
    }
    
  } catch (error) {
    results.failed.push(`RGB tracking test: ${error.message}`);
    console.log(`${colors.red}✗ Error: ${error.message}${colors.reset}`);
  }
  
  console.log('');
}

async function printSummary() {
  console.log(`${colors.blue}═════════════════════════════════════${colors.reset}`);
  console.log(`${colors.blue}         TEST RESULTS SUMMARY        ${colors.reset}`);
  console.log(`${colors.blue}═════════════════════════════════════${colors.reset}\n`);
  
  const total = results.passed.length + results.failed.length + results.warnings.length;
  const successRate = total > 0 ? ((results.passed.length / total) * 100).toFixed(1) : 0;
  
  console.log(`Total Tests: ${total}`);
  console.log(`${colors.green}Passed: ${results.passed.length} ✓${colors.reset}`);
  console.log(`${colors.yellow}Warnings: ${results.warnings.length} ⚠${colors.reset}`);
  console.log(`${colors.red}Failed: ${results.failed.length} ✗${colors.reset}`);
  console.log(`Success Rate: ${successRate}%\n`);
  
  if (results.passed.length > 0) {
    console.log(`${colors.green}✓ PASSED:${colors.reset}`);
    results.passed.forEach(test => console.log(`  - ${test}`));
    console.log('');
  }
  
  if (results.warnings.length > 0) {
    console.log(`${colors.yellow}⚠ WARNINGS:${colors.reset}`);
    results.warnings.forEach(test => console.log(`  - ${test}`));
    console.log('');
  }
  
  if (results.failed.length > 0) {
    console.log(`${colors.red}✗ FAILED:${colors.reset}`);
    results.failed.forEach(test => console.log(`  - ${test}`));
    console.log('');
  }
  
  // Recommendations
  console.log(`${colors.blue}═══ RECOMMENDATIONS ═══${colors.reset}\n`);
  
  if (results.warnings.some(w => w.includes('category'))) {
    console.log(`${colors.yellow}1. Fix stockService.js populate query:${colors.reset}`);
    console.log(`   Change: .populate('productId', 'name size pricePerUnit category brandFullName')`);
    console.log(`   To:     .populate('productId', 'brandFullName ml type brand code')\n`);
  }
  
  if (results.failed.some(f => f.includes('Driver not populating'))) {
    console.log(`${colors.yellow}2. Fix driver dispatch population:${colors.reset}`);
    console.log(`   Check if driverId field type matches Driver model _id\n`);
  }
  
  if (results.warnings.some(w => w.includes('duplicate'))) {
    console.log(`${colors.yellow}3. Clean up duplicate products:${colors.reset}`);
    console.log(`   Run: node backend/scripts/cleanup-database.js\n`);
  }
  
  console.log(`${colors.blue}═════════════════════════════════════${colors.reset}\n`);
}

async function runAllTests() {
  console.log(`\n${colors.blue}╔═══════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.blue}║  MAHAVIR ERP - COMPREHENSIVE TEST   ║${colors.reset}`);
  console.log(`${colors.blue}╚═══════════════════════════════════════╝${colors.reset}\n`);
  
  const connected = await connectDB();
  if (!connected) {
    console.log('Cannot proceed without database connection');
    process.exit(1);
  }
  
  await testProductSchema();
  await testStockPopulation();
  await testDriverPopulation();
  await testDataIntegrity();
  await testRGBTracking();
  
  await printSummary();
  
  mongoose.disconnect();
  process.exit(0);
}

runAllTests().catch(error => {
  console.log(`${colors.red}Fatal Error: ${error.message}${colors.reset}`);
  process.exit(1);
});
