# Counter Sale Order Module - API Testing Guide

## Overview
Phone-based order system for Wholesalers/Retailers with admin approval workflow, automatic credit management, and payment tracking.

**Base URL**: `http://localhost:5000/api/counter-sale-orders`

---

## 📱 CUSTOMER ENDPOINTS (No Authentication Required)

### 1. Customer Registration
**POST** `/auth/register`

Register new customer with phone number (no password required).

```json
{
  "phone": "9876543210",
  "name": "Ramesh Kumar",
  "customerType": "Wholesaler",
  "address": "123 Market Street, Mumbai",
  "gstNumber": "27AABCU9603R1Z5",
  "email": "ramesh@example.com"
}
```

**Response**:
```json
{
  "success": true,
  "customer": {
    "id": "655abc...",
    "phone": "9876543210",
    "name": "Ramesh Kumar",
    "customerType": "Wholesaler"
  }
}
```

---

### 2. Customer Login
**POST** `/auth/login`

Login with phone number only.

```json
{
  "phone": "9876543210"
}
```

**Response**:
```json
{
  "success": true,
  "customer": {
    "id": "655abc...",
    "phone": "9876543210",
    "name": "Ramesh Kumar",
    "customerType": "Wholesaler"
  }
}
```

---

### 3. Search Available Products
**GET** `/products/search?search=PRE&limit=50`

Search products with available stock.

**Query Parameters**:
- `search` (optional): Search by code, name, or brand
- `limit` (optional): Max results (default: 50)

**Response**:
```json
{
  "success": true,
  "products": [
    {
      "_id": "655...",
      "code": "PRE300",
      "name": "Pre Mix 300ml",
      "brandFullName": "Coca-Cola Pre Mix 300ml",
      "mrp": 20,
      "sellingPrice": 18,
      "unit": "bottle",
      "category": "Beverages",
      "availableStock": 150
    }
  ],
  "total": 1
}
```

---

### 4. Create Order
**POST** `/orders`

Create new order (auto-status: pending, unpaid).

```json
{
  "customerPhone": "9876543210",
  "customerName": "Ramesh Kumar",
  "customerType": "Wholesaler",
  "items": [
    {
      "productId": "655...",
      "requestedQuantity": 50
    },
    {
      "productId": "656...",
      "requestedQuantity": 30
    }
  ],
  "customerNotes": "Need delivery by Friday"
}
```

**Response**:
```json
{
  "success": true,
  "order": {
    "_id": "657...",
    "orderNumber": "CSO-20251126-0001",
    "customerPhone": "9876543210",
    "customerName": "Ramesh Kumar",
    "customerType": "Wholesaler",
    "status": "pending",
    "paymentStatus": "unpaid",
    "isEditable": true,
    "items": [...]
  },
  "message": "Order created successfully. Waiting for admin approval."
}
```

---

### 5. Get Customer Orders
**GET** `/orders/my/9876543210?status=pending&page=1&limit=20`

Get all orders for a phone number.

**Query Parameters**:
- `status` (optional): pending/approved/rejected/completed
- `page` (optional): Default 1
- `limit` (optional): Default 20

---

### 6. Get Order Details
**GET** `/orders/:id`

Get specific order details.

---

### 7. Update Order
**PUT** `/orders/:id`

Update order (only if `isEditable: true`).

```json
{
  "items": [
    {
      "productId": "655...",
      "requestedQuantity": 60
    }
  ],
  "customerNotes": "Updated quantity"
}
```

---

### 8. Cancel Order
**DELETE** `/orders/:id`

Cancel pending order (only if not approved).

---

## 🔐 ADMIN ENDPOINTS (Requires Authentication)

**Headers Required**:
```
Authorization: Bearer <JWT_TOKEN>
```

### 9. Get All Orders
**GET** `/admin/orders?status=pending&page=1&limit=20`

Get all orders with filtering.

**Query Parameters**:
- `status`: pending/approved/rejected/completed
- `paymentStatus`: unpaid/paid
- `customerType`: Wholesaler/Retailer
- `search`: Search by order number, customer name/phone
- `page`, `limit`: Pagination

---

### 10. Get Order Statistics
**GET** `/admin/stats`

Get order and payment statistics.

