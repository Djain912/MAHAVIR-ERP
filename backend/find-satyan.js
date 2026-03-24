import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

const credit = await db.collection('creditmanagements').findOne({
  $or: [
    { 'partyName': { $regex: 'SATYAN', $options: 'i' } },
    { 'customerName': { $regex: 'SATYAN', $options: 'i' } }
  ]
});

console.log('CreditManagement:', credit?._id, credit?.partyName || credit?.customerName);

const ledger = await db.collection('creditledgers').findOne({
  customerName: { $regex: 'SATYAN', $options: 'i' }
});

console.log('Ledger:', ledger?.customerId, ledger?.customerName);

await mongoose.disconnect();
