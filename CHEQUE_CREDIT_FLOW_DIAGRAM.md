# CHEQUE → CREDIT LEDGER FLOW DIAGRAM

## 🔄 Complete Integration Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    CHEQUE CLEARING PROCESS                        │
└─────────────────────────────────────────────────────────────────┘

┌──────────────────┐
│  Cheque Created  │
│  During          │
│  Bifurcation     │
└────────┬─────────┘
         │
         ├─────────────────────────────────────────────────────────┐
         │                                                           │
         ▼                                                           ▼
┌────────────────────┐                                   ┌──────────────────────┐
│  Counter Sale      │                                   │  Credit Recovery /   │
│  createdFrom:      │                                   │  Bounce Recovery     │
│  'Counter Sale'    │                                   │  source: 'Credit/    │
│                    │                                   │   Bounce Recovery'   │
└────────┬───────────┘                                   └──────────┬───────────┘
         │                                                           │
         │ Admin marks as 'Cleared'                                 │ Admin marks as 'Cleared'
         │                                                           │
         ▼                                                           ▼
┌────────────────────────────────────────────┐         ┌────────────────────────────────────┐
│  updateChequeStatus('Cleared')              │         │  updateChequeStatus('Cleared')     │
│                                             │         │                                    │
│  Check: createdFrom === 'Counter Sale'      │         │  Check: source === 'Credit/Bounce  │
│         AND !creditUpdated                  │         │          Recovery' AND !creditUpdated│
└────────┬────────────────────────────────────┘         └──────────┬─────────────────────────┘
         │                                                           │
         │ ✅ Condition met                                         │ ✅ Condition met
         │                                                           │
         ▼                                                           ▼
┌────────────────────────────────────────────┐         ┌────────────────────────────────────┐
│  creditService.addCreditTransaction(        │         │  creditService.addCreditTransaction │
│    transactionType: 'Payment Received',     │         │    transactionType: 'Payment       │
│    amount: cheque.amount,                   │         │     Received',                     │
│    paymentMethod: 'Cheque'                  │         │    amount: cheque.amount,          │
│  )                                          │         │    paymentMethod: 'Cheque'         │
│                                             │         │  )                                 │
└────────┬────────────────────────────────────┘         └──────────┬─────────────────────────┘
         │                                                           │
         ▼                                                           ▼
┌────────────────────────────────────────────┐         ┌────────────────────────────────────┐
│  Credit Management Updated:                 │         │  Credit Management Updated:        │
│  • Outstanding Balance DECREASED            │         │  • Outstanding Balance DECREASED   │
│  • New transaction record added             │         │  • New transaction record added    │
│  • cheque.creditUpdated = true              │         │  • cheque.creditUpdated = true     │
│                                             │         │                                    │
│  PLUS for Counter Sale:                     │         │  (No order update needed)          │
│  • Counter Sale Order payment status updated│         │                                    │
└────────┬────────────────────────────────────┘         └──────────┬─────────────────────────┘
         │                                                           │
         │                                                           │
         │ ⚠️ Later: Cheque BOUNCES                                │ ⚠️ Later: Cheque BOUNCES
         │                                                           │
         ▼                                                           ▼
┌────────────────────────────────────────────┐         ┌────────────────────────────────────┐
│  updateChequeStatus('Bounced')              │         │  updateChequeStatus('Bounced')     │
│                                             │         │                                    │
│  Check: createdFrom === 'Counter Sale'      │         │  Check: source === 'Credit/Bounce  │
│         AND creditUpdated                   │         │          Recovery' AND creditUpdated│
└────────┬────────────────────────────────────┘         └──────────┬─────────────────────────┘
         │                                                           │
         │ ✅ Condition met                                         │ ✅ Condition met
         │                                                           │
         ▼                                                           ▼
┌────────────────────────────────────────────┐         ┌────────────────────────────────────┐
│  creditService.addCreditTransaction(        │         │  creditService.addCreditTransaction │
│    transactionType: 'Credit Adjustment',    │         │    transactionType: 'Credit        │
│    amount: cheque.amount  (REVERSAL)        │         │     Adjustment',                   │
│  )                                          │         │    amount: cheque.amount (REVERSAL)│
│                                             │         │  )                                 │
└────────┬────────────────────────────────────┘         └──────────┬─────────────────────────┘
         │                                                           │
         ▼                                                           ▼
