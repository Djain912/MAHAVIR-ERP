# Network Diagnostics & Fix Guide

## Current Status

✅ **Backend Server:** Running on 192.168.0.155:5000  
✅ **Health Check:** Responding to requests  
✅ **API Endpoint:** `/api/driver-loads/driver/:driverId/current` is accessible  

---

## Error: "Network Error - No response received"

This error means the **driver app cannot reach the backend server**.

---

## Quick Fix Checklist

### 1. Verify Your Computer's IP Address
```powershell
# Run this in Command Prompt or PowerShell
ipconfig
```

**Look for:**
```
IPv4 Address. . . . . . . . . . . : 192.168.X.X
```

Your IP is currently: **192.168.0.155** ✅

---

### 2. Update Driver App .env File

**File:** `driver-cash-app/.env`

Make sure it has:
```
EXPO_PUBLIC_API_URL=http://192.168.0.155:5000/api
```

✅ Your .env is already correct!

---

### 3. Restart Driver App

The environment variables are only loaded when the app starts.

**Steps:**
1. Stop the app: Press `Ctrl + C` in the terminal
2. Clear Expo cache: `npx expo start -c`
3. Rebuild: `npm start`

---

### 4. Verify Backend is Running

The backend must be running on port 5000.

**Test:**
```powershell
# Windows
curl http://192.168.0.155:5000/health

# Should return:
# {"success":true,"message":"Server is running",...}
```

If not running:
```bash
cd backend
npm start
```

---

### 5. Check Network Connectivity

Ensure your phone/emulator and computer are on the **same WiFi network**.

**Test from phone:**
1. Open terminal/console in React Native app
2. Should see: `🌐 API Configuration: Final API_URL: http://192.168.0.155:5000/api`

---

## Common Issues & Solutions

### Issue: "Network Error" appears immediately
**Cause:** Backend not running or app restarted before backend started  
**Fix:** Start backend: `cd backend && npm start`

### Issue: "Network Error" after IP change
**Cause:** .env file not updated or app not restarted  
**Fix:** 
1. Update .env with correct IP
2. Restart app: `npm start` (not just refresh)

### Issue: "Network Error" only on device (not emulator)
**Cause:** Device on different WiFi or firewall blocking  
**Fix:**
1. Ensure device on same WiFi as computer
2. Check Windows Firewall settings for port 5000

### Issue: Connection works sometimes, then stops
**Cause:** IP address changed (WiFi reconnected)  
**Fix:**
1. Check current IP: `ipconfig | Select-String "IPv4"`
2. Update .env if changed
3. Restart app

---

## Detailed Troubleshooting

### Step 1: Backend Health Check
```powershell
curl -v http://192.168.0.155:5000/health
```
✅ Expected: 200 OK response

### Step 2: Check API Endpoint Authentication
```powershell
curl -v http://192.168.0.155:5000/api/driver-loads/driver/test/current
```
✅ Expected: 401 Unauthorized (requires auth token, but proves endpoint exists)

### Step 3: Verify Environment Variable
In driver app console log, look for:
```
🌐 API Configuration:
   Env API_URL: http://192.168.0.155:5000/api
   Final API_URL: http://192.168.0.155:5000/api
```

If "Env API_URL" is `undefined`, the .env file wasn't loaded.

---

## Reset Everything

If still having issues, try complete reset:

```bash
# In driver-cash-app folder
npm install
npx expo start -c

# In another terminal, in backend folder
npm start
```

---

## Monitor Requests

Once app is running, look in console for:
```
📤 GET /driver-loads/driver/6903752181ae10c90416cd83/today
[OK] GET /driver-loads/driver/... - 200
```

✅ If you see these, connection is working!

---

## Key Points

1. **IP must be correct** in .env (currently 192.168.0.155)
2. **Backend must be running** (`npm start` in backend folder)
3. **App must be restarted** after .env changes (not just refresh)
4. **Same WiFi network** required for phone/device
5. **No firewall blocks** on port 5000

---

## Contact Info & Logs

When reporting issues, include:
1. Your current IP: `ipconfig | Select-String "IPv4"`
2. Console logs from driver app (look for 🌐, 📤, [ERR])
3. Backend status: `curl http://192.168.0.155:5000/health`

