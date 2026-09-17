# Grocery Management System - Frontend

React.js + Vite + Tailwind CSS

## Setup Instructions

### 1. Install Dependencies
```bash
cd client
npm install
```

### 2. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 3. Start Development Server
```bash
npm run dev
```

Server will run on `http://localhost:3000`

## Project Structure

```
client/
├── src/
│   ├── components/       # Reusable components
│   ├── pages/           # Page components
│   ├── services/        # API service calls
│   ├── context/         # React Context (Auth)
│   ├── utils/           # Utility functions
│   ├── App.jsx          # Main app component
│   ├── main.jsx         # Entry point
│   └── index.css        # Tailwind CSS
├── index.html           # HTML template
├── vite.config.js       # Vite configuration
├── tailwind.config.js   # Tailwind configuration
└── package.json         # Dependencies
```

## Features Implemented

- ✅ Login/Register pages
- ✅ Dashboard with summary stats
- ✅ JWT authentication with context
- ✅ Protected routes
- ✅ Reusable components (Button, FormInput, Modal, DataTable)
- ✅ API service layer with interceptors
- ✅ Toast notifications
- ✅ Tailwind CSS styling
- ✅ Responsive design

## Pages to Build

- [x] Products Management
- [x] Categories Management
- [x] Suppliers Management
- [x] Purchase/Stock-in Records
- [x] Sales/Billing (POS)
- [x] Reports & Analytics
- [x] User Management (Admin)

## Build for Production

```bash
npm run build
```

Output will be in the `dist/` folder.

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
