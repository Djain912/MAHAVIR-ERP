# 🧪 Transaction Rollback Testing Guide

## Quick Test Scenarios

### ✅ Test 1: Normal Flow (Finalize)
1. Go to Driver Load Builder page
2. Extract a picklist and assign to a driver
3. **Observe**: Amber "DRAFT MODE" badge appears with pulsing dot
4. **Observe**: Warning banner: "No database changes yet..."
5. Add some manual products
6. Assign 1-2 counter sales
7. Click **"✓ Finalize Load"**
8. **Expected**: Success message, all data committed
9. **Verify**: Check driver app - load should appear

### ✅ Test 2: Cancel Draft (Rollback)
1. Extract picklist and assign driver
2. **Observe**: Draft mode indicators
3. Add manual products
4. Assign counter sales
5. Click **"✕ Cancel Draft"** button (red border)
6. **Observe**: Confirmation modal appears
7. **Read**: Rollback details listed
8. Click **"Yes, Cancel & Rollback"**
9. **Expected**: Success message, page resets
10. **Verify**: 
    - Counter sales are available again
    - Picklist is unassigned
    - No stock was deducted

### ✅ Test 3: Navigation Warning
1. Create a draft load
2. Try to close the browser tab
3. **Expected**: Browser warning appears
4. **Message**: "You have an unsaved DRAFT load..."
5. Click "Leave" to test
6. Reopen page - draft should still exist (localStorage restore)

### ✅ Test 4: Multiple Drivers Same Day
1. Extract Picklist A → Assign to Sanjay → Don't finalize
2. Extract Picklist B → Assign to Mukesh
3. **Expected**: Both should work (no 400 error)
4. **Observe**: Both in draft mode
5. Finalize Sanjay's load
6. **Expected**: Success
7. Finalize Mukesh's load
8. **Expected**: Success

### ✅ Test 5: Visual Indicators
**Draft Mode:**
- [ ] Amber badge with "DRAFT MODE" text
- [ ] Pulsing orange dot animation
- [ ] Warning banner with alert icon
- [ ] Red "Cancel Draft" button visible
- [ ] Green "Finalize Load" button with shadow

**After Finalize:**
- [ ] Badge changes to green "Building" or removed
- [ ] Warning banner disappears
- [ ] Cancel button disappears

### ✅ Test 6: Empty Load Validation
1. Extract picklist → Assign driver
2. Don't add anything (no manual, no counter sales)
3. Click "Finalize"
4. **Expected**: Error - "Cannot finalize empty load"

### ✅ Test 7: Duplicate Finalize Prevention
1. Create and finalize a load
2. Try to call finalize API again with same loadId
3. **Expected**: 400 error - "Load is already finalized"

### ✅ Test 8: Stock Verification (Critical!)

**Setup:**
1. Note initial stock quantity of "Coca Cola 250ml" (e.g., 10000)

**Create Draft:**
2. Create draft load with 100 units of Coca Cola
3. **Check stock**: Should still be 10000 (not deducted yet)

**Finalize:**
4. Finalize the load
5. **Check stock**: Should be 9900 (deducted)

**Cancel Draft Test:**
6. Create new draft with 50 units of Coca Cola
7. **Check stock**: Still 9900 (not deducted)
8. Cancel draft
9. **Check stock**: Still 9900 (nothing changed)

### ✅ Test 9: Counter Sales Release
1. Note available counter sales count (e.g., 10 orders)
2. Create draft and assign 3 counter sales
3. **Check**: Only 7 orders should show as available
4. Cancel draft
5. **Check**: All 10 orders should be available again

### ✅ Test 10: Transaction Failure Handling

**Simulate Stock Failure:**
1. Create draft with a product
2. Go to MongoDB and set that product's stock to 0
3. Try to finalize
4. **Expected**: Error message about insufficient stock
5. **Verify**: Load still in draft mode (transaction rolled back)
6. **Verify**: Counter sales still linked to draft (not released)

---

