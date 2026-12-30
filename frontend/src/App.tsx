import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/portal/ProtectedRoute';
import { roleHomePath } from './components/portal/PortalUI';
import { HomePage } from './pages/HomePage';
import { DiscoverPage } from './pages/DiscoverPage';
import { RestaurantPage } from './pages/RestaurantPage';
import { CartPage } from './pages/CartPage';
import { OrdersPage } from './pages/OrdersPage';
import { OffersPage } from './pages/OffersPage';
import { AccountPage } from './pages/AccountPage';
import { LegalPage } from './pages/LegalPage';
import { AdminPortal } from './pages/admin/AdminPortal';
import { RestaurantPortal } from './pages/restaurant/RestaurantPortal';
import { DeliveryPortal } from './pages/delivery/DeliveryPortal';

function DashboardRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/account" replace />;
  return <Navigate to={roleHomePath(user.role)} replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <BrowserRouter>
              <Layout>
                <Routes>
                  {/* Customer Storefront Routes */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/discover" element={<DiscoverPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/orders" element={<OrdersPage />} />
                  <Route path="/offers" element={<OffersPage />} />
                  <Route path="/account" element={<AccountPage />} />
                  <Route path="/legal" element={<LegalPage />} />

                  {/* Restaurant Owner Portal (static routes declared before /restaurant/:slug) */}
                  {['', 'portal', 'dashboard', 'orders', 'menu', 'availability', 'profile', 'finance', 'reviews'].map(
                    (seg) => (
                      <Route
                        key={`rp-${seg || 'root'}`}
                        path={seg ? `/restaurant/${seg}` : '/restaurant'}
                        element={
                          <ProtectedRoute roles={['RESTAURANT_OWNER', 'SUPER_ADMIN']}>
                            <RestaurantPortal />
                          </ProtectedRoute>
                        }
                      />
                    )
                  )}

                  {/* Customer Restaurant Detail Route (preserved!) */}
                  <Route path="/restaurant/:slug" element={<RestaurantPage />} />

                  {/* Super Admin & Support Portal */}
                  <Route
                    path="/admin/*"
                    element={
                      <ProtectedRoute roles={['SUPER_ADMIN', 'SUPPORT']}>
                        <AdminPortal />
                      </ProtectedRoute>
                    }
                  />

                  {/* Delivery Partner Portal */}
                  <Route
                    path="/delivery/*"
                    element={
                      <ProtectedRoute roles={['DELIVERY_PARTNER', 'SUPER_ADMIN']}>
                        <DeliveryPortal />
                      </ProtectedRoute>
                    }
                  />

                  {/* Legacy /dashboard smart role redirect */}
                  <Route path="/dashboard" element={<DashboardRedirect />} />
                </Routes>
              </Layout>
            </BrowserRouter>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
