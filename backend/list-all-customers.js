import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

// Get all unique customer names from creditledgers
const customers = await db.collection('creditledgers').distinct('customerName');

console.log('All customers in CreditLedger:');
customers.sort().forEach(c => console.log(`  - ${c}`));

// Search for names that might match SATYANARAYAN
console.log('\nPossible matches for "SATYAN":');
const similar = customers.filter(c => c.toLowerCase().includes('satya') || c.toLowerCase().includes('saty'));
similar.forEach(c => console.log(`  ✓ ${c}`));

await mongoose.disconnect();
