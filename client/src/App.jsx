import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, ROLE_HOME, useAuth } from './context/AuthContext';
import AdminDashboard from './pages/AdminDashboard';
import AlertsPage from './pages/AlertsPage';
import CatalogPage from './pages/CatalogPage';
import InventoryPage from './pages/InventoryPage';
import LocationsPage from './pages/LocationsPage';
import LoginPage from './pages/LoginPage';
import ManagerDashboard from './pages/ManagerDashboard';
import PurchaseOrdersPage from './pages/PurchaseOrdersPage';
import StaffDashboard from './pages/StaffDashboard';
import UsersPage from './pages/UsersPage';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen">Loading session...</div>;
  return <Navigate to={user ? ROLE_HOME[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomeRedirect />} />

          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route element={<Layout />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/users" element={<UsersPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['manager']} />}>
            <Route element={<Layout />}>
              <Route path="/manager" element={<ManagerDashboard />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['staff']} />}>
            <Route element={<Layout />}>
              <Route path="/staff" element={<StaffDashboard />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['admin', 'manager', 'staff']} />}>
            <Route element={<Layout />}>
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/catalog" element={<CatalogPage />} />
              <Route path="/locations" element={<LocationsPage />} />
              <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
              <Route path="/alerts" element={<AlertsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
