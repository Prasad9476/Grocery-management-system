# Full-Stack Grocery Management System

A complete grocery inventory management system with POS billing, stock tracking, and analytics.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation & Running

#### Backend Setup
```bash
cd server
cp .env.example .env   # then edit .env with a strong JWT_SECRET and ADMIN_PASSWORD
npm install
npm run seed          # Create admin user (generates a random password if ADMIN_PASSWORD is unset)
npm run dev          # Start development server on port 5000
```

> **Security:** There is no hard-coded default admin password. Set `ADMIN_PASSWORD`
> in `.env` (or let the seeder generate a one-time random password shown in the
> seed output). Never commit `.env`.

#### Frontend Setup
```bash
cd client
npm install
npm run dev          # Start development server on port 3000
```

**Access the app:** http://localhost:3000

---

## 📋 Tech Stack

### Backend
- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** SQLite (better-sqlite3)
- **Authentication:** JWT
- **Validation:** express-validator
- **Password:** bcryptjs
- **API:** RESTful

### Frontend
- **Framework:** React 18.2
- **Build Tool:** Vite
- **Styling:** Tailwind CSS
- **HTTP Client:** Axios
- **Routing:** React Router
- **Charts:** Recharts
- **Notifications:** React Toastify

---

## ✨ Features

### 1. User Management
- ✅ Role-based access (Admin/Staff)
- ✅ JWT authentication
- ✅ Password hashing
- ✅ User profile management

### 2. Product Inventory
- ✅ CRUD operations for products
- ✅ Barcode support
- ✅ Stock level tracking
- ✅ Low stock alerts
- ✅ Expiry date tracking
- ✅ Product categorization
- ✅ Supplier linking

### 3. Category Management
- ✅ Create/Read/Update/Delete categories
- ✅ Product count per category
- ✅ Category-based filtering

### 4. Supplier Management
- ✅ Supplier database
- ✅ Contact information
- ✅ Purchase history tracking
- ✅ Supplier performance reports

### 5. Purchase/Stock-In
- ✅ Record stock purchases
- ✅ Auto-increment inventory
- ✅ Supplier linking
- ✅ Purchase history
- ✅ Transactional integrity

### 6. Sales/Billing (POS)
- ✅ Create invoices
- ✅ Auto-calculate tax & discount
- ✅ Auto-decrement stock on sale
- ✅ Stock validation
- ✅ Invoice generation
- ✅ Payment method tracking
- ✅ Printable receipts

### 7. Dashboard & Reports
- ✅ Sales summary (daily/weekly/monthly)
- ✅ Inventory value reports
- ✅ Top-selling products
- ✅ Low stock alerts
- ✅ Expiry reports
- ✅ Supplier performance
- ✅ User sales performance
- ✅ Category-wise sales

### 8. Search & Filter
- ✅ Product search by name/barcode
- ✅ Category & supplier filters
- ✅ Stock status filtering
- ✅ Expiry date filtering
- ✅ Date range filtering for sales/purchases

---

## 📂 Project Structure

```
grocery-management-system/
│
├── server/                          # Backend (Express.js)
│   ├── src/
│   │   ├── config/                 # Database & schema
│   │   ├── models/                 # Data access layer
│   │   ├── controllers/            # Business logic
│   │   ├── routes/                 # API endpoints
│   │   ├── middleware/             # Auth, error handling
│   │   ├── utils/                  # JWT, password, helpers
│   │   ├── seeders/                # Database seeding
│   │   └── index.js                # Entry point
│   ├── package.json
│   ├── .env
│   ├── README.md
│   └── API_DOCUMENTATION.md
│
├── client/                          # Frontend (React + Vite)
│   ├── src/
│   │   ├── components/             # Reusable UI components
│   │   ├── pages/                  # Page components
│   │   ├── services/               # API calls
│   │   ├── context/                # React Context
│   │   ├── utils/                  # Helper functions
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── package.json
│   └── README.md
│
├── Dockerfile                       # Multi-stage build (frontend + backend)
├── render.yaml                      # Render Blueprint (web service + disk)
├── docker-compose.yml               # Local production-mode run
└── README.md                        # This file
```

---

## 🔌 API Endpoints

### Base URL
```
http://localhost:5000/api
```

### Authentication
```bash
POST /users/register          # Register new user
POST /users/login            # Login user
GET  /users/profile          # Get user profile
```

### Products
```bash
GET    /products             # List all products
POST   /products             # Create product
GET    /products/:id         # Get single product
PUT    /products/:id         # Update product
DELETE /products/:id         # Delete product
GET    /products/low-stock   # Low stock products
GET    /products/expiry-alerts # Expiry alerts
```

### Categories
```bash
GET    /categories           # List categories
POST   /categories           # Create category
GET    /categories/:id       # Get category
PUT    /categories/:id       # Update category
DELETE /categories/:id       # Delete category
```

### Suppliers
```bash
GET    /suppliers            # List suppliers
POST   /suppliers            # Create supplier
GET    /suppliers/:id        # Get supplier
PUT    /suppliers/:id        # Update supplier
DELETE /suppliers/:id        # Delete supplier
```

