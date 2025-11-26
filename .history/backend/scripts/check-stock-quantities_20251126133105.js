import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Import models
import Product from '../src/models/Product.js';
import StockIn from '../src/models/StockIn.js';

async function checkStock() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get some product codes from the picklist
    const testCodes = [
      '1.00.DKO300',
      '2.00.KOCC300', 
      '3.00.COKEZERO',
      '1.00.KNW115NF',
      '1.00.TUP300'
    ];

    console.log('\n📊 Checking Stock for Selected Products:\n');

    for (const code of testCodes) {
      const product = await Product.findOne({ code });
      
      if (!product) {
        console.log(`❌ Product ${code} not found`);
        continue;
      }

      const stockEntries = await StockIn.find({ 
        productId: product._id 
      }).sort({ createdAt: 1 });

      console.log(`\n📦 ${code} (${product.name})`);
      console.log(`   Product ID: ${product._id}`);
      console.log(`   Stock Entries: ${stockEntries.length}`);
      
      stockEntries.forEach((stock, idx) => {
        console.log(`   Batch ${idx + 1}:`);
        console.log(`      Initial: ${stock.quantity}`);
        console.log(`      Remaining: ${stock.remainingQuantity}`);
        console.log(`      Deducted: ${stock.quantity - stock.remainingQuantity}`);
        console.log(`      Created: ${stock.createdAt.toISOString()}`);
      });

      const totalRemaining = stockEntries.reduce((sum, s) => sum + s.remainingQuantity, 0);
      const totalDeducted = stockEntries.reduce((sum, s) => sum + (s.quantity - s.remainingQuantity), 0);
      
      console.log(`   ✅ Total Remaining: ${totalRemaining}`);
      console.log(`   📉 Total Deducted: ${totalDeducted}`);
    }

    console.log('\n✅ Stock check complete');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

checkStock();
