import type {
  AppLocale,
  BusinessProfile,
  ManualPaymentStatus,
  MessageTemplateKey,
  MessageTemplateSet,
  PaymentMethodConfig,
  PaymentProofRecord,
} from '@/src/types';

export const BUSINESS_BRAND_NAME = "Bab's Dreams";
export const OFFICIAL_MAPS_URL = 'https://maps.app.goo.gl/sBC1epR4XqYZsJGbA';
export const DEFAULT_LOCATION_LABEL = 'Bole Atlas, in front of Sapphire Hotel, Addis Ababa, Ethiopia';

export const MANUAL_PAYMENT_STATUS_LIST: ManualPaymentStatus[] = [
  'Not requested',
  'Instructions sent',
  'Awaiting proof',
  'Proof received',
  'Under review',
  'Verified',
  'Rejected',
  'Partially paid',
  'Fully paid',
  'Refund pending',
  'Refunded',
];

export const PAYMENT_PROOF_ALLOWED_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const PAYMENT_PROOF_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  businessName: BUSINESS_BRAND_NAME,
  tagline: 'Calm, restorative spa care in Bole Atlas, Addis Ababa.',
  phoneNumber: '+251911000000',
  phoneNumberConfigured: true,
  whatsappNumber: '+251911223344',
  whatsappConfigured: true,
  telegramHandle: 'Telegram username to be confirmed',
  telegramConfigured: false,
  email: 'partnership.babsdreams@gmail.com',
  emailConfigured: true,
  locationLabel: DEFAULT_LOCATION_LABEL,
  googleMapsUrl: OFFICIAL_MAPS_URL,
  timezone: 'Africa/Addis_Ababa',
  currency: 'ETB',
  depositPolicyNote:
    'A deposit may be requested after your phone enquiry to hold your preferred appointment window. Exact deposit amounts are confirmed by reception.',
  cancellationPolicyNote:
    'Please call or message reception in advance if you need to reschedule or cancel your appointment.',
  confirmationRequiresVerifiedPayment: true,
  holdEnabled: false,
  holdMinutes: 30,
  bookingLeadTimeNote: 'Open 24 hours a day, 7 days a week. Contact reception anytime to check live room and station availability.',
  openingHours: [
    { day: 'Monday', open: '00:00', close: '24:00', closed: false, confirmed: true },
    { day: 'Tuesday', open: '00:00', close: '24:00', closed: false, confirmed: true },
    { day: 'Wednesday', open: '00:00', close: '24:00', closed: false, confirmed: true },
    { day: 'Thursday', open: '00:00', close: '24:00', closed: false, confirmed: true },
    { day: 'Friday', open: '00:00', close: '24:00', closed: false, confirmed: true },
    { day: 'Saturday', open: '00:00', close: '24:00', closed: false, confirmed: true },
    { day: 'Sunday', open: '00:00', close: '24:00', closed: false, confirmed: true },
  ],
};

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'pm-bank-transfer',
    label: 'Bank Transfer (Manual)',
    methodType: 'bank_transfer',
    accountHolder: 'Account holder to be configured by Admin',
    accountDetails: 'Bank name & account number to be configured — do not share placeholder details with guests.',
    instructions: 'Transfer the requested deposit, then send your payment screenshot via WhatsApp or Telegram with your booking reference.',
    active: false,
    isPlaceholder: true,
  },
  {
    id: 'pm-telebirr',
    label: 'Telebirr (Manual)',
    methodType: 'telebirr',
    accountHolder: 'Account holder to be configured by Admin',
    accountDetails: 'Telebirr number / merchant code to be configured by Admin.',
    instructions: 'Send the requested amount via Telebirr, then reply with a clear screenshot and transaction reference.',
    active: false,
    isPlaceholder: true,
  },
  {
    id: 'pm-cash-spa',
    label: 'Cash at Reception',
    methodType: 'cash_in_person',
    accountHolder: BUSINESS_BRAND_NAME,
    accountDetails: 'Paid directly at the reception desk in ETB.',
    instructions: 'Reception records cash receipts manually against the booking reference.',
    active: true,
    isPlaceholder: false,
  },
];

