/**
 * Bulk ICICI credit received entries for 01-04 Apr 2026.
 *
 * Rules:
 * - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 * - Entry amount comes from the credit received amount
 * - Credit received date comes from the bank / transactional date
 * - Payment mode is ICICI
 * - Add a Payment Received transaction in CreditManagement
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_01to04apr_2026.js         // dry run
 *   node src/scripts/bulkICICIPayments_01to04apr_2026.js --apply // apply changes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';
import { resolveSrv, resolveTxt } from 'dns/promises';
import CreditLedger from '../models/CreditLedger.js';
import { createLedgerEntry } from '../services/creditLedgerService.js';
import { addCreditTransaction } from '../services/creditManagementService.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
const APPLY = process.argv.includes('--apply');

const PAYMENTS = [
  // 01.04.2026
  { invoiceNumber: 'P06INV2601282', amount: 7498, bankDateRaw: '01.04.2026', note: 'SHAH DEVJI HEMRAJ' },
  { invoiceNumber: 'INV-240326-030', amount: 2846, bankDateRaw: '01.04.2026', note: 'KIRSHNA PAAN' },
  { invoiceNumber: 'INV-290326-019', amount: 3450, bankDateRaw: '01.04.2026', note: 'SALMAN' },
  { invoiceNumber: 'INV-300326-042', amount: 2575, bankDateRaw: '01.04.2026', note: 'BARODA' },
  { invoiceNumber: 'INV-300326-040', amount: 3765, bankDateRaw: '01.04.2026', note: 'Bhan Ganga' },
  { invoiceNumber: 'INV-010426-066', amount: 5148, bankDateRaw: '01.04.2026', note: 'Sanjay' },
  { invoiceNumber: 'INV-010426-065', amount: 3892, bankDateRaw: '01.04.2026', note: 'Sanjay' },
  { invoiceNumber: 'INV-010426-022', amount: 600, bankDateRaw: '01.04.2026', note: 'shree krishna fast' },
  { invoiceNumber: 'INV-010426-023', amount: 3048, bankDateRaw: '01.04.2026', note: 'tip top canteen' },
  { invoiceNumber: 'INV-010426-024', amount: 500, bankDateRaw: '01.04.2026', note: 'kishore paper' },
  { invoiceNumber: 'INV-010426-025', amount: 1096, bankDateRaw: '01.04.2026', note: 'raj sweety' },
  { invoiceNumber: 'INV-010426-026', amount: 1267, bankDateRaw: '01.04.2026', note: 'munch and ship' },
  { invoiceNumber: 'INV-010426-028', amount: 2089, bankDateRaw: '01.04.2026', note: 'IMRAN KHAN' },
  { invoiceNumber: 'INV-010426-031', amount: 250, bankDateRaw: '01.04.2026', note: 'Sonu k' },
  { invoiceNumber: 'INV-010426-032', amount: 1056, bankDateRaw: '01.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-010426-033', amount: 1000, bankDateRaw: '01.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-010426-034', amount: 4013, bankDateRaw: '01.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-010426-035', amount: 9008, bankDateRaw: '01.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-010426-036', amount: 5857, bankDateRaw: '01.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-010426-063', amount: 3073, bankDateRaw: '01.04.2026', note: 'Chaudhari' },
  { invoiceNumber: 'INV-010426-037', amount: 579, bankDateRaw: '01.04.2026', note: 'Geekay' },
  { invoiceNumber: 'INV-010426-043', amount: 1955, bankDateRaw: '01.04.2026', note: 'Aman Store' },
  { invoiceNumber: 'INV-010426-044', amount: 1894, bankDateRaw: '01.04.2026', note: 'CONVENY EXPRES' },
  { invoiceNumber: 'INV-010426-049', amount: 11328, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'P03INV2601925', amount: 5797, bankDateRaw: '01.04.2026', note: 'Bhavani Vada Pav Center' },
  { invoiceNumber: 'INV-010426-067', amount: 4579, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-068', amount: 2159, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-069', amount: 400, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-070', amount: 1000, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-071', amount: 796, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-072', amount: 2000, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-073', amount: 1390, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-074', amount: 5702, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-075', amount: 2000, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-010426-076', amount: 1000, bankDateRaw: '01.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-020426-025', amount: 14120, bankDateRaw: '01.04.2026', note: 'Sanjay' },

  // 02.04.2026
  { invoiceNumber: 'IMPORT-12-20251119-8428', amount: 4000, bankDateRaw: '02.04.2026', note: 'ANITA RAMESH' },
  { invoiceNumber: 'INV-310326-007', amount: 2570, bankDateRaw: '02.04.2026', note: 'Stall 26' },
  { invoiceNumber: 'INV-010426-040', amount: 1845, bankDateRaw: '02.04.2026', note: 'Stall 26' },
  { invoiceNumber: 'INV-020426-024', amount: 21000, bankDateRaw: '02.04.2026', note: 'Sanjay' },
  { invoiceNumber: 'INV-020426-017', amount: 2311, bankDateRaw: '02.04.2026', note: 'Rajesh' },
  { invoiceNumber: 'INV-020426-018', amount: 4076, bankDateRaw: '02.04.2026', note: 'Rajesh' },
  { invoiceNumber: 'INV-020426-019', amount: 1886, bankDateRaw: '02.04.2026', note: 'Rajesh' },
  { invoiceNumber: 'INV-020426-011', amount: 1862, bankDateRaw: '02.04.2026', note: 'Babus' },
  { invoiceNumber: 'INV-020426-012', amount: 4322, bankDateRaw: '02.04.2026', note: 'Anita Ramesh' },
  { invoiceNumber: 'INV-030426-004', amount: 2600, bankDateRaw: '02.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-005', amount: 4112, bankDateRaw: '02.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-007', amount: 780, bankDateRaw: '02.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-008', amount: 1234, bankDateRaw: '02.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-009', amount: 1378, bankDateRaw: '02.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-010', amount: 600, bankDateRaw: '02.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-011', amount: 1753, bankDateRaw: '02.04.2026', note: 'Arun' },
  { invoiceNumber: 'P02INV2602089', amount: 3045, bankDateRaw: '02.04.2026', note: 'Jai Hanuman Dairy' },
  { invoiceNumber: 'INV-020426-027', amount: 1016, bankDateRaw: '02.04.2026', note: 'Geekay' },
  { invoiceNumber: 'INV-020426-020', amount: 5500, bankDateRaw: '02.04.2026', note: 'Samundra Bar' },
  { invoiceNumber: 'INV-020426-021', amount: 362, bankDateRaw: '02.04.2026', note: 'Samundra Bar' },

  // 03.04.2026
  { invoiceNumber: 'P06INV2601560', amount: 5759, bankDateRaw: '03.04.2026', note: 'SHAH DEVJI HEMRAJ' },
  { invoiceNumber: 'INV-290326-022', amount: 3182, bankDateRaw: '03.04.2026', note: 'SAI ELECRICAL' },
  { invoiceNumber: 'P03INV2601883', amount: 5478, bankDateRaw: '03.04.2026', note: 'BLUE STAR HOSPITALITY' },
  { invoiceNumber: 'P03INV2601895', amount: 974, bankDateRaw: 'Clear/03.04.2026', note: 'MANOHAR HINDU HOTEL' },
  { invoiceNumber: 'INV-020426-022', amount: 7671, bankDateRaw: '03.04.2026', note: 'Sonu K' },
  { invoiceNumber: 'INV-030426-012', amount: 2000, bankDateRaw: '03.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-013', amount: 2133, bankDateRaw: '03.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-014', amount: 2312, bankDateRaw: '03.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-015', amount: 600, bankDateRaw: '03.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-016', amount: 2916, bankDateRaw: '03.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-017', amount: 2276, bankDateRaw: '03.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-018', amount: 1000, bankDateRaw: '03.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-030426-021', amount: 975, bankDateRaw: '03.04.2026', note: 'Uuiga' },
  { invoiceNumber: 'INV-030426-019', amount: 4606, bankDateRaw: '03.04.2026', note: 'Sanjay' },
  { invoiceNumber: 'INV-030426-023', amount: 1684, bankDateRaw: '03.04.2026', note: 'Swami Samarth Rest' },
  { invoiceNumber: 'INV-030426-024', amount: 400, bankDateRaw: '03.04.2026', note: 'Munch & Ship' },
  { invoiceNumber: 'INV-030426-025', amount: 1295, bankDateRaw: '03.04.2026', note: 'Raj sweety' },
  { invoiceNumber: 'INV-030426-026', amount: 634, bankDateRaw: '03.04.2026', note: 'Munch & Ship' },
  { invoiceNumber: 'INV-030426-027', amount: 5738, bankDateRaw: '03.04.2026', note: 'Imran Khan' },
  { invoiceNumber: 'INV-030426-039', amount: 4138, bankDateRaw: '03.04.2026', note: 'Rajesh' },
  { invoiceNumber: 'INV-030426-040', amount: 2921, bankDateRaw: '03.04.2026', note: 'Rajesh' },
  { invoiceNumber: 'INV-030426-041', amount: 1574, bankDateRaw: '03.04.2026', note: 'Rajesh' },
  { invoiceNumber: 'INV-030426-034', amount: 2185, bankDateRaw: '03.04.2026', note: 'STALL 5' },
  { invoiceNumber: 'INV-030426-047', amount: 4675, bankDateRaw: '03.04.2026', note: 'CAHUDHARI' },

  // 04.04.2026
  { invoiceNumber: 'P03INV2601381', amount: 2917, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'P03INV2601380', amount: 2050, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'P03INV2601507', amount: 3403, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'P03INV2601508', amount: 1469, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'P03INV2601577', amount: 8788, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'P03INV2601576', amount: 4972, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'P03INV2601625', amount: 1578, bankDateRaw: '18.03.2026/04.04.2026', note: 'PRAVINA SNAKS' },
  { invoiceNumber: 'INV-190326-024', amount: 3120, bankDateRaw: '04.04.2026', note: 'RAJU BHAI' },
  { invoiceNumber: 'P03INV2601677', amount: 1461, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'P03INV2601676', amount: 1469, bankDateRaw: '04.04.2026', note: 'PRABHAKAR TEA HOUSE' },
  { invoiceNumber: 'INV-210326-006', amount: 3900, bankDateRaw: '04.04.2026', note: 'RAJU BHAI' },
  { invoiceNumber: 'INV-250326-037', amount: 1000, bankDateRaw: '04.04.2026', note: 'GUPTA BHELPORY' },
  { invoiceNumber: 'INV-260326-014', amount: 2340, bankDateRaw: '04.04.2026', note: 'RAJU BHAI' },
  { invoiceNumber: 'P03INV2601880', amount: 2490, bankDateRaw: '04.04.2026', note: 'JYOTI COLDDRING HOUSE' },
  { invoiceNumber: 'INV-300326-028', amount: 1260, bankDateRaw: '04.04.2026', note: 'Saddguru' },
  { invoiceNumber: 'INV-310326-006', amount: 3120, bankDateRaw: '04.04.2026', note: 'Raju Bhai' },
  { invoiceNumber: 'P02INV2602069', amount: 2098, bankDateRaw: '04.04.2026', note: 'Jyoti M R Foods' },
  { invoiceNumber: 'INV-010426-041', amount: 2340, bankDateRaw: '04.04.2026', note: 'Raju Bhai' },
  { invoiceNumber: 'P03INV2601949', amount: 18816, bankDateRaw: '04.04.2026', note: 'Aurum Foods Private' },
  { invoiceNumber: 'CS-000351', amount: 6800, bankDateRaw: '04.04.2026', note: 'Faizz Sarnobats' },
  { invoiceNumber: 'P03INV2602022', amount: 6570, bankDateRaw: '04.04.2026', note: 'Blue Star Hospitality' },
  { invoiceNumber: 'INV-030426-030', amount: 2306, bankDateRaw: '04.04.2026', note: 'Sonu K' },
  { invoiceNumber: 'INV-040426-001', amount: 4230, bankDateRaw: '04.04.2026', note: 'Sanjay' },
  { invoiceNumber: 'INV-040426-002', amount: 4000, bankDateRaw: '04.04.2026', note: 'Sanjay' },
  { invoiceNumber: 'INV-040426-003', amount: 1000, bankDateRaw: '04.04.2026', note: 'Offer Shoppee' },
  { invoiceNumber: 'INV-040426-011', amount: 5500, bankDateRaw: '04.04.2026', note: 'Manoj' },
  { invoiceNumber: 'INV-040426-013', amount: 3169, bankDateRaw: '04.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-040426-014', amount: 4000, bankDateRaw: '04.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-040426-015', amount: 4000, bankDateRaw: '04.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-040426-016', amount: 800, bankDateRaw: '04.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-040426-017', amount: 1500, bankDateRaw: '04.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-040426-018', amount: 2221, bankDateRaw: '04.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-040426-019', amount: 7415, bankDateRaw: '04.04.2026', note: 'Arun' },
  { invoiceNumber: 'INV-040426-020', amount: 1856, bankDateRaw: '04.04.2026', note: 'Aarey 1/2' },
  { invoiceNumber: 'INV-040426-021', amount: 2893, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-022', amount: 3000, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-023', amount: 1684, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-024', amount: 1868, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-025', amount: 300, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-026', amount: 1468, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-027', amount: 1676, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-028', amount: 86, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-029', amount: 974, bankDateRaw: '04.04.2026', note: 'Gpay' },
  { invoiceNumber: 'INV-040426-040', amount: 2700, bankDateRaw: '04.04.2026', note: 'Big Trumala Medical' },
  { invoiceNumber: 'INV-040426-041', amount: 1300, bankDateRaw: '04.04.2026', note: 'Tip Top Chinese' },
  { invoiceNumber: 'INV-040426-042', amount: 19174, bankDateRaw: '04.04.2026', note: 'Imran' },
  { invoiceNumber: 'INV-040426-031', amount: 3095, bankDateRaw: '04.04.2026', note: 'STALL 5' },
  { invoiceNumber: 'INV-040426-039', amount: 15040, bankDateRaw: '04.04.2026', note: 'Shailesh' }
];

function sanitizeInvoice(raw) {
  return String(raw || '')
    .replace(/\u00A0/g, ' ')
    .replace(/[→📋✏️]/g, '')
    .trim();
}

function parseDateToken(token) {
  const match = String(token).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  return new Date(year, month, day, 12, 0, 0, 0);
}

function parseBankDate(raw) {
  const parts = String(raw || '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);

  const parsed = parts.map(parseDateToken).filter(Boolean);
  if (parsed.length === 0) return null;

  parsed.sort((a, b) => a - b);
  return parsed[parsed.length - 1];
}

function formatAmount(amount) {
  return `INR ${Math.abs(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function dateOnlyRange(date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  const end = new Date(date);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

function extractAtlasOptions(txtRecords) {
  const joined = txtRecords.flat().join('');
  const replicaSetMatch = joined.match(/replicaSet=([^&]+)/i);
  const authSourceMatch = joined.match(/authSource=([^&]+)/i);

  return {
    replicaSet: replicaSetMatch ? replicaSetMatch[1] : null,
    authSource: authSourceMatch ? authSourceMatch[1] : 'admin'
  };
}

function buildDirectMongoUriFromSrv(uri, srvRecords, atlasOptions) {
  const parsed = new URL(uri);
  const username = parsed.username ? encodeURIComponent(decodeURIComponent(parsed.username)) : '';
  const password = parsed.password ? encodeURIComponent(decodeURIComponent(parsed.password)) : '';
  const authPart = username || password ? `${username}:${password}@` : '';
  const hosts = srvRecords.map((record) => `${record.name}:${record.port}`).join(',');
  const dbName = parsed.pathname.replace(/^\//, '');
  const query = new URLSearchParams(parsed.search);

  query.set('tls', 'true');
  query.set('retryWrites', 'true');
  query.set('w', 'majority');
  if (atlasOptions.authSource && !query.has('authSource')) {
    query.set('authSource', atlasOptions.authSource);
  }
  if (atlasOptions.replicaSet && !query.has('replicaSet')) {
    query.set('replicaSet', atlasOptions.replicaSet);
  }

  return `mongodb://${authPart}${hosts}/${dbName}?${query.toString()}`;
}

function buildKnownAtlasFallbackUri(uri) {
  return buildDirectMongoUriFromSrv(uri, [
    { name: 'ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net', port: 27017 },
    { name: 'ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net', port: 27017 },
    { name: 'ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net', port: 27017 }
  ], {
    replicaSet: 'atlas-g0s7ej-shard-0',
    authSource: 'admin'
  });
}

async function connectToMongo() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';

  if (!mongoUri.startsWith('mongodb+srv://')) {
    await mongoose.connect(mongoUri);
    return;
  }

  const atlasHost = new URL(mongoUri).hostname;

  try {
    const srvRecords = await resolveSrv(`_mongodb._tcp.${atlasHost}`);
    const txtRecords = await resolveTxt(atlasHost).catch(() => []);
    const atlasOptions = extractAtlasOptions(txtRecords);
    const directUri = buildDirectMongoUriFromSrv(mongoUri, srvRecords, atlasOptions);

    console.log(`Resolved Atlas seed list for ${atlasHost}`);
    await mongoose.connect(directUri);
    return;
  } catch (error) {
    const directUri = buildKnownAtlasFallbackUri(mongoUri);
    console.log(`Using known Atlas seed list fallback for ${atlasHost}`);
    await mongoose.connect(directUri);
  }
}

async function main() {
  await connectToMongo();
  console.log('Connected to MongoDB');
  console.log(APPLY ? 'APPLY MODE - entries will be created' : 'DRY RUN - no changes will be made');
  console.log('-'.repeat(96));

  let created = 0;
  let skipped = 0;
  let notFound = 0;
  let invalid = 0;
  let failed = 0;

  for (const row of PAYMENTS) {
    const invoiceNumber = sanitizeInvoice(row.invoiceNumber);
    const amount = Number(row.amount || 0);
    const bankDate = parseBankDate(row.bankDateRaw);

    if (!invoiceNumber || amount <= 0 || !bankDate) {
      console.log(`INVALID  invoice=${invoiceNumber || '(blank)'} amount=${row.amount} date=${row.bankDateRaw}`);
      invalid += 1;
      continue;
    }

    const given = await CreditLedger.findOne({
      invoiceNumber,
      transactionType: 'CREDIT_GIVEN'
    })
      .sort({ createdAt: 1 })
      .lean();

    if (!given) {
      console.log(`NOT FOUND  ${invoiceNumber} (${row.note}) - no CREDIT_GIVEN in ledger`);
      notFound += 1;
      continue;
    }

    const { start, end } = dateOnlyRange(bankDate);
    const existing = await CreditLedger.findOne({
      invoiceNumber,
      transactionType: 'CREDIT_RECEIVED',
      paymentMode: 'ICICI',
      amount: -amount,
      transactionDate: { $gte: start, $lte: end }
    }).lean();

    if (existing) {
      console.log(`ALREADY EXISTS  ${invoiceNumber}  ${formatAmount(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      skipped += 1;
      continue;
    }

    if (!APPLY) {
      console.log(`WILL CREATE  ${invoiceNumber}  (${given.customerName})  ${formatAmount(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created += 1;
      continue;
    }

    try {
      await createLedgerEntry({
        customerId: given.customerId,
        customerName: given.customerName,
        customerType: given.customerType,
        transactionType: 'CREDIT_RECEIVED',
        amount: -amount,
        invoiceNumber,
        invoiceDate: given.invoiceDate || bankDate,
        paymentMode: 'ICICI',
        source: 'MANUAL_ADJUSTMENT',
        managerName: given.managerName || '',
        description: `ICICI 4433 GPAY - ${row.note} | INV: ${invoiceNumber}`,
        transactionDate: bankDate,
        createdAt: bankDate
      });

      await addCreditTransaction(
        given.customerType,
        given.customerId,
        {
          transactionType: 'Payment Received',
          amount,
          date: bankDate,
          paymentMethod: 'Online',
          remarks: `ICICI 4433 GPAY - ${row.note} | INV: ${invoiceNumber}`
        },
        null
      );

      console.log(`CREATED  ${invoiceNumber}  (${given.customerName})  ${formatAmount(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created += 1;
    } catch (error) {
      console.log(`ERROR  ${invoiceNumber}  - ${error.message}`);
      failed += 1;
    }
  }

  console.log('-'.repeat(96));
  console.log(`Summary: ${created} ${APPLY ? 'created' : 'to create'} | ${skipped} skipped | ${notFound} not found | ${invalid} invalid | ${failed} failed`);

  if (!APPLY) {
    console.log('\nRun with --apply to insert the entries:');
    console.log('  node src/scripts/bulkICICIPayments_01to04apr_2026.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch((error) => {
  console.error('Script failed:', error);
  process.exit(1);
});