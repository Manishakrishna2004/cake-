import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import {
  db,
  handleFirestoreError,
  OperationType,
  OWNER_INBOX_UID,
  storage,
} from './firebase';
import { compressImageToDataUrl } from './imageUtils';
import { uploadCompressedImage } from './firestoreService';
import { daysUntilDate, formatCurrency, getOrderUrgency, getTodayISO, isSameDay } from './dateUtils';
import { isGenuineCustomer, type CustomerRowData } from './customerCrm';
import type {
  BakeryBranch,
  BakeryNotification,
  BroadcastAudience,
  BroadcastCampaign,
  BroadcastCampaignKind,
  BroadcastCampaignStatus,
  BulkEnquiry,
  BulkEnquiryStatus,
  CustomCakeEnquiry,
  CustomCakeEnquiryStatus,
  CustomCakeSpec,
  FestivalOccasion,
  KitchenStaff,
  NotificationType,
  Order,
  UserProfile,
} from '../types/bakery';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const ALLOWED_PDF_TYPE = 'application/pdf';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_INLINE_PDF_DATAURL_CHARS = 440000;

export interface UploadedMediaResult {
  mediaType: 'image' | 'pdf';
  mediaUrl: string;
  mediaImageId: string;
  mediaFileName: string;
  mediaMimeType: string;
  storageNotice?: string;
}

export async function uploadBroadcastMedia(
  ownerId: string,
  kind: 'promotion' | 'announcement',
  file: File
): Promise<UploadedMediaResult> {
  const isImage = ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase());
  const isPdf = file.type === ALLOWED_PDF_TYPE || file.name.toLowerCase().endsWith('.pdf');

  if (!isImage && !isPdf) {
    throw new Error('Unsupported file format. Please upload a PNG, JPG, WebP image or a PDF brochure.');
  }

  if (isImage) {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('Image is too large (max 8 MB). Please choose a smaller file.');
    }
    const dataUrl = await compressImageToDataUrl(file, 1080, 0.78);
    const imageId = await uploadCompressedImage(ownerId, kind, dataUrl, file.name);
    return {
      mediaType: 'image',
      mediaUrl: `imgref:${imageId}`,
      mediaImageId: imageId,
      mediaFileName: file.name.slice(0, 160),
      mediaMimeType: 'image/jpeg',
    };
  }

  if (file.size > MAX_PDF_BYTES) {
    throw new Error('PDF brochure exceeds 5 MB limit. Please compress it or upload an image poster.');
  }

  // Try Firebase Storage first for full-size PDF hosting.
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const path = `brochures/${kind}/${Date.now()}_${safeName}`;
  try {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file, { contentType: ALLOWED_PDF_TYPE });
    const downloadUrl = await getDownloadURL(fileRef);
    return {
      mediaType: 'pdf',
      mediaUrl: downloadUrl,
      mediaImageId: '',
      mediaFileName: file.name.slice(0, 160),
      mediaMimeType: ALLOWED_PDF_TYPE,
    };
  } catch (storageErr) {
    // Fallback for small PDFs (<= ~320 KB binary) stored cleanly in Firestore productImages.
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
    if (dataUrl.length <= MAX_INLINE_PDF_DATAURL_CHARS) {
      const imageId = await uploadCompressedImage(ownerId, kind, dataUrl, file.name);
      return {
        mediaType: 'pdf',
        mediaUrl: `imgref:${imageId}`,
        mediaImageId: imageId,
        mediaFileName: file.name.slice(0, 160),
        mediaMimeType: ALLOWED_PDF_TYPE,
        storageNotice:
          'Stored inside Firestore because Firebase Storage rules are not yet enabled for direct PDF uploads.',
      };
    }
    const reason =
      storageErr instanceof Error && storageErr.message
        ? ` (${storageErr.message})`
        : '';
    throw new Error(
      `Large PDF upload requires Firebase Storage rules to be configured${reason}. Please upload a PNG/JPG/WebP brochure poster, a smaller PDF (under 300 KB), or paste an HTTPS brochure URL.`
    );
  }
}

export function parseCampaignBoundMs(
  value: string | undefined,
  bound: 'start' | 'end'
): number | null {
  const raw = (value ?? '').trim();
  if (!raw) return null;

  // Date-only (YYYY-MM-DD): treat start as 00:00:00.000 local, end as 23:59:59.999 local
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return bound === 'start'
      ? new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0).getTime()
      : new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999).getTime();
  }

  // Date + time (YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH:mm:ss) in local time
  const dateTimeMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (dateTimeMatch) {
    const [, y, m, d, hh, mm, ss] = dateTimeMatch;
    return new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      ss ? Number(ss) : 0,
      0
    ).getTime();
  }

  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isCampaignActiveAt(
  campaign: BroadcastCampaign,
  nowMs: number = Date.now()
): boolean {
  if (campaign.status !== 'published' || !campaign.showOnStorefront) {
    return false;
  }
  const scheduledMs = parseCampaignBoundMs(campaign.scheduledFor, 'start');
  if (scheduledMs !== null && nowMs < scheduledMs) {
    return false;
  }
  const validFromMs = parseCampaignBoundMs(campaign.validFrom, 'start');
  if (validFromMs !== null && nowMs < validFromMs) {
    return false;
  }
  const validUntilMs = parseCampaignBoundMs(campaign.validUntil, 'end');
  if (validUntilMs !== null) {
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test((campaign.validUntil ?? '').trim());
    if (isDateOnly ? nowMs > validUntilMs : nowMs >= validUntilMs) {
      return false;
    }
  }
  return true;
}

