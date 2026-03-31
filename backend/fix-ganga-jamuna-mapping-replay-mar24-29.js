import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';
import CounterSaleCustomer from './src/models/CounterSaleCustomer.js';
import Wholesaler from './src/models/Wholesaler.js';
import { addCreditTransaction, getOrCreateCreditRecord } from './src/services/creditManagementService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const INVOICES = ['CS-000278', 'CS-000296'];
const ORPHAN_PARTY_ID = '69a99eb2302ebe40274ab163';
const REPLAY_TAG = 'REPLAY_FIX_GANGA_JAMUNA_MAR24_29_2026';

function sameDay(a, b) {
  if (!a || !b) return false;
  const d1 = new Date(a);
  const d2 = new Date(b);
  return d1.getUTCFullYear() === d2.getUTCFullYear()
    && d1.getUTCMonth() === d2.getUTCMonth()
    && d1.getUTCDate() === d2.getUTCDate();
}

function hasTxn(cm, { type, amount, date, invoice }) {
  return (cm.transactions || []).some((tx) => {
    const txType = String(tx.transactionType || '').toLowerCase();
    const wantType = String(type || '').toLowerCase();
    const txAmount = Number(tx.amount || 0);
    const wantAmount = Number(amount || 0);
    const txRemarks = String(tx.remarks || '').toLowerCase();

    return txType === wantType
      && Math.abs(txAmount - wantAmount) < 0.0001
      && sameDay(tx.date, date)
      && txRemarks.includes(String(invoice || '').toLowerCase());
  });
}

async function ensureWholesalerMapping(orphanId) {
  const existingById = await Wholesaler.findById(orphanId);
  if (existingById) {
    return existingById;
  }

  const csCustomer = await CounterSaleCustomer.findById(orphanId).lean();
  if (!csCustomer) {
    throw new Error(`CounterSaleCustomer not found for orphan ID ${orphanId}`);
  }

  let target = await Wholesaler.findOne({ phone: csCustomer.phone });
  if (!target) {
    target = await Wholesaler.findOne({ name: new RegExp(`^${csCustomer.name}$`, 'i') });
  }

  if (target) {
    await CreditLedger.updateMany(
      { invoiceNumber: { $in: INVOICES }, customerId: orphanId },
      { $set: { customerId: target._id, customerType: 'Wholesaler', customerName: target.name } }
    );

    await CounterSaleCustomer.updateOne(
      { _id: orphanId },
      { $set: { originalCustomerId: target._id, originalCustomerType: 'Wholesaler' } }
    );

    return target;
  }

  const created = await Wholesaler.create({
    _id: new mongoose.Types.ObjectId(orphanId),
    name: csCustomer.name,
    phone: csCustomer.phone,
    active: true,
    isCounterCustomer: true,
    counterSaleCustomerId: csCustomer._id,
    notes: 'Auto-created to repair orphan party mapping for CS-000278/CS-000296'
  });

  await CounterSaleCustomer.updateOne(
    { _id: orphanId },
    { $set: { originalCustomerId: created._id, originalCustomerType: 'Wholesaler' } }
  );

  return created;
}

async function replayCreditManagement(wholesaler) {
  const cm = await getOrCreateCreditRecord('Wholesaler', wholesaler._id);
  if (!cm) {
    throw new Error('Failed to create/get CreditManagement record for Ganga Jamuna');
  }

  const summary = {
    creditGivenAdded: 0,
    paymentReceivedAdded: 0,
    skippedExisting: 0,
    missingLedger: []
  };

  for (const invoice of INVOICES) {
    const given = await CreditLedger.findOne({
      invoiceNumber: invoice,
      transactionType: 'CREDIT_GIVEN'
    }).sort({ createdAt: 1 }).lean();

    const received = await CreditLedger.findOne({
      invoiceNumber: invoice,
      transactionType: 'CREDIT_RECEIVED',
      paymentMode: 'ICICI',
      description: { $regex: 'ICICI_EXCEL_IMPORT_MAR_24_29_2026', $options: 'i' }
    }).sort({ createdAt: 1 }).lean();

    if (!given || !received) {
      summary.missingLedger.push(invoice);
      continue;
    }

    let latest = await CreditManagement.findById(cm._id).lean();

    const givenAmount = Math.abs(Number(given.amount || 0));
    const givenDate = given.transactionDate || given.createdAt;
    const givenExists = hasTxn(latest, {
      type: 'Credit Given',
      amount: givenAmount,
      date: givenDate,
      invoice
    });

    if (!givenExists) {
      await addCreditTransaction(
        'Wholesaler',
        wholesaler._id,
        {
          transactionType: 'Credit Given',
          amount: givenAmount,
          date: givenDate,
          remarks: `${REPLAY_TAG} | CREDIT_GIVEN | Invoice ${invoice}`
        },
        null
      );
      summary.creditGivenAdded += 1;
    } else {
      summary.skippedExisting += 1;
    }

    latest = await CreditManagement.findById(cm._id).lean();

    const receivedAmount = Math.abs(Number(received.amount || 0));
    const receivedDate = received.transactionDate || received.createdAt;
    const receivedExists = hasTxn(latest, {
      type: 'Payment Received',
      amount: receivedAmount,
      date: receivedDate,
      invoice
    });

    if (!receivedExists) {
      await addCreditTransaction(
        'Wholesaler',
        wholesaler._id,
        {
          transactionType: 'Payment Received',
          amount: receivedAmount,
          paymentMethod: 'Online',
          date: receivedDate,
          remarks: `${REPLAY_TAG} | ICICI | Invoice ${invoice}`
        },
        null
      );
      summary.paymentReceivedAdded += 1;
    } else {
      summary.skippedExisting += 1;
    }
  }

  const finalRecord = await CreditManagement.findById(cm._id)
    .select('partyType partyId partyName totalCreditGiven totalPaymentReceived outstandingBalance')
    .lean();

  return { summary, finalRecord };
}

async function main() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI / MONGO_URI is not configured in backend/.env');
  }

  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');

  const wholesaler = await ensureWholesalerMapping(ORPHAN_PARTY_ID);
  console.log(`Mapped wholesaler: ${wholesaler.name} (${String(wholesaler._id)})`);

  const result = await replayCreditManagement(wholesaler);

  console.log('\n=== REPLAY SUMMARY ===');
  console.log(`Credit Given added: ${result.summary.creditGivenAdded}`);
  console.log(`Payment Received added: ${result.summary.paymentReceivedAdded}`);
  console.log(`Skipped as existing: ${result.summary.skippedExisting}`);
  console.log(`Missing ledger pairs: ${result.summary.missingLedger.length}`);
  if (result.summary.missingLedger.length) {
    console.log(`Missing invoices: ${result.summary.missingLedger.join(', ')}`);
  }

  console.log('\n=== FINAL CREDIT RECORD ===');
  console.log(JSON.stringify({
    partyType: result.finalRecord.partyType,
    partyId: String(result.finalRecord.partyId),
    partyName: result.finalRecord.partyName,
    totalCreditGiven: result.finalRecord.totalCreditGiven,
    totalPaymentReceived: result.finalRecord.totalPaymentReceived,
    outstandingBalance: result.finalRecord.outstandingBalance
  }, null, 2));

  await mongoose.disconnect();
  console.log('\nDone.');
}

main().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
