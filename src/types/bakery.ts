import { Timestamp } from 'firebase/firestore';
import catalogData from '../data/cakeplusCatalog.json';

export type UserRole = 'customer' | 'kitchen' | 'kitchen_staff' | 'owner';

export function isKitchenRole(role?: string | null): boolean {
  return role === 'kitchen' || role === 'kitchen_staff';
}

export type ProductCategory = string;

export const PRODUCT_CATEGORIES: ProductCategory[] = catalogData.categories.map((c) => c.name);

export interface CakePlusCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
  image: string;
}

export const CAKEPLUS_CATEGORIES: CakePlusCategory[] = catalogData.categories;

export type OrderStatus =
  | 'Order Received'
  | 'Confirmed'
  | 'Order Confirmed'
  | 'Preparation Started'
  | 'Preparing'
  | 'In Progress'
  | 'Preparation Completed'
  | 'Ready for Pickup / Delivery'
  | 'Ready for Pickup / Out for Delivery'
  | 'Out for Delivery'
  | 'Completed'
  | 'Rejected';

export const KITCHEN_STATUSES: OrderStatus[] = [
  'Order Confirmed',
  'Preparing',
  'Preparation Completed',
  'Ready for Pickup / Out for Delivery',
];

export const CUSTOMER_TRACKING_STEPS: OrderStatus[] = [
  'Order Received',
  'Order Confirmed',
  'Preparing',
  'Preparation Completed',
  'Ready for Pickup / Out for Delivery',
  'Completed',
];

export type BakeryBranch = 'Nallur' | 'Pooluvapatti' | 'Sathya Colony';

export const BAKERY_BRANCHES: BakeryBranch[] = [
  'Nallur',
  'Pooluvapatti',
  'Sathya Colony',
];

export const BRANCH_LABELS: Record<BakeryBranch, string> = {
  Nallur: 'Nallur',
  Pooluvapatti: 'Pooluvapatti',
  'Sathya Colony': 'Sathya Colony East',
};

export function getBranchLabel(branch?: string | null): string {
  if (!branch) return 'Unassigned Branch';
  return BRANCH_LABELS[branch as BakeryBranch] || branch;
}

export type EmploymentStatus = 'Active' | 'Leaving' | 'Inactive';

export type StaffAccountStatus = 'Pending Invitation' | 'Active' | 'Deactivated';

export type AssignmentMethod = 'owner_assigned' | 'staff_self_selection';

export type TaskPhase =
  | 'Prep'
  | 'Baking'
  | 'Frosting'
  | 'Decoration'
  | 'Tier Assembly'
  | 'Packaging'
  | 'Quality Check';

export const TASK_PHASES: TaskPhase[] = [
  'Prep',
  'Baking',
  'Frosting',
  'Decoration',
  'Tier Assembly',
  'Packaging',
  'Quality Check',
];

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export type NotificationType =
  | 'new_product'
  | 'order_status'
  | 'new_order'
  | 'deadline_reminder'
  | 'overdue_alert'
  | 'team_open'
  | 'team_filled'
  | 'help_requested'
  | 'offer_broadcast'
  | 'festival_promotion'
  | 'announcement'
  | 'bulk_enquiry';

export type CustomerSegment = 'New' | 'Regular' | 'Repeat' | 'VIP';

