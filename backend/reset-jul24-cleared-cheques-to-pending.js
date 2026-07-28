/**
 * Reset the cheque entries supplied in the Jul 24 clearance correction list
 * from Cleared back to Pending.
 *
 * Usage:
 *   node reset-jul24-cleared-cheques-to-pending.js --dry-run
 *   node reset-jul24-cleared-cheques-to-pending.js --apply
 */

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import ChequeManagement from './src/models/ChequeManagement.js';
import connectDB from './src/utils/database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const APPLY = process.argv.includes('--apply');
const DRY_RUN = process.argv.includes('--dry-run') || !APPLY;

const TARGETS = [
  ['291866', 3374], ['396198', 3125], ['064890', 66080], ['000538', 843],
  ['550125', 5037], ['004729', 3684], ['042103', 2166], ['011766', 5475],
  ['116784', 3285], ['004544', 9615], ['550273', 5823], ['064889', 4390],
  ['262806', 5045], ['011761', 3241], ['114679', 1464], ['025142', 1232],
  ['413401', 1734], ['065627', 3419], ['956544', 2702], ['298356', 26663],
  ['298357', 26664], ['420945', 8026], ['286956', 12489], ['260772', 6590],
  ['231509', 18763], ['034085', 12935], ['034084', 10950], ['442251', 4217],
  ['016005', 8869], ['009693', 27376], ['184689', 18827], ['010974', 7910],
  ['019380', 12200], ['371448', 2930], ['125718', 9930], ['308214', 7762],
  ['550102', 11811], ['039255', 8744], ['057108', 7225], ['000033', 2543],
  ['007744', 6221], ['391339', 3279], ['009688', 6796], ['649926', 10103],
  ['000240', 10141], ['202746', 1812], ['003932', 17102], ['001119', 2032],
  ['033962', 16424], ['010968', 17522]
].map(([chequeNumber, amount]) => ({ chequeNumber, amount }));

const CORRECTION_REMARKS = 'Reset to Pending per Jul 24 cheque status correction';

async function main() {
  await connectDB();
  console.log(`Connected to MongoDB. ${DRY_RUN ? 'Dry run; no writes.' : 'Applying updates.'}`);

  const numbers = TARGETS.map((target) => target.chequeNumber);
  const cheques = await ChequeManagement.find({ chequeNumber: { $in: numbers } });
  const byNumber = new Map(cheques.map((cheque) => [cheque.chequeNumber, cheque]));

  const missing = TARGETS.filter((target) => !byNumber.has(target.chequeNumber));
  const mismatched = TARGETS.filter((target) => {
    const cheque = byNumber.get(target.chequeNumber);
    return cheque && Number(cheque.amount) !== target.amount;
  });
  const notCleared = TARGETS.filter((target) => {
    const cheque = byNumber.get(target.chequeNumber);
    return cheque && cheque.status !== 'Cleared';
  });

  console.log(`Requested: ${TARGETS.length}; found: ${cheques.length}`);
  console.log(`Currently Cleared: ${TARGETS.length - missing.length - notCleared.length}`);

  if (missing.length || mismatched.length || notCleared.length) {
    console.error('Validation failed; no records were changed.');
    if (missing.length) console.error('Missing:', missing.map((target) => target.chequeNumber).join(', '));
    if (mismatched.length) console.error('Amount mismatch:', mismatched.map((target) => target.chequeNumber).join(', '));
    if (notCleared.length) console.error('Not Cleared:', notCleared.map((target) => `${target.chequeNumber}=${byNumber.get(target.chequeNumber).status}`).join(', '));
    process.exitCode = 1;
    return;
  }

  for (const target of TARGETS) {
    const cheque = byNumber.get(target.chequeNumber);
    console.log(`${target.chequeNumber}: ${cheque.status} -> Pending`);

    if (DRY_RUN) continue;

    cheque.status = 'Pending';
    cheque.clearedAt = undefined;
    cheque.clearedBy = undefined;
    cheque.statusChangeRemarks = CORRECTION_REMARKS;
    cheque._statusChangeDate = new Date();
    await cheque.save();
  }

  if (!DRY_RUN) {
    const remainingCleared = await ChequeManagement.countDocuments({
      chequeNumber: { $in: numbers },
      status: 'Cleared'
    });
    const pendingCount = await ChequeManagement.countDocuments({
      chequeNumber: { $in: numbers },
      status: 'Pending'
    });
    console.log(`Verification: ${pendingCount} Pending, ${remainingCleared} Cleared`);
  }
}

main()
  .catch((error) => {
    console.error('Cheque correction failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
