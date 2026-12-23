import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/src/services/firebase/config';
import { handleFirestoreError, OperationType } from '@/src/services/firebase/errorHandler';
import { COLLECTIONS } from './collections';
import type { AuditLogEntry, SpaResource, SpaService, WebsiteCmsState } from '@/src/types';
import { formatAddisDateTime24 } from '@/src/utils/timeFormat';

export interface LiveBusinessSettings {
  businessName: string;
  location: string;
  currency: 'ETB';
  timezone: 'Africa/Addis_Ababa';
  supportedLanguages: string[];
  updatedAt: string;
}

export interface SaveWebsiteContentResult {
  saved: true;
  droppedInlinePhotos: number;
  droppedInvalidUrls: number;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^https?:\/\//i.test(trimmed);
}

function sanitizeHttpUrl(raw: string, fallback = ''): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed.slice(0, 400) : fallback;
}

function inferAuditCategory(targetCollection: unknown): AuditLogEntry['category'] {
  const col = String(targetCollection ?? '').toLowerCase();
  if (col.includes('booking') || col.includes('schedule') || col.includes('reservation')) return 'Booking';
  if (col.includes('payment') || col.includes('refund')) return 'Payment';
  if (col.includes('user') || col.includes('customer')) return 'Customer';
  if (col.includes('staff') || col.includes('role')) return 'Staff';
  if (col.includes('website') || col.includes('service') || col.includes('promotion')) return 'CMS';
  return 'System';
}

