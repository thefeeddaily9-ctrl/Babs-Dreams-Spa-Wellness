import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import {
  Building2,
  Calendar,
  Crown,
  FileText,
  Landmark,
  LayoutDashboard,
  ListChecks,
  PlusCircle,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AuraProvider } from '@/src/app/providers/AuraProvider';
import { AuthProvider, useAuth } from '@/src/hooks/useAuth';
import { PublicLayout } from '@/src/app/layouts/PublicLayout';
import { PortalLayout, type PortalNavItem } from '@/src/app/layouts/PortalLayout';
import { ToastContainer } from '@/src/components/common/UiPrimitives';
import { OfflineIndicator } from '@/src/components/common/OfflineIndicator';
import { DevPreviewSwitcher } from '@/src/components/navigation/DevPreviewSwitcher';
import { FirebaseErrorBoundary } from '@/src/components/auth/FirebaseErrorBoundary';
import { HomePage } from '@/src/features/website/HomePage';

// Route-level code splitting so public mobile visitors never download Reception, Admin, Recharts, or XLSX bundles.
const ServicesPage = lazy(() =>
  import('@/src/features/website/ServicesPage').then((m) => ({ default: m.ServicesPage }))
);
const ServiceDetailPage = lazy(() =>
  import('@/src/features/website/ServiceDetailPage').then((m) => ({ default: m.ServiceDetailPage }))
);
const WellnessPage = lazy(() =>
  import('@/src/features/website/EditorialPages').then((m) => ({ default: m.WellnessPage }))
);
const AboutPage = lazy(() =>
  import('@/src/features/website/EditorialPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('@/src/features/website/EditorialPages').then((m) => ({ default: m.ContactPage }))
);
const LoginPage = lazy(() =>
  import('@/src/features/website/EditorialPages').then((m) => ({ default: m.LoginPage }))
);
const BookingPage = lazy(() =>
  import('@/src/features/website/BookingPage').then((m) => ({ default: m.BookingPage }))
);

const ReceptionOverview = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionOverview }))
);
const ReceptionCalendarPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionCalendarPage }))
);
const ReceptionBookingsPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionBookingsPage }))
);
const ReceptionNewBookingPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionNewBookingPage }))
);
const ReceptionWalkInsPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionWalkInsPage }))
);
const ReceptionCustomersPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionCustomersPage }))
);
const ReceptionAvailabilityPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionAvailabilityPage }))
);
const ReceptionPaymentsPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionPages').then((m) => ({ default: m.ReceptionPaymentsPage }))
);
const ReceptionCheckInPage = lazy(() =>
  import('@/src/features/receptionist/ReceptionCheckInPage').then((m) => ({ default: m.ReceptionCheckInPage }))
);

