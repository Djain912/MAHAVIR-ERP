# Scheduled Driver Loads Implementation

## Overview
This implementation allows admin to schedule driver loads for future dates (e.g., tomorrow) without requiring a picklist. This is useful for:
- Manual Products delivery scheduled a day before
- Counter Sales scheduled for future delivery

## How It Works

### Admin Side (DriverLoadBuilder)

1. **Create Load Without Picklist**
   - In Step 1 (Picklist Selection), there's now an option: "Create Load Without Picklist (Manual Only)"
   - Click "📋 Create Manual Load" to expand the form
   - Select a Driver
   - Pick the Scheduled Date (defaults to tomorrow)
   - Click "✅ Create Load & Proceed"

2. **Scheduled Date Field**
   - `scheduledDate`: The date the load is intended for delivery
   - This is different from `loadDate`/`createdAt` which track when the load was created

3. **Assigned Loads Table**
   - Shows "Scheduled For" column instead of "Date"
   - New filter tab: "🗓️ Scheduled" - shows future scheduled loads
   - Future dates are marked with "Future" label

### Driver App Side (HomeScreen)

1. **Load Display Logic**
   - App first checks for loads where `scheduledDate = TODAY`
   - Falls back to current load if no scheduled load found
   - Driver only sees loads scheduled for today

2. **Load Info Card**
   - Shows "Scheduled: [date]" instead of just "Date"
   - Format: "Mon, 27 Jan" style for clarity

## API Changes

### Backend Endpoints

1. **GET /driver-loads/driver/:driverId/today**
   - Returns loads where `scheduledDate` matches today
   - Used by driver app to get today's work

2. **POST /driver-loads** 
   - Now accepts `scheduledDate` parameter
   - Creates load without requiring picklist

3. **GET /driver-loads** (Query params)
   - `scheduledDate`: Filter by specific date
   - `scheduledFuture=true`: Get only future scheduled loads

## Workflow Example

### Day 1 (Admin schedules)
1. Admin opens Driver Load Builder
2. Clicks "Create Manual Load" (without picklist)
3. Selects Driver "Raju"
4. Sets scheduled date to "Tomorrow"
5. Creates load → Proceeds to Build step
6. Adds manual products and/or counter sales
7. Finalizes load

### Day 2 (Driver delivers)
1. Driver "Raju" opens app
2. App fetches loads where `scheduledDate = today`
3. Raju sees the load created yesterday
4. Starts delivery, submits cash collection

## Files Modified

### Backend
- `backend/src/models/DriverLoad.js` - Added `scheduledDate` field
- `backend/src/controllers/driverLoadController.js`:
  - Updated `createDriverLoad` to accept scheduledDate
  - Added `getDriverTodayLoads` for driver app
  - Updated `getDriverLoads` with scheduledDate filters

### Admin Dashboard
- `admin-dashboard/src/pages/DriverLoadBuilder.jsx`:
  - Added "Create Without Picklist" UI section
  - Added `scheduledDate` state (defaults to tomorrow)
  - Added `handleCreateLoadWithoutPicklist` handler
  - Updated assigned loads table with "Scheduled For" column
  - Added "Scheduled" filter tab

### Driver App
- `driver-cash-app/src/services/driverLoadService.js` - Added `getDriverTodayLoads`
- `driver-cash-app/src/screens/HomeScreen.js`:
  - Updated to use `getDriverTodayLoads` first
  - Falls back to current load if no scheduled load
  - Shows scheduled date in load card

## Testing Steps

1. **Create Scheduled Load**
   - Go to Driver Load Builder
   - Click "Create Manual Load"
   - Select driver, set date to tomorrow
   - Create load, add products
   - Verify in "Scheduled" tab

2. **Verify Driver App**
   - Set device date to the scheduled date (or wait)
   - Login as the assigned driver
   - Verify load appears in home screen
   - Start load, complete delivery

3. **Edge Cases**
   - Create load for today → Should appear immediately
   - Create load for past date → Should work (admin flexibility)
   - Driver with no scheduled load → Shows "No active load" message
