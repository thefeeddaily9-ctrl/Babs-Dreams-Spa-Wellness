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
  capacityUnitId?: string;
  checkedInAt?: string; // YYYY-MM-DD HH:mm (24h, Africa/Addis_Ababa)
  checkedInBy?: string;
  participantStatus: ParticipantStatus;
}

export type BookingRequestStatus =
  | 'DRAFT'
  | 'PAYMENT_PENDING'
  | 'PROOF_RECEIVED'
  | 'PAYMENT_UNDER_REVIEW'
  | 'PAYMENT_DISCREPANCY'
  | 'PAYMENT_VERIFIED'
  | 'CONFIRMED'
  | 'EXPIRED'
  | 'CANCELLED';

export type FinancialPaymentState =
  | 'NOT_PAID'
  | 'PROOF_RECEIVED'
  | 'UNDER_REVIEW'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'REJECTED'
  | 'DISCREPANCY'
  | 'REFUND_PENDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type FinancialLedgerEntryType =
  | 'PAYMENT_RECEIVED'
  | 'REFUND_ISSUED'
  | 'EXPENSE_RECORDED'
  | 'ADJUSTMENT'
  | 'REVERSAL';

export type FinancialLedgerStatus = 'POSTED' | 'PENDING' | 'REVERSED';

export interface FinancialLedgerEntry {
  id: string;
  transactionReference: string;
  type: FinancialLedgerEntryType;
  /** Exact signed integer amount in ETB minor units (1 ETB = 100 santim). Positive = inflow, Negative = outflow. */
  amountMinor: number;
  /** Convenience major-unit display mirror derived from amountMinor / 100 */
  amount: number;
  currency: 'ETB';
  bookingId?: string;
  bookingReference?: string;
  serviceId?: string;
  customerId?: string;
  customerName?: string;
  paymentChannel?: string;
  externalReference?: string;
  communicationChannel?: CommunicationChannel | 'in_person';
  description: string;
  status: FinancialLedgerStatus;
  recordedBy: string;
  recordedByRole?: string;
  verifiedBy?: string;
  createdAt: string; // YYYY-MM-DD HH:mm (24h, Africa/Addis_Ababa)
  verifiedAt?: string;
  relatedEntryId?: string;
  reason?: string;
  idempotencyKey?: string;
  isImmutableRecord: true;
  isSampleData: boolean;
}

export type PaymentMethod =
  | 'Bank Transfer (Manual)'
  | 'Telebirr (Manual)'
  | 'Cash (Staff Recorded)'
  | 'Pay at Spa'
  | 'Manual Placeholder';

export type CommunicationChannel = 'whatsapp' | 'telegram' | 'telephone';

export type ManualPaymentStatus =
  | 'Not requested'
  | 'Instructions sent'
  | 'Awaiting proof'
  | 'Proof received'
  | 'Under review'
  | 'Verified'
  | 'Rejected'
  | 'Partially paid'
  | 'Fully paid'
  | 'Refund pending'
  | 'Refunded';

export type PaymentProofStatus =
  | 'Proof received'
  | 'Under review'
  | 'Verified'
  | 'Rejected'
  | 'Discrepancy'
  | 'New proof requested';

export type MessageTemplateKey =
  | 'booking_details'
  | 'payment_instructions'
  | 'proof_received'
  | 'booking_confirmed'
  | 'reminder'
  | 'reschedule_updated';

export type AppLocale = 'en' | 'am' | 'fr' | 'ar';

export type MessageTemplateSet = Record<AppLocale, Record<MessageTemplateKey, string>>;

export interface CommunicationLogEntry {
  id: string;
  bookingId: string;
  channel: CommunicationChannel | 'copy';
  templateKey: MessageTemplateKey | 'custom';
  messagePreview: string;
  recordedBy: string;
  recordedByRole: string;
  recordedAt: string; // YYYY-MM-DD HH:mm (24h, Africa/Addis_Ababa)
  deliveryNote: string; // Honest manual-send note
}

export interface PaymentProofRecord {
  id: string;
  bookingId: string;
  bookingReference: string;
  customerName: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  previewDataUrl?: string; // Preview-only session thumbnail (never public URL)
  storagePath: string; // Target private Storage path: payment-proofs/{bookingId}/{fileName}
  amountClaimedETB: number | null;
  amountClaimedMinor?: number | null;
  verifiedAmountETB: number | null;
  verifiedAmountMinor?: number | null;
  paymentMethodId: string;
  paymentMethodName: string;
  transactionReference: string;
  receivedDate: string; // YYYY-MM-DD
  receivedTime?: string; // Strict 24h HH:mm
  communicationChannel?: CommunicationChannel | 'other';
  idempotencyKey?: string;
  ledgerEntryId?: string;
  isDiscrepancy?: boolean;
  status: PaymentProofStatus;
  notes?: string;
  uploadedBy: string;
  uploadedAt: string; // YYYY-MM-DD HH:mm (24h)
  reviewedBy?: string;
  reviewedByRole?: string;
  reviewedAt?: string; // YYYY-MM-DD HH:mm (24h)
  reviewNotes?: string;
  isImmutableRecord: true;
  isSampleData: boolean;
}

export interface PaymentMethodConfig {
  id: string;
  label: string;
  methodType: 'bank_transfer' | 'telebirr' | 'mobile_wallet' | 'cash_in_person' | 'other';
  accountHolder: string;
  accountDetails: string;
  instructions: string;
  active: boolean;
  isPlaceholder: boolean;
}

