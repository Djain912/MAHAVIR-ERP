/**
 * Expense Routes
 */

import express from 'express';
import { requireActionPassword } from '../middlewares/actionPassword.js';
import {
  createExpense,
  getAllExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense,
  getDailySummary,
  getMonthlySummary,
  approveExpense,
  rejectExpense,
  getAvailableDenominations
} from '../controllers/expenseController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// CRUD routes
router.post('/', createExpense);
router.get('/', getAllExpenses);
router.get('/summary/daily', getDailySummary);
router.get('/summary/monthly', getMonthlySummary);
router.get('/available-denominations', getAvailableDenominations);
router.get('/:id', getExpenseById);
router.put('/:id', requireActionPassword, updateExpense);
router.delete('/:id', requireActionPassword, deleteExpense);

// Approval routes
router.put('/:id/approve', approveExpense);
router.put('/:id/reject', rejectExpense);

export default router;
