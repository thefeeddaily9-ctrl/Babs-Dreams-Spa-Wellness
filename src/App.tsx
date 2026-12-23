import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import {
  BarChart3,
  Briefcase,
  Calendar,
  CreditCard,
  FileText,
  LayoutDashboard,
  Layers,
  ListChecks,
  PlusCircle,
  Receipt,
  RefreshCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { AuraProvider } from '@/src/app/providers/AuraProvider';
import { CartProvider } from '@/src/app/providers/CartProvider';
import { CustomerIdentityProvider } from '@/src/hooks/useCustomerIdentity';
import { PublicLayout } from '@/src/app/layouts/PublicLayout';
import { CustomerIslandLayout } from '@/src/app/layouts/CustomerIslandLayout';
import { PortalLayout, type PortalNavItem } from '@/src/app/layouts/PortalLayout';
import { ToastContainer } from '@/src/components/common/UiPrimitives';
import { DevPreviewSwitcher } from '@/src/components/navigation/DevPreviewSwitcher';
import { FirebaseErrorBoundary } from '@/src/components/auth/FirebaseErrorBoundary';
import { useAuth } from '@/src/hooks/useAuth';

import { HomePage } from '@/src/features/website/HomePage';
import { ServicesPage } from '@/src/features/website/ServicesPage';
import { ServiceDetailPage } from '@/src/features/website/ServiceDetailPage';
import { AboutPage, ContactPage, LoginPage, WellnessPage } from '@/src/features/website/EditorialPages';
import { BookingPage, BookingSuccessPage } from '@/src/features/website/BookingPage';

import {
  CustomerBookingDetailPage,
  CustomerBookingsPage,
  CustomerDashboard,
  CustomerPaymentsPage,
  CustomerProfilePage,
} from '@/src/features/customer/CustomerPages';

import {
  ReceptionBookingsPage,
  ReceptionCalendarPage,
  ReceptionCustomersPage,
  ReceptionNewBookingPage,
  ReceptionOverview,
  ReceptionPaymentsPage,
  ReceptionWalkInsPage,
} from '@/src/features/receptionist/ReceptionPages';

import {
  OperatorAppointmentDetailPage,
  OperatorAppointmentsPage,
  OperatorMyDayPage,
  OperatorProfilePage,
  OperatorSchedulePage,
} from '@/src/features/operator/OperatorPages';

import {
  AdminAnalyticsPage,
  AdminBookingsPage,
  AdminCalendarPage,
  AdminCustomersPage,
  AdminOverviewPage,
  AdminReportsPage,
} from '@/src/features/admin/AdminOverviewAndAnalytics';

import {
  AdminAuditLogsPage,
  AdminPaymentsPage,
  AdminRefundsPage,
  AdminResourcesPage,
  AdminServicesPage,
  AdminSettingsPage,
  AdminStaffPage,
} from '@/src/features/admin/AdminOperationsAndCms';
import {
  ProductDetailPage,
  ShopCatalogPage,
} from '@/src/features/shop/ShopStorefrontPages';
import {
  CartPage,
  CheckoutPage,
  OrdersHistoryPage,
} from '@/src/features/shop/ShopCheckoutAndOrdersPages';
import { AdminShopManagementPage } from '@/src/features/admin/AdminShopManagementPage';
import {
  AdminOrderDetailPage,
  AdminOrdersPage,
} from '@/src/features/admin/AdminInventoryAndOrders';

const RECEPTION_NAV: PortalNavItem[] = [
  { to: '/reception', labelKey: 'navigation.overview', icon: LayoutDashboard, end: true },
  { to: '/reception/calendar', labelKey: 'navigation.calendar', icon: Calendar },
  { to: '/reception/bookings', labelKey: 'navigation.bookings', icon: ListChecks },
  { to: '/reception/bookings/new', labelKey: 'navigation.newBooking', icon: PlusCircle },
  { to: '/reception/walk-ins', labelKey: 'navigation.walkIns', icon: UserPlus },
  { to: '/reception/customers', labelKey: 'navigation.customers', icon: Users },
  { to: '/reception/payments', labelKey: 'navigation.payments', icon: Receipt },
];

const OPERATOR_NAV: PortalNavItem[] = [
  { to: '/staff', labelKey: 'navigation.myDay', icon: Briefcase, end: true },
  { to: '/staff/appointments', labelKey: 'navigation.myAppointments', icon: ListChecks },
  { to: '/staff/calendar', labelKey: 'navigation.mySchedule', icon: Calendar },
  { to: '/staff/customers', labelKey: 'navigation.profile', icon: User },
];

const ADMIN_NAV: PortalNavItem[] = [
  { to: '/admin', labelKey: 'navigation.overview', icon: LayoutDashboard, end: true, superAdminOnly: true },
  { to: '/admin/analytics', labelKey: 'navigation.analytics', icon: BarChart3, superAdminOnly: true, anyPermission: ['access_reports', 'view_financials'] },
  { to: '/admin/bookings', labelKey: 'navigation.bookings', icon: ListChecks, anyPermission: ['edit_bookings', 'create_bookings'] },
  { to: '/admin/calendar', labelKey: 'navigation.calendar', icon: Calendar, anyPermission: ['edit_bookings', 'manage_schedules'] },
  { to: '/admin/customers', labelKey: 'navigation.customers', icon: Users, anyPermission: ['read_customers'] },
  { to: '/admin/services', labelKey: 'navigation.services', icon: Sparkles, anyPermission: ['manage_services'] },
  {
    to: '/admin/shop',
    labelKey: 'navigation.shopManagement',
    icon: ShoppingBag,
    anyPermission: ['manage_products', 'manage_categories', 'manage_inventory', 'manage_shop_settings'],
  },
  { to: '/admin/orders', labelKey: 'navigation.orders', icon: Store, anyPermission: ['view_orders', 'manage_orders'] },
  { to: '/admin/resources', labelKey: 'navigation.resources', icon: Layers, anyPermission: ['manage_resources'] },
  { to: '/admin/staff', labelKey: 'navigation.staff', icon: ShieldCheck, anyPermission: ['manage_staff'] },
  { to: '/admin/payments', labelKey: 'navigation.payments', icon: CreditCard, anyPermission: ['view_financials'] },
  { to: '/admin/refunds', labelKey: 'navigation.refunds', icon: RefreshCcw, anyPermission: ['manage_refunds'] },
  { to: '/admin/reports', labelKey: 'navigation.reports', icon: FileText, anyPermission: ['access_reports', 'view_shop_reports'] },
  { to: '/admin/audit-logs', labelKey: 'navigation.auditLogs', icon: ScrollText, anyPermission: ['view_audit_logs'] },
  { to: '/admin/settings', labelKey: 'navigation.settings', icon: Settings, anyPermission: ['manage_settings'] },
];

const SuperAdminOnlyRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isAuthenticated, effectiveRole } = useAuth();
  if (isAuthenticated && effectiveRole && effectiveRole !== 'SUPER_ADMIN') {
    return <Navigate to="/admin/bookings" replace />;
  }
  return children;
};

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = React.useState(false);

  React.useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <FirebaseErrorBoundary>
        <AuraProvider>
          <CustomerIdentityProvider>
            <CartProvider>
              <BrowserRouter>
                <Routes>
                  {/* A. Public Luxury Website & Shop Boutique */}
                  <Route element={<PublicLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/services" element={<ServicesPage />} />
                    <Route path="/services/:serviceId" element={<ServiceDetailPage />} />
                    <Route path="/shop" element={<ShopCatalogPage />} />
                    <Route path="/shop/:productId" element={<ProductDetailPage />} />
                    <Route path="/cart" element={<CartPage />} />
                    <Route path="/checkout" element={<CheckoutPage />} />
                    <Route path="/orders" element={<OrdersHistoryPage />} />
                    <Route path="/wellness" element={<WellnessPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/book" element={<BookingPage />} />
                    <Route path="/booking/success" element={<BookingSuccessPage />} />
                    <Route path="/login" element={<LoginPage />} />
                  </Route>

                {/* B. Customer Portal — Premium Morphic Glass Floating Island Navigation */}
                <Route path="/account" element={<CustomerIslandLayout />}>
                  <Route index element={<CustomerDashboard />} />
                  <Route path="bookings" element={<CustomerBookingsPage />} />
                  <Route path="bookings/:bookingId" element={<CustomerBookingDetailPage />} />
                  <Route path="payments" element={<CustomerPaymentsPage />} />
                  <Route path="profile" element={<CustomerProfilePage />} />
                </Route>

                {/* C. Service Operator Dashboard (Mobile-First) */}
                <Route
                  path="/staff"
                  element={
                    <PortalLayout
                      areaTitleKey="operator.title"
                      areaSubtitleKey="operator.subtitle"
                      userName="Sample Operator A"
                      userRoleLabel="Service Operator"
                      navItems={OPERATOR_NAV}
                      mobileBottomNav
                    />
                  }
                >
                  <Route index element={<OperatorMyDayPage />} />
                  <Route path="calendar" element={<OperatorSchedulePage />} />
                  <Route path="appointments" element={<OperatorAppointmentsPage />} />
                  <Route path="appointments/:bookingId" element={<OperatorAppointmentDetailPage />} />
                  <Route path="customers" element={<OperatorProfilePage />} />
                </Route>

                {/* D. Receptionist Operating Dashboard */}
                <Route
                  path="/reception"
                  element={
                    <PortalLayout
                      areaTitleKey="receptionist.title"
                      areaSubtitleKey="receptionist.subtitle"
                      userName="Reception Lead"
                      userRoleLabel="Receptionist (Sample)"
                      navItems={RECEPTION_NAV}
                    />
                  }
                >
                  <Route index element={<ReceptionOverview />} />
                  <Route path="calendar" element={<ReceptionCalendarPage />} />
                  <Route path="bookings" element={<ReceptionBookingsPage />} />
                  <Route path="bookings/new" element={<ReceptionNewBookingPage />} />
                  <Route path="walk-ins" element={<ReceptionWalkInsPage />} />
                  <Route path="customers" element={<ReceptionCustomersPage />} />
                  <Route path="payments" element={<ReceptionPaymentsPage />} />
                </Route>

                {/* E. Super Admin Management Dashboard */}
                <Route
                  path="/admin"
                  element={
                    <PortalLayout
                      areaTitleKey="admin.title"
                      areaSubtitleKey="admin.subtitle"
                      userName="Administrator"
                      userRoleLabel="Super Admin (Sample)"
                      navItems={ADMIN_NAV}
                    />
                  }
                >
                  <Route
                    index
                    element={
                      <SuperAdminOnlyRoute>
                        <AdminOverviewPage />
                      </SuperAdminOnlyRoute>
                    }
                  />
                  <Route
                    path="analytics"
                    element={
                      <SuperAdminOnlyRoute>
                        <AdminAnalyticsPage />
                      </SuperAdminOnlyRoute>
                    }
                  />
                  <Route path="bookings" element={<AdminBookingsPage />} />
                  <Route path="calendar" element={<AdminCalendarPage />} />
                  <Route path="customers" element={<AdminCustomersPage />} />
                  <Route path="services" element={<AdminServicesPage />} />
                  <Route path="shop" element={<AdminShopManagementPage />} />
                  <Route path="products" element={<Navigate to="/admin/shop" replace />} />
                  <Route path="products/new" element={<Navigate to="/admin/shop" replace />} />
                  <Route path="products/:productId" element={<Navigate to="/admin/shop" replace />} />
                  <Route path="product-categories" element={<Navigate to="/admin/shop" replace />} />
                  <Route path="inventory" element={<Navigate to="/admin/shop" replace />} />
                  <Route path="orders" element={<AdminOrdersPage />} />
                  <Route path="orders/:orderId" element={<AdminOrderDetailPage />} />
                  <Route path="shop-settings" element={<Navigate to="/admin/shop" replace />} />
                  <Route path="resources" element={<AdminResourcesPage />} />
                  <Route path="staff" element={<AdminStaffPage />} />
                  <Route path="payments" element={<AdminPaymentsPage />} />
                  <Route path="refunds" element={<AdminRefundsPage />} />
                  <Route path="reports" element={<AdminReportsPage />} />
                  <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                  <Route path="website" element={<Navigate to="/admin/bookings" replace />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>

              <DevPreviewSwitcher />
              <ToastContainer />
            </BrowserRouter>
            </CartProvider>
          </CustomerIdentityProvider>
        </AuraProvider>
      </FirebaseErrorBoundary>
    </MotionConfig>
  );
}
