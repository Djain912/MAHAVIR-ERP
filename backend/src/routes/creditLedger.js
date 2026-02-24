/**
 * Credit Ledger Routes
 * API endpoints for credit ledger management
 */

import express from 'express';
import CreditLedger from '../models/CreditLedger.js';
import PDFDocument from 'pdfkit';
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
    const invoiceDetails = await getInvoiceDetails(invoiceNumber);
    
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
        { customerName: { $regex: search, $options: 'i' } },
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [entries, total] = await Promise.all([
      CreditLedger.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      CreditLedger.countDocuments(query)
    ]);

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
      { invoiceNumber: { $regex: search, $options: 'i' } },
      { customerName: { $regex: search, $options: 'i' } }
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

    // Deduplicate by invoice number and get balance for each
    const uniqueInvoices = new Map();
    for (const inv of invoices) {
      if (!uniqueInvoices.has(inv.invoiceNumber)) {
        // Get invoice balance
        const balance = await CreditLedger.getInvoiceBalance(inv.invoiceNumber);
        uniqueInvoices.set(inv.invoiceNumber, {
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customerName,
          customerId: inv.customerId,
          customerType: inv.customerType,
          invoiceAmount: balance?.totalAmount || Math.abs(inv.amount),
          paidAmount: balance?.paidAmount || 0,
          balanceAmount: balance?.remainingBalance || Math.abs(inv.amount),
          driverName: inv.driverName,
          managerName: inv.managerName,
          createdAt: inv.createdAt
        });
      }
    }

    // Filter only invoices with outstanding balance, capped to requested limit
    const results = Array.from(uniqueInvoices.values())
      .filter(inv => inv.balanceAmount > 0)
      .slice(0, parseInt(limit));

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
      salesmanId: req.query.salesmanId,
      driverId: req.query.driverId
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
        { customerName: { $regex: search, $options: 'i' } },
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    // Get all matching entries (no pagination for PDF)
    const entries = await CreditLedger.find(query)
      .sort({ customerName: 1, createdAt: 1 })
      .limit(5000)
      .lean();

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
        union: entries.filter(e => e.paymentMode === 'UNION').reduce((sum, e) => sum + Math.abs(e.amount), 0)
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
    // Company Logo/Name with border
    doc.rect(40, 40, 515, 70).stroke('#000');
    doc.fontSize(22).font('Helvetica-Bold').fillColor('#1a1a1a').text('MAHAVIR ENTERPRISE', 50, 52, { align: 'center', width: 495 });
    doc.fontSize(11).font('Helvetica').fillColor('#333').text('Coca-Cola Authorized Distributor', 50, 78, { align: 'center', width: 495 });
    doc.fontSize(9).text('Contact: 0504233283 | GST: XXXXXXXXXXXX', 50, 93, { align: 'center', width: 495 });
    
    doc.moveDown(1.5);

    // Report Title with styling
    const reportTitleY = 125;
    doc.rect(40, reportTitleY, 515, 30).fill('#1e293b');
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#fff').text('ALL PARTIES LEDGER REPORT', 50, reportTitleY + 8, { align: 'center', width: 495 });
    
    doc.moveDown(1.5);

    // Report Info Box
    const infoBoxY = 165;
    doc.rect(40, infoBoxY, 515, 50).fill('#f8fafc').stroke('#e2e8f0');
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#1a1a1a');
    doc.text('Report Generated:', 50, infoBoxY + 10);
    doc.text('Report Period:', 280, infoBoxY + 10);
    doc.font('Helvetica').fillColor('#374151');
    doc.text(new Date().toLocaleString('en-IN'), 50, infoBoxY + 25);
    const periodText = startDate && endDate 
      ? `${new Date(startDate).toLocaleDateString('en-IN')} to ${new Date(endDate).toLocaleDateString('en-IN')}`
      : 'All Time';
    doc.text(periodText, 280, infoBoxY + 25);
    doc.font('Helvetica-Bold').fillColor('#1a1a1a').text('Total Entries:', 450, infoBoxY + 10);
    doc.font('Helvetica').fillColor('#374151').text(summary.totalEntries.toString(), 450, infoBoxY + 25);
    
    doc.moveDown(2);

    // Filters Applied
    if (transactionType || paymentMode || customerType || search || bankPaymentStartDate) {
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#1a1a1a').text('Filters Applied:', 50, 225);
      doc.font('Helvetica').fillColor('#6b7280');
      let filterTexts = [];
      if (transactionType) filterTexts.push(`Type: ${transactionType}`);
      if (paymentMode) filterTexts.push(`Mode: ${paymentMode}`);
      if (customerType) filterTexts.push(`Customer Type: ${customerType}`);
      if (search) filterTexts.push(`Search: "${search}"`);
      if (bankPaymentStartDate) filterTexts.push(`Bank Date: ${new Date(bankPaymentStartDate).toLocaleDateString('en-IN')} - ${new Date(bankPaymentEndDate || bankPaymentStartDate).toLocaleDateString('en-IN')}`);
      doc.text(filterTexts.join(' | '), 115, 225);
    }

    // ============ SUMMARY SECTION ============
    const summaryY = 250;
    doc.rect(40, summaryY, 515, 80).stroke('#e2e8f0');
    doc.fontSize(11).font('Helvetica-Bold').fillColor('#1e293b').text('SUMMARY', 50, summaryY + 10);
    
    // Summary Grid
    const sumCol1 = 50, sumCol2 = 180, sumCol3 = 310, sumCol4 = 440;
    const sumRow1 = summaryY + 30, sumRow2 = summaryY + 50;
    
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#059669');
    doc.text('Total Credit Given:', sumCol1, sumRow1);
    doc.text(`₹${summary.totalDebit.toLocaleString('en-IN')}`, sumCol1, sumRow1 + 12);
    
    doc.fillColor('#dc2626');
    doc.text('Total Credit Received:', sumCol2, sumRow1);
    doc.text(`₹${summary.totalCredit.toLocaleString('en-IN')}`, sumCol2, sumRow1 + 12);
    
    doc.fillColor('#1e293b');
    doc.text('Net Outstanding:', sumCol3, sumRow1);
    const netOutstanding = summary.totalDebit - summary.totalCredit;
    doc.fillColor(netOutstanding >= 0 ? '#059669' : '#dc2626');
    doc.text(`₹${netOutstanding.toLocaleString('en-IN')}`, sumCol3, sumRow1 + 12);
    
    doc.fillColor('#6b7280');
    doc.text('Total Parties:', sumCol4, sumRow1);
    doc.text(Object.keys(partyWiseLedger).length.toString(), sumCol4, sumRow1 + 12);
    
    // Payment Mode Summary
    doc.fontSize(8).fillColor('#374151').font('Helvetica');
    doc.text(`Cash: ₹${summary.byMode.cash.toLocaleString('en-IN')} | Cheque: ₹${summary.byMode.cheque.toLocaleString('en-IN')} | ICICI: ₹${summary.byMode.icici.toLocaleString('en-IN')} | Union: ₹${summary.byMode.union.toLocaleString('en-IN')}`, sumCol1, sumRow2 + 15);
    
    doc.moveDown(4);

    // ============ LEDGER ENTRIES TABLE ============
    let y = 345;
    
    // Table Header
    const drawTableHeader = (yPos) => {
      doc.rect(40, yPos, 515, 22).fill('#1e293b');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#fff');
      doc.text('Date', 45, yPos + 7);
      doc.text('Bank Date', 95, yPos + 7);
      doc.text('Description/Invoice', 155, yPos + 7);
      doc.text('Type', 305, yPos + 7);
      doc.text('Debit (₹)', 365, yPos + 7);
      doc.text('Credit (₹)', 425, yPos + 7);
      doc.text('Mode', 490, yPos + 7);
      return yPos + 22;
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
      doc.text(`Dr: ₹${partyData.totalDebit.toLocaleString('en-IN')}`, 350, yPos + 5);
      doc.fillColor('#dc2626');
      doc.text(`Cr: ₹${partyData.totalCredit.toLocaleString('en-IN')}`, 430, yPos + 5);
      const balance = partyData.totalDebit - partyData.totalCredit;
      doc.fillColor(balance >= 0 ? '#059669' : '#dc2626');
      doc.text(`Bal: ₹${balance.toLocaleString('en-IN')}`, 500, yPos + 5);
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

export default router;
