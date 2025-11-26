# Driver Collection Segregation & Cheque Management Implementation

## Overview
Complete workflow from driver cash collection → admin segregation → cheque management → retailer credit tracking

## Architecture

### 1. Data Flow
```
Driver Submits Collection (Driver App)
          ↓
Driver Collections Tab (Admin Dashboard)
          ↓
Admin Segregates:
  - Cash → Direct to account
  - Cheques → Assign retailer + Auto-create in Cheque Management
  - Credit → Assign retailer + Update credit ledger
  - Online → Track payment gateway
          ↓
Cheque Management Tab
  - View all cheques
  - Update status (Pending/Deposited/Cleared/Bounced)
  - Bank reconciliation
          ↓
Retailer Credit Ledger
  - Outstanding balances
  - Payment history
  - Credit limits
```

### 2. Database Schema Updates

#### CashCollection Model (Enhanced)
```javascript
// NEW FIELDS for Segregation
segregationStatus: {
  type: String,
  enum: ['Pending', 'Partially Segregated', 'Fully Segregated'],
  default: 'Pending'
},

// Cheque Assignments (Multiple cheques possible)
chequeAssignments: [{
  amount: Number,
  chequeNumber: String,
  bankName: String,
  chequeDate: Date,
  retailerId: ObjectId (ref: 'Retailer'),
  retailerName: String,
  chequeManagementId: ObjectId (ref: 'ChequeManagement'), // Auto-linked
  assignedAt: Date,
  assignedBy: ObjectId (ref: 'User')
}],

// Credit Assignments (Multiple credits possible)
creditAssignments: [{
  amount: Number,
  retailerId: ObjectId (ref: 'Retailer'),
  retailerName: String,
  type: 'Credit Given' | 'Credit Received',
  notes: String,
  assignedAt: Date,
  assignedBy: ObjectId (ref: 'User')
}],

// Online Payment Assignments
onlineAssignments: [{
  amount: Number,
  retailerId: ObjectId (ref: 'Retailer'),
  retailerName: String,
  paymentMode: String, // 'UPI', 'Card', 'Net Banking'
  transactionId: String,
  assignedAt: Date,
  assignedBy: ObjectId (ref: 'User')
}],

// Bounce Cheque Assignments
bounceAssignments: [{
  amount: Number,
  chequeNumber: String,
  retailerId: ObjectId (ref: 'Retailer'),
  retailerName: String,
  bounceDate: Date,
  bounceReason: String,
  recoveryType: 'Cash' | 'Cheque', // How was it recovered
  assignedAt: Date,
  assignedBy: ObjectId (ref: 'User')
}]
```

#### ChequeManagement Model (Enhanced)
```javascript
// NEW FIELDS for Collection Linking
collectionId: {
  type: ObjectId,
  ref: 'CashCollection',
  index: true
},
source: {
  type: String,
  enum: ['Direct Collection', 'Bounce Recovery', 'Credit Recovery'],
  default: 'Direct Collection'
},
autoCreated: {
  type: Boolean,
  default: false
},
createdFrom: String // 'Driver Collection Segregation' or 'Manual Entry'
```

#### NEW: RetailerCreditLedger Model
```javascript
{
  retailerId: ObjectId (ref: 'Retailer'),
  collectionId: ObjectId (ref: 'CashCollection'),
  driverId: ObjectId (ref: 'Driver'),
  transactionType: 'Credit Given' | 'Credit Received' | 'Bounce',
  amount: Number,
  balance: Number, // Running balance for this retailer
  description: String,
  referenceNumber: String, // Cheque number or transaction ID
  transactionDate: Date,
  notes: String
}
```

### 3. API Endpoints

#### Collection Segregation
```
POST /api/cash-collections/:id/segregate
Body: {
  "cheques": [{
    "amount": 5000,
    "chequeNumber": "CHQ123",
    "bankName": "SBI",
    "chequeDate": "2025-11-10",
    "retailerId": "xxx",
    "retailerName": "ABC Store"
  }],
  "credits": [{
    "amount": 3000,
    "retailerId": "xxx",
    "retailerName": "XYZ Mart",
    "type": "Credit Given",
    "notes": "Next delivery payment"
  }],
  "online": [{
    "amount": 2000,
    "retailerId": "xxx",
    "retailerName": "DEF Shop",
    "paymentMode": "UPI",
    "transactionId": "TXN789"
  }],
  "bounces": [{
    "amount": 1000,
    "chequeNumber": "CHQ456",
    "retailerId": "xxx",
    "retailerName": "GHI Store",
    "bounceDate": "2025-11-05",
    "bounceReason": "Insufficient funds",
    "recoveryType": "Cash"
  }]
}
```

