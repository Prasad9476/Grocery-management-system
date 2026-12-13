import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { PermissionProvider } from './context/PermissionContext';
import { OfflineProvider } from './context/OfflineContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { Dashboard } from './pages/Dashboard';
import { POSPage } from './pages/POSPage';
import { ProductsPage } from './pages/ProductsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { SalesPage } from './pages/SalesPage';
import { ReportsPage } from './pages/ReportsPage';
import { UsersPage } from './pages/UsersPage';
import { StoresPage } from './pages/StoresPage';
import { StockAdjustmentsPage } from './pages/StockAdjustmentsPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { RolesPage } from './pages/RolesPage';
import { TransfersPage } from './pages/TransfersPage';
import { POSuggestionsPage } from './pages/POSuggestionsPage';
import { WhatsAppSettingsPage } from './pages/WhatsAppSettingsPage';
import { AISearchPage } from './pages/AISearchPage';
import { AnomaliesPage } from './pages/AnomaliesPage';
import './index.css';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PermissionProvider>
        <OfflineProvider>
        <RealtimeProvider>
          <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/pos" element={<ProtectedRoute requiredPermission="sales:create"><POSPage /></ProtectedRoute>} />
          <Route path="/products" element={<ProtectedRoute requiredPermission="products:read"><ProductsPage /></ProtectedRoute>} />
          <Route path="/categories" element={<ProtectedRoute requiredPermission="categories:read"><CategoriesPage /></ProtectedRoute>} />
          <Route path="/sales" element={<ProtectedRoute requiredPermission="sales:read"><SalesPage /></ProtectedRoute>} />
          
          <Route path="/suppliers" element={<ProtectedRoute requiredPermission="suppliers:read"><SuppliersPage /></ProtectedRoute>} />
          <Route path="/purchases" element={<ProtectedRoute requiredPermission="purchases:read"><PurchasesPage /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute requiredPermission="reports:read"><ReportsPage /></ProtectedRoute>} />
          <Route path="/anomalies" element={<ProtectedRoute requiredPermission="reports:anomalies"><AnomaliesPage /></ProtectedRoute>} />
          <Route path="/users" element={<ProtectedRoute requiredPermission="users:read"><UsersPage /></ProtectedRoute>} />
          <Route path="/stores" element={<ProtectedRoute requiredPermission="stores:read"><StoresPage /></ProtectedRoute>} />
          <Route path="/stock-adjustments" element={<ProtectedRoute requiredPermission="stock-adjustments:read"><StockAdjustmentsPage /></ProtectedRoute>} />
          <Route path="/reconciliation" element={<ProtectedRoute requiredPermission="reconciliations:read"><ReconciliationPage /></ProtectedRoute>} />
          <Route path="/roles" element={<ProtectedRoute requiredPermission="roles:read"><RolesPage /></ProtectedRoute>} />
          <Route path="/transfers" element={<ProtectedRoute requiredPermission="stores:transfer"><TransfersPage /></ProtectedRoute>} />
          <Route path="/po-suggestions" element={<ProtectedRoute requiredPermission="reports:po-suggestions"><POSuggestionsPage /></ProtectedRoute>} />
          <Route path="/whatsapp" element={<ProtectedRoute requiredPermission="whatsapp:send"><WhatsAppSettingsPage /></ProtectedRoute>} />
          <Route path="/ai" element={<ProtectedRoute requiredPermission="reports:read"><AISearchPage /></ProtectedRoute>} />
          
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          <ToastContainer
            position="bottom-right"
            autoClose={3000}
            hideProgressBar={false}
          />
        </RealtimeProvider>
        </OfflineProvider>
        </PermissionProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
