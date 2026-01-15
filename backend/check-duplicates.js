/**
 * Check for duplicate stock deductions
 */

import mongoose from 'mongoose';
import PickListExtracted from './src/models/PickListExtracted.js';
import DriverLoad from './src/models/DriverLoad.js';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  // Check all picklists with SPR740
  const pls = await PickListExtracted.find({ 
    'items.itemCode': 'SPR740',
    stockReduced: true
  });
  
  console.log('Picklists with SPR740 that have stockReduced=true:', pls.length);
  
  for (const pl of pls) {
    console.log('  -', pl.pickListNumber, 'reduced at:', pl.stockReducedAt);
  }
  
  // Check all driver loads with SPR740
  const loads = await DriverLoad.find({
    'pickListItems.itemCode': 'SPR740',
    status: { $ne: 'Draft' }
  });
  
  console.log('\nDriver loads with SPR740 (non-draft):', loads.length);
  for (const load of loads) {
    console.log('  -', load._id, 'status:', load.status, 'finalized:', load.finalizedAt);
  }
  
  process.exit(0);
}).catch(err => { console.error(err); process.exit(1); });