### Purchases
```bash
GET    /purchases            # List purchases
POST   /purchases            # Create purchase
GET    /purchases/:id        # Get purchase
PUT    /purchases/:id        # Update purchase
DELETE /purchases/:id        # Delete purchase
```

### Sales
```bash
GET    /sales                # List sales
POST   /sales                # Create sale/invoice
GET    /sales/:id            # Get sale
DELETE /sales/:id            # Delete sale
GET    /sales/top-selling    # Top products
```

### Reports
```bash
GET /reports/dashboard/summary          # Dashboard stats
GET /reports/sales/daily                # Daily sales
GET /reports/sales/weekly               # Weekly sales
GET /reports/sales/monthly              # Monthly sales
GET /reports/inventory/stock-value      # Stock value
GET /reports/inventory/low-stock        # Low stock
GET /reports/inventory/expiry-alert     # Expiry alerts
GET /reports/supplier/performance       # Supplier stats
```

See [API_DOCUMENTATION.md](./server/API_DOCUMENTATION.md) for complete API reference.

---

## 🗄️ Database Schema

### Tables
- **users** - User accounts (admin/staff)
- **categories** - Product categories
- **suppliers** - Supplier information
- **products** - Product inventory
- **purchases** - Stock purchase records
- **purchase_items** - Items in purchases
- **sales** - Customer sales/invoices
- **sale_items** - Items in sales

### Key Relationships
- Products → Categories (many-to-one)
- Products → Suppliers (many-to-one)
- Purchases → Suppliers (many-to-one)
- PurchaseItems → Products (many-to-one)
- Sales → Users (many-to-one)
- SaleItems → Products (many-to-one)

### Indexes
- Product barcode (unique)
- Product name
- Category name (unique)
- Supplier name (unique)
- User email, username (unique)
- Sale/Purchase date ranges

---

## 🔐 Authentication

All endpoints (except login/register) require JWT token:
```
Authorization: Bearer <token>
```

Token includes:
- User ID
- User Role (admin/staff)
- Expiry (7 days)

---

## 📊 Key Features in Detail

### Stock Management
- Automatic stock updates on:
  - Purchase creation (increment)
  - Sale creation (decrement with validation)
  - Manual adjustments
- Stock validation before sales
- Low stock alerts based on thresholds

### Reporting
- Real-time dashboard with key metrics
- Sales analytics (daily/weekly/monthly)
- Inventory value calculations
- Top-performing products
- Supplier performance tracking
- User sales comparison

### Security
- Password hashing (bcryptjs)
- JWT authentication
- Role-based access control
- Input validation (express-validator)
- SQL injection prevention (parameterized queries)
- CORS enabled
- Error handling middleware

---

## 🧪 Testing with cURL

### Register Admin
```bash
curl -X POST http://localhost:5000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "email": "admin@grocery.com",
    "password": "Admin@123",
    "role": "admin"
  }'
```

### Login
```bash
curl -X POST http://localhost:5000/api/users/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@grocery.com",
    "password": "Admin@123"
  }'
```

### Create Category (with token)
```bash
TOKEN="<your_jwt_token>"
curl -X POST http://localhost:5000/api/categories \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Dairy",
    "description": "Milk, cheese, yogurt"
  }'
```

---

## 🚀 Deployment

**Recommended target: Render** (long-running web service). This app uses SQLite
(a persistent on-disk database) and a realtime WebSocket (`/ws`); it needs a
process that stays alive with a persistent disk. **Vercel is not suitable** —
its serverless functions have an ephemeral, read-only filesystem (SQLite would
lose data) and do not support WebSockets.

### Option A — Render (Blueprint, recommended)

The repo includes a ready-made `render.yaml` blueprint and a multi-stage
`Dockerfile` that builds the React frontend and serves it from Express, so the
frontend and API share one origin.

1. Push this folder to its own GitHub repository:
   ```bash
   cd "grocery management system"
   git init
   git add .
   git commit -m "Prepare for deployment"
   git branch -M main
   git remote add origin https://github.com/<you>/grocery-management.git
   git push -u origin main
   ```
