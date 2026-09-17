# Quick Reference Guide - Grocery Management System

## 🚀 Getting Started (First Time)

### Step 1: Backend Setup
```bash
cd server
npm install
npm run seed
npm run dev
```
✅ Backend running on http://localhost:5000

### Step 2: Frontend Setup (New Terminal)
```bash
cd client
npm install
npm run dev
```
✅ Frontend running on http://localhost:3000

### Step 3: Login
Open http://localhost:3000 and login with:
- **Email:** admin@grocery.com
- **Password:** Admin@123

---

## 📚 Complete API Reference

### Authentication Endpoints
```
POST   /api/users/register        Register new user
POST   /api/users/login           Login (returns JWT token)
GET    /api/users/profile         Get current user profile
GET    /api/users                 List all users (admin only)
DELETE /api/users/:id             Delete user (admin only)
```

### Product Management
```
GET    /api/products                    List products (filterable)
POST   /api/products                    Create product
GET    /api/products/:id                Get single product
GET    /api/products/barcode/:barcode   Get by barcode
PUT    /api/products/:id                Update product
DELETE /api/products/:id                Delete product (admin only)
PATCH  /api/products/:id/stock          Update stock quantity
GET    /api/products/low-stock          Get low stock products
GET    /api/products/expiry-alerts      Get expiry alerts
```

### Category Management
```
GET    /api/categories              List categories
POST   /api/categories              Create category (admin)
GET    /api/categories/:id          Get category
PUT    /api/categories/:id          Update category (admin)
DELETE /api/categories/:id          Delete category (admin)
```

### Supplier Management
```
GET    /api/suppliers               List suppliers
POST   /api/suppliers               Create supplier (admin)
GET    /api/suppliers/:id           Get supplier
PUT    /api/suppliers/:id           Update supplier (admin)
DELETE /api/suppliers/:id           Delete supplier (admin)
```

### Purchase/Stock-In
```
GET    /api/purchases                    List purchases
POST   /api/purchases                    Create purchase (staff/admin)
GET    /api/purchases/:id                Get purchase
GET    /api/purchases/number/:number     Get by purchase number
PUT    /api/purchases/:id                Update purchase (staff/admin)
DELETE /api/purchases/:id                Delete purchase (admin)
GET    /api/purchases/total-by-range     Get total by date range
```

### Sales/Billing (POS)
```
GET    /api/sales                        List sales
POST   /api/sales                        Create sale (staff/admin)
GET    /api/sales/:id                    Get sale details
GET    /api/sales/invoice/:number        Get by invoice number
DELETE /api/sales/:id                    Delete sale (admin)
GET    /api/sales/total-by-range         Get total by date range
GET    /api/sales/top-selling            Get top-selling products
```

### Reports & Analytics
```
GET /api/reports/dashboard/summary              Dashboard summary
GET /api/reports/sales/daily                    Daily sales
GET /api/reports/sales/weekly                   Weekly sales
GET /api/reports/sales/monthly                  Monthly sales
GET /api/reports/sales/by-category              Sales by category
GET /api/reports/sales/by-user                  Sales by staff
GET /api/reports/inventory/stock-value          Stock value
GET /api/reports/inventory/low-stock            Low stock products
GET /api/reports/inventory/expiry-alert         Expiry alerts
GET /api/reports/inventory/expired              Expired products
GET /api/reports/supplier/performance           Supplier stats
```

---

## 📊 Query Parameters

### Products List
```
GET /api/products?limit=50&offset=0&search=milk&categoryId=xxx&supplierId=xxx&lowStockOnly=true&expiredOnly=false
```

### Sales List
```
GET /api/sales?limit=50&offset=0&startDate=2024-01-01&endDate=2024-12-31&createdBy=xxx
```

### Purchases List
```
GET /api/purchases?limit=50&offset=0&supplierId=xxx&status=completed&startDate=2024-01-01&endDate=2024-12-31
```

### Categories List
```
GET /api/categories?limit=50&offset=0&withCount=true
```

### Reports Filters
```
GET /api/reports/dashboard/summary?startDate=2024-01-01&endDate=2024-12-31
GET /api/reports/sales/daily?days=30
GET /api/reports/sales/weekly?weeks=12
GET /api/reports/sales/monthly?months=12
GET /api/reports/inventory/expiry-alert?days=30
```

---

## 🔐 Authorization Header

All endpoints (except register/login) require:
```
Authorization: Bearer <jwt_token>
```

Get token from login response:
```json
{
  "data": {
    "token": "eyJhbGc..."
  }
}
```

---

## 💾 Request Body Examples

### Create Product
```json
{
  "name": "Organic Milk",
  "barcode": "123456789",
  "categoryId": "cat-001",
  "supplierId": "sup-001",
  "price": 50,
  "costPrice": 40,
  "unit": "litre",
  "quantity": 100,
  "expiryDate": "2024-12-31",
  "lowStockThreshold": 10
}
```

### Create Purchase
```json
{
  "supplierId": "sup-001",
  "items": [
    {
      "productId": "prod-001",
      "quantity": 50,
      "unitPrice": 40
    }
  ]
}
```

### Create Sale
```json
{
  "items": [
    {
      "productId": "prod-001",
      "quantity": 2,
      "unitPrice": 50
    }
  ],
  "paymentMethod": "cash",
  "taxRate": 0.18,
  "discountAmount": 0
}
```

---

## 🎯 Common Workflows