export const DEFAULT_MESSAGE_TEMPLATES: MessageTemplateSet = {
  en: {
    booking_details:
      "Hello {{customerName}},\nThank you for contacting Bab's Dreams.\n\nBooking Reference: {{reference}}\nService: {{serviceName}}\nGuests: {{guests}}\nDate: {{date}}\nTime (24H): {{startTime}}–{{endTime}}\nEstimated Total: {{totalAmount}}\n\nLocation: {{location}}\nMap: {{mapsUrl}}\n\nPlease reply if anything needs to be updated.",
    payment_instructions:
      "Hello {{customerName}},\nTo hold your Bab's Dreams booking ({{reference}}) for {{date}} at {{startTime}}, please review the payment details below:\n\nRequested Deposit: {{depositAmount}}\nPayment Instructions:\n{{paymentInstructions}}\n\nAfter paying, please send a clear screenshot of the receipt and your transaction reference in this chat. Our reception team will review and confirm once verified.",
    proof_received:
      "Hello {{customerName}},\nWe have received your payment screenshot for booking {{reference}}. It is currently under manual review by our reception team. Your booking will be confirmed once the payment is verified.",
    booking_confirmed:
      "Hello {{customerName}},\nYour booking with Bab's Dreams is confirmed!\n\nReference: {{reference}}\nService: {{serviceName}}\nGuests: {{guests}}\nDate: {{date}}\nTime (24H): {{startTime}}–{{endTime}}\nRemaining Balance: {{remainingBalance}}\n\nLocation: {{location}}\nMap: {{mapsUrl}}\n\nWe look forward to welcoming you.",
    reminder:
      "Hello {{customerName}},\nThis is a friendly reminder for your upcoming visit to Bab's Dreams.\n\nReference: {{reference}}\nService: {{serviceName}}\nDate: {{date}}\nTime (24H): {{startTime}}–{{endTime}}\nLocation: {{location}}\nMap: {{mapsUrl}}\n\nPlease arrive 10 minutes early if possible. Call or message us if you need any assistance.",
    reschedule_updated:
      "Hello {{customerName}},\nYour Bab's Dreams booking ({{reference}}) has been rescheduled.\n\nService: {{serviceName}}\nGuests: {{guests}}\nNew Date: {{date}}\nNew Time (24H): {{startTime}}–{{endTime}}\nRemaining Balance: {{remainingBalance}}\n\nLocation: {{location}}\nMap: {{mapsUrl}}\n\nYour booking reference and any verified payment records remain unchanged. Please reply if you need further assistance.",
  },
  am: {
    booking_details:
      "ሰላም {{customerName}}፣\nBab's Dreams ስለተገናኙን እናመሰግናለን።\n\nየቦታ ማስያዣ ቁጥር: {{reference}}\nአገልግሎት: {{serviceName}}\nእንግዶች: {{guests}}\nቀን: {{date}}\nሰዓት (24ሰ): {{startTime}}–{{endTime}}\nጠቅላላ ግምት: {{totalAmount}}\n\nአድራሻ: {{location}}\nካርታ: {{mapsUrl}}\n\nማስተካከያ ካስፈለገ እባክዎ ያሳውቁን።",
    payment_instructions:
      "ሰላም {{customerName}}፣\nየBab's Dreams ቦታ ማስያዣዎን ({{reference}}) ለ {{date}} በ {{startTime}} ለማስጠበቅ እባክዎ የክፍያ መመሪያውን ይመልከቱ:\n\nየሚፈለግ ቅድመ ክፍያ: {{depositAmount}}\nየክፍያ መመሪያ:\n{{paymentInstructions}}\n\nከከፈሉ በኋላ የደረሰኙን ስክሪንሾት እና የትራንዛክሽን ቁጥር በዚህ ቻት ይላኩልን። ከተረጋገጠ በኋላ ቦታዎ ይረጋገጣል።",
    proof_received:
      "ሰላም {{customerName}}፣\nለቦታ ማስያዣ {{reference}} የክፍያ ስክሪንሾትዎን ተቀብለናል። በአሁኑ ጊዜ በሪሴፕሽን እየተገመገመ ነው። ክፍያው ሲረጋገጥ ቦታ ማስያዣዎ ይረጋገጣል።",
    booking_confirmed:
      "ሰላም {{customerName}}፣\nየBab's Dreams ቦታ ማስያዣዎ ተረጋግጧል!\n\nቁጥር: {{reference}}\nአገልግሎት: {{serviceName}}\nእንግዶች: {{guests}}\nቀን: {{date}}\nሰዓት (24ሰ): {{startTime}}–{{endTime}}\nቀሪ ሂሳብ: {{remainingBalance}}\n\nአድራሻ: {{location}}\nካርታ: {{mapsUrl}}\n\nእንደምንቀበልዎ በደስታ እንገልፃለን።",
    reminder:
      "ሰላም {{customerName}}፣\nለBab's Dreams ቀጠሮዎ የወዳጅነት ማስታወሻ።\n\nቁጥር: {{reference}}\nአገልግሎት: {{serviceName}}\nቀን: {{date}}\nሰዓት (24ሰ): {{startTime}}–{{endTime}}\nአድራሻ: {{location}}\nካርታ: {{mapsUrl}}\n\nከቻሉ 10 ደቂቃ ቀድመው ይድረሱ።",
    reschedule_updated:
      "ሰላም {{customerName}}፣\nየBab's Dreams ቦታ ማስያዣዎ ({{reference}}) ቀኑ/ሰዓቱ ተቀይሯል።\n\nአገልግሎት: {{serviceName}}\nእንግዶች: {{guests}}\nአዲስ ቀን: {{date}}\nአዲስ ሰዓት (24ሰ): {{startTime}}–{{endTime}}\nቀሪ ሂሳብ: {{remainingBalance}}\n\nአድራሻ: {{location}}\nካርታ: {{mapsUrl}}\n\nየቦታ ማስያዣ ቁጥርዎ እና የተረጋገጡ ክፍያዎችዎ እንደተጠበቁ ናቸው።",
  },
  fr: {
    booking_details:
      "Bonjour {{customerName}},\nMerci d'avoir contacté Bab's Dreams.\n\nRéférence : {{reference}}\nService : {{serviceName}}\nInvités : {{guests}}\nDate : {{date}}\nHoraire (24H) : {{startTime}}–{{endTime}}\nTotal estimé : {{totalAmount}}\n\nAdresse : {{location}}\nCarte : {{mapsUrl}}\n\nMerci de nous répondre si une modification est nécessaire.",
    payment_instructions:
      "Bonjour {{customerName}},\nPour maintenir votre réservation Bab's Dreams ({{reference}}) le {{date}} à {{startTime}}, voici les instructions de paiement :\n\nAcompte demandé : {{depositAmount}}\nInstructions :\n{{paymentInstructions}}\n\nAprès le paiement, merci d'envoyer une capture d'écran claire du reçu et la référence de transaction dans cette conversation. Notre réception confirmera après vérification.",
    proof_received:
      "Bonjour {{customerName}},\nNous avons bien reçu votre justificatif de paiement pour la réservation {{reference}}. Il est en cours de vérification par notre réception. Votre réservation sera confirmée une fois le paiement validé.",
    booking_confirmed:
      "Bonjour {{customerName}},\nVotre réservation chez Bab's Dreams est confirmée !\n\nRéférence : {{reference}}\nService : {{serviceName}}\nInvités : {{guests}}\nDate : {{date}}\nHoraire (24H) : {{startTime}}–{{endTime}}\nSolde restant : {{remainingBalance}}\n\nAdresse : {{location}}\nCarte : {{mapsUrl}}\n\nNous avons hâte de vous accueillir.",
    reminder:
      "Bonjour {{customerName}},\nCeci est un rappel pour votre prochaine visite chez Bab's Dreams.\n\nRéférence : {{reference}}\nService : {{serviceName}}\nDate : {{date}}\nHoraire (24H) : {{startTime}}–{{endTime}}\nAdresse : {{location}}\nCarte : {{mapsUrl}}\n\nMerci d'arriver 10 minutes à l'avance si possible.",
    reschedule_updated:
      "Bonjour {{customerName}},\nVotre réservation Bab's Dreams ({{reference}}) a été replanifiée.\n\nService : {{serviceName}}\nInvités : {{guests}}\nNouvelle date : {{date}}\nNouvel horaire (24H) : {{startTime}}–{{endTime}}\nSolde restant : {{remainingBalance}}\n\nAdresse : {{location}}\nCarte : {{mapsUrl}}\n\nVotre référence et vos paiements vérifiés restent inchangés.",
  },
  ar: {
    booking_details:
      "مرحباً {{customerName}}،\nشكراً لتواصلكم مع Bab's Dreams.\n\nمرجع الحجز: {{reference}}\nالخدمة: {{serviceName}}\nعدد الضيوف: {{guests}}\nالتاريخ: {{date}}\nالوقت (24 ساعة): {{startTime}}–{{endTime}}\nالإجمالي التقديري: {{totalAmount}}\n\nالموقع: {{location}}\nالخريطة: {{mapsUrl}}\n\nيرجى الرد إذا كنت بحاجة إلى أي تعديل.",
    payment_instructions:
      "مرحباً {{customerName}}،\nلتثبيت حجزك في Bab's Dreams ({{reference}}) بتاريخ {{date}} الساعة {{startTime}}، يرجى مراجعة تعليمات الدفع:\n\nالعربون المطلوب: {{depositAmount}}\nتعليمات الدفع:\n{{paymentInstructions}}\n\nبعد الدفع، يرجى إرسال لقطة شاشة واضحة للإيصال ورقم المرجع في هذه المحادثة. سيقوم فريق الاستقبال بالمراجعة والتأكيد بعد التحقق.",
    proof_received:
      "مرحباً {{customerName}}،\nتم استلام إثبات الدفع الخاص بالحجز {{reference}}. يتم حالياً مراجعته يدوياً من قبل فريق الاستقبال. سيتم تأكيد الحجز فور التحقق من الدفع.",
    booking_confirmed:
      "مرحباً {{customerName}}،\nتم تأكيد حجزك لدى Bab's Dreams!\n\nالمرجع: {{reference}}\nالخدمة: {{serviceName}}\nعدد الضيوف: {{guests}}\nالتاريخ: {{date}}\nالوقت (24 ساعة): {{startTime}}–{{endTime}}\nالرصيد المتبقي: {{remainingBalance}}\n\nالموقع: {{location}}\nالخريطة: {{mapsUrl}}\n\nنتطلع للترحيب بكم.",
    reminder:
      "مرحباً {{customerName}}،\nتذكير لطيف بموعد زيارتكم القادمة إلى Bab's Dreams.\n\nالمرجع: {{reference}}\nالخدمة: {{serviceName}}\nالتاريخ: {{date}}\nالوقت (24 ساعة): {{startTime}}–{{endTime}}\nالموقع: {{location}}\nالخريطة: {{mapsUrl}}\n\nيفضل الحضور قبل الموعد بـ 10 دقائق إن أمكن.",
    reschedule_updated:
      "مرحباً {{customerName}}،\nتم إعادة جدولة حجزكم لدى Bab's Dreams ({{reference}}).\n\nالخدمة: {{serviceName}}\nعدد الضيوف: {{guests}}\nالتاريخ الجديد: {{date}}\nالوقت الجديد (24 ساعة): {{startTime}}–{{endTime}}\nالرصيد المتبقي: {{remainingBalance}}\n\nالموقع: {{location}}\nالخريطة: {{mapsUrl}}\n\nيظل مرجع الحجز والمدفوعات المؤكدة كما هي دون تغيير.",
  },
};

