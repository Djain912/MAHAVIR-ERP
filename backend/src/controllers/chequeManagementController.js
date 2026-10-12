/**
 * Cheque Management Controller
 * Handles all cheque-related operations including bulk updates and PDF generation
 */

import * as chequeService from '../services/chequeManagementService.js';
import mongoose from 'mongoose';
import ChequeManagement from '../models/ChequeManagement.js';

/**
 * Get all cheques with filters
 * GET /api/cheques
 */
export const getAllCheques = async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      submitStartDate: req.query.submitStartDate,
      submitEndDate: req.query.submitEndDate,
      status: req.query.status,
      bankName: req.query.bankName,
      retailerId: req.query.retailerId,
      customerName: req.query.customerName,
      driverId: req.query.driverId,
      chequeNumber: req.query.chequeNumber,
      amount: req.query.amount,
      amountMin: req.query.amountMin,
      amountMax: req.query.amountMax,
      statusDateFrom: req.query.statusDateFrom,
      statusDateTo: req.query.statusDateTo,
      depositedDateFrom: req.query.depositedDateFrom,
      depositedDateTo: req.query.depositedDateTo,
      parentChequeId: req.query.parentChequeId,
      isRecoveryCheque: req.query.isRecoveryCheque,
      excludeBounced: req.query.excludeBounced,
      source: req.query.source,
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 50,
      sortBy: req.query.sortBy || 'createdAt',
      sortOrder: req.query.sortOrder || 'desc'
    };

    const result = await chequeService.getAllCheques(filters);
    res.json(result);
  } catch (error) {
    console.error('Error fetching cheques:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get single cheque by ID
 * GET /api/cheques/:id
 */
export const getChequeById = async (req, res) => {
  try {
    const cheque = await chequeService.getChequeById(req.params.id);
    res.json(cheque);
  } catch (error) {
    console.error('Error fetching cheque:', error);
    res.status(404).json({ error: error.message });
  }
};

/**
 * Create new cheque
 * POST /api/cheques
 */
export const createCheque = async (req, res) => {
  try {
    const cheque = await chequeService.createCheque(req.body);
    res.status(201).json(cheque);
  } catch (error) {
    console.error('Error creating cheque:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Update cheque status
 * PUT /api/cheques/:id/status
 */
export const updateChequeStatus = async (req, res) => {
  try {
    const { status, remarks, bounceFine, statusDate } = req.body;
    const userId = req.user?._id; // From auth middleware
    
    const cheque = await chequeService.updateChequeStatus(
      req.params.id,
      status,
      userId,
      remarks,
      bounceFine !== undefined ? parseFloat(bounceFine) : undefined,
      statusDate
    );
    
    // Extract credit warnings if any
    const creditWarnings = cheque._creditWarnings || [];
    const chequeData = { ...cheque };
    delete chequeData._creditWarnings;
    
    res.json({
      success: true,
      message: creditWarnings.length > 0
        ? `Cheque status updated to ${status} with ${creditWarnings.length} warning(s)`
        : `Cheque status updated to ${status}`,
      warnings: creditWarnings.length > 0 ? creditWarnings : undefined,
      cheque: chequeData
    });
  } catch (error) {
    console.error('Error updating cheque status:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

/**
 * Update cheque data
 * PUT /api/cheques/:id
 */
export const updateCheque = async (req, res) => {
  try {
    const cheque = await chequeService.updateCheque(req.params.id, req.body);
    res.json(cheque);
  } catch (error) {
    console.error('Error updating cheque:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Bulk update cheque status (for select all → mark cleared)
 * PUT /api/cheques/bulk-status
 */
export const bulkUpdateChequeStatus = async (req, res) => {
  try {
    const { chequeIds, status, remarks, statusDate } = req.body;
    const userId = req.user?._id;
    
    console.log('🔵 Bulk update request received:');
    console.log('- Cheque IDs:', chequeIds);
    console.log('- Status:', status);
    console.log('- User ID:', userId);
    console.log('- Remarks:', remarks);
    console.log('- Status Date:', statusDate);
    
    if (!chequeIds || !Array.isArray(chequeIds) || chequeIds.length === 0) {
      console.log('❌ Invalid chequeIds');
      return res.status(400).json({ error: 'chequeIds array is required' });
    }

    if (!status) {
      console.log('❌ Status missing');
      return res.status(400).json({ error: 'status is required' });
    }

    const results = await chequeService.bulkUpdateChequeStatus(
      chequeIds,
      status,
      userId,
      remarks,
      statusDate
    );
    
    console.log('✅ Bulk update completed:', results);
    res.json(results);
  } catch (error) {
    console.error('❌ Error bulk updating cheque status:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Delete cheque (admin only)
 * DELETE /api/cheques/:id
 */
export const deleteCheque = async (req, res) => {
  try {
    const result = await chequeService.deleteCheque(req.params.id);
    res.json(result);
  } catch (error) {
    console.error('Error deleting cheque:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get cheque summary
 * GET /api/cheques/summary
 */
export const getChequeSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const summary = await chequeService.getChequeSummary(startDate, endDate);
    res.json(summary);
  } catch (error) {
    console.error('Error fetching cheque summary:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get bank-wise summary
 * GET /api/cheques/bank-summary
 */
export const getBankWiseSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const summary = await chequeService.getBankWiseSummary(startDate, endDate);
    res.json(summary);
  } catch (error) {
    console.error('Error fetching bank-wise summary:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get cheque statistics
 * GET /api/cheques/stats
 */
export const getChequeStats = async (req, res) => {
  try {
    const stats = await chequeService.getChequeStats();
    res.json(stats);
  } catch (error) {
    console.error('Error fetching cheque stats:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Import cheques from sales
 * POST /api/cheques/import-from-sales
 */
export const importChequesFromSales = async (req, res) => {
  try {
    const result = await chequeService.importChequesFromSales();
    res.json({ 
      message: 'Cheques imported successfully', 
      ...result 
    });
  } catch (error) {
    console.error('Error importing cheques:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Generate PDF report for cheques
 * GET /api/cheques/pdf
 */
export const generateChequePDF = async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      status: req.query.status,
      bankName: req.query.bankName,
      retailerId: req.query.retailerId,
      customerName: req.query.customerName,
      driverId: req.query.driverId,
      amount: req.query.amount,
      amountMin: req.query.amountMin,
      amountMax: req.query.amountMax
    };

    // Check if specific cheque IDs are provided (for selected cheques only)
    const chequeIds = req.query.chequeIds ? req.query.chequeIds.split(',') : null;
    let cheques;

    if (chequeIds && chequeIds.length > 0) {
      const ChequeManagement = (await import('../models/ChequeManagement.js')).default;
      cheques = await ChequeManagement.find({ _id: { $in: chequeIds } })
        .populate('retailerId', 'name')
        .populate('driverId', 'name')
        .lean();

      // Keep the exact sequence received from UI selection.
      const orderIndex = new Map(chequeIds.map((id, index) => [String(id), index]));
      cheques.sort((a, b) => {
        const aIdx = orderIndex.get(String(a._id));
        const bIdx = orderIndex.get(String(b._id));
        return (aIdx ?? Number.MAX_SAFE_INTEGER) - (bIdx ?? Number.MAX_SAFE_INTEGER);
      });
    } else {
      const result = await chequeService.getAllCheques({ ...filters, limit: 10000 });
      cheques = result.cheques;
    }

    // Keep ERP order as-is; do not re-group by bank.
    const totalAmount      = cheques.reduce((sum, c) => sum + (c.amount || 0), 0);
    // Prepare ICICI-only subset for separate box
    const iciciCheques = (cheques || []).filter(c => (c.bankName || '').toString().toLowerCase().includes('icici'));
    const iciciTotalAmount = iciciCheques.reduce((s, c) => s + (c.amount || 0), 0);
    // If we will render an ICICI-only box, exclude those from the main "All Cheques" table
    const nonIciciCheques = iciciCheques.length > 0
      ? (cheques || []).filter(c => !( (c.bankName || '').toString().toLowerCase().includes('icici') ))
      : (cheques || []);

    // Create PDF
    const { default: PDFDocument } = await import('pdfkit');
    const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=cheque-report-${Date.now()}.pdf`);

    doc.on('error', (err) => {
      console.error('PDF generation error:', err);
      if (!res.headersSent) res.status(500).json({ error: 'PDF generation failed' });
    });
    doc.pipe(res);

    // NOTE: PDFKit's built-in Helvetica font does not support the Rs. (rupee) Unicode symbol (U+20B9).
    // We use "Rs." as the currency prefix throughout the PDF to avoid rendering as "1".
    const fmtAmt = (n) => `Rs.${(n || 0).toLocaleString('en-IN')}`;
    const pageW    = doc.page.width;   // 595
    const margin   = 50;
    const contentW = pageW - margin * 2; // 495

    // ══════════════════════════════════════════════════════════════════
    // HEADER — thick border box with company name (B&W)
    // ══════════════════════════════════════════════════════════════════
     const bannerH = 44;
     // Outer border box for title (smaller)
     doc.rect(margin, 20, contentW, bannerH).lineWidth(2).stroke('#000000');

     // Centered company name and subtitle
     doc.fontSize(22).font('Helvetica-Bold').fillColor('#000000')
       .text('MAHAVIR ENTERPRISES', margin, 26, { align: 'center', width: contentW });
     doc.fontSize(11).font('Helvetica').fillColor('#000000')
       .text('Cheque Management Report', margin, 46, { align: 'center', width: contentW });

    // ══════════════════════════════════════════════════════════════════
     // INFO BLOCK — compact single line (below header box)
    // ══════════════════════════════════════════════════════════════════
    const downloadDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const infoTop = 20 + bannerH + 8;

    // Print date only (remove total summary line at top)
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#000000')
      .text(`PRINT DATE: ${downloadDate}`, margin, infoTop, { width: contentW, align: 'left' });

    // Bank details box (right under header)
    const bankBoxW = 260;
    const bankBoxH = 36;
    const bankBoxX = pageW - margin - bankBoxW;
    const bankBoxY = infoTop + 10;
    doc.rect(bankBoxX, bankBoxY, bankBoxW, bankBoxH).lineWidth(0.8).stroke('#000000');
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#555555')
      .text('BANK DETAILS', bankBoxX + 8, bankBoxY + 6, { width: bankBoxW - 16, align: 'left' });
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
      .text('ICICI BANK | Fort Branch', bankBoxX + 8, bankBoxY + 18, { width: bankBoxW - 16, align: 'left' });
    doc.fontSize(9).font('Helvetica').fillColor('#000000')
      .text('A/c: 037605004433', bankBoxX + 8, bankBoxY + 28, { width: bankBoxW - 16, align: 'left' });

    // Thin rule under info block
    const dividerY = bankBoxY + bankBoxH + 8;
    doc.moveTo(margin, dividerY).lineTo(pageW - margin, dividerY).lineWidth(0.5).stroke('#000000');

     doc.y = dividerY + 6;

    // ══════════════════════════════════════════════════════════════════
    // TABLE HELPERS (B&W — header row is black fill, white text)
    // ══════════════════════════════════════════════════════════════════
    const cols = { srNo: 30, date: 80, cheque: 95, bank: 185, amount: 105 };
    const tableRight = margin + cols.srNo + cols.date + cols.cheque + cols.bank + cols.amount;

    const drawTableHeader = (y) => {
      doc.rect(margin, y, tableRight - margin, 18).fill('#000000');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#FFFFFF');
      let x = margin;
      doc.text('SR',       x, y + 5, { width: cols.srNo });                           x += cols.srNo;
      doc.text('DATE',     x, y + 5, { width: cols.date });                           x += cols.date;
      doc.text('CHEQUE #', x, y + 5, { width: cols.cheque });                         x += cols.cheque;
      doc.text('BANK',     x, y + 5, { width: cols.bank });                           x += cols.bank;
      doc.text('AMOUNT',   x, y + 5, { width: cols.amount, align: 'right' });
      doc.font('Helvetica').fillColor('#000000');
      return y + 18;
    };

    // Render a compact single table in the exact sequence.
    const renderTable = (sectionCheques) => {
      if (!sectionCheques || sectionCheques.length === 0) return;
      if (doc.y > 680) doc.addPage();

      const rowH = 16;
      let y = doc.y;
      y = drawTableHeader(y);

      sectionCheques.forEach((cheque, idx) => {
        if (y > 735) {
          doc.addPage();
          y = 40;
          y = drawTableHeader(y);
        }

        // Alternating rows: light grey fill for even rows (no colour)
        if (idx % 2 === 0) {
          doc.rect(margin, y, tableRight - margin, rowH).fill('#F2F2F2').stroke('#CCCCCC');
        } else {
          doc.rect(margin, y, tableRight - margin, rowH).fill('#FFFFFF').stroke('#CCCCCC');
        }

        doc.fontSize(8).font('Helvetica').fillColor('#000000');
        let x = margin;
        doc.text(String(idx + 1),                                                                    x, y + 5, { width: cols.srNo });                x += cols.srNo;
        doc.text(cheque.depositDate ? new Date(cheque.depositDate).toLocaleDateString('en-IN') : '-', x, y + 5, { width: cols.date });                x += cols.date;
        doc.text(cheque.chequeNumber || '-',                                                          x, y + 5, { width: cols.cheque });              x += cols.cheque;
        doc.text(cheque.bankName || '-',                                                              x, y + 5, { width: cols.bank });                x += cols.bank;
        doc.font('Helvetica-Bold')
           .text(fmtAmt(cheque.amount), x, y + 5, { width: cols.amount, align: 'right' });
        y += rowH;
      });

      // Bottom border
      doc.moveTo(margin, y).lineTo(tableRight, y).lineWidth(1).stroke('#000000');

      doc.y = y + 6;
    };

    // Render full list (All Cheques) excluding ICICI if ICICI box is present
    renderTable(nonIciciCheques);

    // Render ICICI-only box separately
    if (iciciCheques.length > 0) {
      // Ensure space
      if (doc.y > 700) doc.addPage();

      // Box title
      const boxX = margin;
      const boxW = contentW;
      const boxY = doc.y + 8; // small gap before box
      doc.rect(boxX, boxY, boxW, 18).lineWidth(1).stroke('#000000');
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
        .text('ICICI Bank Cheques', boxX + 8, boxY + 4, { width: boxW - 16, align: 'left' });

      // Move y just below the box with a small gap
      doc.y = boxY + 18 + 6;

      // Use a compact table for ICICI cheques
      // Match main table widths so the ICICI box aligns exactly
      const iciciCols = cols;
      const iciciTableRight = margin + iciciCols.srNo + iciciCols.date + iciciCols.cheque + iciciCols.bank + iciciCols.amount;

      // Header
      const iciciHeaderY = doc.y;
      doc.rect(margin, iciciHeaderY, iciciTableRight - margin, 18).fill('#000000');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#FFFFFF');
      let ix = margin;
      doc.text('SR', ix, iciciHeaderY + 5, { width: iciciCols.srNo }); ix += iciciCols.srNo;
      doc.text('DATE', ix, iciciHeaderY + 5, { width: iciciCols.date }); ix += iciciCols.date;
      doc.text('CHEQUE #', ix, iciciHeaderY + 5, { width: iciciCols.cheque }); ix += iciciCols.cheque;
      doc.text('BANK', ix, iciciHeaderY + 5, { width: iciciCols.bank }); ix += iciciCols.bank;
      doc.text('AMOUNT', ix, iciciHeaderY + 5, { width: iciciCols.amount, align: 'right' });
      doc.font('Helvetica').fillColor('#000000');
      doc.y = iciciHeaderY + 18;

      // Rows
      iciciCheques.forEach((cheque, idx) => {
        if (doc.y > 735) { doc.addPage(); doc.y = 40; }
        const rowH = 16;
        const rowY = doc.y;
        if (idx % 2 === 0) {
          doc.rect(margin, rowY, iciciTableRight - margin, rowH).fill('#F9F9F9').stroke('#CCCCCC');
        } else {
          doc.rect(margin, rowY, iciciTableRight - margin, rowH).fill('#FFFFFF').stroke('#CCCCCC');
        }

        doc.fontSize(8).font('Helvetica').fillColor('#000000');
        let x = margin;
        doc.text(String(idx + 1), x, rowY + 5, { width: iciciCols.srNo }); x += iciciCols.srNo;
        doc.text(cheque.depositDate ? new Date(cheque.depositDate).toLocaleDateString('en-IN') : '-', x, rowY + 5, { width: iciciCols.date }); x += iciciCols.date;
        doc.text(cheque.chequeNumber || '-', x, rowY + 5, { width: iciciCols.cheque }); x += iciciCols.cheque;
        doc.text(cheque.bankName || '-', x, rowY + 5, { width: iciciCols.bank }); x += iciciCols.bank;
        doc.font('Helvetica-Bold').text(fmtAmt(cheque.amount), x, rowY + 5, { width: iciciCols.amount, align: 'right' });
        doc.y = rowY + rowH;
      });

      // ICICI totals
      doc.moveTo(margin, doc.y).lineTo(iciciTableRight, doc.y).lineWidth(1).stroke('#000000');
      doc.y += 6;
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
        .text(`ICICI Total Cheques: ${iciciCheques.length}    Total Amount: ${fmtAmt(iciciTotalAmount)}`, margin + 8, doc.y, { width: iciciTableRight - margin - 16, align: 'right' });
      doc.y += 26;
    }

    // One compact total row at bottom.
    if (doc.y > 760) doc.addPage();
    doc.rect(margin, doc.y, contentW, 20).lineWidth(1).stroke('#000000');
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
      .text(
        `Total Cheques: ${cheques.length}    Total Amount: ${fmtAmt(totalAmount)}`,
        margin + 8,
        doc.y + 5,
        { width: contentW - 16, align: 'right' }
      );
    doc.y += 24;



    doc.end();
  } catch (error) {
    console.error('Error generating PDF:', error);
    if (!res.headersSent) res.status(500).json({ error: error.message });
  }
};

/**
 * Export selected bounced cheque cases with all linked recovery history.
 * POST /api/cheques/bounced-pdf
 */
export const generateBouncedRecoveryPDF = async (req, res) => {
  try {
    const requestedIds = req.body?.chequeIds;
    if (!Array.isArray(requestedIds) || requestedIds.length === 0 || requestedIds.length > 500 ||
      requestedIds.some((id) => typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id))) {
      return res.status(400).json({ error: 'Select between 1 and 500 valid bounced cheques to export.' });
    }
    const chequeIds = [...new Set(requestedIds)];
    const { cheques } = await chequeService.searchBouncedCheques('', chequeIds.length, chequeIds);
    if (cheques.length !== chequeIds.length) {
      return res.status(409).json({ error: 'Some selected cheques are no longer available in Bounced & Recovery. Refresh the list and select again.' });
    }
    const order = new Map(chequeIds.map((id, index) => [id, index]));
    cheques.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));

    // Fetch every recovery level in batches; new top-level re-bounce cycles
    // remain separate selected cases even though they carry an audit parentId.
    const recoveryMap = {};
    const seen = new Set(chequeIds);
    let parentIds = chequeIds;
    while (parentIds.length) {
      const recoveries = await ChequeManagement.find({
        parentChequeId: { $in: parentIds },
        $or: [{ isRecoveryCheque: true }, { source: 'Bounce Recovery' }]
      }).populate('driverId', 'name').sort({ recoveryDate: 1, depositDate: 1, createdAt: 1, _id: 1 }).lean();
      parentIds = [];
      for (const recovery of recoveries) {
        const id = String(recovery._id);
        if (seen.has(id)) continue;
        seen.add(id);
        const parentId = String(recovery.parentChequeId);
        (recoveryMap[parentId] ||= []).push(recovery);
        parentIds.push(id);
      }
    }
    const { createBouncedRecoveryPDF } = await import('../services/bouncedRecoveryReport.js');
    const doc = createBouncedRecoveryPDF(cheques, recoveryMap);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=bounced-recovery-report-${Date.now()}.pdf`);
    doc.on('error', (error) => {
      console.error('Bounced recovery PDF stream error:', error);
      res.destroy(error);
    });
    doc.pipe(res);
    doc.end();
  } catch (error) {
    console.error('Error exporting bounced recovery PDF:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Could not generate the bounced and recovery report.' });
  }
};

/** Search bounced cheques for recovery: GET /api/cheques/bounced-search. */
export const searchBouncedCheques = async (req, res) => {
  try {
    const { search, limit = 50 } = req.query;
    
    const result = await chequeService.searchBouncedCheques(search, parseInt(limit));
    res.json(result);
  } catch (error) {
    console.error('Error searching bounced cheques:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Record bounce recovery for a cheque
 * POST /api/cheques/:id/recovery
 */
export const recordBounceRecovery = async (req, res) => {
  try {
    const { id } = req.params;
    const recoveryData = req.body;
    const userId = req.user?._id;
    
    const result = await chequeService.recordBounceRecovery(id, recoveryData, userId);
    res.json(result);
  } catch (error) {
    console.error('Error recording bounce recovery:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Debug endpoint to check bounced cheques in database
 * GET /api/cheques/debug-bounced
 */
export const debugBouncedCheques = async (req, res) => {
  try {
    const ChequeManagement = (await import('../models/ChequeManagement.js')).default;
    
    // Get all cheques grouped by status
    const statusCounts = await ChequeManagement.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    // Get sample bounced cheques
    const bouncedCheques = await ChequeManagement.find({ status: 'Bounced' })
      .limit(10)
      .lean();
    
    res.json({
      statusCounts,
      bouncedCount: bouncedCheques.length,
      sampleBounced: bouncedCheques.map(c => ({
        _id: c._id,
        chequeNumber: c.chequeNumber,
        amount: c.amount,
        status: c.status,
        retailerName: c.retailerName,
        bankName: c.bankName,
        outstandingAmount: c.outstandingAmount,
        totalRecovered: c.totalRecovered
      }))
    });
  } catch (error) {
    console.error('Debug bounced error:', error);
    res.status(500).json({ error: error.message });
  }
};
