# 🚀 DEPLOYMENT GUIDE - MAHAVIR ERP
**Backend URL:** https://mahvirbackend.onrender.com

---

## 📦 ADMIN DASHBOARD - Deployment

### Build for Production
```bash
cd admin-dashboard
npm run build
```
This creates a `dist` folder with production-ready files using `.env.production` (production backend URL).

### Deploy to Netlify (Recommended)
**Files included:**
- ✅ `netlify.toml` - Configuration for SPA routing
- ✅ `dist/_redirects` - Prevents 404 errors on page refresh

**Deploy:**
```bash
# Drag & drop dist folder to: https://app.netlify.com/drop
# OR use Netlify CLI:
netlify deploy --prod --dir=dist
```

**Configuration:**
- Build command: `npm run build`
- Publish directory: `dist`
- No additional setup needed! (netlify.toml handles everything)

### Local Testing Still Works!
```bash
npm run dev
```
Uses `.env` with local IP: `http://192.168.0.155130:5000/api`

---

## 🛒 COUNTER SALE APP - Deployment

### Build for Production
```bash
cd counter-sale-app
npm run build
```
This creates a `dist` folder with production-ready files using `.env.production` (production backend URL).

### Deploy to Netlify (Recommended)
**Files included:**
- ✅ `netlify.toml` - Configuration for SPA routing
- ✅ `dist/_redirects` - Prevents 404 errors on page refresh

**Deploy:**
```bash
# Drag & drop dist folder to: https://app.netlify.com/drop
# OR use Netlify CLI:
netlify deploy --prod --dir=dist
```

**Configuration:**
- Build command: `npm run build`
- Publish directory: `dist`
- No additional setup needed! (netlify.toml handles everything)

### Local Testing Still Works!
```bash
npm run dev
```
Uses `.env` with local IP: `http://192.168.0.155130:5000/api`

---

## 📱 DRIVER APP - Build APK

### Current Configuration
`.env` is set to **PRODUCTION** mode:
```
EXPO_PUBLIC_API_URL=https://mahvirbackend.onrender.com/api
```

### Build APK
```bash
cd driver-cash-app
eas build -p android --profile preview
```

### Switch Back to Local Testing
Edit `driver-cash-app/.env`:
```bash
# Comment production, uncomment local:
# EXPO_PUBLIC_API_URL=https://mahvirbackend.onrender.com/api
EXPO_PUBLIC_API_URL=http://192.168.0.155130:5000/api
```

Then restart:
```bash
npm start
```

---

## 🎯 QUICK REFERENCE

### Environment Files
| App | Dev (.env) | Production (.env.production) |
|-----|-----------|------------------------------|
| Admin Dashboard | `http://192.168.0.155130:5000/api` | `https://mahvirbackend.onrender.com/api` |
| Counter Sale | `http://192.168.0.155130:5000/api` | `https://mahvirbackend.onrender.com/api` |
| Driver App | Switch manually in `.env` | Switch manually in `.env` |

### Build Commands
```bash
# Admin Dashboard
cd admin-dashboard && npm run build

# Counter Sale App  
cd counter-sale-app && npm run build

# Driver App APK
cd driver-cash-app && eas build -p android --profile preview
```

### Test Locally (No Changes Needed!)
```bash
# Admin Dashboard
cd admin-dashboard && npm run dev

# Counter Sale App
cd counter-sale-app && npm run dev

# Driver App
cd driver-cash-app && npm start
```

---

## ✅ VERIFICATION

### After Building:
1. Check `dist/` folder was created
2. Verify file sizes (should be optimized)
3. Check console logs for API URL when testing

### After Deploying:
1. Open deployed URL
2. Check browser console for: `🌐 API URL: https://mahvirbackend.onrender.com/api`
3. Test login and basic functionality

---

## 🔧 TROUBLESHOOTING

### Issue: API calls fail after deployment
**Solution:** Check browser console - API URL should show production URL

### Issue: Local testing not working
**Solution:** Make sure you're using `npm run dev` not `npm run build`

### Issue: Driver app still uses localhost
**Solution:** Edit `.env`, restart app completely (Ctrl+C, then `npm start`)

---

## 📁 DIST FOLDER CONTENTS

After building, your `dist` folders will contain:
- `index.html` - Entry point
- `assets/` - Optimized JS, CSS, images
- All files are minified and production-ready

**Ready to upload to any static hosting!**