export interface BusinessProfile {
  businessName: string;
  tagline: string;
  phoneNumber: string;
  phoneNumberConfigured: boolean;
  whatsappNumber: string;
  whatsappConfigured: boolean;
  telegramHandle: string;
  telegramConfigured: boolean;
  email: string;
  emailConfigured: boolean;
  locationLabel: string;
  googleMapsUrl: string;
  timezone: 'Africa/Addis_Ababa';
  currency: 'ETB';
  depositPolicyNote: string;
  cancellationPolicyNote: string;
  confirmationRequiresVerifiedPayment: boolean;
  holdEnabled?: boolean; // Optional temporary capacity hold (default: false)
  holdMinutes?: number; // Hold expiry duration in minutes when holdEnabled is true
  bookingLeadTimeNote: string;
  openingHours: OpeningHoursItem[];
}

export type StaffRole = 'Super Admin' | 'Admin' | 'Receptionist' | 'Service Operator';

export interface ServiceCapacity {
  id: string;
  serviceId: string;
  displayName: string;
  totalUnits: number;
  active: boolean;
  unitLabels?: string[];
  blockedUnitIndices?: number[]; // 0-based unit indices under maintenance/hold
  notes?: string;
  updatedAt?: string; // YYYY-MM-DD HH:mm (24h)
  updatedBy?: string;
}

export interface RescheduleHistoryEntry {
  id: string;
  fromDate: string;
  fromEndDate?: string;
  fromStartTime: string;
  fromEndTime: string;
  fromUnitLabel?: string;
  toDate: string;
  toEndDate?: string;
  toStartTime: string;
  toEndTime: string;
  toUnitLabel?: string;
  reason?: string;
  actor: string;
  role: string;
  at: string; // YYYY-MM-DD HH:mm (24h, Africa/Addis_Ababa)
}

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
  priceAmount: number | null; // configurable by Super Admin
  durationLabel: string; // e.g., "Duration to be confirmed"
  durationMinutes: number | null; // configurable by Super Admin
  depositPercentage: number | null;
  minimumDeposit: number | null;
  requiredResourceType: string;
  capacityId?: string;
  isVip?: boolean;
  allowGroupBooking?: boolean;
  assignedOperatorIds: string[]; // Legacy field retained empty for backward compatibility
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
  endDate?: string; // YYYY-MM-DD — set when interval crosses midnight (e.g., 23:30–00:30)
  startTime: string; // Strict 24-hour HH:mm
  endTime: string; // Strict 24-hour HH:mm
  assignedStaffId: string; // Legacy compatibility field (empty in Phase 1.07 capacity model)
  assignedStaffName: string; // Legacy compatibility field (empty in Phase 1.07 capacity model)
  resourceName: string;
  capacityUnitLabel?: string; // e.g., "Unit 1" or "Unit 1, Unit 2"
  assignedUnitIds?: string[]; // e.g., ["cap-single-body-massage:0"]
  source: BookingSource;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  manualPaymentStatus?: ManualPaymentStatus;
  preferredChannel?: CommunicationChannel;
  communicationLogs?: CommunicationLogEntry[];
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
  rescheduleHistory?: RescheduleHistoryEntry[];
  // Phase 1.08 Payment-First Workflow & Check-In fields (optional backward-compatible)
  requestStatus?: BookingRequestStatus;
  financialPaymentState?: FinancialPaymentState;
  totalAmountMinor?: number | null;
  verifiedPaidMinor?: number;
  alternativePhone?: string;
  holdExpiresAt?: string; // YYYY-MM-DD HH:mm (24h, Africa/Addis_Ababa)
  confirmedAt?: string;
  checkedInAt?: string;
  checkedInBy?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  // Phase 1.09 VIP Membership fields (optional backward-compatible)
  vipTierApplied?: VipTierId;
  vipTierLabel?: string;
  vipDiscountPercent?: number;
  vipDiscountAmountMinor?: number;
  priorityBooking?: boolean;
  createdBy?: string;
  createdAt: string; // YYYY-MM-DD HH:mm
  updatedAt?: string; // YYYY-MM-DD HH:mm
  isSampleData: true;
}

export type VipTierId = 'standard' | 'silver' | 'gold' | 'platinum';

export interface VipTierConfig {
  id: VipTierId;
  name: string;
  minVisits: number;
  discountPercent: number; // 0–50%
  priorityBooking: boolean;
  perks: string[];
  active: boolean;
}

export interface CustomerRecord {
  id: string;
  fullName: string;
  firstName: string;
  phone: string;
  phoneNormalized?: string;
  phoneVerified: boolean;
  email: string;
  preferredChannel?: CommunicationChannel;
  telegramHandle?: string;
  communicationConsent?: boolean;
  lastContactedAt?: string;
  totalBookings: number;
  lastVisit: string; // YYYY-MM-DD or "—"
  status: 'Active' | 'New' | 'Inactive';
  notes?: string;
  vipTierOverride?: VipTierId | null;
  vipAssignedAt?: string;
  vipNotes?: string;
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
  channelType: 'Manual Transfer' | 'Cash Record' | 'Telebirr (Manual)' | 'Placeholder';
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

export type AuditCategory = 'Booking' | 'Payment' | 'Ledger' | 'Communication' | 'Customer' | 'Staff' | 'CMS' | 'System';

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