### Workflow 1: Create Product
1. Create Category → `POST /api/categories`
2. Create Supplier → `POST /api/suppliers`
3. Create Product → `POST /api/products`

### Workflow 2: Record Purchase
1. Get Supplier ID
2. Get Products to purchase
3. Create Purchase → `POST /api/purchases` (auto-updates stock)

### Workflow 3: Create Sale/Bill
1. Get Product IDs and prices
2. Create Sale → `POST /api/sales` (auto-decrements stock)
3. Get invoice number from response

### Workflow 4: View Reports
1. Dashboard → `GET /api/reports/dashboard/summary`
2. Sales → `GET /api/reports/sales/daily` or `weekly` or `monthly`
3. Inventory → `GET /api/reports/inventory/stock-value`
4. Alerts → `GET /api/reports/inventory/low-stock`

---

## 📁 Project Directory Structure

```
grocery-management-system/
├── server/
│   ├── src/
│   │   ├── config/database.js          SQLite connection
│   │   ├── config/schema.js            Table creation
│   │   ├── models/
│   │   │   ├── User.js                 User operations
│   │   │   ├── Product.js              Product CRUD
│   │   │   ├── Category.js             Category CRUD
│   │   │   ├── Supplier.js             Supplier CRUD
│   │   │   ├── Purchase.js             Purchase & items
│   │   │   ├── Sale.js                 Sales & items
│   │   │   └── Reports.js              Analytics queries
│   │   ├── controllers/                Business logic
│   │   ├── routes/                     API endpoints
│   │   ├── middleware/auth.js          JWT validation
│   │   ├── utils/
│   │   │   ├── jwt.js                  Token generation
│   │   │   ├── password.js             Password hashing
│   │   │   └── helpers.js              ID generation
│   │   ├── index.js                    Express app
│   │   └── seeders/index.js            Database seed
│   ├── .env                            Configuration
│   ├── package.json                    Dependencies
│   └── API_DOCUMENTATION.md            Detailed API docs
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   ├── Modal.jsx
│   │   │   ├── DataTable.jsx
│   │   │   ├── FormElements.jsx
│   │   │   └── ProtectedRoute.jsx
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx           Authentication
│   │   │   └── Dashboard.jsx           Stats & overview
│   │   ├── services/
│   │   │   ├── api.js                  Axios instance
│   │   │   └── index.js                All API calls
│   │   ├── context/AuthContext.jsx     Auth state
│   │   ├── utils/helpers.js            Formatting & hooks
│   │   ├── App.jsx                     Main component
│   │   └── main.jsx                    Entry point
│   ├── vite.config.js                  Build config
│   ├── tailwind.config.js              Styling config
│   ├── index.html                      HTML template
│   └── package.json                    Dependencies
│
└── README.md                           Overview
```

---

## 🧪 Testing API with cURL

### Register User
```bash
curl -X POST http://localhost:5000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "email": "test@example.com",
    "password": "password123"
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

### Get All Products (with token)
```bash
TOKEN="eyJhbGc..."
curl -X GET "http://localhost:5000/api/products?limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

### Create Category (with token)
```bash
TOKEN="eyJhbGc..."
curl -X POST http://localhost:5000/api/categories \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Dairy",
    "description": "Milk and dairy products"
  }'
```

---

## ⚠️ Error Responses

### 400 - Bad Request
```json
{
  "success": false,
  "error": "Validation failed"
}
```

### 401 - Unauthorized
```json
{
  "success": false,
  "error": "Invalid or expired token"
}
```

### 403 - Forbidden
```json
{
  "success": false,
  "error": "You do not have permission to access this resource"
}
```

### 404 - Not Found
```json
{
  "success": false,
  "error": "Product not found"
}
```

### 500 - Server Error
```json
{
  "success": false,
  "error": "Internal Server Error"
}
```

---

## 🔑 Database Indexes for Performance

Automatically created on:
- `products.barcode` (unique)
- `products.name`
- `products.category_id`
- `products.expiry_date`
- `users.email` (unique)
- `users.username` (unique)
- `categories.name` (unique)
- `suppliers.name` (unique)
- `sales.sale_date`
- `purchases.purchase_date`

---

## 📈 Scale & Performance

- Handles thousands of products
- Supports concurrent sales & purchases
- Efficient report generation with proper indexing
- Pagination prevents large dataset loads
- JWT reduces database hits for auth
- SQLite WAL mode for better concurrency

---

## 🛠️ Development Tips

### Hot Reload
- Backend: `npm run dev` (node --watch)
- Frontend: `npm run dev` (Vite HMR)

### Database Reset
```bash
# Delete database.db file and restart server
rm server/database.db
cd server
npm run dev
npm run seed
```

### Check Database
```bash
# Using sqlite3 CLI
sqlite3 database.db
.tables          # See all tables
SELECT * FROM products LIMIT 5;
.exit
```

### Debug API Calls
Open browser DevTools → Network tab to see all requests

### Logs
- Backend logs appear in terminal
- Frontend logs in browser console

---

## 📞 Quick Troubleshooting

| Issue | Solution |
|-------|----------|
| CORS error | Ensure backend on :5000, frontend on :3000 |
| Database locked | Only one server instance should run |
| Token expired | User needs to login again |
| Port in use | Kill process on port or change PORT in .env |
| Dependencies missing | Run `npm install` in respective folder |

---

**System Ready! 🎉**

Both backend and frontend are fully operational and integrated.
