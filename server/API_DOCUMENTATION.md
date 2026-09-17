# Grocery Management System - Complete Backend API Documentation

## Base URL
```
http://localhost:5000/api
```

## Authentication
All endpoints (except `/users/register` and `/users/login`) require JWT token in Authorization header:
```
Authorization: Bearer <jwt-token>
```

---

## USER MANAGEMENT

### Register
- **POST** `/users/register`
- **Body:**
  ```json
  {
    "username": "john_doe",
    "email": "john@example.com",
    "password": "securepassword123",
    "role": "staff"
  }
  ```

### Login
- **POST** `/users/login`
- **Body:**
  ```json
  {
    "email": "john@example.com",
    "password": "securepassword123"
  }
  ```
- **Response:**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "id": "user-id",
      "username": "john_doe",
      "email": "john@example.com",
      "role": "staff",
      "token": "eyJhbGc..."
    }
  }
  ```

### Get Profile
- **GET** `/users/profile`
- **Auth:** Required

### Get All Users (Admin only)
- **GET** `/users?limit=50&offset=0`
- **Auth:** Admin required
- **Query Parameters:** `limit`, `offset`

### Delete User (Admin only)
- **DELETE** `/users/:id`
- **Auth:** Admin required

---

## PRODUCT MANAGEMENT

### Create Product
- **POST** `/products`
- **Auth:** Staff/Admin required
- **Body:**
  ```json
  {
    "name": "Milk",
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

### Get All Products
- **GET** `/products?limit=50&offset=0&search=milk&categoryId=cat-001&lowStockOnly=true&expiredOnly=false`
- **Query Parameters:** `limit`, `offset`, `search`, `categoryId`, `supplierId`, `lowStockOnly`, `expiredOnly`

### Get Product by ID
- **GET** `/products/:id`

### Get Product by Barcode
- **GET** `/products/barcode/:barcode`

### Get Low Stock Products
- **GET** `/products/low-stock?limit=50`

### Get Expiry Alerts
- **GET** `/products/expiry-alerts?days=30&limit=50`

### Update Product
- **PUT** `/products/:id`
- **Auth:** Staff/Admin required

### Delete Product
- **DELETE** `/products/:id`
- **Auth:** Admin required

### Update Stock
- **PATCH** `/products/:id/stock`
- **Auth:** Staff/Admin required
- **Body:**
  ```json
  {
    "quantity": 150
  }
  ```

---

## CATEGORY MANAGEMENT

### Create Category
- **POST** `/categories`
- **Auth:** Admin required
- **Body:**
  ```json
  {
    "name": "Dairy",
    "description": "Milk, Cheese, Yogurt products"
  }
  ```

### Get All Categories
- **GET** `/categories?limit=50&offset=0&withCount=true`
- **Query Parameters:** `limit`, `offset`, `withCount` (includes product count)

### Get Category by ID
- **GET** `/categories/:id`

### Update Category
- **PUT** `/categories/:id`
- **Auth:** Admin required

### Delete Category
- **DELETE** `/categories/:id`
- **Auth:** Admin required

---

## SUPPLIER MANAGEMENT

### Create Supplier
- **POST** `/suppliers`
- **Auth:** Admin required
- **Body:**
  ```json
  {
    "name": "Fresh Farms Ltd",
    "contactPerson": "John Smith",
    "phone": "+1234567890",
    "email": "contact@freshfarms.com",
    "address": "123 Farm Road, Green Valley"
  }
  ```

### Get All Suppliers
- **GET** `/suppliers?limit=50&offset=0&withCount=true&search=Fresh`
- **Query Parameters:** `limit`, `offset`, `withCount`, `search`

### Get Supplier by ID
- **GET** `/suppliers/:id`

### Update Supplier
- **PUT** `/suppliers/:id`
- **Auth:** Admin required

### Delete Supplier
- **DELETE** `/suppliers/:id`
- **Auth:** Admin required

---

## PURCHASE/STOCK-IN MANAGEMENT

### Create Purchase
- **POST** `/purchases`
- **Auth:** Staff/Admin required
- **Body:**
  ```json
  {
    "supplierId": "sup-001",
    "items": [
      {
        "productId": "prod-001",
        "quantity": 50,
        "unitPrice": 40
      },
      {
        "productId": "prod-002",
        "quantity": 30,
        "unitPrice": 20
      }
    ]
  }
  ```
- **Note:** Stock is automatically updated on purchase creation

### Get All Purchases
- **GET** `/purchases?limit=50&offset=0&supplierId=sup-001&status=completed&startDate=2024-01-01&endDate=2024-12-31`
- **Query Parameters:** `limit`, `offset`, `supplierId`, `status`, `startDate`, `endDate`

### Get Purchase by ID
- **GET** `/purchases/:id`

### Get Purchase by Number
- **GET** `/purchases/number/:purchaseNumber`

### Get Purchase Total by Date Range
- **GET** `/purchases/total-by-range?startDate=2024-01-01&endDate=2024-12-31`

### Update Purchase
- **PUT** `/purchases/:id`
- **Auth:** Staff/Admin required
- **Body:**
  ```json
  {
    "status": "completed"
  }
  ```

### Delete Purchase
- **DELETE** `/purchases/:id`
- **Auth:** Admin required
- **Note:** Stock changes are reversed on deletion

---

## SALES/BILLING (POS)

### Create Sale
- **POST** `/sales`
- **Auth:** Staff/Admin required
- **Body:**
  ```json
  {
    "items": [
      {
        "productId": "prod-001",
        "quantity": 2,
        "unitPrice": 50
      },
      {
        "productId": "prod-002",
        "quantity": 1,
        "unitPrice": 75
      }
    ],
    "paymentMethod": "cash",
    "taxRate": 0.18,
    "discountAmount": 0
  }
  ```
- **Note:** Stock is automatically decreased on sale creation, with validation for sufficient stock

### Get All Sales
- **GET** `/sales?limit=50&offset=0&startDate=2024-01-01&endDate=2024-12-31&createdBy=user-id`
- **Query Parameters:** `limit`, `offset`, `startDate`, `endDate`, `createdBy`

### Get Sale by ID
- **GET** `/sales/:id`
- **Returns:** Sale details with all items

### Get Sale by Invoice Number
- **GET** `/sales/invoice/:invoiceNumber`

### Get Sales Total by Date Range
- **GET** `/sales/total-by-range?startDate=2024-01-01&endDate=2024-12-31`
- **Returns:** Total, subtotal, tax, and transaction count

### Get Top Selling Products
- **GET** `/sales/top-selling?limit=10&days=30`
- **Query Parameters:** `limit` (default: 10), `days` (default: 30)

### Delete Sale
- **DELETE** `/sales/:id`
- **Auth:** Admin required
- **Note:** Stock is reversed on deletion

---

## REPORTS & ANALYTICS

### Dashboard Summary
- **GET** `/reports/dashboard/summary?startDate=2024-01-01&endDate=2024-12-31`
- **Returns:** Sales, purchases, inventory, and alerts data

### Daily Sales Report
- **GET** `/reports/sales/daily?days=30`
- **Returns:** Day-by-day sales breakdown

### Weekly Sales Report
- **GET** `/reports/sales/weekly?weeks=12`
- **Returns:** Week-by-week sales breakdown

### Monthly Sales Report
- **GET** `/reports/sales/monthly?months=12`
- **Returns:** Month-by-month sales breakdown

### Category Sales Report
- **GET** `/reports/sales/by-category?startDate=2024-01-01&endDate=2024-12-31`
- **Returns:** Sales by category

### User Sales Report
- **GET** `/reports/sales/by-user?startDate=2024-01-01&endDate=2024-12-31`
- **Returns:** Sales performance by staff member

### Stock Value Report
- **GET** `/reports/inventory/stock-value`
- **Returns:** Stock value by category with cost and selling values

### Low Stock Report
- **GET** `/reports/inventory/low-stock`
- **Returns:** Products below threshold with supplier info

### Expiry Alert Report
- **GET** `/reports/inventory/expiry-alert?days=30`
- **Returns:** Products expiring within threshold

### Expired Products Report
- **GET** `/reports/inventory/expired`
- **Returns:** Already expired products

### Supplier Performance Report
- **GET** `/reports/supplier/performance`
- **Returns:** Supplier stats with purchase history

---

## ERROR HANDLING

All error responses follow this format:
```json
{
  "success": false,
  "error": "Error message describing what went wrong"
}
```

### Common Status Codes
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `500` - Server Error

---

## VALIDATION RULES

### User
- Username: Required, unique
- Email: Valid email, unique
- Password: Minimum 6 characters
- Role: 'admin' or 'staff'

### Product
- Name: Required
- Barcode: Unique (optional)
- Category: Required
- Supplier: Required
- Price: Required, positive number
- Cost Price: Required, positive number
- Unit: Required (kg, litre, piece, etc.)

### Category
- Name: Required, unique
- Description: Optional

### Supplier
- Name: Required, unique
- Email: Valid email (optional)
- Phone: Valid phone format (optional)

### Purchase
- Supplier: Required
- Items: At least 1 item with productId, quantity, unitPrice

### Sale
- Items: At least 1 item with productId, quantity, unitPrice
- Payment Method: 'cash', 'card', or 'upi'
- Stock validation: Sufficient stock must exist

---

## PAGINATION

All list endpoints support pagination:
- **limit** - Number of items per page (default: 50)
- **offset** - Number of items to skip (default: 0)

Response includes:
```json
{
  "data": [...],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "total": 150,
    "pages": 3
  }
}
```

---

## SAMPLE WORKFLOW

1. **Register/Login** → Get JWT token
2. **Create Categories** → Create product categories
3. **Create Suppliers** → Add supplier information
4. **Create Products** → Add products with category and supplier
5. **Purchase/Stock-In** → Record stock purchases (auto-updates inventory)
6. **Create Sale** → Record customer sales (auto-decreases inventory)
7. **View Reports** → Analyze sales, inventory, and performance

---

## Testing with cURL

### Register
```bash
curl -X POST http://localhost:5000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "email": "test@example.com",
    "password": "password123",
    "role": "staff"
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

### Get Products (with auth)
```bash
curl -X GET "http://localhost:5000/api/products?limit=10" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```
