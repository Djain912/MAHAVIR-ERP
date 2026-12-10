/**
 * Business Analytics Controller
 * Handles comprehensive analytics API endpoints with export functionality
 */

import businessAnalyticsService from '../services/businessAnalyticsService.js';
import { EXCEL_DATE_FORMAT, toExcelDate } from '../utils/excelDate.js';
import { createAsyncResultCache } from '../utils/asyncResultCache.js';
import { buildCounterSalePartyReport } from '../utils/counterSalesReport.js';
import { businessAnalyticsDates, businessCalendarDay } from '../utils/businessAnalyticsDates.js';

// See executiveAnalyticsController: these builds are the heaviest allocations in
// the process, so the reuse window covers navigation, not just concurrent hits.
const getCachedBusinessAnalytics = createAsyncResultCache({ ttlMs: 30000, maxEntries: 2 });

/**
 * Get comprehensive business analytics
 * GET /api/business-analytics
 */
export const getBusinessAnalytics = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    let start, end;
    try {
      ({ start, end } = businessAnalyticsDates(req.query.allTime === 'true' ? new Date(0) : startDate || new Date(), endDate || new Date()));
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }

    const cacheKey = `${start.toISOString()}:${end.toISOString()}`;
    const analytics = await getCachedBusinessAnalytics(
      cacheKey,
      () => businessAnalyticsService.getComprehensiveAnalytics(start, end)
    );

    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    console.error('Error fetching business analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching business analytics',
      error: error.message
    });
  }
};

/**
 * Export analytics data to Excel
 * GET /api/business-analytics/export
 */
