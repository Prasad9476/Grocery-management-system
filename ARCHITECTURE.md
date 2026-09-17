# System Architecture & Workflow

## Complete System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    GROCERY MANAGEMENT SYSTEM                     │
└─────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────┐   ┌─────────────────────────┐
│       FRONTEND (React + Vite)     │   │  BACKEND (Node + Express)│
│       http://localhost:3000       │   │  http://localhost:5000  │
├──────────────────────────────────┤   ├─────────────────────────┤
│ Pages:                            │   │ 45+ API Endpoints       │
│ - Login                           │   │ - Users                 │
│ - Dashboard                       │   │ - Products              │
│ - Products                        │   │ - Categories            │
│ - Categories                      │   │ - Suppliers             │
│ - Suppliers                       │   │ - Purchases             │
│ - Purchases                       │   │ - Sales                 │
│ - Sales/Billing                   │   │ - Reports               │
│ - Reports                         │   │                         │
├──────────────────────────────────┤   ├─────────────────────────┤
│ Components:                       │   │ Architecture:           │
│ - Forms                           │   │ - Controllers           │
│ - DataTable                       │   │ - Models                │
│ - Modal                           │   │ - Routes                │
│ - Charts                          │   │ - Middleware            │
│ - Navbar/Sidebar                  │   │ - Utils                 │
└──────────────────────────────────┘   └─────────────────────────┘
           │                                       │
           │            JWT Token                 │
           │            (in header)                │
           └──────────────────────────────────────┘
                        │
                        │
        ┌───────────────┴────────────────┐
        │                                │
        │    SQLite Database             │
        │    (/database.db)              │
        │                                │
        ├──────────────────────────────┤
        │ Tables:                       │
        │ ├─ users                      │
        │ ├─ categories                 │
        │ ├─ suppliers                  │
        │ ├─ products                   │
        │ ├─ purchases                  │
        │ ├─ purchase_items             │
        │ ├─ sales                      │
        │ └─ sale_items                 │
        │                                │
        │ Indexes on:                   │
        │ ├─ product barcode (unique)   │
        │ ├─ product name               │
        │ ├─ category name (unique)     │
        │ ├─ supplier name (unique)     │
        │ ├─ expiry_date                │
        │ ├─ sale_date                  │
        │ └─ purchase_date              │
        └────────────────────────────────┘
```

---

## Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    USER AUTHENTICATION                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. Login Form (frontend)                                        │
│       ↓                                                          │
│  2. POST /api/users/login (backend)                              │
│       ↓                                                          │
│  3. Verify credentials (bcrypt)                                  │
│       ↓                                                          │
│  4. Generate JWT token                                           │
│       ↓                                                          │
│  5. Store token in localStorage (frontend)                       │
│       ↓                                                          │
│  6. Attach token to all future requests                          │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    PRODUCT MANAGEMENT FLOW                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. Create Category (Admin only)                                 │
│  2. Create Supplier (Admin only)                                 │
│  3. Create Product                                               │
│       - Link to Category                                         │
│       - Link to Supplier                                         │
│       - Set initial quantity: 0                                  │
│       ↓                                                          │
│  4. View Products (with filters)                                 │
│  5. Update Product details                                       │
│  6. Delete Product (Admin only)                                  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    STOCK MOVEMENT FLOW                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  PURCHASE (Stock-In):                                            │
│  ┌────────────────────────────────────────┐                     │
│  │ 1. Create Purchase                     │                     │
│  │    - Select Supplier                   │                     │
│  │    - Add Products & Quantities         │                     │
│  │    - Auto-calculate total              │                     │
│  │       ↓                                │                     │
│  │ 2. Create PurchaseItems                │                     │
│  │    - Link each product                 │                     │
│  │       ↓                                │                     │
│  │ 3. Update Product Quantity             │                     │
│  │    (quantity_in_stock += purchased)    │                     │
│  │       ↓                                │                     │
│  │ 4. Generate Purchase Number            │                     │
│  └────────────────────────────────────────┘                     │
│                                                                  │
│  SALE (Stock-Out):                                               │
│  ┌────────────────────────────────────────┐                     │
│  │ 1. Create Sale                         │                     │
│  │    - Validate stock availability       │                     │
│  │    - Add Products & Quantities         │                     │
│  │    - Auto-calculate: subtotal, tax     │                     │
│  │       ↓                                │                     │
│  │ 2. Create SaleItems                    │                     │
│  │    - Link each product                 │                     │
│  │       ↓                                │                     │
│  │ 3. Decrease Product Quantity           │                     │
│  │    (quantity_in_stock -= sold)         │                     │
│  │       ↓                                │                     │
│  │ 4. Generate Invoice Number             │                     │
│  │       ↓                                │                     │
│  │ 5. Calculate Final Total               │                     │
│  │    (subtotal + tax - discount)         │                     │
│  └────────────────────────────────────────┘                     │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    REPORTING FLOW                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Dashboard Summary:                                              │
│  ├─ Total Sales (last 30 days)                                  │
│  ├─ Total Purchases                                             │
│  ├─ Inventory Value                                             │
│  └─ Alert Count (low stock, expired)                            │
│       ↓                                                          │
│  Sales Reports:                                                  │
│  ├─ Daily breakdown                                             │
│  ├─ Weekly breakdown                                            │
│  └─ Monthly breakdown                                           │
│       ↓                                                          │
│  Inventory Reports:                                              │
│  ├─ Stock value by category                                     │
│  ├─ Low stock products                                          │
│  ├─ Expiry alerts                                               │
│  └─ Expired products                                            │
│       ↓                                                          │
│  Performance Reports:                                            │
│  ├─ Supplier performance                                        │
│  ├─ Top-selling products                                        │
│  ├─ User sales comparison                                       │
│  └─ Category sales breakdown                                    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Request Flow Example: Create a Sale

```
Frontend                    Network                    Backend
═══════════════════════════════════════════════════════════════