**Response**:
```json
{
  "success": true,
  "orderStats": [
    { "_id": "pending", "count": 5, "totalAmount": 45000 },
    { "_id": "approved", "count": 10, "totalAmount": 120000 }
  ],
  "paymentStats": [
    { "_id": "unpaid", "count": 8, "totalAmount": 90000 },
    { "_id": "paid", "count": 2, "totalAmount": 30000 }
  ]
}
```

---

### 11. Approve Order
**PUT** `/admin/orders/:id/approve`

Approve order with final quantities and prices. This will:
- Set approved quantities and prices
- Mark `isEditable: false`
- Create CashCredit record (unpaid)
- Update customer statistics

```json
{
  "items": [
    {
      "approvedQuantity": 50,
      "price": 18
    },
    {
      "approvedQuantity": 30,
      "price": 22
    }
  ],
  "adminNotes": "Approved at wholesale rates"
}
```

**Response**:
```json
{
  "success": true,
  "order": {
    "orderNumber": "CSO-20251126-0001",
    "status": "approved",
    "paymentStatus": "unpaid",
    "isEditable": false,
    "totalAmount": 1560,
    "cashCreditRecordId": "658...",
    "approvedBy": "655...",
    "approvedAt": "2025-01-26T10:30:00.000Z"
  },
  "message": "Order approved successfully. Payment pending."
}
```

---

### 12. Reject Order
**PUT** `/admin/orders/:id/reject`

Reject pending order.

```json
{
  "rejectionReason": "Out of stock"
}
```

---

### 13. Update Payment
**PUT** `/admin/orders/:id/payment`

Mark order as paid. This will:
- Update paymentStatus to "paid"
- Update CashCredit record to "collected"
- Create Collection record
- Create Cheque record (if payment mode is cheque)
- Update customer outstanding amount

```json
{
  "paymentMode": "cash",
  "paidAmount": 1560
}
```

**For Cash/Online**:
```json
{
  "paymentMode": "cash",
  "paidAmount": 1560
}
```

**For Cheque**:
```json
{
  "paymentMode": "cheque",
  "paidAmount": 1560,
  "chequeDetails": {
    "chequeNumber": "CHQ001234",
    "bankName": "HDFC Bank",
    "chequeDate": "2025-01-28"
  }
}
```

**Response**:
```json
{
  "success": true,
  "order": {
    "paymentStatus": "paid",
    "paymentMode": "cash",
    "paidAmount": 1560,
    "collectionId": "659...",
    "chequeId": "660..." // if cheque payment
  },
  "message": "Payment recorded successfully"
}
```

---

### 14. Get All Customers
**GET** `/admin/customers?customerType=Wholesaler&page=1&limit=50`

Get all customers with filtering.

**Query Parameters**:
- `customerType`: Wholesaler/Retailer
- `isActive`: true/false
- `search`: Search by name/phone
- `page`, `limit`: Pagination

---

### 15. Update Customer
**PUT** `/admin/customers/:id`

Update customer details.

```json
{
  "name": "Ramesh Kumar",
  "address": "New address",
  "gstNumber": "27AABCU9603R1Z5"
}
```

---

### 16. Block Customer
**PUT** `/admin/customers/:id/block`

Block customer account (prevents login and orders).

---

### 17. Unblock Customer
**PUT** `/admin/customers/:id/unblock`

Unblock customer account.

---

## 🔄 COMPLETE WORKFLOW EXAMPLE

### Step 1: Customer Registration
```bash
POST /api/counter-sale-orders/auth/register
{
  "phone": "9876543210",
  "name": "Ramesh Kumar",
  "customerType": "Wholesaler"
}
```

### Step 2: Customer Login
```bash
POST /api/counter-sale-orders/auth/login
{
  "phone": "9876543210"
}
```

### Step 3: Search Products
```bash
GET /api/counter-sale-orders/products/search?search=PRE
```

### Step 4: Create Order
```bash
POST /api/counter-sale-orders/orders
{
  "customerPhone": "9876543210",
  "customerName": "Ramesh Kumar",
  "customerType": "Wholesaler",
  "items": [
    { "productId": "655...", "requestedQuantity": 50 }
  ]
}
```

### Step 5: Admin Approves Order
```bash
PUT /api/counter-sale-orders/admin/orders/657.../approve
Authorization: Bearer <ADMIN_TOKEN>
{
  "items": [
    { "approvedQuantity": 50, "price": 18 }
  ]
}
```