#### Cheque Management (Enhanced)
```
GET /api/cheques?status=Pending&retailerId=xxx&startDate=xxx&endDate=xxx
GET /api/cheques/:id
PATCH /api/cheques/:id/status
  Body: { "status": "Cleared", "remarks": "Bank confirmed" }
GET /api/cheques/summary (Total by status)
GET /api/cheques/retailer/:retailerId (All cheques for a retailer)
```

#### Credit Ledger
```
GET /api/credit-ledger/retailer/:retailerId
GET /api/credit-ledger/outstanding (All retailers with outstanding credits)
POST /api/credit-ledger/adjust (Manual adjustments)
```

### 4. UI Components

#### Driver Collections Page (Enhanced)
```
┌────────────────────────────────────────────────────────────┐
│  Driver Collections Management                              │
├────────────────────────────────────────────────────────────┤
│  [Filter: Driver ▼] [Date Range] [Status ▼] [🔍 Search]  │
├────────────────────────────────────────────────────────────┤
│                                                              │
│  Collection #12345 - Driver: Ramesh Kumar                  │
│  Date: Nov 3, 2025  |  Status: ⏳ Pending Segregation      │
│                                                              │
│  💰 Total Received: ₹15,000                                 │
│     ├─ Cash: ₹8,000 ✅ (No segregation needed)            │
│     ├─ Cheque: ₹5,000 ⚠️ (Needs assignment)               │
│     ├─ Online: ₹2,000 ⚠️ (Needs assignment)               │
│     └─ Credit Given: ₹3,000 ⚠️ (Needs assignment)         │
│                                                              │
│  [📋 Segregate & Assign] button                            │
│                                                              │
└────────────────────────────────────────────────────────────┘
```

#### Segregation Modal
```
┌────────────────────────────────────────────────────────────┐
│  Segregate Collection #12345                                │
├────────────────────────────────────────────────────────────┤
│  Tabs: [💵 Cash] [📄 Cheques] [💳 Online] [📝 Credit]     │
├────────────────────────────────────────────────────────────┤
│                                                              │
│  📄 CHEQUES TAB (₹5,000 total)                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ Cheque #1:                                            │  │
│  │  Amount: ₹3,000                                       │  │
│  │  Cheque Number: [CHQ123456]                          │  │
│  │  Bank Name: [State Bank of India ▼]                 │  │
│  │  Cheque Date: [2025-11-10]                           │  │
│  │  Retailer: [🔍 Select Retailer ▼]                   │  │
│  │           (ABC Store - Route: Downtown)              │  │
│  │  [+ Add Another Cheque]                              │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  📝 CREDIT TAB (₹3,000 credit given)                       │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ Credit #1:                                            │  │
│  │  Amount: ₹3,000                                       │  │
│  │  Type: ● Credit Given  ○ Credit Received            │  │
│  │  Retailer: [🔍 Select Retailer ▼]                   │  │
│  │  Notes: [Payment for next delivery]                  │  │
│  │  [+ Add Another Credit]                              │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  💳 ONLINE TAB (₹2,000 online)                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ Online Payment #1:                                    │  │
│  │  Amount: ₹2,000                                       │  │
│  │  Payment Mode: [UPI ▼]                               │  │
│  │  Transaction ID: [TXN123456789]                      │  │
│  │  Retailer: [🔍 Select Retailer ▼]                   │  │
│  │  [+ Add Another Payment]                             │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  [Cancel]  [Save & Create Cheques Automatically] 💾        │
└────────────────────────────────────────────────────────────┘
```

