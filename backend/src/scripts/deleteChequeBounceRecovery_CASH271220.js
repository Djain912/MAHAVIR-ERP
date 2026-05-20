/**
 * ONE-TIME DELETE SCRIPT: Remove Cash Recovery CASH-271220 from Cheque 000335
 * 
 * This script:
 * 1. Finds cheque 000335 (Shree Venkateshwar, bounced 25/4/2026)
 * 2. Finds and deletes the recovery entry CASH-271220 (₹6,020 cash recovery from 19/5/2026)
 * 3. Recalculates parent cheque totalRecovered and outstanding
 * 4. Updates parent cheque status if needed
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config({ path: '.env' });

// Import models
import ChequeManagement from '../models/ChequeManagement.js';
import { connectDB } from '../utils/database.js';

const main = async () => {
  try {
    await connectDB();
    console.log('✅ Connected to MongoDB');

    const PARENT_CHEQUE_NUMBER = '000335';
    const RECOVERY_CHEQUE_NUMBER = 'CASH-271220';
    const RECOVERY_AMOUNT = 6020;

    // Step 1: Find parent cheque
    console.log(`\n🔍 Finding parent cheque: ${PARENT_CHEQUE_NUMBER}`);
    const parentCheque = await ChequeManagement.findOne({
      chequeNumber: PARENT_CHEQUE_NUMBER,
      isRecoveryCheque: { $ne: true }
    });

    if (!parentCheque) {
      console.log(`❌ Parent cheque ${PARENT_CHEQUE_NUMBER} not found!`);
      process.exit(1);
    }

    console.log(`✅ Found parent cheque:`);
    console.log(`   Cheque: ${parentCheque.chequeNumber}`);
    console.log(`   Party: ${parentCheque.retailerName}`);
    console.log(`   Amount: ₹${parentCheque.amount}`);
    console.log(`   Bounced Date: ${parentCheque.bouncedAt || parentCheque.depositDate}`);
    console.log(`   Current totalRecovered: ₹${parentCheque.totalRecovered || 0}`);
    console.log(`   Current status: ${parentCheque.status}`);

    // Step 2: Find recovery cheque to delete
    console.log(`\n🔍 Finding recovery cheque: ${RECOVERY_CHEQUE_NUMBER}`);
    const recoveryCheque = await ChequeManagement.findOne({
      chequeNumber: RECOVERY_CHEQUE_NUMBER,
      parentChequeId: parentCheque._id,
      isRecoveryCheque: true
    });

    if (!recoveryCheque) {
      console.log(`❌ Recovery cheque ${RECOVERY_CHEQUE_NUMBER} not found under parent!`);
      console.log(`   Checking if it exists at all...`);
      const anyRecovery = await ChequeManagement.findOne({
        chequeNumber: RECOVERY_CHEQUE_NUMBER
      });
      if (anyRecovery) {
        console.log(`   ⚠️ Found but not linked to parent ${PARENT_CHEQUE_NUMBER}`);
        console.log(`   Found recovery linked to: ${anyRecovery.parentChequeId}`);
      }
      process.exit(1);
    }

    console.log(`✅ Found recovery cheque:`);
    console.log(`   Cheque: ${recoveryCheque.chequeNumber}`);
    console.log(`   Amount: ₹${recoveryCheque.amount}`);
    console.log(`   Method: ${recoveryCheque.bounceRecoveryMethod}`);
    console.log(`   Status: ${recoveryCheque.status}`);
    console.log(`   Recovery Date: ${recoveryCheque.recoveryDate}`);

    // Verify amount matches
    if (Math.abs(recoveryCheque.amount - RECOVERY_AMOUNT) > 0.01) {
      console.log(`\n⚠️ Warning: Recovery amount mismatch!`);
      console.log(`   Expected: ₹${RECOVERY_AMOUNT}`);
      console.log(`   Found: ₹${recoveryCheque.amount}`);
    }

    // Step 3: Delete recovery cheque
    console.log(`\n🗑️  Deleting recovery cheque ${RECOVERY_CHEQUE_NUMBER}...`);
    await ChequeManagement.deleteOne({
      _id: recoveryCheque._id
    });
    console.log(`✅ Recovery cheque deleted`);

    // Step 4: Recalculate parent cheque totals
    console.log(`\n🔄 Recalculating parent cheque recovery totals...`);
    
    const newTotalRecovered = Math.max(0, (parentCheque.totalRecovered || 0) - recoveryCheque.amount);
    const bounceFine = parentCheque.bounceFine || 0;
    const totalWithFine = parentCheque.amount + bounceFine;
    const newOutstanding = totalWithFine - newTotalRecovered;

    console.log(`   Previous totalRecovered: ₹${parentCheque.totalRecovered || 0}`);
    console.log(`   Removing: ₹${recoveryCheque.amount}`);
    console.log(`   New totalRecovered: ₹${newTotalRecovered}`);
    console.log(`   Total with bounce fine: ₹${totalWithFine}`);
    console.log(`   New outstanding: ₹${newOutstanding}`);

    // Determine new status
    let newStatus = parentCheque.status;
    if (newOutstanding > 0 && parentCheque.status === 'Cleared') {
      newStatus = 'Bounced';
      console.log(`   Status: Cleared → Bounced (because outstanding > 0)`);
    } else if (newOutstanding === 0 && parentCheque.status !== 'Cleared') {
      newStatus = 'Cleared';
      console.log(`   Status: ${parentCheque.status} → Cleared (because fully recovered)`);
    } else {
      console.log(`   Status: ${parentCheque.status} (unchanged)`);
    }

    // Step 5: Update parent cheque
    console.log(`\n📝 Updating parent cheque...`);
    await ChequeManagement.updateOne(
      { _id: parentCheque._id },
      {
        totalRecovered: newTotalRecovered,
        outstandingAmount: Math.max(0, newOutstanding),
        status: newStatus,
        modifiedBy: 'system-cleanup',
        modifiedAt: new Date()
      }
    );

    console.log(`✅ Parent cheque updated`);

    // Step 6: Verify changes
    console.log(`\n✅ VERIFICATION: Fetching updated records...`);
    const updatedParent = await ChequeManagement.findById(parentCheque._id);
    const remainingRecoveries = await ChequeManagement.find({
      parentChequeId: parentCheque._id,
      isRecoveryCheque: true
    });

    console.log(`\n📊 Final State:`);
    console.log(`   Parent Cheque ${updatedParent.chequeNumber}:`);
    console.log(`   - Amount: ₹${updatedParent.amount}`);
    console.log(`   - Bounce Fine: ₹${updatedParent.bounceFine || 0}`);
    console.log(`   - Total Recovered: ₹${updatedParent.totalRecovered}`);
    console.log(`   - Outstanding: ₹${updatedParent.outstandingAmount}`);
    console.log(`   - Status: ${updatedParent.status}`);
    console.log(`   - Remaining recovery records: ${remainingRecoveries.length}`);
    
    if (remainingRecoveries.length > 0) {
      console.log(`   - Remaining recoveries:`);
      remainingRecoveries.forEach(r => {
        console.log(`     • ${r.chequeNumber} (₹${r.amount}, ${r.bounceRecoveryMethod})`);
      });
    }

    // Step 7: Verify deletion
    const deletedCheck = await ChequeManagement.findOne({
      chequeNumber: RECOVERY_CHEQUE_NUMBER
    });

    if (deletedCheck) {
      console.log(`\n❌ ERROR: Recovery cheque still exists!`);
      process.exit(1);
    }

    console.log(`\n✅ SUCCESS: Recovery cheque ${RECOVERY_CHEQUE_NUMBER} has been permanently deleted`);
    console.log(`✅ Parent cheque recovery totals recalculated and status updated`);

    process.exit(0);

  } catch (error) {
    console.error(`\n❌ Error: ${error.message}`);
    console.error(error.stack);
    process.exit(1);
  }
};

main();