export function getEffectiveCampaignStatus(
  campaign: BroadcastCampaign,
  nowMs: number = Date.now()
): BroadcastCampaignStatus | 'expired' {
  if (campaign.status === 'published' && campaign.validUntil) {
    const validUntilMs = parseCampaignBoundMs(campaign.validUntil, 'end');
    if (validUntilMs !== null) {
      const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(campaign.validUntil.trim());
      if (isDateOnly ? nowMs > validUntilMs : nowMs >= validUntilMs) {
        return 'expired';
      }
    }
  }
  return campaign.status;
}

export function sortCampaignsNewestFirst(items: BroadcastCampaign[]): BroadcastCampaign[] {
  return [...items].sort(
    (a, b) =>
      (b.publishedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
      (a.publishedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0)
  );
}

export async function fetchAllCampaigns(): Promise<BroadcastCampaign[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'broadcastCampaigns'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BroadcastCampaign, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'broadcastCampaigns');
  }
}

export async function fetchPublishedStorefrontCampaigns(): Promise<BroadcastCampaign[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'broadcastCampaigns'),
        where('status', '==', 'published'),
        where('showOnStorefront', '==', true),
        limit(30)
      )
    );
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BroadcastCampaign, 'id'>),
    }));
    return sortCampaignsNewestFirst(items.filter((c) => isCampaignActiveAt(c)));
  } catch {
    return [];
  }
}

export function subscribeToPublishedStorefrontCampaigns(
  onUpdate: (campaigns: BroadcastCampaign[]) => void,
  onError?: () => void
): Unsubscribe {
  const q = query(
    collection(db, 'broadcastCampaigns'),
    where('status', '==', 'published'),
    where('showOnStorefront', '==', true),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BroadcastCampaign, 'id'>),
      }));
      onUpdate(sortCampaignsNewestFirst(items));
    },
    () => {
      onError?.();
    }
  );
}

export interface SaveCampaignInput {
  existingId?: string;
  wasPublished?: boolean;
  ownerUid: string;
  kind: BroadcastCampaignKind;
  title: string;
  description: string;
  festival?: FestivalOccasion | '';
  offerDetails?: string;
  validFrom?: string;
  validUntil?: string;
  scheduledFor?: string;
  status: BroadcastCampaignStatus;
  audience: BroadcastAudience;
  mediaType: 'none' | 'image' | 'pdf';
  mediaUrl?: string;
  mediaImageId?: string;
  mediaFileName?: string;
  mediaMimeType?: string;
  showOnStorefront: boolean;
  eligibleCustomers: CustomerRowData[];
}