2. In the Render dashboard: **New +** → **Blueprint** → select that repo.
3. Set these environment values when prompted:
   - `ADMIN_EMAIL` — login email for the initial admin user
   - `ADMIN_PASSWORD` — strong password for that admin (it's seeded on first boot)
   - `CLIENT_URL` — your app URL, e.g. `https://grocery-management.onrender.com`
   - `JWT_SECRET` — a long random string (a value is generated for you by default)
4. Render mounts a **persistent disk** at `/var/lib/grocery` holding
   `database.db`. The database survives redeploys and restarts. Note: disks
   require a paid plan (Starter or higher); the free plan has no persistent disk.
5. Open the app URL. Default login uses the `ADMIN_EMAIL`/`ADMIN_PASSWORD`
   you configured.

On every boot the container runs `npm run migrate && npm run seed && npm start`
— schema migrations apply automatically, the default store and admin are
created if missing (idempotent), then the server starts on port 5000.

**Upgrading a deployed database:** add a numbered migration file in
`server/migrations/` (see `npm run migrate:dry-run` to preview). It is applied
automatically on the next deploy; never hand-edit the database.

### Option B — Any Docker host (VPS / VM)

```bash
# One-off production-style run (SQLite stored in ./grocery-data/)
docker build -t grocery-management .
docker run -d --name grocery \
  -p 5000:5000 \
  -e JWT_SECRET='your_very_strong_secret_key_here' \
  -e ADMIN_EMAIL='admin@grocery.com' \
  -e ADMIN_PASSWORD='YourStrong@Admin123' \
  -e CLIENT_URL='https://pos.example.com' \
  -v "$(pwd)/grocery-data:/var/lib/grocery" \
  grocery-management
```

Or with the included compose file:

```bash
docker compose up -d --build
# App: http://localhost:5000
```

### Local verification (production mode)

```bash
cd client && npm install && npm run build        # build the frontend
cd ../server && npm install && npm run seed       # create admin + default store
NODE_ENV=production DB_PATH=./database.db \
  CLIENT_URL=http://localhost:5000 npm start      # serves app + API on :5000
```

Open http://localhost:5000 — the built frontend is served by Express, and
localhost:5000/api resolves via the Vite proxy in dev or same-origin in prod.

### Environment variables

Server (`.env` or platform env):
```
PORT=5000
NODE_ENV=production
DB_PATH=/var/lib/grocery/database.db
JWT_SECRET=your_very_strong_secret_key_here
JWT_EXPIRY=7d
CLIENT_URL=https://your-app-domain.com
ADMIN_EMAIL=admin@grocery.com
ADMIN_PASSWORD=change_this_admin_password
CLIENT_DIST_DIR=/app/client/dist   # optional; defaults to ../../client/dist
```

The client build reads `VITE_API_BASE_URL` (default `/api`). Because the
backend serves both the frontend and the API, the default works for every
deployment above. Set it only for a genuinely external API host.

---

## 📝 Environment Variables

### Server (.env)
```
PORT=5000
NODE_ENV=development
DB_PATH=./database.db
JWT_SECRET=your_secret_key
JWT_EXPIRY=7d
ADMIN_EMAIL=admin@grocery.com
ADMIN_PASSWORD=Admin@123
```

### Client (.env)
```
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 🐛 Troubleshooting

### Database locked error
- Ensure only one server instance is running
- Check file permissions on database.db

### CORS errors
- Verify backend is running on port 5000
- Check CORS middleware in Express app

### Auth token not working
- Verify token is stored in localStorage
- Check JWT_SECRET matches between requests
- Ensure Authorization header format is correct

### Port already in use
- Kill existing process: `lsof -i :5000` (Linux/Mac) or `netstat -ano` (Windows)
- Change PORT in .env

---

## 📚 API Response Format

All API responses follow this format:

### Success
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { /* response data */ }
}
```

### Error
```json
{
  "success": false,
  "error": "Error message describing what went wrong"
}
```

### Paginated Response
```json
{
  "success": true,
  "data": [ /* array of items */ ],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "total": 150,
    "pages": 3
  }
}
```

---

## 🤝 Contributing

1. Create a feature branch
2. Make your changes
3. Test thoroughly
4. Submit a pull request

---

## 📄 License

MIT License - Feel free to use this project for personal or commercial purposes.

---

## 📞 Support

For issues and questions, please create an issue in the repository.

---

## 🎯 Future Enhancements

- [ ] Multi-store support
- [ ] Advanced analytics with AI predictions
- [ ] Mobile app (React Native)
- [ ] Barcode scanning
- [ ] Email/SMS notifications
- [ ] Multi-currency support
- [ ] Accounting integration
- [ ] Loyalty program
- [ ] Inventory forecasting
- [ ] Two-factor authentication

---

**Built with ❤️ for efficient grocery management**

---

## Scope & Production Considerations

**Deployment model: single-location, single-process, single-instance.**

This system is intentionally scoped as a single-location store application. It uses SQLite (better-sqlite3), which is:
- synchronous and single-file,
- ideal for one terminal/one shop with modest concurrency,
- not designed for multi-node or multi-location deployments.

This is a deliberate scope decision, not a defect. Before deploying to multiple
locations or multiple concurrent write processes, migrate the persistence layer
to a client-server database (PostgreSQL recommended). The migration surface is
confined to `server/src/config/database.js` and the SQL in `server/src/models/`.

**Schema changes** are managed through numbered, idempotent migrations in
`server/migrations/` (run via `npm run migrate`, preview via
`npm run migrate:dry-run`). Do not hand-edit `database.db`; add a migration.

**CI/CD:** a GitHub Actions pipeline (`.github/workflows/ci.yml`) runs the test
suite, the production build, and `npm audit --audit-level=high` on every change.

**Known accepted risks (tracked):**
- Rate limits are per-process (in-memory); a horizontally scaled deploy needs a
  shared limiter (e.g. Redis) — but horizontal scaling is out of scope above.
- `react-router` v6 carries two moderate advisories; the only fix is a breaking
  major bump to v7, deferred to avoid destabilizing the app.