┌────────────────────────────────────────────┐         ┌────────────────────────────────────┐
│  Credit Management Updated:                 │         │  Credit Management Updated:        │
│  • Outstanding Balance INCREASED            │         │  • Outstanding Balance INCREASED   │
│    (payment reversed)                       │         │    (payment reversed)              │
│  • cheque.creditUpdated = false             │         │  • cheque.creditUpdated = false    │
│                                             │         │                                    │
│  PLUS for Counter Sale:                     │         │  (No order update needed)          │
│  • Order payment status → 'Partial'         │         │                                    │
└─────────────────────────────────────────────┘         └────────────────────────────────────┘
```

---

## 📊 Status Matrix

### Before Fix
| Cheque Source       | Status Change | Credit Updated? | Counter Sale Updated? |
|---------------------|---------------|-----------------|----------------------|
| Counter Sale        | Cleared       | ✅ YES          | ✅ YES               |
| Counter Sale        | Bounced       | ✅ YES          | ✅ YES               |
| Credit Recovery     | Cleared       | ❌ NO           | N/A                  |
| Credit Recovery     | Bounced       | ❌ NO           | N/A                  |
| Bounce Recovery     | Cleared       | ❌ NO           | N/A                  |
| Bounce Recovery     | Bounced       | ❌ NO           | N/A                  |

### After Fix
| Cheque Source       | Status Change | Credit Updated? | Counter Sale Updated? |
|---------------------|---------------|-----------------|----------------------|
| Counter Sale        | Cleared       | ✅ YES          | ✅ YES               |
| Counter Sale        | Bounced       | ✅ YES          | ✅ YES               |
| Credit Recovery     | Cleared       | ✅ YES          | N/A                  |
| Credit Recovery     | Bounced       | ✅ YES          | N/A                  |
| Bounce Recovery     | Cleared       | ✅ YES          | N/A                  |
| Bounce Recovery     | Bounced       | ✅ YES          | N/A                  |

---

## 💡 Key Points

### Transaction Types
- **Payment Received**: Reduces outstanding credit (when cheque clears)
- **Credit Adjustment**: Increases outstanding credit (when cheque bounces)

### creditUpdated Flag
- `false` → Cheque not yet processed for credit
- `true` → Credit already updated, prevents duplicate processing
- Reset to `false` when bounced so it can be cleared again if re-deposited

### Source vs createdFrom
- `source`: Set during bifurcation ('Credit Recovery', 'Bounce Recovery', 'Direct Collection')
- `createdFrom`: Set for manually created cheques or system-generated ('Counter Sale', 'Manual Entry')

### Why Counter Sale is Different
Counter Sale cheques need to:
1. Update Credit Management ✅
2. Update Counter Sale Order payment status ✅
3. Track order-level payment completion ✅

Credit/Bounce Recovery cheques only need to:
1. Update Credit Management ✅
(No order to update - they're for old outstanding balances)

---

## 🔍 Debugging Logs

When cheque is cleared, you'll see in console:
```
✅ Cheque CHQ123 cleared - Credit updated for Retailer
✅ Credit Recovery Cheque CHQ456 cleared - Outstanding credit reduced for Retailer
✅ Bounce Recovery Cheque CHQ789 cleared - Outstanding credit reduced for Wholesaler
✅ Counter Sale Order CS-001 payment status updated
```

When cheque bounces:
```
⚠️ Cheque CHQ123 bounced - Credit reversed for Retailer
⚠️ Credit Recovery Cheque CHQ456 bounced - Credit payment reversed for Retailer
⚠️ Bounce Recovery Cheque CHQ789 bounced - Credit payment reversed for Wholesaler
```

---

## 🎯 Real-World Example

### Shop: ABC Retailers (Outstanding Credit: ₹50,000)

#### Day 1: Driver Collects Cheque
- Driver collects CHQ-001 for ₹20,000 as credit recovery
- Cheque created with `source: 'Credit Recovery'`
- Outstanding credit: ₹50,000 (unchanged - cheque not cleared yet)

#### Day 3: Admin Clears Cheque
- Admin marks CHQ-001 as 'Cleared'
- Backend automatically:
  - Adds transaction: Payment Received ₹20,000
  - Outstanding credit: ₹50,000 - ₹20,000 = **₹30,000** ✅
  - Sets `creditUpdated: true`

#### Day 7: Bank Returns Cheque Bounced
- Admin marks CHQ-001 as 'Bounced'
- Backend automatically:
  - Adds transaction: Credit Adjustment ₹20,000
  - Outstanding credit: ₹30,000 + ₹20,000 = **₹50,000** (restored) ✅
  - Sets `creditUpdated: false`

#### Day 10: Customer Gives Replacement Cheque
- New cheque CHQ-002 created with `source: 'Bounce Recovery'`
- Outstanding credit: ₹50,000

#### Day 13: Admin Clears Replacement Cheque
- Admin marks CHQ-002 as 'Cleared'
- Backend automatically:
  - Adds transaction: Payment Received ₹20,000
  - Outstanding credit: ₹50,000 - ₹20,000 = **₹30,000** ✅ FINAL

---

**Result**: Credit ledger accurately reflects all cheque transactions automatically! 🎉
