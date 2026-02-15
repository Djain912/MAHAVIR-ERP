import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function fixRecords() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const cheques = db.collection('chequemanagements');
  
  // Find all Bounce Recovery cheques without isRecoveryCheque flag
  const bounceRecoveries = await cheques.find({ 
    source: 'Bounce Recovery',
    isRecoveryCheque: { $ne: true }
  }).toArray();
  
  console.log('Found', bounceRecoveries.length, 'Bounce Recovery cheques without isRecoveryCheque flag');
  
  for (const rec of bounceRecoveries) {
    console.log('  -', rec.chequeNumber, '| status:', rec.status, '| retailerName:', rec.retailerName, '| parentChequeId:', rec.parentChequeId || 'NONE');
  }
  
  // Also check ones that DO have the flag already
  const withFlag = await cheques.find({ 
    source: 'Bounce Recovery',
    isRecoveryCheque: true
  }).toArray();
  console.log('Already flagged:', withFlag.length);
  
  // Fix 1: Set isRecoveryCheque=true and bounceRecoveryMethod='Cheque' on all source='Bounce Recovery'
  const result = await cheques.updateMany(
    { 
      source: 'Bounce Recovery',
      isRecoveryCheque: { $ne: true }
    },
    { 
      $set: { 
        isRecoveryCheque: true,
        bounceRecoveryMethod: 'Cheque'
      }
    }
  );
  
  console.log('Updated', result.modifiedCount, 'records with isRecoveryCheque: true');
  
  // Fix 2: Fix status - Bounce Recovery cheques from autoCreate had status 'Bounced' wrongly
  // They should be 'Pending' unless they were explicitly bounced with a bouncedAt date
  const wrongStatus = await cheques.updateMany(
    { 
      source: 'Bounce Recovery',
      autoCreated: true,
      status: 'Bounced',
      bouncedAt: { $exists: false }
    },
    { 
      $set: { status: 'Pending' }
    }
  );
  console.log('Fixed', wrongStatus.modifiedCount, 'records with wrong Bounced status -> Pending');
  
  // Fix 3: Try to link parentChequeId where missing
  const unlinked = await cheques.find({
    source: 'Bounce Recovery',
    isRecoveryCheque: true,
    $or: [
      { parentChequeId: { $exists: false } },
      { parentChequeId: null }
    ]
  }).toArray();
  
  console.log('Unlinked bounce recovery cheques (no parentChequeId):', unlinked.length);
  
  // Try to find parent via collectionId -> CashCollection -> bounceReceivedAllocations
  const cashCollections = db.collection('cashcollections');
  let linked = 0;
  
  for (const rec of unlinked) {
    if (rec.collectionId) {
      const collection = await cashCollections.findOne({ _id: rec.collectionId });
      if (collection && collection.bounceReceivedAllocations) {
        const matching = collection.bounceReceivedAllocations.find(
          a => a.chequeNumber === rec.chequeNumber
        );
        if (matching && matching.bouncedChequeId) {
          await cheques.updateOne(
            { _id: rec._id },
            { $set: { parentChequeId: matching.bouncedChequeId } }
          );
          linked++;
          console.log('  Linked', rec.chequeNumber, '->', matching.bouncedChequeId);
        }
      }
    }
  }
  console.log('Linked', linked, 'cheques to their parents');
  
  // Verify final state
  const finalCount = await cheques.countDocuments({ 
    source: 'Bounce Recovery', 
    isRecoveryCheque: true 
  });
  console.log('\nFinal: All Bounce Recovery cheques with isRecoveryCheque=true:', finalCount);
  
  const stillWithoutParent = await cheques.countDocuments({
    source: 'Bounce Recovery',
    isRecoveryCheque: true,
    $or: [
      { parentChequeId: { $exists: false } },
      { parentChequeId: null }
    ]
  });
  console.log('Still without parentChequeId:', stillWithoutParent);
  
  await mongoose.disconnect();
  console.log('Done!');
}

fixRecords().catch(e => { console.error(e); process.exit(1); });
