import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  BellRing,
  Building2,
  CheckCircle2,
  Eye,
  FileText,
  History,
  ImagePlus,
  Mail,
  Pencil,
  Phone,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  convertBulkEnquiryToConfirmedOrder,
  deleteBroadcastCampaign,
  fetchNotificationsForProductOrCampaign,
  getEffectiveCampaignStatus,
  parseCampaignBoundMs,
  saveBroadcastCampaign,
  submitBulkEnquiry,
  updateBulkEnquiryByOwner,
  updateCampaignStatus,
  updateCustomCakeEnquiryByOwner,
  uploadBroadcastMedia,
} from '../lib/broadcastService';
import type { CustomerRowData } from '../lib/customerCrm';
import {
  addDaysISO,
  formatCampaignDateTime,
  formatCurrency,
  formatShortDate,
  formatTimestamp,
} from '../lib/dateUtils';
import { fetchImageById, uploadCompressedImage } from '../lib/firestoreService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import {
  BAKERY_BRANCHES,
  FESTIVAL_OCCASIONS,
  type BakeryBranch,
  type BakeryNotification,
  type BroadcastAudience,
  type BroadcastCampaign,
  type BroadcastCampaignKind,
  type BroadcastCampaignStatus,
  type BulkEnquiry,
  type BulkEnquiryStatus,
  type CustomCakeEnquiry,
  type CustomCakeEnquiryStatus,
  type FestivalOccasion,
  type ProductBroadcast,
  type UserProfile,
} from '../types/bakery';
import { SafeImage } from './SafeImage';

export type BroadcastSection =
  | 'new_products'
  | 'promotions'
  | 'custom_enquiries'
  | 'bulk_enquiries'
  | 'history';

interface OwnerBroadcastsPanelProps {
  ownerProfile: UserProfile;
  customerRows: CustomerRowData[];
  broadcasts: ProductBroadcast[];
  campaigns: BroadcastCampaign[];
  bulkEnquiries: BulkEnquiry[];
  customCakeEnquiries?: CustomCakeEnquiry[];
  initialSection?: BroadcastSection;
  initialAudience?: BroadcastAudience;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onSendOfferBroadcast: (params: {
    audience: BroadcastAudience;
    title: string;
    message: string;
  }) => Promise<void>;
  onNavigateToOrder?: (orderId: string) => void;
}

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]',
  scheduled: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  published: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  expired: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
  archived: 'bg-[#F9FAFB] text-[#6B7280] border-[#E5E7EB]',
  sent: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  partial: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  new: 'bg-[#FFF0F3] text-[#E34F4D] border-[#F4C4CF]',
  reviewing: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  quoted: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  accepted: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  rejected: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  converted: 'bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]',
  pending: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  not_configured: 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]',
  no_recipients: 'bg-[#F9FAFB] text-[#6B7280] border-[#E5E7EB]',
  failed: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
};

function formatEmailStatusBadge(b: ProductBroadcast): {
  label: string;
  badgeClass: string;
  detail?: string;
} | null {
  if (!b.emailStatus) return null;
  const sent = b.emailSentCount ?? 0;
  const failed = b.emailFailedCount ?? 0;
  const skipped = b.emailSkippedInvalidCount ?? 0;
  const invalidNote = skipped > 0 ? `${skipped} invalid skipped` : undefined;
  switch (b.emailStatus) {
    case 'sent':
      return {
        label: `Sent (${sent})`,
        badgeClass: STATUS_BADGE.sent,
        detail: invalidNote,
      };
    case 'partial':
      return {
        label: `Partial (${sent}/${sent + failed})`,
        badgeClass: STATUS_BADGE.partial,
        detail: `${failed} failed${invalidNote ? `, ${invalidNote}` : ''}`,
      };
    case 'failed':
      return {
        label: failed > 0 ? `Failed (${failed})` : 'Failed',
        badgeClass: STATUS_BADGE.failed,
        detail: b.emailMessage || invalidNote,
      };
    case 'not_configured':
      return {
        label: 'Not Configured',
        badgeClass: STATUS_BADGE.not_configured,
        detail: b.emailMessage || 'Set RESEND_API_KEY and EMAIL_FROM',
      };
    case 'no_recipients':
      return {
        label: 'No Recipients',
        badgeClass: STATUS_BADGE.no_recipients,
        detail: invalidNote || b.emailMessage,
      };
    case 'pending':
      return {
        label: 'Pending',
        badgeClass: STATUS_BADGE.pending,
      };
    default:
      return null;
  }
}

const AUDIENCE_LABELS: Record<BroadcastAudience, string> = {
  all_customers: 'All Subscribed Customers',
  VIP: 'VIP Customers',
  Repeat: 'Repeat Customers',
  Regular: 'Regular Customers',
  New: 'New Customers',
};

