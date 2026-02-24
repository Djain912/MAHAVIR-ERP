# 🔴 NETWORK CONNECTION TIMEOUT FIX

## Error: `ERR_CONNECTION_TIMED_OUT` on `172.16.248.235:5000`

### ✅ Root Cause
Your browser/app is trying to connect to **OLD IP** `192.168.0.128155`
Your **CURRENT IP** is `172.16.248.235` ✓

---

## 🛠️ IMMEDIATE FIX

### Step 1: Clear Browser Cache & Hard Reload

**In Chrome/Edge:**
1. Open the admin dashboard in browser
2. Press: `Ctrl + Shift + Delete`
3. Select "Cached images and files"
4. Click "Clear data"
5. Then press: `Ctrl + Shift + R` (Hard reload)

**OR**

1. Open DevTools (F12)
2. Right-click the refresh button
3. Select "Empty Cache and Hard Reload"

---

### Step 2: Verify All .env Files Have Correct IP

Run this in PowerShell:

```powershell
cd C:\Users\djain\Desktop\MAHAVIR-ERP

# Check current IP
ipconfig | Select-String "IPv4"

# Check all .env files
Get-Content admin-dashboard\.env | Select-String "VITE_API_URL"
Get-Content driver-cash-app\.env | Select-String "EXPO_PUBLIC_API_URL"
```

**All should show:** `172.16.248.235`

---

### Step 3: Restart All Apps

```powershell
# Stop all running apps (Ctrl+C in each terminal)
# Then restart:

# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Admin Dashboard
cd admin-dashboard
npm run dev

# Terminal 3 - Driver App
cd driver-cash-app
npm start
```

---

### Step 4: If Still Not Working - Check Firewall

```powershell
# Test if port 5000 is accessible
Test-NetConnection -ComputerName 172.16.248.235 -Port 5000
```

Should show: `TcpTestSucceeded : True`

---

## 🎯 PREVENTION

**When your IP changes (WiFi/network change):**

1. Run `GET_IP.bat` to get new IP
2. Update `.env` files:
   - `admin-dashboard\.env` → `VITE_API_URL`
   - `driver-cash-app\.env` → `EXPO_PUBLIC_API_URL`
3. Restart all apps
4. Clear browser cache

---

## 📱 For Mobile/Other Devices

If accessing from phone/tablet:

1. Make sure device is on **same WiFi**
2. Use computer's IP: `http://172.16.248.235:3000` (admin)
3. Make sure Windows Firewall allows port 5000

---

## ⚡ Quick Test

Open this in browser: `http://172.16.248.235:5000/health`

Should see: `{ status: "OK", message: "Server is running" }`
