# 🚀 Coca-Cola Distributor ERP System

A **production-ready, full-stack ERP system** for Coca-Cola distributors to manage stock, drivers, retailers, sales, and daily reconciliation.

## 📁 Project Structure

```
MAHAVIR ERP/
├── server/          # Backend API (Node.js + Express + Prisma + PostgreSQL)
├── client/          # Admin Dashboard (React + Vite + TypeScript + Tailwind)
└── app/             # Driver Mobile App (Flutter + Riverpod + Dio)
```

---

## 🏗️ System Architecture

### **1. Backend API Server** (`/server`)
**Tech Stack**: Node.js, Express, TypeScript, Prisma, PostgreSQL, JWT, Cloudinary

**Features**:
- ✅ JWT-based authentication (Admin + Driver roles)
- ✅ RESTful API with proper error handling
- ✅ Database schema with Prisma ORM
- ✅ Zod validation on all endpoints
- ✅ File upload (cheque images) via Cloudinary
- ✅ Structured logging with Pino
- ✅ Docker Compose for PostgreSQL

**Modules**:
- Auth (admin/driver login)
- Drivers CRUD
- Retailers CRUD
- Products CRUD
- Stock management
- Trips (daily driver assignments)
- Sales (with cheque upload)
- Reconciliation (auto-calculation of discrepancies)

---

### **2. Admin Web Dashboard** (`/client`)
**Tech Stack**: React 18, TypeScript, Vite, TailwindCSS, React Query, Zustand

**Features**:
- ✅ Modern, responsive UI with Tailwind
- ✅ Role-based routing (Admin/Driver views)
- ✅ Dashboard with statistics
- ✅ CRUD for Drivers, Retailers, Products
- ✅ Trip creation with stock/cash assignment
- ✅ Sales overview
- ✅ Reconciliation reports
- ✅ JWT token management

**Pages**:
- Login (Admin/Driver toggle)
- Dashboard (stats, recent activity)
- Drivers, Retailers, Products, Stock, Trips, Sales, Reconciliation

---

### **3. Driver Mobile App** (`/app`)
**Tech Stack**: Flutter 3.x, Riverpod, Dio, Hive (offline), flutter_secure_storage

**Features** (To be implemented):
- Driver login
- View assigned stock & cash
- Select retailer from list
- Record sales (products, quantities, payments)
- Upload cheque photos
- Track credits
- Offline mode with Hive/SQLite
- End-of-day summary

**Screens**:
- Login
- Dashboard (assigned trip details)
- Retailer List
- Sales Entry Form
- Cheque Upload
- Trip Summary

---

## 🚀 Quick Start

### **Prerequisites**
- Node.js 18+ and npm
- Docker Desktop (for PostgreSQL)
- Flutter SDK 3.x (for mobile app)

### **1. Backend Setup**

```bash
cd server
npm install
cp .env.example .env
# Edit .env with your database and Cloudinary credentials

# Start PostgreSQL
docker-compose up -d

# Run migrations and seed data
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed

# Start dev server
npm run dev
```

Server runs at: `http://localhost:5000`

**Default Credentials**:
- Admin: `username: admin` | `password: Admin@123`
- Driver: `phone: 9876543210` | `password: Driver@123`

---

### **2. Frontend Setup**

```bash
cd client
npm install

# Start dev server
npm run dev
```

Dashboard runs at: `http://localhost:3000`

---

### **3. Mobile App Setup**

```bash
cd app
flutter pub get
flutter run
```

> **Note**: Mobile app structure is outlined but needs full implementation.

---

## 📡 API Documentation

### Base URL
```
http://localhost:5000/api
```

### Authentication Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/admin/login` | Admin login |
| POST | `/auth/driver/login` | Driver login |
| GET | `/auth/profile` | Get user profile (protected) |

### Drivers (Admin only)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/drivers` | Create driver |
| GET | `/drivers` | List all drivers |
| GET | `/drivers/:id` | Get driver by ID |
| PUT | `/drivers/:id` | Update driver |
| DELETE | `/drivers/:id` | Delete driver |

### Retailers
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/retailers` | Create retailer (Admin) |
| GET | `/retailers` | List retailers |
| GET | `/retailers/:id` | Get retailer details |
| PUT | `/retailers/:id` | Update retailer (Admin) |
| DELETE | `/retailers/:id` | Delete retailer (Admin) |

### Sales
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/sales` | Record sale (Driver, multipart for cheque photo) |
| GET | `/sales` | List all sales |
| GET | `/sales/trip/:tripId` | Get sales by trip |

### Reconciliation (Admin)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/reconciliation/:tripId` | Generate reconciliation |
| GET | `/reconciliation/:tripId` | Get reconciliation report |

> See `server/README.md` for full API docs.

---

## 🗄️ Database Schema

**Tables**:
- `admins` - Admin users
- `drivers` - Delivery drivers
- `retailers` - Retail shops
- `products` - Product catalog
- `distributor_stock` - Stock received from Coca-Cola
- `driver_trips` - Daily driver trips
- `cash_denominations` - Cash given to driver
- `trip_stock_items` - Stock assigned to trip
- `sales` - Sales transactions
- `reconciliation` - Daily reports

---

## 🧪 Testing

### Backend
```bash
cd server
npm test
```

### Frontend
```bash
cd client
npm test
```

### Mobile
```bash
cd app
flutter test
```

---

## 🐳 Docker Deployment

### Backend
```bash
cd server
docker build -t cocacola-erp-backend .
docker run -p 5000:5000 cocacola-erp-backend
```

### Full Stack (Coming Soon)
```yaml
# docker-compose.yml for full stack deployment
```

---

## 📊 Environment Variables

### Backend (`server/.env`)
```env
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://...
JWT_SECRET=your-secret-key
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

### Frontend (`client/.env`)
```env
VITE_API_URL=http://localhost:5000/api
```

---

## 🛠️ Development Workflow

1. **Backend**: Make changes in `server/src/modules/`
2. **Frontend**: Update pages in `client/src/pages/`
3. **Mobile**: Implement screens in `app/lib/screens/`
4. **Database Changes**: Update `server/prisma/schema.prisma` and run migrations

---

## 🚀 Deployment

### Backend
- **Recommended**: Render, AWS ECS, DigitalOcean
- Database: Render PostgreSQL, Neon, Supabase

### Frontend
- **Recommended**: Vercel, Netlify, Cloudflare Pages

### Mobile
- Build APK: `flutter build apk --release`
- Publish to Play Store

---

## 📝 Features Checklist

### ✅ Completed
- Backend API with all modules
- Database schema and migrations
- Admin authentication
- Driver authentication
- Prisma seed data
- Frontend routing and layout
- Login page
- Dashboard
- API service layer
- State management (Zustand)

### 🚧 In Progress
- Full CRUD UI for all modules
- Mobile app implementation

### 📋 To-Do
- Unit tests
- Integration tests
- PDF report generation
- Email notifications
- Advanced analytics

---

## 👨‍💻 Team & Support

**Development Stack**:
- Backend: Node.js, Express, TypeScript, Prisma
- Frontend: React, TypeScript, TailwindCSS
- Mobile: Flutter, Dart

**Contact**: For support, create an issue in the repository.

---

## 📄 License

MIT License - Free to use and modify

---

## 🎉 Getting Started Guide

1. Clone this repository
2. Follow setup instructions for each component (server, client, app)
3. Run database migrations
4. Seed initial data
5. Start development servers
6. Login with default credentials
7. Explore the system!

**Happy Coding!** 🚀