export async function fetchActiveServices(maxResults = 40): Promise<SpaService[]> {
  if (!db) return [];
  const path = COLLECTIONS.services;
  try {
    const q = query(
      collection(db, COLLECTIONS.services),
      where('active', '==', true),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        name: String(data.name ?? ''),
        category: (data.category as SpaService['category']) ?? 'Massage',
        shortDescription: String(data.shortDescription ?? ''),
        intro: String(data.description ?? ''),
        description: String(data.description ?? ''),
        benefits: [],
        whatToExpect: [],
        preparation: [],
        image: typeof data.imageURL === 'string' ? data.imageURL : '',
        priceLabel:
          typeof data.priceETB === 'number' ? `ETB ${data.priceETB.toLocaleString()}` : 'Price to be confirmed',
        priceAmount: typeof data.priceETB === 'number' ? data.priceETB : null,
        durationLabel:
          typeof data.durationMinutes === 'number'
            ? `${data.durationMinutes} min`
            : 'Duration to be confirmed',
        durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : null,
        depositPercentage:
          typeof data.depositPercentage === 'number' ? data.depositPercentage : null,
        minimumDeposit:
          typeof data.minimumDepositETB === 'number' ? data.minimumDepositETB : null,
        requiredResourceTypes: Array.isArray(data.requiredResourceTypes) ? data.requiredResourceTypes : [],
        requiredResourceType: Array.isArray(data.requiredResourceTypes) && data.requiredResourceTypes[0]
          ? String(data.requiredResourceTypes[0])
          : 'To be assigned',
        assignedOperatorIds: [],
        active: Boolean(data.active),
        onlineBookingEnabled: Boolean(data.onlineBookingEnabled),
        isPlaceholder: false,
      } as SpaService;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveServiceToFirestore(service: SpaService): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  const path = `${COLLECTIONS.services}/${service.id}`;
  const slug = service.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  try {
    await setDoc(
      doc(db, COLLECTIONS.services, service.id),
      {
        name: service.name.slice(0, 120),
        slug: slug.slice(0, 120),
        category: service.category,
        shortDescription: service.shortDescription.slice(0, 400),
        description: service.description.slice(0, 2000),
        imageURL: service.image.slice(0, 600),
        priceETB: service.priceAmount ?? null,
        durationMinutes: service.durationMinutes ?? null,
        depositPercentage: service.depositPercentage ?? null,
        minimumDepositETB: service.minimumDeposit ?? null,
        requiredResourceTypes: service.requiredResourceType ? [service.requiredResourceType] : [],
        onlineBookingEnabled: Boolean(service.onlineBookingEnabled),
        active: Boolean(service.active),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchWebsiteContentMain(): Promise<Partial<WebsiteCmsState> | null> {
  if (!db) return null;
  const path = `${COLLECTIONS.websiteContent}/main`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.websiteContent, 'main'));
    if (!snap.exists()) return null;
    return snap.data() as Partial<WebsiteCmsState>;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveWebsiteContentMain(
  cms: WebsiteCmsState
): Promise<SaveWebsiteContentResult> {
  if (!db) throw new Error('Firestore is not initialized.');
  const path = `${COLLECTIONS.websiteContent}/main`;

  let droppedInvalidUrls = 0;
  const safeMapsUrl = sanitizeHttpUrl(cms.googleMapsUrl);
  if (cms.googleMapsUrl.trim() && !safeMapsUrl) {
    throw new Error('Google Maps URL must start with http:// or https://');
  }

  const sanitizedSocials = {
    instagram: sanitizeHttpUrl(cms.socialLinks.instagram),
    tiktok: sanitizeHttpUrl(cms.socialLinks.tiktok),
    facebook: sanitizeHttpUrl(cms.socialLinks.facebook),
    whatsapp: sanitizeHttpUrl(cms.socialLinks.whatsapp),
  };
  for (const [k, v] of Object.entries(cms.socialLinks)) {
    if (v.trim() && !sanitizedSocials[k as keyof typeof sanitizedSocials]) {
      droppedInvalidUrls += 1;
    }
  }

  // Strip any oversized base64 data URLs before persisting to Firestore (1MB document cap)
  const validPhotos = cms.centerPhotos.filter((p) => {
    const isData = p.src.startsWith('data:');
    return !isData && isSafeHttpUrl(p.src);
  });
  const droppedInlinePhotos = cms.centerPhotos.length - validPhotos.length;
  const sanitizedPhotos = validPhotos.slice(0, 50);

  try {
    await setDoc(doc(db, COLLECTIONS.websiteContent, 'main'), {
      heroEyebrow: cms.heroEyebrow.slice(0, 120),
      heroHeading: cms.heroHeading.slice(0, 200),
      heroSubheading: cms.heroSubheading.slice(0, 600),
      introHeading: cms.introHeading.slice(0, 200),
      introBody: cms.introBody.slice(0, 2000),
      promotionBanner: cms.promotionBanner.slice(0, 240),
      contactPhone: cms.contactPhone.slice(0, 40),
      contactWhatsApp: cms.contactWhatsApp.slice(0, 40),
      contactEmail: cms.contactEmail.slice(0, 200),
      googleMapsUrl: safeMapsUrl,
      locationLabel: cms.locationLabel.slice(0, 240),
      constructionNote: cms.constructionNote.slice(0, 600),
      socialLinks: sanitizedSocials,
      centerPhotos: sanitizedPhotos,
      openingHours: cms.openingHours.slice(0, 7),
      updatedAt: serverTimestamp(),
    });
    return { saved: true, droppedInlinePhotos, droppedInvalidUrls };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchBusinessSettingsMain(): Promise<LiveBusinessSettings | null> {
  if (!db) return null;
  const path = `${COLLECTIONS.businessSettings}/main`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.businessSettings, 'main'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      businessName: String(data.businessName ?? 'AURA Spa & Wellness'),
      location: String(data.location ?? ''),
      currency: 'ETB',
      timezone: 'Africa/Addis_Ababa',
      supportedLanguages: Array.isArray(data.supportedLanguages)
        ? (data.supportedLanguages as string[])
        : ['en', 'am', 'fr', 'ar'],
      updatedAt: formatAddisDateTime24(data.updatedAt as { toDate: () => Date } | string | null),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchResourcesList(maxResults = 50): Promise<SpaResource[]> {
  if (!db) return [];
  const path = COLLECTIONS.resources;
  try {
    const snap = await getDocs(query(collection(db, COLLECTIONS.resources), limit(maxResults)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const capacity = typeof data.capacity === 'number' ? data.capacity : null;
      return {
        id: d.id,
        name: String(data.name ?? ''),
        category: String(data.type ?? ''),
        capacity,
        capacityLabel: capacity !== null ? String(capacity) : 'Quantity to be confirmed',
        location: typeof data.location === 'string' ? data.location : undefined,
        status: data.active ? 'Active' : 'Inactive',
        notes: String(data.description ?? ''),
        isPlaceholder: false,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAuditLogsList(maxResults = 100): Promise<AuditLogEntry[]> {
  if (!db) return [];
  const path = COLLECTIONS.auditLogs;
  try {
    const q = query(
      collection(db, COLLECTIONS.auditLogs),
      orderBy('timestamp', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        timestamp: formatAddisDateTime24(data.timestamp as { toDate: () => Date } | string | null),
        user: String(data.actorEmail ?? data.actorUid ?? 'System'),
        role: String(data.actorRole ?? 'System'),
        category: inferAuditCategory(data.targetCollection),
        action: String(data.action ?? ''),
        target: `${String(data.targetCollection ?? '')}/${String(data.targetId ?? '')}`,
        details: String(data.description ?? ''),
        result:
          data.result === 'DENIED'
            ? 'Denied'
            : data.result === 'SUCCESS'
            ? 'Success'
            : 'Failed',
        isSampleData: false,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
