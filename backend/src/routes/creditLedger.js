/**
 * Credit Ledger Routes
 * API endpoints for credit ledger management
 */

import express from 'express';
import multer from 'multer';
import CreditLedger from '../models/CreditLedger.js';
import { ledgerPartyStages, creditSums, netReceived, roundMoney } from '../services/creditReporting.js';
import CreditManagement from '../models/CreditManagement.js';
import CashCollection from '../models/CashCollection.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import CounterSaleCustomer from '../models/CounterSaleCustomer.js';
import { addCreditTransaction, reverseBillCancellation } from '../services/creditManagementService.js';
import {
  createLedgerEntry,
  getCustomerLedger,
  getInvoiceDetails,
  getDriverWiseCreditSummary,
  handleChequeBounce,
  getCreditSummary,
  getOutstandingInvoices,
  getPaidInvoices,
  allocatePaymentToInvoices,
  getCustomerOutstandingInvoices,
  getDayWiseInvoiceReport
} from '../services/creditLedgerService.js';

const router = express.Router();
const statementUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

const BANK_STATEMENT_IMPORT_TAG = 'BANK_STATEMENT_UI_IMPORT_V1';

const normalizeText = (value) => String(value || '').replace(/\u00a0/g, ' ').trim();
const normalizeInvoice = (value) => normalizeText(value).replace(/\s+/g, '');
const parseNumber = (value) => {
  const cleaned = String(value || '').replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
};

const toDateAtISTMorningUTC = (dateText) => {
  const normalized = normalizeText(dateText);
  const base = normalized.split(' ')[0];
  const slashMatch = base.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, dd, mm, yyyy] = slashMatch;
    return new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), 6, 0, 0));
  }

  const dotMatch = base.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dotMatch) {
    const [, dd, mm, yyyy] = dotMatch;
    return new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), 6, 0, 0));
  }

  const dt = new Date(normalized);
  if (!Number.isNaN(dt.getTime())) {
    return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), 6, 0, 0));
  }

  return null;
};

const normalizeHeader = (header) => normalizeText(header).toLowerCase().replace(/[^a-z0-9]/g, '');

const findHeaderKey = (headers, candidates) => {
  const normalizedMap = new Map(headers.map((h) => [normalizeHeader(h), h]));
  for (const candidate of candidates) {
    const key = normalizedMap.get(candidate);
    if (key) return key;
  }
  return null;
};

const formatInr = (value) => `₹${Math.abs(value || 0).toLocaleString('en-IN')}`;

const normalizeImportPaymentMode = (value) => {
  const v = normalizeText(value).toUpperCase();
  if (v === 'ICICI') return 'ICICI';
  if (v === 'UNION' || v === 'UNION BANK') return 'UNION';
  if (v === 'OTHER') return 'OTHER';
  return null;
};

const escapeSearch = text => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findInvoiceContext = async invoiceNumber => {
  const bills = await CreditLedger.find({ invoiceNumber, transactionType: 'CREDIT_GIVEN' })
    .limit(2).lean();
  if (bills.length > 1) return { ambiguous: true };
  return bills[0];
};

const getBatchInvoiceBalances = async invoiceNumbers => {
  if (!invoiceNumbers.length) return new Map();
  const agg = await CreditLedger.aggregate([
    { $match: { invoiceNumber: { $in: invoiceNumbers } } },
    { $group: { _id: '$invoiceNumber', ...creditSums } }
  ]);
  return new Map(agg.map(bill => {
    const alreadyPaid = netReceived(bill);
    return [bill._id, { invoiceAmount: bill.totalGiven, alreadyPaid, remainingBalance: bill.totalGiven - alreadyPaid }];
  }));
};

const alreadyImportedBankStatement = async (invoiceNumber, amount, date, paymentMode) => {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setUTCHours(23, 59, 59, 999);

  const existing = await CreditLedger.findOne({
    invoiceNumber,
    transactionType: 'CREDIT_RECEIVED',
    amount: -Math.abs(amount),
    paymentMode,
    transactionDate: { $gte: start, $lte: end },
    description: { $regex: BANK_STATEMENT_IMPORT_TAG, $options: 'i' }
  }).lean();

  return !!existing;
};

const applyBankStatementPayment = async (entry, context, paymentMode, remarkText) => {
  const txDate = entry.creditReceivedDate;
  const importDescription = `${BANK_STATEMENT_IMPORT_TAG} | ${paymentMode} | ${remarkText || '-'} | ${entry.invoiceNumber}`;

  await createLedgerEntry({
    customerId: context.customerId,
    customerName: context.customerName,
    customerType: context.customerType,
    transactionType: 'CREDIT_RECEIVED',
    amount: -Math.abs(entry.amount),
    invoiceNumber: entry.invoiceNumber,
    invoiceDate: context.invoiceDate || txDate,
    paymentMode,
    source: 'COLLECTION_BIFURCATION',
    transactionDate: txDate,
    createdAt: txDate,
    description: importDescription
  });

  if (['Retailer', 'Wholesaler'].includes(context.customerType)) {
    await addCreditTransaction(
      context.customerType,
      context.customerId,
      {
        transactionType: 'Payment Received',
        amount: Math.abs(entry.amount),
        paymentMethod: 'Online',
        date: txDate,
        remarks: `${importDescription} | StatementCustomer: ${entry.customerNameFromSheet || '-'}`
      },
      null
    );
  } else {
    const cm = await CreditManagement.findOne({ partyId: context.customerId });
    if (cm) {
      cm.transactions.push({
        transactionType: 'Payment Received',
        amount: Math.abs(entry.amount),
        date: txDate,
        paymentMethod: 'Online',
        remarks: `${importDescription} | StatementCustomer: ${entry.customerNameFromSheet || '-'}`
      });
      cm.totalPaymentReceived += Math.abs(entry.amount);
      await cm.save();
    }
  }
};

const parseStatementRows = async (buffer) => {
  const { default: XLSX } = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('No worksheet found in uploaded file');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });

  let headerRowIndex = -1;
  let headerRow = [];

  for (let i = 0; i < grid.length; i += 1) {
    const row = Array.isArray(grid[i]) ? grid[i] : [];
    const rowHeaders = row.map((cell) => normalizeText(cell));
    const invoiceKey = findHeaderKey(rowHeaders, ['invoice', 'invoice', 'invoice#', 'invoiceno', 'invoicenumber', 'invoiceid']);
    const amountKey = findHeaderKey(rowHeaders, ['transactionamountinr', 'transactionamount', 'amountinr', 'amount']);
    const crDrKey = findHeaderKey(rowHeaders, ['crdr', 'crordr', 'drcr', 'creditdebit']);

    if (invoiceKey && amountKey && crDrKey) {
      headerRowIndex = i;
      headerRow = rowHeaders;
      break;
    }
  }

  if (headerRowIndex < 0) {
    throw new Error('Required columns missing. Need Invoice #, Cr/Dr, and Transaction Amount(INR).');
  }

  const invoiceKey = findHeaderKey(headerRow, ['invoice', 'invoice#', 'invoiceno', 'invoicenumber', 'invoiceid']);
  const customerNameKey = findHeaderKey(headerRow, ['customername', 'customer', 'outletname', 'partyname', 'shopname']);
  const amountKey = findHeaderKey(headerRow, ['transactionamountinr', 'transactionamount', 'amountinr', 'amount']);
  const crDrKey = findHeaderKey(headerRow, ['crdr', 'crordr', 'drcr', 'creditdebit']);
  const txnIdKey = findHeaderKey(headerRow, ['transactionid', 'txnid', 'utr', 'refno', 'referenceno']);
  const valueDateKey = findHeaderKey(headerRow, ['valuedate', 'value', 'txndate', 'txnposteddate', 'posteddate']);

  const dataRows = grid.slice(headerRowIndex + 1);

  return dataRows
    .map((row, index) => {
      const rowObj = {};
      headerRow.forEach((header, colIndex) => {
        if (!header) return;
        rowObj[header] = row[colIndex];
      });

      return {
        rowNumber: headerRowIndex + index + 2,
        invoiceNumber: normalizeInvoice(rowObj[invoiceKey]),
        customerNameFromSheet: normalizeText(rowObj[customerNameKey]),
        amount: parseNumber(rowObj[amountKey]),
        crDr: normalizeText(rowObj[crDrKey]).toUpperCase(),
        transactionId: normalizeText(rowObj[txnIdKey]),
        valueDateText: normalizeText(rowObj[valueDateKey])
      };
    })
    .filter((row) => row.invoiceNumber || row.customerNameFromSheet || row.amount > 0 || row.crDr);
};

/**
 * @route   POST /api/credit-ledger/import-bank-statement/preview
 * @desc    Parse bank statement and show mapping preview for credit received import
 * @access  Private
 */
