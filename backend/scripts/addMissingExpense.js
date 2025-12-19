/**
 * Migration Script: Add Missing Expense for Collection 693ac8522c438dac234fc975
 * 
 * This collection was created before expense auto-save was implemented.
 * This script retroactively creates the Expense record.
 */

import mongoose from 'mongoose';
import Expense from '../src/models/Expense.js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const COLLECTION_DATA = {
  collectionId: '693ac8522c438dac234fc975',
  driverId: '6903752181ae10c90416cd83',
  collectionDate: new Date('2025-12-11T13:34:09.713Z'),
  dailyExpenseAmount: 200,
  expenseNotes: '',
  verifiedBy: '6903752181ae10c90416cdaa',
  verifiedAt: new Date('2025-12-12T16:36:38.216Z')
};

async function addMissingExpense() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp');
    console.log('✅ Connected to MongoDB');

    // Check if expense already exists for this collection
    const existingExpense = await Expense.findOne({
      collectionReference: COLLECTION_DATA.collectionId
    });

    if (existingExpense) {
      console.log('⚠️  Expense already exists for this collection:');
      console.log({
        expenseId: existingExpense._id,
        amount: existingExpense.amount,
        description: existingExpense.description,
        createdAt: existingExpense.createdAt
      });
      process.exit(0);
    }

    // Create expense record matching auto-save logic
    const expenseData = {
      date: COLLECTION_DATA.collectionDate,
      category: 'Other', // Default category for driver daily expenses
      description: COLLECTION_DATA.expenseNotes || 'Daily driver expense from cash collection',
      amount: COLLECTION_DATA.dailyExpenseAmount,
      paymentMode: 'Cash',
      createdBy: COLLECTION_DATA.driverId,
      collectionReference: COLLECTION_DATA.collectionId,
      status: 'Approved', // Auto-approve driver expenses
      approvedBy: COLLECTION_DATA.driverId,
      approvedAt: COLLECTION_DATA.verifiedAt, // Use verification time as approval time
      remarks: `Retroactively created from cash collection ${COLLECTION_DATA.collectionId} (collection submitted before expense auto-save feature)`
    };

    const expense = await Expense.create(expenseData);

    console.log('✅ Successfully created expense record:');
    console.log({
      expenseId: expense._id,
      collectionId: COLLECTION_DATA.collectionId,
      amount: expense.amount,
      description: expense.description,
      date: expense.date,
      status: expense.status,
      createdAt: expense.createdAt
    });

    console.log('\n📊 Expense Details:');
    console.log('-------------------');
    console.log(`Expense ID:     ${expense._id}`);
    console.log(`Collection ID:  ${COLLECTION_DATA.collectionId}`);
    console.log(`Driver ID:      ${COLLECTION_DATA.driverId}`);
    console.log(`Amount:         ₹${expense.amount}`);
    console.log(`Description:    ${expense.description}`);
    console.log(`Category:       ${expense.category}`);
    console.log(`Payment Mode:   ${expense.paymentMode}`);
    console.log(`Status:         ${expense.status}`);
    console.log(`Date:           ${expense.date}`);
    console.log(`Approved At:    ${expense.approvedAt}`);
    console.log('-------------------');

    console.log('\n✅ Migration complete! You can now view this expense in ExpenseTracking page.');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error creating expense:', error.message);
    console.error(error);
    process.exit(1);
  }
}

// Run the migration
addMissingExpense();
