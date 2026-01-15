/**
 * Check stock deduction from uploaded PDF
 */

import { spawn } from 'child_process';
import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';
dotenv.config();

const extractPDF = () => {
  return new Promise((resolve, reject) => {
    const pythonProcess = spawn('python3', [
      '-c',
      `
import sys
sys.path.append('pdf_extraction')
from extract_picklist import extract_picklist_data
import json

result = extract_picklist_data('c:/Users/djain/Desktop/MAHAVIR-ERP/pdf/Imran check in.pdf')
print(json.dumps(result))
`
    ]);

    let data = '';
    pythonProcess.stdout.on('data', (chunk) => {
      data += chunk.toString();
    });

    pythonProcess.stderr.on('data', (chunk) => {
      console.error('Python Error:', chunk.toString());
    });

    pythonProcess.on('close', (code) => {
      if (code === 0) {
        try {
          resolve(JSON.parse(data));
        } catch (err) {
          reject(err);
        }
      } else {
        reject(new Error('Python process failed'));
      }
    });
  });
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

const extractPackSize = (packSizeStr) => {
  if (!packSizeStr) return 1;
  if (typeof packSizeStr === 'number') return packSizeStr;
  const match = String(packSizeStr).match(/\d+/);
  return match ? parseInt(match[0]) : 1;
};

const checkStockDeduction = async () => {
  try {
    console.log('📄 Extracting PDF data...\n');
    const pdfResult = await extractPDF();
    
    if (!pdfResult.success) {
      console.error('❌ PDF extraction failed:', pdfResult.error);
      process.exit(1);
    }
    
    const items = pdfResult.data.items || [];
    console.log(`✅ Extracted ${items.length} items from PDF\n`);
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');
    
    console.log('Product Code | sellQty | Expected Stock | Actual Stock | Status');
    console.log('-------------|---------|----------------|--------------|--------');
    
    let correct = 0;
    let incorrect = 0;
    
    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) continue;
      
      const product = await Product.findOne({ code: item.itemCode });
      
      if (!product) {
        console.log(`${item.itemCode.padEnd(12)} | ${item.sellQty.toFixed(2).padStart(7)} | NOT FOUND`);
        continue;
      }
      
      const packSize = extractPackSize(product.packSize);
      
      // Calculate expected stock using boxes.pieces arithmetic
      const stockPieces = boxesPiecesToTotalPieces(1000, packSize);
      const deductPieces = boxesPiecesToTotalPieces(item.sellQty, packSize);
      const expectedPieces = stockPieces - deductPieces;
      const expectedStock = totalPiecesToBoxesPieces(expectedPieces, packSize);
      
      const actualStock = product.quantity;
      const diff = Math.abs(actualStock - expectedStock);
      const isCorrect = diff < 0.01;
      
      if (isCorrect) {
        correct++;
      } else {
        incorrect++;
      }
      
      const status = isCorrect ? '✅' : `❌ (diff: ${diff.toFixed(2)})`;
      
      console.log(
        `${item.itemCode.padEnd(12)} | ` +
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
      console.log('\n⚠️ Some stock deductions are INCORRECT!');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

checkStockDeduction();