export const exportAnalytics = async (req, res) => {
  try {
    const { startDate, endDate, reportType } = req.query;
    
    let start, end;
    try {
      ({ start, end } = businessAnalyticsDates(req.query.allTime === 'true' ? new Date(0) : startDate || new Date(), endDate || new Date()));
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }

    const data = await businessAnalyticsService.getExportData(start, end, reportType);

    // Create Excel workbook
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Mahavir ERP';
    workbook.created = new Date();

    const productKey = reportType === 'counter-sales' ? req.query.productKey : null;
    const sheet = workbook.addWorksheet(productKey ? 'Party Summary' : reportType || 'Report');

    // Style for headers
    const headerStyle = {
      font: { bold: true, color: { argb: 'FFFFFF' } },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E293B' } },
      alignment: { horizontal: 'center', vertical: 'middle' },
      border: {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      }
    };

    // Configure columns based on report type
    switch (reportType) {
      case 'collections':
        sheet.columns = [
          { header: 'Date', key: 'date', width: 15 },
          { header: 'Driver', key: 'driver', width: 20 },
          { header: 'Expected', key: 'expected', width: 15 },
          { header: 'Cash Collected', key: 'cash', width: 15 },
          { header: 'Cheque', key: 'cheque', width: 15 },
          { header: 'Credit Given', key: 'credit', width: 15 },
          { header: 'Total Collected', key: 'total', width: 15 },
          { header: 'Variance', key: 'variance', width: 15 },
          { header: 'Bill Cancel', key: 'billCancel', width: 15 },
          { header: 'Status', key: 'status', width: 12 }
        ];
        data.forEach(item => {
          sheet.addRow({
            date: toExcelDate(item.collectionDate),
            driver: item.driverId?.name || item.driverName || 'Unknown',
            expected: item.expectedCash || 0,
            cash: item.totalCashCollected || 0,
            cheque: item.totalChequeReceived || 0,
            credit: item.totalCreditGiven || 0,
            total: (item.totalCashCollected || 0) + (item.totalChequeReceived || 0),
            variance: item.variance || 0,
            billCancel: item.totalBillCancelAmount || 0,
            status: item.status || 'Submitted'
          });
        });
        break;

      case 'dispatches':
        sheet.columns = [
          { header: 'Date', key: 'date', width: 15 },
          { header: 'Load Number', key: 'loadNumber', width: 18 },
          { header: 'Driver', key: 'driver', width: 20 },
          { header: 'Picklist Value', key: 'picklistValue', width: 15 },
          { header: 'Counter Sale Value', key: 'counterValue', width: 15 },
          { header: 'Total Value', key: 'totalValue', width: 15 },
          { header: 'Status', key: 'status', width: 12 }
        ];
        data.forEach(item => {
          sheet.addRow({
            date: toExcelDate(item.scheduledDate),
            loadNumber: item.loadNumber || 'N/A',
            driver: item.driverName || 'Unknown',
            picklistValue: item.pickListTotals?.totalCollected || item.pickListTotals?.totalMrpValue || 0,
            counterValue: item.counterSalesTotals?.totalAmount || 0,
            totalValue: item.grandTotals?.totalExpectedCollection || item.totalStockValue || 0,
            status: item.status || 'Pending'
          });
        });
        break;

      case 'counter-sales': {
        const { lines, parties } = buildCounterSalePartyReport(data, productKey);
        const partyColumns = [
          { header: 'SKU', key: 'sku', width: 20 },
          { header: 'Product', key: 'product', width: 48 },
          { header: 'Party Name', key: 'party', width: 30 },
          { header: 'Party Phone', key: 'phone', width: 18 },
          { header: 'Party Type', key: 'partyType', width: 16 },
          { header: 'Total Quantity', key: 'quantity', width: 18 },
          { header: 'Orders', key: 'orderCount', width: 12 },
          { header: 'Line Amount Total', key: 'lineAmount', width: 20 }
        ];
        if (productKey) {
          sheet.columns = partyColumns;
          sheet.addRows(parties);
        } else {
          sheet.columns = [
            { header: 'Date', key: 'date', width: 15 },
            { header: 'Order Number', key: 'orderNumber', width: 18 },
            { header: 'Customer', key: 'customer', width: 25 },
            { header: 'Customer Type', key: 'customerType', width: 12 },
            { header: 'Total Amount', key: 'totalAmount', width: 15 },
            { header: 'Paid Amount', key: 'paidAmount', width: 15 },
            { header: 'Balance', key: 'balance', width: 15 },
            { header: 'Status', key: 'status', width: 12 },
            { header: 'Payment Status', key: 'paymentStatus', width: 16 }
          ];
          for (const order of data) {
            sheet.addRow({
              date: toExcelDate(businessCalendarDay(order.createdAt)), orderNumber: order.orderNumber || '',
              customer: order.customerName || 'Unknown', customerType: order.customerType || '',
              totalAmount: order.totalAmount || 0, paidAmount: order.paidAmount || 0,
              balance: (order.totalAmount || 0) - (order.paidAmount || 0),
              status: order.status, paymentStatus: order.paymentStatus
            });
          }
          const partySheet = workbook.addWorksheet('Party Summary');
          partySheet.columns = partyColumns;
          partySheet.addRows(parties);
        }
        const skuSheet = workbook.addWorksheet('SKU by Party');
        skuSheet.columns = [
          { header: 'Order Date', key: 'date', width: 15 },
          { header: 'Order Number', key: 'orderNumber', width: 20 },
          { header: 'Party Name', key: 'party', width: 30 },
          { header: 'Party Phone', key: 'phone', width: 18 },
          { header: 'Party Type', key: 'partyType', width: 16 },
          { header: 'SKU', key: 'sku', width: 20 },
          { header: 'Product', key: 'product', width: 48 },
          { header: 'Quantity', key: 'quantity', width: 16 },
          { header: 'Unit Price', key: 'unitPrice', width: 16 },
          { header: 'Line Amount', key: 'lineAmount', width: 18 },
          { header: 'Order Status', key: 'status', width: 16 }
        ];
        skuSheet.addRows(lines.map(line => ({ ...line, date: toExcelDate(businessCalendarDay(line.date)) })));
        break;
      }

      case 'expenses':
        sheet.columns = [
          { header: 'Date', key: 'date', width: 15 },
          { header: 'Category', key: 'category', width: 18 },
          { header: 'Description', key: 'description', width: 35 },
          { header: 'Amount', key: 'amount', width: 15 },
          { header: 'Payment Mode', key: 'paymentMode', width: 15 },
          { header: 'Paid To', key: 'paidTo', width: 20 }
        ];
        data.forEach(item => {
          sheet.addRow({
            date: toExcelDate(item.date),
            category: item.category || 'Other',
            description: item.description || '',
            amount: item.amount || 0,
            paymentMode: item.paymentMode || 'Cash',
            paidTo: item.paidTo || ''
          });
        });
        break;

      case 'cheques':
        sheet.columns = [
          { header: 'Deposit Date', key: 'date', width: 15 },
          { header: 'Cheque Number', key: 'chequeNumber', width: 18 },
          { header: 'Bank Name', key: 'bankName', width: 20 },
          { header: 'Amount', key: 'amount', width: 15 },
          { header: 'Party Name', key: 'partyName', width: 25 },
          { header: 'Source', key: 'source', width: 18 },
          { header: 'Status', key: 'status', width: 12 }
        ];
        data.forEach(item => {
          sheet.addRow({
            date: toExcelDate(item.depositDate),
            chequeNumber: item.chequeNumber || 'N/A',
            bankName: item.bankName || 'N/A',
            amount: item.amount || 0,
            partyName: item.retailerName || 'N/A',
            source: item.source || 'Manual Entry',
            status: item.status || 'Pending'
          });
        });
        break;

      case 'credits':
        sheet.columns = [
          { header: 'Party Name', key: 'partyName', width: 25 },
          { header: 'Party Type', key: 'partyType', width: 12 },
          { header: 'Contact', key: 'contact', width: 15 },
          { header: 'Credit Given', key: 'creditGiven', width: 15 },
          { header: 'Payment Received', key: 'paymentReceived', width: 15 },
          { header: 'Outstanding', key: 'outstanding', width: 15 },
          { header: 'Credit Limit', key: 'creditLimit', width: 15 },
          { header: 'Status', key: 'status', width: 12 }
        ];
        data.forEach(item => {
          sheet.addRow({
            partyName: item.partyName || 'Unknown',
            partyType: item.partyType || 'N/A',
            contact: item.contactNumber || '',
            creditGiven: item.totalCreditGiven || 0,
            paymentReceived: item.totalPaymentReceived || 0,
            outstanding: item.outstandingBalance || 0,
            creditLimit: item.creditLimit || 0,
            status: item.creditStatus || 'Active'
          });
        });
        break;

      default:
        sheet.columns = [{ header: 'Data', key: 'data', width: 50 }];
        data.forEach(item => {
          sheet.addRow({ data: JSON.stringify(item) });
        });
    }

    for (const worksheet of workbook.worksheets) {
      worksheet.getRow(1).eachCell(cell => Object.assign(cell, headerStyle));
      worksheet.getRow(1).height = 25;
      worksheet.views = [{ state: 'frozen', ySplit: 1 }];
      worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, worksheet.rowCount), column: worksheet.columnCount } };
      for (const column of worksheet.columns) {
        if (column.key === 'date') column.numFmt = EXCEL_DATE_FORMAT;
        else if (column.key === 'quantity') column.numFmt = '#,##0.00';
        else if (column.key === 'orderCount') column.numFmt = '0';
        else if (['totalAmount', 'paidAmount', 'balance', 'unitPrice', 'lineAmount', 'amount', 'expected', 'cash', 'cheque', 'credit', 'total', 'variance', 'billCancel', 'picklistValue', 'counterValue', 'totalValue', 'outstanding', 'creditGiven', 'paymentReceived', 'creditLimit'].includes(column.key)) column.numFmt = '₹#,##0.00';
      }
      const footer = worksheet.rowCount + 2;
      worksheet.getCell(`A${footer}`).value = `Period: ${req.query.allTime === 'true' ? 'All time' : startDate || start.toLocaleDateString('en-CA')} to ${endDate || end.toLocaleDateString('en-CA')}`;
      worksheet.getCell(`A${footer + 1}`).value = `Report Generated: ${new Date().toLocaleString('en-IN')}`;
    }

    // Generate buffer
    const buffer = await workbook.xlsx.writeBuffer();

    // Set response headers
    const fileName = `${reportType}_report_${start.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}_to_${end.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', buffer.length);

    res.send(buffer);
  } catch (error) {
    console.error('Error exporting analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Error exporting analytics',
      error: error.message
    });
  }
};

/**
 * Get quick stats for dashboard widgets
 * GET /api/business-analytics/quick-stats
 */
export const getQuickStats = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Get today's data only
    const analytics = await businessAnalyticsService.getComprehensiveAnalytics(today, tomorrow);

    res.json({
      success: true,
      data: {
        today: {
          collections: analytics.collections.totalCollections,
          cashCollected: analytics.collections.totalCash,
          chequeReceived: analytics.collections.totalCheque,
          creditGiven: analytics.collections.totalCredit,
          variance: analytics.collections.totalVariance,
          expenses: analytics.expenses.totalAmount,
          netCash: analytics.collections.totalCash - analytics.expenses.totalAmount
        },
        summary: analytics.summary
      }
    });
  } catch (error) {
    console.error('Error fetching quick stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching quick stats',
      error: error.message
    });
  }
};

export default {
  getBusinessAnalytics,
  exportAnalytics,
  getQuickStats
};
