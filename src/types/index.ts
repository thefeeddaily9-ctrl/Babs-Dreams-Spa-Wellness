export type ServiceCategory =
  | 'Massage'
  | 'Bath & Thermal'
  | 'Hands & Feet'
  | 'Grooming';

export type BookingStatus =
  | 'Draft'
  | 'Awaiting Deposit'
  | 'Confirmed'
  | 'Checked In'
  | 'In Service'
  | 'Completed'
  | 'Cancelled'
  | 'No-show'
  | 'Expired';

export type PaymentStatus =
  | 'Not Started'
  | 'Initiated'
  | 'Pending'
  | 'Partially Paid'
  | 'Paid'
  | 'Failed'
  | 'Refunded'
  | 'Partially Refunded'
  | 'Reconciliation Required';

export type BookingSource = 'ONLINE' | 'PHONE' | 'WALK_IN';

export type BookingAudience = 'JUST_ME' | 'ME_AND_ANOTHER' | 'OTHER_PEOPLE';

export type ParticipantStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'IN_SERVICE'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export interface BookingParticipant {
  participantId: string;
  fullName: string;
  phone?: string;
  serviceId: string;
  serviceNameSnapshot: string;
  priceETB: number | null;
  depositRequiredETB: number | null;
  durationMinutes: number | null;
  assignedOperatorId: string | null;
  assignedOperatorName: string | null;
  assignedResourceIds: string[];
  participantStatus: ParticipantStatus;
}

export type PaymentMethod = 'Chapa Checkout' | 'Telebirr' | 'Cash (Staff Recorded)' | 'Pay at Spa' | 'Demo Placeholder';

export type StaffRole = 'Super Admin' | 'Admin' | 'Receptionist' | 'Service Operator';

export interface SpaService {
  id: string;
  name: string;
  category: ServiceCategory;
  shortDescription: string;
  intro: string;
  description: string;
  benefits: string[];
  whatToExpect: string[];
  preparation: string[];
  image: string;
  priceLabel: string; // e.g., "Price to be confirmed"
  priceAmount: number | null; // configurable for Phase 2 backend
  durationLabel: string; // e.g., "Duration to be confirmed"
  durationMinutes: number | null; // configurable for Phase 2 backend
  depositPercentage: number | null;
  minimumDeposit: number | null;
  requiredResourceType: string;
  assignedOperatorIds: string[];
  active: boolean;
  onlineBookingEnabled: boolean;
  isPlaceholder: boolean;
}

export interface BookingRecord {
  id: string;
  reference: string;
  serviceId: string;
  serviceName: string;
  customerId: string;
  customerName: string;
  customerFirstName: string;
  customerPhone: string;
  customerEmail: string;
  date: string; // YYYY-MM-DD
  startTime: string; // Strict 24-hour HH:mm
  endTime: string; // Strict 24-hour HH:mm
  assignedStaffId: string;
  assignedStaffName: string;
  resourceName: string;
  source: BookingSource;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  priceLabel: string;
  depositLabel: string;
  paidLabel: string;
  remainingLabel: string;
  notes?: string;
  specialRequests?: string;
  // Phase 1.04 Multi-Person (Group) Booking fields — optional for backward compatibility
  isGroupBooking?: boolean;
  bookingAudience?: BookingAudience;
  participantCount?: number;
  participants?: BookingParticipant[];
  totalPriceETB?: number | null;
  totalDepositRequiredETB?: number | null;
  remainingBalanceETB?: number | null;
  idempotencyKey?: string;
  createdAt: string; // YYYY-MM-DD HH:mm
  isSampleData: true;
}

export interface CustomerRecord {
  id: string;
  fullName: string;
  firstName: string;
  phone: string;
  phoneVerified: boolean;
  email: string;
  totalBookings: number;
  lastVisit: string; // YYYY-MM-DD or "—"
  status: 'Active' | 'New' | 'Inactive';
  notes?: string;
  isSampleData: true;
}

