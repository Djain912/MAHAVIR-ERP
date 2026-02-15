# 🎯 QUICK DEPLOYMENT REFERENCE

## ONE-CLICK BUILD
```bash
# Just double-click this file:
BUILD_FOR_DEPLOYMENT.bat
```

---

## MANUAL BUILD

### Admin Dashboard
```bash
cd admin-dashboard
npm run build
# Upload: admin-dashboard/dist
```

### Counter Sale App
```bash
cd counter-sale-app
npm run build
# Upload: counter-sale-app/dist
```

### Driver App APK
```bash
cd driver-cash-app
eas build -p android --profile preview
```

---

## ENVIRONMENT SWITCHING

### Current Configuration

**Admin Dashboard:**
- Local: `npm run dev` → `http://192.168.0.155130:5000/api`
- Build: `npm run build` → `https://mahvirbackend.onrender.com/api`

**Counter Sale App:**
- Local: `npm run dev` → `http://192.168.0.155130:5000/api`
- Build: `npm run build` → `https://mahvirbackend.onrender.com/api`

**Driver App:**
- Current: `https://mahvirbackend.onrender.com/api` (production)
- To test locally: Edit `.env`, switch to local IP

---

## NO MORE URL CHANGES! ✅

- **Local testing:** Just use `npm run dev` (uses .env)
- **Production build:** Just use `npm run build` (uses .env.production)
- **No manual URL editing needed!**

---

## FILES CREATED

```
MAHAVIR-ERP/
├── admin-dashboard/
│   ├── .env (local)
│   ├── .env.production (production)
│   └── dist/ (created after build)
│
├── counter-sale-app/
│   ├── .env (local)
│   ├── .env.production (production)  
│   └── dist/ (created after build)
│
├── driver-cash-app/
│   └── .env (switch manually)
│
├── BUILD_FOR_DEPLOYMENT.bat (one-click build)
└── DEPLOYMENT_GUIDE.md (full instructions)
```
