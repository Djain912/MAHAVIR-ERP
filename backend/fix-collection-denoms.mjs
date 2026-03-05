/**
 * Fix: Remove coins (₹7) and change 10×1 → 10×2 in common denoms
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '.env') });

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
const ID = new mongoose.Types.ObjectId('69a81b019e1a0a1073e3ac16');

await mongoose.connect(MONGO_URI);
const db = mongoose.connection.db;
const col = db.collection('cashcollections');

const result = await col.updateOne({ _id: ID }, {
  $set: {
    'commonCollection.combinedCashCoins': 0,
    'commonCollection.combinedCashDenominations': [
      { noteValue: 500, noteCount: 12, totalValue: 6000 },
      { noteValue: 100, noteCount: 1,  totalValue: 100  },
      { noteValue: 10,  noteCount: 2,  totalValue: 20   },
    ],
    'commonCollection.combinedCashTotal': 6120,
  }
});

console.log('Matched:', result.matchedCount, ' Modified:', result.modifiedCount);

// Verify
const doc = await col.findOne({ _id: ID });
console.log('\nAFTER:');
console.log('combinedCashCoins:', doc.commonCollection?.combinedCashCoins);
console.log('combinedCashDenominations:', JSON.stringify(doc.commonCollection?.combinedCashDenominations, null, 2));
console.log('combinedCashTotal:', doc.commonCollection?.combinedCashTotal);

await mongoose.disconnect();
console.log('Done');
