# 🏢 MAHAVIR ERP - Complete Project Audit Report
## Coca-Cola Distribution Management System
**Generated:** January 2025

---

## 📋 Table of Contents
1. [System Overview](#system-overview)
2. [Architecture](#architecture)
3. [Database Schema](#database-schema)
4. [Module Breakdown](#module-breakdown)
5. [Data Flow Diagrams](#data-flow-diagrams)
6. [API Endpoints](#api-endpoints)
7. [Frontend Applications](#frontend-applications)
8. [Current State & Health](#current-state)
9. [Known Issues](#known-issues)

---

## 🔍 System Overview

### Project Purpose
A comprehensive ERP system for Coca-Cola distribution management, handling:
- Product inventory & stock management
- Driver dispatch & delivery tracking
- Sales recording & billing
- Cash collection & reconciliation
- Credit management for retailers/wholesalers
- Cheque management with status tracking
- Counter sales for walk-in customers
- Employee attendance & salary management
- Expense tracking

### Tech Stack
| Component | Technology |
|-----------|------------|
| Backend | Node.js + Express.js (ES Modules) |
| Database | MongoDB Atlas |
| Frontend Admin | React.js (Port 3000) |
| Counter Sale App | React.js (Port 3001) |
| Driver Mobile App | React Native |
| Authentication | JWT (7-day expiry) |
| File Storage | Cloudinary |
| Password Hashing | bcrypt |

### Environment Configuration
```
Database: mongodb+srv://cluster0.sb0amk4.mongodb.net/cocacola_erp
Server Port: 5000
JWT Expiry: 7d
Cloudinary: dkkaykpre
```

---

## 🏗️ Architecture

### Folder Structure
```
MAHAVIR ERP/
├── backend/
│   └── src/
│       ├── controllers/     # 24 controllers
│       ├── models/          # 24 models
│       ├── routes/          # 24 route files
│       ├── services/        # 18 services
│       ├── middlewares/     # Auth, validation, upload
│       ├── utils/           # Database, helpers
│       └── index.js         # Entry point
├── admin-dashboard/         # Main admin React app
│   └── src/pages/           # 23 pages
├── counter-sale-app/        # Customer-facing React app
│   └── src/pages/           # 6 pages
└── driver-cash-app/         # React Native mobile app
    └── src/screens/         # 6 screens
```

### User Roles
| Role | Permissions |
|------|-------------|
| **Admin** | Full access to all modules |
| **Supervisor** | Most operations except user management |
| **Driver** | Sales, collections, limited views |
| **Cashier** | Payment recording |

---

## 💾 Database Schema

### 24 MongoDB Collections

#### 1. **Driver** (Users)
```javascript
{
  name: String,           // User's name
  phone: String,          // Unique, 10-digit (login username)
  password: String,       // Hashed with bcrypt
  role: 'Admin'|'Supervisor'|'Driver',
  salary: Number,         // Default: 12000
  active: Boolean
}
```
*Note: "Driver" model stores ALL users (Admin, Supervisor, Driver)*

#### 2. **Product**
```javascript
{
  name: String,
  code: String,           // Unique product code
  brandName: String,
  brandFullName: String,
  size/ml: String,
  mrp: String,
  pricePerUnit: Number,
  purchaseRate: Number,
  gstRate: Number,
  packSize: String,
  type: String,
  headBrand: String
}
```

#### 3. **Retailer**
```javascript
{
  name: String,
  address: String,
  phone: String,          // 10-digit
  route: String,          // Delivery route
  active: Boolean
}
```

#### 4. **Wholesaler**
```javascript
{
  name: String,
  address: String,
  phone: String,
  contactPerson: String,
  gstNumber: String,
  active: Boolean
}
```

#### 5. **StockIn**
```javascript
{
  productId: ObjectId → Product,
  quantity: Number,
  purchaseRate: Number,
  totalValue: Number,
  stockInDate: Date,
  invoiceNumber: String,
  supplier: String,
  status: 'Available'|'Returned'|'Damaged',
  returnedQuantity: Number,
  returnedDate: Date
}
```

#### 6. **PickListExtracted**
```javascript
{
  pickListNumber: String,    // Unique
  loadoutNumber: String,
  vehicleNumber: String,
  createdDate: Date,
  loadOutDate: Date,
  route: String,
  salesMan: String,
  items: [{
    itemCode: String,
    itemName: String,
    mrp: Number,
    loQty: Number,
    sellQty: Number,
    totalLoadInQty: Number,
    actualSoldQty: Number,
    returnedFullQty: Number,
    returnedEmptyQty: Number,
    missingEmptyQty: Number
  }],
  status: 'Draft'|'Confirmed'|'Dispatched'|'Completed',
  totalValue: Number,
  pdfUrl: String
}
```

#### 7. **DriverDispatch**
```javascript
{
  driverId: ObjectId → Driver,
  pickListId: ObjectId → PickListExtracted,
  date: Date,
  totalStockValue: Number,
  totalCashValue: Number,
  status: 'Active'|'Completed'|'Settled'
}
```

#### 8. **DriverDispatchItem**
```javascript
{
  dispatchId: ObjectId → DriverDispatch,
  productId: ObjectId → Product,
  loadedQuantity: Number,
  soldQuantity: Number,
  returnedQuantity: Number,
  rate: Number,
  status: 'Loaded'|'Partial'|'Sold'|'Returned'
}
```

#### 9. **Sale**
```javascript
{
  driverId: ObjectId → Driver,
  retailerId: ObjectId → Retailer,
  dispatchId: ObjectId → DriverDispatch,
  saleDate: Date,
  saleNumber: String,
  productsSold: [{
    productId: ObjectId → Product,
    quantity: Number,
    ratePerUnit: Number,
    amount: Number
  }],
  payments: {
    cash: Number,
    cheque: [{
      chequeNumber: String,
      amount: Number,
      photoUrl: String
    }],
    credit: Number
  },
  emptyBottlesReturned: Number,
  geoLocation: { latitude, longitude },
  totalAmount: Number,
  totalPaid: Number
}
```

#### 10. **CashCollection**
```javascript
{
  driverId: ObjectId → Driver,
  dispatchId: ObjectId → DriverDispatch,
  pickListId: ObjectId → PickListExtracted,
  collectionDate: Date,
  denominations: [{
    noteValue: 10|20|50|100|200|500|2000,
    noteCount: Number,
    totalValue: Number
  }],
  coins: Number,
  totalCashCollected: Number,
  totalChequeReceived: Number,
  totalCreditGiven: Number,
  totalOnlineReceived: Number,
  status: 'Pending'|'Submitted'|'Verified'|'Reconciled',
  // Retailer-wise breakdown
  collections: [{
    retailerId: ObjectId → Retailer,
    cashAmount: Number,
    chequeAmount: Number,
    creditAmount: Number
  }]
}
```

#### 11. **CashManagement** (Reconciliation)
```javascript
{
  collectionId: ObjectId → CashCollection,
  retailerId: ObjectId → Retailer,
  driverId: ObjectId → Driver,
  amount: Number,
  collectionDate: Date,
  source: 'Direct Collection'|'Bill Payment'|'Credit Recovery'|'Advance Payment',
  reconciliationStatus: 'Pending'|'Verified'|'Reconciled'|'Discrepancy',
  expectedAmount: Number,
  actualAmount: Number,
  variance: Number,
  notes: String
}
```

#### 12. **ChequeManagement**
```javascript
{
  chequeNumber: String,
  amount: Number,
  depositDate: Date,
  bankName: String,
  branchName: String,
  accountNumber: String,
  ifscCode: String,
  
  // References
  saleId: ObjectId → Sale,
  retailerId: ObjectId → Retailer,
  wholesalerId: ObjectId → Wholesaler,
  driverId: ObjectId → Driver,
  collectionId: ObjectId → CashCollection,
  counterSaleOrderId: ObjectId → CounterSaleOrder,  // NEW
  creditManagementId: ObjectId → CreditManagement,  // NEW
  
  // Status tracking
  status: 'Pending'|'Deposited'|'Cleared'|'Bounced'|'Cancelled',
  source: 'Direct Collection'|'Bounce Recovery'|'Credit Recovery'|'Manual Entry'|'Sale',
  chequePhotoUrl: String,
  
  // Timestamps
  depositedAt: Date,
  clearedAt: Date,
  bouncedAt: Date,
  bounceReason: String,
  bounceCharges: Number
}
```

#### 13. **CreditManagement**
```javascript
{
  partyType: 'Retailer'|'Wholesaler',
  partyId: ObjectId → Retailer/Wholesaler,
  partyName: String,
  partyCode: String,
  contactNumber: String,
  address: String,
  
  // Credit tracking
  creditLimit: Number,
  totalCreditGiven: Number,
  totalPaymentReceived: Number,
  outstandingBalance: Number,
  creditStatus: 'Active'|'Overdue'|'Blocked'|'Cleared',
  
  // Transaction history
  transactions: [{
    transactionType: 'Credit Given'|'Payment Received'|'Credit Adjustment'|'Discount Given',
    amount: Number,
    date: Date,
    collectionId: ObjectId → CashCollection,
    paymentMethod: 'Cash'|'Cheque'|'Online'|'Credit Adjustment',
    chequeId: ObjectId → ChequeManagement,
    reference: String,
    remarks: String
  }]
}
```

#### 14. **RetailerCreditLedger**
```javascript
{
  retailerId: ObjectId → Retailer,
  date: Date,
  type: 'Credit'|'Payment'|'Adjustment',
  saleId: ObjectId → Sale,
  collectionId: ObjectId → CashCollection,
  amount: Number,
  balanceAfter: Number,
  reference: String,
  remarks: String
}
```

#### 15. **CounterSaleCustomer**
```javascript
{
  name: String,
  phone: String,           // Unique, login identifier
  customerType: 'Wholesaler'|'Retailer',
  originalCustomerId: ObjectId → Retailer/Wholesaler,
  originalCustomerType: 'Retailer'|'Wholesaler',
  active: Boolean
}
```

#### 16. **CounterSaleOrder**
```javascript
{
  orderNumber: String,      // Auto-generated
  customerId: ObjectId → CounterSaleCustomer,
  customerName: String,
  customerPhone: String,
  customerType: 'Wholesaler'|'Retailer',
  
  items: [{
    productId: ObjectId → Product,
    productCode: String,
    productName: String,
    quantity: Number,
    pricePerUnit: Number
  }],
  
  totalAmount: Number,
  status: 'Pending'|'Approved'|'Cancelled',
  paymentStatus: 'Credited'|'Partial'|'Paid',
  
  paymentDetails: [{
    paymentType: 'Cash'|'Cheque'|'Credit',
    amount: Number,
    chequeNumber: String,
    chequeDate: Date,
    bankName: String,
    chequeStatus: 'Pending'|'Cleared'|'Bounced',  // For cheques
    paidAt: Date
  }],
  
  creditManagementId: ObjectId → CreditManagement,
  approvedBy: ObjectId → Driver,
  approvedAt: Date
}
```

#### 17. **CounterSale** (Legacy)
```javascript
{
  date: Date,
  items: [{ productId, quantity, rate, amount }],
  totalAmount: Number,
  paymentMethod: 'Cash'|'Cheque'|'Credit',
  customerName: String,
  customerPhone: String,
  status: 'Pending'|'Completed'|'Cancelled'
}
```

#### 18. **Attendance**
```javascript
{
  employeeId: ObjectId → Driver,
  date: Date,
  shift: 'Shift-1'|'Shift-2',
  status: 'Present'|'Absent'|'Half-Day'|'Leave'|'Holiday',
  checkInTime: Date,
  checkOutTime: Date,
  workingHours: Number,
  leaveType: 'Sick'|'Casual'|'Paid'|'Unpaid',
  remarks: String,
  markedBy: ObjectId → Driver,
  isAutoMarked: Boolean
}
```

#### 19. **Leave**
```javascript
{
  employeeId: ObjectId → Driver,
  leaveType: 'Sick'|'Casual'|'Paid'|'Unpaid',
  startDate: Date,
  endDate: Date,
  totalDays: Number,
  reason: String,
  status: 'Pending'|'Approved'|'Rejected',
  approvedBy: ObjectId → Driver
}
```

#### 20. **SalaryAdvance**
```javascript
{
  employeeId: ObjectId → Driver,
  amount: Number,
  requestDate: Date,
  purpose: String,
  status: 'Pending'|'Approved'|'Rejected'|'Disbursed'|'Deducted',
  approvedBy: ObjectId → Driver,
  disbursedDate: Date,
  deductedInMonth: Number,
  deductedInYear: Number
}
```

#### 21. **SalarySlip**
```javascript
{
  employeeId: ObjectId → Driver,
  month: Number,
  year: Number,
  basicSalary: Number,
  
  attendance: {
    totalDays, presentDays, absentDays,
    halfDays, leaveDays, paidLeaveDays, workingDays
  },
  
  earnings: {
    basicAmount, commission, bonus, allowances, overtime
  },
  
  deductions: {
    absentDeduction, unpaidLeaveDeduction,
    advanceDeduction, otherDeductions
  },
  
  netSalary: Number,
  status: 'Draft'|'Generated'|'Approved'|'Paid',
  paidDate: Date,
  paymentMethod: 'Cash'|'Bank Transfer'|'Cheque'
}
```

#### 22. **Expense**
```javascript
{
  date: Date,
  category: 'COIN'|'TEA'|'Loder Lunch'|'Extra Loder'|'Office Supplies'|...,
  subCategory: String,
  description: String,
  amount: Number,
  
  denominations: {
    note2000, note500, note200, note100, note50, note20, note10, coins
  },
  
  paidTo: String,
  paidBy: ObjectId → Driver,
  approvalStatus: 'Pending'|'Approved'|'Rejected',
  approvedBy: ObjectId → Driver
}
```

#### 23. **RGBTracking** (Returnable Glass Bottles)
```javascript
{
  pickListId: ObjectId → PickListExtracted,
  dispatchId: ObjectId → DriverDispatch,
  driverId: ObjectId → Driver,
  date: Date,
  
  items: [{
    productId: ObjectId → Product,
    loadedQty: Number,
    soldQty: Number,
    returnedFullQty: Number,
    returnedEmptyQty: Number,
    missingQty: Number
  }],
  
  totalLoaded: Number,
  totalReturned: Number,
  totalMissing: Number,
  status: 'Pending'|'Verified'|'Settled',
  verifiedBy: ObjectId → Driver,
  settlementAmount: Number
}
```

#### 24. **PickList** (Legacy)
```javascript
{
  pickListNumber: String,
  date: Date,
  items: [{ productId, quantity }],
  status: 'Draft'|'Confirmed',
  createdBy: ObjectId → Driver
}
```

---

## 📦 Module Breakdown

### Module 1: Authentication & User Management
**Files:** `authRoutes.js`, `authController.js`, `Driver.js`

**Flow:**
```
Login → POST /api/auth/login
      → Validate phone/password
      → Generate JWT (7 days)
      → Return { token, user }
```

**Endpoints:**
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `POST /api/auth/refresh` - Refresh token

### Module 2: Product Management
**Files:** `productRoutes.js`, `productController.js`, `Product.js`

**Endpoints:**
- `GET /api/products` - List all products
- `GET /api/products/:id` - Get product details
- `POST /api/products` - Create product (Admin/Supervisor)
- `PUT /api/products/:id` - Update product
- `DELETE /api/products/:id` - Delete product
- `GET /api/products/search/:term` - Search products
- `GET /api/products/stats` - Product statistics

### Module 3: Stock Management
**Files:** `stockRoutes.js`, `stockController.js`, `StockIn.js`

**Flow:**
```
Purchase → StockIn created
        → Available stock increases
        
Sale → Stock reduces
    → Damaged? → Return to supplier
```

**Endpoints:**
- `POST /api/stock` - Add stock
- `GET /api/stock` - List stock entries
- `GET /api/stock/stats` - Stock statistics
- `GET /api/stock/available/summary` - Available stock
- `GET /api/stock/alerts/low` - Low stock alerts
- `PATCH /api/stock/:id/return` - Return damaged stock

### Module 4: Pick List Management (PDF Extraction)
**Files:** `pickListExtractedRoutes.js`, `pickListExtractedController.js`, `PickListExtracted.js`

**Flow:**
```
Upload PDF → Extract data → Create PickList
          → Confirm → Create Dispatch
          → Complete → RGB Reconciliation
```

**Endpoints:**
- `POST /api/picklist-extracted/upload` - Upload & extract PDF
- `GET /api/picklist-extracted` - List pick lists
- `GET /api/picklist-extracted/:id` - Get pick list
- `POST /api/picklist-extracted/:id/reduce-stock` - Reduce stock
- `POST /api/picklist-extracted/:id/reverse-stock` - Reverse stock
- `POST /api/picklist-extracted/:id/rgb-returns` - Process RGB returns
- `GET /api/picklist-extracted/rgb-tracking` - RGB tracking
- `POST /api/picklist-extracted/:id/reconcile` - Reconcile pick list

### Module 5: Driver Dispatch
**Files:** `dispatchRoutes.js`, `dispatchController.js`, `DriverDispatch.js`

**Flow:**
```
Pick List Confirmed → Create Dispatch
                   → Assign to Driver
                   → Driver delivers
                   → Complete dispatch
                   → Settle accounts
```

**Endpoints:**
- `POST /api/dispatch` - Create dispatch
- `GET /api/dispatch` - List dispatches
- `GET /api/dispatch/:id` - Get dispatch details
- `GET /api/dispatch/driver/:driverId/active` - Active dispatch for driver
- `PUT /api/dispatch/:id/status` - Update status
- `GET /api/dispatch/stats` - Dispatch statistics

### Module 6: Sales & Billing
**Files:** `saleRoutes.js`, `saleController.js`, `Sale.js`

**Flow:**
```
Driver visits retailer → Create Sale
                      → Record payment (Cash/Cheque/Credit)
                      → Update stock
                      → Update credit ledger
```

**Endpoints:**
- `POST /api/sales` - Create sale
- `GET /api/sales` - List sales
- `GET /api/sales/:id` - Get sale details
- `GET /api/sales/driver/:driverId` - Sales by driver
- `GET /api/sales/driver/:driverId/summary` - Daily summary
- `GET /api/sales/reconciliation/:dispatchId` - Reconciliation report
- `POST /api/sales/upload-cheque` - Upload cheque image

### Module 7: Cash Collection
**Files:** `cashCollectionRoutes.js`, `cashCollectionController.js`, `CashCollection.js`

**Flow:**
```
Driver returns → Submit collection
              → Count denominations
              → Verify totals
              → Reconcile with sales
```

**Endpoints:**
- `POST /api/cash-collections` - Create collection
- `GET /api/cash-collections` - List collections
- `GET /api/cash-collections/:id` - Get collection
- `PATCH /api/cash-collections/:id/verify` - Verify collection
- `PATCH /api/cash-collections/:id/reconcile` - Reconcile
- `GET /api/cash-collections/stats/:driverId?` - Statistics

### Module 8: Cash Management (Reconciliation)
**Files:** `cashManagementRoutes.js`, `cashManagementController.js`, `CashManagement.js`

**Endpoints:**
- `GET /api/cash-management/summary` - Cash summary
- `GET /api/cash-management/driver-summary` - Driver-wise summary
- `POST /api/cash-management` - Create cash entry
- `PUT /api/cash-management/bulk-status` - Bulk reconciliation
- `PUT /api/cash-management/mark-deposited` - Mark as deposited

### Module 9: Cheque Management
**Files:** `chequeManagementRoutes.js`, `chequeManagementController.js`, `chequeManagementService.js`, `ChequeManagement.js`

**Flow:**
```
Cheque received → Status: Pending
              → Deposit → Status: Deposited
              → Bank clears → Status: Cleared
                           → Update CreditManagement
              → Bank bounces → Status: Bounced
                            → Create recovery action
```

**Endpoints:**
- `POST /api/cheques` - Create cheque
- `GET /api/cheques` - List cheques
- `GET /api/cheques/summary` - Summary by status
- `GET /api/cheques/bank-summary` - Bank-wise summary
- `PUT /api/cheques/:id/status` - Update status
- `PUT /api/cheques/bulk-status` - Bulk status update
- `POST /api/cheques/import-from-sales` - Import from sales
- `GET /api/cheques/pdf` - Generate PDF report

### Module 10: Credit Management
**Files:** `creditManagementRoutes.js`, `creditManagementController.js`, `creditManagementService.js`, `CreditManagement.js`

**Flow:**
```
Sale on credit → Credit Given transaction
             → Outstanding balance increases

Payment received → Payment Received transaction
               → Outstanding balance decreases

Cheque cleared → Payment Received transaction (deferred)
```

**Endpoints:**
- `GET /api/credit-management` - List all credit records
- `GET /api/credit-management/:id` - Get credit record
- `GET /api/credit-management/summary` - Overall summary
- `GET /api/credit-management/top-debtors` - Top debtors
- `POST /api/credit-management/transaction` - Add transaction
- `PUT /api/credit-management/:id/credit-limit` - Update limit
- `POST /api/credit-management/sync` - Sync all parties
- `POST /api/credit-management/get-or-create` - Get or create record

### Module 11: Counter Sale (Customer App)
**Files:** `counterSaleOrderRoutes.js`, `counterSaleOrderController.js`, `CounterSaleOrder.js`, `CounterSaleCustomer.js`

**Customer Flow:**
```
Phone check → New? → Register
           → Existing? → Continue

Browse products → Add to cart → Place order
                            → Status: Pending
```

**Admin Flow:**
```
View pending orders → Approve order
                   → Credit Given to CreditManagement
                   
Record payment → Cash? → Immediate credit deduction
                      → Save to CashManagement
             → Cheque? → Save to ChequeManagement
                      → NO credit deduction yet
                      → On clear → Credit deduction
```

**Customer Endpoints:**
- `POST /api/counter-sale/check-phone` - Check if registered
- `POST /api/counter-sale/register` - Register customer
- `GET /api/counter-sale/products` - Browse products
- `POST /api/counter-sale/orders` - Place order
- `GET /api/counter-sale/orders/customer/:customerId` - My orders

**Admin Endpoints:**
- `POST /api/counter-sale/admin/login` - Admin login
- `GET /api/counter-sale/admin/orders` - All orders
- `GET /api/counter-sale/admin/orders/:id` - Order details
- `POST /api/counter-sale/admin/orders/:id/approve` - Approve order
- `POST /api/counter-sale/admin/orders/:id/payment` - Record payment
- `GET /api/counter-sale/admin/stats` - Statistics

### Module 12: Attendance Management
**Files:** `attendanceRoutes.js`, `attendanceController.js`, `Attendance.js`

**Features:**
- Multi-shift support (Shift-1, Shift-2)
- Status: Present, Absent, Half-Day, Leave, Holiday
- Check-in/Check-out tracking
- Working hours calculation

**Endpoints:**
- `POST /api/attendance` - Mark attendance
- `GET /api/attendance` - List attendance
- `GET /api/attendance/employee/:id` - Employee attendance
- `GET /api/attendance/monthly/:month/:year` - Monthly report
- `PUT /api/attendance/:id` - Update attendance

### Module 13: Leave Management
**Files:** `salaryRoutes.js` (leaves section)

**Endpoints:**
- `POST /api/salary/leaves` - Request leave
- `GET /api/salary/leaves` - List leaves
- `POST /api/salary/leaves/:id/approve` - Approve leave
- `POST /api/salary/leaves/:id/reject` - Reject leave
- `GET /api/salary/leaves/employee/:id/balance` - Leave balance

### Module 14: Salary Advance
**Files:** `salaryRoutes.js` (advances section)

**Endpoints:**
- `POST /api/salary/advances` - Request advance
- `GET /api/salary/advances` - List advances
- `POST /api/salary/advances/:id/approve` - Approve
- `POST /api/salary/advances/:id/reject` - Reject
- `GET /api/salary/advances/employee/:id/pending` - Pending advances

### Module 15: Salary Slip Generation
**Files:** `salarySlipRoutes.js`, `salarySlipController.js`, `SalarySlip.js`

**Flow:**
```
Month end → Generate salary slip
         → Calculate attendance deductions
         → Deduct advances
         → Calculate net salary
         → Approve → Pay
```

**Endpoints:**
- `POST /api/salary-slips/generate` - Generate for employee
- `POST /api/salary-slips/bulk-generate` - Generate for all
- `GET /api/salary-slips` - List slips
- `PUT /api/salary-slips/:id/approve` - Approve
- `PUT /api/salary-slips/:id/pay` - Mark as paid
- `GET /api/salary-slips/report/monthly` - Monthly report

### Module 16: Expense Management
**Files:** `expenseRoutes.js`, `expenseController.js`, `Expense.js`

**Endpoints:**
- `POST /api/expenses` - Create expense
- `GET /api/expenses` - List expenses
- `GET /api/expenses/summary/daily` - Daily summary
- `GET /api/expenses/summary/monthly` - Monthly summary
- `PUT /api/expenses/:id/approve` - Approve
- `PUT /api/expenses/:id/reject` - Reject

### Module 17: Retailer Management
**Files:** `retailerRoutes.js`, `retailerController.js`, `Retailer.js`

**Endpoints:**
- `POST /api/retailers` - Create retailer
- `GET /api/retailers` - List retailers
- `GET /api/retailers/route/:route` - By route
- `GET /api/retailers/routes/all` - All routes
- `GET /api/retailers/stats` - Statistics

### Module 18: Wholesaler Management
**Files:** `wholesalerRoutes.js`, `wholesalerController.js`, `Wholesaler.js`

**Endpoints:**
- `POST /api/wholesalers` - Create wholesaler
- `GET /api/wholesalers` - List wholesalers
- `GET /api/wholesalers/bill-data` - Bill data
- `POST /api/wholesalers/generate-bill` - Generate bill

### Module 19: Analytics
**Files:** `analyticsRoutes.js`, `analyticsController.js`, `analyticsService.js`

**Provides:**
- Dashboard metrics
- Sales trends
- Collection trends
- Top retailers
- Route performance

---

## 🔄 Data Flow Diagrams

### Main Business Flow
```
┌─────────────────────────────────────────────────────────────────┐
│                     MAHAVIR ERP DATA FLOW                       │
└─────────────────────────────────────────────────────────────────┘

                         ┌──────────────┐
                         │   Products   │
                         └──────┬───────┘
                                │
                    ┌───────────┼───────────┐
                    ▼           ▼           ▼
             ┌──────────┐ ┌──────────┐ ┌──────────┐
             │ StockIn  │ │ PickList │ │CounterSale│
             └────┬─────┘ └────┬─────┘ └────┬─────┘
                  │            │            │
                  │     ┌──────┴──────┐     │
                  │     ▼             │     │
                  │ ┌──────────┐      │     │
                  └►│ Dispatch │◄─────┘     │
                    └────┬─────┘            │
                         │                  │
              ┌──────────┼──────────┐       │
              ▼          ▼          ▼       ▼
        ┌──────────┐┌──────────┐┌──────────┐
        │  Sales   ││RGBTracking││ Orders   │
        └────┬─────┘└──────────┘└────┬─────┘
             │                       │
    ┌────────┼────────┐              │
    ▼        ▼        ▼              │
┌───────┐┌───────┐┌───────┐         │
│ Cash  ││Cheque ││Credit │◄────────┘
└───┬───┘└───┬───┘└───┬───┘
    │        │        │
    ▼        ▼        ▼
┌──────────────────────────┐
│    Reconciliation        │
│  (CashManagement)        │
└──────────────────────────┘
```

### Counter Sale Credit Flow (NEW)
```
┌─────────────────────────────────────────────────────────────┐
│                COUNTER SALE CREDIT FLOW                     │
└─────────────────────────────────────────────────────────────┘

Customer places order → Order created (Pending)
                              │
                              ▼
                    Admin approves order
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
           CreditManagement      Order status
           "Credit Given"        → "Approved"
           +₹Amount              paymentStatus: "Credited"
                              │
                              ▼
                    Admin records payment
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
              Cash Payment        Cheque Payment
                    │                   │
                    ▼                   ▼
           CashManagement        ChequeManagement
           entry created         entry created
                    │           (status: Pending)
                    ▼                   │
           CreditManagement             │
           "Payment Received"           ▼
           -₹Amount              Cheque cleared?
                                       │
                              ┌────────┴────────┐
                              ▼                 ▼
                           Cleared           Bounced
                              │                 │
                              ▼                 ▼
                     CreditManagement     No change
                     "Payment Received"   (recovery action)
                     -₹Amount
```

### Cheque Lifecycle
```
┌─────────────────────────────────────────────────────────────┐
│                    CHEQUE LIFECYCLE                         │
└─────────────────────────────────────────────────────────────┘

  Created         Deposited         Cleared          Bounced
     │                │                │                │
     ▼                ▼                ▼                ▼
┌─────────┐     ┌─────────┐     ┌─────────┐     ┌─────────┐
│ Pending │────►│Deposited│────►│ Cleared │     │ Bounced │
└─────────┘     └─────────┘     └────┬────┘     └────┬────┘
                     │               │               │
                     └───────────────┼───────────────┘
                                     │
                           ┌─────────┴─────────┐
                           ▼                   ▼
                    If from Counter Sale:  Recovery action:
                    Update CreditManagement  Mark for follow-up
                    "Payment Received"       Create new collection
```

---

## 🌐 API Endpoints Summary

### Authentication (`/api/auth`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/login` | User login |
| GET | `/me` | Get current user |

### Drivers (`/api/drivers`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List all drivers |
| POST | `/` | Create driver (Admin) |
| GET | `/:id` | Get driver by ID |
| PUT | `/:id` | Update driver |
| DELETE | `/:id` | Delete driver |
| PUT | `/:id/password` | Update password |
| GET | `/stats` | Statistics |

### Products (`/api/products`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List all products |
| POST | `/` | Create product |
| GET | `/:id` | Get product |
| PUT | `/:id` | Update product |
| DELETE | `/:id` | Delete product |
| GET | `/search/:term` | Search products |

### Retailers (`/api/retailers`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List all retailers |
| POST | `/` | Create retailer |
| GET | `/:id` | Get retailer |
| PUT | `/:id` | Update retailer |
| DELETE | `/:id` | Delete retailer |
| GET | `/route/:route` | By route |
| GET | `/routes/all` | All routes |

### Stock (`/api/stock`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List stock entries |
| POST | `/` | Add stock |
| GET | `/stats` | Statistics |
| GET | `/available/summary` | Available stock |
| GET | `/alerts/low` | Low stock alerts |
| PATCH | `/:id/return` | Return damaged |

### Pick Lists (`/api/picklist-extracted`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/upload` | Upload PDF |
| GET | `/` | List pick lists |
| GET | `/:id` | Get pick list |
| POST | `/:id/rgb-returns` | Process RGB |
| POST | `/:id/reconcile` | Reconcile |
| GET | `/rgb-tracking` | RGB tracking |

### Dispatches (`/api/dispatch`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List dispatches |
| POST | `/` | Create dispatch |
| GET | `/:id` | Get dispatch |
| PUT | `/:id/status` | Update status |
| GET | `/driver/:id/active` | Active dispatch |

### Sales (`/api/sales`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List sales |
| POST | `/` | Create sale |
| GET | `/:id` | Get sale |
| GET | `/driver/:id` | By driver |
| GET | `/driver/:id/summary` | Daily summary |
| POST | `/upload-cheque` | Upload cheque image |

### Cash Collections (`/api/cash-collections`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List collections |
| POST | `/` | Create collection |
| PATCH | `/:id/verify` | Verify |
| PATCH | `/:id/reconcile` | Reconcile |

### Cheques (`/api/cheques`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List cheques |
| POST | `/` | Create cheque |
| GET | `/summary` | Summary |
| PUT | `/:id/status` | Update status |
| PUT | `/bulk-status` | Bulk update |

### Credit Management (`/api/credit-management`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List records |
| GET | `/:id` | Get record |
| GET | `/summary` | Summary |
| POST | `/transaction` | Add transaction |
| PUT | `/:id/credit-limit` | Update limit |

### Counter Sale (`/api/counter-sale`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/check-phone` | Check registration |
| POST | `/register` | Register customer |
| GET | `/products` | Browse products |
| POST | `/orders` | Place order |
| GET | `/orders/customer/:id` | Customer orders |
| POST | `/admin/login` | Admin login |
| GET | `/admin/orders` | All orders |
| POST | `/admin/orders/:id/approve` | Approve |
| POST | `/admin/orders/:id/payment` | Record payment |

### Attendance (`/api/attendance`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List attendance |
| POST | `/` | Mark attendance |
| GET | `/employee/:id` | By employee |
| GET | `/monthly/:m/:y` | Monthly report |

### Salary (`/api/salary`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/generate` | Generate slip |
| GET | `/slips` | List slips |
| PUT | `/slips/:id/pay` | Mark paid |
| POST | `/advances` | Request advance |
| POST | `/leaves` | Request leave |

### Expenses (`/api/expenses`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List expenses |
| POST | `/` | Create expense |
| PUT | `/:id/approve` | Approve |
| GET | `/summary/daily` | Daily summary |

---

## 💻 Frontend Applications

### 1. Admin Dashboard (Port 3000)
**Location:** `admin-dashboard/`

**Pages (23):**
| Page | Purpose |
|------|---------|
| `Dashboard.jsx` | Main dashboard with KPIs |
| `Analytics.jsx` | Charts & reports |
| `DriverManagement.jsx` | Manage drivers |
| `DriverDetail.jsx` | Driver details |
| `ProductManagement.jsx` | Manage products |
| `RetailerManagement.jsx` | Manage retailers |
| `RetailerDetail.jsx` | Retailer details |
| `WholesalerManagement.jsx` | Manage wholesalers |
| `WholesalerDetail.jsx` | Wholesaler details |
| `StockManagement.jsx` | Stock operations |
| `PickListManagement.jsx` | Pick lists |
| `PickListDetail.jsx` | Pick list details |
| `RGBTracking.jsx` | RGB bottle tracking |
| `DispatchManagement.jsx` | Dispatches |
| `SalesManagement.jsx` | Sales records |
| `CashCollectionManagement.jsx` | Cash collections |
| `CashReconciliation.jsx` | Reconciliation |
| `ChequeManagement.jsx` | Cheque tracking |
| `CreditManagement.jsx` | Credit tracking |
| `AttendanceManagement.jsx` | Attendance |
| `SalaryManagement.jsx` | Salary slips |
| `ExpenseManagement.jsx` | Expenses |
| `Login.jsx` | Admin login |

### 2. Counter Sale App (Port 3001)
**Location:** `counter-sale-app/`

**Customer Pages:**
| Page | Purpose |
|------|---------|
| `Login.jsx` | Phone-based login |
| `OrderPage.jsx` | Browse & order products |
| `MyOrders.jsx` | View order history |

**Admin Pages:**
| Page | Purpose |
|------|---------|
| `AdminLogin.jsx` | Admin authentication |
| `AdminDashboard.jsx` | Order management dashboard |
| `AdminOrderDetail.jsx` | Order details & payment recording |

### 3. Driver Cash App (React Native)
**Location:** `driver-cash-app/`

**Screens:**
| Screen | Purpose |
|--------|---------|
| `LoginScreen.jsx` | Driver login |
| `HomeScreen.jsx` | Dashboard |
| `CashCollectionScreen.jsx` | Submit collections |
| `CollectionDetailsScreen.jsx` | Collection details |
| `SalesScreen.jsx` | Record sales |
| `SettingsScreen.jsx` | Settings |

---

## 🔧 Current State & Health

### Server Status
```
✅ Backend running on port 5000
✅ MongoDB Atlas connected
✅ Cloudinary configured
✅ JWT authentication working
```

### Recent Updates (This Session)
1. **Counter Sale Credit Integration**
   - Credit Given on order approval
   - Payment Received on cash payment
   - Deferred credit for cheque payments

2. **Cheque-Credit Link**
   - Added `counterSaleOrderId` to ChequeManagement
   - Added `creditManagementId` to ChequeManagement
   - Automatic credit update when cheque clears

3. **Cash Reconciliation**
   - Cash payments saved to CashManagement
   - Proper source tracking

4. **UI Improvements**
   - Single payment form with toggle
   - Payment breakdown display

### Database Statistics (Current)
```
Collections: 24
Indexes: Optimized for common queries
```

---

## ⚠️ Known Issues

### 1. Schema Warning
```
Warning: Schema hasn't been registered for model "User"
```
**Cause:** CreditManagement model references 'User' but should reference 'Driver'
**Impact:** Error when populating certain credit records
**Fix:** Update CreditManagement schema to use 'Driver' instead of 'User'

### 2. Duplicate Index Warnings
```
Warning: Duplicate schema index on {"phone":1}
```
**Cause:** Both `unique: true` and `schema.index()` defined
**Impact:** No functional impact, just warnings
**Fix:** Remove duplicate index definitions

### 3. Legacy Models
- `PickList.js` - Old pick list model, replaced by `PickListExtracted.js`
- `CounterSale.js` - Old counter sale, replaced by `CounterSaleOrder.js`

---

## 📈 Recommended Improvements

### Short-term
1. Fix 'User' schema reference to 'Driver'
2. Remove duplicate index definitions
3. Add proper error handling for all edge cases

### Medium-term
1. Add automated testing
2. Implement proper logging system
3. Add rate limiting
4. Set up proper CORS for production

### Long-term
1. Add real-time notifications (WebSockets)
2. Implement proper backup strategy
3. Add audit trail for all operations
4. Multi-tenant support

---

## 📞 Quick Reference

### Start Services
```bash
# Backend
cd backend
npm start

# Admin Dashboard
cd admin-dashboard
npm start

# Counter Sale App
cd counter-sale-app
npm start
```

### Default Ports
- Backend: 5000
- Admin Dashboard: 3000
- Counter Sale App: 3001

### Test Credentials
- Admin Phone: (Check Driver collection with role='Admin')
- Password: As set during creation

---

*Document generated: January 2025*
*Last updated: January 2025*
