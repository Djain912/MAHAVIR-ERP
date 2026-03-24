import mongoose from "mongoose";
import dotenv from "dotenv";
import Retailer from "./backend/src/models/Retailer.js";
import CreditManagement from "./backend/src/models/CreditManagement.js";
import CreditLedger from "./backend/src/models/CreditLedger.js";
import ChequeManagement from "./backend/src/models/ChequeManagement.js";
import CashCollection from "./backend/src/models/CashCollection.js";
import CashManagement from "./backend/src/models/CashManagement.js";

dotenv.config({ path: "./backend/.env" });
await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);

const targetName = "THE BOMBAY PRESIDENCY RADIO CLUB";
const sourceName = "The Bombay Presidency RADIO CLUB LI";

const target = await Retailer.findOne({ name: targetName }).lean();
const source = await Retailer.findOne({ name: sourceName }).lean();

console.log("target:", target ? { _id: target._id, name: target.name, code: target.code || target.retailerCode } : null);
console.log("source:", source ? { _id: source._id, name: source.name, code: source.code || source.retailerCode } : null);

if (!target || !source) {
  console.log("Missing source/target retailer record");
  await mongoose.disconnect();
  process.exit(0);
}

const sourceId = source._id;
const targetId = target._id;

const impact = {
  CreditManagement_source_partyId: await CreditManagement.countDocuments({ partyId: sourceId }),
  CreditManagement_target_partyId: await CreditManagement.countDocuments({ partyId: targetId }),
  CreditLedger_source_customerId: await CreditLedger.countDocuments({ customerId: sourceId }),
  CreditLedger_source_customerName: await CreditLedger.countDocuments({ customerName: sourceName }),
  CreditLedger_target_customerId: await CreditLedger.countDocuments({ customerId: targetId }),
  ChequeManagement_source_retailerId: await ChequeManagement.countDocuments({ retailerId: sourceId }),
  ChequeManagement_source_retailerName: await ChequeManagement.countDocuments({ retailerName: sourceName }),
  CashManagement_source_retailerId: await CashManagement.countDocuments({ retailerId: sourceId }),
  CashCollection_creditAlloc_shopId: await CashCollection.countDocuments({ "creditAllocations.shopId": sourceId }),
  CashCollection_creditAlloc_shopName: await CashCollection.countDocuments({ "creditAllocations.shopName": sourceName }),
  CashCollection_creditRecv_shopId: await CashCollection.countDocuments({ "creditReceivedAllocations.shopId": sourceId }),
  CashCollection_creditRecv_shopName: await CashCollection.countDocuments({ "creditReceivedAllocations.shopName": sourceName }),
  CashCollection_bounce_shopId: await CashCollection.countDocuments({ "bounceReceivedAllocations.shopId": sourceId }),
  CashCollection_bounce_shopName: await CashCollection.countDocuments({ "bounceReceivedAllocations.shopName": sourceName })
};

console.log("impact:", JSON.stringify(impact, null, 2));

await mongoose.disconnect();
