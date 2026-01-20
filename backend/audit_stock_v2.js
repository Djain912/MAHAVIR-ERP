/**
 * Stock Audit Script v2
 * Properly verifies ALL stock calculations with aggregation
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// Helper functions (same as stockService.js)
function extractPackSize(packSizeStr) {
  if (!packSizeStr) return 1;
  if (typeof packSizeStr === 'number') return packSizeStr;
  const match = String(packSizeStr).match(/\d+/);
  return match ? parseInt(match[0]) : 1;
}

function boxesPiecesToTotalPieces(value, packSize) {
  const val = parseFloat(value) || 0;
  if (val <= 0) return 0;
  const boxes = Math.floor(val);
  const pieces = Math.round((val - boxes) * 100);
  return (boxes * packSize) + pieces;
}

function totalPiecesToBoxesPieces(totalPieces, packSize) {
  if (!totalPieces || totalPieces < 0) return 0;
  const boxes = Math.floor(totalPieces / packSize);
  const pieces = totalPieces % packSize;
  return parseFloat((boxes + pieces / 100).toFixed(2));
}

function addBoxesPieces(value1, value2, packSize) {
  const total1 = boxesPiecesToTotalPieces(value1, packSize);
  const total2 = boxesPiecesToTotalPieces(value2, packSize);
  return totalPiecesToBoxesPieces(total1 + total2, packSize);
}

async function runAudit() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  
  console.log('\n' + '='.repeat(70));
  console.log('COMPREHENSIVE STOCK AUDIT v2');
  console.log('='.repeat(70));
  
  // Get driver load
  const load = await db.collection('driverloads').findOne({ 
    _id: new mongoose.Types.ObjectId('696f7f74f82ce00ccc06a9cf') 
  });
  
  console.log('\nDriver Load:', load.loadNumber);
  console.log('Status:', load.status);
  console.log('Picklist Items:', load.pickListItems?.length);
  
  // Get counter sales
  const csOrders = await db.collection('countersaleorders').find({ 
    driverLoadId: new mongoose.Types.ObjectId('696f7f74f82ce00ccc06a9cf') 
  }).toArray();
  
  console.log('Counter Sales:', csOrders.length);
  
  // Get cash collection for bill cancel items
  const collection = await db.collection('cashcollections').findOne({ 
    _id: new mongoose.Types.ObjectId('696f809ff82ce00ccc06acc4') 
  });
  
  const allBillCancelItems = [
    ...(collection?.picklistCollection?.billCancelItems || []),
    ...(collection?.counterSalesCollection?.billCancelItems || [])
  ];
  console.log('Bill Cancel Items:', allBillCancelItems.length);
  
  // ═══════════════════════════════════════════════════════════════════════
  // STEP 1: Build aggregated deduction map
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('STEP 1: AGGREGATE ALL DEDUCTIONS BY PRODUCT');
  console.log('─'.repeat(70));
  
  // Map: productId -> { code, name, packSize, picklistTotal, counterSaleTotal }
  const productDeductions = new Map();
  let notFoundCodes = [];
  
  // Collect picklist deductions
  console.log('\nProcessing Picklist Items...');
  for (const item of load.pickListItems) {
    // Try exact match first, then regex for /xxxP suffix
    let product = await db.collection('products').findOne({ code: item.itemCode });
    if (!product) {
      product = await db.collection('products').findOne({ 
        code: { $regex: new RegExp('^' + item.itemCode + '/') } 
      });
    }
    
    if (!product) {
      notFoundCodes.push(item.itemCode);
      continue;
    }
    
    const productId = product._id.toString();
    const packSize = extractPackSize(product.packSize);
    
    if (productDeductions.has(productId)) {
      // Aggregate - same product appears multiple times
      const existing = productDeductions.get(productId);
      existing.picklistTotal = addBoxesPieces(existing.picklistTotal, item.sellQty || 0, packSize);
      existing.picklistCount++;
    } else {
      productDeductions.set(productId, {
        code: item.itemCode,
        name: product.brandFullName,
        packSize,
        packSizeStr: product.packSize,
        picklistTotal: item.sellQty || 0,
        counterSaleTotal: 0,
        picklistCount: 1,
        counterSaleCount: 0
      });
    }
  }
  
  // Collect counter sales deductions
  console.log('Processing Counter Sales...');
  for (const order of csOrders) {
    for (const item of order.items || []) {
      const productId = item.productId.toString();
      const product = await db.collection('products').findOne({ 
        _id: new mongoose.Types.ObjectId(item.productId) 
      });
      
      if (!product) continue;
      
      const packSize = extractPackSize(product.packSize);
      
      if (productDeductions.has(productId)) {
        const existing = productDeductions.get(productId);
        existing.counterSaleTotal = addBoxesPieces(existing.counterSaleTotal, item.quantity || 0, packSize);
        existing.counterSaleCount++;
      } else {
        productDeductions.set(productId, {
          code: item.productCode,
          name: product.brandFullName,
          packSize,
          packSizeStr: product.packSize,
          picklistTotal: 0,
          counterSaleTotal: item.quantity || 0,
          picklistCount: 0,
          counterSaleCount: 1
        });
      }
    }
  }
  
  console.log(`\n📊 Unique products with deductions: ${productDeductions.size}`);
  console.log(`📋 Products not found: ${notFoundCodes.length}`);
  if (notFoundCodes.length > 0) {
    console.log('   Missing codes:', notFoundCodes.join(', '));
  }
  
  // Add bill cancel items to the map (these are ADDED back to stock)
  console.log('\nProcessing Bill Cancel Items...');
  for (const item of allBillCancelItems) {
    if (!item.productId) continue;
    
    const productId = item.productId.toString();
    const product = await db.collection('products').findOne({ 
      _id: new mongoose.Types.ObjectId(item.productId) 
    });
    
    if (!product) continue;
    
    const packSize = extractPackSize(product.packSize);
    
    if (productDeductions.has(productId)) {
      const existing = productDeductions.get(productId);
      existing.billCancelTotal = addBoxesPieces(existing.billCancelTotal || 0, item.quantity || 0, packSize);
    } else {
      productDeductions.set(productId, {
        code: product.code,
        name: product.brandFullName,
        packSize,
        picklistTotal: 0,
        counterSaleTotal: 0,
        billCancelTotal: item.quantity || 0,
        picklistCount: 0,
        counterSaleCount: 0
      });
    }
  }
  
  // Show aggregations where product appears multiple times
  console.log('\n📦 Products with multiple entries:');
  let multipleCount = 0;
  for (const [productId, data] of productDeductions) {
    const totalEntries = data.picklistCount + data.counterSaleCount;
    if (totalEntries > 1) {
      multipleCount++;
      console.log(`   ${data.code}: ${data.picklistCount} picklist + ${data.counterSaleCount} CS = ${totalEntries} total`);
      console.log(`      Picklist Total: ${data.picklistTotal}, CS Total: ${data.counterSaleTotal}`);
    }
  }
  if (multipleCount === 0) {
    console.log('   (none)');
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // STEP 2: Verify stock calculations
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('STEP 2: VERIFY STOCK CALCULATIONS');
  console.log('─'.repeat(70));
  
  let matchCount = 0;
  let mismatchCount = 0;
  const issues = [];
  
  for (const [productId, data] of productDeductions) {
    const product = await db.collection('products').findOne({ 
      _id: new mongoose.Types.ObjectId(productId) 
    });
    
    if (!product) continue;
    
    const { picklistTotal, counterSaleTotal, packSize, code, name } = data;
    const billCancelTotal = data.billCancelTotal || 0;
    
    // Calculate expected: Initial(1000) - Picklist - CounterSales + BillCancel
    const initialPcs = boxesPiecesToTotalPieces(1000, packSize);
    const picklistPcs = boxesPiecesToTotalPieces(picklistTotal, packSize);
    const counterSalePcs = boxesPiecesToTotalPieces(counterSaleTotal, packSize);
    const billCancelPcs = boxesPiecesToTotalPieces(billCancelTotal, packSize);
    const expectedPcs = initialPcs - picklistPcs - counterSalePcs + billCancelPcs;
    const expectedStock = totalPiecesToBoxesPieces(expectedPcs, packSize);
    
    const diff = Math.abs(product.quantity - expectedStock);
    const match = diff < 0.01;
    
    if (match) {
      matchCount++;
    } else {
      mismatchCount++;
      issues.push({
        code,
        name,
        packSize,
        picklistTotal,
        counterSaleTotal,
        billCancelTotal,
        current: product.quantity,
        expected: expectedStock,
        diff: diff.toFixed(4),
        formula: `1000 - ${picklistTotal}(PL) - ${counterSaleTotal}(CS) + ${billCancelTotal}(BC) = ${expectedStock}`
      });
    }
  }
  
  console.log(`\n✅ Matching: ${matchCount}`);
  console.log(`❌ Mismatches: ${mismatchCount}`);
  
  if (issues.length > 0) {
    console.log('\n--- STOCK ISSUES ---');
    for (const issue of issues) {
      console.log(`\n${issue.code}: ${issue.name}`);
      console.log(`   Formula: ${issue.formula}`);
      console.log(`   CURRENT: ${issue.current} | EXPECTED: ${issue.expected} | DIFF: ${issue.diff}`);
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // STEP 3: Check Bill Cancel Stock Restoration
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('STEP 3: BILL CANCEL STOCK RESTORATION');
  console.log('─'.repeat(70));
  
  // Refresh collection data
  const refreshedCollection = await db.collection('cashcollections').findOne({ 
    _id: new mongoose.Types.ObjectId('696f809ff82ce00ccc06acc4') 
  });
  
  console.log('\nCollection ID:', refreshedCollection._id);
  console.log('Status:', refreshedCollection.status);
  console.log('billCancelStockProcessed:', refreshedCollection.billCancelStockProcessed);
  
  console.log('Total Bill Cancel Items:', allBillCancelItems.length);
  
  if (allBillCancelItems.length > 0) {
    console.log('\n--- Bill Cancel Items ---');
    for (const item of allBillCancelItems) {
      console.log(`   ${item.productName}: qty=${item.quantity}, price=₹${item.price}, total=₹${item.total}`);
    }
    
    if (refreshedCollection.billCancelStockProcessed) {
      console.log('\n✅ Bill cancel stock HAS been processed');
    } else {
      console.log('\n❌ Bill cancel stock NOT YET processed');
      console.log('   These items should be added back to inventory when collection is submitted');
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // STEP 4: Check Credit Management
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('STEP 4: CREDIT MANAGEMENT');
  console.log('─'.repeat(70));
  
  const creditAllocations = [
    ...(refreshedCollection.picklistCollection?.creditAllocations || []),
    ...(refreshedCollection.counterSalesCollection?.creditAllocations || [])
  ];
  
  console.log('\nCredit Allocations:', creditAllocations.length);
  
  for (const allocation of creditAllocations) {
    console.log(`\n   Shop: ${allocation.shopName}`);
    console.log(`   Type: ${allocation.shopType}`);
    console.log(`   Invoice: ${allocation.invoiceNumber}`);
    console.log(`   Amount: ₹${allocation.creditAmount}`);
    
    // Check if CreditManagement record exists
    const creditRecord = await db.collection('creditmanagements').findOne({
      partyId: allocation.shopId
    });
    
    if (creditRecord) {
      console.log(`   ✅ CreditManagement record found: ${creditRecord.partyName}`);
      console.log(`      Total Outstanding: ₹${creditRecord.totalOutstanding}`);
      
      // Check if this transaction exists
      const txn = creditRecord.transactions?.find(t => 
        t.invoiceNumber === allocation.invoiceNumber
      );
      
      if (txn) {
        console.log(`      ✅ Transaction found: ₹${txn.amount}`);
      } else {
        console.log(`      ❌ Transaction NOT found for invoice ${allocation.invoiceNumber}`);
      }
    } else {
      console.log(`   ❌ NO CreditManagement record for shopId ${allocation.shopId}`);
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // SUMMARY
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(70));
  console.log('AUDIT SUMMARY');
  console.log('='.repeat(70));
  
  console.log(`\n📊 Stock Calculations: ${matchCount} OK | ${mismatchCount} Issues | ${notFoundCodes.length} Not Found`);
  console.log(`📦 Bill Cancel Stock Processed: ${refreshedCollection.billCancelStockProcessed ? 'YES ✓' : 'NO ✗'}`);
  console.log(`💳 Credit Allocations: ${creditAllocations.length}`);
  
  if (mismatchCount > 0 || !refreshedCollection.billCancelStockProcessed) {
    console.log('\n⚠️ ISSUES DETECTED - REVIEW REQUIRED');
  } else {
    console.log('\n✅ ALL CHECKS PASSED');
  }
  
  await mongoose.disconnect();
}

runAudit().catch(console.error);