export function OwnerBroadcastsPanel({
  ownerProfile,
  customerRows,
  broadcasts,
  campaigns,
  bulkEnquiries,
  customCakeEnquiries = [],
  initialSection = 'new_products',
  initialAudience = 'all_customers',
  onRefresh,
  onToast,
  onSendOfferBroadcast,
  onNavigateToOrder,
}: OwnerBroadcastsPanelProps) {
  const [section, setSection] = useState<BroadcastSection>(initialSection);

  // Sync if Owner jumped here from Customers tab
  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);

  // Quick Offer Broadcast state (used from Customers CRM "Send Offer" flow)
  const [offerAudience, setOfferAudience] = useState<BroadcastAudience>(initialAudience);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);

  useEffect(() => {
    setOfferAudience(initialAudience);
  }, [initialAudience]);

  // New Product Notification inspection modal
  const [inspectingBroadcast, setInspectingBroadcast] = useState<{
    id: string;
    title: string;
    type?: BakeryNotification['type'];
  } | null>(null);
  const [inspectedNotifs, setInspectedNotifs] = useState<BakeryNotification[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  // Festival Promotion Editor modal
  const [showCampaignForm, setShowCampaignForm] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<BroadcastCampaign | null>(null);
  const [cKind, setCKind] = useState<BroadcastCampaignKind>('promotion');
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cFestival, setCFestival] = useState<FestivalOccasion | ''>('Christmas');
  const [cOfferDetails, setCOfferDetails] = useState('');
  const [cValidFrom, setCValidFrom] = useState('');
  const [cValidUntil, setCValidUntil] = useState('');
  const [cScheduledFor, setCScheduledFor] = useState('');
  const [confirmDeletePromoId, setConfirmDeletePromoId] = useState<string | null>(null);
  const [deletingPromoId, setDeletingPromoId] = useState<string | null>(null);
  const [cAudience, setCAudience] = useState<BroadcastAudience>('all_customers');
  const [cStatus, setCStatus] = useState<BroadcastCampaignStatus>('draft');
  const [cShowOnStorefront, setCShowOnStorefront] = useState(true);
  const [cMediaType, setCMediaType] = useState<'none' | 'image' | 'pdf'>('none');
  const [cMediaUrl, setCMediaUrl] = useState('');
  const [cMediaImageId, setCMediaImageId] = useState('');
  const [cMediaFileName, setCMediaFileName] = useState('');
  const [cMediaMimeType, setCMediaMimeType] = useState('');
  const [cUploading, setCUploading] = useState(false);
  const [cSaving, setCSaving] = useState(false);
  const [cError, setCError] = useState<string | null>(null);
  const [cStorageNotice, setCStorageNotice] = useState<string | null>(null);
  const [promoFilter, setPromoFilter] = useState<'all' | 'published' | 'scheduled' | 'expired' | 'draft' | 'archived'>('all');

  // Preview brochure modal
  const [previewCampaign, setPreviewCampaign] = useState<BroadcastCampaign | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Bulk Enquiries state
  const [enquiryFilter, setEnquiryFilter] = useState<'all' | BulkEnquiryStatus>('all');
  const [selectedEnquiry, setSelectedEnquiry] = useState<BulkEnquiry | null>(null);
  const [qStatus, setQStatus] = useState<BulkEnquiryStatus>('reviewing');
  const [qPrice, setQPrice] = useState('');
  const [qNote, setQNote] = useState('');
  const [qBranch, setQBranch] = useState<BakeryBranch | ''>('Pooluvapatti');
  const [qSaving, setQSaving] = useState(false);
  const [qConverting, setQConverting] = useState(false);
  const [selectedCustomEnquiry, setSelectedCustomEnquiry] = useState<CustomCakeEnquiry | null>(null);
  const [ceStatus, setCeStatus] = useState<CustomCakeEnquiryStatus>('reviewing');
  const [cePrice, setCePrice] = useState('');
  const [ceNote, setCeNote] = useState('');
  const [ceSaving, setCeSaving] = useState(false);
  const [customEnquiryFilter, setCustomEnquiryFilter] = useState<'all' | CustomCakeEnquiryStatus>('all');
  const [showNewEnquiryForm, setShowNewEnquiryForm] = useState(false);
  const [eName, setEName] = useState('');
  const [eOrg, setEOrg] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eOccasion, setEOccasion] = useState('Christmas');
  const [eWeight, setEWeight] = useState('25 KG');
  const [eQty, setEQty] = useState('1');
  const [eFlavour, setEFlavour] = useState('Chocolate Truffle');
  const [eShape, setEShape] = useState('Rectangular');
  const [eDesign, setEDesign] = useState('');
  const [eBrandMsg, setEBrandMsg] = useState('');
  const [eDate, setEDate] = useState(addDaysISO(7));
  const [eTime, setETime] = useState('11:00 AM');
  const [eFulfillment, setEFulfillment] = useState<'pickup' | 'delivery'>('delivery');
  const [eAddress, setEAddress] = useState('');
  const [eBranch, setEBranch] = useState<BakeryBranch>('Pooluvapatti');
  const [eInstructions, setEInstructions] = useState('');
  const [eRefPreview, setERefPreview] = useState<string | null>(null);
  const [eRefFileName, setERefFileName] = useState('');
  const [eCreating, setECreating] = useState(false);

  const productBroadcasts = useMemo(
    () => broadcasts.filter((b) => !b.kind || b.kind === 'product'),
    [broadcasts]
  );

  const getEligibleForAudience = (aud: BroadcastAudience) => {
    const matched =
      aud === 'all_customers'
        ? customerRows
        : customerRows.filter((c) => c.segment === aud);
    const eligible = matched.filter((c) => c.user.notifyNewProducts !== false);
    return { matched, eligible, mutedCount: matched.length - eligible.length };
  };

  const offerAudienceStats = useMemo(
    () => getEligibleForAudience(offerAudience),
    [customerRows, offerAudience]
  );
  const campaignAudienceStats = useMemo(
    () => getEligibleForAudience(cAudience),
    [customerRows, cAudience]
  );

  const promotions = useMemo(
    () => campaigns.filter((c) => c.kind === 'promotion'),
    [campaigns]
  );

  const filteredPromotions = useMemo(() => {
    if (promoFilter === 'all') return promotions;
    return promotions.filter((p) => getEffectiveCampaignStatus(p) === promoFilter);
  }, [promotions, promoFilter]);

  const filteredEnquiries = useMemo(() => {
    if (enquiryFilter === 'all') return bulkEnquiries;
    return bulkEnquiries.filter((e) => e.status === enquiryFilter);
  }, [bulkEnquiries, enquiryFilter]);

  const filteredCustomEnquiries = useMemo(() => {
    if (customEnquiryFilter === 'all') return customCakeEnquiries;
    return customCakeEnquiries.filter((e) => e.status === customEnquiryFilter);
  }, [customCakeEnquiries, customEnquiryFilter]);

  const openCustomEnquiryModal = (enq: CustomCakeEnquiry) => {
    setSelectedCustomEnquiry(enq);
    setCeStatus(enq.status);
    setCePrice(enq.quotedPrice ? String(enq.quotedPrice) : '');
    setCeNote(enq.quotationNote ?? '');
  };

  const handleUpdateCustomEnquiry = async (overrideStatus?: CustomCakeEnquiryStatus) => {
    if (!selectedCustomEnquiry) return;
    setCeSaving(true);
    try {
      const nextStatus = overrideStatus ?? ceStatus;
      await updateCustomCakeEnquiryByOwner(selectedCustomEnquiry, {
        status: nextStatus,
        ...(cePrice.trim() !== '' ? { quotedPrice: Number(cePrice) || 0 } : {}),
        quotationNote: ceNote,
      });
      await onRefresh();
      setSelectedCustomEnquiry((prev) =>
        prev
          ? {
              ...prev,
              status: nextStatus,
              ...(cePrice.trim() !== '' ? { quotedPrice: Number(cePrice) || 0 } : {}),
              quotationNote: ceNote.trim(),
            }
          : null
      );
      setCeStatus(nextStatus);
      onToast(`Updated custom enquiry ${selectedCustomEnquiry.enquiryNumber}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update custom enquiry.');
    } finally {
      setCeSaving(false);
    }
  };

  useEffect(() => {
    if (!previewCampaign) {
      setPreviewUrl(null);
      return;
    }
    if (!previewCampaign.mediaUrl) {
      setPreviewUrl(null);
      return;
    }
    if (previewCampaign.mediaUrl.startsWith('imgref:')) {
      void fetchImageById(previewCampaign.mediaUrl.slice(7)).then(setPreviewUrl);
    } else {
      setPreviewUrl(previewCampaign.mediaUrl);
    }
  }, [previewCampaign]);

  const openInspectNotifs = async (
    id: string,
    title: string,
    type?: BakeryNotification['type']
  ) => {
    setInspectingBroadcast({ id, title, type });
    setInspectedNotifs([]);
    setLoadingNotifs(true);
    try {
      const list = await fetchNotificationsForProductOrCampaign(id, type);
      setInspectedNotifs(list);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load notification records.');
    } finally {
      setLoadingNotifs(false);
    }
  };

  const openCampaignModal = (
    _kind: 'promotion',
    existing?: BroadcastCampaign
  ) => {
    setEditingCampaign(existing ?? null);
    setCKind('promotion');
    setCTitle(existing?.title ?? '');
    setCDesc(existing?.description ?? '');
    setCFestival(existing?.festival ?? 'Christmas');
    setCOfferDetails(existing?.offerDetails ?? '');
    setCValidFrom(
      existing?.validFrom
        ? existing.validFrom.includes('T')
          ? existing.validFrom.slice(0, 16)
          : `${existing.validFrom}T00:00`
        : ''
    );
    setCValidUntil(
      existing?.validUntil
        ? existing.validUntil.includes('T')
          ? existing.validUntil.slice(0, 16)
          : `${existing.validUntil}T23:59`
        : ''
    );
    setCScheduledFor(
      existing?.scheduledFor
        ? existing.scheduledFor.includes('T')
          ? existing.scheduledFor.slice(0, 16)
          : `${existing.scheduledFor}T00:00`
        : ''
    );
    setCAudience(existing?.audience ?? 'all_customers');
    setCStatus(existing?.status ?? 'draft');
    setCShowOnStorefront(existing?.showOnStorefront ?? true);
    setCMediaType(existing?.mediaType ?? 'none');
    setCMediaUrl(existing?.mediaUrl ?? '');
    setCMediaImageId(existing?.mediaImageId ?? '');
    setCMediaFileName(existing?.mediaFileName ?? '');
    setCMediaMimeType(existing?.mediaMimeType ?? '');
    setCError(null);
    setCStorageNotice(null);
    setShowCampaignForm(true);
  };

  const handleCampaignFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCError(null);
    setCStorageNotice(null);
    setCUploading(true);
    try {
      const result = await uploadBroadcastMedia(ownerProfile.uid, cKind, file);
      setCMediaType(result.mediaType);
      setCMediaUrl(result.mediaUrl);
      setCMediaImageId(result.mediaImageId);
      setCMediaFileName(result.mediaFileName);
      setCMediaMimeType(result.mediaMimeType);
      if (result.storageNotice) setCStorageNotice(result.storageNotice);
      onToast(`Attached ${result.mediaFileName}.`);
    } catch (err) {
      setCError(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setCUploading(false);
    }
  };

  const handleSaveCampaign = async (e: FormEvent, overrideStatus?: BroadcastCampaignStatus) => {
    e.preventDefault();
    const targetStatus = overrideStatus ?? cStatus;
    if (!cTitle.trim() || !cDesc.trim()) {
      setCError('Please enter both a title and description.');
      return;
    }
    const startMs = parseCampaignBoundMs(cValidFrom, 'start');
    const endMs = parseCampaignBoundMs(cValidUntil, 'end');
    if (startMs !== null && endMs !== null && endMs < startMs) {
      setCError('Valid Until date/time cannot be earlier than Valid From date/time.');
      return;
    }
    setCError(null);
    setCSaving(true);
    try {
      const res = await saveBroadcastCampaign({
        existingId: editingCampaign?.id,
        wasPublished: editingCampaign?.status === 'published',
        ownerUid: ownerProfile.uid,
        kind: cKind,
        title: cTitle,
        description: cDesc,
        festival: cKind === 'promotion' ? cFestival : '',
        offerDetails: cKind === 'promotion' ? cOfferDetails : '',
        validFrom: cValidFrom,
        validUntil: cValidUntil,
        scheduledFor: targetStatus === 'scheduled' ? cScheduledFor : '',
        status: targetStatus,
        audience: cAudience,
        mediaType: cMediaType,
        mediaUrl: cMediaUrl,
        mediaImageId: cMediaImageId,
        mediaFileName: cMediaFileName,
        mediaMimeType: cMediaMimeType,
        showOnStorefront: cShowOnStorefront,
        eligibleCustomers: campaignAudienceStats.eligible,
      });
      await onRefresh();
      setShowCampaignForm(false);
      if (targetStatus === 'published' && editingCampaign?.status !== 'published') {
        onToast(
          `Published! Created ${res.notificationsCreated} notification(s) (${res.skippedDuplicates} duplicates skipped).`
        );
      } else {
        onToast(`Saved promotion as ${targetStatus}.`);
      }
    } catch (err) {
      setCError(err instanceof Error ? err.message : 'Unable to save campaign.');
    } finally {
      setCSaving(false);
    }
  };

  const handleQuickArchiveCampaign = async (c: BroadcastCampaign) => {
    try {
      await updateCampaignStatus(c.id, 'archived');
      await onRefresh();
      onToast(`Cancelled "${c.title}". It is no longer shown to customers.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to cancel promotion.');
    }
  };

  const handleDeleteCampaign = async (c: BroadcastCampaign) => {
    setDeletingPromoId(c.id);
    try {
      await deleteBroadcastCampaign(c.id);
      setConfirmDeletePromoId(null);
      if (previewCampaign?.id === c.id) setPreviewCampaign(null);
      await onRefresh();
      onToast(`Deleted "${c.title}".`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to delete promotion.');
    } finally {
      setDeletingPromoId(null);
    }
  };

  const handleQuickOfferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim() || !offerMessage.trim()) {
      onToast('Please enter both an offer title and message.');
      return;
    }
    if (offerAudienceStats.eligible.length === 0) {
      onToast('No subscribed customers in the selected group.');
      return;
    }
    setSendingOffer(true);
    try {
      await onSendOfferBroadcast({
        audience: offerAudience,
        title: offerTitle,
        message: offerMessage,
      });
      setOfferTitle('');
      setOfferMessage('');
    } finally {
      setSendingOffer(false);
    }
  };

  const openEnquiryModal = (enq: BulkEnquiry) => {
    setSelectedEnquiry(enq);
    setQStatus(enq.status === 'new' ? 'reviewing' : enq.status);
    setQPrice(enq.quotedPrice !== undefined ? String(enq.quotedPrice) : '');
    setQNote(enq.quotationNote ?? '');
    setQBranch(enq.branch || 'Pooluvapatti');
  };

  const handleUpdateEnquiry = async (nextStatus?: BulkEnquiryStatus) => {
    if (!selectedEnquiry) return;
    const statusToSave = nextStatus ?? qStatus;
    const parsedPrice = qPrice.trim() ? Number(qPrice) : undefined;
    if (statusToSave === 'quoted' && (!parsedPrice || parsedPrice <= 0)) {
      onToast('Please enter a valid quotation amount before marking as Quoted.');
      return;
    }
    setQSaving(true);
    try {
      await updateBulkEnquiryByOwner(selectedEnquiry, {
        status: statusToSave,
        quotedPrice: parsedPrice,
        quotationNote: qNote,
        branch: qBranch,
      });
      await onRefresh();
      setSelectedEnquiry({
        ...selectedEnquiry,
        status: statusToSave,
        quotedPrice: parsedPrice ?? selectedEnquiry.quotedPrice,
        quotationNote: qNote,
        branch: qBranch,
      });
      onToast(`Enquiry ${selectedEnquiry.enquiryNumber} updated to ${statusToSave}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update enquiry.');
    } finally {
      setQSaving(false);
    }
  };

  const handleConvertToOrder = async () => {
    if (!selectedEnquiry) return;
    setQConverting(true);
    try {
      const enqWithQuote: BulkEnquiry = {
        ...selectedEnquiry,
        quotedPrice: qPrice.trim() ? Number(qPrice) : selectedEnquiry.quotedPrice,
        quotationNote: qNote || selectedEnquiry.quotationNote,
        branch: qBranch || selectedEnquiry.branch,
      };
      const res = await convertBulkEnquiryToConfirmedOrder(enqWithQuote, ownerProfile);
      await onRefresh();
      setSelectedEnquiry({
        ...enqWithQuote,
        status: 'converted',
        convertedOrderId: res.orderId,
        convertedOrderNumber: res.orderNumber,
      });
      onToast(`Converted to confirmed order ${res.orderNumber}!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to convert enquiry.');
    } finally {
      setQConverting(false);
    }
  };

  const handleOwnerBulkRefPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.75);
      setERefPreview(dataUrl);
      setERefFileName(file.name);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid image file.');
    }
  };

  const handleCreateOwnerEnquiry = async (e: FormEvent) => {
    e.preventDefault();
    setECreating(true);
    try {
      let refId = '';
      let refUrl = '';
      if (eRefPreview) {
        refId = await uploadCompressedImage(
          ownerProfile.uid,
          'bulk_enquiry',
          eRefPreview,
          eRefFileName || 'bulk-ref.jpg'
        );
        refUrl = `imgref:${refId}`;
      }
      const res = await submitBulkEnquiry({
        customerId: ownerProfile.uid,
        customerName: eName,
        organisationName: eOrg,
        contactEmail: eEmail,
        contactPhone: ePhone,
        occasion: eOccasion,
        requiredWeight: eWeight,
        quantity: Number(eQty) || 1,
        flavour: eFlavour,
        shape: eShape,
        designRequirements: eDesign,
        brandingMessage: eBrandMsg,
        referenceImageId: refId,
        referenceImageUrl: refUrl,
        requiredDate: eDate,
        requiredTime: eTime,
        fulfillmentType: eFulfillment,
        deliveryAddress: eAddress,
        branch: eBranch,
        additionalInstructions: eInstructions,
      });
      setShowNewEnquiryForm(false);
      setEName('');
      setEOrg('');
      setEEmail('');
      setEPhone('');
      setEDesign('');
      setEBrandMsg('');
      setEAddress('');
      setEInstructions('');
      setERefPreview(null);
      setERefFileName('');
      await onRefresh();
      onToast(`Logged bulk enquiry ${res.enquiryNumber}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not log bulk enquiry.');
    } finally {
      setECreating(false);
    }
  };

  const sectionTabs: { id: BroadcastSection; label: string; icon: typeof BellRing }[] = [
    { id: 'new_products', label: `New Product Alerts (${productBroadcasts.length})`, icon: BellRing },
    { id: 'promotions', label: `Festival Promotions (${promotions.length})`, icon: Sparkles },
    {
      id: 'custom_enquiries',
      label: `Custom Enquiries (${customCakeEnquiries.length})`,
      icon: Sparkles,
    },
    {
      id: 'bulk_enquiries',
      label: `Bulk Enquiries (${bulkEnquiries.length})`,
      icon: Building2,
    },
    { id: 'history', label: 'Broadcast History', icon: History },
  ];

  // Unified broadcast history rows
  const unifiedHistory = useMemo(() => {
    const campaignRows = campaigns.map((c) => ({
      id: c.id,
      refId: c.id,
      title: c.title,
      type: c.kind === 'promotion' ? 'Festival Promotion' : 'Announcement',
      notifType: (c.kind === 'promotion' ? 'festival_promotion' : 'announcement') as BakeryNotification['type'],
      date: c.publishedAt ?? c.createdAt ?? null,
      audience: AUDIENCE_LABELS[c.audience] || c.audience,
      eligible: c.eligibleCount ?? 0,
      created: c.notificationsCreated ?? 0,
      skipped: c.skippedDuplicates ?? 0,
      deliveryStatus: c.notificationsCreated > 0 ? 'Sent' : c.status === 'published' ? 'Published' : '—',
      emailBadge: null as ReturnType<typeof formatEmailStatusBadge>,
      status: getEffectiveCampaignStatus(c),
    }));

    const campaignIdSet = new Set(campaigns.map((c) => c.id));
    const legacyBroadcastRows = broadcasts
      .filter((b) => !b.campaignId || !campaignIdSet.has(b.campaignId))
      .map((b) => ({
        id: b.id,
        refId: b.productId,
        title: b.productName,
        type:
          b.kind === 'offer'
            ? 'Segment Offer'
            : b.kind === 'promotion'
              ? 'Festival Promotion'
              : b.kind === 'announcement'
                ? 'Announcement'
                : 'New Product Alert',
        notifType: (b.kind === 'offer'
          ? 'offer_broadcast'
          : b.kind === 'promotion'
            ? 'festival_promotion'
            : b.kind === 'announcement'
              ? 'announcement'
              : 'new_product') as BakeryNotification['type'],
        date: b.sentAt ?? null,
        audience: b.audience ? AUDIENCE_LABELS[b.audience] || b.audience : 'Opted-in Customers',
        eligible: b.eligibleCount ?? b.recipientCount,
        created: b.recipientCount,
        skipped: b.skippedDuplicates ?? 0,
        deliveryStatus: b.status === 'sent' ? 'Sent' : 'Partial',
        emailBadge: formatEmailStatusBadge(b),
        status: 'published',
      }));

    return [...campaignRows, ...legacyBroadcastRows].sort(
      (a, b) => (b.date?.toMillis?.() ?? 0) - (a.date?.toMillis?.() ?? 0)
    );
  }, [campaigns, broadcasts]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {sectionTabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                section === t.id
                  ? 'bg-[#303030] text-white'
                  : 'bg-white border border-[#F4C4CF] text-[#4A4A4A] hover:border-[#E34F4D]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. NEW PRODUCT NOTIFICATION HISTORY + QUICK OFFER */}
      {section === 'new_products' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
            <h2 className="font-display text-xl text-[#303030] mb-1">
              New Product Notification History
            </h2>
            <p className="text-xs text-[#4A4A4A] mb-5">
              Each newly published Cake+ product automatically notifies eligible registered customers
              who opted in, once only with zero duplicates. Editing an already-published product never
              triggers another notification.
            </p>
            {productBroadcasts.length === 0 ? (
              <p className="text-sm text-[#4A4A4A] py-8 text-center">
                No new-product notifications sent yet. Publish a new product from the Products tab
                to trigger automatic notifications.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[700px]">
                  <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Product</th>
                      <th className="px-4 py-3 font-semibold">Published Date</th>
                      <th className="px-4 py-3 font-semibold">Eligible</th>
                      <th className="px-4 py-3 font-semibold">In-App</th>
                      <th className="px-4 py-3 font-semibold">Skipped Dupes</th>
                      <th className="px-4 py-3 font-semibold">Email Delivery</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Records</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#FFDBE2]">
                    {productBroadcasts.map((b) => {
                      const emailBadge = formatEmailStatusBadge(b);
                      return (
                      <tr key={b.id} className="hover:bg-[#FFF7F8]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#FFF7F8] shrink-0">
                              <SafeImage
                                src={b.productImage}
                                alt={b.productName}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div>
                              <p className="font-semibold text-[#303030]">{b.productName}</p>
                              <p className="text-[11px] text-[#6E6E6E] font-mono">
                                {formatCurrency(b.productPrice)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A4A4A] font-mono">
                          {formatTimestamp(b.sentAt)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          {b.eligibleCount ?? b.recipientCount}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#166534] tabular-nums">
                          {b.recipientCount}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#6E6E6E] tabular-nums">
                          {b.skippedDuplicates ?? 0}
                        </td>
                        <td className="px-4 py-3">
                          {emailBadge ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border whitespace-nowrap ${emailBadge.badgeClass}`}
                              >
                                {emailBadge.label}
                              </span>
                              {emailBadge.detail && (
                                <p className="text-[10px] text-[#6E6E6E] max-w-[180px] truncate" title={emailBadge.detail}>
                                  {emailBadge.detail}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#9CA3AF]">In-app only</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${
                              STATUS_BADGE[b.status] ?? STATUS_BADGE.sent
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void openInspectNotifs(b.productId, b.productName, 'new_product')
                            }
                            className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#F4C4CF] rounded-lg hover:border-[#E34F4D] cursor-pointer"
                          >
                            View Logs
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Targeted Customer Group Offer Broadcast (connects from Customers CRM) */}
          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-lg text-[#303030]">
                  Quick Offer Broadcast to Customer Group
                </h3>
                <p className="text-xs text-[#6E6E6E]">
                  Sends only to genuine customers who enabled offer &amp; launch alerts. Private
                  emails and phone numbers are never exposed.
                </p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl px-3.5 py-2 text-xs shrink-0">
                <span className="font-semibold text-[#166534]">
                  {offerAudienceStats.eligible.length} subscribed
                </span>
                <span className="text-[#6E6E6E]"> · {offerAudienceStats.mutedCount} muted</span>
              </div>
            </div>
            <form onSubmit={handleQuickOfferSubmit} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={offerAudience}
                  onChange={(e) => setOfferAudience(e.target.value as BroadcastAudience)}
                  className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                >
                  <option value="all_customers">All Customers ({customerRows.length})</option>
                  <option value="VIP">
                    VIP ({customerRows.filter((c) => c.segment === 'VIP').length})
                  </option>
                  <option value="Repeat">
                    Repeat ({customerRows.filter((c) => c.segment === 'Repeat').length})
                  </option>
                  <option value="Regular">
                    Regular ({customerRows.filter((c) => c.segment === 'Regular').length})
                  </option>
                  <option value="New">
                    New ({customerRows.filter((c) => c.segment === 'New').length})
                  </option>
                </select>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  placeholder="Offer Title (Owner approved)"
                  className="md:col-span-2 px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
              <textarea
                rows={2}
                required
                maxLength={500}
                value={offerMessage}
                onChange={(e) => setOfferMessage(e.target.value)}
                placeholder="Write the approved offer message for subscribed customers..."
                className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sendingOffer || offerAudienceStats.eligible.length === 0}
                  className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingOffer ? 'Sending...' : 'Send Offer Broadcast'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. FESTIVAL PROMOTIONS & BROCHURES */}
      {section === 'promotions' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-[#303030]">
                Festival Promotions &amp; Brochures
              </h2>
              <p className="text-xs text-[#6E6E6E]">
                Upload approved posters or PDF brochures (Christmas, New Year, Valentine&apos;s Day,
                Diwali), preview before publishing, and display them on the storefront.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCampaignModal('promotion')}
              className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Plus className="w-3.5 h-3.5" />
              New Promotion
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'published', 'scheduled', 'expired', 'draft', 'archived'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setPromoFilter(f)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                  promoFilter === f
                    ? 'bg-[#E34F4D] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {filteredPromotions.length === 0 ? (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center">
              <Sparkles className="w-7 h-7 text-[#FD85B2] mx-auto mb-2" />
              <p className="text-sm font-semibold text-[#303030]">No festival promotions here</p>
              <p className="text-xs text-[#6E6E6E] mt-1">
                Create a promotion with your approved offer details and brochure to publish or schedule.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPromotions.map((p) => {
                const effStatus = getEffectiveCampaignStatus(p);
                return (
                  <div
                    key={p.id}
                    className="bg-white border border-[#F4C4CF] rounded-2xl overflow-hidden flex flex-col"
                  >
                    {p.mediaType === 'image' && p.mediaUrl ? (
                      <div className="aspect-[16/10] bg-[#FFF7F8] overflow-hidden">
                        <SafeImage src={p.mediaUrl} alt={p.title} className="w-full h-full object-cover" />
                      </div>
                    ) : p.mediaType === 'pdf' ? (
                      <div className="h-32 bg-[#FFF7F8] flex flex-col items-center justify-center gap-1 text-[#E34F4D] border-b border-[#FFDBE2]">
                        <FileText className="w-8 h-8 stroke-[1.5]" />
                        <span className="text-[11px] font-semibold px-3 truncate max-w-full">
                          {p.mediaFileName || 'PDF Brochure'}
                        </span>
                      </div>
                    ) : null}
                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#E34F4D] uppercase">
                          {p.festival || 'Festival'}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${
                            STATUS_BADGE[effStatus] ?? STATUS_BADGE.draft
                          }`}
                        >
                          {effStatus}
                        </span>
                      </div>
                      <h3 className="font-display text-lg text-[#303030] leading-snug">{p.title}</h3>
                      {p.offerDetails && (
                        <p className="text-xs font-semibold text-[#166534]">{p.offerDetails}</p>
                      )}
                      <p className="text-xs text-[#4A4A4A] line-clamp-2 flex-1">{p.description}</p>
                      <p className="text-[11px] text-[#6E6E6E] font-mono">
                        {p.validFrom ? formatCampaignDateTime(p.validFrom) : 'Now'} to{' '}
                        {p.validUntil ? formatCampaignDateTime(p.validUntil) : 'Ongoing'} ·{' '}
                        {AUDIENCE_LABELS[p.audience]}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#FFDBE2]">
                        <button
                          type="button"
                          onClick={() => setPreviewCampaign(p)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => openCampaignModal('promotion', p)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#F4C4CF] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        {p.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={() => void handleQuickArchiveCampaign(p)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#E5E7EB] text-[#6B7280] rounded-lg inline-flex items-center gap-1 cursor-pointer ml-auto hover:border-[#F59E0B] hover:text-[#92400E]"
                          >
                            <Archive className="w-3 h-3" />
                            Cancel
                          </button>
                        )}
                        {confirmDeletePromoId === p.id ? (
                          <div className="flex items-center gap-1 w-full pt-1.5">
                            <span className="text-[10px] font-semibold text-[#B91C1C]">Delete permanently?</span>
                            <button
                              type="button"
                              disabled={deletingPromoId === p.id}
                              onClick={() => void handleDeleteCampaign(p)}
                              className="px-2 py-1 text-[10px] font-semibold bg-[#B91C1C] text-white rounded-md cursor-pointer ml-auto disabled:opacity-60"
                            >
                              {deletingPromoId === p.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePromoId(null)}
                              className="px-2 py-1 text-[10px] font-semibold bg-white border border-[#E5E7EB] text-[#4A4A4A] rounded-md cursor-pointer"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePromoId(p.id)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#FECACA] text-[#B91C1C] rounded-lg inline-flex items-center gap-1 cursor-pointer hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. GUEST & PUBLIC CUSTOM CAKE ENQUIRIES */}
      {section === 'custom_enquiries' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-2xl text-[#303030]">
              Guest Custom Cake Enquiries
            </h2>
            <p className="text-xs text-[#6E6E6E]">
              Custom cake quote requests submitted by website visitors without creating an account.
              Reply via email or phone to confirm pricing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'new', 'reviewing', 'quoted', 'accepted', 'converted', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setCustomEnquiryFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                  customEnquiryFilter === st
                    ? 'bg-[#E34F4D] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredCustomEnquiries.length === 0 ? (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center">
              <Sparkles className="w-7 h-7 text-[#FD85B2] mx-auto mb-2" />
              <p className="text-sm font-semibold text-[#303030]">No custom cake enquiries yet</p>
              <p className="text-xs text-[#6E6E6E] mt-1">
                Enquiries submitted by guests on the Custom Cake Studio page will appear here.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl overflow-x-auto">
              <table className="w-full text-sm text-left min-w-[760px]">
                <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Enquiry #</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Cake Spec</th>
                    <th className="px-4 py-3 font-semibold">Required Date</th>
                    <th className="px-4 py-3 font-semibold">Quote</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFDBE2]">
                  {filteredCustomEnquiries.map((enq) => (
                    <tr
                      key={enq.id}
                      onClick={() => openCustomEnquiryModal(enq)}
                      className="hover:bg-[#FFF7F8] cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#E34F4D]">
                        {enq.enquiryNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#303030]">{enq.customerName}</p>
                        <p className="text-[11px] text-[#6E6E6E]">{enq.contactPhone}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4A4A4A]">
                        {enq.customCake.flavour || 'Custom'} · {enq.customCake.weight || enq.customCake.size || '—'} ({enq.customCake.occasion || 'Celebration'})
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">
                        {formatShortDate(enq.deliveryDate)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {enq.quotedPrice ? formatCurrency(enq.quotedPrice) : 'Pending'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${
                            STATUS_BADGE[enq.status] ?? STATUS_BADGE.new
                          }`}
                        >
                          {enq.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 4. BULK & INSTITUTIONAL CAKE ENQUIRIES */}
      {section === 'bulk_enquiries' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-[#303030]">
                Bulk &amp; Institutional Cake Enquiries
              </h2>
              <p className="text-xs text-[#6E6E6E]">
                Enquiries stay separate from confirmed orders until you quote, accept, and convert them.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewEnquiryForm(true)}
              className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Bulk Enquiry
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'new', 'reviewing', 'quoted', 'accepted', 'converted', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setEnquiryFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                  enquiryFilter === st
                    ? 'bg-[#E34F4D] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredEnquiries.length === 0 ? (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center">
              <Building2 className="w-7 h-7 text-[#FD85B2] mx-auto mb-2" />
              <p className="text-sm font-semibold text-[#303030]">No bulk enquiries yet</p>
              <p className="text-xs text-[#6E6E6E] mt-1">
                Institutional quotes submitted by customers (or logged by you) will appear here.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl overflow-x-auto">
              <table className="w-full text-sm text-left min-w-[760px]">
                <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Enquiry #</th>
                    <th className="px-4 py-3 font-semibold">Customer / Org</th>
                    <th className="px-4 py-3 font-semibold">Cake Spec</th>
                    <th className="px-4 py-3 font-semibold">Required Date</th>
                    <th className="px-4 py-3 font-semibold">Branch</th>
                    <th className="px-4 py-3 font-semibold">Quote</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFDBE2]">
                  {filteredEnquiries.map((enq) => (
                    <tr
                      key={enq.id}
                      onClick={() => openEnquiryModal(enq)}
                      className="hover:bg-[#FFF7F8] cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#E34F4D]">
                        {enq.enquiryNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#303030]">
                          {enq.organisationName || enq.customerName}
                        </p>
                        <p className="text-[11px] text-[#6E6E6E]">{enq.contactPhone}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4A4A4A]">
                        {enq.quantity}x {enq.requiredWeight} · {enq.flavour} ({enq.shape})
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">
                        {formatShortDate(enq.requiredDate)}
                      </td>
                      <td className="px-4 py-3 text-xs">{enq.branch || '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {enq.quotedPrice ? formatCurrency(enq.quotedPrice) : 'Pending'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${
                            STATUS_BADGE[enq.status] ?? STATUS_BADGE.new
                          }`}
                        >
                          {enq.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 5. UNIFIED BROADCAST HISTORY */}
      {section === 'history' && (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl overflow-x-auto">
          <div className="p-5 border-b border-[#FFDBE2]">
            <h2 className="font-display text-xl text-[#303030]">Complete Broadcast History</h2>
            <p className="text-xs text-[#6E6E6E]">
              Every product alert, festival promotion, and segment offer with recipient
              counts and delivery status.
            </p>
          </div>
          {unifiedHistory.length === 0 ? (
            <p className="text-sm text-[#4A4A4A] py-10 text-center">No broadcast history yet.</p>
          ) : (
            <table className="w-full text-sm text-left min-w-[820px]">
              <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Target Audience</th>
                  <th className="px-4 py-3 font-semibold">Eligible</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">Delivery</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Logs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFDBE2]">
                {unifiedHistory.map((row) => (
                  <tr key={`${row.type}_${row.id}`} className="hover:bg-[#FFF7F8]">
                    <td className="px-4 py-3 font-semibold text-[#303030] max-w-[220px] truncate">
                      {row.title}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4A4A]">{row.type}</td>
                    <td className="px-4 py-3 text-xs font-mono text-[#6E6E6E]">
                      {row.date ? formatTimestamp(row.date) : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs">{row.audience}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{row.eligible}</td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#166534] tabular-nums">
                      {row.created}
                    </td>
                    <td className="px-4 py-3 text-xs">{row.deliveryStatus}</td>
                    <td className="px-4 py-3">
                      {row.emailBadge ? (
                        <span
                          title={row.emailBadge.detail}
                          className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border whitespace-nowrap ${row.emailBadge.badgeClass}`}
                        >
                          {row.emailBadge.label}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#9CA3AF]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${
                          STATUS_BADGE[row.status] ?? STATUS_BADGE.draft
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.created > 0 ? (
                        <button
                          type="button"
                          onClick={() => void openInspectNotifs(row.refId, row.title, row.notifType)}
                          className="px-2.5 py-1 text-[11px] font-semibold border border-[#F4C4CF] rounded-lg hover:border-[#E34F4D] cursor-pointer"
                        >
                          Inspect
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#9CA3AF]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Campaign Create/Edit Modal */}
      {showCampaignForm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowCampaignForm(false)}
        >
          <form
            onSubmit={(e) => void handleSaveCampaign(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl text-[#303030]">
                  {editingCampaign ? 'Edit Promotion' : 'New Festival Promotion'}
                </h3>
                <p className="text-xs text-[#6E6E6E]">
                  All offers and details must be entered and approved by you. No automatic discounts are generated.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCampaignForm(false)}
                className="p-1.5 rounded-lg hover:bg-[#FFF7F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cError && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl px-3.5 py-2.5">
                {cError}
              </div>
            )}
            {cStorageNotice && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs rounded-xl px-3.5 py-2.5">
                {cStorageNotice}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <input
                type="text"
                required
                maxLength={140}
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                placeholder="Title *"
                className="sm:col-span-2 px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
              {cKind === 'promotion' && (
                <>
                  <select
                    value={cFestival}
                    onChange={(e) => setCFestival(e.target.value as FestivalOccasion)}
                    className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                  >
                    {FESTIVAL_OCCASIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={500}
                    value={cOfferDetails}
                    onChange={(e) => setCOfferDetails(e.target.value)}
                    placeholder="Approved offer details (optional)"
                    className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                      Valid From (Date &amp; Time)
                    </label>
                    <input
                      type="datetime-local"
                      value={cValidFrom}
                      onChange={(e) => setCValidFrom(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                      Expiry Date &amp; Time
                    </label>
                    <input
                      type="datetime-local"
                      value={cValidUntil}
                      onChange={(e) => setCValidUntil(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                  Eligible Audience
                </label>
                <select
                  value={cAudience}
                  onChange={(e) => setCAudience(e.target.value as BroadcastAudience)}
                  className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                >
                  <option value="all_customers">All Customers ({customerRows.length})</option>
                  <option value="VIP">VIP Customers</option>
                  <option value="Repeat">Repeat Customers</option>
                  <option value="Regular">Regular Customers</option>
                  <option value="New">New Customers</option>
                </select>
                <p className="text-[11px] text-[#6E6E6E] mt-1">
                  {campaignAudienceStats.eligible.length} subscribed · {campaignAudienceStats.mutedCount} muted
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                  Scheduled Start (Date &amp; Time)
                </label>
                <input
                  type="datetime-local"
                  value={cScheduledFor}
                  onChange={(e) => setCScheduledFor(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
            </div>

            <textarea
              rows={3}
              required
              maxLength={1200}
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              placeholder="Description / Promotion message *"
              className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
            />

            {/* Media upload */}
            <div className="bg-[#FFF7F8] border border-dashed border-[#F4C4CF] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#F4C4CF] flex items-center justify-center text-[#E34F4D]">
                    {cMediaType === 'pdf' ? <FileText className="w-5 h-5" /> : <ImagePlus className="w-5 h-5" />}
                  </div>
                  <div className="text-xs">
                    <p className="font-semibold text-[#303030]">
                      {cKind === 'promotion' ? 'Brochure / Poster (Image or PDF)' : 'Optional Image'}
                    </p>
                    <p className="text-[#6E6E6E]">
                      {cMediaFileName || 'PNG, JPG, WebP (≤8 MB) or PDF (≤5 MB)'}
                    </p>
                  </div>
                </div>
                <label className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] rounded-xl hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {cUploading ? 'Uploading...' : 'Upload File'}
                  <input
                    type="file"
                    accept={cKind === 'promotion' ? 'image/png,image/jpeg,image/webp,application/pdf' : 'image/png,image/jpeg,image/webp'}
                    className="hidden"
                    onChange={handleCampaignFileChange}
                  />
                </label>
              </div>

              {cMediaType !== 'none' && cMediaUrl && (
                <div className="flex items-center justify-between bg-white border border-[#F4C4CF] rounded-xl p-2.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {cMediaType === 'image' ? (
                      <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0">
                        <SafeImage src={cMediaUrl} alt="Preview" className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <FileText className="w-5 h-5 text-[#E34F4D] shrink-0" />
                    )}
                    <span className="truncate font-medium">{cMediaFileName || cMediaUrl}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCMediaType('none');
                      setCMediaUrl('');
                      setCMediaImageId('');
                      setCMediaFileName('');
                      setCMediaMimeType('');
                    }}
                    className="text-[#B91C1C] font-semibold px-2 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#303030] cursor-pointer">
              <input
                type="checkbox"
                checked={cShowOnStorefront}
                onChange={(e) => setCShowOnStorefront(e.target.checked)}
              />
              Show on customer website when published (allows brochure viewing, download &amp; share)
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#FFDBE2]">
              <button
                type="button"
                disabled={cSaving || cUploading}
                onClick={(e) => void handleSaveCampaign(e, 'draft')}
                className="px-4 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-xl cursor-pointer"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={cSaving || cUploading}
                onClick={(e) => void handleSaveCampaign(e, 'scheduled')}
                className="px-4 py-2 text-xs font-semibold bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] rounded-xl cursor-pointer"
              >
                Schedule
              </button>
              <button
                type="button"
                disabled={cSaving || cUploading}
                onClick={(e) => void handleSaveCampaign(e, 'published')}
                className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {cSaving ? 'Saving...' : editingCampaign?.status === 'published' ? 'Update Published' : 'Publish & Notify'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Brochure Preview Modal */}
      {previewCampaign && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setPreviewCampaign(null)}
        >
          <div
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase text-[#E34F4D]">
                  {previewCampaign.festival || previewCampaign.kind}
                </p>
                <h3 className="font-display text-2xl text-[#303030]">{previewCampaign.title}</h3>
              </div>
              <button type="button" onClick={() => setPreviewCampaign(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {previewCampaign.mediaType === 'image' && previewUrl && (
              <img
                src={previewUrl}
                alt={previewCampaign.title}
                className="w-full max-h-[55vh] object-contain rounded-2xl bg-[#FFF7F8]"
              />
            )}
            {previewCampaign.mediaType === 'pdf' && previewUrl && (
              <iframe title={previewCampaign.title} src={previewUrl} className="w-full h-[55vh] rounded-2xl border border-[#F4C4CF]" />
            )}
            {previewCampaign.offerDetails && (
              <p className="text-sm font-semibold text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-3.5 py-2">
                {previewCampaign.offerDetails}
              </p>
            )}
            <p className="text-sm text-[#4A4A4A] whitespace-pre-line">{previewCampaign.description}</p>
          </div>
        </div>
      )}

      {/* Inspect Actual Notification Records Modal */}
      {inspectingBroadcast && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setInspectingBroadcast(null)}
        >
          <div
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl text-[#303030]">Notification Records</h3>
                <p className="text-xs text-[#6E6E6E]">{inspectingBroadcast.title}</p>
              </div>
              <button type="button" onClick={() => setInspectingBroadcast(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {loadingNotifs ? (
              <p className="text-xs text-[#6E6E6E] py-6 text-center">Loading notification logs...</p>
            ) : inspectedNotifs.length === 0 ? (
              <p className="text-xs text-[#6E6E6E] py-6 text-center">
                No individual notification records found for this broadcast.
              </p>
            ) : (
              <div className="divide-y divide-[#FFDBE2]">
                {inspectedNotifs.map((n) => (
                  <div key={n.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#303030] truncate">{n.title}</p>
                      <p className="text-[#6E6E6E] font-mono">
                        Recipient ID: {n.recipientUid.slice(0, 10)}… · {n.recipientRole} ·{' '}
                        {formatTimestamp(n.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-full shrink-0 ${
                        n.isRead
                          ? 'bg-[#F0FDF4] text-[#166534]'
                          : 'bg-[#FFF7F8] text-[#E34F4D]'
                      }`}
                    >
                      {n.isRead ? 'Read' : 'Delivered'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk Enquiry Detail & Conversion Modal */}
      {selectedEnquiry && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setSelectedEnquiry(null)}
        >
          <div
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#E34F4D]">
                  {selectedEnquiry.enquiryNumber}
                </p>
                <h3 className="font-display text-2xl text-[#303030]">
                  {selectedEnquiry.organisationName || selectedEnquiry.customerName}
                </h3>
                <p className="text-xs text-[#6E6E6E]">
                  Contact: {selectedEnquiry.customerName} · {selectedEnquiry.occasion}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedEnquiry(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${selectedEnquiry.contactPhone}`}
                className="px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5 text-[#E34F4D]" />
                {selectedEnquiry.contactPhone}
              </a>
              <a
                href={`mailto:${selectedEnquiry.contactEmail}`}
                className="px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-[#E34F4D]" />
                {selectedEnquiry.contactEmail}
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Weight</p>
                <p className="font-semibold text-[#303030]">{selectedEnquiry.requiredWeight}</p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Quantity</p>
                <p className="font-semibold text-[#303030]">{selectedEnquiry.quantity}</p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Flavour</p>
                <p className="font-semibold text-[#303030]">{selectedEnquiry.flavour}</p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Shape</p>
                <p className="font-semibold text-[#303030]">{selectedEnquiry.shape}</p>
              </div>
            </div>

            <div className="text-xs text-[#4A4A4A] space-y-1.5 bg-[#FFF7F8] border border-[#FFDBE2] rounded-2xl p-4">
              <p>
                <strong className="text-[#303030]">Required:</strong>{' '}
                {formatShortDate(selectedEnquiry.requiredDate)} at {selectedEnquiry.requiredTime} (
                {selectedEnquiry.fulfillmentType})
              </p>
              {selectedEnquiry.deliveryAddress && (
                <p>
                  <strong className="text-[#303030]">Delivery Address:</strong>{' '}
                  {selectedEnquiry.deliveryAddress}
                </p>
              )}
              <p>
                <strong className="text-[#303030]">Design Requirements:</strong>{' '}
                {selectedEnquiry.designRequirements}
              </p>
              {selectedEnquiry.brandingMessage && (
                <p>
                  <strong className="text-[#303030]">Branding / Message:</strong>{' '}
                  {selectedEnquiry.brandingMessage}
                </p>
              )}
              {selectedEnquiry.additionalInstructions && (
                <p>
                  <strong className="text-[#303030]">Additional Instructions:</strong>{' '}
                  {selectedEnquiry.additionalInstructions}
                </p>
              )}
            </div>

            {selectedEnquiry.referenceImageUrl && (
              <div className="rounded-2xl overflow-hidden border border-[#F4C4CF] bg-[#FFF7F8]">
                <SafeImage
                  src={selectedEnquiry.referenceImageUrl}
                  alt="Bulk cake reference"
                  className="w-full max-h-60 object-contain"
                />
              </div>
            )}

            {selectedEnquiry.status === 'converted' || selectedEnquiry.convertedOrderId ? (
              <div className="bg-[#ECFDF5] border border-[#6EE7B7] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#065F46] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Converted to confirmed order{' '}
                    <strong className="font-mono">{selectedEnquiry.convertedOrderNumber}</strong>.
                    Duplicate conversion is blocked.
                  </span>
                </div>
                {onNavigateToOrder && selectedEnquiry.convertedOrderId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEnquiry(null);
                      onNavigateToOrder(selectedEnquiry.convertedOrderId!);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#065F46] text-white rounded-lg cursor-pointer"
                  >
                    Open Order
                  </button>
                )}
              </div>
            ) : (
              <div className="border-t border-[#FFDBE2] pt-4 space-y-3">
                <h4 className="font-semibold text-sm text-[#303030]">Quotation &amp; Status</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={qStatus}
                    onChange={(e) => setQStatus(e.target.value as BulkEnquiryStatus)}
                    className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl bg-white"
                  >
                    <option value="new">New</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="quoted">Quoted</option>
                    <option value="accepted">Accepted</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <select
                    value={qBranch}
                    onChange={(e) => setQBranch(e.target.value as BakeryBranch)}
                    className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl bg-white"
                  >
                    {BAKERY_BRANCHES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={qPrice}
                    onChange={(e) => setQPrice(e.target.value)}
                    placeholder="Quoted Price (₹)"
                    className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
                  />
                </div>
                <textarea
                  rows={2}
                  value={qNote}
                  onChange={(e) => setQNote(e.target.value)}
                  placeholder="Quotation notes / terms / delivery charge breakdown..."
                  className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={qSaving}
                    onClick={() => void handleUpdateEnquiry('rejected')}
                    className="px-3.5 py-2 text-xs font-semibold border border-[#FECACA] text-[#B91C1C] rounded-xl cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={qSaving}
                    onClick={() => void handleUpdateEnquiry()}
                    className="px-4 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-xl cursor-pointer"
                  >
                    {qSaving ? 'Saving...' : 'Save Quote / Status'}
                  </button>
                  <button
                    type="button"
                    disabled={qSaving}
                    onClick={() => void handleUpdateEnquiry('accepted')}
                    className="px-4 py-2 text-xs font-semibold bg-[#166534] text-white rounded-xl cursor-pointer"
                  >
                    Accept Enquiry
                  </button>
                  {selectedEnquiry.status === 'accepted' && (
                    <button
                      type="button"
                      disabled={qConverting}
                      onClick={() => void handleConvertToOrder()}
                      className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] cursor-pointer"
                    >
                      {qConverting ? 'Converting...' : 'Convert to Confirmed Order'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Owner Log Manual Bulk Enquiry Modal */}
      {showNewEnquiryForm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowNewEnquiryForm(false)}
        >
          <form
            onSubmit={handleCreateOwnerEnquiry}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl text-[#303030]">Log Bulk Cake Enquiry</h3>
              <button type="button" onClick={() => setShowNewEnquiryForm(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required value={eName} onChange={(e) => setEName(e.target.value)} placeholder="Customer Name *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <input value={eOrg} onChange={(e) => setEOrg(e.target.value)} placeholder="Organisation Name" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <input type="email" required value={eEmail} onChange={(e) => setEEmail(e.target.value)} placeholder="Contact Email *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <input required value={ePhone} onChange={(e) => setEPhone(e.target.value)} placeholder="Contact Phone *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <input required value={eOccasion} onChange={(e) => setEOccasion(e.target.value)} placeholder="Occasion *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <div className="grid grid-cols-2 gap-2">
                <input required value={eWeight} onChange={(e) => setEWeight(e.target.value)} placeholder="Weight *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
                <input type="number" min={1} required value={eQty} onChange={(e) => setEQty(e.target.value)} placeholder="Qty *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              </div>
              <input required value={eFlavour} onChange={(e) => setEFlavour(e.target.value)} placeholder="Flavour *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <input required value={eShape} onChange={(e) => setEShape(e.target.value)} placeholder="Shape *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <input type="date" required value={eDate} onChange={(e) => setEDate(e.target.value)} className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <input required value={eTime} onChange={(e) => setETime(e.target.value)} placeholder="Required Time *" className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
              <select value={eFulfillment} onChange={(e) => setEFulfillment(e.target.value as 'pickup' | 'delivery')} className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white">
                <option value="delivery">Delivery</option>
                <option value="pickup">Pickup</option>
              </select>
              <select value={eBranch} onChange={(e) => setEBranch(e.target.value as BakeryBranch)} className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white">
                {BAKERY_BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            {eFulfillment === 'delivery' && (
              <input value={eAddress} onChange={(e) => setEAddress(e.target.value)} placeholder="Delivery Address" className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
            )}
            <textarea required rows={2} value={eDesign} onChange={(e) => setEDesign(e.target.value)} placeholder="Design & decoration requirements *" className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
            <input value={eBrandMsg} onChange={(e) => setEBrandMsg(e.target.value)} placeholder="Message / Organisation branding" className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
            <textarea rows={2} value={eInstructions} onChange={(e) => setEInstructions(e.target.value)} placeholder="Additional instructions" className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer">
              <ImagePlus className="w-4 h-4 text-[#E34F4D]" />
              {eRefFileName || 'Upload Reference Image (Optional)'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleOwnerBulkRefPick} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewEnquiryForm(false)} className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={eCreating} className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer">
                {eCreating ? 'Saving...' : 'Save Enquiry'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Guest Custom Cake Enquiry Detail Modal */}
      {selectedCustomEnquiry && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setSelectedCustomEnquiry(null)}
        >
          <div
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#E34F4D]">
                  {selectedCustomEnquiry.enquiryNumber}
                  {selectedCustomEnquiry.isGuest ? ' · Guest Enquiry' : ''}
                </p>
                <h3 className="font-display text-2xl text-[#303030]">
                  {selectedCustomEnquiry.customerName}
                </h3>
                <p className="text-xs text-[#6E6E6E]">
                  {selectedCustomEnquiry.customCake.occasion || 'Custom Cake'} ·{' '}
                  {selectedCustomEnquiry.customCake.method === 'upload'
                    ? 'Reference Photo Upload'
                    : 'Guided Builder'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomEnquiry(null)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${selectedCustomEnquiry.contactPhone}`}
                className="px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5 text-[#E34F4D]" />
                {selectedCustomEnquiry.contactPhone}
              </a>
              <a
                href={`mailto:${selectedCustomEnquiry.contactEmail}`}
                className="px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-[#E34F4D]" />
                {selectedCustomEnquiry.contactEmail}
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Flavour</p>
                <p className="font-semibold text-[#303030]">
                  {selectedCustomEnquiry.customCake.flavour || '—'}
                </p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Weight</p>
                <p className="font-semibold text-[#303030]">
                  {selectedCustomEnquiry.customCake.weight ||
                    selectedCustomEnquiry.customCake.size ||
                    '—'}
                </p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Shape</p>
                <p className="font-semibold text-[#303030]">
                  {selectedCustomEnquiry.customCake.shape || '—'}
                </p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
                <p className="text-[#6E6E6E]">Type</p>
                <p className="font-semibold text-[#303030]">
                  {selectedCustomEnquiry.customCake.cakeType || '—'}
                </p>
              </div>
            </div>

            <div className="text-xs text-[#4A4A4A] space-y-1.5 bg-[#FFF7F8] border border-[#FFDBE2] rounded-2xl p-4">
              <p>
                <strong className="text-[#303030]">Required:</strong>{' '}
                {formatShortDate(selectedCustomEnquiry.deliveryDate)} at{' '}
                {selectedCustomEnquiry.deliveryTime} ({selectedCustomEnquiry.fulfillmentType})
              </p>
              {selectedCustomEnquiry.deliveryAddress && (
                <p>
                  <strong className="text-[#303030]">Address:</strong>{' '}
                  {selectedCustomEnquiry.deliveryAddress}
                </p>
              )}
              {selectedCustomEnquiry.customCake.designStyle && (
                <p>
                  <strong className="text-[#303030]">Design Style:</strong>{' '}
                  {selectedCustomEnquiry.customCake.designStyle}
                </p>
              )}
              {selectedCustomEnquiry.customCake.colorCombination && (
                <p>
                  <strong className="text-[#303030]">Colours:</strong>{' '}
                  {selectedCustomEnquiry.customCake.colorCombination}
                </p>
              )}
              {selectedCustomEnquiry.customCake.messageOnCake && (
                <p>
                  <strong className="text-[#303030]">Message on Cake:</strong>{' '}
                  {selectedCustomEnquiry.customCake.messageOnCake}
                </p>
              )}
              {selectedCustomEnquiry.customCake.dietaryNotes && (
                <p>
                  <strong className="text-[#303030]">Dietary Notes:</strong>{' '}
                  {selectedCustomEnquiry.customCake.dietaryNotes}
                </p>
              )}
              {selectedCustomEnquiry.customCake.additionalInstructions && (
                <p>
                  <strong className="text-[#303030]">Instructions:</strong>{' '}
                  {selectedCustomEnquiry.customCake.additionalInstructions}
                </p>
              )}
            </div>

            {selectedCustomEnquiry.customCake.referenceImageIds &&
            selectedCustomEnquiry.customCake.referenceImageIds.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {selectedCustomEnquiry.customCake.referenceImageIds.map((imgId) => (
                  <div
                    key={imgId}
                    className="rounded-2xl overflow-hidden border border-[#F4C4CF] bg-[#FFF7F8]"
                  >
                    <SafeImage
                      src={`imgref:${imgId}`}
                      imageId={imgId}
                      alt="Custom cake reference"
                      className="w-full max-h-56 object-contain"
                    />
                  </div>
                ))}
              </div>
            ) : (
              selectedCustomEnquiry.customCake.referenceImageUrl && (
                <div className="rounded-2xl overflow-hidden border border-[#F4C4CF] bg-[#FFF7F8]">
                  <SafeImage
                    src={selectedCustomEnquiry.customCake.referenceImageUrl}
                    imageId={selectedCustomEnquiry.customCake.referenceImageId}
                    alt="Custom cake reference"
                    className="w-full max-h-60 object-contain"
                  />
                </div>
              )
            )}

            <div className="border-t border-[#FFDBE2] pt-4 space-y-3">
              <h4 className="font-semibold text-sm text-[#303030]">Quotation &amp; Status</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={ceStatus}
                  onChange={(e) => setCeStatus(e.target.value as CustomCakeEnquiryStatus)}
                  className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl bg-white"
                >
                  <option value="new">New</option>
                  <option value="reviewing">Reviewing</option>
                  <option value="quoted">Quoted</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={cePrice}
                  onChange={(e) => setCePrice(e.target.value)}
                  placeholder="Quoted Price (₹)"
                  className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
                />
              </div>
              <textarea
                rows={2}
                value={ceNote}
                onChange={(e) => setCeNote(e.target.value)}
                placeholder="Internal notes or quoted terms..."
                className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={ceSaving}
                  onClick={() => void handleUpdateCustomEnquiry('rejected')}
                  className="px-3.5 py-2 text-xs font-semibold border border-[#FECACA] text-[#B91C1C] rounded-xl cursor-pointer"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={ceSaving}
                  onClick={() => void handleUpdateCustomEnquiry()}
                  className="px-4 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-xl cursor-pointer"
                >
                  {ceSaving ? 'Saving...' : 'Save Quote / Status'}
                </button>
                <button
                  type="button"
                  disabled={ceSaving}
                  onClick={() => void handleUpdateCustomEnquiry('accepted')}
                  className="px-4 py-2 text-xs font-semibold bg-[#166534] text-white rounded-xl cursor-pointer"
                >
                  Mark Accepted
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
