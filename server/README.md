# Grocery Management System - Backend

## Setup Instructions

### 1. Install Dependencies
```bash
cd server
npm install
```

### 2. Environment Configuration
Copy `.env.example` to `.env` and update with your values:
```bash
cp .env.example .env
```

### 3. Initialize Database
The database is automatically initialized when the server starts. To seed admin user:
```bash
npm run seed
```

### 4. Start Development Server
```bash
npm run dev
```

Server will run on `http://localhost:5000`

## API Documentation

### Authentication Endpoints

#### Register
- **POST** `/api/users/register`
- **Body:**
  ```json
  {
    "username": "john_doe",
    "email": "john@example.com",
    "password": "securepassword",
    "role": "staff"
  }
  ```

#### Login
- **POST** `/api/users/login`
- **Body:**
  ```json
  {
    "email": "john@example.com",
    "password": "securepassword"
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
      "token": "jwt-token-here"
    }
  }
  ```

### Product Endpoints

All endpoints require JWT token in Authorization header:
```
Authorization: Bearer <jwt-token>
```

#### Get All Products
- **GET** `/api/products`
- **Query Parameters:**
  - `limit` (default: 50)
  - `offset` (default: 0)
  - `search` - search by name or barcode
  - `categoryId` - filter by category
  - `supplierId` - filter by supplier
  - `lowStockOnly` - true/false
  - `expiredOnly` - true/false

#### Get Single Product
- **GET** `/api/products/:id`

#### Get Product by Barcode
- **GET** `/api/products/barcode/:barcode`

#### Create Product
- **POST** `/api/products`
- **Required:** name, categoryId, supplierId, price, costPrice, unit
- **Body:**
  ```json
  {
    "name": "Milk",
    "barcode": "123456789",
    "categoryId": "category-id",
    "supplierId": "supplier-id",
    "price": 50,
    "costPrice": 40,
    "unit": "litre",
    "quantity": 100,
    "expiryDate": "2024-12-31",
    "lowStockThreshold": 10
  }
  ```

#### Update Product
- **PUT** `/api/products/:id`

#### Delete Product
- **DELETE** `/api/products/:id` (admin only)

#### Get Low Stock Products
- **GET** `/api/products/low-stock`

#### Get Expiry Alerts
- **GET** `/api/products/expiry-alerts`
- **Query Parameters:**
  - `days` - threshold in days (default: 30)

#### Update Stock
- **PATCH** `/api/products/:id/stock`
- **Body:**
  ```json
  {
    "quantity": 150
  }
  ```

### User Management Endpoints

#### Get Profile
- **GET** `/api/users/profile` (authenticated)

#### Get All Users
- **GET** `/api/users` (admin only)

#### Delete User
- **DELETE** `/api/users/:id` (admin only)

## Project Structure

```
server/
├── src/
│   ├── config/
│   │   ├── database.js       # SQLite connection
│   │   └── schema.js         # Database initialization
│   ├── controllers/
│   │   ├── userController.js
│   │   └── productController.js
│   ├── middleware/
│   │   ├── auth.js           # JWT authentication
│   │   └── errorHandler.js   # Error handling
│   ├── models/
│   │   ├── User.js
│   │   └── Product.js
│   ├── routes/
│   │   ├── userRoutes.js
│   │   └── productRoutes.js
│   ├── utils/
│   │   ├── jwt.js            # JWT utilities
│   │   ├── password.js       # Password hashing
│   │   └── helpers.js        # Helper functions
│   ├── seeders/
│   │   └── index.js          # Database seeding
│   └── index.js              # Express app entry point
├── tests/
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Database Schema

See the ER diagram proposal in the main README for complete schema details.

### Key Tables:
- **users** - User accounts with roles
- **categories** - Product categories
- **suppliers** - Supplier information
- **products** - Product inventory
- **purchases** - Stock purchase records
- **purchase_items** - Items in purchases
- **sales** - Sales/billing records
- **sale_items** - Items in sales

## Testing

Run tests with:
```bash
npm test
```

## Common Issues

### Database locked error
If you get a "database is locked" error, ensure:
1. No other instances of the app are running
2. Database files have proper permissions
3. Restart the server

## Next Steps

- Implement Category CRUD module
- Implement Supplier CRUD module
- Implement Purchase/Stock-in module
- Implement Sales/Billing module
- Implement Reports module