const AdminOverviewPage = lazy(() =>
  import('@/src/features/admin/AdminOverviewAndAnalytics').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminAnalyticsPage = lazy(() =>
  import('@/src/features/admin/AdminOverviewAndAnalytics').then((m) => ({ default: m.AdminAnalyticsPage }))
);
const AdminReportsPage = lazy(() =>
  import('@/src/features/admin/AdminOverviewAndAnalytics').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminBookingsPage = lazy(() =>
  import('@/src/features/admin/AdminOverviewAndAnalytics').then((m) => ({ default: m.AdminBookingsPage }))
);
const AdminCalendarPage = lazy(() =>
  import('@/src/features/admin/AdminOverviewAndAnalytics').then((m) => ({ default: m.AdminCalendarPage }))
);
const AdminCustomersPage = lazy(() =>
  import('@/src/features/admin/AdminOverviewAndAnalytics').then((m) => ({ default: m.AdminCustomersPage }))
);

const AdminAuditLogsPage = lazy(() =>
  import('@/src/features/admin/AdminOperationsAndCms').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminRefundsPage = lazy(() =>
  import('@/src/features/admin/AdminOperationsAndCms').then((m) => ({ default: m.AdminRefundsPage }))
);
const AdminResourcesPage = lazy(() =>
  import('@/src/features/admin/AdminOperationsAndCms').then((m) => ({ default: m.AdminResourcesPage }))
);
const AdminServicesPage = lazy(() =>
  import('@/src/features/admin/AdminOperationsAndCms').then((m) => ({ default: m.AdminServicesPage }))
);
const AdminSettingsPage = lazy(() =>
  import('@/src/features/admin/AdminOperationsAndCms').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminStaffPage = lazy(() =>
  import('@/src/features/admin/AdminOperationsAndCms').then((m) => ({ default: m.AdminStaffPage }))
);

const AdminBusinessConfigPage = lazy(() =>
  import('@/src/features/admin/AdminBusinessConfigPages').then((m) => ({ default: m.AdminBusinessConfigPage }))
);
const AdminPaymentInstructionsPage = lazy(() =>
  import('@/src/features/admin/AdminBusinessConfigPages').then((m) => ({ default: m.AdminPaymentInstructionsPage }))
);
const AdminFinancialLedgerPage = lazy(() =>
  import('@/src/features/admin/AdminFinanceAndLedgerPages').then((m) => ({ default: m.AdminFinancialLedgerPage }))
);
const AdminVipMembershipPage = lazy(() =>
  import('@/src/features/admin/AdminVipMembershipPage').then((m) => ({ default: m.AdminVipMembershipPage }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="min-h-[45vh] flex items-center justify-center px-6 py-16">
    <div className="flex flex-col items-center gap-3 text-center">
      <div
        className="h-8 w-8 rounded-full border-2 border-[#D5AA55]/35 border-t-[#203D2A] animate-spin"
        aria-hidden="true"
      />
      <p className="text-xs font-medium tracking-wider uppercase text-[#777B73]">Loading...</p>
    </div>
  </div>
);

const RECEPTION_NAV: PortalNavItem[] = [
  { to: '/reception', labelKey: 'navigation.overview', icon: LayoutDashboard, end: true },
  { to: '/reception/calendar', labelKey: 'navigation.calendar', icon: Calendar },
  { to: '/reception/checkin', labelKey: 'navigation.checkIn', icon: UserCheck },
  { to: '/reception/payments', labelKey: 'navigation.payments', icon: Receipt },
  { to: '/reception/bookings', labelKey: 'navigation.allBookings', icon: ListChecks },
  { to: '/reception/bookings/new', labelKey: 'navigation.newBooking', icon: PlusCircle },
  { to: '/reception/walk-ins', labelKey: 'navigation.walkIns', icon: UserPlus },
  { to: '/reception/customers', labelKey: 'navigation.customers', icon: Users },
];

const ADMIN_NAV: PortalNavItem[] = [
  { to: '/admin', labelKey: 'navigation.overview', icon: LayoutDashboard, end: true, superAdminOnly: true },
  { to: '/admin/bookings', labelKey: 'navigation.bookings', icon: ListChecks, anyPermission: ['edit_bookings', 'create_bookings'] },
  { to: '/admin/calendar', labelKey: 'navigation.calendar', icon: Calendar, anyPermission: ['edit_bookings', 'manage_schedules'] },
  { to: '/admin/customers', labelKey: 'navigation.customers', icon: Users, anyPermission: ['read_customers'] },
  { to: '/admin/vip', labelKey: 'babs.navVipMembership', icon: Crown, anyPermission: ['read_customers', 'manage_settings'] },
  { to: '/admin/services', labelKey: 'navigation.services', icon: Sparkles, anyPermission: ['manage_services'] },
  { to: '/admin/ledger', labelKey: 'navigation.financialLedger', icon: Receipt, anyPermission: ['view_financials'] },
  { to: '/admin/reports', labelKey: 'navigation.reports', icon: FileText, anyPermission: ['access_reports'] },
  { to: '/admin/business', labelKey: 'babs.navBusinessContact', icon: Building2, anyPermission: ['manage_settings'] },
  { to: '/admin/payment-instructions', labelKey: 'babs.navPaymentInstructions', icon: Landmark, anyPermission: ['manage_settings', 'view_financials'] },
  { to: '/admin/staff', labelKey: 'navigation.staff', icon: ShieldCheck, anyPermission: ['manage_staff'] },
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
          <AuthProvider>
            <BrowserRouter>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  {/* A. Public Website — Bab's Dreams (no online checkout, no online shop, no customer login) */}
                  <Route element={<PublicLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/services" element={<ServicesPage />} />
                    <Route path="/services/:serviceId" element={<ServiceDetailPage />} />
                    <Route path="/wellness" element={<WellnessPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/book" element={<BookingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                  </Route>

                  {/* Legacy removed shop & customer portal routes redirect cleanly to public discovery */}
                  <Route path="/shop" element={<Navigate to="/services" replace />} />
                  <Route path="/shop/*" element={<Navigate to="/services" replace />} />
                  <Route path="/cart" element={<Navigate to="/book" replace />} />
                  <Route path="/checkout" element={<Navigate to="/book" replace />} />
                  <Route path="/orders" element={<Navigate to="/book" replace />} />
                  <Route path="/booking/success" element={<Navigate to="/book" replace />} />
                  <Route path="/account" element={<Navigate to="/book" replace />} />
                  <Route path="/account/*" element={<Navigate to="/book" replace />} />

                  {/* Legacy Service Operator routes removed in Phase 1.07 (capacity-based scheduling) */}
                  <Route path="/staff" element={<Navigate to="/reception" replace />} />
                  <Route path="/staff/*" element={<Navigate to="/reception" replace />} />

                  {/* B. Receptionist Operating Dashboard (Mobile bottom bar enabled: Overview, Calendar, Check-in, Payments) */}
                  <Route
                    path="/reception"
                    element={
                      <PortalLayout
                        areaTitleKey="receptionist.title"
                        areaSubtitleKey="receptionist.subtitle"
                        userName="Reception Lead"
                        userRoleLabel="Receptionist"
                        navItems={RECEPTION_NAV}
                        mobileBottomNav
                      />
                    }
                  >
                    <Route index element={<ReceptionOverview />} />
                    <Route path="calendar" element={<ReceptionCalendarPage />} />
                    <Route path="bookings" element={<ReceptionBookingsPage />} />
                    <Route path="bookings/new" element={<ReceptionNewBookingPage />} />
                    <Route path="walk-ins" element={<ReceptionWalkInsPage />} />
                    <Route path="checkin" element={<ReceptionCheckInPage />} />
                    <Route path="customers" element={<ReceptionCustomersPage />} />
                    <Route path="availability" element={<ReceptionAvailabilityPage />} />
                    <Route path="payments" element={<ReceptionPaymentsPage />} />
                  </Route>

                  {/* D. Super Admin Management Dashboard */}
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
                    <Route path="ledger" element={<AdminFinancialLedgerPage />} />
                    <Route path="reports" element={<AdminReportsPage />} />
                    <Route path="bookings" element={<AdminBookingsPage />} />
                    <Route path="calendar" element={<AdminCalendarPage />} />
                    <Route path="customers" element={<AdminCustomersPage />} />
                    <Route path="vip" element={<AdminVipMembershipPage />} />
                    <Route path="services" element={<AdminServicesPage />} />
                    <Route path="resources" element={<AdminResourcesPage />} />
                    <Route path="staff" element={<AdminStaffPage />} />
                    <Route path="payments" element={<Navigate to="/admin/ledger" replace />} />
                    <Route path="payment-proofs" element={<Navigate to="/admin/ledger" replace />} />
                    <Route path="refunds" element={<AdminRefundsPage />} />
                    <Route path="business" element={<AdminBusinessConfigPage />} />
                    <Route path="payment-instructions" element={<AdminPaymentInstructionsPage />} />
                    <Route path="templates" element={<Navigate to="/admin/business" replace />} />
                    <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                    {/* Legacy removed admin shop/cms routes redirect cleanly */}
                    <Route path="shop" element={<Navigate to="/admin/services" replace />} />
                    <Route path="products/*" element={<Navigate to="/admin/services" replace />} />
                    <Route path="product-categories" element={<Navigate to="/admin/services" replace />} />
                    <Route path="inventory" element={<Navigate to="/admin/services" replace />} />
                    <Route path="orders/*" element={<Navigate to="/admin/bookings" replace />} />
                    <Route path="shop-settings" element={<Navigate to="/admin/business" replace />} />
                    <Route path="website" element={<Navigate to="/admin/business" replace />} />
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>

              <OfflineIndicator />
              <DevPreviewSwitcher />
              <ToastContainer />
            </BrowserRouter>
          </AuthProvider>
        </AuraProvider>
      </FirebaseErrorBoundary>
    </MotionConfig>
  );
}