export async function saveBroadcastCampaign(
  input: SaveCampaignInput
): Promise<{
  campaignId: string;
  eligibleCount: number;
  notificationsCreated: number;
  skippedDuplicates: number;
}> {
  const campaignId = input.existingId ?? makeId(input.kind === 'promotion' ? 'promo' : 'ann');
  const campaignRef = doc(db, 'broadcastCampaigns', campaignId);
  const cleanTitle = input.title.trim().slice(0, 140);
  const cleanDesc = input.description.trim().slice(0, 1200);
  const shouldNotify = input.status === 'published' && !input.wasPublished;

  try {
    let eligibleCount = input.eligibleCustomers.length;
    let notificationsCreated = 0;
    let skippedDuplicates = 0;

    if (shouldNotify) {
      const notifType: NotificationType =
        input.kind === 'promotion' ? 'festival_promotion' : 'announcement';
      const existingNotifSnap = await getDocs(
        query(collection(db, 'notifications'), where('productId', '==', campaignId), limit(500))
      );
      const alreadySentUids = new Set<string>();
      existingNotifSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.type === notifType && data.recipientUid) {
          alreadySentUids.add(String(data.recipientUid));
        }
      });

      const toSend = input.eligibleCustomers.filter((row) => !alreadySentUids.has(row.user.uid));
      skippedDuplicates = eligibleCount - toSend.length;

      const summaryParts = [
        input.festival ? `${input.festival}: ` : '',
        input.offerDetails ? `${input.offerDetails} — ` : '',
        cleanDesc,
      ]
        .join('')
        .trim()
        .slice(0, 480);

      for (let i = 0; i < toSend.length; i += 400) {
        const chunk = toSend.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const row of chunk) {
          const dedupeKey = `${notifType}_${campaignId}_${row.user.uid}`;
          const notifRef = doc(db, 'notifications', dedupeKey);
          batch.set(notifRef, {
            recipientUid: row.user.uid,
            recipientRole: 'customer',
            type: notifType,
            title: cleanTitle.slice(0, 160),
            message: summaryParts || cleanTitle,
            productId: campaignId,
            productName: cleanTitle,
            ...(input.mediaType === 'image' && input.mediaUrl && input.mediaUrl.length <= 500
              ? { productImage: input.mediaUrl }
              : {}),
            isRead: false,
            dedupeKey,
            createdAt: serverTimestamp(),
          });
          notificationsCreated += 1;
        }
        await batch.commit();
      }

      // Log into productBroadcasts so Broadcast History shows every campaign consistently.
      await setDoc(doc(db, 'productBroadcasts', campaignId), {
        productId: campaignId,
        productName: cleanTitle,
        ...(input.mediaType === 'image' && input.mediaUrl && input.mediaUrl.length <= 500
          ? { productImage: input.mediaUrl }
          : {}),
        productPrice: 0,
        kind: input.kind,
        audience: input.audience,
        message: summaryParts.slice(0, 500),
        campaignId,
        eligibleCount,
        skippedDuplicates,
        recipientCount: notificationsCreated,
        sentBy: input.ownerUid,
        status: 'sent',
        sentAt: serverTimestamp(),
      });
    }

    const basePayload: Record<string, unknown> = {
      kind: input.kind,
      title: cleanTitle,
      description: cleanDesc,
      festival: (input.festival ?? '').slice(0, 60),
      offerDetails: (input.offerDetails ?? '').trim().slice(0, 500),
      validFrom: (input.validFrom ?? '').slice(0, 20),
      validUntil: (input.validUntil ?? '').slice(0, 20),
      scheduledFor: (input.scheduledFor ?? '').slice(0, 20),
      status: input.status,
      audience: input.audience,
      mediaType: input.mediaType,
      mediaUrl: (input.mediaUrl ?? '').slice(0, 1000),
      mediaImageId: (input.mediaImageId ?? '').slice(0, 128),
      mediaFileName: (input.mediaFileName ?? '').slice(0, 160),
      mediaMimeType: (input.mediaMimeType ?? '').slice(0, 100),
      showOnStorefront: input.showOnStorefront,
      updatedAt: serverTimestamp(),
    };

    if (shouldNotify) {
      basePayload.eligibleCount = eligibleCount;
      basePayload.notificationsCreated = notificationsCreated;
      basePayload.skippedDuplicates = skippedDuplicates;
      basePayload.publishedAt = serverTimestamp();
    }

    if (input.existingId) {
      await updateDoc(campaignRef, basePayload);
    } else {
      await setDoc(campaignRef, {
        ...basePayload,
        eligibleCount: shouldNotify ? eligibleCount : input.eligibleCustomers.length,
        notificationsCreated: shouldNotify ? notificationsCreated : 0,
        skippedDuplicates: shouldNotify ? skippedDuplicates : 0,
        ...(shouldNotify ? { publishedAt: serverTimestamp() } : {}),
        createdBy: input.ownerUid,
        createdAt: serverTimestamp(),
      });
    }

    return {
      campaignId,
      eligibleCount,
      notificationsCreated,
      skippedDuplicates,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `broadcastCampaigns/${campaignId}`);
  }
}

export async function updateCampaignStatus(
  campaignId: string,
  status: BroadcastCampaignStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'broadcastCampaigns', campaignId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `broadcastCampaigns/${campaignId}`);
  }
}

export async function deleteBroadcastCampaign(campaignId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'broadcastCampaigns', campaignId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `broadcastCampaigns/${campaignId}`);
  }
}

export async function fetchNotificationsForProductOrCampaign(
  refId: string,
  typeFilter?: NotificationType
): Promise<BakeryNotification[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('productId', '==', refId), limit(200))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<BakeryNotification, 'id'>) }))
      .filter((n) => (!typeFilter ? true : n.type === typeFilter))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `notifications?productId=${refId}`);
  }
}

// ---------- Bulk & Institutional Cake Enquiries ----------