User fills form
      │
      ├─ Product ID
      ├─ Quantity
      ├─ Unit Price
      └─ Payment Method
      │
Click Submit Button
      │
      ├─────────────────────────────────────────────>  POST /api/sales
                                                       Headers: JWT Token
                                                       Body: items, tax, discount
                                                       │
                                                       1. Verify JWT Token
                                                       │
                                                       2. Validate inputs
                                                       │
                                                       3. Check stock
                                                          for each product
                                                       │
                                                       4. Calculate totals:
                                                          subtotal = qty × price
                                                          tax = subtotal × rate
                                                          final = subtotal + tax - discount
                                                       │
                                                       5. Create Sale
                                                          (record in DB)
                                                       │
                                                       6. Create SaleItems
                                                          (record items)
                                                       │
                                                       7. Update Product
                                                          Quantities
                                                       │
                                                       8. Generate
                                                          Invoice Number
      │
      <───────────────────────────────────────────────  Response:
                                                       {
                                                         success: true,
                                                         data: {
                                                           id: "sale-001",
                                                           invoice_number: "INV-...",
                                                           items: [...],
                                                           total_amount: 5900,
                                                           sale_date: "2024-06-24"
                                                         }
                                                       }
      │
Display Success
Message + Invoice
      │
Optional: Print
Invoice
```

---

## Database Relationships Diagram

```
                    ┌─────────────────┐
                    │     USERS       │
                    ├─────────────────┤
                    │ id (PK)         │
                    │ username (UNIQUE)
                    │ email (UNIQUE)  │
                    │ password        │
                    │ role            │
                    └────────┬────────┘
                             │
           ┌─────────────────┼─────────────────┐
           │                 │                 │
      (1-N) │                 │                 │ (1-N)
           ↓                 ↓                 ↓
    ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
    │  PURCHASES   │  │    SALES     │  │    (Other    │
    │ created_by   │  │ created_by   │  │   relations) │
    └──────────────┘  └──────────────┘  └──────────────┘


    ┌─────────────────┐
    │   CATEGORIES    │
    ├─────────────────┤
    │ id (PK)         │
    │ name (UNIQUE)   │
    │ description     │
    └────────┬────────┘
             │
         (1-N)
             │
             ↓
    ┌─────────────────────────────────────┐
    │       PRODUCTS                      │
    ├─────────────────────────────────────┤
    │ id (PK)                             │
    │ name                                │
    │ barcode (UNIQUE)                    │
    │ category_id (FK) ◄───────────┐      │
    │ supplier_id (FK) ◄────────┐  │      │
    │ price, cost_price         │  │      │
    │ quantity_in_stock         │  │      │
    │ expiry_date               │  │      │
    │ low_stock_threshold       │  │      │
    └────────┬────────┬─────────┼──┼──────┘
             │        │         │  │
         (1-N)    (1-N)         │  │
             │        │         │  │
             ↓        ↓         │  │
    ┌──────────────┐  │        │  │
    │ SALE_ITEMS   │  │        │  │
    │ sale_id(FK)  │  │        │  │
    │ product_id   │  │        │  │
    │ quantity     │  │        │  │
    │ unit_price   │  │        │  │
    └──────────────┘  │        │  │
                      │        │  │
                      ↓        │  │
         ┌──────────────────┐  │  │
         │ PURCHASE_ITEMS   │  │  │
         │ purchase_id(FK)  │  │  │
         │ product_id   ◄───┼──┤  │
         │ quantity     ◄───┼──┘  │
         │ unit_price       │     │
         └──────────────────┘     │
                                  │
    ┌───────────────────┐         │
    │   SUPPLIERS       │         │
    ├───────────────────┤         │
    │ id (PK)           │         │
    │ name (UNIQUE)     │◄────────┘
    │ contact_person    │
    │ phone             │
    │ email             │
    │ address           │
    └───────────────────┘
         ↑
         │ (1-N)
         │
    ┌──────────────┐
    │  PURCHASES   │
    │ supplier_id  │
    │ purchase_#   │
    │ total_amount │
    │ purchase_date│
    │ status       │
    └──────────────┘
         │
         │ (1-N)
         │
         └──→ PURCHASE_ITEMS
