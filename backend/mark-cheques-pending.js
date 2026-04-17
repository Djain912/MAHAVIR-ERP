import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import ChequeManagement from './src/models/ChequeManagement.js';
import connectDB from './src/utils/database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

const CHEQUE_CORRECTIONS = [
  { chequeNumber: '290566', amount: 21227 },
  { chequeNumber: '011580', amount: 3308 },
  { chequeNumber: '132432', amount: 3637 },
  { chequeNumber: '044421', amount: 3057 },
  { chequeNumber: '884824', amount: 7161 },
  { chequeNumber: '062243', amount: 6020 },
  { chequeNumber: '036580', amount: 6000 },
  { chequeNumber: '036579', amount: 6354 },
  { chequeNumber: '008371', amount: 3688 },
  { chequeNumber: '246577', amount: 6985 },
  { chequeNumber: '172576', amount: 2715 },
  { chequeNumber: '015432', amount: 8551 },
  { chequeNumber: '777601', amount: 1939 },
  { chequeNumber: '000225', amount: 5613 },
  { chequeNumber: '360431', amount: 3760 },
  { chequeNumber: '000035', amount: 4594 },
  { chequeNumber: '000034', amount: 4594 },
  { chequeNumber: '876171', amount: 13130 },
  { chequeNumber: '002194', amount: 3735 },
  { chequeNumber: '123134', amount: 4090 },
  { chequeNumber: '041855', amount: 4494 },
  { chequeNumber: '371427', amount: 4315 },
  { chequeNumber: '009431', amount: 8500 },
  { chequeNumber: '406641', amount: 5503 },
  { chequeNumber: '007506', amount: 3695 },
  { chequeNumber: '001043', amount: 5474 },
  { chequeNumber: '541343', amount: 5593 },
  { chequeNumber: '015416', amount: 2716 },
  { chequeNumber: '329998', amount: 6867 },
  { chequeNumber: '538573', amount: 9529 },
  { chequeNumber: '019748', amount: 2148 },
  { chequeNumber: '410238', amount: 7949 },
  { chequeNumber: '485783', amount: 3639 },
  { chequeNumber: '025047', amount: 2251 },
  { chequeNumber: '040152', amount: 1942 },
  { chequeNumber: '573129', amount: 4000 },
  { chequeNumber: '015412', amount: 3872 },
  { chequeNumber: '001446', amount: 4448 },
  { chequeNumber: '258267', amount: 4454 },
  { chequeNumber: '305693', amount: 3788 },
  { chequeNumber: '003687', amount: 20474 },
  { chequeNumber: '032609', amount: 16885 },
  { chequeNumber: '281466', amount: 5013 },
  { chequeNumber: '019742', amount: 2794 },
  { chequeNumber: '000224', amount: 4331 },
  { chequeNumber: '041853', amount: 6622 },
  { chequeNumber: '001006', amount: 4626 },
  { chequeNumber: '009427', amount: 13524 },
  { chequeNumber: '007491', amount: 4436 },
  { chequeNumber: '036271', amount: 11045 },
  { chequeNumber: '036272', amount: 10000 },
  { chequeNumber: '032484', amount: 13568 },
  { chequeNumber: '032466', amount: 16370 }
];

const RESET_REMARKS = 'Reset to pending via bulk database correction';

async function connectMongo() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI or MONGO_URI is not set in backend/.env');
  }

  await connectDB();
}

async function findTargetCheque(entry) {
  const candidates = await ChequeManagement.find({ chequeNumber: entry.chequeNumber }).exec();

  if (candidates.length === 0) {
    return null;
  }

  const exactAmountMatches = candidates.filter((cheque) => Number(cheque.amount) === Number(entry.amount));
  if (exactAmountMatches.length === 1) {
    return exactAmountMatches[0];
  }

  if (exactAmountMatches.length > 1) {
    const depositedMatches = exactAmountMatches.filter((cheque) => cheque.status === 'Deposited');
    if (depositedMatches.length === 1) {
      return depositedMatches[0];
    }

    return exactAmountMatches[0];
  }

  if (candidates.length === 1) {
    return candidates[0];
  }

  const depositedMatches = candidates.filter((cheque) => cheque.status === 'Deposited');
  if (depositedMatches.length === 1) {
    return depositedMatches[0];
  }

  return candidates[0];
}

async function resetChequeToPending(cheque) {
  const now = new Date();

  cheque.status = 'Pending';
  cheque.depositedAt = undefined;
  cheque.depositedBy = undefined;
  cheque.clearedAt = undefined;
  cheque.clearedBy = undefined;
  cheque.bouncedAt = undefined;
  cheque.bouncedBy = undefined;
  cheque.bounceReason = undefined;
  cheque.bounceFine = 0;
  cheque.outstandingAmount = 0;
  cheque.totalRecovered = 0;
  cheque.modifiedBy = undefined;
  cheque.statusChangeRemarks = RESET_REMARKS;
  cheque._statusChangeDate = now;

  await cheque.save();
  return cheque;
}

async function main() {
  try {
    await connectMongo();

    console.log('✅ Connected to MongoDB');
    console.log(DRY_RUN ? '🏁 Dry run enabled; no writes will be made' : '⚡ Live run enabled; records will be updated');
    console.log('');

    const results = [];
    let updated = 0;
    let alreadyPending = 0;
    let missing = 0;

    for (const entry of CHEQUE_CORRECTIONS) {
      const cheque = await findTargetCheque(entry);

      if (!cheque) {
        missing++;
        results.push({ chequeNumber: entry.chequeNumber, amount: entry.amount, status: 'MISSING' });
        console.log(`❌ Not found: ${entry.chequeNumber} | ₹${entry.amount}`);
        continue;
      }

      if (cheque.status === 'Pending') {
        alreadyPending++;
        results.push({ chequeNumber: entry.chequeNumber, amount: entry.amount, status: 'ALREADY_PENDING', id: String(cheque._id) });
        console.log(`↩️ Already pending: ${entry.chequeNumber} | ₹${entry.amount} | ${cheque.retailerName || 'Unknown'}`);
        continue;
      }

      if (DRY_RUN) {
        updated++;
        results.push({ chequeNumber: entry.chequeNumber, amount: entry.amount, status: 'DRY_RUN', id: String(cheque._id), currentStatus: cheque.status });
        console.log(`🏁 Would update: ${entry.chequeNumber} | ₹${entry.amount} | ${cheque.status} -> Pending`);
        continue;
      }

        const previousStatus = cheque.status;
      await resetChequeToPending(cheque);
      updated++;
        results.push({ chequeNumber: entry.chequeNumber, amount: entry.amount, status: 'UPDATED', id: String(cheque._id), previousStatus });
        console.log(`✅ Updated: ${entry.chequeNumber} | ₹${entry.amount} | ${previousStatus} -> Pending`);
    }

    console.log('');
    console.log('════════════════════════════════════════════════════════════');
    console.log('Cheque status correction summary');
    console.log(`Updated: ${updated}`);
    console.log(`Already pending: ${alreadyPending}`);
    console.log(`Missing: ${missing}`);
    console.log('════════════════════════════════════════════════════════════');

    await mongoose.disconnect();
    process.exit(missing > 0 ? 1 : 0);
  } catch (error) {
    console.error('❌ Failed to update cheque statuses:', error.message);
    try {
      await mongoose.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
    process.exit(1);
  }
}

main();