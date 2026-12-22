import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import router from '../src/routes/creditLedger.js';
import CreditLedger from '../src/models/CreditLedger.js';
import Retailer from '../src/models/Retailer.js';
import Wholesaler from '../src/models/Wholesaler.js';
import CounterSaleCustomer from '../src/models/CounterSaleCustomer.js';
import CashCollection from '../src/models/CashCollection.js';
import { createLedgerEntry } from '../src/services/creditLedgerService.js';
import { invoiceTotals, matchSharedBills, uniqueOwner } from '../src/services/creditReporting.js';

const oldId = new mongoose.Types.ObjectId();
const newId = new mongoose.Types.ObjectId();
const newParty = { customerId: newId, customerName: 'New Party', customerType: 'Retailer' };
const invoice = {
  _id: 'TEST-1', billCount: 1,
  owner: { id: newId, name: 'New Party', type: 'Retailer' },
  parties: [{ id: oldId }, { id: newId }],
  totalGiven: 64500, totalReceived: 64500, bounceReversals: 0, applied: 0
};

function query(result) {
  return { select() { return this; }, session() { return this; }, limit() { return this; }, lean: async () => result };
}

test('a date and amount identify a bank receipt posted under the wrong party on a reused reference', () => {
  const entries = [
    { transactionType: 'CREDIT_GIVEN', customerId: newId, amount: 4481, createdAt: '2026-08-08T12:00:00Z' },
    { transactionType: 'CREDIT_GIVEN', customerId: oldId, amount: 1350, createdAt: '2026-08-24T12:00:00Z' },
    { transactionType: 'CREDIT_RECEIVED', customerId: oldId, amount: -1350, paymentMode: 'CHEQUE' },
    { transactionType: 'CREDIT_RECEIVED', customerId: oldId, amount: -4481, paymentMode: 'UNION', transactionDate: '2026-08-21T06:00:00Z' }
  ];
  assert.deepEqual(matchSharedBills(entries).map(pair => [pair.bill.customerId, pair.inferred]),
    [[oldId, false], [newId, true]]);
  assert.equal(entries[3].customerId, oldId);
  assert.equal(matchSharedBills(entries.slice(0, 3)), null);
  assert.equal(matchSharedBills([...entries.slice(0, 3), { ...entries[3], transactionDate: '2026-08-25T06:00:00Z' }]), null);
  assert.equal(matchSharedBills([...entries.slice(0, 3), { ...entries[3], amount: -4482 }]), null);
});

test('bank import rejects reused references and amounts that would overpay the invoice', async t => {
  const handler = router.stack.find(layer => layer.route?.path === '/import-bank-statement/confirm').route.stack[0].handle;
  t.mock.method(CreditLedger, 'find', ({ invoiceNumber }) => {
    const bill = { ...newParty, amount: 100 };
    return query(invoiceNumber === '+' ? [bill, bill] : [bill]);
  });
  t.mock.method(CreditLedger, 'findOne', () => query(null));
  t.mock.method(CreditLedger, 'aggregate', async () => [
    { _id: 'TEST-1', totalGiven: 100, totalReceived: 75, bounceReversals: 0, applied: 0 }
  ]);
  const create = t.mock.method(CreditLedger, 'create', async () => assert.fail('Invalid receipt must never post'));
  const res = { json(value) { this.body = value; } };
  await handler({ body: { paymentMode: 'ICICI', creditReceivedDate: '2026-12-17',
    rows: [{ invoiceNumber: '+', amount: 10 }, { invoiceNumber: 'TEST-1', amount: 26 }]
  } }, res);
  assert.equal(res.body.data.imported, 0);
  assert.match(res.body.data.errors[0].error, /ambiguous/);
  assert.match(res.body.data.errors[1].error, /exceeds/);
  assert.equal(create.mock.callCount(), 0);
});

