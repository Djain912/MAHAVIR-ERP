/**
 * Debug - Check invoice matching logic
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';

async function main() {
  try {
    const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

    await mongoose.connect(MONGO_URI);
    
    const customerName = 'VANITA STORE';
    const paymentAmount = 4079;
    
    console.log(`\n🔍 Debugging: ${customerName} - Amount: ₹${paymentAmount}\n`);
    
    const credit = await CreditManagement.findOne({
      $or: [
        { 'partyName': { $regex: customerName, $options: 'i' } },
        { 'customerName': { $regex: customerName, $options: 'i' } }
      ]
    });
    
    console.log(`Customer ID: ${credit._id}`);
    console.log(`Outstanding: ₹${credit.outstandingBalance}\n`);
    
    // Get all CREDIT_GIVEN entries
    const allLedger = await CreditLedger.find({
      customerId: credit._id
    }).lean().sort({ transactionDate: 1 });
    
    console.log(`Total ledger entries: ${allLedger.length}\n`);
    
    // Show all entries
    allLedger.forEach((entry, idx) => {
      console.log(`${idx + 1}. ${entry.transactionType.padEnd(15)} | Invoice: ${entry.invoiceNumber?.padEnd(20)} | Amount: ${String(entry.amount).padStart(8)} | Date: ${entry.transactionDate?.toISOString()?.split('T')[0]}`);
    });
    
    console.log(`\n${'─'.repeat(80)}\n`);
    
    // Try to find CREDIT_GIVEN entries
    const creditGiven = await CreditLedger.find({
      customerId: credit._id,
      transactionType: 'CREDIT_GIVEN'
    }).lean();
    
    console.log(`Found ${creditGiven.length} CREDIT_GIVEN entries:\n`);
    
    for (const ledger of creditGiven) {
      console.log(`Invoice: ${ledger.invoiceNumber} | Amount: ₹${ledger.amount}`);
      
      // Check for received payment
      const received = await CreditLedger.find({
        customerId: credit._id,
        invoiceNumber: ledger.invoiceNumber,
        transactionType: 'CREDIT_RECEIVED'
      }).lean();
      
      let totalReceived = 0;
      received.forEach(r => totalReceived += Math.abs(r.amount || 0));
      
      const outstanding = Math.abs(ledger.amount) - totalReceived;
      console.log(`  └─ Received: ₹${totalReceived} | Outstanding: ₹${outstanding}\n`);
    }
    
    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

main();
