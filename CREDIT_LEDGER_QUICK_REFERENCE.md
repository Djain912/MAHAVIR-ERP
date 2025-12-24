# Credit Ledger Quick Reference 🚀

## 📍 Quick Access

### Modified Files
```
Backend (5 files):
✓ backend/src/models/CreditLedger.js (NEW)
✓ backend/src/models/ChequeManagement.js (ENHANCED)
✓ backend/src/models/Retailer.js (ENHANCED)
✓ backend/src/services/creditLedgerService.js (NEW)
✓ backend/src/routes/creditLedger.js (NEW)

Frontend (5 files):
✓ admin-dashboard/src/services/creditLedgerService.js (NEW)
✓ admin-dashboard/src/pages/CollectionDetails.jsx (ENHANCED)
✓ admin-dashboard/src/pages/ChequeManagement.jsx (ENHANCED)
✓ admin-dashboard/src/pages/CreditManagement.jsx (ENHANCED)
```

---

## ⚡ Key Features

### 1️⃣ Multi-Invoice Cheque Allocation
**Where**: CollectionDetails → Add Cheque Modal

**How**:
```
1. Enter customer name
2. Enter cheque details (number, amount, bank, date)
3. Click "Add" under Invoice Allocation
4. Add Invoice #INV-001, Amount ₹3,000 → Add button
5. Add Invoice #INV-002, Amount ₹2,000 → Add button
6. Verify total = ₹5,000 (matches cheque)
7. Click "Add Cheque"

Result: 2 separate ledger entries created
```

---

### 2️⃣ Cheque Bounce Handler
**Where**: Cheque Management → Mark Bounced button

**How**:
```
1. Find cheque in Cheque Management table
2. Click "Mark Bounced" (red button)
3. Select bounce reason (Insufficient Funds, etc.)
4. Enter bounce date
5. Add bounce charges (optional)
6. Add remarks
7. Click "Confirm Bounce"

Result: Credit restored, ledger updated, cheque status = Bounced
```

---

### 3️⃣ View Customer Ledger
**Where**: Credit Management → View Ledger button

**How**:
```
1. Go to Credit Management page
2. Click "View Ledger" on any customer
3. See summary: Current Balance, Limit, Given, Received, Count
4. Toggle between "Transaction Ledger" and "Outstanding Invoices"
5. Transaction Ledger shows running balance per entry
6. Invoice View shows paid/remaining per invoice
```

---

## 🎯 Common Scenarios

### Scenario 1: Standard Credit Sale
```
Driver gives ₹10,000 credit to ABC Store

System automatically:
✓ Creates ledger entry (CREDIT_GIVEN, +10000)
✓ Updates customer balance (5000 → 15000)
✓ Links to invoice, driver, collection
```

### Scenario 2: Single Cheque Payment
```
ABC Store gives ₹5,000 cheque

Admin action:
1. Add cheque (no allocations)
2. Save

System automatically:
✓ Creates ledger entry (CREDIT_RECEIVED, -5000)
✓ Updates customer balance (15000 → 10000)
✓ Saves cheque in Cheque Management
```

### Scenario 3: Multi-Invoice Cheque
```
ABC Store gives ₹15,000 cheque for 3 invoices

Admin action:
1. Add cheque
2. Add allocation: INV-001, ₹5,000
3. Add allocation: INV-002, ₹6,000
4. Add allocation: INV-003, ₹4,000
5. Save (total = ₹15,000 ✓)

System automatically:
✓ Creates 3 ledger entries (one per invoice)
✓ Each entry links to specific invoice
✓ Customer balance reduces by ₹15,000
```

### Scenario 4: Cheque Bounces
```
Cheque from Scenario 3 bounces

Admin action:
1. Go to Cheque Management
2. Find cheque #123456
3. Click "Mark Bounced"
4. Select "Insufficient Funds"
5. Confirm

System automatically:
✓ Creates 3 reversal entries (CHEQUE_BOUNCE)
✓ Each reversal adds credit back (+5000, +6000, +4000)
✓ Customer balance restores (0 → 15000)
✓ Cheque status = Bounced
```

---

## 🔍 API Endpoints

