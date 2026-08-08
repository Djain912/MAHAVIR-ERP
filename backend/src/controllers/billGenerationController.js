/**
 * Bill Generation Controller
 * Handles bill generation for wholesalers
 */

import * as billGenerationService from '../services/billGenerationService.js';
import { successResponse, errorResponse } from '../utils/response.js';

/**
 * Get wholesalers with dispatch summary
 * GET /api/bills/wholesalers
 */
export const getWholesalersWithSummary = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    
    const wholesalers = await billGenerationService.getWholesalersWithDispatchSummary(
      startDate,
      endDate
    );

    return successResponse(res, 200, 'Wholesalers retrieved successfully', wholesalers);
  } catch (error) {
    next(error);
  }
};

/**
 * Get bill data for a wholesaler
 * GET /api/bills/wholesaler/:wholesalerId
 */
export const getWholesalerBillData = async (req, res, next) => {
  try {
    const { wholesalerId } = req.params;
    const { startDate, endDate } = req.query;

    const billData = await billGenerationService.generateWholesalerBill(
      wholesalerId,
      startDate,
      endDate
    );

    return successResponse(res, 200, 'Bill data generated successfully', billData);
  } catch (error) {
    next(error);
  }
};

/**
 * Generate PDF bill for a wholesaler
 * POST /api/bills/generate-pdf
 */
export const generatePDFBill = async (req, res, next) => {
  try {
    const { wholesalerId, startDate, endDate } = req.body;

    if (!wholesalerId) {
      return errorResponse(res, 400, 'Wholesaler ID is required');
    }

    const billData = await billGenerationService.generateWholesalerBill(
      wholesalerId,
      startDate,
      endDate
    );

    // Create PDF
    const { default: PDFDocument } = await import('pdfkit');
    const doc = new PDFDocument({ margin: 50 });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=bill-${billData.wholesaler.businessName}-${Date.now()}.pdf`
    );

    // Pipe PDF to response
    doc.pipe(res);

    // Header
    doc.fontSize(20).text('MAHAVIR ENTERPRISE', { align: 'center' });
    doc.fontSize(10).text('Coca-Cola Distributor', { align: 'center' });
    doc.fontSize(10).text('Contact: 0504233283', { align: 'center' });
    doc.moveDown();

    // Bill Title
    doc.fontSize(16).text('TAX INVOICE', { align: 'center', underline: true });
    doc.moveDown();

    // Bill Details
    const billNumber = `INV-${Date.now()}`;
    const billDate = new Date().toLocaleDateString('en-IN');
    
    doc.fontSize(10);
    doc.text(`Bill No: ${billNumber}`, 50, doc.y);
    doc.text(`Date: ${billDate}`, 400, doc.y - 12, { align: 'right' });
    doc.moveDown();

    // Wholesaler Details
    doc.fontSize(12).text('Bill To:', { underline: true });
    doc.fontSize(10);
    doc.text(billData.wholesaler.businessName || billData.wholesaler.name);
    doc.text(billData.wholesaler.address || '');
    doc.text(`${billData.wholesaler.city || ''}, ${billData.wholesaler.state || ''} - ${billData.wholesaler.pincode || ''}`);
    doc.text(`Phone: ${billData.wholesaler.phone}`);
    if (billData.wholesaler.gstNumber) {
      doc.text(`GST No: ${billData.wholesaler.gstNumber}`);
    }
    doc.moveDown();

    // Bill Period
    if (billData.billPeriod.startDate && billData.billPeriod.endDate) {
      doc.fontSize(10).text(
        `Period: ${new Date(billData.billPeriod.startDate).toLocaleDateString('en-IN')} to ${new Date(billData.billPeriod.endDate).toLocaleDateString('en-IN')}`
      );
      doc.moveDown();
    }

    // Table Header
    const tableTop = doc.y;
    const col1 = 50;
    const col2 = 120;
    const col3 = 250;
    const col4 = 320;
    const col5 = 380;
    const col6 = 450;

    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Date', col1, tableTop);
    doc.text('Dispatch #', col2, tableTop);
    doc.text('Product', col3, tableTop);
    doc.text('Qty', col4, tableTop);
    doc.text('Rate', col5, tableTop);
    doc.text('Amount', col6, tableTop);

    doc.moveTo(col1, tableTop + 15).lineTo(550, tableTop + 15).stroke();
    doc.font('Helvetica');

    // Table Rows
    let y = tableTop + 25;
    billData.items.forEach((item, index) => {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }

      doc.fontSize(9);
      doc.text(new Date(item.dispatchDate).toLocaleDateString('en-IN'), col1, y, { width: 60 });
      doc.text(item.dispatchNumber || 'N/A', col2, y, { width: 120 });
      doc.text(item.productName, col3, y, { width: 60 });
      doc.text(item.quantity.toString(), col4, y, { width: 50 });
      doc.text(`Rs. ${item.price.toFixed(2)}`, col5, y, { width: 60 });
      doc.text(`Rs. ${item.amount.toFixed(2)}`, col6, y, { width: 80 });

      y += 20;
    });

    // Add some space before summary
    y += 10;
    doc.moveTo(col1, y).lineTo(550, y).stroke();
    y += 20;

    // Summary
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Subtotal:', 400, y);
    doc.text(`Rs. ${billData.summary.totalAmount.toFixed(2)}`, 450, y, { align: 'right' });
    y += 20;

    doc.text('CGST (9%):', 400, y);
    doc.text(`Rs. ${billData.summary.cgst.toFixed(2)}`, 450, y, { align: 'right' });
    y += 20;

    doc.text('SGST (9%):', 400, y);
    doc.text(`Rs. ${billData.summary.sgst.toFixed(2)}`, 450, y, { align: 'right' });
    y += 20;

    doc.moveTo(400, y).lineTo(550, y).stroke();
    y += 10;

    doc.fontSize(12);
    doc.text('Grand Total:', 400, y);
    doc.text(`Rs. ${billData.summary.grandTotal.toFixed(2)}`, 450, y, { align: 'right' });

    // Footer
    doc.fontSize(8).font('Helvetica');
    doc.text('Thank you for your business!', 50, 750, { align: 'center' });
    doc.text('This is a computer generated invoice', 50, 765, { align: 'center' });

    // Finalize PDF
    doc.end();
  } catch (error) {
    console.error('Error generating PDF:', error);
    next(error);
  }
};
