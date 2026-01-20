/**
 * Stock Audit Script
 * Verifies that all stock calculations are correct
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

async function runAudit() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  
  console.log('\n' + '='.repeat(70));
  console.log('COMPREHENSIVE STOCK AUDIT');
  console.log('='.repeat(70));
  
  // Get driver load
  const load = await db.collection('driverloads').findOne({ 
    _id: new mongoose.Types.ObjectId('696f7f74f82ce00ccc06a9cf') 
  });
  
  console.log('\nDriver Load:', load.loadNumber);
  console.log('Status:', load.status);
  console.log('Picklist Items:', load.pickListItems?.length);
  
  // ═══════════════════════════════════════════════════════════════════════
  // PICKLIST ITEMS VERIFICATION
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('PICKLIST ITEMS VERIFICATION');
  console.log('─'.repeat(70));
  
  // Build a map of ALL deductions per product
  const productDeductions = new Map(); // productId -> { picklistTotal, counterSaleTotal, code, name, packSize }
  
  // Collect picklist deductions
  for (let i = 0; i < load.pickListItems.length; i++) {
    const item = load.pickListItems[i];
    const product = await db.collection('products').findOne({ code: item.itemCode });
    
    if (!product) {
      picklistNotFound++;
      console.log(`\n${i+1}. ${item.itemCode} - PRODUCT NOT FOUND`);
      continue;
    }
    
    const productId = product._id.toString();
    const packSize = extractPackSize(product.packSize);
    
    if (productDeductions.has(productId)) {
      // Aggregate - same product appears multiple times
      const existing = productDeductions.get(productId);
      const existingPcs = boxesPiecesToTotalPieces(existing.picklistTotal, packSize);
      const additionalPcs = boxesPiecesToTotalPieces(item.sellQty || 0, packSize);
      existing.picklistTotal = totalPiecesToBoxesPieces(existingPcs + additionalPcs, packSize);
      console.log(`  📦 Aggregated ${item.itemCode}: ${existing.picklistTotal} total sellQty`);
    } else {
      productDeductions.set(productId, {
        code: item.itemCode,
        name: product.brandFullName,
        packSize,
        picklistTotal: item.sellQty || 0,
        counterSaleTotal: 0
      });
    }
  }
  
  // Collect counter sales deductions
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
        const existingPcs = boxesPiecesToTotalPieces(existing.counterSaleTotal, packSize);
        const additionalPcs = boxesPiecesToTotalPieces(item.quantity || 0, packSize);
        existing.counterSaleTotal = totalPiecesToBoxesPieces(existingPcs + additionalPcs, packSize);
      } else {
        productDeductions.set(productId, {
          code: item.productCode,
          name: product.brandFullName,
          packSize,
          picklistTotal: 0,
          counterSaleTotal: item.quantity || 0
        });
      }
    }
  }
  
  console.log(`\n📊 Total unique products with deductions: ${productDeductions.size}`);
  
  // Now verify each product
  let matchCount = 0;
  let mismatchCount = 0;
  
  for (const [productId, deductions] of productDeductions) {
    const product = await db.collection('products').findOne({ 
      _id: new mongoose.Types.ObjectId(productId) 
    });
    
    if (!product) continue;
    
    const { picklistTotal, counterSaleTotal, packSize, code, name } = deductions;
    
    // Calculate expected
    const initialPcs = boxesPiecesToTotalPieces(1000, packSize);
    const picklistPcs = boxesPiecesToTotalPieces(picklistTotal, packSize);
    const counterSalePcs = boxesPiecesToTotalPieces(counterSaleTotal, packSize);
    const expectedPcs = initialPcs - picklistPcs - counterSalePcs;
    const expectedStock = totalPiecesToBoxesPieces(expectedPcs, packSize);
    
    const diff = Math.abs(product.quantity - expectedStock);
    const match = diff < 0.01;
    
    if (match) {
      matchCount++;
    } else {
      mismatchCount++;
      picklistIssues.push({
        idx: mismatchCount,
        code,
        name,
        picklistTotal,
        counterSaleTotal,
        packSize,
        current: product.quantity,
        expected: expectedStock,
        diff: diff.toFixed(4)
      });
    }
  }
  
  console.log(`\nResults: ${matchCount} OK | ${mismatchCount} Issues | ${picklistNotFound} Not Found`);
  
  if (picklistIssues.length > 0) {
    console.log('\n--- PICKLIST ISSUES ---');
    for (const issue of picklistIssues) {
      console.log(`\n${issue.idx}. ${issue.name}`);
      console.log(`   Code: ${issue.code}`);
      console.log(`   sellQty: ${issue.sellQty}`);
      console.log(`   packSize: ${issue.packSize} (from: "${issue.packSizeStr}")`);
      console.log(`   CURRENT: ${issue.current} | EXPECTED: ${issue.expected} | DIFF: ${issue.diff}`);
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // COUNTER SALES VERIFICATION
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('COUNTER SALES VERIFICATION');
  console.log('─'.repeat(70));
  
  const csOrders = await db.collection('countersaleorders').find({ 
    driverLoadId: new mongoose.Types.ObjectId('696f7f74f82ce00ccc06a9cf') 
  }).toArray();
  
  console.log(`\nFound ${csOrders.length} counter sale orders`);
  
  let csIssues = [];
  let csOk = 0;
  
  for (const order of csOrders) {
    console.log(`\nOrder: ${order.orderNumber}`);
    
    for (const item of order.items) {
      const product = await db.collection('products').findOne({ 
        _id: new mongoose.Types.ObjectId(item.productId) 
      });
      
      if (!product) {
        console.log(`  ${item.productName} - PRODUCT NOT FOUND`);
        continue;
      }
      
      const packSize = extractPackSize(product.packSize);
      
      const initialPieces = boxesPiecesToTotalPieces(1000, packSize);
      const deductPieces = boxesPiecesToTotalPieces(item.quantity || 0, packSize);
      const expectedPieces = initialPieces - deductPieces;
      const expectedStock = totalPiecesToBoxesPieces(expectedPieces, packSize);
      
      const diff = Math.abs(product.quantity - expectedStock);
      const match = diff < 0.01;
      
      console.log(`  ${product.brandFullName}`);
      console.log(`    qty: ${item.quantity} | pack: ${packSize}`);
      console.log(`    CURRENT: ${product.quantity} | EXPECTED: ${expectedStock} | ${match ? '✓' : '✗ DIFF=' + diff.toFixed(4)}`);
      
      if (match) {
        csOk++;
      } else {
        csIssues.push({
          order: order.orderNumber,
          name: product.brandFullName,
          qty: item.quantity,
          packSize: packSize,
          current: product.quantity,
          expected: expectedStock
        });
      }
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // BILL CANCEL STOCK CHECK
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('BILL CANCEL STOCK CHECK');
  console.log('─'.repeat(70));
  
  const collection = await db.collection('cashcollections').findOne({
    _id: new mongoose.Types.ObjectId('696f809ff82ce00ccc06acc4')
  });
  
  console.log('\nCollection ID:', collection._id);
  console.log('billCancelStockProcessed:', collection.billCancelStockProcessed);
  
  // Picklist bill cancel items
  const picklistBillCancels = collection.picklistCollection?.billCancelItems || [];
  console.log(`\nPicklist Bill Cancel Items: ${picklistBillCancels.length}`);
  
  for (const item of picklistBillCancels) {
    console.log(`  ${item.productName}`);
    console.log(`    qty: ${item.quantity} | should ADD BACK to stock`);
    
    const product = await db.collection('products').findOne({
      _id: new mongoose.Types.ObjectId(item.productId)
    });
    if (product) {
      console.log(`    Current stock: ${product.quantity}`);
    }
  }
  
  // Counter sales bill cancel items
  const csBillCancels = collection.counterSalesCollection?.billCancelItems || [];
  console.log(`\nCounter Sales Bill Cancel Items: ${csBillCancels.length}`);
  
  for (const item of csBillCancels) {
    console.log(`  ${item.productName}`);
    console.log(`    qty: ${item.quantity} | should ADD BACK to stock`);
    
    const product = await db.collection('products').findOne({
      _id: new mongoose.Types.ObjectId(item.productId)
    });
    if (product) {
      console.log(`    Current stock: ${product.quantity}`);
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // CREDIT MANAGEMENT CHECK
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('CREDIT MANAGEMENT CHECK');
  console.log('─'.repeat(70));
  
  const creditAllocations = collection.creditAllocations || [];
  console.log(`\nCredit Allocations in Collection: ${creditAllocations.length}`);
  
  for (const alloc of creditAllocations) {
    console.log(`  Shop: ${alloc.shopName}`);
    console.log(`    Amount: ₹${alloc.creditAmount}`);
    console.log(`    Invoice: ${alloc.invoiceNumber}`);
    
    // Check if credit was recorded - use partyName not shopName
    const creditEntry = await db.collection('creditmanagements').findOne({
      partyName: alloc.shopName
    });
    
    if (creditEntry) {
      console.log(`    Credit Entry Found: Balance = ₹${creditEntry.outstandingBalance || (creditEntry.totalCreditGiven - creditEntry.totalPaymentReceived)}`);
      
      // Check if this specific credit amount is in transactions
      const hasTransaction = (creditEntry.transactions || []).some(t => 
        t.transactionType === 'Credit Given' && Math.abs(t.amount - alloc.creditAmount) < 0.01
      );
      console.log(`    ₹${alloc.creditAmount} Credit Transaction: ${hasTransaction ? 'FOUND ✓' : 'NOT FOUND ✗'}`);
    } else {
      console.log(`    ⚠️ NO CREDIT ENTRY FOUND for partyName: ${alloc.shopName}`);
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // SUMMARY
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(70));
  console.log('AUDIT SUMMARY');
  console.log('='.repeat(70));
  
  console.log(`\nPicklist Items: ${picklistOk} OK | ${picklistIssues.length} Issues | ${picklistNotFound} Not Found`);
  console.log(`Counter Sales: ${csOk} OK | ${csIssues.length} Issues`);
  console.log(`Bill Cancel Stock Processed: ${collection.billCancelStockProcessed ? 'YES ✓' : 'NO ✗'}`);
  
  if (picklistIssues.length > 0 || csIssues.length > 0) {
    console.log('\n⚠️ CALCULATION ISSUES DETECTED - REVIEW REQUIRED');
  } else if (!collection.billCancelStockProcessed && (picklistBillCancels.length > 0 || csBillCancels.length > 0)) {
    console.log('\n⚠️ BILL CANCEL STOCK NOT YET ADDED BACK');
  } else {
    console.log('\n✓ ALL CALCULATIONS APPEAR CORRECT');
  }
  
  await mongoose.disconnect();
}

runAudit().catch(console.error);