export async function submitBulkEnquiry(params: {
  customerId: string;
  customerName: string;
  organisationName?: string;
  contactEmail: string;
  contactPhone: string;
  occasion: string;
  requiredWeight: string;
  quantity: number;
  flavour: string;
  shape: string;
  designRequirements: string;
  brandingMessage?: string;
  referenceImageId?: string;
  referenceImageUrl?: string;
  requiredDate: string;
  requiredTime: string;
  fulfillmentType: 'pickup' | 'delivery';
  deliveryAddress?: string;
  branch: BakeryBranch | '';
  additionalInstructions?: string;
}): Promise<{ enquiryId: string; enquiryNumber: string }> {
  const enquiryId = makeId('bulk');
  const enquiryNumber = `BE-${Math.floor(1000 + Math.random() * 9000)}`;

  try {
    await setDoc(doc(db, 'bulkEnquiries', enquiryId), {
      enquiryNumber,
      customerId: params.customerId,
      customerName: params.customerName.trim().slice(0, 120),
      organisationName: (params.organisationName ?? '').trim().slice(0, 140),
      contactEmail: params.contactEmail.trim().slice(0, 160),
      contactPhone: params.contactPhone.trim().slice(0, 32),
      occasion: params.occasion.trim().slice(0, 100),
      requiredWeight: params.requiredWeight.trim().slice(0, 40),
      quantity: Math.max(1, Math.min(1000, Math.floor(Number(params.quantity) || 1))),
      flavour: params.flavour.trim().slice(0, 100),
      shape: params.shape.trim().slice(0, 80),
      designRequirements: params.designRequirements.trim().slice(0, 1000),
      brandingMessage: (params.brandingMessage ?? '').trim().slice(0, 300),
      referenceImageId: (params.referenceImageId ?? '').slice(0, 128),
      referenceImageUrl: (params.referenceImageUrl ?? '').slice(0, 500),
      requiredDate: params.requiredDate,
      requiredTime: params.requiredTime.trim().slice(0, 20),
      fulfillmentType: params.fulfillmentType,
      deliveryAddress: (params.deliveryAddress ?? '').trim().slice(0, 400),
      branch: params.branch,
      additionalInstructions: (params.additionalInstructions ?? '').trim().slice(0, 800),
      status: 'new' as BulkEnquiryStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.customerId !== 'guest') {
      const dedupeKey = `bulk_enquiry_${enquiryId}_${OWNER_INBOX_UID}`;
      await setDoc(doc(db, 'notifications', dedupeKey), {
        recipientUid: OWNER_INBOX_UID,
        recipientRole: 'owner',
        type: 'bulk_enquiry' as NotificationType,
        title: `Bulk Enquiry ${enquiryNumber}: ${params.requiredWeight} ${params.occasion}`.slice(0, 160),
        message: `${params.organisationName ? `${params.organisationName} (` : ''}${params.customerName}${params.organisationName ? ')' : ''} requested ${params.quantity}x ${params.requiredWeight} ${params.flavour} cake for ${params.requiredDate}.`.slice(0, 500),
        orderId: enquiryId,
        orderNumber: enquiryNumber,
        isRead: false,
        dedupeKey,
        createdAt: serverTimestamp(),
      });
    }

    return { enquiryId, enquiryNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `bulkEnquiries/${enquiryId}`);
  }
}

export async function fetchAllBulkEnquiries(): Promise<BulkEnquiry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'bulkEnquiries'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BulkEnquiry, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bulkEnquiries');
  }
}

export async function fetchMyBulkEnquiries(uid: string): Promise<BulkEnquiry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'bulkEnquiries'), where('customerId', '==', uid), limit(30))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<BulkEnquiry, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch {
    return [];
  }
}

