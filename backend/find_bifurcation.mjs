import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import CashCollection from './src/models/CashCollection.js';

await mongoose.connect(process.env.MONGODB_URI);

// Search for CS-000317 in CashCollection
const collections = await CashCollection.find({
  $or: [
    { 'counterSalesWithCredit._id': { $exists: true } },
    { counterSaleOrderIds: { $exists: true } }
  ]
}).select('collectionDate counterSalesWithCredit counterSaleOrderIds');

console.log('CashCollections with counter sales:', collections.length);

// More specific search
const csCollections = await CashCollection.find({
  'counterSalesWithCredit': { $exists: true, $ne: [] }
}).select('collectionDate counterSalesWithCredit');

console.log('Collections with counterSalesWithCredit:', csCollections.length);

// Search in bifurcation if it exists
const bifurcationCollections = await CashCollection.find({
  cashBifurcation: { $exists: true, $ne: null }
}).select('collectionDate cashBifurcation').limit(1);

console.log('Collections with bifurcation:', bifurcationCollections.length);
if (bifurcationCollections.length > 0) {
  console.log('Sample bifurcation:', JSON.stringify(bifurcationCollections[0].cashBifurcation, null, 2).substring(0, 500));
}

await mongoose.connection.close();