```

---

## API Request/Response Pattern

```
Every API Response follows this pattern:

SUCCESS (200/201):
{
  "success": true,
  "message": "Operation successful",
  "data": { /* actual data */ },
  "pagination": { /* if applicable */ }
}

ERROR (400/401/403/404/500):
{
  "success": false,
  "error": "Error message"
}

PAGINATED:
{
  "success": true,
  "data": [ /* array */ ],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "total": 150,
    "pages": 3
  }
}
```

---

## Security Model

```
┌──────────────────────────────────────────────┐
│          AUTHENTICATION & AUTHORIZATION      │
├──────────────────────────────────────────────┤
│                                              │
│  1. Login                                    │
│     └─ Verify email & password              │
│        └─ Compare with bcrypt hash          │
│                                              │
│  2. Generate JWT Token                       │
│     ├─ Payload: { userId, role }            │
│     ├─ Secret: JWT_SECRET                   │
│     └─ Expiry: 7 days                       │
│                                              │
│  3. Client stores token                      │
│     └─ localStorage['token']                │
│                                              │
│  4. Attach to all requests                   │
│     └─ Authorization: Bearer <token>        │
│                                              │
│  5. Server verifies token                    │
│     ├─ Check signature                      │
│     ├─ Check expiry                         │
│     ├─ Extract userId & role                │
│     └─ Attach to req.user                   │
│                                              │
│  6. Authorization checks                     │
│     ├─ Is user authenticated?               │
│     └─ Does user have required role?        │
│                                              │
│  7. Endpoint authorization                   │
│     ├─ Public: /login, /register            │
│     ├─ Authenticated: Most endpoints        │
│     └─ Admin only: Delete, User mgmt        │
│                                              │
└──────────────────────────────────────────────┘
```

---

## Deployment Architecture (Example)

```
┌──────────────────────────────────────────────────────────────┐
│                    PRODUCTION SETUP                           │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  Internet Users                                               │
│         │                                                    │
│         ↓                                                    │
│  ┌─────────────────────────────────────┐                    │
│  │  Nginx / Apache (Reverse Proxy)     │                    │
│  │  Port: 80 / 443 (HTTP/HTTPS)        │                    │
│  └──────┬──────────────────────┬───────┘                    │
│         │                      │                            │
│         ↓ (Port 3000)          ↓ (Port 5000)              │
│  ┌──────────────────┐   ┌──────────────────┐              │
│  │  Frontend App    │   │  Backend API     │              │
│  │  React/Vite     │   │  Node/Express    │              │
│  │  (Static files) │   │  (API server)    │              │
│  └──────────────────┘   └────────┬─────────┘              │
│                                  │                        │
│                    ┌─────────────┴──────────────┐          │
│                    │                            │          │
│                    ↓                            ↓          │
│           ┌──────────────────┐        ┌──────────────────┐
│           │ SQLite Database  │        │ Backup Database  │
│           │ Primary (Read/W) │        │ Secondary (Read) │
│           └──────────────────┘        └──────────────────┘
│                    │                            │
│                    └────────────┬───────────────┘
│                                 │
│                         ┌───────▼────────┐
│                         │  Backup Cron   │
│                         │  Daily @ 2 AM  │
│                         └────────────────┘
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

---

## Development Workflow

```
1. Backend Development
   ├─ Start server: npm run dev
   ├─ Hot reload enabled
   ├─ Logs in terminal
   └─ API available at :5000

2. Frontend Development
   ├─ Start app: npm run dev
   ├─ HMR (hot reload)
   ├─ Browser auto-refresh
   └─ UI available at :3000

3. Testing
   ├─ cURL / Postman for API
   ├─ Browser DevTools for frontend
   ├─ Console logs for debugging
   └─ Database inspection: sqlite3 database.db

4. Debugging
   ├─ Backend: Check terminal logs
   ├─ Frontend: Check browser console
   ├─ Network: Check DevTools Network tab
   └─ Database: Query directly with sqlite3

5. Production Build
   ├─ Frontend: npm run build → dist/
   ├─ Backend: npm start (after npm install)
   └─ Serve from static web server
```

---

**Complete System Architecture Ready! 🎉**

---

## Production Scope (read before deploying)

See README: this application is scoped as a **single-location, single-process
store** (SQLite). Multi-location deployment requires migrating off SQLite to
PostgreSQL. All schema changes go through `server/migrations/` (idempotent,
numbered, dry-runnable) — never hand-edit the database file.