export async function updateBulkEnquiryByOwner(
  enquiry: BulkEnquiry,
  patch: {
    status?: BulkEnquiryStatus;
    quotedPrice?: number;
    quotationNote?: string;
    branch?: BakeryBranch | '';
  }
): Promise<void> {
  const ref = doc(db, 'bulkEnquiries', enquiry.id);
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.quotedPrice !== undefined && Number.isFinite(patch.quotedPrice)) {
      payload.quotedPrice = Math.max(0, Math.min(500000, Number(patch.quotedPrice)));
    }
    if (patch.quotationNote !== undefined) {
      payload.quotationNote = patch.quotationNote.trim().slice(0, 600);
    }
    if (patch.branch !== undefined) payload.branch = patch.branch;

    await updateDoc(ref, payload);

    // Notify signed-in customer when status changes to quoted/accepted/rejected
    if (
      patch.status &&
      patch.status !== enquiry.status &&
      ['quoted', 'accepted', 'rejected'].includes(patch.status) &&
      enquiry.customerId &&
      enquiry.customerId !== 'guest'
    ) {
      const dedupeKey = `bulk_status_${enquiry.id}_${patch.status}`;
      const priceText =
        patch.quotedPrice !== undefined && patch.quotedPrice > 0
          ? ` Quoted price: ${formatCurrency(patch.quotedPrice)}.`
          : enquiry.quotedPrice
            ? ` Quoted price: ${formatCurrency(enquiry.quotedPrice)}.`
            : '';
      const noteText = patch.quotationNote ? ` Note: ${patch.quotationNote.trim()}` : '';
      await setDoc(doc(db, 'notifications', dedupeKey), {
        recipientUid: enquiry.customerId,
        recipientRole: 'customer',
        type: 'bulk_enquiry' as NotificationType,
        title: `Bulk Enquiry ${enquiry.enquiryNumber}: ${patch.status.charAt(0).toUpperCase() + patch.status.slice(1)}`.slice(0, 160),
        message: `Your Cake Plus bulk enquiry (${enquiry.requiredWeight}, ${enquiry.occasion}) is now ${patch.status}.${priceText}${noteText}`.slice(0, 500),
        orderId: enquiry.id,
        orderNumber: enquiry.enquiryNumber,
        isRead: false,
        dedupeKey,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bulkEnquiries/${enquiry.id}`);
  }
}

export async function convertBulkEnquiryToConfirmedOrder(
  enquiry: BulkEnquiry,
  ownerProfile: UserProfile
): Promise<{ orderId: string; orderNumber: string }> {
  if (enquiry.status === 'converted' || enquiry.convertedOrderId) {
    throw new Error(
      `This enquiry was already converted to order ${enquiry.convertedOrderNumber || enquiry.convertedOrderId}.`
    );
  }
  if (enquiry.status !== 'accepted') {
    throw new Error('Accept the enquiry before converting it into a confirmed order.');
  }
  const finalPrice = Number(enquiry.quotedPrice ?? 0);
  if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
    throw new Error('Please set a valid quoted price before converting this enquiry to an order.');
  }

  // Deterministic ID guarantees duplicate orders cannot be created even on retry/double-click.
  const orderId = `ord_bulk_${enquiry.id}`;
  const orderNumber = `CPB-${enquiry.enquiryNumber.replace(/^BE-/, '')}`;
  const enquiryRef = doc(db, 'bulkEnquiries', enquiry.id);
  const orderRef = doc(db, 'orders', orderId);

  try {
    await runTransaction(db, async (tx) => {
      const [enqSnap, ordSnap] = await Promise.all([tx.get(enquiryRef), tx.get(orderRef)]);
      if (!enqSnap.exists()) {
        throw new Error('Enquiry record no longer exists.');
      }
      const liveEnq = enqSnap.data() as BulkEnquiry;
      if (liveEnq.convertedOrderId || liveEnq.status === 'converted' || ordSnap.exists()) {
        throw new Error(
          `Order ${liveEnq.convertedOrderNumber || orderNumber} was already created for this enquiry.`
        );
      }

      const displayLabel = liveEnq.organisationName
        ? `${liveEnq.organisationName} — ${liveEnq.occasion} (${liveEnq.requiredWeight} x ${liveEnq.quantity})`
        : `Bulk ${liveEnq.occasion} Cake (${liveEnq.requiredWeight} x ${liveEnq.quantity})`;

      tx.set(orderRef, {
        orderNumber,
        customerId: liveEnq.customerId,
        customerName: (liveEnq.organisationName
          ? `${liveEnq.customerName} (${liveEnq.organisationName})`
          : liveEnq.customerName
        ).slice(0, 100),
        customerEmail: liveEnq.contactEmail.slice(0, 160),
        customerPhone: liveEnq.contactPhone.slice(0, 32),
        orderType: 'custom_guided',
        items: [
          {
            productId: enquiry.id,
            name: displayLabel.slice(0, 120),
            price: finalPrice,
            quantity: 1,
            imageUrl: liveEnq.referenceImageUrl || '',
            weight: liveEnq.requiredWeight,
          },
        ],
        customCake: {
          method: liveEnq.referenceImageId ? 'upload' : 'guided',
          occasion: liveEnq.occasion,
          shape: liveEnq.shape,
          flavour: liveEnq.flavour,
          size: `${liveEnq.quantity} cake(s)`,
          weight: liveEnq.requiredWeight,
          designStyle: liveEnq.designRequirements.slice(0, 300),
          messageOnCake: (liveEnq.brandingMessage ?? '').slice(0, 160),
          additionalInstructions: (liveEnq.additionalInstructions ?? '').slice(0, 400),
          ...(liveEnq.referenceImageId ? { referenceImageId: liveEnq.referenceImageId } : {}),
          ...(liveEnq.referenceImageUrl ? { referenceImageUrl: liveEnq.referenceImageUrl } : {}),
          estimatedPrice: finalPrice,
          quoteStatus: 'confirmed',
          confirmedPrice: finalPrice,
          quoteNote: (liveEnq.quotationNote ?? '').slice(0, 300),
        },
        fulfillmentType: liveEnq.fulfillmentType,
        deliveryAddress:
          liveEnq.fulfillmentType === 'delivery'
            ? (liveEnq.deliveryAddress ?? '').slice(0, 400)
            : `Cake Plus Pickup — ${liveEnq.branch || 'Tiruppur'}`,
        deliveryDate: liveEnq.requiredDate,
        deliveryTime: liveEnq.requiredTime,
        prepDeadline: liveEnq.requiredDate,
        subtotal: finalPrice,
        deliveryFee: 0,
        total: finalPrice,
        paymentMethod: liveEnq.fulfillmentType === 'delivery' ? 'cash_on_delivery' : 'pay_on_pickup',
        paymentStatus: 'pending',
        status: 'Order Confirmed',
        assignedStaffId: '',
        assignedStaffUid: '',
        assignedStaffName: '',
        branch: liveEnq.branch || '',
        assignedByUid: ownerProfile.uid,
        assignedByName: ownerProfile.name.slice(0, 100),
        kitchenNotes: `Converted from Bulk Enquiry ${liveEnq.enquiryNumber}. ${liveEnq.quotationNote ?? ''}`.trim().slice(0, 600),
        reminderSentTwoDays: false,
        bulkEnquiryId: enquiry.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(enquiryRef, {
        status: 'converted',
        convertedOrderId: orderId,
        convertedOrderNumber: orderNumber,
        updatedAt: serverTimestamp(),
      });
    });

    // Notify signed-in customer after atomic commit
    if (enquiry.customerId && enquiry.customerId !== 'guest') {
      const dedupeKey = `bulk_converted_${enquiry.id}`;
      await setDoc(doc(db, 'notifications', dedupeKey), {
        recipientUid: enquiry.customerId,
        recipientRole: 'customer',
        type: 'order_status' as NotificationType,
        title: `Bulk Order Confirmed: ${orderNumber}`.slice(0, 160),
        message: `Your accepted bulk enquiry ${enquiry.enquiryNumber} is now confirmed order ${orderNumber} (${formatCurrency(finalPrice)}) due ${enquiry.requiredDate}.`.slice(0, 500),
        orderId,
        orderNumber,
        isRead: false,
        dedupeKey,
        createdAt: serverTimestamp(),
      });
    }

    return { orderId, orderNumber };
  } catch (err) {
    if (err instanceof Error && (err.message.includes('already') || err.message.includes('Accept'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `bulkEnquiries/${enquiry.id}/convert`);
  }
}

// ---------- Guest / Public Custom Cake Enquiries ----------

export async function submitCustomCakeEnquiry(params: {
  customerId: string;
  customerName: string;
  contactEmail: string;
  contactPhone: string;
  isGuest: boolean;
  customCake: CustomCakeSpec;
  fulfillmentType: 'pickup' | 'delivery';
  deliveryAddress?: string;
  deliveryDate: string;
  deliveryTime: string;
}): Promise<{ enquiryId: string; enquiryNumber: string }> {
  const enquiryId = makeId('cce');
  const enquiryNumber = `CCE-${Math.floor(1000 + Math.random() * 9000)}`;

  try {
    await setDoc(doc(db, 'customCakeEnquiries', enquiryId), {
      enquiryNumber,
      customerId: params.customerId,
      customerName: params.customerName.trim().slice(0, 120),
      contactEmail: params.contactEmail.trim().slice(0, 160),
      contactPhone: params.contactPhone.trim().slice(0, 32),
      isGuest: Boolean(params.isGuest),
      customCake: params.customCake,
      fulfillmentType: params.fulfillmentType,
      deliveryAddress: (params.deliveryAddress ?? '').trim().slice(0, 400),
      deliveryDate: params.deliveryDate,
      deliveryTime: params.deliveryTime.trim().slice(0, 20),
      status: 'new' as CustomCakeEnquiryStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { enquiryId, enquiryNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `customCakeEnquiries/${enquiryId}`);
  }
}

export async function fetchAllCustomCakeEnquiries(): Promise<CustomCakeEnquiry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'customCakeEnquiries'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomCakeEnquiry, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'customCakeEnquiries');
  }
}

export async function updateCustomCakeEnquiryByOwner(
  enquiry: CustomCakeEnquiry,
  patch: {
    status?: CustomCakeEnquiryStatus;
    quotedPrice?: number;
    quotationNote?: string;
  }
): Promise<void> {
  const ref = doc(db, 'customCakeEnquiries', enquiry.id);
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.quotedPrice !== undefined && Number.isFinite(patch.quotedPrice)) {
      payload.quotedPrice = Math.max(0, Math.min(500000, Number(patch.quotedPrice)));
    }
    if (patch.quotationNote !== undefined) {
      payload.quotationNote = patch.quotationNote.trim().slice(0, 600);
    }
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customCakeEnquiries/${enquiry.id}`);
  }
}