test('a single bill owns the payment while ambiguous and unallocated entries stay separate', () => {
  assert.deepEqual(uniqueOwner(invoice), newParty);
  const totals = invoiceTotals(invoice, new Map());
  assert.equal(totals.invoicePartyApplied, true);
  assert.equal(totals.remainingBalance, 0);
  assert.equal(totals.partyConflict, undefined);
  const duplicate = { ...invoice, billCount: 2 };
  assert.equal(uniqueOwner(duplicate), null);
  assert.equal(invoiceTotals(duplicate, new Map()).partyConflict, true);
  assert.equal(uniqueOwner({ ...invoice, _id: null }), null);
  assert.equal(uniqueOwner({ ...invoice, owner: null }), null);
});

test('a subsequent counter-order cheque uses the edited invoice owner and retains the payment details', async t => {
  t.mock.method(CreditLedger, 'find', filter => {
    assert.deepEqual(filter, { invoiceNumber: invoice._id, transactionType: 'CREDIT_GIVEN' });
    return query([newParty]);
  });
  for (const model of [Retailer, Wholesaler, CounterSaleCustomer]) {
    t.mock.method(model, 'find', () => query([]));
  }
  t.mock.method(CreditLedger, 'distinct', async () => [invoice._id]);
  t.mock.method(CreditLedger, 'aggregate', async pipeline =>
    pipeline.at(-1).$group?.balance ? [{ balance: 64500 }] : []);
  t.mock.method(CreditLedger, 'create', async entry => entry);
  t.mock.method(Retailer, 'findByIdAndUpdate', async () => {});
  t.mock.method(CashCollection, 'find', async () => []);
  for (const [transactionType, amount] of [['CREDIT_RECEIVED', -64500], ['CHEQUE_BOUNCE', 64500], ['BILL_CANCELLED', -100]]) {
    const posting = await createLedgerEntry({
      invoiceNumber: invoice._id, customerId: oldId, customerName: 'Old Party', customerType: 'Wholesaler',
      source: 'COUNTER_SALE_BIFURCATION', transactionType, paymentMode: 'CHEQUE', chequeNumber: '123', amount
    });
    assert.equal(posting.customerId, newId);
    assert.equal(posting.customerType, 'Retailer');
    assert.equal(posting.customerName, 'New Party');
    assert.equal(posting.amount, amount);
    assert.equal(posting.chequeNumber, '123');
    assert.equal(posting.runningBalance, 64500 + amount);
  }
});

test('reassignment uses the selected master, scopes all changes to one bill and rejects stale or ambiguous edits', async t => {
  const handler = router.stack.find(layer => layer.route?.path === '/update-invoice-customer').route.stack[0].handle;
  const invoiceNumber = invoice._id;
  const session = {};
  const changes = [];
  const bills = [{ _id: new mongoose.Types.ObjectId(), customerId: oldId }];
  t.mock.method(CreditLedger.db, 'transaction', async callback => callback(session));
  t.mock.method(CreditLedger, 'find', filter => {
    assert.deepEqual(filter, { invoiceNumber, transactionType: 'CREDIT_GIVEN' });
    return query(bills);
  });
  t.mock.method(Retailer, 'findById', () => query({ _id: newId, name: 'New Party' }));
  t.mock.method(CreditLedger, 'updateMany', async (filter, update, options) => {
    assert.equal(options.session, session);
    changes.push({ filter, update });
    return { modifiedCount: 2 };
  });
  const submit = async body => {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; } };
    await handler({ body: { invoiceNumber, password: 'maha', ...body } }, res);
    return res;
  };
  const edit = { newCustomerId: String(newId), previousCustomerId: String(oldId), newCustomerName: 'Wrong name', newCustomerType: 'Wholesaler' };
  assert.equal((await submit({ newCustomerName: 'Unlinked' })).statusCode, 400);
  assert.equal((await submit({ ...edit, previousCustomerId: String(newId) })).statusCode, 409);
  assert.equal((await submit(edit)).body.modifiedCount, 2);
  bills.push({ customerId: newId });
  assert.equal((await submit(edit)).statusCode, 409);
  assert.deepEqual(changes, [{ filter: { invoiceNumber }, update: { $set: newParty } }]);
});