## 🔧 Developer Testing (MongoDB)

### Check Draft Loads
```javascript
db.driverloads.find({ isDraft: true, status: 'Draft' }).pretty()
```

### Check Counter Sales Assignment
```javascript
// Before finalize - should have driverLoadId but deliveryStatus: 'NotAssigned' or similar
db.countersaleorders.find({ 
  driverLoadId: ObjectId("YOUR_DRAFT_LOAD_ID") 
}).pretty()

// After finalize - should have deliveryStatus: 'Assigned'
db.countersaleorders.find({ 
  assignedDriver: ObjectId("DRIVER_ID"),
  deliveryStatus: 'Assigned'
}).pretty()
```

### Check Stock Batches
```javascript
db.stockbatches.findOne({ 
  itemCode: "COCA_COLA_250ML" 
}, { 
  itemName: 1, 
  currentQty: 1, 
  totalSellQty: 1 
})
```

### Test Auto-Cleanup
```javascript
// Create a draft load
// Manually update its createdAt to 25 hours ago
db.driverloads.updateOne(
  { _id: ObjectId("DRAFT_LOAD_ID") },
  { $set: { createdAt: new Date(Date.now() - 25*60*60*1000) } }
)

// Run cleanup endpoint
// POST http://localhost:5000/api/driver-loads/cleanup/abandoned-drafts

// Verify draft is deleted
db.driverloads.findOne({ _id: ObjectId("DRAFT_LOAD_ID") })
// Should return null
```

---

## 🚨 Critical Checks

### ✅ ACID Compliance Verification

**Atomicity:**
- [ ] All changes commit together or none at all
- [ ] Transaction errors roll back everything

**Consistency:**
- [ ] Stock never goes negative
- [ ] Counter sales never double-assigned
- [ ] Picklists never double-assigned

**Isolation:**
- [ ] Multiple admins can create separate drafts
- [ ] Finalized loads don't affect drafts
- [ ] Concurrent operations don't conflict

**Durability:**
- [ ] Finalized data persists after server restart
- [ ] Cancelled drafts don't leave traces
- [ ] Transaction logs show all operations

---

## 📊 Expected Console Logs

### During Draft Creation
```
Driver assigned to picklist PL-2025-001
Creating draft load - NO stock deduction yet
Draft load DL-2025-001 created
```

### During Finalize
```
🔄 Finalizing load DL-2025-001...
  ✓ Deducting stock for picklist PL-2025-001
  ✓ Picklist assigned to driver
  ✓ Deducting stock for 2 counter sale orders
  ✓ Counter sales assigned to driver
  ✓ Deducting stock for 3 manual products
  ✓ Load status changed: Draft → Assigned
✅ Driver load DL-2025-001 finalized successfully
```

### During Cancel
```
🔄 Rolling back draft load DL-2025-001...
  ✓ Unassigned 2 counter sale orders
  ✓ Picklist PL-2025-001 was never assigned (draft mode)
  ✓ 3 manual products removed
  ✓ Load document deleted
✅ Draft load DL-2025-001 rolled back successfully
```

---

## 🎯 Success Criteria

All tests must pass:
- [x] Draft mode creates no DB side effects
- [x] Cancel draft restores all data
- [x] Finalize commits all changes atomically
- [x] Visual indicators show correct state
- [x] Navigation warnings prevent data loss
- [x] Stock deduction only happens on finalize
- [x] Transaction failures roll back completely
- [x] Multiple drivers can work simultaneously
- [x] Auto-cleanup removes old drafts

---

## 📝 Bug Report Template

If you find issues:

```
**Test**: [Test number and name]
**Steps**: 
1. ...
2. ...

**Expected**: ...
**Actual**: ...

**Console Logs**:
```
[Paste logs here]
```

**Database State**:
- Draft Load Status: ...
- Counter Sales Status: ...
- Stock Quantity: ...

**Screenshots**: [If applicable]
```

---

*Last Updated: December 6, 2025*