export interface TemplateVariables {
  customerName: string;
  reference: string;
  serviceName: string;
  guests: number | string;
  date: string;
  startTime: string;
  endTime: string;
  totalAmount: string;
  depositAmount: string;
  remainingBalance: string;
  paymentInstructions: string;
  location: string;
  mapsUrl: string;
}

const PLACEHOLDER_TERMS = [
  'to be confirmed',
  'to be configured',
  'pending',
  'placeholder',
  'demo',
  'sample',
  'example',
  'mock',
  '000 000',
  '00 000',
  '000000',
];

/**
 * Normalizes a phone number for matching duplicate customers while keeping the
 * original display string intact. Handles Ethiopian local 09... -> 2519... cleanly.
 */
export function normalizePhoneForMatch(raw: string): string {
  const digits = String(raw ?? '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.length === 10 && digits.startsWith('0')) {
    return `251${digits.slice(1)}`;
  }
  if (digits.length === 9 && (digits.startsWith('9') || digits.startsWith('7'))) {
    return `251${digits}`;
  }
  return digits;
}

/**
 * Returns true ONLY when the phone string appears to be a real, configured
 * contact number (not a placeholder, demo, or mock string).
 */
export function isRealConfiguredPhone(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_TERMS.some((term) => lower.includes(term))) return false;
  const digits = trimmed.replace(/\D+/g, '');
  if (digits.length < 8 || digits.length > 15) return false;
  // Reject repeated single-digit placeholders like 000000000 or 999999999
  if (/^(\d)\1+$/.test(digits)) return false;
  return true;
}