export type AuthProviderId = 'google.com' | 'preview';

export interface CustomerPreferences {
  quietArrival: boolean;
  warmTowelNote: string;
  appointmentReminders: boolean;
}

export interface CustomerProfile {
  uid: string;
  displayName: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  photoURL: string | null;
  phoneNumber: string;
  phoneVerified: boolean;
  provider: AuthProviderId;
  providerUserId: string;
  preferredLanguage: 'en' | 'am' | 'fr' | 'ar';
  preferences: CustomerPreferences;
  createdAt: string; // ISO string or YYYY-MM-DD HH:mm (24h)
  updatedAt: string; // ISO string or YYYY-MM-DD HH:mm (24h)
  lastLoginAt: string; // ISO string or YYYY-MM-DD HH:mm (24h)
}

export interface PaymentRecord {
  id: string;
  reference: string;
  bookingReference: string;
  customerName: string;
  amountLabel: string;
  method: PaymentMethod;
  channelType: 'Simulated' | 'Cash Record' | 'Future Chapa' | 'Future Telebirr';
  status: PaymentStatus;
  timestamp: string; // YYYY-MM-DD HH:mm (24h)
  reconciliationStatus: 'Not Required' | 'Pending Review' | 'Matched';
  isSampleData: true;
}

export interface RefundRecord {
  id: string;
  reference: string;
  bookingReference: string;
  customerName: string;
  amountLabel: string;
  reason: string;
  status: 'Requested' | 'Under Review' | 'Approved (Demo)' | 'Declined (Demo)';
  requestedAt: string; // YYYY-MM-DD HH:mm (24h)
  isSampleData: true;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  serviceCategories: ServiceCategory[];
  status: 'Active' | 'Invited' | 'Suspended';
  availability: 'Available' | 'In Session' | 'Off Shift';
  shiftRange: string; // 24h format e.g. "09:00–17:00"
  isSampleData: true;
}

export interface SpaResource {
  id: string;
  name: string;
  category: string;
  capacityLabel: string; // Never invent real quantities
  capacity?: number | null;
  location?: string;
  status: 'Active' | 'Inactive' | 'Configuration Pending';
  notes: string;
  isPlaceholder: boolean;
}

export type AuditCategory = 'Booking' | 'Payment' | 'Customer' | 'Staff' | 'CMS' | 'System';

export interface AuditLogEntry {
  id: string;
  timestamp: string; // YYYY-MM-DD HH:mm (24h)
  user: string;
  role: string;
  category?: AuditCategory;
  action: string;
  target: string;
  details?: string;
  result: 'Recorded (Demo)' | 'Blocked (Demo)' | 'Completed (Demo)' | 'Success' | 'Denied' | 'Failed';
  isSampleData: boolean;
}

export interface OpeningHoursItem {
  day: string;
  open: string; // HH:mm
  close: string; // HH:mm
  closed: boolean;
  confirmed: boolean;
}

export type CenterPhotoStatus = 'Under Construction' | 'Interior' | 'Completed';

export interface CenterPhoto {
  id: string;
  src: string;
  caption: string;
  status: CenterPhotoStatus;
  visible: boolean;
  uploadedAt: string; // YYYY-MM-DD HH:mm (24h)
}

export interface SocialLinksState {
  instagram: string;
  tiktok: string;
  facebook: string;
  whatsapp: string;
}

export interface WebsiteCmsState {
  heroEyebrow: string;
  heroHeading: string;
  heroSubheading: string;
  introHeading: string;
  introBody: string;
  promotionBanner: string;
  contactPhone: string;
  contactWhatsApp: string;
  contactEmail: string;
  googleMapsUrl: string;
  locationLabel: string;
  constructionNote: string;
  socialLinks: SocialLinksState;
  centerPhotos: CenterPhoto[];
  openingHours: OpeningHoursItem[];
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}
