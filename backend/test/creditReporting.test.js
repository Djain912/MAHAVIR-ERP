import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPartyRows, invoiceTotals, partyLinks, summarizeParties } from '../src/services/creditReporting.js';

const data = {
  records: [], wholesalers: [], counters: [{ _id: 'counter', originalCustomerId: 'a' }],
  retailers: ['a', 'b'].map(_id => ({ _id, active: true, name: 'Same name', phone: '123' }))
};
const postings = (id, amounts) => ({
  _id: { id }, count: 1, type: 'Other', totalGiven: 0, totalReceived: 0,
  bounceReversals: 0, applied: 0, unallocated: 0, ...amounts
});

test('linked receipts count despite different customer types and names do not merge accounts', () => {
  const { rows } = buildPartyRows({ ...data, totals: [
    postings('a', { totalGiven: 100 }),
    postings('counter', { totalReceived: 30 }),
    postings('b', { totalReceived: 27, unallocated: 27 })
  ] }, { partyType: 'Retailer' });
  assert.deepEqual(rows.map(row => row.outstandingBalance), [70, -27]);
  const summary = summarizeParties(rows);
  assert.equal(summary.grossOutstanding, 70);
  assert.equal(summary.creditBalances, 27);
  assert.equal(summary.totalOutstanding, 43);
});

test('a cached balance without postings is flagged and never added to the live total', () => {
  const { rows } = buildPartyRows({ ...data,
    records: ['a', 'b'].map(partyId => ({ partyId, outstandingBalance: 900 })),
    totals: [postings('a', { totalGiven: 18.75 })]
  });
  assert.equal(rows[0].storedBalance, undefined);
  assert.equal(rows[1].storedBalance, 900);
  assert.equal(summarizeParties(rows).totalOutstanding, 18.75);
});

test('advance use and bounced payments offset receipts exactly once', () => {
  const { rows } = buildPartyRows({ ...data, totals: [
    postings('a', { totalGiven: 100, totalReceived: 80, unallocated: 30 }),
    postings('counter', { totalReceived: 20, applied: 20, bounceReversals: 10 })
  ] });
  assert.equal(rows[0].totalPaymentReceived, 70);
  assert.equal(rows[0].advanceBalance, 10);
  assert.equal(rows[0].outstandingBalance, 30);
});

test('invoice overpayment stays signed and only distinct party IDs trigger review', () => {
  const links = partyLinks(data.counters, data.retailers);
  const invoice = { ...postings('a', { totalGiven: 150, totalReceived: 157.5, bounceReversals: 7 }),
    parties: [{ id: 'a' }, { id: 'counter' }] };
  assert.deepEqual(invoiceTotals(invoice, links), { totalAmount: 150, paidAmount: 150.5, remainingBalance: -0.5 });
  invoice.parties.push({ id: 'b' });
  assert.equal(invoiceTotals(invoice, links).partyConflict, true);
});

test('a signed adjustment changes the party and invoice balances equally', () => {
  for (const adjustments of [-3, 3]) {
    const row = postings('a', { totalGiven: 10, adjustments });
    const { rows, links } = buildPartyRows({ ...data, totals: [row] });
    const invoice = invoiceTotals({ ...row, parties: [{ id: 'a' }] }, links);
    assert.equal(rows[0].outstandingBalance, 10 + adjustments);
    assert.equal(invoice.remainingBalance, rows[0].outstandingBalance);
  }
});
