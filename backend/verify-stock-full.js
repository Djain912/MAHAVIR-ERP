/**
 * Full verification: PDF items vs DB stock with proper pack sizes from DB
 */

import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';
dotenv.config();

// Items from "Imran check in.pdf" - with sellQty from PDF
// Note: TU25028 appears twice with different sellQty (0.21 and 12.14)
// Note: SP2.25 appears twice (1.01 and 1.02), TU2.25 appears twice (0.05 and 2.01)
const itemsFromPDF = [
  // Can 300 - 24
  { code: 'DKO300', sellQty: 8.00 },
  { code: 'KOCC300', sellQty: 3.00 },
  { code: 'COKEZERO', sellQty: 2.00 },
  { code: 'SGAC300', sellQty: 0.00 },  // sellQty=0
  { code: 'PRE300', sellQty: 2.00 },
  { code: 'SSWSC30', sellQty: 4.00 },
  // 350 - 24
  { code: 'MON350', sellQty: 0.12 },
  // PET 0 - 24
  { code: 'KOPT740', sellQty: 2.00 },
  { code: 'TUP740', sellQty: 11.06 },
  { code: 'SPR740', sellQty: 5.06 },
  { code: 'LIM740', sellQty: 1.00 },
  // 250 - 28
  { code: 'TU25028', sellQty: 0.21 },
  { code: 'SP25028', sellQty: 8.21 },
  { code: 'FO25028', sellQty: 0.14 },
  { code: 'LIM25028', sellQty: 2.14 },
  { code: 'TU25028', sellQty: 12.14 },  // Second entry for TU25028!
  // 250 - 30
  { code: 'MZM250P', sellQty: 2.00 },
  { code: 'MM250_3', sellQty: 1.01 },
  // 400 - 24
  { code: 'KOC400', sellQty: 6.00 },
  { code: 'SPZ400', sellQty: 1.00 },
  { code: 'TASPP400', sellQty: 2.00 },
  // 500 - 24
  { code: 'KNW500NF', sellQty: 7.00 },
  // 600 - 24
  { code: 'MZM600', sellQty: 1.00 },
  // 1000 - 15
  { code: 'KNW115NF', sellQty: 37.06 },
  { code: 'TU100015', sellQty: 1.00 },
  { code: 'SP100015', sellQty: 1.00 },
  // 1200 - 12
  { code: 'MZM1.2', sellQty: 0.06 },
  // 2250 - 9
  { code: 'SP2.25', sellQty: 1.01 },
  { code: 'TU2.25', sellQty: 0.05 },
  { code: 'TU2.25', sellQty: 2.01 },  // Second entry for TU2.25!
  { code: 'SP2.25', sellQty: 1.02 },  // Second entry for SP2.25!
  // Tetra 0 - 40
  { code: 'MZRT135', sellQty: 2.10 },
];

const extractPackSize = (packSizeStr) => {
  if (!packSizeStr) return 1;
  if (typeof packSizeStr === 'number') return packSizeStr;
  const match = String(packSizeStr).match(/\d+/);
  return match ? parseInt(match[0]) : 1;
};

const boxesPiecesToTotalPieces = (boxesPiecesValue, packSize) => {
  if (!boxesPiecesValue || boxesPiecesValue < 0) return 0;
  if (!packSize || packSize <= 0) packSize = 1;
  
  const boxes = Math.floor(boxesPiecesValue);
  const pieces = Math.round((boxesPiecesValue - boxes) * 100);
  
  return (boxes * packSize) + pieces;
};

const totalPiecesToBoxesPieces = (totalPieces, packSize) => {
  if (!totalPieces || totalPieces < 0) return 0;
  if (!packSize || packSize <= 0) packSize = 1;
  
  const boxes = Math.floor(totalPieces / packSize);
  const pieces = totalPieces % packSize;
  
  return boxes + (pieces / 100);
};

const checkStockDeduction = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');
    
    // First, aggregate sellQty by product code (handle duplicates)
    const aggregatedItems = {};
    for (const item of itemsFromPDF) {
      if (!item.sellQty || item.sellQty <= 0) continue;
      
      if (!aggregatedItems[item.code]) {
        aggregatedItems[item.code] = 0;
      }
      aggregatedItems[item.code] += item.sellQty;
    }
    
    console.log('=== Aggregated sellQty (handling duplicate entries) ===\n');
    
    console.log('Product Code | DB PackSize | Total sellQty | Expected Stock | Actual Stock | Status');
    console.log('-------------|-------------|---------------|----------------|--------------|--------');
    
    let correct = 0;
    let incorrect = 0;
    
    for (const [code, totalSellQty] of Object.entries(aggregatedItems)) {
      const product = await Product.findOne({ code });
      
      if (!product) {
        console.log(`${code.padEnd(12)} | NOT FOUND IN DB`);
        continue;
      }
      
      // Get pack size FROM DATABASE
      const packSize = extractPackSize(product.packSize);
      
      // Calculate expected stock using boxes.pieces arithmetic
      const stockPieces = boxesPiecesToTotalPieces(1000, packSize);
      const deductPieces = boxesPiecesToTotalPieces(totalSellQty, packSize);
      const expectedPieces = stockPieces - deductPieces;
      const expectedStock = totalPiecesToBoxesPieces(expectedPieces, packSize);
      
      const actualStock = product.quantity;
      const diff = Math.abs(actualStock - expectedStock);
      const isCorrect = diff < 0.02;  // Allow small rounding tolerance
      
      if (isCorrect) {
        correct++;
      } else {
        incorrect++;
      }
      
      const status = isCorrect ? '✅' : `❌ diff:${diff.toFixed(2)}`;
      
      console.log(
        `${code.padEnd(12)} | ` +
        `${String(packSize).padStart(11)} | ` +
        `${totalSellQty.toFixed(2).padStart(13)} | ` +
        `${expectedStock.toFixed(2).padStart(14)} | ` +
        `${actualStock.toFixed(2).padStart(12)} | ` +
        status
      );
    }
    
    console.log('\n===========================================');
    console.log(`Total products checked: ${correct + incorrect}`);
    console.log(`✅ Correct: ${correct}`);
    console.log(`❌ Incorrect: ${incorrect}`);
    
    if (incorrect === 0) {
      console.log('\n🎉 All stock deductions are CORRECT!');
    } else {
      console.log('\n⚠️  Some stock deductions need investigation.');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

checkStockDeduction();