/**
 * Checks whether a Telegram username/URL or email looks genuinely configured.
 */
export function isRealConfiguredTelegram(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_TERMS.some((term) => lower.includes(term))) return false;
  const handle = trimmed
    .replace(/^https?:\/\/(www\.)?t\.me\//i, '')
    .replace(/^@/, '')
    .trim();
  return /^[a-zA-Z0-9_]{5,32}$/.test(handle);
}

export function isRealConfiguredEmail(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_TERMS.some((term) => lower.includes(term))) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function buildTelHref(phone: string | undefined | null): string | null {
  if (!isRealConfiguredPhone(phone)) return null;
  const clean = String(phone).trim();
  const hasPlus = clean.startsWith('+');
  const digits = clean.replace(/\D+/g, '');
  return `tel:${hasPlus ? '+' : ''}${digits}`;
}

/**
 * Builds a manual WhatsApp click-to-chat URL (`https://wa.me/...`).
 * Returns null if the phone number is a placeholder or invalid.
 */
export function buildWhatsAppClickToChatUrl(
  phone: string | undefined | null,
  message?: string
): string | null {
  if (!isRealConfiguredPhone(phone)) return null;
  const normalized = normalizePhoneForMatch(String(phone));
  if (normalized.length < 8) return null;
  const base = `https://wa.me/${normalized}`;
  if (!message || !message.trim()) return base;
  return `${base}?text=${encodeURIComponent(message.trim())}`;
}