// ---------- Analytics & Reports (100% real Firestore data) ----------

const PAYMENT_METHOD_LABELS: Record<Order['paymentMethod'], string> = {
  cash_on_delivery: 'Cash on Delivery',
  pay_on_pickup: 'Pay on Pickup',
  card_confirmed: 'Card Confirmed',
  online_razorpay_test: 'Online (Razorpay Test)',
};

export function isRecognisedRevenueOrder(order: Order): boolean {
  return order.status !== 'Rejected' && order.paymentStatus === 'paid';
}

export function computeSalesReports(orders: Order[]) {
  const recognised = orders.filter(isRecognisedRevenueOrder);
  const unpaidActive = orders.filter(
    (o) => o.status !== 'Rejected' && o.paymentStatus === 'pending'
  );
  const cancelledTotal = orders
    .filter((o) => o.status === 'Rejected')
    .reduce((s, o) => s + (o.total || 0), 0);
  const refundedTotal = orders
    .filter((o) => o.paymentStatus === 'refunded')
    .reduce((s, o) => s + (o.total || 0), 0);

  const totalRecognisedSales = recognised.reduce((s, o) => s + (o.total || 0), 0);
  const pendingUnpaidValue = unpaidActive.reduce((s, o) => s + (o.total || 0), 0);

  const now = new Date();
  const dailySeries = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6 - idx));
    const dayPaid = recognised.filter((o) => isSameDay(o.createdAt, d));
    return {
      label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
      sales: dayPaid.reduce((s, o) => s + (o.total || 0), 0),
      orders: dayPaid.length,
    };
  });

  const weeklySeries = [3, 2, 1, 0].map((w) => {
    const start = new Date(now);
    start.setDate(now.getDate() - (w + 1) * 7);
    const end = new Date(now);
    end.setDate(now.getDate() - w * 7);
    const weekPaid = recognised.filter((o) => {
      if (!o.createdAt) return false;
      const t = o.createdAt.toDate().getTime();
      return t > start.getTime() && t <= end.getTime();
    });
    return {
      label: w === 0 ? 'This Week' : `${w}w Ago`,
      sales: weekPaid.reduce((s, o) => s + (o.total || 0), 0),
      orders: weekPaid.length,
    };
  });

  const monthlyMap = new Map<string, { label: string; sales: number; orders: number; sortKey: number }>();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, {
      label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      sales: 0,
      orders: 0,
      sortKey: d.getTime(),
    });
  }
  recognised.forEach((o) => {
    if (!o.createdAt) return;
    const dt = o.createdAt.toDate();
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const bucket = monthlyMap.get(key);
    if (bucket) {
      bucket.sales += o.total || 0;
      bucket.orders += 1;
    }
  });
  const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) => a.sortKey - b.sortKey);

  const branchBuckets: Record<string, { branch: string; sales: number; orders: number }> = {
    Nallur: { branch: 'Nallur', sales: 0, orders: 0 },
    Pooluvapatti: { branch: 'Pooluvapatti', sales: 0, orders: 0 },
    'Sathya Colony': { branch: 'Sathya Colony', sales: 0, orders: 0 },
    Unassigned: { branch: 'Unassigned', sales: 0, orders: 0 },
  };
  recognised.forEach((o) => {
    const key = o.branch && branchBuckets[o.branch] ? o.branch : 'Unassigned';
    branchBuckets[key].sales += o.total || 0;
    branchBuckets[key].orders += 1;
  });

  const paymentMap = new Map<string, { method: string; sales: number; count: number }>();
  recognised.forEach((o) => {
    const label = PAYMENT_METHOD_LABELS[o.paymentMethod] || o.paymentMethod;
    const existing = paymentMap.get(label) ?? { method: label, sales: 0, count: 0 };
    existing.sales += o.total || 0;
    existing.count += 1;
    paymentMap.set(label, existing);
  });

  return {
    totalRecognisedSales,
    recognisedCount: recognised.length,
    pendingUnpaidValue,
    unpaidCount: unpaidActive.length,
    cancelledTotal,
    refundedTotal,
    dailySeries,
    weeklySeries,
    monthlySeries,
    byBranch: Object.values(branchBuckets),
    byPaymentMethod: Array.from(paymentMap.values()).sort((a, b) => b.sales - a.sales),
  };
}

