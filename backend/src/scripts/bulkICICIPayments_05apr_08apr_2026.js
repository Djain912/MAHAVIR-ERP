/**
 * Bulk ICICI credit received entries for 05-08 Apr 2026.
 *
 * Rules:
 * - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 * - Entry amount comes from the credit received amount
 * - Credit received date comes from the bank / transactional date
 * - Payment mode is ICICI
 * - Add a Payment Received transaction in CreditManagement
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_05apr_08apr_2026.js         // dry run
 *   node src/scripts/bulkICICIPayments_05apr_08apr_2026.js --apply // apply changes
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
  { invoiceNumber: 'P03INV2601794', customerName: 'VAIBHAV GEN STORES', amount: 1431, bankDateRaw: '28.03.2026/ 05.04.2026', note: 'ICICI 4433 GPAY/ ICICI 4433 Gpay' },
  { invoiceNumber: 'P03INV2601946', customerName: 'Vaibhav Gen Stores', amount: 1993, bankDateRaw: '05.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'IMPORT-118-20260220-5638', customerName: 'Nitesh', amount: 5638, bankDateRaw: '06.04.2026', note: 'ICICI 4433 Gpay' },
  { invoiceNumber: 'INV-310326-013', customerName: 'SUNIL STORES', amount: 2120, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'P02INV2602114', customerName: 'SUNIL STORE', amount: 1998, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-040426-004', customerName: 'Baroda', amount: 2670, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-040426-007', customerName: 'Siddhivinayak', amount: 4640, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-040426-012', customerName: 'Sonu K', amount: 10001, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-040426-033', customerName: 'Stall 26', amount: 2570, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-036', customerName: 'RAJESH', amount: 2460, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-037', customerName: 'RAJESH', amount: 3729, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-038', customerName: 'PRASHANT ONLINE', amount: 4649, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-039', customerName: 'PRASHANT ONLINE', amount: 2374, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'P04INV2601807', customerName: 'KWIK Combo', amount: 1107, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-041', customerName: 'CHAUDHARI', amount: 1749, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-026', customerName: 'Stall 5', amount: 3140, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-033', customerName: 'STALL 26', amount: 1010, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-008', customerName: 'Arun Online', amount: 5169, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-009', customerName: 'Arun Online', amount: 226, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-010', customerName: 'Arun Online', amount: 1999, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-011', customerName: 'Arun Online', amount: 658, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-012', customerName: 'Arun Online', amount: 1783, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-013', customerName: 'Arun Online', amount: 942, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-014', customerName: 'Arun Online', amount: 1611, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-015', customerName: 'Arun Online', amount: 1363, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-016', customerName: 'Arun Online', amount: 3133, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-017', customerName: 'Arun Online', amount: 3983, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-018', customerName: 'Arun Online', amount: 2164, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-019', customerName: 'Arun Online', amount: 1378, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-020', customerName: 'Arun Online', amount: 3974, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-005', customerName: 'SANJAY', amount: 10000, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-007', customerName: 'SANJAY', amount: 4000, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-002', customerName: 'OFFER SHOPPEE', amount: 1300, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-003', customerName: 'FARID STORE', amount: 15000, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-004', customerName: 'Mau Family', amount: 3015, bankDateRaw: '06.04.2026', note: 'ICICI 4433 GPAY' },

  { invoiceNumber: 'P02INV2602214', customerName: 'Jai Hanuman Dairy', amount: 2074, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-042', customerName: 'GEEKAY', amount: 579, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-044', customerName: 'SHAILESH', amount: 7312, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-022', customerName: 'RAJESH', amount: 5800, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-023', customerName: 'RAJESH', amount: 3000, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-024', customerName: 'RAJESH', amount: 2969, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-025', customerName: 'RAJESH', amount: 2214, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-026', customerName: 'RAJESH', amount: 821, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-019', customerName: 'SONU K', amount: 1851, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-008', customerName: 'Arun Online', amount: 2872, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-009', customerName: 'Arun Online', amount: 3122, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-010', customerName: 'Arun Online', amount: 434, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-011', customerName: 'Arun Online', amount: 1285, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-012', customerName: 'Arun Online', amount: 5488, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-013', customerName: 'Arun Online', amount: 11241, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-014', customerName: 'Arun Online', amount: 3738, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-016', customerName: 'Arun Online', amount: 2000, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-017', customerName: 'Arun Online', amount: 300, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-018', customerName: 'Arun Online', amount: 7, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-001', customerName: 'Ashiya', amount: 2800, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-002', customerName: 'Vulga', amount: 1705, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: null, customerName: 'Chaudhary', amount: 20582, bankDateRaw: '07.04.2026', note: 'ICICI 4433 GPAY' },

  { invoiceNumber: 'INV-210326-012', customerName: 'Wilson College', amount: 1584, bankDateRaw: '23.03.2026/08.04.2026', note: 'ICICI 4433 GPAY/ ICICI 4433 Gpay' },
  { invoiceNumber: 'P03INV2602032', customerName: 'Manohar Hindu Hotel', amount: 1105, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-060426-006', customerName: 'SANJAY', amount: 7809, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-038', customerName: 'STALL 26', amount: 1131, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-015', customerName: 'Arun Online', amount: 1344, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-006', customerName: 'Hotel Ban Ganga', amount: 3520, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-070426-007', customerName: 'MANOJ', amount: 11000, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-044', customerName: 'Stall 5', amount: 2860, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-049', customerName: 'WILSON COLLEGE', amount: 2238, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'P03INV2602146', customerName: 'PRAKASH Lunch Home', amount: 4805, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-033', customerName: 'RAJESH', amount: 2844, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-034', customerName: 'RAJESH', amount: 2710, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-035', customerName: 'RAJESH', amount: 13200, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-036', customerName: 'RAJESH', amount: 3765, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-037', customerName: 'RAJESH', amount: 857, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-038', customerName: 'RAJESH', amount: 2530, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-039', customerName: 'RAJESH', amount: 2530, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-040', customerName: 'RAJESH', amount: 6856, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-041', customerName: 'RAJESH', amount: 1657, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-042', customerName: 'RAJESH', amount: 2750, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'CS-000402', customerName: 'Ganga Jamuna', amount: 6750, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-015', customerName: 'Arun Online', amount: 942, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-016', customerName: 'Arun Online', amount: 2026, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-017', customerName: 'Arun Online', amount: 2391, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-018', customerName: 'Arun Online', amount: 843, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-019', customerName: 'Arun Online', amount: 3247, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-020', customerName: 'Arun Online', amount: 980, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-021', customerName: 'Arun Online', amount: 2410, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-022', customerName: 'Arun Online', amount: 4735, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-023', customerName: 'Arun Online', amount: 1470, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-024', customerName: 'Arun Online', amount: 4500, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-025', customerName: 'Arun Online', amount: 2002, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-027', customerName: 'Arun Online', amount: 2999, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-012', customerName: 'Ninad Energy', amount: 7092, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-013', customerName: 'Surender', amount: 500, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-014', customerName: 'CHAUDHARI', amount: 4323, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-001', customerName: 'SANJAY', amount: 8919, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-002', customerName: 'SANJAY', amount: 1797, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' },
  { invoiceNumber: 'INV-080426-003', customerName: 'SANJAY', amount: 2949, bankDateRaw: '08.04.2026', note: 'ICICI 4433 GPAY' }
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
      console.log(`NOT FOUND  ${invoiceNumber} (${row.customerName}) - no CREDIT_GIVEN in ledger`);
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
        description: `ICICI 4433 GPAY - ${row.customerName} | INV: ${invoiceNumber}`,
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
          remarks: `ICICI 4433 GPAY - ${row.customerName} | INV: ${invoiceNumber}`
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
    console.log('  node src/scripts/bulkICICIPayments_05apr_08apr_2026.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch((error) => {
  console.error('Script failed:', error);
  process.exit(1);
});