export interface CustomerCrmRecord {
  uid: string;
  customerNotes: string;
  complaintNotes: string;
  preferences: string;
  allergens: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  categories?: string[];
  flavour: string;
  price: number;
  minPrice?: number;
  maxPrice?: number;
  weight?: string;
  cakeTypes?: string[];
  weights?: string[];
  description: string;
  ingredients?: string;
  nutrition?: string;
  imageUrl: string;
  imageId?: string;
  gallery?: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  isPublished: boolean;
  dietary?: string[];
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  dateOfBirth?: string;
  role: UserRole;
  branch?: BakeryBranch | '';
  jobRole?: string;
  employmentStatus?: EmploymentStatus;
  currentEmployeeId?: string;
  staffSlotId?: string;
  inviteHash?: string;
  sessionValidAfter?: number;
  mustChangePassword?: boolean;
  joinedAt?: Timestamp | null;
  accessRevokedAt?: Timestamp | null;
  notifyNewProducts: boolean;
  notifyOrderUpdates: boolean;
  notifyReminders: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Address {
  id: string;
  ownerId: string;
  label: string;
  recipientName: string;
  phone?: string;
  street: string;
  city: string;
  postalCode?: string;
  instructions?: string;
  isDefault: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface KitchenStaff {
  id: string;
  name: string;
  email: string;
  slotEmail?: string;
  phone?: string;
  branch?: BakeryBranch | '';
  jobRole?: string;
  specialty: string;
  skills?: string[];
  experienceYears?: number;
  tierCakeExperience?: boolean;
  completedOrdersCount?: number;
  maxActiveOrders?: number;
  shift: string;
  status: 'active' | 'off_duty';
  employmentStatus?: EmploymentStatus;
  accountStatus?: StaffAccountStatus;
  pendingInviteHash?: string;
  inviteExpiresAt?: Timestamp | null;
  lastInvitedAt?: Timestamp | null;
  currentEmployeeId?: string;
  linkedUid?: string;
  joinedAt?: Timestamp | null;
  sessionValidAfter?: number;
  mustChangePassword?: boolean;
  passwordResetSentAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type StaffInvitationStatus =
  | 'Pending Invitation'
  | 'Activated'
  | 'Revoked'
  | 'Expired';

export interface StaffInvitation {
  id: string; // SHA-256 hash of single-use raw token
  staffSlotId: string;
  currentEmployeeId?: string;
  name: string;
  email: string;
  phone?: string;
  branch: BakeryBranch;
  jobRole: string;
  role: 'kitchen_staff';
  status: StaffInvitationStatus;
  used: boolean;
  expiresAt?: Timestamp | null;
  createdBy: string;
  activatedByUid?: string;
  activatedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type KitchenReportType = 'shortage' | 'equipment' | 'quality' | 'delivery' | 'other';
export type KitchenReportSeverity = 'low' | 'medium' | 'high';
export type KitchenReportStatus = 'open' | 'in_review' | 'resolved';

export interface KitchenReport {
  id: string;
  reportType: KitchenReportType;
  severity: KitchenReportSeverity;
  title: string;
  description: string;
  branch: BakeryBranch | '';
  orderId?: string;
  orderNumber?: string;
  itemName?: string;
  reportedByUid: string;
  reportedByName: string;
  reportedByEmail: string;
  reportedByEmployeeId?: string;
  status: KitchenReportStatus;
  ownerNote?: string;
  resolvedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl: string;
  weight?: string;
  cakeType?: string;
}

export interface CustomCakeSizeOption {
  label: string;
  weight: string;
  serves: string;
  price: number;
}

export interface CustomCakeFlavourOption {
  name: string;
  category: string;
  basePriceHalfKg: number;
  imageUrl?: string;
}

export interface CustomCakeColorOption {
  name: string;
  swatches: string[];
}

export interface CustomCakeVisualOption {
  name: string;
  description?: string;
  imageUrl?: string;
}

export interface CustomCakeOptionsConfig {
  occasions: CustomCakeVisualOption[];
  shapes: CustomCakeVisualOption[];
  cakeTypes: string[];
  flavours: CustomCakeFlavourOption[];
  sizes: CustomCakeSizeOption[];
  frostings: string[];
  fillings: string[];
  colors: CustomCakeColorOption[];
  themes: CustomCakeVisualOption[];
  decorations: string[];
  updatedAt?: Timestamp | null;
}

export interface CustomCakeSpec {
  method: 'upload' | 'guided';
  occasion?: string;
  shape?: string;
  cakeType?: string;
  flavour: string;
  size: string;
  weight: string;
  designStyle?: string;
  colorCombination?: string;
  decorations?: string[];
  messageOnCake?: string;
  filling?: string;
  frosting?: string;
  tiers?: string;
  dietaryNotes?: string;
  additionalInstructions?: string;
  referenceImageId?: string;
  referenceImageUrl?: string;
  referenceImageIds?: string[];
  estimatedPrice: number;
  quoteStatus?: 'pending_quote' | 'confirmed';
  confirmedPrice?: number;
  quoteNote?: string;
}

export interface OrderTeamMember {
  staffSlotId: string;
  uid: string;
  employeeId: string;
  name: string;
  branch: BakeryBranch | '';
  method: 'owner_assigned' | 'volunteer';
  joinedAtMs: number;
  roleNote?: string;
}

export interface OrderQualityCheck {
  passed: boolean;
  checkedByUid?: string;
  checkedByEmployeeId?: string;
  checkedByName?: string;
  checkedAtMs?: number;
  note?: string;
}

export interface OrderHelpRequest {
  active: boolean;
  reason?: string;
  requestedByUid?: string;
  requestedByEmployeeId?: string;
  requestedByName?: string;
  requestedAtMs?: number;
}

export interface OrderTask {
  id: string;
  orderId: string;
  title: string;
  phase: TaskPhase;
  status: TaskStatus;
  assignedToUid: string;
  assignedToEmployeeId: string;
  assignedToName: string;
  notes?: string;
  delayReason?: string;
  startedAtMs?: number;
  completedAtMs?: number;
  createdByUid: string;
  createdByEmployeeId: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderComment {
  id: string;
  orderId: string;
  authorUid: string;
  authorEmployeeId: string;
  authorName: string;
  authorRole: UserRole;
  branch: BakeryBranch | '';
  message: string;
  createdAt?: Timestamp | null;
}

export interface EmployeeOrderSummary {
  orderId: string;
  orderNumber: string;
  branch: BakeryBranch | '';
  roleNote: string;
  orderStatus: string;
  tasksAssigned: number;
  tasksCompleted: number;
  taskTitles: string[];
  prepNotes: string;
  delays: string[];
  startedAtMs?: number;
  completedAtMs?: number;
}

export interface EmployeeHistoryRecord {
  id: string;
  employmentId: string;
  slotId: string;
  email?: string;
  slotEmail?: string; // Backward compatibility for archived legacy records
  linkedUid: string;
  employeeName: string;
  branch: BakeryBranch | '';
  skills: string[];
  experienceYears: number;
  tierCakeExperience: boolean;
  phone?: string;
  shift: string;
  joinedAtMs: number;
  leftAtMs: number;
  replacedByOwnerUid: string;
  replacedByOwnerName: string;
  replacementReason: string;
  successorEmployeeId: string;
  successorName: string;
  historyBackupConfirmed: boolean;
  totalOrdersWorked: number;
  completedTasksCount: number;
  pendingTasksReassigned: number;
  ordersWorked: EmployeeOrderSummary[];
  createdAt?: Timestamp | null;
}

export type AuditLogType =
  | 'owner_assigned'
  | 'opened_for_volunteers'
  | 'staff_volunteered'
  | 'team_filled'
  | 'team_reopened'
  | 'task_created'
  | 'task_updated'
  | 'quality_check'
  | 'help_requested'
  | 'branch_changed'
  | 'staff_created'
  | 'staff_replaced'
  | 'password_reset_sent'
  | 'staff_deactivated'
  | 'order_status_updated';

export interface ProductionAuditLog {
  id: string;
  type: AuditLogType;
  orderId?: string;
  orderNumber?: string;
  branch?: BakeryBranch | '';
  staffSlotId?: string;
  actorUid: string;
  actorEmployeeId?: string;
  actorName: string;
  actorRole: UserRole;
  targetUid?: string;
  targetEmployeeId?: string;
  targetName?: string;
  summary: string;
  createdAt?: Timestamp | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  orderType: 'catalog' | 'custom_upload' | 'custom_guided' | 'mixed';
  items: OrderItem[];
  customCake?: CustomCakeSpec;
  fulfillmentType: 'delivery' | 'pickup';
  deliveryAddress?: string;
  deliveryDate: string;
  deliveryTime: string;
  prepDeadline: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'cash_on_delivery' | 'pay_on_pickup' | 'card_confirmed' | 'online_razorpay_test';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  paymentMode?: 'test';
  status: OrderStatus;
  assignedStaffId: string;
  assignedStaffUid?: string;
  assignedStaffName: string;
  branch?: BakeryBranch | '';
  assignmentMethod?: AssignmentMethod;
  assignedByUid?: string;
  assignedByName?: string;
  assignedAt?: Timestamp | null;
  staffRequired?: number;
  teamOpenForVolunteers?: boolean;
  assignedStaffUids?: string[];
  assignedMembers?: OrderTeamMember[];
  tasksCount?: number;
  tasksCompletedCount?: number;
  finalQualityCheck?: OrderQualityCheck;
  helpRequested?: OrderHelpRequest;
  teamClosedAtMs?: number;
  kitchenNotes: string;
  reminderSentTwoDays: boolean;
  bulkEnquiryId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BakeryNotification {
  id: string;
  recipientUid: string;
  recipientRole: UserRole;
  type: NotificationType;
  title: string;
  message: string;
  productId?: string;
  productName?: string;
  productImage?: string;
  productPrice?: number;
  orderId?: string;
  orderNumber?: string;
  isRead: boolean;
  dedupeKey: string;
  createdAt?: Timestamp | null;
}

export type BroadcastCampaignKind = 'promotion' | 'announcement';
export type BroadcastCampaignStatus = 'draft' | 'scheduled' | 'published' | 'archived';
export type BroadcastAudience = CustomerSegment | 'all_customers';
export type FestivalOccasion =
  | 'Christmas'
  | 'New Year'
  | "Valentine's Day"
  | 'Diwali'
  | 'Pongal'
  | "Mother's Day"
  | 'Seasonal Special'
  | 'Other';

export const FESTIVAL_OCCASIONS: FestivalOccasion[] = [
  'Christmas',
  'New Year',
  "Valentine's Day",
  'Diwali',
  'Pongal',
  "Mother's Day",
  'Seasonal Special',
  'Other',
];

export interface BroadcastCampaign {
  id: string;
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
  eligibleCount: number;
  notificationsCreated: number;
  skippedDuplicates: number;
  publishedAt?: Timestamp | null;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type BulkEnquiryStatus =
  | 'new'
  | 'reviewing'
  | 'quoted'
  | 'accepted'
  | 'rejected'
  | 'converted';

export interface BulkEnquiry {
  id: string;
  enquiryNumber: string;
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
  status: BulkEnquiryStatus;
  quotedPrice?: number;
  quotationNote?: string;
  convertedOrderId?: string;
  convertedOrderNumber?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type CustomCakeEnquiryStatus =
  | 'new'
  | 'reviewing'
  | 'quoted'
  | 'accepted'
  | 'rejected'
  | 'converted';

export interface CustomCakeEnquiry {
  id: string;
  enquiryNumber: string;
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
  status: CustomCakeEnquiryStatus;
  quotedPrice?: number;
  quotationNote?: string;
  convertedOrderId?: string;
  convertedOrderNumber?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type BroadcastEmailStatus =
  | 'pending'
  | 'not_configured'
  | 'no_recipients'
  | 'sent'
  | 'partial'
  | 'failed';

export interface ProductBroadcast {
  id: string;
  productId: string;
  productName: string;
  productImage?: string;
  productPrice: number;
  kind?: 'product' | 'offer' | 'promotion' | 'announcement';
  audience?: BroadcastAudience;
  message?: string;
  campaignId?: string;
  eligibleCount?: number;
  skippedDuplicates?: number;
  recipientCount: number;
  sentBy: string;
  status: 'sent' | 'partial';
  sentAt?: Timestamp | null;
  emailStatus?: BroadcastEmailStatus;
  emailProvider?: string;
  emailEligibleCount?: number;
  emailSentCount?: number;
  emailFailedCount?: number;
  emailSkippedInvalidCount?: number;
  emailMessage?: string;
  emailAttemptedAt?: Timestamp | null;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  quantity: number;
  selectedCakeType?: string;
  selectedWeight?: string;
  unitPrice: number;
}

export type AppView =
  | 'store'
  | 'cakes'
  | 'products'
  | 'catalog'
  | 'about'
  | 'our-kitchen'
  | 'contact'
  | 'gallery'
  | 'custom-cake'
  | 'cart'
  | 'orders'
  | 'account'
  | 'notifications'
  | 'owner'
  | 'kitchen'
  | 'login'
  | 'activate-staff';