### Step 6: Admin Marks as Paid
```bash
PUT /api/counter-sale-orders/admin/orders/657.../payment
Authorization: Bearer <ADMIN_TOKEN>
{
  "paymentMode": "cash",
  "paidAmount": 900
}
```

---

## 📊 ORDER STATUS FLOW

```
CUSTOMER CREATES ORDER
      ↓
   pending (unpaid, isEditable: true)
      ↓
CUSTOMER CAN EDIT/CANCEL
      ↓
ADMIN APPROVES (enters prices)
      ↓
   approved (unpaid, isEditable: false)
      ↓
CashCredit Record Created
      ↓
ADMIN MARKS PAID
      ↓
   approved (paid, isEditable: false)
      ↓
Collection Record Created
Cheque Record Created (if cheque payment)
CashCredit Status Updated to "collected"
```

---

## 🔗 INTEGRATION WITH OTHER MODULES

### CashCredit Module
- **Created**: When order is approved (status: pending, unpaid)
- **Updated**: When payment is marked (status: collected)
- **Fields**: amount, customerName, customerPhone, referenceType: "CounterSaleOrder"

### Collection Module
- **Created**: When payment is marked
- **Fields**: amount, collectionType (cash/cheque/online), referenceType: "CounterSaleOrder"

### Cheque Module
- **Created**: When payment mode is "cheque"
- **Fields**: chequeNumber, amount, bankName, chequeDate, status: "pending"

### Stock Module
- **NOT DEDUCTED IN CURRENT VERSION**
- Will be implemented in future phase
- Should use FIFO deduction when approved

---

## 🧪 TESTING CHECKLIST

### Customer Flow
- [ ] Register new customer
- [ ] Login with phone
- [ ] Search products
- [ ] Create order
- [ ] View my orders
- [ ] Update order before approval
- [ ] Cancel order before approval

### Admin Flow
- [ ] View all pending orders
- [ ] View order statistics
- [ ] Approve order with prices
- [ ] Reject order
- [ ] Mark order as paid (cash)
- [ ] Mark order as paid (cheque)
- [ ] View all customers
- [ ] Block/unblock customer

### Edge Cases
- [ ] Login with non-existent phone
- [ ] Create order with out-of-stock product
- [ ] Update order after approval (should fail)
- [ ] Cancel approved order (should fail)
- [ ] Approve already approved order (should fail)
- [ ] Block customer and try login (should fail)

---

## 🐛 ERROR RESPONSES

### 400 Bad Request
```json
{
  "message": "All fields are required"
}
```

### 401 Unauthorized
```json
{
  "message": "No token provided. Authorization denied."
}
```

### 403 Forbidden
```json
{
  "message": "Your account has been blocked. Please contact admin."
}
```

### 404 Not Found
```json
{
  "message": "Customer not found. Please register first.",
  "requiresRegistration": true
}
```

### 500 Internal Server Error
```json
{
  "message": "Failed to create order",
  "error": "Error details..."
}
```

---

## 📝 NOTES

1. **No Password Required**: Customers login with phone number only
2. **Auto Order Number**: Format `CSO-YYYYMMDD-NNNN` (e.g., CSO-20251126-0001)
3. **Editable Flag**: Orders can be edited only until admin approves
4. **Auto Credit**: All approved orders automatically create CashCredit records
5. **Customer Stats**: totalOrders, totalPurchaseAmount, outstandingAmount auto-updated
6. **Payment Modes**: cash, cheque, online
7. **Stock Deduction**: Not implemented yet (future phase)

---

## 🚀 NEXT STEPS

1. Test all 17 endpoints with Postman/Thunder Client
2. Verify CashCredit, Collection, Cheque integration
3. Create customer React app (counter-sale-app/)
4. Create admin management page in admin-dashboard
5. Implement stock deduction on approval
6. Add email/SMS notifications
7. Add order invoice generation

---

**Backend Implementation**: ✅ Complete
**API Routes**: ✅ 17 endpoints ready
**Database Models**: ✅ CounterSaleOrder, CounterSaleCustomer
**Service Layer**: ✅ Stock validation, calculations
**Testing**: 🔄 Ready to test

