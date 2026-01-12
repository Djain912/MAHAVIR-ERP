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
      paymentDate,  // NEW: Custom date for ICICI/UNION bank payments
      driverId,
      driverName,
      source,
      collectionId,
      description
    } = req.body;

    console.log('[allocate-payment route] Received denominations:', denominations);
    console.log('[allocate-payment route] Received paymentDate:', paymentDate);

    // Get user from request (if auth middleware sets it)
    const createdBy = req.user?._id;

    if (!customerId || !customerType) {
      return res.status(400).json({
        success: false,
        message: 'Customer ID and type are required'
      });
    }

    if (!allocations || allocations.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one invoice allocation is required'
      });
    }

    if (!totalAmount || totalAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Total amount must be greater than 0'
      });
    }

    const result = await allocatePaymentToInvoices({
      customerId,
      customerName,
      customerType,
      paymentMode,
      totalAmount,
      allocations,
      chequeDetails,
      denominations,
      paymentDate,  // Pass the custom date for ICICI/UNION
      driverId,
      driverName,
      source: source || 'MANUAL_ADJUSTMENT',
      collectionId,
      description,
      createdBy
    });

    res.status(201).json({
      success: true,
      message: `Payment of ₹${totalAmount} allocated to ${allocations.length} invoice(s)`,
      data: result
    });
  } catch (error) {
    console.error('Error allocating payment to invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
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

    // Search in CreditLedger for invoices matching search term
    const query = {
      invoiceNumber: { $exists: true, $ne: null },
      transactionType: 'CREDIT_GIVEN', // Only get credit invoices
      $or: [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } }
      ]
    };

    // Filter by customer type if specified (Retailer/Wholesaler only, not CounterSale)
    if (customerType) {
      query.customerType = customerType;
    } else {
      // Default: Only Retailer and Wholesaler, exclude CounterSale
      query.customerType = { $in: ['Retailer', 'Wholesaler'] };
    }

    // Get unique invoices matching search
    const invoices = await CreditLedger.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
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

    // Filter only invoices with outstanding balance
    const results = Array.from(uniqueInvoices.values())
      .filter(inv => inv.balanceAmount > 0);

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
 * @desc    Generate PDF report for all ledger entries with filters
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
      .sort({ createdAt: -1 })
      .limit(5000) // Limit to prevent too large PDFs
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
        cash: entries.filter(e => e.paymentMode === 'CASH').length,
        cheque: entries.filter(e => e.paymentMode === 'CHEQUE').length,
        icici: entries.filter(e => e.paymentMode === 'ICICI').length,
        union: entries.filter(e => e.paymentMode === 'UNION').length
      }
    };

    // Create PDF
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    
    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=all-parties-ledger-${Date.now()}.pdf`
    );

    // Pipe PDF to response
    doc.pipe(res);

    // Header
    doc.fontSize(18).font('Helvetica-Bold').text('ALL PARTIES LEDGER REPORT', { align: 'center' });
    doc.moveDown(0.3);
    doc.fontSize(10).font('Helvetica').text(`Generated on: ${new Date().toLocaleString('en-IN')}`, { align: 'center' });
    doc.moveDown();

    // Filters applied
    doc.fontSize(11).font('Helvetica-Bold').text('Filters Applied:', { underline: true });
    doc.fontSize(9).font('Helvetica');
    let filterText = [];
    if (startDate) filterText.push(`Entry From: ${new Date(startDate).toLocaleDateString('en-IN')}`);
    if (endDate) filterText.push(`Entry To: ${new Date(endDate).toLocaleDateString('en-IN')}`);
    if (bankPaymentStartDate) filterText.push(`Bank Date From: ${new Date(bankPaymentStartDate).toLocaleDateString('en-IN')}`);
    if (bankPaymentEndDate) filterText.push(`Bank Date To: ${new Date(bankPaymentEndDate).toLocaleDateString('en-IN')}`);
    if (transactionType) filterText.push(`Type: ${transactionType}`);
    if (paymentMode) filterText.push(`Mode: ${paymentMode}`);
    if (customerType) filterText.push(`Customer: ${customerType}`);
    if (search) filterText.push(`Search: ${search}`);
    doc.text(filterText.length > 0 ? filterText.join(' | ') : 'None');
    doc.moveDown();

    // Summary section
    doc.fontSize(11).font('Helvetica-Bold').text('Summary', { underline: true });
    doc.fontSize(9).font('Helvetica');
    doc.text(`Total Entries: ${summary.totalEntries} | Total Debit: ₹${summary.totalDebit.toLocaleString('en-IN')} | Total Credit: ₹${summary.totalCredit.toLocaleString('en-IN')}`);
    doc.text(`By Type: Given(${summary.byType.creditGiven}) | Received(${summary.byType.creditReceived}) | Bounce(${summary.byType.chequeBounce}) | Other(${summary.byType.other})`);
    doc.text(`By Mode: Cash(${summary.byMode.cash}) | Cheque(${summary.byMode.cheque}) | ICICI(${summary.byMode.icici}) | Union(${summary.byMode.union})`);
    doc.moveDown();

    // Table headers
    const tableTop = doc.y;
    const colWidths = { date: 65, bankDate: 65, customer: 130, type: 70, invoice: 80, debit: 65, credit: 65, mode: 55, desc: 150 };
    
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#000');
    let x = 40;
    doc.text('Entry Date', x, tableTop); x += colWidths.date;
    doc.text('Bank Date', x, tableTop); x += colWidths.bankDate;
    doc.text('Customer', x, tableTop); x += colWidths.customer;
    doc.text('Type', x, tableTop); x += colWidths.type;
    doc.text('Invoice', x, tableTop); x += colWidths.invoice;
    doc.text('Debit', x, tableTop); x += colWidths.debit;
    doc.text('Credit', x, tableTop); x += colWidths.credit;
    doc.text('Mode', x, tableTop); x += colWidths.mode;
    doc.text('Description', x, tableTop);

    // Draw header line
    doc.moveTo(40, tableTop + 12).lineTo(800, tableTop + 12).stroke();

    // Table rows
    let y = tableTop + 18;
    doc.font('Helvetica').fontSize(7);

    for (const entry of entries) {
      // Check for page break
      if (y > 520) {
        doc.addPage();
        y = 50;
        // Re-draw headers on new page
        doc.fontSize(8).font('Helvetica-Bold');
        x = 40;
        doc.text('Entry Date', x, y); x += colWidths.date;
        doc.text('Bank Date', x, y); x += colWidths.bankDate;
        doc.text('Customer', x, y); x += colWidths.customer;
        doc.text('Type', x, y); x += colWidths.type;
        doc.text('Invoice', x, y); x += colWidths.invoice;
        doc.text('Debit', x, y); x += colWidths.debit;
        doc.text('Credit', x, y); x += colWidths.credit;
        doc.text('Mode', x, y); x += colWidths.mode;
        doc.text('Description', x, y);
        doc.moveTo(40, y + 12).lineTo(800, y + 12).stroke();
        y += 18;
        doc.font('Helvetica').fontSize(7);
      }

      x = 40;
      const entryDate = new Date(entry.createdAt).toLocaleDateString('en-IN');
      const bankDate = entry.transactionDate ? new Date(entry.transactionDate).toLocaleDateString('en-IN') : '-';
      const isDebit = entry.amount > 0;
      const typeShort = entry.transactionType === 'CREDIT_GIVEN' ? 'GIVEN' : 
                        entry.transactionType === 'CREDIT_RECEIVED' ? 'RECEIVED' : 
                        entry.transactionType === 'CHEQUE_BOUNCE' ? 'BOUNCE' : 
                        (entry.transactionType || '-').substring(0, 10);

      doc.text(entryDate, x, y, { width: colWidths.date - 5 }); x += colWidths.date;
      doc.text(bankDate, x, y, { width: colWidths.bankDate - 5 }); x += colWidths.bankDate;
      doc.text((entry.customerName || '-').substring(0, 25), x, y, { width: colWidths.customer - 5 }); x += colWidths.customer;
      doc.text(typeShort, x, y, { width: colWidths.type - 5 }); x += colWidths.type;
      doc.text((entry.invoiceNumber || '-').substring(0, 15), x, y, { width: colWidths.invoice - 5 }); x += colWidths.invoice;
      doc.text(isDebit ? `₹${Math.abs(entry.amount).toLocaleString('en-IN')}` : '', x, y, { width: colWidths.debit - 5 }); x += colWidths.debit;
      doc.text(!isDebit ? `₹${Math.abs(entry.amount).toLocaleString('en-IN')}` : '', x, y, { width: colWidths.credit - 5 }); x += colWidths.credit;
      doc.text(entry.paymentMode || '-', x, y, { width: colWidths.mode - 5 }); x += colWidths.mode;
      doc.text((entry.description || '-').substring(0, 35), x, y, { width: colWidths.desc - 5 });

      y += 14;
    }

    // Footer
    doc.moveDown(2);
    doc.fontSize(8).font('Helvetica').fillColor('#666');
    doc.text(`--- End of Report (${entries.length} entries) ---`, { align: 'center' });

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
