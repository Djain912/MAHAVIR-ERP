# Invoice-Wise Credit Tracking Implementation

## Date: December 23, 2025

## Overview
This document summarizes the implementation of invoice-wise credit tracking system that enables proper accounting ERP behavior with multi-invoice payment allocation.

---

## ✅ Features Implemented

### 1. Invoice-Wise Credit Tracking
Every credit entry is now linked to an invoice number for precise tracking:
- **Invoice Number Field**: Added to `CashCollection.creditAllocations` and `creditReceivedAllocations`
- **Ledger Entries**: All `CREDIT_GIVEN` and `CREDIT_RECEIVED` entries now include invoice numbers
- **Auto-Generation**: If no invoice number is provided, one is auto-generated from the collection ID

### 2. Allocate Payment to Multiple Invoices API
New backend service function `allocatePaymentToInvoices()`:
- **Location**: [creditLedgerService.js](backend/src/services/creditLedgerService.js)
- **Supports**: Cash, Cheque, and Online payments
- **Multi-Invoice**: One payment can be split across multiple invoices
- **Validation**: Prevents over-allocation (cannot allocate more than pending amount)
- **Cheque Integration**: Automatically creates `ChequeManagement` record with allocations

### 3. Customer Outstanding Invoices API
New API endpoint to get all pending invoices for a customer:
- **Endpoint**: `GET /api/credit-ledger/customer-outstanding/:customerId`
- **Returns**: 
  - Invoice number
  - Invoice date
  - Total amount
  - Paid amount
  - Pending amount
  - Customer details

### 4. Payment Allocation API
New API endpoint to process invoice-wise payments:
- **Endpoint**: `POST /api/credit-ledger/allocate-payment`
- **Body**:
```json
{
  "customerId": "...",
  "customerName": "Party Name",
  "customerType": "Retailer",
  "paymentMode": "CASH|CHEQUE|ONLINE",
  "totalAmount": 5000,
  "allocations": [
    { "invoiceNumber": "INV-001", "amount": 2000 },
    { "invoiceNumber": "INV-002", "amount": 3000 }
  ],
  "chequeDetails": {
    "chequeNumber": "123456",
    "chequeDate": "2025-12-25",
    "bankName": "SBI"
  }
}
```

### 5. Admin UI - Receive Payment Modal
Enhanced Credit Management page with new functionality:
- **Receive Payment Button**: Shows next to parties with outstanding balance
- **Pending Invoices List**: Displays all unpaid invoices with amounts
- **Allocation Input**: Per-invoice amount allocation
- **Full Button**: Quick-fill entire pending amount for an invoice
- **Cheque Details**: Collapsible section when payment mode is CHEQUE
- **Validation**: Total allocated must equal payment amount

---

## Files Modified

### Backend

| File | Changes |
|------|---------|
| [CashCollection.js](backend/src/models/CashCollection.js) | Added `invoiceNumber` field to `creditAllocations` and `creditReceivedAllocations` schemas |
| [creditLedgerService.js](backend/src/services/creditLedgerService.js) | Added `allocatePaymentToInvoices()` and `getCustomerOutstandingInvoices()` functions |
| [creditLedger.js](backend/src/routes/creditLedger.js) | Added `/customer-outstanding/:customerId` and `/allocate-payment` routes |
| [cashCollectionService.js](backend/src/services/cashCollectionService.js) | Updated bifurcation to include invoice numbers in ledger entries |

### Frontend

| File | Changes |
|------|---------|
| [CreditManagement.jsx](admin-dashboard/src/pages/CreditManagement.jsx) | Added payment allocation modal with invoice selection UI |
| [creditLedgerService.js](admin-dashboard/src/services/creditLedgerService.js) | Added `getCustomerOutstandingInvoices()` and `allocatePaymentToInvoices()` API calls |

---

## Data Flow

### 1. Credit Given (Driver Collection)
```
Driver submits collection with credit
    ↓
Bifurcation creates CreditLedger entry
    - transactionType: 'CREDIT_GIVEN'
    - invoiceNumber: from allocation or auto-generated
    - amount: positive (increases balance)
    ↓
Running balance updated for customer
```

### 2. Credit Received (Admin Allocation)
```
Admin opens Credit Management
    ↓
Selects party → "Receive Payment" button
    ↓
Modal loads pending invoices
    ↓
Admin enters amount and allocates to invoices
    ↓
API creates CreditLedger entries per invoice
    - transactionType: 'CREDIT_RECEIVED'
    - invoiceNumber: selected invoice
    - amount: negative (decreases balance)
    ↓
If CHEQUE: ChequeManagement record created with allocations
    ↓
Running balances updated
```

### 3. One Cheque → Multiple Invoices
```
₹5000 cheque received
    ↓
Allocate:
    - Invoice A: ₹1000
    - Invoice B: ₹4000
    ↓
Creates:
    - 1 ChequeManagement record (₹5000) with allocations array
    - 2 CreditLedger entries (one per invoice)
    ↓
Each invoice's pending amount reduced correctly
```

---

## Validation Rules

1. **Total Allocation = Payment Amount**: Cannot have unallocated amounts
2. **No Over-Allocation**: Cannot allocate more than invoice's pending amount
3. **Cheque Required Fields**: If CHEQUE mode, chequeNumber and bankName are required
4. **Customer Validation**: Customer must exist in Retailer/Wholesaler collection

---

## Testing Checklist

- [ ] Create new credit entry with invoice number
- [ ] View outstanding invoices for a customer
- [ ] Allocate cash payment to single invoice
- [ ] Allocate cash payment to multiple invoices
- [ ] Allocate cheque payment to single invoice
- [ ] Allocate cheque to multiple invoices (split)
- [ ] Verify ChequeManagement record created with allocations
- [ ] Verify running balances updated correctly
- [ ] Verify party total outstanding reduced
- [ ] Verify invoice pending amount reduced

---

## Backward Compatibility

- ✅ Existing credits without invoice numbers still work
- ✅ Old bifurcation data remains valid
- ✅ Reports continue to function
- ✅ Party balance calculations unaffected
- ✅ Invoice number is optional (auto-generated if missing)

---

## Next Steps (Optional Enhancements)

1. **Driver App Invoice Selection**: Allow drivers to specify invoice numbers during collection
2. **Auto-Allocation**: Automatically allocate payments to oldest invoices first (FIFO)
3. **Partial Payment Tracking**: Show partial payment history per invoice
4. **Invoice Aging Report**: Report showing invoices by age (30/60/90 days)
5. **Payment Reminder**: Alert for invoices nearing due date

---

## Support

For issues with this implementation, check:
1. Backend console for API errors
2. Browser console for frontend errors
3. MongoDB for data integrity