router.post('/import-bank-statement/preview', statementUpload.single('statement'), async (req, res) => {
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a statement file (.xlsx/.xls/.csv)'
      });
    }

    const paymentMode = normalizeImportPaymentMode(req.body.paymentMode);
    if (!paymentMode) {
      return res.status(400).json({
        success: false,
        message: 'paymentMode must be ICICI, UNION, or OTHER'
      });
    }

    const creditReceivedDate = toDateAtISTMorningUTC(req.body.creditReceivedDate);
    if (!creditReceivedDate) {
      return res.status(400).json({
        success: false,
        message: 'Valid creditReceivedDate is required (YYYY-MM-DD)'
      });
    }

    const remark = normalizeText(req.body.remark);
    const parsedRows = await parseStatementRows(req.file.buffer);

    const summary = {
      totalRows: parsedRows.length,
      nonCreditRowsSkipped: 0,
      invalidRowsSkipped: 0,
      readyToImport: 0,
      duplicates: 0,
      notFound: 0,
      customerNameMismatches: 0,
      totalImportAmount: 0
    };

    // ── PASS 1: Categorise each row and collect valid invoice numbers ─────────
    // We gather context (CREDIT_GIVEN entry) per invoice, skipping invalid rows.
    // This is still N queries for context lookups + duplicate checks, but we'll
    // replace the per-row balance look-up with a single batch aggregate below.

    const rowMeta = []; // { row, status, reason?, context? }

    for (const row of parsedRows) {
      if (row.crDr !== 'CR') {
        rowMeta.push({ row, status: 'SKIPPED', reason: 'Not a CR row' });
        summary.nonCreditRowsSkipped += 1;
        continue;
      }
      if (!row.invoiceNumber || row.amount <= 0) {
        rowMeta.push({ row, status: 'SKIPPED', reason: 'Invoice or amount invalid' });
        summary.invalidRowsSkipped += 1;
        continue;
      }

      const context = await findInvoiceContext(row.invoiceNumber);
      if (context?.ambiguous || (context && !context.customerId)) {
        rowMeta.push({ row, status: 'SKIPPED', reason: 'No unique invoice owner. Review the reference before importing.' });
        summary.invalidRowsSkipped += 1;
        continue;
      }
      if (!context) {
        rowMeta.push({ row, status: 'NOT_FOUND', reason: 'Invoice not found in CREDIT_GIVEN ledger' });
        summary.notFound += 1;
        continue;
      }

      const isDuplicate = await alreadyImportedBankStatement(row.invoiceNumber, row.amount, creditReceivedDate, paymentMode);
      if (isDuplicate) {
        rowMeta.push({ row, status: 'DUPLICATE', reason: 'Already imported with same invoice/amount/date/mode', context });
        summary.duplicates += 1;
        continue;
      }

      rowMeta.push({ row, status: 'PENDING', context });
    }

    // ── BATCH QUERY: One aggregate for all invoice numbers that need balances ─
    const invoiceNumbersNeeded = [
      ...new Set(
        rowMeta
          .filter(m => (m.status === 'PENDING' || m.status === 'DUPLICATE') && m.row.invoiceNumber)
          .map(m => m.row.invoiceNumber)
      )
    ];
    const balanceMap = await getBatchInvoiceBalances(invoiceNumbersNeeded);

    // ── PASS 2: Build final previewRows using the balance map ─────────────────
    const previewRows = [];

    for (const meta of rowMeta) {
      const { row, status, reason, context } = meta;

      if (status === 'SKIPPED' || status === 'NOT_FOUND') {
        previewRows.push({ ...row, status, reason });
        continue;
      }

      // Get precomputed balance for this invoice (default to zeros if somehow missing)
      const bal = balanceMap.get(row.invoiceNumber) || { invoiceAmount: 0, alreadyPaid: 0, remainingBalance: 0 };

      // Fallback: if aggregate totalGiven is 0, use context.amount from the CREDIT_GIVEN entry directly
      // (mirrors getDayWiseInvoiceReport: `balance?.totalAmount ?? Math.abs(entry.amount || 0)`)
      const invoiceAmount = bal.invoiceAmount > 0 ? bal.invoiceAmount : Math.abs(context.amount || 0);
      const alreadyPaid = bal.alreadyPaid;
      const remainingBalance = invoiceAmount - alreadyPaid;
      const afterBalance = remainingBalance - Math.abs(row.amount); // can be negative (advance/overpay)

      if (status === 'DUPLICATE') {
        previewRows.push({
          ...row,
          status: 'DUPLICATE',
          reason: 'Already imported with same invoice/amount/date/mode',
          mappedCustomerName: context.customerName,
          mappedCustomerType: context.customerType,
          invoiceAmount,
          alreadyPaid,
          remainingBalance,
          afterBalance
        });
        continue;
      }

      if (roundMoney(afterBalance) < 0) {
        previewRows.push({ ...row, status: 'SKIPPED', reason: 'Amount exceeds the remaining invoice balance.',
          mappedCustomerName: context.customerName, invoiceAmount, remainingBalance, afterBalance });
        summary.invalidRowsSkipped += 1;
        continue;
      }
      // Account for earlier rows in this file as well as posted receipts.
      bal.alreadyPaid += Math.abs(row.amount);

      // PENDING → READY
      const nameMismatch = row.customerNameFromSheet && context.customerName
        ? normalizeText(row.customerNameFromSheet).toLowerCase() !== normalizeText(context.customerName).toLowerCase()
        : false;

      if (nameMismatch) summary.customerNameMismatches += 1;
      summary.readyToImport += 1;
      summary.totalImportAmount += Math.abs(row.amount);

      previewRows.push({
        ...row,
        status: 'READY',
        reason: nameMismatch ? 'Invoice matched, customer name mismatch (allowed)' : 'Ready to import',
        mappedCustomerId: context.customerId,
        mappedCustomerName: context.customerName,
        mappedCustomerType: context.customerType,
        customerNameMismatch: nameMismatch,
        invoiceAmount,
        alreadyPaid,
        remainingBalance,
        afterBalance
      });
    }

    res.json({
      success: true,
      data: {
        paymentMode,
        creditReceivedDate: creditReceivedDate.toISOString(),
        remark,
        summary,
        previewRows,
        previewMeta: {
          importTag: BANK_STATEMENT_IMPORT_TAG,
          fileName: req.file.originalname,
          detectedAt: new Date().toISOString()
        }
      }
    });
  } catch (error) {
    console.error('Error previewing bank statement import:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/import-bank-statement/confirm
 * @desc    Confirm bank statement mapping and create CREDIT_RECEIVED entries
 * @access  Private
 */
router.post('/import-bank-statement/confirm', async (req, res) => {
  try {
    const paymentMode = normalizeImportPaymentMode(req.body.paymentMode);
    const creditReceivedDate = toDateAtISTMorningUTC(req.body.creditReceivedDate);
    const remark = normalizeText(req.body.remark);
    const selectedRows = Array.isArray(req.body.rows) ? req.body.rows : [];

    if (!paymentMode) {
      return res.status(400).json({
        success: false,
        message: 'paymentMode must be ICICI, UNION, or OTHER'
      });
    }

    if (!creditReceivedDate) {
      return res.status(400).json({
        success: false,
        message: 'Valid creditReceivedDate is required (YYYY-MM-DD)'
      });
    }

    if (!selectedRows.length) {
      return res.status(400).json({
        success: false,
        message: 'No rows selected for import'
      });
    }

    const summary = {
      requestedRows: selectedRows.length,
      imported: 0,
      duplicates: 0,
      notFound: 0,
      errors: [],
      importedInvoices: [],
      totalImportedAmount: 0
    };

    for (const row of selectedRows) {
      const invoiceNumber = normalizeInvoice(row.invoiceNumber);
      const amount = parseNumber(row.amount);
      const customerNameFromSheet = normalizeText(row.customerNameFromSheet || row.customerName || '');

      if (!invoiceNumber || amount <= 0) {
        summary.errors.push({
          invoiceNumber,
          error: 'Invalid invoice/amount in selected row'
        });
        continue;
      }

      try {
        const context = await findInvoiceContext(invoiceNumber);
        if (!context) {
          summary.notFound += 1;
          continue;
        }

        if (context.ambiguous || !context.customerId ||
            (row.mappedCustomerId && String(context.customerId) !== String(row.mappedCustomerId))) {
          summary.errors.push({ invoiceNumber, error: 'Invoice owner is ambiguous or has changed. Refresh the preview.' });
          continue;
        }
        const duplicate = await alreadyImportedBankStatement(invoiceNumber, amount, creditReceivedDate, paymentMode);
        if (duplicate) {
          summary.duplicates += 1;
          continue;
        }

        const balance = (await getBatchInvoiceBalances([invoiceNumber])).get(invoiceNumber);
        if (!balance || roundMoney(balance.remainingBalance - amount) < 0) {
          summary.errors.push({ invoiceNumber, error: 'Amount exceeds the remaining invoice balance.' });
          continue;
        }
        await applyBankStatementPayment({
          invoiceNumber,
          amount,
          creditReceivedDate,
          customerNameFromSheet
        }, context, paymentMode, remark);

        summary.imported += 1;
        summary.totalImportedAmount += Math.abs(amount);
        summary.importedInvoices.push({
          invoiceNumber,
          customerName: context.customerName,
          amount,
          date: creditReceivedDate.toISOString().slice(0, 10)
        });
      } catch (rowError) {
        summary.errors.push({
          invoiceNumber,
          error: rowError.message
        });
      }
    }

    res.json({
      success: true,
      message: `Imported ${summary.imported} invoices (${formatInr(summary.totalImportedAmount)})`,
      data: summary
    });
  } catch (error) {
    console.error('Error confirming bank statement import:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/entry
 * @desc    Create a credit ledger entry
 * @access  Private
 */
router.post('/entry', async (req, res) => {
  try {
    const ledgerEntry = await createLedgerEntry(req.body);
    res.status(201).json({
      success: true,
      data: ledgerEntry
    });
  } catch (error) {
    console.error('Error creating ledger entry:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/customer/:customerId
 * @desc    Get customer's ledger with filters
 * @access  Private
 */
router.get('/customer/:customerId', async (req, res) => {
  try {
    const { customerId } = req.params;
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      transactionType: req.query.transactionType,
      driverId: req.query.driverId,
      invoiceNumber: req.query.invoiceNumber,
      source: req.query.source
    };

    const result = await getCustomerLedger(customerId, filters);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching customer ledger:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/invoice/:invoiceNumber
 * @desc    Get invoice details with balance
 * @access  Private
 */
router.get('/invoice/:invoiceNumber', async (req, res) => {
  try {
    const { invoiceNumber } = req.params;
    const invoiceDetails = await getInvoiceDetails(invoiceNumber, req.query.billId);
    
    if (!invoiceDetails) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    res.json({
      success: true,
      data: invoiceDetails
    });
  } catch (error) {
    console.error('Error fetching invoice details:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/driver/:driverId
 * @desc    Get driver-wise credit summary
 * @access  Private
 */
router.get('/driver/:driverId', async (req, res) => {
  try {
    const { driverId } = req.params;
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };

    const result = await getDriverWiseCreditSummary(driverId, filters);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching driver credit summary:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/cheque-bounce
 * @desc    Handle cheque bounce with reversal entries
 * @access  Private
 */
router.post('/cheque-bounce', async (req, res) => {
  try {
    const { chequeId, bounceReason, bounceDate, bouncedBy } = req.body;

    if (!chequeId) {
      return res.status(400).json({
        success: false,
        message: 'Cheque ID is required'
      });
    }

    const result = await handleChequeBounce(chequeId, {
      bounceReason,
      bounceDate,
      bouncedBy
    });

    res.json({
      success: true,
      message: 'Cheque bounce processed successfully',
      data: result
    });
  } catch (error) {
    console.error('Error handling cheque bounce:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/summary
 * @desc    Get overall credit summary
 * @access  Private
 */
router.get('/summary', async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      customerType: req.query.customerType
    };

    const summary = await getCreditSummary(filters);
    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Error fetching credit summary:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/all-entries
 * @desc    Get all ledger entries with filters (for All Parties Ledger view)
 * @access  Private
 */
router.get('/all-entries', async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      transactionType,
      paymentMode,
      customerType,
      search,
      bankPaymentStartDate,
      bankPaymentEndDate,
      page = 1,
      limit = 100
    } = req.query;

    // Build query
    const query = {};
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }
    
    // Filter by bank payment date (transactionDate) for ICICI/UNION payments
    if (bankPaymentStartDate || bankPaymentEndDate) {
      query.transactionDate = {};
      if (bankPaymentStartDate) {
        query.transactionDate.$gte = new Date(bankPaymentStartDate);
      }
      if (bankPaymentEndDate) {
        const end = new Date(bankPaymentEndDate);
        end.setHours(23, 59, 59, 999);
        query.transactionDate.$lte = end;
      }
      // Also filter to only show entries that have transactionDate (ICICI/UNION)
      query.transactionDate.$ne = null;
    }
    
    if (transactionType) {
      query.transactionType = transactionType;
    }
    
    if (paymentMode) {
      query.paymentMode = paymentMode;
    }
    
    if (customerType) {
      query.customerType = customerType;
    }
    
    if (search) {
      query.$or = [
        { customerName: { $regex: escapeSearch(search), $options: 'i' } },
        { invoiceNumber: { $regex: escapeSearch(search), $options: 'i' } },
        { description: { $regex: escapeSearch(search), $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const stages = [...await ledgerPartyStages(), { $match: query }];
    const [entries, count] = await Promise.all([
      CreditLedger.aggregate([...stages, { $sort: { createdAt: -1, _id: -1 } }, { $skip: skip }, { $limit: parseInt(limit) }]),
      CreditLedger.aggregate([...stages, { $count: 'total' }])
    ]);
    const total = count[0]?.total || 0;

    res.json({
      success: true,
      data: {
        entries,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      }
    });
  } catch (error) {
    console.error('Error fetching all ledger entries:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/outstanding-invoices
 * @desc    Get all outstanding invoices
 * @access  Private
 */
router.get('/outstanding-invoices', async (req, res) => {
  try {
    const filters = {
      customerId: req.query.customerId,
      customerType: req.query.customerType
    };

    const invoices = await getOutstandingInvoices(filters);
    res.json({
      success: true,
      data: invoices
    });
  } catch (error) {
    console.error('Error fetching outstanding invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/paid-invoices
 * @desc    Get all fully paid invoices
 * @access  Private
 */
router.get('/paid-invoices', async (req, res) => {
  try {
    const filters = {
      customerId: req.query.customerId,
      customerType: req.query.customerType
    };

    const invoices = await getPaidInvoices(filters);
    res.json({
      success: true,
      data: invoices
    });
  } catch (error) {
    console.error('Error fetching paid invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/customer-outstanding/:customerId
 * @desc    Get all outstanding invoices for a specific customer
 * @access  Private
 */
router.get('/customer-outstanding/:customerId', async (req, res) => {
  try {
    const { customerId } = req.params;
    const { customerType } = req.query;

    const result = await getCustomerOutstandingInvoices(customerId, customerType);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching customer outstanding invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/customer-outstanding-pdf/:customerId
 * @desc    Download outstanding invoice report (PDF) for a specific customer
 * @access  Private
 */
router.get('/customer-outstanding-pdf/:customerId', async (req, res) => {
  try {
    const { customerId } = req.params;
    const { customerType } = req.query;

    const result = await getCustomerOutstandingInvoices(customerId, customerType);
    const invoices = result?.invoices || [];

    if (invoices.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No outstanding invoices found'
      });
    }

    const partyName = invoices[0]?.customerName || 'Unknown Party';
    const partyType = invoices[0]?.customerType || customerType || 'Unknown';
    const totalOutstanding = invoices.reduce((sum, inv) => {
      const pending = parseFloat(inv.pendingAmount ?? inv.remainingBalance ?? 0) || 0;
      return sum + pending;
    }, 0);

    const safeName = String(partyName)
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'party';
    const fileDate = new Date().toISOString().split('T')[0];

    const { default: PDFDocument } = await import('pdfkit');
    const doc = new PDFDocument({
      margin: 40,
      size: 'A4',
      bufferPages: true,
      info: {
        Title: 'Outstanding Invoice Report',
        Author: 'Mahavir Enterprise',
        Subject: 'Outstanding Invoices',
        CreationDate: new Date()
      }
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=outstanding-${safeName}-${fileDate}.pdf`);

    doc.pipe(res);

    const totalPaid = invoices.reduce((sum, inv) => {
      const paid = parseFloat(inv.paidAmount ?? inv.creditReceivedAmount ?? 0) || 0;
      return sum + paid;
    }, 0);
    const totalAmountAll = invoices.reduce((sum, inv) => {
      const total = parseFloat(inv.totalAmount ?? inv.invoiceAmount ?? 0) || 0;
      return sum + total;
    }, 0);

    // ============ HEADER SECTION ============
    // Clean, compact header
    doc.fontSize(16).font('Helvetica-Bold').fillColor('#1e293b').text('MAHAVIR ENTERPRISE', 50, 42, { align: 'center', width: 495 });

    const reportTitleY = 65;
    doc.rect(40, reportTitleY, 515, 22).fill('#1e293b');
    doc.fontSize(11).font('Helvetica-Bold').fillColor('#fff').text('OUTSTANDING INVOICE REPORT', 50, reportTitleY + 5, { align: 'center', width: 495 });

    // Report Info — single compact row
    const infoY = 97;
    doc.rect(40, infoY, 515, 22).fill('#f1f5f9').stroke('#e2e8f0');
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b');
    doc.text('Party:', 50, infoY + 7);
    doc.font('Helvetica').fillColor('#374151').text(`${partyName} (${partyType})`, 82, infoY + 7, { width: 200 });
    doc.font('Helvetica-Bold').fillColor('#1e293b').text('Generated:', 295, infoY + 7);
    doc.font('Helvetica').fillColor('#374151').text(new Date().toLocaleDateString('en-IN'), 348, infoY + 7);
    doc.font('Helvetica-Bold').fillColor('#1e293b').text('Invoices:', 420, infoY + 7);
    doc.font('Helvetica').fillColor('#374151').text(String(invoices.length), 464, infoY + 7);

    // Summary — compact single-row bar
    const sumY = 129;
    doc.rect(40, sumY, 515, 24).fill('#f8fafc').stroke('#e2e8f0');
    doc.fontSize(8);

    // Outstanding
    doc.font('Helvetica-Bold').fillColor('#059669').text('Outstanding:', 50, sumY + 4);
    doc.font('Helvetica-Bold').fillColor('#059669').text(`Rs. ${Math.round(totalOutstanding).toLocaleString('en-IN')}`, 50, sumY + 13);

    // Paid
    doc.font('Helvetica-Bold').fillColor('#1e293b').text('Paid:', 220, sumY + 4);
    doc.font('Helvetica-Bold').fillColor('#1e293b').text(`Rs. ${Math.round(totalPaid).toLocaleString('en-IN')}`, 220, sumY + 13);

    // Total Amount
    doc.font('Helvetica-Bold').fillColor('#6b7280').text('Total Amount:', 370, sumY + 4);
    doc.font('Helvetica-Bold').fillColor('#6b7280').text(`Rs. ${Math.round(totalAmountAll).toLocaleString('en-IN')}`, 370, sumY + 13);

    // ============ TABLE SECTION ============
    const drawHeader = (yPos) => {
      doc.rect(40, yPos, 515, 20).fill('#1e293b');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#fff');
      doc.text('Date', 45, yPos + 6);
      doc.text('Invoice #', 110, yPos + 6);
      doc.text('Total (Rs.)', 300, yPos + 6, { width: 70, align: 'right' });
      doc.text('Paid (Rs.)', 380, yPos + 6, { width: 70, align: 'right' });
      doc.text('Pending (Rs.)', 460, yPos + 6, { width: 80, align: 'right' });
      return yPos + 20;
    };

    const drawRow = (inv, yPos, isEven) => {
      if (isEven) {
        doc.rect(40, yPos, 515, 16).fill('#f8fafc');
      }

      const invDate = inv.invoiceDate || inv.createdAt || inv.updatedAt;
      const dateText = invDate ? new Date(invDate).toLocaleDateString('en-IN') : '-';
      const totalAmount = parseFloat(inv.totalAmount ?? inv.invoiceAmount ?? 0) || 0;
      const paidAmount = parseFloat(inv.paidAmount ?? inv.creditReceivedAmount ?? 0) || 0;
      const pendingAmount = parseFloat(inv.pendingAmount ?? inv.remainingBalance ?? 0) || 0;

      doc.fontSize(8).font('Helvetica').fillColor('#374151');
      doc.text(dateText, 45, yPos + 4);
      doc.text(String(inv.invoiceNumber || '-'), 110, yPos + 4);
      doc.text(Math.round(totalAmount).toLocaleString('en-IN'), 300, yPos + 4, { width: 70, align: 'right' });
      doc.text(Math.round(paidAmount).toLocaleString('en-IN'), 380, yPos + 4, { width: 70, align: 'right' });
      doc.text(Math.round(pendingAmount).toLocaleString('en-IN'), 460, yPos + 4, { width: 80, align: 'right' });
      return yPos + 16;
    };

    let y = drawHeader(163);
    let rowIndex = 0;

    for (const invoice of invoices) {
      if (y > 770) {
        doc.addPage();
        y = drawHeader(50);
      }
      y = drawRow(invoice, y, rowIndex % 2 === 0);
      rowIndex += 1;
    }

    doc.moveTo(40, y + 6).lineTo(555, y + 6).stroke('#e2e8f0');
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b');
    doc.text('TOTAL', 110, y + 12);
    doc.text(Math.round(totalAmountAll).toLocaleString('en-IN'), 300, y + 12, { width: 70, align: 'right' });
    doc.text(Math.round(totalPaid).toLocaleString('en-IN'), 380, y + 12, { width: 70, align: 'right' });
    doc.text(Math.round(totalOutstanding).toLocaleString('en-IN'), 460, y + 12, { width: 80, align: 'right' });

    // Footer - page numbers only, no branding clutter
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc.fontSize(8).font('Helvetica').fillColor('#9ca3af').text(
        `Page ${i + 1} of ${range.count}  |  Mahavir Enterprise`,
        40, 805,
        { align: 'center', width: 515 }
      );
    }


    doc.end();
  } catch (error) {
    console.error('Error generating outstanding PDF:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/allocate-payment
 * @desc    Allocate payment to one or more invoices
 * @access  Private
 * @body    {
 *            customerId, customerName, customerType,
 *            paymentMode ('CASH'|'CHEQUE'|'ONLINE'),
 *            totalAmount,
 *            allocations: [{invoiceNumber, amount}, ...],
 *            chequeDetails: {chequeNumber, chequeDate, bankName} (if cheque),
 *            source, description, createdBy
 *          }
 */
router.post('/allocate-payment', async (req, res) => {
  try {
    const {
      customerId,
      customerName,
      customerType,
      paymentMode,
      totalAmount,
      allocations,
      chequeDetails,
      denominations,
      paymentDate,      // Custom date for ICICI/UNION bank payments
      advanceToApply,   // Amount of existing advance balance being applied to invoices
      driverId,
      driverName,
      source,
      collectionId,
      description
    } = req.body;

    console.log('[allocate-payment route] Received denominations:', denominations);
    console.log('[allocate-payment route] Received paymentDate:', paymentDate);
    console.log('[allocate-payment route] advanceToApply:', advanceToApply);

    const createdBy = req.user?._id;
    const safeAllocations = Array.isArray(allocations) ? allocations : [];
    const advanceApplied = parseFloat(advanceToApply || 0);
    const cashAmount = parseFloat(totalAmount || 0);

    if (!customerId || !customerType) {
      return res.status(400).json({ success: false, message: 'Customer ID and type are required' });
    }
    if (!paymentMode) {
      return res.status(400).json({ success: false, message: 'Payment mode is required' });
    }
    if (cashAmount < 0) {
      return res.status(400).json({ success: false, message: 'Payment amount cannot be negative' });
    }
    if (cashAmount === 0 && advanceApplied === 0) {
      return res.status(400).json({ success: false, message: 'Either a payment amount or advance to apply is required' });
    }

    const result = await allocatePaymentToInvoices({
      customerId, customerName, customerType,
      paymentMode,
      totalAmount: cashAmount,
      allocations: safeAllocations,
      chequeDetails,
      denominations,
      paymentDate,
      advanceToApply: advanceApplied,
      driverId, driverName,
      source: source || 'MANUAL_ADJUSTMENT',
      collectionId, description, createdBy
    });

    const allocationCount = safeAllocations.length;
    res.status(201).json({
      success: true,
      message: `Payment processed: ₹${cashAmount} cash${advanceApplied > 0 ? ` + ₹${advanceApplied} advance` : ''} → ${allocationCount} invoice(s)`,
      data: result
    });
  } catch (error) {
    console.error('Error allocating payment to invoices:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   GET /api/credit-ledger/search-invoices
 * @desc    Search invoices by invoice number or customer name for Credit Received allocation
 * @access  Private
 */
router.get('/search-invoices', async (req, res) => {
  try {
    const { search, customerType, limit = 20 } = req.query;
    
    if (!search || search.length < 2) {
      return res.json({
        success: true,
        data: []
      });
    }

    console.log('[GET /search-invoices] Search:', search, 'Type:', customerType);

    // Detect if the search term is a pure numeric amount (e.g. "500", "1500.50")
    const numericSearch = parseFloat(search);
    const isNumericSearch = !isNaN(numericSearch) && numericSearch > 0 && /^\d+(\.\d+)?$/.test(search.trim());

    // Search in CreditLedger for invoices matching search term
    const orConditions = [
      { invoiceNumber: { $regex: escapeSearch(search), $options: 'i' } },
      { customerName: { $regex: escapeSearch(search), $options: 'i' } }
    ];

    // If search term is numeric, match by amount using a small tolerance range
    // to handle floating-point storage differences (e.g. 500 vs 500.00)
    if (isNumericSearch) {
      const tolerance = 0.5;
      orConditions.push({ amount: { $gte: numericSearch - tolerance, $lte: numericSearch + tolerance } });
      // Also check negative amounts (some ledger systems store CREDIT_GIVEN as negative)
      orConditions.push({ amount: { $gte: (-numericSearch) - tolerance, $lte: (-numericSearch) + tolerance } });
    }

    const query = {
      invoiceNumber: { $exists: true, $ne: null, $not: /^CS-/i }, // Exclude counter sale order numbers
      transactionType: 'CREDIT_GIVEN', // Only get credit invoices
      $or: orConditions
    };

    // Filter by customer type if specified (Retailer/Wholesaler only, not CounterSale)
    if (customerType) {
      query.customerType = customerType;
    } else {
      // Default: Only Retailer and Wholesaler, exclude CounterSale
      query.customerType = { $in: ['Retailer', 'Wholesaler'] };
    }

    // When searching by amount, use a higher internal fetch limit so that
    // regex matches on invoice numbers / customer names don't crowd out
    // the amount-matched records before deduplication happens.
    const fetchLimit = isNumericSearch ? 150 : parseInt(limit);

    // Get unique invoices matching search
    const invoices = await CreditLedger.find(query)
      .sort({ createdAt: -1 })
      .limit(fetchLimit)
      .select('invoiceNumber customerName customerId customerType amount driverId driverName managerName createdAt')
      .lean();

    // Deduplicate by invoice number — keep first (most recent) occurrence
    const uniqueInvoiceMap = new Map();
    for (const inv of invoices) {
      if (!uniqueInvoiceMap.has(inv.invoiceNumber)) {
        uniqueInvoiceMap.set(inv.invoiceNumber, inv);
      }
    }
    const uniqueInvoiceNums = [...uniqueInvoiceMap.keys()];

    // Single aggregate to compute ALL invoice balances at once (replaces N+1 getInvoiceBalance calls)
    const balances = await getBatchInvoiceBalances(uniqueInvoiceNums);
    const shared = new Set((await CreditLedger.aggregate([
      { $match: { invoiceNumber: { $in: uniqueInvoiceNums }, transactionType: 'CREDIT_GIVEN' } },
      { $group: { _id: '$invoiceNumber', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ])).map(row => row._id));

    // Build results using the pre-computed balances
    const results = [];
    for (const [invoiceNumber, inv] of uniqueInvoiceMap) {
      const bal = balances.get(invoiceNumber);
      if (shared.has(invoiceNumber) || !bal || roundMoney(bal.remainingBalance) <= 0) continue;
      results.push({
        invoiceNumber,
        customerName: inv.customerName,
        customerId: inv.customerId,
        customerType: inv.customerType,
        invoiceAmount: bal.invoiceAmount,
        paidAmount: bal.alreadyPaid,
        balanceAmount: bal.remainingBalance,
        driverName: inv.driverName,
        managerName: inv.managerName,
        createdAt: inv.createdAt
      });
      if (results.length >= parseInt(limit)) break;
    }

    console.log(`[GET /search-invoices] Found ${results.length} invoices`);

    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    console.error('Error searching invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/invoice-report
 * @desc    Get day-wise invoice report for credit management
 * @access  Private
 */
router.get('/invoice-report', async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      partyType: req.query.partyType,
      search: req.query.search,
      amountSearch: req.query.amountSearch,
      salesmanSearch: req.query.salesmanSearch,
      paymentStatus: req.query.paymentStatus,
      paymentMode: req.query.paymentMode,
      managerSearch: req.query.managerSearch,
      salesmanId: req.query.salesmanId,
      driverId: req.query.driverId,
      excludePaidInvoices: req.query.excludePaidInvoices === 'true',
      includePartySummary: req.query.includePartySummary === 'true',
      bankPaymentStartDate: req.query.bankPaymentStartDate,
      bankPaymentEndDate: req.query.bankPaymentEndDate
    };

    console.log('[GET /invoice-report] Filters:', filters);
    const result = await getDayWiseInvoiceReport(filters);
    
    res.json({
      success: true,
      data: result.data
    });
  } catch (error) {
    console.error('Error fetching invoice report:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/all-entries-pdf
 * @desc    Generate well-structured PDF report for all ledger entries with filters
 * @access  Private
 */
router.get('/all-entries-pdf', async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      transactionType,
      paymentMode,
      customerType,
      search,
      bankPaymentStartDate,
      bankPaymentEndDate
    } = req.query;

    // Build query (same as all-entries)
    const query = {};
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }
    
    if (bankPaymentStartDate || bankPaymentEndDate) {
      query.transactionDate = {};
      if (bankPaymentStartDate) {
        query.transactionDate.$gte = new Date(bankPaymentStartDate);
      }
      if (bankPaymentEndDate) {
        const end = new Date(bankPaymentEndDate);
        end.setHours(23, 59, 59, 999);
        query.transactionDate.$lte = end;
      }
      query.transactionDate.$ne = null;
    }
    
    if (transactionType) {
      query.transactionType = transactionType;
    }
    
    if (paymentMode) {
      query.paymentMode = paymentMode;
    }
    
    if (customerType) {
      query.customerType = customerType;
    }
    
    if (search) {
      query.$or = [
        { customerName: { $regex: escapeSearch(search), $options: 'i' } },
        { invoiceNumber: { $regex: escapeSearch(search), $options: 'i' } },
        { description: { $regex: escapeSearch(search), $options: 'i' } }
      ];
    }

    // Get all matching entries (no pagination for PDF)
    const entries = await CreditLedger.aggregate([
      ...await ledgerPartyStages(), { $match: query },
      { $sort: { customerName: 1, createdAt: 1 } }, { $limit: 5000 }
    ]);

    // Calculate summary
    const summary = {
      totalEntries: entries.length,
      totalDebit: entries.filter(e => e.amount > 0).reduce((sum, e) => sum + e.amount, 0),
      totalCredit: entries.filter(e => e.amount < 0).reduce((sum, e) => sum + Math.abs(e.amount), 0),
      byType: {
        creditGiven: entries.filter(e => e.transactionType === 'CREDIT_GIVEN').length,
        creditReceived: entries.filter(e => e.transactionType === 'CREDIT_RECEIVED').length,
        chequeBounce: entries.filter(e => e.transactionType === 'CHEQUE_BOUNCE').length,
        other: entries.filter(e => !['CREDIT_GIVEN', 'CREDIT_RECEIVED', 'CHEQUE_BOUNCE'].includes(e.transactionType)).length
      },
      byMode: {
        cash: entries.filter(e => e.paymentMode === 'CASH').reduce((sum, e) => sum + Math.abs(e.amount), 0),
        cheque: entries.filter(e => e.paymentMode === 'CHEQUE').reduce((sum, e) => sum + Math.abs(e.amount), 0),
        icici: entries.filter(e => e.paymentMode === 'ICICI').reduce((sum, e) => sum + Math.abs(e.amount), 0),
        union: entries.filter(e => e.paymentMode === 'UNION').reduce((sum, e) => sum + Math.abs(e.amount), 0),
        other: entries.filter(e => e.paymentMode === 'OTHER').reduce((sum, e) => sum + Math.abs(e.amount), 0)
      }
    };

    // Group entries by customer for party-wise ledger
    const partyWiseLedger = {};
    entries.forEach(entry => {
      const partyKey = entry.customerId?.toString() || entry.customerName || 'Unknown';
      if (!partyWiseLedger[partyKey]) {
        partyWiseLedger[partyKey] = {
          customerName: entry.customerName || 'Unknown',
          customerType: entry.customerType || 'N/A',
          entries: [],
          totalDebit: 0,
          totalCredit: 0
        };
      }
      partyWiseLedger[partyKey].entries.push(entry);
      if (entry.amount > 0) {
        partyWiseLedger[partyKey].totalDebit += entry.amount;
      } else {
        partyWiseLedger[partyKey].totalCredit += Math.abs(entry.amount);
      }
    });

    // Create PDF - Professional A4 Portrait format
    const { default: PDFDocument } = await import('pdfkit');
    const doc = new PDFDocument({ 
      margin: 40, 
      size: 'A4',
      bufferPages: true,
      info: {
        Title: 'All Parties Ledger Report',
        Author: 'Mahavir Enterprise',
        Subject: 'Credit Ledger Report',
        CreationDate: new Date()
      }
    });
    
    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=all-parties-ledger-${new Date().toISOString().split('T')[0]}.pdf`
    );

    // Pipe PDF to response
    doc.pipe(res);

    // ============ HEADER SECTION ============
    // Simple, clean, compact header without a heavy box
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#1e293b').text('MAHAVIR ENTERPRISE', 50, 45, { align: 'center', width: 495 });
    doc.fontSize(9).font('Helvetica').fillColor('#4b5563').text('Contact: 0504233283', 50, 65, { align: 'center', width: 495 });
    
    // Report Title with styling
    const reportTitleY = 85;
    doc.rect(40, reportTitleY, 515, 25).fill('#1e293b');
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#fff').text('ALL PARTIES LEDGER REPORT', 50, reportTitleY + 6, { align: 'center', width: 495 });
    
    // Report Info Box
    const infoBoxY = 120;
    doc.rect(40, infoBoxY, 515, 45).fill('#f8fafc').stroke('#e2e8f0');
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#1a1a1a');
    doc.text('Report Generated:', 50, infoBoxY + 8);
    doc.text('Report Period:', 280, infoBoxY + 8);
    doc.font('Helvetica').fillColor('#374151');
    doc.text(new Date().toLocaleString('en-IN'), 50, infoBoxY + 22);
    const periodText = startDate && endDate 
      ? `${new Date(startDate).toLocaleDateString('en-IN')} to ${new Date(endDate).toLocaleDateString('en-IN')}`
      : 'All Time';
    doc.text(periodText, 280, infoBoxY + 22);
    doc.font('Helvetica-Bold').fillColor('#1a1a1a').text('Total Entries:', 450, infoBoxY + 8);
    doc.font('Helvetica').fillColor('#374151').text(summary.totalEntries.toString(), 450, infoBoxY + 22);

    // Filters Applied
    if (transactionType || paymentMode || customerType || search || bankPaymentStartDate) {
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1a1a1a').text('Filters Applied:', 50, 175);
      doc.font('Helvetica').fillColor('#6b7280');
      let filterTexts = [];
      if (transactionType) filterTexts.push(`Type: ${transactionType}`);
      if (paymentMode) filterTexts.push(`Mode: ${paymentMode}`);
      if (customerType) filterTexts.push(`Customer Type: ${customerType}`);
      if (search) filterTexts.push(`Search: "${search}"`);
      if (bankPaymentStartDate) filterTexts.push(`Bank Date: ${new Date(bankPaymentStartDate).toLocaleDateString('en-IN')} - ${new Date(bankPaymentEndDate || bankPaymentStartDate).toLocaleDateString('en-IN')}`);
      doc.text(filterTexts.join(' | '), 115, 175);
    }

    // ============ SUMMARY SECTION ============
    const summaryY = (transactionType || paymentMode || customerType || search || bankPaymentStartDate) ? 190 : 175;
    doc.rect(40, summaryY, 515, 60).stroke('#e2e8f0');
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#1e293b').text('SUMMARY', 50, summaryY + 8);
    
    // Summary Grid
    const sumCol1 = 50, sumCol2 = 180, sumCol3 = 310, sumCol4 = 440;
    const sumRow1 = summaryY + 22;
    
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#059669');
    doc.text('Total Credit Given:', sumCol1, sumRow1);
    doc.font('Helvetica').text(`Rs. ${summary.totalDebit.toLocaleString('en-IN')}`, sumCol1, sumRow1 + 10);
    
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#dc2626');
    doc.text('Total Credit Received:', sumCol2, sumRow1);
    doc.font('Helvetica').text(`Rs. ${summary.totalCredit.toLocaleString('en-IN')}`, sumCol2, sumRow1 + 10);
    
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b');
    doc.text('Net Outstanding:', sumCol3, sumRow1);
    const netOutstanding = summary.totalDebit - summary.totalCredit;
    doc.font('Helvetica').fillColor(netOutstanding >= 0 ? '#059669' : '#dc2626');
    doc.text(`Rs. ${netOutstanding.toLocaleString('en-IN')}`, sumCol3, sumRow1 + 10);
    
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#6b7280');
    doc.text('Total Parties:', sumCol4, sumRow1);
    doc.font('Helvetica').fillColor('#6b7280').text(Object.keys(partyWiseLedger).length.toString(), sumCol4, sumRow1 + 10);
    
    // Payment Mode Summary
    doc.fontSize(7).fillColor('#374151').font('Helvetica');
    doc.text(`Cash: Rs. ${summary.byMode.cash.toLocaleString('en-IN')} | Cheque: Rs. ${summary.byMode.cheque.toLocaleString('en-IN')} | ICICI: Rs. ${summary.byMode.icici.toLocaleString('en-IN')} | Union: Rs. ${summary.byMode.union.toLocaleString('en-IN')}`, sumCol1, summaryY + 46);

    // ============ LEDGER ENTRIES TABLE ============
    let y = summaryY + 70;
    
    // Table Header
    const drawTableHeader = (yPos) => {
      doc.rect(40, yPos, 515, 20).fill('#1e293b');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#fff');
      doc.text('Date', 45, yPos + 6);
      doc.text('Bank Date', 95, yPos + 6);
      doc.text('Description/Invoice', 155, yPos + 6);
      doc.text('Type', 305, yPos + 6);
      doc.text('Debit (Rs.)', 365, yPos + 6);
      doc.text('Credit (Rs.)', 425, yPos + 6);
      doc.text('Mode', 490, yPos + 6);
      return yPos + 20;
    };

    // Draw row
    const drawRow = (entry, yPos, isEven) => {
      // Alternate row background
      if (isEven) {
        doc.rect(40, yPos, 515, 16).fill('#f8fafc');
      }
      
      const entryDate = new Date(entry.createdAt).toLocaleDateString('en-IN');
      const bankDate = entry.transactionDate ? new Date(entry.transactionDate).toLocaleDateString('en-IN') : '-';
      const isDebit = entry.amount > 0;
      const typeLabel = entry.transactionType === 'CREDIT_GIVEN' ? 'Given' : 
                        entry.transactionType === 'CREDIT_RECEIVED' ? 'Received' : 
                        entry.transactionType === 'CHEQUE_BOUNCE' ? 'Bounce' : 
                        (entry.transactionType || '-').substring(0, 8);
      const desc = entry.invoiceNumber 
        ? `Inv: ${entry.invoiceNumber}` 
        : (entry.description || '-').substring(0, 30);

      doc.fontSize(7).font('Helvetica').fillColor('#374151');
      doc.text(entryDate, 45, yPos + 4);
      doc.text(bankDate, 95, yPos + 4);
      doc.text(desc, 155, yPos + 4, { width: 145 });
      doc.text(typeLabel, 305, yPos + 4);
      
      // Debit in green, Credit in red
      if (isDebit) {
        doc.fillColor('#059669').text(Math.abs(entry.amount).toLocaleString('en-IN'), 365, yPos + 4);
      } else {
        doc.fillColor('#374151').text('-', 365, yPos + 4);
      }
      
      if (!isDebit) {
        doc.fillColor('#dc2626').text(Math.abs(entry.amount).toLocaleString('en-IN'), 425, yPos + 4);
      } else {
        doc.fillColor('#374151').text('-', 425, yPos + 4);
      }
      
      doc.fillColor('#374151').text(entry.paymentMode || '-', 490, yPos + 4);
      
      return yPos + 16;
    };

    // Draw party header
    const drawPartyHeader = (partyData, yPos) => {
      doc.rect(40, yPos, 515, 20).fill('#e2e8f0');
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#1e293b');
      doc.text(`${partyData.customerName} (${partyData.customerType})`, 50, yPos + 5);
      doc.fontSize(8).font('Helvetica').fillColor('#059669');
      doc.text(`Dr: Rs. ${partyData.totalDebit.toLocaleString('en-IN')}`, 350, yPos + 5);
      doc.fillColor('#dc2626');
      doc.text(`Cr: Rs. ${partyData.totalCredit.toLocaleString('en-IN')}`, 430, yPos + 5);
      const balance = partyData.totalDebit - partyData.totalCredit;
      doc.fillColor(balance >= 0 ? '#059669' : '#dc2626');
      doc.text(`Bal: Rs. ${balance.toLocaleString('en-IN')}`, 500, yPos + 5);
      return yPos + 20;
    };

    // Process each party
    let rowIndex = 0;
    const parties = Object.values(partyWiseLedger).sort((a, b) => a.customerName.localeCompare(b.customerName));
    
    for (const party of parties) {
      // Check for page break before party header
      if (y > 750) {
        doc.addPage();
        y = 50;
      }
      
      // Party Header
      y = drawPartyHeader(party, y);
      
      // Table Header
      y = drawTableHeader(y);
      
      // Party entries
      for (const entry of party.entries) {
        // Check for page break
        if (y > 780) {
          doc.addPage();
          y = 50;
          y = drawTableHeader(y);
        }
        
        y = drawRow(entry, y, rowIndex % 2 === 0);
        rowIndex++;
      }
      
      // Party total line
      doc.moveTo(40, y).lineTo(555, y).stroke('#e2e8f0');
      y += 15;
    }

    // ============ FOOTER ON LAST PAGE ============
    doc.fontSize(8).font('Helvetica').fillColor('#6b7280');
    doc.text('─'.repeat(80), 40, y + 10, { align: 'center', width: 515 });
    doc.text(`End of Report | Total ${summary.totalEntries} entries across ${Object.keys(partyWiseLedger).length} parties`, 40, y + 25, { align: 'center', width: 515 });
    doc.text('Generated by Mahavir ERP System', 40, y + 40, { align: 'center', width: 515 });

    // Add page numbers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor('#6b7280').text(
        `Page ${i + 1} of ${range.count}`,
        40, 800,
        { align: 'center', width: 515 }
      );
    }

    // Finalize PDF
    doc.end();

  } catch (error) {
    console.error('Error generating ledger PDF:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   DELETE /api/credit-ledger/entry/:id
 * @desc    Delete a ledger entry and remove corresponding allocation from CashCollection
 * @access  Private (Admin)
 */
router.delete('/entry/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // 1. Find the ledger entry
    const ledgerEntry = await CreditLedger.findById(id);
    if (!ledgerEntry) {
      return res.status(404).json({ success: false, message: 'Ledger entry not found' });
    }

    const { customerId, customerType, transactionType, amount, invoiceNumber, collectionId } = ledgerEntry;

    // 2. Remove matching allocation from CashCollection (if collectionId exists)
    if (collectionId) {
      const cashCollection = await CashCollection.findById(collectionId);
      if (cashCollection) {
        let arrayField = null;
        let matchFn = null;
        let cashCollectionChanged = false;

        if (transactionType === 'CREDIT_GIVEN') {
          arrayField = 'creditAllocations';
          matchFn = (alloc) =>
            alloc.shopId?.toString() === customerId?.toString() &&
            alloc.invoiceNumber === invoiceNumber;
        } else if (transactionType === 'CREDIT_RECEIVED') {
          arrayField = 'creditReceivedAllocations';
          matchFn = (alloc) =>
            alloc.shopId?.toString() === customerId?.toString() &&
            alloc.invoiceNumber === invoiceNumber;
        } else if (transactionType === 'CHEQUE_BOUNCE') {
          arrayField = 'bounceReceivedAllocations';
          matchFn = (alloc) =>
            alloc.shopId?.toString() === customerId?.toString();
        } else if (transactionType === 'BILL_CANCELLED') {
          arrayField = 'billCancelledAllocations';
          matchFn = (alloc) =>
            (alloc.orderNumber === invoiceNumber || alloc.counterSaleOrderId === invoiceNumber);

          if (cashCollection.counterSalesCollection?.orders?.length) {
            for (const order of cashCollection.counterSalesCollection.orders) {
              order.billCancelItems = (order.billCancelItems || []).filter((item) => {
                const itemOrderNumber = item.orderNumber || item.billNumber;
                const itemOrderId = item.orderId?.toString?.() || String(item.orderId || '');
                return !(itemOrderNumber === invoiceNumber || itemOrderId === invoiceNumber);
              });
            }
            cashCollection.counterSalesCollection.totalBillCancelAmount = (cashCollection.counterSalesCollection.orders || [])
              .reduce((sum, order) => sum + (Number(order.totalBillCancelAmount) || 0), 0);
            cashCollectionChanged = true;
          }
        }

        if (arrayField && cashCollection[arrayField]) {
          const idx = cashCollection[arrayField].findIndex(matchFn);
          if (idx !== -1) {
            cashCollection[arrayField].splice(idx, 1);
            console.log(`✅ Removed allocation from CashCollection.${arrayField} (collection: ${collectionId})`);
            cashCollectionChanged = true;
          } else {
            console.warn(`⚠️ Could not find matching allocation in CashCollection.${arrayField} for entry ${id}`);
          }
        }

        if (cashCollectionChanged) {
          await cashCollection.save();
        }
      } else {
        console.warn(`⚠️ CashCollection ${collectionId} not found for entry ${id}`);
      }
    }

    if (transactionType === 'BILL_CANCELLED') {
      try {
        await reverseBillCancellation({
          counterSaleOrderId: ledgerEntry.referenceId,
          orderNumber: invoiceNumber,
          collectionId
        }, req.user?._id || null);
      } catch (reverseErr) {
        console.error('⚠️ Failed to reverse bill-cancel credit effects:', reverseErr.message);
      }
    }

    // 3. If CREDIT_RECEIVED, also revert receivedAmount on the original creditAllocation
    if (transactionType === 'CREDIT_RECEIVED' && customerId && invoiceNumber && amount < 0) {
      try {
        const receivedAmount = Math.abs(amount);
        const collections = await CashCollection.find({
          'creditAllocations.shopId': customerId,
          $or: [
            { 'creditAllocations.invoiceNumber': invoiceNumber },
            { 'creditAllocations.billReference.billNumber': invoiceNumber }
          ]
        });
        for (const col of collections) {
          let updated = false;
          for (const creditAlloc of col.creditAllocations) {
            const shopIdMatch = creditAlloc.shopId?.toString() === customerId.toString();
            const invoiceMatch = creditAlloc.invoiceNumber === invoiceNumber ||
                                 creditAlloc.billReference?.billNumber === invoiceNumber;
            if (shopIdMatch && invoiceMatch) {
              creditAlloc.receivedAmount = Math.max(0, (creditAlloc.receivedAmount || 0) - receivedAmount);
              updated = true;
            }
          }
          if (updated) await col.save();
        }
      } catch (syncErr) {
        console.error(`⚠️ Failed to revert creditAllocation receivedAmount:`, syncErr.message);
      }
    }

    // 4. Delete the ledger entry
    await CreditLedger.findByIdAndDelete(id);
    console.log(`🗑️ Deleted CreditLedger entry ${id} (${transactionType}, ₹${amount}, ${invoiceNumber})`);

    // 5. Recalculate running balances for all subsequent entries of this customer
    if (customerId) {
      const subsequentEntries = await CreditLedger.find({
        customerId,
        createdAt: { $gt: ledgerEntry.createdAt }
      }).sort({ createdAt: 1 });

      // Get the balance BEFORE the deleted entry (= deletedEntry.previousBalance)
      let currentBalance = ledgerEntry.previousBalance;

      for (const entry of subsequentEntries) {
        entry.previousBalance = currentBalance;
        entry.runningBalance = currentBalance + entry.amount;
        currentBalance = entry.runningBalance;
        await entry.save();
      }

      // 6. Update customer's totalCreditBalance
      const finalBalance = subsequentEntries.length > 0
        ? subsequentEntries[subsequentEntries.length - 1].runningBalance
        : ledgerEntry.previousBalance;

      if (customerType === 'Retailer' || customerType === 'Wholesaler') {
        const CustomerModel = customerType === 'Retailer' ? Retailer : Wholesaler;
        await CustomerModel.findByIdAndUpdate(customerId, {
          totalCreditBalance: finalBalance,
          lastCreditUpdate: new Date()
        });
      }

      console.log(`📊 Recalculated ${subsequentEntries.length} subsequent entries. New balance: ₹${finalBalance}`);
    }

    res.json({
      success: true,
      message: 'Ledger entry deleted successfully',
      data: {
        deletedEntry: {
          _id: ledgerEntry._id,
          customerName: ledgerEntry.customerName,
          transactionType,
          amount,
          invoiceNumber
        },
        newBalance: customerId
          ? (await CreditLedger.getCurrentBalance(customerId))
          : null
      }
    });

  } catch (error) {
    console.error('Error deleting ledger entry:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   DELETE /api/credit-ledger/payment-group/:collectionId
 * @desc    Delete all CREDIT_RECEIVED entries sharing a collectionId (i.e. one full payment event).
 *          Running balances are recalculated and the deleted entries are returned so the
 *          caller can re-open the payment modal pre-filled (edit flow).
 * @access  Private
 */
router.delete('/payment-group/:collectionId', async (req, res) => {
  try {
    const { collectionId } = req.params;

    // 1. Find all CREDIT_RECEIVED entries that belong to this payment group
    const entries = await CreditLedger.find({
      collectionId,
      transactionType: 'CREDIT_RECEIVED'
    }).sort({ createdAt: 1 });

    if (!entries.length) {
      return res.status(404).json({ success: false, message: 'No entries found for this payment group' });
    }

    const { customerId, customerType } = entries[0];
    const earliestCreatedAt = entries[0].createdAt;
    const startingBalance = entries[0].previousBalance; // balance before first deleted entry

    // 2. For each entry, try to revert creditAllocation receivedAmount (same logic as single delete)
    for (const entry of entries) {
      if (entry.amount < 0 && entry.invoiceNumber) {
        try {
          const receivedAmount = Math.abs(entry.amount);
          const collections = await CashCollection.find({
            'creditAllocations.shopId': customerId,
            $or: [
              { 'creditAllocations.invoiceNumber': entry.invoiceNumber },
              { 'creditAllocations.billReference.billNumber': entry.invoiceNumber }
            ]
          });
          for (const col of collections) {
            let updated = false;
            for (const creditAlloc of col.creditAllocations) {
              const shopIdMatch = creditAlloc.shopId?.toString() === customerId?.toString();
              const invoiceMatch = creditAlloc.invoiceNumber === entry.invoiceNumber ||
                                   creditAlloc.billReference?.billNumber === entry.invoiceNumber;
              if (shopIdMatch && invoiceMatch) {
                creditAlloc.receivedAmount = Math.max(0, (creditAlloc.receivedAmount || 0) - receivedAmount);
                updated = true;
              }
            }
            if (updated) await col.save();
          }
        } catch (revertErr) {
          console.error(`⚠️ Failed to revert receivedAmount for ${entry.invoiceNumber}:`, revertErr.message);
        }
      }
    }

    // 3. Delete all entries in the group
    await CreditLedger.deleteMany({ collectionId, transactionType: 'CREDIT_RECEIVED' });
    console.log(`🗑️ Deleted ${entries.length} entries for payment group ${collectionId}`);

    // 4. Recalculate running balances for subsequent entries of this customer
    if (customerId) {
      const subsequent = await CreditLedger.find({
        customerId,
        createdAt: { $gt: earliestCreatedAt }
      }).sort({ createdAt: 1 });

      let runBal = startingBalance;
      for (const e of subsequent) {
        e.previousBalance = runBal;
        e.runningBalance = runBal + e.amount;
        runBal = e.runningBalance;
        await e.save();
      }

      // Update customer's totalCreditBalance
      const finalBalance = subsequent.length > 0 ? subsequent[subsequent.length - 1].runningBalance : startingBalance;
      if (customerType === 'Retailer' || customerType === 'Wholesaler') {
        const CustomerModel = customerType === 'Retailer' ? Retailer : Wholesaler;
        await CustomerModel.findByIdAndUpdate(customerId, {
          totalCreditBalance: finalBalance,
          lastCreditUpdate: new Date()
        });
      }

      console.log(`📊 Recalculated ${subsequent.length} subsequent entries. Restored balance: ₹${finalBalance}`);
    }

    // 5. Return deleted entries so frontend can pre-fill edit modal
    res.json({
      success: true,
      message: `Payment group deleted: ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} removed`,
      data: {
        deletedCount: entries.length,
        entries: entries.map(e => ({
          invoiceNumber: e.invoiceNumber,
          amount: Math.abs(e.amount),
          paymentMode: e.paymentMode,
          transactionDate: e.transactionDate,
          description: e.description
        })),
        totalAmount: entries.filter(e => e.invoiceNumber).reduce((s, e) => s + Math.abs(e.amount), 0),
        paymentMode: entries[0].paymentMode,
        customerId,
        customerType
      }
    });

  } catch (error) {
    console.error('Error deleting payment group:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   POST /api/credit-ledger/bulk-delete
 * @desc    Bulk delete credit ledger entries, revert CashCollection allocations, revert receivedAmount on creditAllocations, and recalculate running balances for all affected customers.
 * @access  Private (Admin)
 */
router.post('/bulk-delete', async (req, res) => {
  try {
    const { ids, password } = req.body;

    if (password !== 'maha') {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No entry IDs provided for deletion' });
    }

    console.log(`[BulkDelete] Request received to delete ${ids.length} entries`);

    const deletedEntriesLog = [];
    const affectedCustomers = new Map(); // customerId string -> { customerId, customerType, earliestDate }

    // 1. Process deletions one by one
    for (const id of ids) {
      const ledgerEntry = await CreditLedger.findById(id);
      if (!ledgerEntry) {
        console.warn(`[BulkDelete] Entry not found: ${id}`);
        continue;
      }

      const { customerId, customerType, transactionType, amount, invoiceNumber, collectionId, referenceId } = ledgerEntry;

      // Track affected customer and earliest date
      if (customerId) {
        const custIdStr = customerId.toString();
        const existing = affectedCustomers.get(custIdStr);
        if (!existing || new Date(ledgerEntry.createdAt) < new Date(existing.earliestDate)) {
          affectedCustomers.set(custIdStr, {
            customerId,
            customerType,
            earliestDate: ledgerEntry.createdAt
          });
        }
      }

      // Revert matching allocation from CashCollection (same logic as single delete)
      if (collectionId) {
        const cashCollection = await CashCollection.findById(collectionId);
        if (cashCollection) {
          let arrayField = null;
          let matchFn = null;
          let cashCollectionChanged = false;

          if (transactionType === 'CREDIT_GIVEN') {
            arrayField = 'creditAllocations';
            matchFn = (alloc) =>
              alloc.shopId?.toString() === customerId?.toString() &&
              alloc.invoiceNumber === invoiceNumber;
          } else if (transactionType === 'CREDIT_RECEIVED') {
            arrayField = 'creditReceivedAllocations';
            matchFn = (alloc) =>
              alloc.shopId?.toString() === customerId?.toString() &&
              alloc.invoiceNumber === invoiceNumber;
          } else if (transactionType === 'CHEQUE_BOUNCE') {
            arrayField = 'bounceReceivedAllocations';
            matchFn = (alloc) =>
              alloc.shopId?.toString() === customerId?.toString();
          } else if (transactionType === 'BILL_CANCELLED') {
            arrayField = 'billCancelledAllocations';
            matchFn = (alloc) =>
              (alloc.orderNumber === invoiceNumber || alloc.counterSaleOrderId === invoiceNumber);

            if (cashCollection.counterSalesCollection?.orders?.length) {
              for (const order of cashCollection.counterSalesCollection.orders) {
                order.billCancelItems = (order.billCancelItems || []).filter((item) => {
                  const itemOrderNumber = item.orderNumber || item.billNumber;
                  const itemOrderId = item.orderId?.toString?.() || String(item.orderId || '');
                  return !(itemOrderNumber === invoiceNumber || itemOrderId === invoiceNumber);
                });
              }
              cashCollection.counterSalesCollection.totalBillCancelAmount = (cashCollection.counterSalesCollection.orders || [])
                .reduce((sum, order) => sum + (Number(order.totalBillCancelAmount) || 0), 0);
              cashCollectionChanged = true;
            }
          }

          if (arrayField && cashCollection[arrayField]) {
            const idx = cashCollection[arrayField].findIndex(matchFn);
            if (idx !== -1) {
              cashCollection[arrayField].splice(idx, 1);
              cashCollectionChanged = true;
            }
          }

          if (cashCollectionChanged) {
            await cashCollection.save();
          }
        }
      }

      if (transactionType === 'BILL_CANCELLED') {
        try {
          await reverseBillCancellation({
            counterSaleOrderId: referenceId,
            orderNumber: invoiceNumber,
            collectionId
          }, req.user?._id || null);
        } catch (reverseErr) {
          console.error(`[BulkDelete] Failed to reverse bill-cancel credit effects for ${id}:`, reverseErr.message);
        }
      }

      // Revert receivedAmount on the original creditAllocation
      if (transactionType === 'CREDIT_RECEIVED' && customerId && invoiceNumber && amount < 0) {
        try {
          const receivedAmount = Math.abs(amount);
          const collections = await CashCollection.find({
            'creditAllocations.shopId': customerId,
            $or: [
              { 'creditAllocations.invoiceNumber': invoiceNumber },
              { 'creditAllocations.billReference.billNumber': invoiceNumber }
            ]
          });
          for (const col of collections) {
            let updated = false;
            for (const creditAlloc of col.creditAllocations) {
              const shopIdMatch = creditAlloc.shopId?.toString() === customerId.toString();
              const invoiceMatch = creditAlloc.invoiceNumber === invoiceNumber ||
                                   creditAlloc.billReference?.billNumber === invoiceNumber;
              if (shopIdMatch && invoiceMatch) {
                creditAlloc.receivedAmount = Math.max(0, (creditAlloc.receivedAmount || 0) - receivedAmount);
                updated = true;
              }
            }
            if (updated) await col.save();
          }
        } catch (syncErr) {
          console.error(`[BulkDelete] Failed to revert creditAllocation receivedAmount for ${id}:`, syncErr.message);
        }
      }

      // Delete the entry
      await CreditLedger.findByIdAndDelete(id);
      deletedEntriesLog.push({
        _id: id,
        customerName: ledgerEntry.customerName,
        transactionType,
        amount,
        invoiceNumber
      });
    }

    console.log(`[BulkDelete] Deleted ${deletedEntriesLog.length} entries. Recalculating running balances...`);

    // 2. Recalculate subsequent entries and customer model totals for each affected customer
    for (const [custIdStr, info] of affectedCustomers.entries()) {
      const { customerId, customerType, earliestDate } = info;

      // Find the entry immediately BEFORE the earliest deleted entry of this customer
      const prevEntry = await CreditLedger.findOne({
        customerId,
        createdAt: { $lt: earliestDate }
      }).sort({ createdAt: -1 });

      const startingBalance = prevEntry ? prevEntry.runningBalance : 0;

      // Fetch all remaining entries for this customer from earliestDate onwards, sorted by createdAt
      const subsequentEntries = await CreditLedger.find({
        customerId,
        createdAt: { $gte: earliestDate }
      }).sort({ createdAt: 1 });

      let currentBalance = startingBalance;
      for (const entry of subsequentEntries) {
        entry.previousBalance = currentBalance;
        entry.runningBalance = currentBalance + entry.amount;
        currentBalance = entry.runningBalance;
        await entry.save();
      }

      const finalBalance = subsequentEntries.length > 0
        ? subsequentEntries[subsequentEntries.length - 1].runningBalance
        : startingBalance;

      // Update customer's totalCreditBalance in DB
      if (customerType === 'Retailer' || customerType === 'Wholesaler') {
        const CustomerModel = customerType === 'Retailer' ? Retailer : Wholesaler;
        await CustomerModel.findByIdAndUpdate(customerId, {
          totalCreditBalance: finalBalance,
          lastCreditUpdate: new Date()
        });
      }

      console.log(`[BulkDelete] Customer ${custIdStr} (${customerType}) balance recalculated. Final: ₹${finalBalance} (${subsequentEntries.length} subsequent entries updated)`);
    }

    res.json({
      success: true,
      message: `Successfully bulk deleted ${deletedEntriesLog.length} ledger entries and updated customer balances`,
      data: {
        deletedCount: deletedEntriesLog.length,
        deletedEntries: deletedEntriesLog
      }
    });

  } catch (error) {
    console.error('Error in bulk delete ledger entries:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/fix-na-invoices
 * @desc    One-time migration: Replace N/A invoice numbers with proper INV-DDMMYY-NNN
 * @access  Private
 */
router.post('/fix-na-invoices', async (req, res) => {
  try {
    // Find all ledger entries with N/A-style invoice numbers
    const naEntries = await CreditLedger.find({
      invoiceNumber: { $regex: /^N\/A/i }
    }).sort({ createdAt: 1 }).lean();

    if (naEntries.length === 0) {
      return res.json({
        success: true,
        message: 'No N/A invoice entries found',
        fixed: 0
      });
    }

    console.log(`[fix-na-invoices] Found ${naEntries.length} entries with N/A invoice numbers`);

    // Group entries by their original N/A number (N/A, N/A-001, etc.)
    // Each unique N/A number gets a unique auto-generated number
    const invoiceMapping = new Map(); // old N/A number → new INV-DDMMYY-NNN number
    const batchCounter = new Map(); // prefix → next sequence number

    // Helper: generate auto invoice number (same logic as cashCollectionService)
    const generateInvoiceNum = async (entryDate) => {
      const date = new Date(entryDate);
      const dd = String(date.getDate()).padStart(2, '0');
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      const yy = String(date.getFullYear()).slice(-2);
      const prefix = `INV-${dd}${mm}${yy}`;

      // Find highest existing sequence in DB for this prefix (excluding N/A entries)
      if (!batchCounter.has(prefix)) {
        const lastEntry = await CreditLedger.findOne(
          { invoiceNumber: { $regex: new RegExp(`^${prefix}-\\d{3}$`) } },
          { invoiceNumber: 1 }
        ).sort({ invoiceNumber: -1 }).lean();

        let dbMax = 0;
        if (lastEntry?.invoiceNumber) {
          const seqStr = lastEntry.invoiceNumber.split('-').pop();
          dbMax = parseInt(seqStr, 10) || 0;
        }
        batchCounter.set(prefix, dbMax);
      }

      const nextSeq = (batchCounter.get(prefix) || 0) + 1;
      batchCounter.set(prefix, nextSeq);
      return `${prefix}-${String(nextSeq).padStart(3, '0')}`;
    };

    // Generate new invoice numbers for each unique N/A entry
    const updates = [];
    for (const entry of naEntries) {
      const oldInvoice = entry.invoiceNumber;
      
      if (!invoiceMapping.has(oldInvoice)) {
        const newInvoice = await generateInvoiceNum(entry.createdAt);
        invoiceMapping.set(oldInvoice, newInvoice);
      }

      updates.push({
        updateOne: {
          filter: { _id: entry._id },
          update: { $set: { invoiceNumber: invoiceMapping.get(oldInvoice) } }
        }
      });
    }

    // Execute bulk update
    const result = await CreditLedger.bulkWrite(updates);

    const mappingLog = Object.fromEntries(invoiceMapping);
    console.log('[fix-na-invoices] Invoice number mapping:', mappingLog);
    console.log(`[fix-na-invoices] Updated ${result.modifiedCount} entries`);

    res.json({
      success: true,
      message: `Fixed ${result.modifiedCount} N/A invoice entries`,
      fixed: result.modifiedCount,
      mapping: mappingLog
    });
  } catch (error) {
    console.error('[fix-na-invoices] Error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/seed-icici-payments
 * @desc    One-time migration: Seed ICICI bank CREDIT_RECEIVED entries from Excel data
 * @access  Private
 */
router.post('/seed-icici-payments', async (req, res) => {
  try {
    const payments = [
      { invoiceNumber: 'Online-47',  amount: 1231, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-010', amount: 1440, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-55',  amount: 838,  valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-44',  amount: 500,  valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-57',  amount: 3457, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-48',  amount: 1621, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-52',  amount: 4212, valueDate: '2026-03-01' },
    ];

    const results = [];
    const errors = [];

    for (const payment of payments) {
      try {
        // Find the CREDIT_GIVEN entry for this invoice to get customer info
        const creditGiven = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_GIVEN'
        }).lean();

        if (!creditGiven) {
          errors.push({ invoiceNumber: payment.invoiceNumber, error: 'No CREDIT_GIVEN entry found for this invoice' });
          continue;
        }

        // Check if we already seeded this (prevent double run)
        const existing = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_RECEIVED',
          paymentMode: 'ICICI',
          transactionDate: new Date(payment.valueDate)
        }).lean();

        if (existing) {
          results.push({ invoiceNumber: payment.invoiceNumber, status: 'SKIPPED', reason: 'Already exists' });
          continue;
        }

        // Use createLedgerEntry to properly handle running balance
        const entry = await createLedgerEntry({
          customerId: creditGiven.customerId,
          customerName: creditGiven.customerName,
          customerType: creditGiven.customerType,
          transactionType: 'CREDIT_RECEIVED',
          amount: -Math.abs(payment.amount), // Negative = payment received
          invoiceNumber: payment.invoiceNumber,
          invoiceDate: creditGiven.invoiceDate,
          driverId: creditGiven.driverId,
          driverName: creditGiven.driverName,
          paymentMode: 'ICICI',
          source: 'MANUAL_ADJUSTMENT',
          description: `ICICI Bank payment received for Invoice ${payment.invoiceNumber}`,
          createdBy: null
        });

        // Set transactionDate (bank value date) separately since createLedgerEntry doesn't pass it through
        await CreditLedger.findByIdAndUpdate(entry._id, {
          transactionDate: new Date(payment.valueDate)
        });

        results.push({
          invoiceNumber: payment.invoiceNumber,
          status: 'CREATED',
          amount: payment.amount,
          customerName: creditGiven.customerName,
          bankDate: payment.valueDate,
          entryId: entry._id
        });

        console.log(`[seed-icici] ✅ ${payment.invoiceNumber}: ₹${payment.amount} for ${creditGiven.customerName} (bank date: ${payment.valueDate})`);
      } catch (err) {
        errors.push({ invoiceNumber: payment.invoiceNumber, error: err.message });
        console.error(`[seed-icici] ❌ ${payment.invoiceNumber}: ${err.message}`);
      }
    }

    res.json({
      success: true,
      message: `Processed ${payments.length} payments: ${results.filter(r => r.status === 'CREATED').length} created, ${results.filter(r => r.status === 'SKIPPED').length} skipped, ${errors.length} errors`,
      results,
      errors
    });
  } catch (error) {
    console.error('[seed-icici] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   POST /api/credit-ledger/seed-union-payments
 * @desc    One-time migration: Seed UNION bank CREDIT_RECEIVED entries from Excel data (02 Mar 2026 batch)
 * @access  Private
 */
router.post('/seed-union-payments', async (req, res) => {
  try {
    const payments = [
      { invoiceNumber: 'P18INV2600320', amount: 17985, valueDate: '2026-03-02' },
      { invoiceNumber: 'P06INV2600753', amount: 3265,  valueDate: '2026-03-02' },
      { invoiceNumber: 'P18INV2600520', amount: 15547, valueDate: '2026-03-02' },
      { invoiceNumber: 'R09INV2600086', amount: 6728,  valueDate: '2026-03-02' },
      { invoiceNumber: 'P06INV2600965', amount: 8690,  valueDate: '2026-03-02' },
      { invoiceNumber: 'P06INV2600984', amount: 5687,  valueDate: '2026-03-02' },
      { invoiceNumber: 'P06INV2600983', amount: 27546, valueDate: '2026-03-02' },
      { invoiceNumber: 'Online-009',    amount: 5428,  valueDate: '2026-03-02' },
      { invoiceNumber: 'P03INV2601225', amount: 4034,  valueDate: '2026-03-02' },
    ];

    const results = [];
    const errors = [];

    for (const payment of payments) {
      try {
        // Find the CREDIT_GIVEN entry for this invoice to get customer info
        const creditGiven = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_GIVEN'
        }).lean();

        if (!creditGiven) {
          errors.push({ invoiceNumber: payment.invoiceNumber, error: 'No CREDIT_GIVEN entry found for this invoice' });
          continue;
        }

        // Check if we already seeded this (prevent double run)
        const existing = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_RECEIVED',
          paymentMode: 'UNION',
          transactionDate: new Date(payment.valueDate)
        }).lean();

        if (existing) {
          results.push({ invoiceNumber: payment.invoiceNumber, status: 'SKIPPED', reason: 'Already exists' });
          continue;
        }

        // Use createLedgerEntry to properly handle running balance
        const entry = await createLedgerEntry({
          customerId: creditGiven.customerId,
          customerName: creditGiven.customerName,
          customerType: creditGiven.customerType,
          transactionType: 'CREDIT_RECEIVED',
          amount: -Math.abs(payment.amount),
          invoiceNumber: payment.invoiceNumber,
          invoiceDate: creditGiven.invoiceDate,
          driverId: creditGiven.driverId,
          driverName: creditGiven.driverName,
          paymentMode: 'UNION',
          source: 'MANUAL_ADJUSTMENT',
          description: `UNION Bank payment received for Invoice ${payment.invoiceNumber}`,
          createdBy: null
        });

        // Set transactionDate (bank value date)
        await CreditLedger.findByIdAndUpdate(entry._id, {
          transactionDate: new Date(payment.valueDate)
        });

        results.push({
          invoiceNumber: payment.invoiceNumber,
          status: 'CREATED',
          amount: payment.amount,
          customerName: creditGiven.customerName,
          bankDate: payment.valueDate,
          entryId: entry._id
        });

        console.log(`[seed-union] ✅ ${payment.invoiceNumber}: ₹${payment.amount} for ${creditGiven.customerName} (bank date: ${payment.valueDate})`);
      } catch (err) {
        errors.push({ invoiceNumber: payment.invoiceNumber, error: err.message });
        console.error(`[seed-union] ❌ ${payment.invoiceNumber}: ${err.message}`);
      }
    }

    res.json({
      success: true,
      message: `Processed ${payments.length} payments: ${results.filter(r => r.status === 'CREATED').length} created, ${results.filter(r => r.status === 'SKIPPED').length} skipped, ${errors.length} errors`,
      results,
      errors
    });
  } catch (error) {
    console.error('[seed-union] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   POST /api/credit-ledger/seed-icici-payments-batch2
 * @desc    One-time migration: Seed ICICI bank CREDIT_RECEIVED entries (01 Mar 2026 batch 2)
 * @access  Private
 */
router.post('/seed-icici-payments-batch2', async (req, res) => {
  try {
    const payments = [
      { invoiceNumber: 'Online-49', amount: 1020, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-58', amount: 3300, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-50', amount: 3167, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-56', amount: 200,  valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-62', amount: 3130, valueDate: '2026-03-01' },
      { invoiceNumber: 'Online-65', amount: 4502, valueDate: '2026-03-01' },
    ];

    const results = [];
    const errors = [];

    for (const payment of payments) {
      try {
        const creditGiven = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_GIVEN'
        }).lean();

        if (!creditGiven) {
          errors.push({ invoiceNumber: payment.invoiceNumber, error: 'No CREDIT_GIVEN entry found' });
          continue;
        }

        const existing = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_RECEIVED',
          paymentMode: 'ICICI',
          transactionDate: new Date(payment.valueDate)
        }).lean();

        if (existing) {
          results.push({ invoiceNumber: payment.invoiceNumber, status: 'SKIPPED', reason: 'Already exists' });
          continue;
        }

        const entry = await createLedgerEntry({
          customerId: creditGiven.customerId,
          customerName: creditGiven.customerName,
          customerType: creditGiven.customerType,
          transactionType: 'CREDIT_RECEIVED',
          amount: -Math.abs(payment.amount),
          invoiceNumber: payment.invoiceNumber,
          invoiceDate: creditGiven.invoiceDate,
          driverId: creditGiven.driverId,
          driverName: creditGiven.driverName,
          paymentMode: 'ICICI',
          source: 'MANUAL_ADJUSTMENT',
          description: `ICICI Bank payment received for Invoice ${payment.invoiceNumber}`,
          createdBy: null
        });

        await CreditLedger.findByIdAndUpdate(entry._id, {
          transactionDate: new Date(payment.valueDate)
        });

        results.push({
          invoiceNumber: payment.invoiceNumber,
          status: 'CREATED',
          amount: payment.amount,
          customerName: creditGiven.customerName,
          bankDate: payment.valueDate,
          entryId: entry._id
        });

        console.log(`[seed-icici-b2] ✅ ${payment.invoiceNumber}: ₹${payment.amount} for ${creditGiven.customerName} (bank date: ${payment.valueDate})`);
      } catch (err) {
        errors.push({ invoiceNumber: payment.invoiceNumber, error: err.message });
        console.error(`[seed-icici-b2] ❌ ${payment.invoiceNumber}: ${err.message}`);
      }
    }

    res.json({
      success: true,
      message: `Processed ${payments.length} payments: ${results.filter(r => r.status === 'CREATED').length} created, ${results.filter(r => r.status === 'SKIPPED').length} skipped, ${errors.length} errors`,
      results,
      errors
    });
  } catch (error) {
    console.error('[seed-icici-b2] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   POST /api/credit-ledger/seed-icici-payments-02mar
 * @desc    Seed ICICI CREDIT_RECEIVED entries for 02 Mar 2026 batch (30 entries)
 * @access  Private
 */
router.post('/seed-icici-payments-02mar', async (req, res) => {
  try {
    const payments = [
      { invoiceNumber: 'P03INV2600574', amount: 8174 },
      { invoiceNumber: 'IMPORT-152-20260221-3453', amount: 3453 },
      { invoiceNumber: 'P06INV2600934', amount: 7018 },
      { invoiceNumber: 'R05INV2600734', amount: 2028 },
      { invoiceNumber: 'R05INV2600743', amount: 1308 },
      { invoiceNumber: 'R05INV2600766', amount: 4210 },
      { invoiceNumber: 'Online-005', amount: 5324 },
      { invoiceNumber: 'Online-007', amount: 1650 },
      { invoiceNumber: 'Online-42', amount: 2148 },
      { invoiceNumber: 'Online-54', amount: 1016 },
      { invoiceNumber: 'Online-59', amount: 6120 },
      { invoiceNumber: 'Online-67', amount: 4181 },
      { invoiceNumber: 'Online-68', amount: 1193 },
      { invoiceNumber: 'Online-69', amount: 1581 },
      { invoiceNumber: 'Online-70', amount: 1378 },
      { invoiceNumber: 'Online-71', amount: 1483 },
      { invoiceNumber: 'Online-72', amount: 1889 },
      { invoiceNumber: 'Online-75', amount: 8042 },
      { invoiceNumber: 'Online-76', amount: 4194 },
      { invoiceNumber: 'Online-77', amount: 4199 },
      { invoiceNumber: 'Online-78', amount: 1463 },
      { invoiceNumber: 'P03INV2601234', amount: 3753 },
      { invoiceNumber: 'Online-82', amount: 5295 },
      { invoiceNumber: 'CS-000019', amount: 6800 },
      { invoiceNumber: 'INV-030326-002', amount: 993 },
      { invoiceNumber: 'INV-030326-017', amount: 2175 },
      { invoiceNumber: 'INV-030326-018', amount: 2635 },
      { invoiceNumber: 'INV-030326-005', amount: 1016 },
      { invoiceNumber: 'INV-030326-008', amount: 6165 },
      { invoiceNumber: 'INV-030326-013', amount: 3397 },
    ];

    const BANK_DATE = '2026-03-02';
    const results = [];
    const errors = [];

    for (const payment of payments) {
      try {
        // Find the CREDIT_GIVEN entry to get customer/driver info
        const creditGiven = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_GIVEN'
        }).lean();

        if (!creditGiven) {
          // Auto-generate standalone entry
          const entry = await createLedgerEntry({
            customerId: null,
            customerName: payment.invoiceNumber,
            customerType: 'Retailer',
            transactionType: 'CREDIT_RECEIVED',
            amount: -Math.abs(payment.amount),
            invoiceNumber: payment.invoiceNumber,
            paymentMode: 'ICICI',
            source: 'MANUAL_ADJUSTMENT',
            description: `ICICI Bank payment (02 Mar) - Invoice ${payment.invoiceNumber} (auto-generated, no matching CREDIT_GIVEN)`,
            createdBy: null
          });
          await CreditLedger.findByIdAndUpdate(entry._id, { transactionDate: new Date(BANK_DATE) });
          results.push({ invoiceNumber: payment.invoiceNumber, status: 'CREATED_AUTO', amount: payment.amount, entryId: entry._id });
          console.log(`[seed-icici-02mar] ⚠️ ${payment.invoiceNumber}: ₹${payment.amount} (auto-generated, no CREDIT_GIVEN found)`);
          continue;
        }

        const entry = await createLedgerEntry({
          customerId: creditGiven.customerId,
          customerName: creditGiven.customerName,
          customerType: creditGiven.customerType,
          transactionType: 'CREDIT_RECEIVED',
          amount: -Math.abs(payment.amount),
          invoiceNumber: payment.invoiceNumber,
          invoiceDate: creditGiven.invoiceDate,
          driverId: creditGiven.driverId,
          driverName: creditGiven.driverName,
          managerName: creditGiven.managerName || '',
          paymentMode: 'ICICI',
          source: 'MANUAL_ADJUSTMENT',
          description: `ICICI Bank payment received (02 Mar) for Invoice ${payment.invoiceNumber}`,
          createdBy: null
        });

        // Set transactionDate = bank value date
        await CreditLedger.findByIdAndUpdate(entry._id, { transactionDate: new Date(BANK_DATE) });

        results.push({
          invoiceNumber: payment.invoiceNumber,
          status: 'CREATED',
          amount: payment.amount,
          customerName: creditGiven.customerName,
          bankDate: BANK_DATE,
          entryId: entry._id
        });

        console.log(`[seed-icici-02mar] ✅ ${payment.invoiceNumber}: ₹${payment.amount} for ${creditGiven.customerName} (bank date: ${BANK_DATE})`);
      } catch (err) {
        errors.push({ invoiceNumber: payment.invoiceNumber, error: err.message });
        console.error(`[seed-icici-02mar] ❌ ${payment.invoiceNumber}: ${err.message}`);
      }
    }

    res.json({
      success: true,
      message: `Processed ${payments.length} payments: ${results.filter(r => r.status === 'CREATED').length} created, ${results.filter(r => r.status === 'CREATED_AUTO').length} auto-generated, ${errors.length} errors`,
      results,
      errors
    });
  } catch (error) {
    console.error('[seed-icici-02mar] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   POST /api/credit-ledger/seed-icici-payments-04mar
 * @desc    Seed ICICI CREDIT_RECEIVED entries for 04 Mar 2026 batch (17 entries)
 * @access  Private
 */
router.post('/seed-icici-payments-04mar', async (req, res) => {
  try {
    const payments = [
      { invoiceNumber: 'P17INV2601037', amount: 1698 },
      { invoiceNumber: 'P17INV2601155', amount: 907 },
      { invoiceNumber: 'P17INV2601204', amount: 1217 },
      { invoiceNumber: 'P17INV2601261', amount: 1395 },
      { invoiceNumber: 'INV-040326-030', amount: 3480 },
      { invoiceNumber: 'INV-040326-031', amount: 920 },
      { invoiceNumber: 'INV-040326-028', amount: 2354 },
      { invoiceNumber: 'INV-040326-006', amount: 2084 },
      { invoiceNumber: 'INV-040326-007', amount: 11270 },
      { invoiceNumber: 'INV-040326-008', amount: 685 },
      { invoiceNumber: 'INV-040326-009', amount: 1000 },
      { invoiceNumber: 'INV-040326-010', amount: 6066 },
      { invoiceNumber: 'INV-040326-011', amount: 2536 },
      { invoiceNumber: 'INV-040326-027', amount: 3040 },
      { invoiceNumber: 'INV-040326-017', amount: 1400 },
      { invoiceNumber: 'INV-040326-026', amount: 749 },
      { invoiceNumber: 'CS-000040', amount: 11220 },
    ];

    const BANK_DATE = '2026-03-04';
    const results = [];
    const errors = [];

    for (const payment of payments) {
      try {
        const creditGiven = await CreditLedger.findOne({
          invoiceNumber: payment.invoiceNumber,
          transactionType: 'CREDIT_GIVEN'
        }).lean();

        if (!creditGiven) {
          const entry = await createLedgerEntry({
            customerId: null,
            customerName: payment.invoiceNumber,
            customerType: 'Retailer',
            transactionType: 'CREDIT_RECEIVED',
            amount: -Math.abs(payment.amount),
            invoiceNumber: payment.invoiceNumber,
            paymentMode: 'ICICI',
            source: 'MANUAL_ADJUSTMENT',
            description: `ICICI Bank payment (04 Mar) - Invoice ${payment.invoiceNumber} (auto-generated, no matching CREDIT_GIVEN)`,
            createdBy: null
          });
          await CreditLedger.findByIdAndUpdate(entry._id, { transactionDate: new Date(BANK_DATE) });
          results.push({ invoiceNumber: payment.invoiceNumber, status: 'CREATED_AUTO', amount: payment.amount, entryId: entry._id });
          console.log(`[seed-icici-04mar] ⚠️ ${payment.invoiceNumber}: ₹${payment.amount} (auto-generated)`);
          continue;
        }

        const entry = await createLedgerEntry({
          customerId: creditGiven.customerId,
          customerName: creditGiven.customerName,
          customerType: creditGiven.customerType,
          transactionType: 'CREDIT_RECEIVED',
          amount: -Math.abs(payment.amount),
          invoiceNumber: payment.invoiceNumber,
          invoiceDate: creditGiven.invoiceDate,
          driverId: creditGiven.driverId,
          driverName: creditGiven.driverName,
          managerName: creditGiven.managerName || '',
          paymentMode: 'ICICI',
          source: 'MANUAL_ADJUSTMENT',
          description: `ICICI Bank payment received (04 Mar) for Invoice ${payment.invoiceNumber}`,
          createdBy: null
        });

        await CreditLedger.findByIdAndUpdate(entry._id, { transactionDate: new Date(BANK_DATE) });

        results.push({
          invoiceNumber: payment.invoiceNumber,
          status: 'CREATED',
          amount: payment.amount,
          customerName: creditGiven.customerName,
          bankDate: BANK_DATE,
          entryId: entry._id
        });

        console.log(`[seed-icici-04mar] ✅ ${payment.invoiceNumber}: ₹${payment.amount} for ${creditGiven.customerName} (bank date: ${BANK_DATE})`);
      } catch (err) {
        errors.push({ invoiceNumber: payment.invoiceNumber, error: err.message });
        console.error(`[seed-icici-04mar] ❌ ${payment.invoiceNumber}: ${err.message}`);
      }
    }

    res.json({
      success: true,
      message: `Processed ${payments.length} payments: ${results.filter(r => r.status === 'CREATED').length} created, ${results.filter(r => r.status === 'CREATED_AUTO').length} auto-generated, ${errors.length} errors`,
      results,
      errors
    });
  } catch (error) {
    console.error('[seed-icici-04mar] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   PATCH /api/credit-ledger/update-invoice-field
 * @desc    Update any whitelisted field on a CREDIT_GIVEN ledger entry (password protected)
 * @access  Private/Admin
 */
router.patch('/update-invoice-field', async (req, res) => {
  try {
    const { invoiceNumber, field, value, password } = req.body;

    if (password !== 'maha') {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    // Changing the party requires a verified ID and all linked entries.
    const ALLOWED_FIELDS = ['managerName', 'driverName', 'createdAt'];
    if (!ALLOWED_FIELDS.includes(field)) {
      return res.status(400).json({ success: false, message: `Field '${field}' is not editable` });
    }

    if (!invoiceNumber || value === undefined || value === null || String(value).trim() === '') {
      return res.status(400).json({ success: false, message: 'invoiceNumber and value are required' });
    }

    const [entry, extra] = await CreditLedger.find({ invoiceNumber, transactionType: 'CREDIT_GIVEN' }).limit(2);
    if (extra) return res.status(409).json({ success: false, message: 'Multiple bills share this reference. Review before editing.' });
    if (!entry) {
      return res.status(404).json({ success: false, message: `No CREDIT_GIVEN entry found for invoice ${invoiceNumber}` });
    }

    if (field === 'createdAt') {
      const parsed = new Date(value);
      if (isNaN(parsed.getTime())) return res.status(400).json({ success: false, message: 'Invalid date value' });
      entry.createdAt = parsed;
      entry.invoiceDate = parsed;
    } else {
      entry[field] = String(value).trim();
    }

    await entry.save();

    res.json({ success: true, message: 'Field updated successfully', invoiceNumber, field });
  } catch (error) {
    console.error('Error updating invoice field:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   PATCH /api/credit-ledger/update-invoice-amount
 * @desc    Update the amount on a CREDIT_GIVEN ledger entry (password protected)
 * @access  Private/Admin
 */
router.patch('/update-invoice-amount', async (req, res) => {
  try {
    const { invoiceNumber, newAmount, password } = req.body;

    if (password !== 'maha') {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }
    if (!invoiceNumber || !newAmount || isNaN(parseFloat(newAmount)) || parseFloat(newAmount) <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid invoiceNumber or amount' });
    }

    const [entry, extra] = await CreditLedger.find({ invoiceNumber, transactionType: 'CREDIT_GIVEN' }).limit(2);
    if (extra) return res.status(409).json({ success: false, message: 'Multiple bills share this reference. Review before editing.' });
    if (!entry) {
      return res.status(404).json({ success: false, message: `No CREDIT_GIVEN entry found for invoice ${invoiceNumber}` });
    }

    const balance = (await getBatchInvoiceBalances([invoiceNumber])).get(invoiceNumber);
    if (!balance || roundMoney(parseFloat(newAmount) - balance.alreadyPaid) < 0) {
      return res.status(409).json({ success: false, message: 'The amount is below the payments already posted.' });
    }
    entry.amount = parseFloat(newAmount);
    entry.runningBalance = parseFloat(newAmount); // update running balance on the entry itself
    await entry.save();

    res.json({
      success: true,
      message: `Invoice amount updated to ₹${parseFloat(newAmount).toLocaleString('en-IN')}`,
      invoiceNumber,
      newAmount: parseFloat(newAmount),
    });
  } catch (error) {
    console.error('Error updating invoice amount:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   GET /api/credit-ledger/customer-search
 * @desc    Search customers (Wholesaler + Retailer) for autocomplete in invoice edit
 * @access  Private/Admin
 */
router.get('/customer-search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const limit = 20;
    const regex = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
    const filter = regex ? { name: regex } : {};

    const [wholesalers, retailers] = await Promise.all([
      Wholesaler.find(filter).select('_id name').limit(limit).lean(),
      Retailer.find(filter).select('_id name').limit(limit).lean(),
    ]);

    const results = [
      ...wholesalers.map(w => ({ id: w._id, name: w.name, type: 'Wholesaler' })),
      ...retailers.map(r => ({ id: r._id, name: r.name, type: 'Retailer' })),
    ];

    // Sort by closest match (exact first, then starts-with, then contains)
    if (q) {
      const ql = q.toLowerCase();
      results.sort((a, b) => {
        const al = a.name.toLowerCase(), bl = b.name.toLowerCase();
        if (al === ql && bl !== ql) return -1;
        if (bl === ql && al !== ql) return 1;
        if (al.startsWith(ql) && !bl.startsWith(ql)) return -1;
        if (bl.startsWith(ql) && !al.startsWith(ql)) return 1;
        return al.localeCompare(bl);
      });
    }

    res.json({ success: true, customers: results.slice(0, limit) });
  } catch (error) {
    console.error('Error in customer-search:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route   PATCH /api/credit-ledger/update-invoice-customer
 * @desc    Reassign one bill and all postings referencing it as a single edit.
 * @access  Private/Admin
 */
router.patch('/update-invoice-customer', async (req, res) => {
  try {
    const { invoiceNumber, newCustomerId, previousCustomerId, changes = {}, password } = req.body;

    if (password !== 'maha') {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }
    if (typeof invoiceNumber !== 'string' || !invoiceNumber.trim() ||
        typeof newCustomerId !== 'string' || !/^[a-f0-9]{24}$/i.test(newCustomerId)) {
      return res.status(400).json({ success: false, message: 'Select a party from the customer list.' });
    }

    const billUpdate = {};
    if (changes.amount !== undefined) {
      if (!Number.isFinite(changes.amount) || changes.amount <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid invoice amount.' });
      }
      billUpdate.amount = changes.amount;
    }
    if (changes.createdAt !== undefined) {
      const date = new Date(changes.createdAt);
      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid invoice date.' });
      }
      billUpdate.createdAt = date;
      billUpdate.invoiceDate = date;
    }
    for (const field of ['driverName', 'managerName']) {
      if (typeof changes[field] === 'string' && changes[field].trim()) billUpdate[field] = changes[field].trim();
    }

    const result = await CreditLedger.db.transaction(async session => {
      const bills = await CreditLedger.find({ invoiceNumber, transactionType: 'CREDIT_GIVEN' })
        .select('customerId').session(session).limit(2).lean();
      if (!bills.length) return { status: 404, message: 'Invoice not found.' };
      if (bills.length > 1) return { status: 409, message: 'Multiple bills share this reference. Review them before reassignment.' };
      if (previousCustomerId && String(bills[0].customerId) !== previousCustomerId) {
        return { status: 409, message: 'The invoice party changed. Refresh the report and try again.' };
      }

      if (billUpdate.amount !== undefined) {
        const [balance] = await CreditLedger.aggregate([
          { $match: { invoiceNumber } }, { $group: { _id: null, ...creditSums } }
        ]).session(session);
        if (!balance || roundMoney(billUpdate.amount - netReceived(balance)) < 0) {
          return { status: 409, message: 'The amount is below the payments already posted.' };
        }
      }
      const retailer = await Retailer.findById(newCustomerId).select('name').session(session).lean();
      const customer = retailer || await Wholesaler.findById(newCustomerId).select('name').session(session).lean();
      if (!customer) return { status: 404, message: 'Customer not found.' };
      const party = { customerId: customer._id, customerName: customer.name, customerType: retailer ? 'Retailer' : 'Wholesaler' };
      const { modifiedCount } = await CreditLedger.updateMany({ invoiceNumber }, { $set: party }, { session });
      if (Object.keys(billUpdate).length) {
        await CreditLedger.updateOne({ _id: bills[0]._id }, { $set: billUpdate },
          { session, runValidators: true, overwriteImmutable: true, timestamps: false });
      }
      return { modifiedCount, party };
    });
    if (result.status) return res.status(result.status).json({ success: false, message: result.message });
    res.json({
      success: true, invoiceNumber, modifiedCount: result.modifiedCount,
      message: 'Invoice and linked ledger entries reassigned.',
      newCustomerName: result.party.customerName, newCustomerType: result.party.customerType,
      newCustomerId: result.party.customerId
    });
  } catch (error) {
    console.error('Error in update-invoice-customer:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
