import mongoose from 'mongoose';
import dotenv from 'dotenv';

import Retailer from './src/models/Retailer.js';
import ChequeManagement from './src/models/ChequeManagement.js';
import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';
import CashCollection from './src/models/CashCollection.js';

dotenv.config();

async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
  await mongoose.connect(uri);

  const regex = /^GRAND STAR MEDICAL$/i;

  const results = {
    retailer: await Retailer.countDocuments({ name: regex }),
    chequeName: await ChequeManagement.countDocuments({ retailerName: regex }),
    creditLedgerName: await CreditLedger.countDocuments({ customerName: regex }),
    creditMgmtName: await CreditManagement.countDocuments({ partyName: regex }),
    cashCollectionTop: await CashCollection.countDocuments({ creditCustomerName: regex }),
    cashCollectionAlloc: await CashCollection.countDocuments({
      $or: [
        { 'cashAllocations.shopName': regex },
        { 'chequeAllocations.shopName': regex },
        { 'creditAllocations.shopName': regex },
        { 'previousCredits.shopName': regex },
        { 'creditReceivedAllocations.shopName': regex },
        { 'bounceReceivedAllocations.shopName': regex },
        { 'creditPayments.customerName': regex },
        { 'bounceReceivedAllocations.customerName': regex },
        { 'creditReceived.cheques.partyName': regex },
        { 'bounceReceived.cheques.partyName': regex },
      ]
    })
  };

  console.log(JSON.stringify(results, null, 2));
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
