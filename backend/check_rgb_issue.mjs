import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';

dotenv.config();

async function checkIssue() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  // Find Rajesh's collections for March
  const rajeshCollections = await CashCollection.find({
    driverId: await Driver.findOne({ phone: '9082547057' }).then(d => d?._id),
    collectionDate: {
      $gte: new Date('2026-03-01'),
      $lte: new Date('2026-03-31T23:59:59')
    }
  })
    .select('collectionDate rgbCalculation.dayWiseShort rgbCalculation.cumulativeShort')
    .sort({ collectionDate: 1 })
    .lean();

  console.log('Rajesh Collections for March:\n');
  let sumOfDailyShorts = 0;
  rajeshCollections.forEach(c => {
    const daily = c.rgbCalculation?.dayWiseShort ?? 0;
    const cumulative = c.rgbCalculation?.cumulativeShort ?? 0;
    sumOfDailyShorts += daily;
    const date = new Date(c.collectionDate).toLocaleDateString('en-IN');
    console.log(`${date} | Daily: ${daily.toFixed(2)} | Cumulative: ${cumulative.toFixed(2)}`);
  });

  console.log(`\nSum of all daily shorts: ${sumOfDailyShorts.toFixed(2)}`);
  if (rajeshCollections.length > 0) {
    console.log(`Final cumulative (from last collection): ${(rajeshCollections[rajeshCollections.length - 1].rgbCalculation?.cumulativeShort ?? 0).toFixed(2)}`);
  }

  await mongoose.disconnect();
}

checkIssue().catch(err => {
  console.error('Error:', err.message);
  mongoose.disconnect();
  process.exit(1);
});
