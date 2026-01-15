/**
 * Manually check stock deduction for key products from PDF
 */

import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';
dotenv.config();

// Items from the "Imran check in.pdf" picklist (manually extracted from your previous data)
const itemsFromPDF = [
  { code: 'DKO300', sellQty: 8.00, packSize: 24 },
  { code: 'KOCC300', sellQty: 3.00, packSize: 24 },
  { code: 'COKEZERO', sellQty: 2.00, packSize: 24 },
  { code: 'PRE300', sellQty: 2.00, packSize: 24 },
  { code: 'SSWSC30', sellQty: 4.00, packSize: 24 },
  { code: 'MON350', sellQty: 0.12, packSize: 24 },
  { code: 'KOPT740', sellQty: 2.00, packSize: 24 },
  { code: 'TUP740', sellQty: 11.06, packSize: 24 },
  { code: 'SPR740', sellQty: 5.06, packSize: 24 },
  { code: 'LIM740', sellQty: 1.00, packSize: 24 },
  { code: 'TU25028', sellQty: 0.21, packSize: 28 },
  { code: 'SP25028', sellQty: 8.21, packSize: 28 },
  { code: 'FO25028', sellQty: 0.14, packSize: 28 },
  { code: 'LIM25028', sellQty: 2.14, packSize: 28 },
  { code: 'MZM250P', sellQty: 2.00, packSize: 30 },
  { code: 'MM250_3', sellQty: 1.01, packSize: 24 },
  { code: 'KOC400', sellQty: 6.00, packSize: 24 },
  { code: 'SPZ400', sellQty: 1.00, packSize: 24 },
  { code: 'TASPP400', sellQty: 2.00, packSize: 24 },
  { code: 'KNW500NF', sellQty: 7.00, packSize: 24 },
  { code: 'MZM600', sellQty: 1.00, packSize: 24 },
  { code: 'KNW115NF', sellQty: 37.06, packSize: 15 },
  { code: 'TU100015', sellQty: 1.00, packSize: 15 },
  { code: 'SP100015', sellQty: 1.00, packSize: 15 },
  { code: 'MZM1.2', sellQty: 0.06, packSize: 12 },
  { code: 'SP2.25', sellQty: 1.01, packSize: 9 },
  { code: 'TU2.25', sellQty: 0.05, packSize: 9 },
  { code: 'MZRT135', sellQty: 2.10, packSize: 40 },
];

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
    
    console.log('Product Code | Pack | sellQty | Expected Stock | Actual Stock | Status');
    console.log('-------------|------|---------|----------------|--------------|--------');
    
    let correct = 0;
    let incorrect = 0;
    
    for (const item of itemsFromPDF) {
      const product = await Product.findOne({ code: item.code });
      
      if (!product) {
        console.log(`${item.code.padEnd(12)} | ${String(item.packSize).padStart(4)} | ${item.sellQty.toFixed(2).padStart(7)} | NOT FOUND IN DB`);
        continue;
      }
      
      // Calculate expected stock using boxes.pieces arithmetic
      const stockPieces = boxesPiecesToTotalPieces(1000, item.packSize);
      const deductPieces = boxesPiecesToTotalPieces(item.sellQty, item.packSize);
      const expectedPieces = stockPieces - deductPieces;
      const expectedStock = totalPiecesToBoxesPieces(expectedPieces, item.packSize);
      
      const actualStock = product.quantity;
      const diff = Math.abs(actualStock - expectedStock);
      const isCorrect = diff < 0.01;
      
      if (isCorrect) {
        correct++;
      } else {
        incorrect++;
      }
      
      const status = isCorrect ? '✅' : `❌ diff:${diff.toFixed(2)}`;
      
      console.log(
        `${item.code.padEnd(12)} | ` +
        `${String(item.packSize).padStart(4)} | ` +
        `${item.sellQty.toFixed(2).padStart(7)} | ` +
        `${expectedStock.toFixed(2).padStart(14)} | ` +
        `${actualStock.toFixed(2).padStart(12)} | ` +
        status
      );
    }
    
    console.log('\n===========================================');
    console.log(`Total items checked: ${correct + incorrect}`);
    console.log(`✅ Correct: ${correct}`);
    console.log(`❌ Incorrect: ${incorrect}`);
    
    if (incorrect === 0) {
      console.log('\n🎉 All stock deductions are CORRECT!');
    } else {
      console.log('\n⚠️  Some stock deductions are INCORRECT!');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

checkStockDeduction();