/**
 * Builds a Telegram contact link (`https://t.me/<handle>`).
 * Returns null if the handle is not genuinely configured.
 */
export function buildTelegramContactUrl(handleOrUrl: string | undefined | null): string | null {
  if (!isRealConfiguredTelegram(handleOrUrl)) return null;
  const clean = String(handleOrUrl)
    .trim()
    .replace(/^https?:\/\/(www\.)?t\.me\//i, '')
    .replace(/^@/, '')
    .trim();
  return `https://t.me/${clean}`;
}

/**
 * Renders a message template safely by substituting `{{key}}` tokens.
 */
export function renderMessageTemplate(template: string, vars: TemplateVariables): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const val = (vars as unknown as Record<string, string | number | undefined>)[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export function formatActivePaymentInstructions(methods: PaymentMethodConfig[]): string {
  const active = methods.filter((m) => m.active && !m.isPlaceholder);
  if (active.length === 0) {
    return 'Payment account details have not been configured yet by Admin. Please ask reception before transferring funds.';
  }
  return active
    .map(
      (m, i) =>
        `${i + 1}. ${m.label}\n   ${m.accountHolder ? `Name: ${m.accountHolder}\n   ` : ''}${m.accountDetails}\n   ${m.instructions}`
    )
    .join('\n\n');
}

export function validatePaymentProofFile(file: {
  name: string;
  type: string;
  size: number;
}): { valid: boolean; error?: string } {
  if (!file.name || file.name.includes('..')) {
    return { valid: false, error: 'Invalid file name.' };
  }
  if (!/\.(jpe?g|png|webp|pdf)$/i.test(file.name)) {
    return { valid: false, error: 'Only JPG, PNG, WEBP, or PDF files are accepted.' };
  }
  if (file.type && !(PAYMENT_PROOF_ALLOWED_TYPES as readonly string[]).includes(file.type.toLowerCase())) {
    return { valid: false, error: `Unsupported file type: ${file.type}.` };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected file is empty.' };
  }
  if (file.size > PAYMENT_PROOF_MAX_BYTES) {
    return { valid: false, error: 'File exceeds the 10 MB maximum upload size.' };
  }
  return { valid: true };
}

export function findDuplicateTransactionRef(
  proofs: PaymentProofRecord[],
  txRef: string,
  excludeProofId?: string
): PaymentProofRecord | null {
  const normalized = txRef.trim().toLowerCase();
  if (!normalized || normalized.length < 3) return null;
  return (
    proofs.find(
      (p) =>
        p.id !== excludeProofId &&
        p.transactionReference.trim().toLowerCase() === normalized &&
        p.status !== 'Rejected'
    ) ?? null
  );
}

export function isManualPaymentVerified(status: ManualPaymentStatus | undefined): boolean {
  return status === 'Verified' || status === 'Partially paid' || status === 'Fully paid';
}

export function getTemplateLabelKey(key: MessageTemplateKey): string {
  return `babs.templates.${key}`;
}

export function normalizeLocale(lang: string): AppLocale {
  const code = (lang || 'en').split('-')[0].toLowerCase();
  if (code === 'am' || code === 'fr' || code === 'ar') return code;
  return 'en';
}