#### Cheque Management Page (Enhanced)
```
┌────────────────────────────────────────────────────────────┐
│  Cheque Management                                          │
├────────────────────────────────────────────────────────────┤
│  📊 Summary:                                                │
│    Pending: 45 (₹2,50,000)  |  Cleared: 120 (₹8,00,000)  │
│    Deposited: 12 (₹75,000)  |  Bounced: 3 (₹15,000)      │
├────────────────────────────────────────────────────────────┤
│  [Filter: Status ▼] [Bank ▼] [Retailer 🔍] [Date Range]  │
├────────────────────────────────────────────────────────────┤
│                                                              │
│  CHQ123456  |  ABC Store  |  ₹3,000  |  SBI  | ⏳ Pending │
│  Source: Driver Collection #12345                           │
│  Driver: Ramesh Kumar  |  Date: Nov 3, 2025                │
│  [View] [Update Status] [Mark as Cleared/Bounced]          │
│  ─────────────────────────────────────────────────────────  │
│  CHQ789012  |  XYZ Mart  |  ₹5,000  |  HDFC  | ✅ Cleared │
│  Source: Manual Entry                                       │
│  Cleared on: Nov 1, 2025  |  Cleared by: Admin             │
│  [View] [History]                                           │
│  ─────────────────────────────────────────────────────────  │
│                                                              │
└────────────────────────────────────────────────────────────┘
```

#### Credit Ledger Page (NEW)
```
┌────────────────────────────────────────────────────────────┐
│  Retailer Credit Ledger                                     │
├────────────────────────────────────────────────────────────┤
│  📊 Outstanding Summary: ₹45,000 across 12 retailers       │
├────────────────────────────────────────────────────────────┤
│  [Filter: Retailer 🔍] [Route ▼] [Date Range]             │
├────────────────────────────────────────────────────────────┤
│                                                              │
│  🏪 ABC Store (Route: Downtown)                            │
│  Outstanding Balance: ₹8,000                                │
│  ─────────────────────────────────────────────────────────  │
│  Date       | Type          | Amount  | Balance | Driver   │
│  Nov 3, 2025| Credit Given  | -₹3,000 | ₹8,000  | Ramesh  │
│  Nov 2, 2025| Credit Recv   | +₹2,000 | ₹5,000  | Suresh  │
│  Nov 1, 2025| Credit Given  | -₹5,000 | ₹3,000  | Ramesh  │
│  Oct 30, 2025| Credit Recv  | +₹2,000 | -₹2,000 | Suresh  │
│  ─────────────────────────────────────────────────────────  │
│  [View Full History] [Adjust Balance] [Send Reminder]      │
│                                                              │
└────────────────────────────────────────────────────────────┘
```

### 5. Implementation Steps

#### Step 1: Update Models ✅
- Add segregation fields to CashCollection
- Add collection linking to ChequeManagement
- Create RetailerCreditLedger model

#### Step 2: Backend Services
- Create segregation service
- Auto-create cheque records service
- Credit ledger calculation service

#### Step 3: API Controllers
- POST /api/cash-collections/:id/segregate
- PATCH /api/cheques/:id/status
- GET /api/credit-ledger/*

#### Step 4: Frontend Components
- Segregation Modal with tabs
- Enhanced Cheque Management page
- New Credit Ledger page

#### Step 5: Integration
- Driver app → Collections → Segregation → Cheques
- Notifications for bounced cheques
- Reports generation

### 6. Business Logic

#### Segregation Rules
1. **Cash**: No segregation needed, directly added to day-end
2. **Cheque**: Must assign retailer + auto-create in Cheque Management
3. **Online**: Must assign retailer + track transaction ID
4. **Credit Given**: Must assign retailer + update credit ledger (debit)
5. **Credit Received**: Must assign retailer + update credit ledger (credit)
6. **Bounce**: Track which cheque bounced + how recovery was done

#### Cheque Status Flow
```
Pending → Deposited → Cleared ✅
                   ↘ Bounced ❌ → Recovery Process
```

#### Credit Ledger Calculation
```javascript
// For each retailer:
Outstanding Balance = 
  (Total Credit Given) 
  - (Total Credit Received) 
  - (Pending Bounces)
```

### 7. Reports & Analytics

#### Daily Collection Report
- Total cash, cheque, online, credit by driver
- Segregation completion percentage
- Pending assignments alert

#### Cheque Status Report
- Status-wise summary
- Bank-wise analysis
- Bounce rate tracking
- Recovery status

#### Credit Outstanding Report
- Retailer-wise outstanding
- Route-wise summary
- Aging analysis (0-30, 30-60, 60+ days)
- High-risk retailers (over credit limit)

---

**Implementation Priority**: HIGH
**Estimated Time**: 2-3 hours
**Dependencies**: CashCollection, ChequeManagement, Retailer models
**Testing Required**: Full workflow from driver app to cheque clearance

