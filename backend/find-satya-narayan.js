import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

const credit = await db.collection('creditmanagements').findOne({
  $or: [
    { 'partyName': { $regex: 'SATYA.*NARAYAN', $options: 'i' } },
    { 'customerName': { $regex: 'SATYA.*NARAYAN', $options: 'i' } }
  ]
});

console.log('CreditManagement:', credit?._id, credit?.partyName || credit?.customerName);

const ledger = await db.collection('creditledgers')
  .aggregate([
    { $match: { customerName: { $regex: 'SATYA.*NARAYAN', $options: 'i' } } },
    { $group: { _id: '$customerId', entries: { $sum: 1 } } }
  ])
  .toArray();

if (ledger.length > 0) {
  console.log('Ledger customerId:', ledger[0]._id, `(${ledger[0].entries} entries)`);
}

await mongoose.disconnect();