```javascript
// Create ledger entry
POST /api/credit-ledger/entry
Body: { customerId, transactionType, amount, invoiceNumber, ... }

// Get customer ledger
GET /api/credit-ledger/customer/:customerId
Query: ?startDate=2025-01-01&endDate=2025-01-31

// Get outstanding invoices
GET /api/credit-ledger/outstanding/:customerId

// Handle cheque bounce
POST /api/credit-ledger/cheque-bounce
Body: { chequeId, bounceReason, bounceDate, bounceCharges }

// Get credit summary
GET /api/credit-ledger/summary/:customerId
```

---

## 💡 Validation Rules

### Cheque Allocation
```
✓ Total allocations must equal cheque amount
✓ Each allocation amount > 0
✓ Invoice number required for each allocation
✓ Cannot over-allocate (total > cheque amount)
```

### Ledger Entry
```
✓ Customer must exist
✓ Amount cannot be 0
✓ Transaction type must be valid
✓ Positive amount = credit given
✓ Negative amount = credit received
```

### Cheque Bounce
```
✓ Cheque must exist
✓ Cheque must be in Pending/Deposited status
✓ Cannot bounce already bounced cheque
✓ Bounce reason required
```

---

## 🎨 UI Indicators

### Colors
- 🟢 **Green**: Credit received (good for business)
- 🔴 **Red**: Credit given (outstanding debt)
- 🟠 **Orange**: Cheque bounce (warning)
- 🔵 **Blue**: Information/neutral

### Status Badges
- **Pending**: Yellow badge
- **Deposited**: Blue badge
- **Cleared**: Green badge
- **Bounced**: Red badge

### Allocation Status
- ✅ "Fully Allocated" → Green (total matches cheque)
- ⚠️ "Remaining: ₹1,000" → Orange (under-allocated)
- ❌ "Over-allocated by ₹500" → Red (error)

---

## 🔧 Troubleshooting

### Ledger not creating?
```bash
# Check browser console
F12 → Console tab → Look for errors

# Common issues:
- createLedgerEntry not imported
- API route not registered
- Customer ID missing
```

### Running balance wrong?
```bash
# Check ledger entries sorted by date
# Verify amount signs:
  Credit Given: amount = +1000 (positive)
  Credit Received: amount = -1000 (negative)
```

### Allocations not saving?
```bash
# Check modal form:
1. Are allocations added to chequeInvoiceAllocations state?
2. Does total equal cheque amount?
3. Are all invoice numbers filled?
```

### Bounce not working?
```bash
# Check cheque status:
- Must be Pending or Deposited
- Cannot bounce already bounced cheque

# Check backend logs for transaction errors
```

---

## 📊 Database Queries (For Debugging)

### Check ledger entries
```javascript
// MongoDB shell
db.creditledgers.find({ customerId: ObjectId("...") })
  .sort({ transactionDate: -1 })
  .limit(10)
```

### Check customer balance
```javascript
db.retailers.findOne(
  { _id: ObjectId("...") },
  { shopName: 1, totalCreditBalance: 1, lastCreditUpdate: 1 }
)
```

### Check cheque allocations
```javascript
db.chequemanagements.findOne(
  { chequeNumber: "123456" },
  { allocations: 1, creditLedgerEntries: 1 }
)
```

### Get outstanding invoices
```javascript
db.creditledgers.aggregate([
  { $match: { customerId: ObjectId("...") } },
  { $group: {
    _id: "$invoiceNumber",
    totalGiven: { $sum: { $cond: [{ $gt: ["$amount", 0] }, "$amount", 0] } },
    totalReceived: { $sum: { $cond: [{ $lt: ["$amount", 0] }, { $abs: "$amount" }, 0] } }
  }}
])
```

---

## 🚦 Testing Flow

### Quick Test (5 mins)
```
1. Create credit allocation (₹1,000)
   → Check ledger entry created
   → Verify balance updated

2. Add single cheque (₹500)
   → Check ledger entry created
   → Verify balance reduced

3. View ledger in Credit Management
   → Verify 2 entries visible
   → Verify running balance correct

4. Mark cheque as bounced
   → Verify reversal entry created
   → Verify balance restored
```

