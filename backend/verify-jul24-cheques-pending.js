/**
 * Read-only verification for the 50 cheques from the Jul 24 correction list.
 * Exits with code 1 if any record is missing, has a wrong amount, or is not Pending.
 */

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import ChequeManagement from './src/models/ChequeManagement.js';
import connectDB from './src/utils/database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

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

async function main() {
  await connectDB();
  const numbers = TARGETS.map((target) => target.chequeNumber);
  const records = await ChequeManagement.find({ chequeNumber: { $in: numbers } })
    .select('chequeNumber amount status')
    .lean();
  const byNumber = new Map(records.map((record) => [record.chequeNumber, record]));

  const missing = TARGETS.filter((target) => !byNumber.has(target.chequeNumber));
  const wrongAmount = TARGETS.filter((target) => {
    const record = byNumber.get(target.chequeNumber);
    return record && Number(record.amount) !== target.amount;
  });
  const notPending = TARGETS.filter((target) => {
    const record = byNumber.get(target.chequeNumber);
    return record && record.status !== 'Pending';
  });
  const pending = TARGETS.length - missing.length - notPending.length;

  console.log(`Requested: ${TARGETS.length}`);
  console.log(`Found: ${records.length}`);
  console.log(`Pending: ${pending}`);
  console.log(`Missing: ${missing.length}`);
  console.log(`Wrong amount: ${wrongAmount.length}`);
  console.log(`Not Pending: ${notPending.length}`);

  if (missing.length) console.log(`Missing numbers: ${missing.map((item) => item.chequeNumber).join(', ')}`);
  if (wrongAmount.length) console.log(`Wrong amount numbers: ${wrongAmount.map((item) => item.chequeNumber).join(', ')}`);
  if (notPending.length) {
    console.log(`Not Pending: ${notPending.map((item) => `${item.chequeNumber}=${byNumber.get(item.chequeNumber).status}`).join(', ')}`);
  }

  process.exitCode = missing.length || wrongAmount.length || notPending.length ? 1 : 0;
}

main()
  .catch((error) => {
    console.error('Verification failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