export function computeOrderReports(
  orders: Order[],
  users: UserProfile[],
  staff: KitchenStaff[],
  ownerUid: string
) {
  const statusCounts = {
    pending: 0,
    confirmed: 0,
    preparing: 0,
    ready: 0,
    completed: 0,
    cancelled: 0,
  };
  let customCakeOrders = 0;
  const branchCounts: Record<string, number> = {
    Nallur: 0,
    Pooluvapatti: 0,
    'Sathya Colony': 0,
    Unassigned: 0,
  };

  orders.forEach((o) => {
    if (o.status === 'Order Received') statusCounts.pending += 1;
    else if (o.status === 'Confirmed' || o.status === 'Order Confirmed') statusCounts.confirmed += 1;
    else if (o.status === 'Preparation Started' || o.status === 'Preparing' || o.status === 'In Progress' || o.status === 'Preparation Completed')
      statusCounts.preparing += 1;
    else if (o.status === 'Ready for Pickup / Delivery' || o.status === 'Ready for Pickup / Out for Delivery' || o.status === 'Out for Delivery')
      statusCounts.ready += 1;
    else if (o.status === 'Completed') statusCounts.completed += 1;
    else if (o.status === 'Rejected') statusCounts.cancelled += 1;

    if (o.orderType !== 'catalog') customCakeOrders += 1;
    const bKey = o.branch && branchCounts[o.branch] !== undefined ? o.branch : 'Unassigned';
    branchCounts[bKey] += 1;
  });

  // New vs repeat customer orders (based on genuine customers with valid non-rejected orders)
  const genuineSet = new Set(
    users.filter((u) => isGenuineCustomer(u, staff, ownerUid)).map((u) => u.uid)
  );
  const perCustomerOrderCount = new Map<string, number>();
  orders
    .filter((o) => o.status !== 'Rejected')
    .forEach((o) => {
      perCustomerOrderCount.set(o.customerId, (perCustomerOrderCount.get(o.customerId) ?? 0) + 1);
    });

  let newCustomerOrders = 0;
  let repeatCustomerOrders = 0;
  orders
    .filter((o) => o.status !== 'Rejected')
    .forEach((o) => {
      const count = perCustomerOrderCount.get(o.customerId) ?? 0;
      if (!genuineSet.size || genuineSet.has(o.customerId)) {
        if (count >= 2) repeatCustomerOrders += 1;
        else newCustomerOrders += 1;
      }
    });

  return {
    total: orders.length,
    ...statusCounts,
    customCakeOrders,
    byBranch: Object.entries(branchCounts).map(([branch, count]) => ({ branch, count })),
    newCustomerOrders,
    repeatCustomerOrders,
  };
}