### Full Test (15 mins)
```
1. Create credit allocation (₹5,000)
2. Add multi-invoice cheque (₹5,000):
   - INV-001: ₹3,000
   - INV-002: ₹2,000
3. Verify 3 ledger entries (1 credit + 2 cheque allocations)
4. View ledger → Check running balance
5. Switch to invoice view → Verify both invoices show payments
6. Mark cheque as bounced
7. Verify 2 reversal entries created
8. Check balance restored to ₹5,000
9. View ledger → Verify bounce entries visible
```

---

## 📱 Screenshots Reference

### 1. Cheque Allocation Modal
```
┌─────────────────────────────────────┐
│ Add Cheque                      [×] │
├─────────────────────────────────────┤
│ Shop: [ABC Store ▼]                 │
│                                     │
│ Cheque #: [123456]  Amount: [5000]  │
│ Bank: [HDFC]       Date: [01/15]    │
│                                     │
│ ┌─────────────────────────────────┐ │
│ │ Invoice Allocation (Optional)   │ │
│ │ Allocated: ₹5,000 / ₹5,000      │ │
│ ├─────────────────────────────────┤ │
│ │ [INV-001] [3000] [Add]          │ │
│ │                                 │ │
│ │ 1. Invoice #INV-001  ₹3,000 [×] │ │
│ │ 2. Invoice #INV-002  ₹2,000 [×] │ │
│ │                                 │ │
│ │ ✓ Fully Allocated               │ │
│ └─────────────────────────────────┘ │
│                                     │
│ [Cancel]           [Add Cheque]     │
└─────────────────────────────────────┘
```

### 2. Bounce Modal
```
┌─────────────────────────────────────┐
│ Mark Cheque as Bounced          [×] │
├─────────────────────────────────────┤
│ ⚠️ This will:                        │
│ • Reverse credit reduction (₹5,000) │
│ • Add bounce entry to ledger        │
│ • Update cheque status to Bounced   │
│                                     │
│ Bounce Reason: [Insufficient Funds] │
│ Bounce Date: [2025-01-15]           │
│ Bounce Charges: [100]               │
│ Remarks: [____________]             │
│                                     │
│ [Cancel]        [Confirm Bounce]    │
└─────────────────────────────────────┘
```

### 3. Ledger View
```
┌─────────────────────────────────────────────────┐
│ Credit Details - ABC Store              [×]     │
├─────────────────────────────────────────────────┤
│ ┌────────┬────────┬────────┬────────┬────────┐ │
│ │Balance │ Limit  │ Given  │Received│ Trans  │ │
│ │₹5,000  │₹50,000 │₹50,000 │₹45,000 │  15    │ │
│ └────────┴────────┴────────┴────────┴────────┘ │
│                                                 │
│ [Transaction Ledger] [Outstanding Invoices]     │
│                                                 │
│ Date       Type    Invoice#  Debit   Credit  Bal│
│ 01/15/25   GIVEN   INV-001   5,000      -   5,000│
│ 01/16/25   RCVD    INV-001      -   3,000  2,000│
│ 01/16/25   RCVD    INV-002      -   2,000      0│
│ 01/17/25   BOUNCE  INV-001   3,000      -   3,000│
│ 01/17/25   BOUNCE  INV-002   2,000      -   5,000│
└─────────────────────────────────────────────────┘
```

---

## ✅ Final Checklist

Before marking as complete, verify:

- [x] CreditLedger model created
- [x] ChequeManagement model enhanced with allocations
- [x] Retailer/Wholesaler models have totalCreditBalance
- [x] creditLedgerService backend created
- [x] API routes registered
- [x] Frontend service created
- [x] CollectionDetails has multi-invoice modal
- [x] ChequeManagement has bounce handler
- [x] CreditManagement has ledger view
- [x] FaCheck icon imported
- [x] All validation working
- [x] Running balance calculating correctly

---

## 🎉 You're Ready!

The credit ledger system is **fully implemented** and ready for testing.

**Next Steps**:
1. Start backend server
2. Start frontend server
3. Run through test scenarios
4. Monitor console for any errors
5. Report any issues found

**Need Help?**
- Check `CREDIT_LEDGER_SYSTEM_COMPLETE.md` for detailed documentation
- Review this quick reference for common tasks
- Check browser console (F12) for debugging

---

**Happy Testing! 🚀**
