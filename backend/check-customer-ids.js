/**
 * Find correct customer ID mapping
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

async function main() {
  try {
    const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

    await mongoose.connect(MONGO_URI);
    const db = mongoose.connection.db;

    const customers = ['SUBHASH HINDU HOTEL', 'VANITA STORE', 'DWARIKA', 'SHUKLA', 'SONAL'];

    console.log('\n📊 CUSTOMER ID MAPPING\n');

    for (const name of customers) {
      console.log(`${'─'.repeat(80)}`);
      console.log(`${name}`);
      console.log('─'.repeat(80));

      // Check CreditManagement
      const creditMgmt = await db.collection('creditmanagements').findOne({
        $or: [
          { 'partyName': { $regex: name, $options: 'i' } },
          { 'customerName': { $regex: name, $options: 'i' } }
        ]
      });

      console.log(`CreditManagement ID: ${creditMgmt?._id || 'NOT FOUND'}`);

      // Check CreditLedger
      const ledgerEntries = await db.collection('creditledgers')
        .aggregate([
          { $match: { customerName: { $regex: name, $options: 'i' } } },
          { $group: { _id: '$customerId', count: { $sum: 1 } } }
        ])
        .toArray();

      if (ledgerEntries.length > 0) {
        console.log(`CreditLedger customerId(s):`);
        ledgerEntries.forEach(e => {
          console.log(`  - ${e._id} (${e.count} entries)`);
        });
      } else {
        console.log(`CreditLedger: No entries found`);
      }
      console.log();
    }

    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

main();
