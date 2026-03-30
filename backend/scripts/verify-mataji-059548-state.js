import mongoose from 'mongoose';
import dotenv from 'dotenv';

import ChequeManagement from '../src/models/ChequeManagement.js';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/mahavir-erp';

async function run() {
  await mongoose.connect(MONGO_URI);
  try {
    const roots = await ChequeManagement.find({
      chequeNumber: '059548',
      retailerName: /mataji stores/i,
      isRecoveryCheque: false
    }).lean();

    console.log(`ROOT_COUNT ${roots.length}`);

    for (const root of roots) {
      console.log('ROOT', JSON.stringify({
        id: String(root._id),
        status: root.status,
        totalRecovered: root.totalRecovered,
        outstanding: root.outstandingAmount,
        bounceFine: root.bounceFine,
        depositDate: root.depositDate,
        createdFrom: root.createdFrom
      }));

      const children = await ChequeManagement.find({ parentChequeId: root._id })
        .sort({ recoveryDate: 1, createdAt: 1 })
        .lean();

      console.log(`CHILDREN_COUNT ${children.length}`);

      for (const child of children) {
        console.log('CHILD', JSON.stringify({
          id: String(child._id),
          method: child.bounceRecoveryMethod,
          status: child.status,
          amount: child.amount,
          recoveryAmount: child.recoveryAmount,
          recoveryDate: child.recoveryDate,
          outstanding: child.outstandingAmount,
          bounceFine: child.bounceFine,
          isRecovery: child.isRecoveryCheque,
          createdFrom: child.createdFrom,
          parent: String(child.parentChequeId)
        }));

        const grandChildren = await ChequeManagement.find({ parentChequeId: child._id }).lean();
        for (const grandChild of grandChildren) {
          console.log('GRANDCHILD', JSON.stringify({
            id: String(grandChild._id),
            status: grandChild.status,
            amount: grandChild.amount,
            depositDate: grandChild.depositDate,
            bouncedAt: grandChild.bouncedAt,
            outstanding: grandChild.outstandingAmount,
            isRecovery: grandChild.isRecoveryCheque,
            createdFrom: grandChild.createdFrom,
            parent: String(grandChild.parentChequeId)
          }));
        }
      }
    }
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