export function computeFulfillmentReports(orders: Order[]) {
  const nonRejected = orders.filter((o) => o.status !== 'Rejected');
  const awaitingPrep = nonRejected.filter(
    (o) => o.status === 'Order Received' || o.status === 'Confirmed' || o.status === 'Order Confirmed'
  );
  const beingPrepared = nonRejected.filter(
    (o) => o.status === 'Preparation Started' || o.status === 'Preparing' || o.status === 'In Progress'
  );
  const prepCompleted = nonRejected.filter((o) => o.status === 'Preparation Completed');
  const readyForPickup = nonRejected.filter(
    (o) =>
      o.fulfillmentType === 'pickup' &&
      (o.status === 'Ready for Pickup / Delivery' || o.status === 'Ready for Pickup / Out for Delivery')
  );
  const outForDelivery = nonRejected.filter(
    (o) =>
      o.status === 'Out for Delivery' ||
      (o.fulfillmentType === 'delivery' &&
        (o.status === 'Ready for Pickup / Delivery' || o.status === 'Ready for Pickup / Out for Delivery'))
  );
  const completed = nonRejected.filter((o) => o.status === 'Completed');
  const delayed = nonRejected.filter((o) => o.status !== 'Completed' && daysUntilDate(o.deliveryDate) < 0);

  const branchPerf: Record<
    string,
    { branch: string; total: number; completed: number; active: number; delayed: number }
  > = {
    Nallur: { branch: 'Nallur', total: 0, completed: 0, active: 0, delayed: 0 },
    Pooluvapatti: { branch: 'Pooluvapatti', total: 0, completed: 0, active: 0, delayed: 0 },
    'Sathya Colony': { branch: 'Sathya Colony', total: 0, completed: 0, active: 0, delayed: 0 },
    Unassigned: { branch: 'Unassigned', total: 0, completed: 0, active: 0, delayed: 0 },
  };
  nonRejected.forEach((o) => {
    const k = o.branch && branchPerf[o.branch] ? o.branch : 'Unassigned';
    branchPerf[k].total += 1;
    if (o.status === 'Completed') {
      branchPerf[k].completed += 1;
    } else {
      branchPerf[k].active += 1;
      if (daysUntilDate(o.deliveryDate) < 0) branchPerf[k].delayed += 1;
    }
  });

  return {
    awaitingPrep: awaitingPrep.length,
    beingPrepared: beingPrepared.length,
    prepCompleted: prepCompleted.length,
    readyForPickup: readyForPickup.length,
    outForDelivery: outForDelivery.length,
    completed: completed.length,
    delayed: delayed.length,
    delayedOrders: delayed,
    byBranch: Object.values(branchPerf),
  };
}

export function computeAlertsReport(orders: Order[]) {
  const active = orders.filter((o) => o.status !== 'Completed' && o.status !== 'Rejected');
  const dueWithinTwoDays = active.filter((o) => {
    const u = getOrderUrgency(o);
    return u === 'today' || u === 'due_soon';
  });
  const overduePrep = active.filter((o) => {
    const u = getOrderUrgency(o);
    const prepPast = o.prepDeadline ? daysUntilDate(o.prepDeadline) < 0 : false;
    return u === 'overdue' || prepPast;
  });
  const missingPrepUpdates = active.filter((o) => {
    const days = daysUntilDate(o.deliveryDate);
    const stillEarly =
      o.status === 'Order Received' ||
      o.status === 'Confirmed' ||
      o.status === 'Order Confirmed';
    return days <= 1 && stillEarly;
  });
  const unassignedOrders = active.filter((o) => {
    const hasTeam = (o.assignedMembers?.length ?? 0) > 0;
    return !o.assignedStaffId && !o.assignedStaffUid && !hasTeam;
  });
  const pendingCustomConfirmations = active.filter(
    (o) => o.orderType !== 'catalog' && o.customCake?.quoteStatus === 'pending_quote'
  );

  return {
    dueWithinTwoDays,
    overduePrep,
    missingPrepUpdates,
    unassignedOrders,
    pendingCustomConfirmations,
  };
}
