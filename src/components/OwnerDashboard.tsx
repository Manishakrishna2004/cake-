import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  BellRing,
  Building2,
  ChefHat,
  ClipboardList,
  Copy,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  ShieldBan,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  daysUntilDate,
  formatCurrency,
  formatShortDate,
  formatTimestamp,
  getOrderUrgency,
  isSameDay,
} from '../lib/dateUtils';
import {
  deleteKitchenStaffMember,
  deleteProduct,
  fetchAllUsers,
  fetchBroadcastHistory,
  saveKitchenStaffMember,
  saveProductAndNotify,
  syncTwoDayDeliveryReminders,
  updateOrderByOwner,
  updateUserProfile,
  uploadCompressedImage,
} from '../lib/firestoreService';
import {
  convertExistingCustomerToKitchenStaff,
  countPendingInvitationsForStaff,
  createAndSendStaffInvitation,
  getResolvedStaffAccountStatus,
  resendStaffInvitation,
  toggleStaffAccountStatus,
  updateKitchenReportStatus,
  type SendInvitationApiResult,
} from '../lib/staffInviteService';
import {
  assignOrderToMultipleStaff,
  deactivateStaffSlot,
  fetchAllEmployeeHistory,
  fetchProductionAuditLogs,
  getOrderAssignmentMethod,
  getOrderBranchLabel,
  getStaffActiveWorkload,
  makeEmployeeId,
  publishOrderForVolunteers,
  sendStaffPasswordResetEmail,
  writeProductionAuditLog,
} from '../lib/productionService';
import {
  broadcastOfferToSegment,
  buildCustomerRows,
  fetchAllCustomerCrmRecords,
  fetchCustomerAddressesForOwner,
  isGenuineCustomer,
} from '../lib/customerCrm';
import {
  fetchAllBulkEnquiries,
  fetchAllCampaigns,
  fetchAllCustomCakeEnquiries,
} from '../lib/broadcastService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import {
  BAKERY_BRANCHES,
  PRODUCT_CATEGORIES,
  getBranchLabel,
  isKitchenRole,
  type Address,
  type AssignmentMethod,
  type BakeryBranch,
  type BroadcastAudience,
  type BroadcastCampaign,
  type BulkEnquiry,
  type CustomCakeEnquiry,
  type CustomCakeOptionsConfig,
  type CustomerCrmRecord,
  type EmployeeHistoryRecord,
  type KitchenReport,
  type KitchenReportStatus,
  type KitchenStaff,
  type Order,
  type OrderStatus,
  type Product,
  type ProductBroadcast,
  type ProductionAuditLog,
  type UserProfile,
} from '../types/bakery';
import { CustomCakeOptionsEditor } from './CustomCakeOptionsEditor';
import { EmployeeHistoryViewer } from './EmployeeHistoryViewer';
import { OrderTeamPanel } from './OrderTeamPanel';
import { OwnerBroadcastsPanel, type BroadcastSection } from './OwnerBroadcastsPanel';
import { OwnerCustomersPanel } from './OwnerCustomersPanel';
import { OwnerProductionPanel } from './OwnerProductionPanel';
import { OwnerReportsPanel } from './OwnerReportsPanel';
import { SafeImage } from './SafeImage';
import { StaffReplacementModal } from './StaffReplacementModal';

export type OwnerTab =
  | 'overview'
  | 'production'
  | 'orders'
  | 'products'
  | 'custom-options'
  | 'customers'
  | 'kitchen'
  | 'reports';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Order Received',
  'Confirmed',
  'Order Confirmed',
  'Preparation Started',
  'Preparing',
  'In Progress',
  'Preparation Completed',
  'Ready for Pickup / Delivery',
  'Ready for Pickup / Out for Delivery',
  'Out for Delivery',
  'Completed',
  'Rejected',
];

interface OwnerDashboardProps {
  ownerProfile: UserProfile;
  products: Product[];
  orders: Order[];
  staff: KitchenStaff[];
  customOptions: CustomCakeOptionsConfig;
  activeTab?: OwnerTab;
  onTabChange?: (next: OwnerTab) => void;
  onCustomOptionsSaved: (next: CustomCakeOptionsConfig) => void;
  onToast: (message: string) => void;
}

export function OwnerDashboard({
  ownerProfile,
  products,
  orders,
  staff,
  customOptions,
  activeTab,
  onTabChange,
  onCustomOptionsSaved,
  onToast,
}: OwnerDashboardProps) {
  const [internalTab, setInternalTab] = useState<OwnerTab>('overview');
  const tab = activeTab ?? internalTab;
  const setTab = onTabChange ?? setInternalTab;
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [broadcasts, setBroadcasts] = useState<ProductBroadcast[]>([]);
  const [employeeHistory, setEmployeeHistory] = useState<EmployeeHistoryRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<ProductionAuditLog[]>([]);
  const [crmMap, setCrmMap] = useState<Record<string, CustomerCrmRecord>>({});
  const [addressesMap, setAddressesMap] = useState<Record<string, Address[]>>({});
  const [campaigns, setCampaigns] = useState<BroadcastCampaign[]>([]);
  const [bulkEnquiries, setBulkEnquiries] = useState<BulkEnquiry[]>([]);
  const [customCakeEnquiries, setCustomCakeEnquiries] = useState<CustomCakeEnquiry[]>([]);
  const [reportsSubView, setReportsSubView] = useState<'broadcasts' | 'reports'>('broadcasts');
  const [broadcastSection, setBroadcastSection] = useState<BroadcastSection>('new_products');
  const [broadcastAudience, setBroadcastAudience] = useState<BroadcastAudience>('all_customers');

  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'urgent' | 'custom' | 'completed'>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderBranch, setOrderBranch] = useState<BakeryBranch | ''>('');
  const [orderAllocationMethod, setOrderAllocationMethod] = useState<AssignmentMethod>('owner_assigned');
  const [orderSelectedStaffIds, setOrderSelectedStaffIds] = useState<string[]>([]);
  const [orderRoleNotes, setOrderRoleNotes] = useState<Record<string, string>>({});
  const [orderStaffRequired, setOrderStaffRequired] = useState('2');
  const [orderKeepMembersOnReopen, setOrderKeepMembersOnReopen] = useState(true);
  const [orderDeadline, setOrderDeadline] = useState('');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Confirmed');
  const [orderPayment, setOrderPayment] = useState<Order['paymentStatus']>('pending');
  const [orderNotes, setOrderNotes] = useState('');
  const [orderQuotePrice, setOrderQuotePrice] = useState('');
  const [orderQuoteNote, setOrderQuoteNote] = useState('');
  const [orderSaving, setOrderSaving] = useState(false);

  const [productSearch, setProductSearch] = useState('');
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<string>('Fresh Cream Cake');
  const [pFlavour, setPFlavour] = useState('');
  const [pPrice, setPPrice] = useState('450');
  const [pMaxPrice, setPMaxPrice] = useState('');
  const [pCakeTypes, setPCakeTypes] = useState('Eggless, With Egg');
  const [pWeights, setPWeights] = useState('0.5 Kg, 1 Kg, 1.5 Kg, 2 Kg, 5 Kg');
  const [pDesc, setPDesc] = useState('');
  const [pImageUrl, setPImageUrl] = useState('https://cakeplus.in/wp-content/uploads/2026/02/Chocolate-cake.png');
  const [pImagePreview, setPImagePreview] = useState<string | null>(null);
  const [pAvailable, setPAvailable] = useState(true);
  const [pFeatured, setPFeatured] = useState(false);
  const [pPublished, setPPublished] = useState(true);
  const [pSaving, setPSaving] = useState(false);

  const [staffSubTab, setStaffSubTab] = useState<'active' | 'history' | 'reports'>('active');
  const [staffBranchFilter, setStaffBranchFilter] = useState<string>('all');
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [editingStaff, setEditingStaff] = useState<KitchenStaff | null>(null);
  const [replacingStaff, setReplacingStaff] = useState<KitchenStaff | null>(null);
  const [sName, setSName] = useState('');
  const [sBranch, setSBranch] = useState<BakeryBranch>('Nallur');
  const [sEmail, setSEmail] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sJobRole, setSJobRole] = useState('Cake Baker & Decorator');
  const [sSpecialty, setSSpecialty] = useState('');
  const [sSkills, setSSkills] = useState('Fresh Cream, Decoration');
  const [sExpYears, setSExpYears] = useState('1');
  const [sTierExp, setSTierExp] = useState(false);
  const [sMaxCap, setSMaxCap] = useState('4');
  const [sShift, setSShift] = useState('Morning · 09:00 – 17:00');
  const [sSaving, setSSaving] = useState(false);
  const [sError, setSError] = useState<string | null>(null);
  const [inviteBanner, setInviteBanner] = useState<{
    staffName: string;
    email: string;
    branchLabel: string;
    result: SendInvitationApiResult;
  } | null>(null);
  const [resendingStaffId, setResendingStaffId] = useState<string | null>(null);
  const [kitchenReports, setKitchenReports] = useState<KitchenReport[]>([]);
  const [reportNotesMap, setReportNotesMap] = useState<Record<string, string>>({});
  const [convertingCustomer, setConvertingCustomer] = useState<{
    user: UserProfile;
    existingStaffSlot: KitchenStaff | null;
    ordersCount: number;
    pendingInvitationsCount: number | null;
    name: string;
    phone: string;
    branch: BakeryBranch;
    jobRole: string;
    specialty: string;
    shift: string;
    skills: string[];
    experienceYears: number;
    tierCakeExperience: boolean;
    maxActiveOrders: number;
  } | null>(null);
  const [convertBusy, setConvertBusy] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  const openConvertPreview = (payload: {
    user: UserProfile;
    existingStaffSlot: KitchenStaff | null;
    ordersCount: number;
    name: string;
    phone: string;
    branch: BakeryBranch;
    jobRole: string;
    specialty: string;
    shift: string;
    skills: string[];
    experienceYears: number;
    tierCakeExperience: boolean;
    maxActiveOrders: number;
  }) => {
    setConvertError(null);
    setConvertingCustomer({
      ...payload,
      pendingInvitationsCount: null,
    });
    void countPendingInvitationsForStaff(
      payload.user.email,
      payload.existingStaffSlot?.pendingInviteHash
    ).then((count) => {
      setConvertingCustomer((prev) =>
        prev && prev.user.uid === payload.user.uid
          ? { ...prev, pendingInvitationsCount: count }
          : prev
      );
    });
  };

  const matchedCustomerForEmail = useMemo(() => {
    if (editingStaff) return null;
    const normalized = sEmail.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) return null;
    return (
      users.find(
        (u) => u.email.trim().toLowerCase() === normalized && u.role === 'customer'
      ) || null
    );
  }, [editingStaff, sEmail, users]);

  const [salesRange, setSalesRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const refreshOwnerMeta = async () => {
    const [u, b, h, logs, crm, campList, enqList, customEnqList, reportsSnap] = await Promise.all([
      fetchAllUsers().catch((err) => {
        console.error('Failed to fetch users:', err);
        return [] as UserProfile[];
      }),
      fetchBroadcastHistory().catch(() => [] as ProductBroadcast[]),
      fetchAllEmployeeHistory().catch(() => []),
      fetchProductionAuditLogs().catch(() => []),
      fetchAllCustomerCrmRecords().catch(() => ({} as Record<string, CustomerCrmRecord>)),
      fetchAllCampaigns().catch(() => [] as BroadcastCampaign[]),
      fetchAllBulkEnquiries().catch(() => [] as BulkEnquiry[]),
      fetchAllCustomCakeEnquiries().catch(() => [] as CustomCakeEnquiry[]),
      getDocs(query(collection(db, 'kitchenReports'), orderBy('createdAt', 'desc'))).catch(() => null),
    ]);
    setUsers(u);
    setBroadcasts(b);
    setEmployeeHistory(h);
    setAuditLogs(logs);
    setCrmMap(crm);
    setCampaigns(campList);
    setBulkEnquiries(enqList);
    setCustomCakeEnquiries(customEnqList);
    if (reportsSnap) {
      setKitchenReports(
        reportsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as KitchenReport)
      );
    }

    // Fetch saved addresses only for genuine customers (never internal staff/owner).
    const genuineCustomers = u.filter((user) => isGenuineCustomer(user, staff, ownerProfile.uid));
    if (genuineCustomers.length > 0) {
      const addrEntries = await Promise.all(
        genuineCustomers.map(async (cust) => {
          try {
            const addrs = await fetchCustomerAddressesForOwner(cust.uid);
            return [cust.uid, addrs] as const;
          } catch {
            return [cust.uid, [] as Address[]] as const;
          }
        })
      );
      const nextAddrMap: Record<string, Address[]> = {};
      addrEntries.forEach(([uid, addrs]) => {
        nextAddrMap[uid] = addrs;
      });
      setAddressesMap(nextAddrMap);
    } else {
      setAddressesMap({});
    }
  };

  useEffect(() => {
    void refreshOwnerMeta();
  }, [tab]);

  const customerRows = useMemo(
    () => buildCustomerRows(users, orders, staff, ownerProfile.uid, crmMap, addressesMap),
    [users, orders, staff, ownerProfile.uid, crmMap, addressesMap]
  );

  const metrics = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'Order Received').length;
    const completed = orders.filter((o) => o.status === 'Completed').length;
    const urgent = orders.filter((o) => {
      const u = getOrderUrgency(o);
      return u === 'overdue' || u === 'today' || u === 'due_soon';
    });
    const revenue = orders
      .filter((o) => o.status !== 'Rejected')
      .reduce((sum, o) => sum + o.total, 0);
    return { total: orders.length, pending, completed, urgent, revenue };
  }, [orders]);

  const salesChartData = useMemo(() => {
    const now = new Date();
    if (salesRange === 'daily') {
      return Array.from({ length: 7 }, (_, idx) => {
        const d = new Date(now);
        d.setDate(now.getDate() - (6 - idx));
        const dayOrders = orders.filter(
          (o) => o.status !== 'Rejected' && isSameDay(o.createdAt, d)
        );
        return {
          label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
          sales: dayOrders.reduce((s, o) => s + o.total, 0),
        };
      });
    }
    if (salesRange === 'weekly') {
      return [3, 2, 1, 0].map((w) => {
        const start = new Date(now);
        start.setDate(now.getDate() - (w + 1) * 7);
        const end = new Date(now);
        end.setDate(now.getDate() - w * 7);
        const weekOrders = orders.filter((o) => {
          if (o.status === 'Rejected' || !o.createdAt) return false;
          const t = o.createdAt.toDate().getTime();
          return t >= start.getTime() && t <= end.getTime();
        });
        return {
          label: w === 0 ? 'This Week' : `${w}w Ago`,
          sales: weekOrders.reduce((s, o) => s + o.total, 0),
        };
      });
    }
    const groups = new Map<string, number>();
    orders
      .filter((o) => o.status !== 'Rejected')
      .forEach((o) => {
        const key = o.orderType === 'catalog' ? 'Menu Orders' : 'Custom Cakes';
        groups.set(key, (groups.get(key) ?? 0) + o.total);
      });
    return Array.from(groups.entries()).map(([label, sales]) => ({ label, sales }));
  }, [orders, salesRange]);

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (orderFilter === 'pending') return o.status === 'Order Received';
        if (orderFilter === 'urgent') {
          const u = getOrderUrgency(o);
          return u === 'overdue' || u === 'today' || u === 'due_soon';
        }
        if (orderFilter === 'custom') return o.orderType !== 'catalog';
        if (orderFilter === 'completed') return o.status === 'Completed';
        return true;
      }),
    [orders, orderFilter]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const openOrderModal = (order: Order) => {
    setSelectedOrder(order);
    setOrderBranch((order.branch as BakeryBranch) || '');
    setOrderAllocationMethod(getOrderAssignmentMethod(order));
    const initialIds = order.assignedMembers?.length
      ? order.assignedMembers.map((m) => m.staffSlotId).filter(Boolean)
      : order.assignedStaffId
        ? [order.assignedStaffId]
        : [];
    setOrderSelectedStaffIds(initialIds);
    const notesMap: Record<string, string> = {};
    (order.assignedMembers || []).forEach((m) => {
      if (m.staffSlotId && m.roleNote) notesMap[m.staffSlotId] = m.roleNote;
    });
    setOrderRoleNotes(notesMap);
    setOrderStaffRequired(String(order.staffRequired || Math.max(2, initialIds.length || 2)));
    setOrderKeepMembersOnReopen(Boolean(order.assignedMembers?.length));
    setOrderDeadline(order.prepDeadline || order.deliveryDate);
    setOrderStatus(order.status);
    setOrderPayment(order.paymentStatus);
    setOrderNotes(order.kitchenNotes);
    if (order.customCake) {
      const existingConfirmed = order.customCake.confirmedPrice ?? order.subtotal;
      setOrderQuotePrice(
        existingConfirmed > 0 ? String(existingConfirmed) : String(order.customCake.estimatedPrice || '')
      );
      setOrderQuoteNote(order.customCake.quoteNote ?? '');
    } else {
      setOrderQuotePrice('');
      setOrderQuoteNote('');
    }
  };

  const handleSaveOrder = async () => {
    if (!selectedOrder) return;
    setOrderSaving(true);
    try {
      let updatedSpec = selectedOrder.customCake;
      let nextSubtotal: number | undefined;
      let nextTotal: number | undefined;

      if (selectedOrder.customCake) {
        const parsedPrice = Number(orderQuotePrice);
        const confirmQuote =
          !Number.isNaN(parsedPrice) && parsedPrice > 0 && orderStatus !== 'Rejected';
        updatedSpec = {
          ...selectedOrder.customCake,
          quoteNote: orderQuoteNote.trim(),
          ...(confirmQuote
            ? {
                confirmedPrice: Math.round(parsedPrice),
                quoteStatus: 'confirmed' as const,
              }
            : {}),
        };
        if (confirmQuote) {
          nextSubtotal = Math.round(parsedPrice);
          nextTotal = Math.round(parsedPrice) + selectedOrder.deliveryFee;
        }
      }

      if (orderAllocationMethod === 'staff_self_selection') {
        if (!orderBranch) {
          onToast('Please choose a branch before opening an order for staff self-selection.');
          return;
        }
        // Save quote/payment changes first if any
        if (orderPayment !== selectedOrder.paymentStatus || updatedSpec !== selectedOrder.customCake) {
          await updateOrderByOwner(selectedOrder, {
            paymentStatus: orderPayment,
            ...(updatedSpec ? { customCake: updatedSpec } : {}),
            ...(nextSubtotal !== undefined ? { subtotal: nextSubtotal } : {}),
            ...(nextTotal !== undefined ? { total: nextTotal } : {}),
          });
        }
        await publishOrderForVolunteers({
          order: selectedOrder,
          ownerProfile,
          branch: orderBranch,
          staffRequired: Math.max(1, Number(orderStaffRequired) || 1),
          prepDeadline: orderDeadline,
          kitchenNotes: orderNotes,
          branchStaff: staff,
          keepExistingMembers: orderKeepMembersOnReopen,
          status: orderStatus === 'Order Received' ? 'Order Confirmed' : orderStatus,
        });
        onToast(`${selectedOrder.orderNumber} published to ${orderBranch} Open Team Orders.`);
      } else {
        const chosenStaff = staff.filter((s) => orderSelectedStaffIds.includes(s.id));
        await assignOrderToMultipleStaff({
          order: selectedOrder,
          ownerProfile,
          branch: orderBranch,
          selectedStaff: chosenStaff,
          prepDeadline: orderDeadline,
          kitchenNotes: orderNotes,
          status: orderStatus,
          paymentStatus: orderPayment,
          roleNotes: orderRoleNotes,
          customCake: updatedSpec,
          subtotal: nextSubtotal,
          total: nextTotal,
          users,
        });
        onToast(`Order ${selectedOrder.orderNumber} updated.`);
      }
      await refreshOwnerMeta();
      setSelectedOrder(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setOrderSaving(false);
    }
  };

  const openNewProductForm = () => {
    setEditingProduct(null);
    setPName('');
    setPCategory('Fresh Cream Cake');
    setPFlavour('');
    setPPrice('450');
    setPMaxPrice('950');
    setPCakeTypes('Eggless, With Egg');
    setPWeights('0.5 Kg, 1 Kg, 1.5 Kg, 2 Kg, 5 Kg');
    setPDesc('');
    setPImageUrl('https://cakeplus.in/wp-content/uploads/2026/02/Chocolate-cake.png');
    setPImagePreview(null);
    setPAvailable(true);
    setPFeatured(false);
    setPPublished(true);
    setShowProductForm(true);
  };

  const openEditProductForm = (p: Product) => {
    setEditingProduct(p);
    setPName(p.name);
    setPCategory(p.category);
    setPFlavour(p.flavour);
    setPPrice(String(p.price));
    setPMaxPrice(p.maxPrice ? String(p.maxPrice) : '');
    setPCakeTypes((p.cakeTypes ?? []).join(', '));
    setPWeights((p.weights ?? []).join(', '));
    setPDesc(p.description);
    setPImageUrl(p.imageUrl);
    setPImagePreview(null);
    setPAvailable(p.isAvailable);
    setPFeatured(p.isFeatured);
    setPPublished(p.isPublished);
    setShowProductForm(true);
  };

  const handleProductImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file, 720, 0.72);
    setPImagePreview(compressed);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setPSaving(true);
    try {
      let imageId = editingProduct?.imageId ?? '';
      let imageUrl = pImageUrl;
      if (pImagePreview) {
        imageId = await uploadCompressedImage(
          ownerProfile.uid,
          'product',
          pImagePreview,
          `${pName || 'cakeplus-product'}.jpg`
        );
        imageUrl = `imgref:${imageId}`;
      }

      const typesList = pCakeTypes
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const weightsList = pWeights
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean);

      const result = await saveProductAndNotify(
        ownerProfile.uid,
        {
          name: pName,
          category: pCategory,
          categories: [pCategory],
          flavour: pFlavour || pName,
          price: Number(pPrice) || 0,
          minPrice: Number(pPrice) || 0,
          maxPrice: Number(pMaxPrice) || Number(pPrice) || 0,
          weight: weightsList.join(', '),
          cakeTypes: typesList,
          weights: weightsList,
          description: pDesc,
          imageUrl,
          imageId,
          gallery: editingProduct?.gallery ?? [imageUrl],
          isAvailable: pAvailable,
          isFeatured: pFeatured,
          isPublished: pPublished,
        },
        editingProduct?.id,
        editingProduct?.isPublished ?? false
      );

      setShowProductForm(false);
      await refreshOwnerMeta();
      const br = result.broadcastResult;
      if (br && !br.alreadyBroadcast) {
        const emailSuffix =
          br.emailStatus === 'sent'
            ? ` Email accepted for ${br.emailSentCount} recipient(s).`
            : br.emailStatus === 'partial'
              ? ` Email accepted for ${br.emailSentCount}, failed for ${br.emailFailedCount}.`
              : br.emailStatus === 'not_configured'
                ? ' Email disabled (RESEND_API_KEY / EMAIL_FROM not configured).'
                : br.emailStatus === 'failed'
                  ? ' Email delivery failed (check Broadcast History).'
                  : br.emailStatus === 'no_recipients'
                    ? ' No valid customer emails to send.'
                    : '';
        onToast(
          `Published "${pName}" — ${br.notifiedCount} in-app alert(s) created.${emailSuffix}`
        );
      } else {
        onToast(`Saved "${pName}".`);
      }
    } finally {
      setPSaving(false);
    }
  };

  const resetStaffForm = () => {
    setEditingStaff(null);
    setSName('');
    setSEmail('');
    setSPhone('');
    setSJobRole('Cake Baker & Decorator');
    setSSpecialty('');
    setSSkills('Fresh Cream, Decoration');
    setSExpYears('1');
    setSTierExp(false);
    setSMaxCap('4');
    setSShift('Morning · 09:00 – 17:00');
    setSError(null);
  };

  const openEditStaffForm = (member: KitchenStaff) => {
    setEditingStaff(member);
    setSName(member.name);
    setSBranch((member.branch as BakeryBranch) || 'Nallur');
    setSEmail(member.email || member.slotEmail || '');
    setSPhone(member.phone || '');
    setSJobRole(member.jobRole || member.specialty || 'Cake Baker & Decorator');
    setSSpecialty(member.specialty);
    setSSkills((member.skills || [member.specialty]).join(', '));
    setSExpYears(String(member.experienceYears ?? 1));
    setSTierExp(Boolean(member.tierCakeExperience));
    setSMaxCap(String(member.maxActiveOrders ?? 4));
    setSShift(member.shift);
    setSError(null);
    setShowStaffForm(true);
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    setSError(null);
    if (!sName.trim() || !sEmail.trim()) return;
    if (!sJobRole.trim() || sJobRole.trim().length < 2) {
      setSError('Please enter a Job Role / Designation (e.g., Cake Decorator, Head Baker).');
      return;
    }

    setSSaving(true);
    try {
      const normalizedEmail = sEmail.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        setSError('Please enter a valid personal email address.');
        setSSaving(false);
        return;
      }

      let matchedUser = users.find((u) => u.email.trim().toLowerCase() === normalizedEmail) || null;
      if (!matchedUser && !editingStaff) {
        const directSnap = await getDocs(
          query(collection(db, 'users'), where('email', '==', normalizedEmail), limit(1))
        ).catch(() => null);
        if (directSnap && !directSnap.empty) {
          matchedUser = directSnap.docs[0].data() as UserProfile;
        }
      }
      const duplicateStaff = staff.find(
        (m) =>
          m.id !== editingStaff?.id &&
          ((m.email || '').trim().toLowerCase() === normalizedEmail ||
            (m.slotEmail || '').trim().toLowerCase() === normalizedEmail)
      );
      const canReuseSlotForCustomer =
        !editingStaff &&
        matchedUser?.role === 'customer' &&
        duplicateStaff &&
        (!duplicateStaff.linkedUid || duplicateStaff.linkedUid === matchedUser.uid);

      if (duplicateStaff && !canReuseSlotForCustomer) {
        setSError(
          `This email address is already assigned to ${duplicateStaff.name} (${getBranchLabel(duplicateStaff.branch)}). Each staff member must have a unique email address.`
        );
        setSSaving(false);
        return;
      }

      const parsedSkills = sSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const safeSkills = parsedSkills.length > 0 ? parsedSkills : [sJobRole.trim()];

      if (editingStaff) {
        await saveKitchenStaffMember(
          {
            name: sName.trim(),
            email: normalizedEmail,
            ...(editingStaff.slotEmail ? { slotEmail: editingStaff.slotEmail } : {}),
            phone: sPhone.trim(),
            branch: sBranch,
            jobRole: sJobRole.trim(),
            specialty: sSpecialty.trim() || sJobRole.trim(),
            skills: safeSkills,
            experienceYears: Number(sExpYears) || 0,
            tierCakeExperience: sTierExp,
            maxActiveOrders: Number(sMaxCap) || 4,
            completedOrdersCount: editingStaff.completedOrdersCount ?? 0,
            shift: sShift.trim(),
            status: editingStaff.status,
            employmentStatus: editingStaff.employmentStatus ?? 'Active',
            accountStatus: getResolvedStaffAccountStatus(editingStaff),
            ...(editingStaff.pendingInviteHash ? { pendingInviteHash: editingStaff.pendingInviteHash } : {}),
            currentEmployeeId: editingStaff.currentEmployeeId || makeEmployeeId(),
            linkedUid: editingStaff.linkedUid || '',
          },
          editingStaff.id
        );
        if (editingStaff.linkedUid) {
          await updateUserProfile(editingStaff.linkedUid, {
            name: sName.trim(),
            phone: sPhone.trim(),
            branch: sBranch,
            jobRole: sJobRole.trim(),
          });
        }
        const emailChanged =
          (editingStaff.email || editingStaff.slotEmail || '').trim().toLowerCase() !==
          normalizedEmail;
        resetStaffForm();
        setShowStaffForm(false);
        await refreshOwnerMeta();
        onToast(
          emailChanged && getResolvedStaffAccountStatus(editingStaff) === 'Pending Invitation'
            ? `Updated email for ${sName.trim()}. Click "Resend Invitation" to generate a link for ${normalizedEmail}.`
            : `Updated staff details for ${sName.trim()}.`
        );
        return;
      }

      if (matchedUser) {
        if (matchedUser.role === 'owner') {
          setSError(
            `The email ${normalizedEmail} belongs to the Cake+ Owner account and cannot be converted to Kitchen Staff.`
          );
          setSSaving(false);
          return;
        }
        if (isKitchenRole(matchedUser.role)) {
          setSError(
            `The email ${normalizedEmail} is already registered as a Kitchen Staff account (${matchedUser.name}).`
          );
          setSSaving(false);
          return;
        }
        // Customer account found: open safe conversion preview with zero auto-deletion
        const existingStaffSlot =
          staff.find((m) => m.linkedUid === matchedUser.uid) ||
          duplicateStaff ||
          null;
        const ordersCount = orders.filter((o) => o.customerId === matchedUser.uid).length;
        openConvertPreview({
          user: matchedUser,
          existingStaffSlot,
          ordersCount,
          name: sName.trim(),
          phone: sPhone.trim(),
          branch: sBranch,
          jobRole: sJobRole.trim(),
          specialty: sSpecialty.trim() || sJobRole.trim(),
          shift: sShift.trim(),
          skills: safeSkills,
          experienceYears: Number(sExpYears) || 0,
          tierCakeExperience: sTierExp,
          maxActiveOrders: Number(sMaxCap) || 4,
        });
        setSSaving(false);
        return;
      }

      // Send single-use invitation without the Owner ever creating or seeing a password
      const { staffId, employeeId, invitation } = await createAndSendStaffInvitation({
        name: sName.trim(),
        email: normalizedEmail,
        phone: sPhone.trim(),
        branch: sBranch,
        jobRole: sJobRole.trim(),
        specialty: sSpecialty.trim() || sJobRole.trim(),
        shift: sShift.trim(),
        skills: safeSkills,
        experienceYears: Number(sExpYears) || 0,
        tierCakeExperience: sTierExp,
        maxActiveOrders: Number(sMaxCap) || 4,
        ownerUid: ownerProfile.uid,
        ownerName: ownerProfile.name,
      });

      await writeProductionAuditLog({
        type: 'staff_created',
        branch: sBranch,
        staffSlotId: staffId,
        actorUid: ownerProfile.uid,
        actorName: ownerProfile.name,
        actorRole: 'owner',
        targetEmployeeId: employeeId,
        targetName: sName.trim(),
        summary: `Sent Kitchen Staff invitation to ${sName.trim()} (${normalizedEmail}) for ${getBranchLabel(sBranch)} — ${sJobRole.trim()}.`,
      });

      const branchLabel = getBranchLabel(sBranch);
      const staffName = sName.trim();
      setInviteBanner({
        staffName,
        email: normalizedEmail,
        branchLabel,
        result: invitation,
      });

      resetStaffForm();
      setShowStaffForm(false);
      await refreshOwnerMeta();
      onToast(
        invitation.emailSent
          ? `Invitation email sent to ${normalizedEmail} for ${branchLabel}.`
          : `Pending invitation created for ${staffName}. Share the one-time activation link below.`
      );
    } catch (err) {
      setSError(err instanceof Error ? err.message : 'Unable to send Kitchen Staff invitation.');
    } finally {
      setSSaving(false);
    }
  };

  const handleConfirmConvertCustomer = async () => {
    if (!convertingCustomer) return;
    setConvertBusy(true);
    setConvertError(null);
    try {
      const result = await convertExistingCustomerToKitchenStaff({
        existingUser: convertingCustomer.user,
        existingStaffSlot: convertingCustomer.existingStaffSlot,
        name: convertingCustomer.name,
        phone: convertingCustomer.phone,
        branch: convertingCustomer.branch,
        jobRole: convertingCustomer.jobRole,
        specialty: convertingCustomer.specialty,
        shift: convertingCustomer.shift,
        skills: convertingCustomer.skills,
        experienceYears: convertingCustomer.experienceYears,
        tierCakeExperience: convertingCustomer.tierCakeExperience,
        maxActiveOrders: convertingCustomer.maxActiveOrders,
      });

      const branchLabel = getBranchLabel(convertingCustomer.branch);
      await writeProductionAuditLog({
        type: 'staff_created',
        branch: convertingCustomer.branch,
        staffSlotId: result.staffId,
        actorUid: ownerProfile.uid,
        actorName: ownerProfile.name,
        actorRole: 'owner',
        targetEmployeeId: result.employeeId,
        targetName: convertingCustomer.name,
        summary: `Converted existing Customer account ${convertingCustomer.user.email} (UID: ${convertingCustomer.user.uid}) to Kitchen Staff (${convertingCustomer.name} · ${convertingCustomer.jobRole} · ${branchLabel}). Preserved ${convertingCustomer.ordersCount} existing order(s). ${result.reusedStaffSlot ? `Reused existing staff record (${result.staffId}).` : `Created linked staff record (${result.staffId}).`} Completed ${result.consumedInvitationsCount} pending invitation(s). Invalidated old sessions.${result.resetEmailSent ? ' Password reset email sent.' : ''}`,
      });

      const targetEmail = convertingCustomer.user.email;
      setConvertingCustomer(null);
      resetStaffForm();
      setShowStaffForm(false);
      await refreshOwnerMeta();
      onToast(
        result.resetEmailSent
          ? `Converted ${targetEmail} to Kitchen Staff (${branchLabel}) and sent password reset email.`
          : `Converted ${targetEmail} to Kitchen Staff (${branchLabel}). Note: ${result.resetWarning || 'Use Reset Password to send a reset email.'}`
      );
    } catch (err) {
      setConvertError(
        err instanceof Error ? err.message : 'Unable to convert this account to Kitchen Staff.'
      );
    } finally {
      setConvertBusy(false);
    }
  };

  const handleResendInvite = async (member: KitchenStaff) => {
    setResendingStaffId(member.id);
    try {
      const invitation = await resendStaffInvitation(member, ownerProfile.uid);
      const branchLabel = getBranchLabel(member.branch);
      setInviteBanner({
        staffName: member.name,
        email: member.email,
        branchLabel,
        result: invitation,
      });
      await refreshOwnerMeta();
      onToast(
        invitation.emailSent
          ? `Fresh invitation sent to ${member.email}.`
          : `Fresh single-use activation link generated for ${member.name}.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to resend invitation.');
    } finally {
      setResendingStaffId(null);
    }
  };

  const handleToggleAccountStatus = async (
    member: KitchenStaff,
    action: 'deactivate' | 'reactivate'
  ) => {
    try {
      await toggleStaffAccountStatus(member, action);
      await writeProductionAuditLog({
        type: 'staff_deactivated',
        branch: member.branch || '',
        staffSlotId: member.id,
        actorUid: ownerProfile.uid,
        actorName: ownerProfile.name,
        actorRole: 'owner',
        targetUid: member.linkedUid || '',
        targetEmployeeId: member.currentEmployeeId || '',
        targetName: member.name,
        summary:
          action === 'deactivate'
            ? `Deactivated Kitchen Staff account for ${member.name} (${member.email}).`
            : `Reactivated Kitchen Staff account for ${member.name} (${member.email}).`,
      });
      await refreshOwnerMeta();
      onToast(
        action === 'deactivate'
          ? `${member.name} deactivated. Active sessions and pending links have been blocked.`
          : `${member.name} reactivated.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update staff account status.');
    }
  };

  const handleUpdateReportStatus = async (report: KitchenReport, status: KitchenReportStatus) => {
    try {
      await updateKitchenReportStatus(
        report.id,
        status,
        reportNotesMap[report.id] ?? report.ownerNote ?? ''
      );
      await refreshOwnerMeta();
      onToast(`Report "${report.title}" marked ${status.replace('_', ' ')}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update report status.');
    }
  };

  const handleLinkExistingStaff = async (member: KitchenStaff, userUid: string) => {
    const empId = member.currentEmployeeId || makeEmployeeId();
    await saveKitchenStaffMember(
      {
        ...member,
        currentEmployeeId: empId,
        linkedUid: userUid,
        accountStatus: userUid ? 'Active' : getResolvedStaffAccountStatus(member),
      },
      member.id
    );
    if (userUid) {
      await updateUserProfile(userUid, {
        role: 'kitchen_staff',
        branch: member.branch || '',
        jobRole: member.jobRole || member.specialty || 'Kitchen Staff',
        employmentStatus: member.employmentStatus || 'Active',
        currentEmployeeId: empId,
        staffSlotId: member.id,
      });
    }
    await refreshOwnerMeta();
    onToast(userUid ? `Linked login account to ${member.name}.` : `Unlinked login from ${member.name}.`);
  };

  const handleSendPasswordReset = async (member: KitchenStaff) => {
    try {
      const targetEmail = member.email || member.slotEmail || '';
      await sendStaffPasswordResetEmail(targetEmail);
      await writeProductionAuditLog({
        type: 'password_reset_sent',
        branch: member.branch || '',
        staffSlotId: member.id,
        actorUid: ownerProfile.uid,
        actorName: ownerProfile.name,
        actorRole: 'owner',
        targetUid: member.linkedUid || '',
        targetEmployeeId: member.currentEmployeeId || '',
        targetName: member.name,
        summary: `Sent Firebase password-reset email to ${targetEmail}.`,
      });
      await refreshOwnerMeta();
      onToast(`Password-reset email sent to ${targetEmail}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send password-reset email.');
    }
  };

  const handleToggleEmploymentStatus = async (
    member: KitchenStaff,
    nextStatus: 'Active' | 'Leaving' | 'Inactive'
  ) => {
    try {
      await deactivateStaffSlot(member, ownerProfile, nextStatus);
      await refreshOwnerMeta();
      onToast(
        nextStatus === 'Inactive'
          ? `${member.name} deactivated and active sessions locked out.`
          : `${member.name} marked ${nextStatus}.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update staff status.');
    }
  };

  const handleCheckReminders = async () => {
    const triggered = await syncTwoDayDeliveryReminders(orders);
    onToast(
      triggered > 0
        ? `Sent 2-day delivery reminder alerts for ${triggered} order(s).`
        : 'All 2-day reminders are up to date.'
    );
  };

  const handleSendOfferBroadcast = async (params: {
    audience: BroadcastAudience;
    title: string;
    message: string;
  }) => {
    const matched =
      params.audience === 'all_customers'
        ? customerRows
        : customerRows.filter((row) => row.segment === params.audience);
    const eligible = matched.filter((row) => row.user.notifyNewProducts !== false);
    if (eligible.length === 0) {
      onToast('No subscribed customers in the selected group.');
      return;
    }
    try {
      const sent = await broadcastOfferToSegment({
        ownerUid: ownerProfile.uid,
        audience: params.audience,
        title: params.title,
        message: params.message,
        eligibleCustomers: eligible,
      });
      await refreshOwnerMeta();
      const label =
        params.audience === 'all_customers' ? 'All Customers' : `${params.audience} Customers`;
      onToast(`Offer sent to ${sent} subscribed customer(s) in ${label}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send offer broadcast.');
    }
  };

  const navTabs: { id: OwnerTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'production', label: 'Production Board', icon: Building2 },
    { id: 'orders', label: 'Orders', icon: ClipboardList },
    { id: 'products', label: `Products (${products.length})`, icon: ShoppingBag },
    { id: 'custom-options', label: 'Custom Options', icon: SlidersHorizontal },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'kitchen', label: 'Staff Management', icon: ChefHat },
    { id: 'reports', label: 'Broadcasts & Reports', icon: BarChart3 },
  ];

  const isCatalogSection = tab === 'products' || tab === 'custom-options';
  const isDashboardSection =
    tab === 'overview' || tab === 'production' || tab === 'orders' || tab === 'customers';
  const visibleSubTabs = isCatalogSection
    ? navTabs.filter((t) => t.id === 'products' || t.id === 'custom-options')
    : isDashboardSection
      ? navTabs.filter(
          (t) =>
            t.id === 'overview' ||
            t.id === 'production' ||
            t.id === 'orders' ||
            t.id === 'customers'
        )
      : [];

  const showAlertsButton = isDashboardSection;
  const showNewProductButton = isDashboardSection || isCatalogSection;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-14 lg:pt-16 pb-10 scroll-mt-[120px]">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 scroll-mt-[120px]">
        <div>
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
            Cake Plus Owner Dashboard
          </p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#303030]">
            Bakery Management
          </h1>
        </div>
        {(showAlertsButton || showNewProductButton) && (
          <div className="flex flex-wrap items-center gap-2">
            {showAlertsButton && (
              <button
                onClick={handleCheckReminders}
                className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-xl hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5 text-[#E34F4D]" />
                Check 2-Day Alerts
              </button>
            )}
            {showNewProductButton && (
              <button
                onClick={openNewProductForm}
                className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c93e3c] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Product
              </button>
            )}
          </div>
        )}
      </div>

      {visibleSubTabs.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8 border-b border-[#F4C4CF]">
          {visibleSubTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Total Orders</p>
              <p className="font-mono text-2xl font-semibold text-[#303030] tabular-nums">
                {metrics.total}
              </p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Pending</p>
              <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
                {metrics.pending}
              </p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Completed</p>
              <p className="font-mono text-2xl font-semibold text-[#2F5E4E] tabular-nums">
                {metrics.completed}
              </p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Sales (INR)</p>
              <p className="font-mono text-2xl font-semibold text-[#E34F4D] tabular-nums">
                {formatCurrency(metrics.revenue)}
              </p>
            </div>
          </div>

          {metrics.urgent.length > 0 && (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className="w-4 h-4 text-[#E34F4D]" />
                <h2 className="font-display text-xl text-[#303030]">
                  Upcoming Deliveries (Next 2 Days / Overdue)
                </h2>
              </div>
              <div className="divide-y divide-[#FFDBE2]">
                {metrics.urgent.map((o) => {
                  const d = daysUntilDate(o.deliveryDate);
                  return (
                    <div
                      key={o.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#303030]">
                          <span className="font-mono">{o.orderNumber}</span> · {o.customerName}
                        </p>
                        <p className="text-xs text-[#4A4A4A]">
                          Due {formatShortDate(o.deliveryDate)} ({d < 0 ? `${Math.abs(d)}d overdue` : d === 0 ? 'Today' : `In ${d}d`}) · {o.status}
                        </p>
                      </div>
                      <button
                        onClick={() => openOrderModal(o)}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg cursor-pointer self-start"
                      >
                        Manage Order
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="font-display text-xl text-[#303030]">Sales Summary (₹)</h2>
              <div className="flex gap-1 p-1 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl">
                {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setSalesRange(r)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                      salesRange === r ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#FFDBE2" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4A4A4A' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4A4A4A' }} />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Bar dataKey="sales" fill="#E34F4D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'production' && (
        <OwnerProductionPanel
          orders={orders}
          auditLogs={auditLogs}
          onManageOrder={openOrderModal}
        />
      )}

      {tab === 'orders' && (
        <div className="space-y-5">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['all', 'pending', 'urgent', 'custom', 'completed'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setOrderFilter(f)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl capitalize whitespace-nowrap cursor-pointer ${
                  orderFilter === f
                    ? 'bg-[#E34F4D] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="bg-white border border-[#F4C4CF] rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[780px]">
              <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Delivery</th>
                  <th className="px-4 py-3 font-semibold">Kitchen Staff</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFDBE2]">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#4A4A4A]">
                      No orders match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((o) => {
                    const urgency = getOrderUrgency(o);
                    return (
                      <tr key={o.id} className="hover:bg-[#FFF7F8]">
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#303030]">
                          {o.orderNumber}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#303030]">{o.customerName}</p>
                          <p className="text-xs text-[#4A4A4A]">{o.customerEmail}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#4A4A4A]">
                          {o.orderType === 'catalog' ? 'Catalogue' : o.orderType === 'custom_upload' ? 'Custom (Upload)' : 'Custom (Guided)'}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs">
                          <span className={urgency === 'overdue' ? 'text-[#B91C1C] font-semibold' : urgency === 'due_soon' || urgency === 'today' ? 'text-[#B45309] font-semibold' : 'text-[#4A4A4A]'}>
                            {o.deliveryDate}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#4A4A4A]">
                          <p className="font-semibold text-[#303030]">
                            {o.assignedStaffName || 'Unassigned'}
                          </p>
                          <p className="text-[10px] text-[#6E6E6E]">
                            {getOrderBranchLabel(o)} ·{' '}
                            {getOrderAssignmentMethod(o) === 'staff_self_selection'
                              ? `Staff Self-Selected (${o.assignedMembers?.length ?? 0}/${o.staffRequired ?? 1})`
                              : 'Owner Assigned'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-[#303030]">
                          {o.status}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                          {o.customCake?.quoteStatus === 'pending_quote' ? (
                            <span className="text-[#B45309] font-sans font-semibold">
                              Quote Pending
                            </span>
                          ) : (
                            <span className="text-[#E34F4D]">{formatCurrency(o.total)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() => openOrderModal(o)}
                            className="px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg cursor-pointer"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-5">
          {products.length === 0 ? (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center space-y-2">
              <p className="font-display text-2xl text-[#303030]">No products yet</p>
              <p className="text-sm text-[#4A4A4A] max-w-lg mx-auto">
                Products saved in your database will appear here.
              </p>
            </div>
          ) : (
            <>
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search Cake+ products by name or category..."
                className="w-full max-w-md px-4 py-2.5 text-sm bg-white border border-[#F4C4CF] rounded-xl"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {filteredProducts.slice(0, 60).map((p) => (
                  <article
                    key={p.id}
                    className="bg-white border border-[#F4C4CF] rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-square bg-[#FFF7F8]">
                      <SafeImage
                        src={p.imageUrl}
                        imageId={p.imageId}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                      <p className="text-[11px] font-medium text-[#E34F4D] truncate">{p.category}</p>
                      <h3 className="font-semibold text-sm text-[#303030] line-clamp-1 mt-0.5">
                        {p.name}
                      </h3>
                      <p className="font-mono text-sm font-semibold text-[#303030] mt-1 mb-3 tabular-nums">
                        {p.maxPrice && p.maxPrice > p.price
                          ? `${formatCurrency(p.price)}–${formatCurrency(p.maxPrice)}`
                          : formatCurrency(p.price)}
                      </p>
                      <div className="mt-auto flex items-center gap-2 pt-3 border-t border-[#FFDBE2]">
                        <button
                          onClick={() => openEditProductForm(p)}
                          className="flex-1 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            void deleteProduct(p.id);
                            onToast(`Deleted "${p.name}".`);
                          }}
                          aria-label="Delete product"
                          className="p-1.5 text-[#4A4A4A] hover:text-[#E34F4D] border border-[#F4C4CF] rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {filteredProducts.length > 60 && (
                <p className="text-xs text-center text-[#4A4A4A]">
                  Showing first 60 of {filteredProducts.length} matching products. Narrow your search to edit specific items.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'custom-options' && (
        <CustomCakeOptionsEditor
          config={customOptions}
          onSaved={onCustomOptionsSaved}
          onToast={onToast}
        />
      )}

      {tab === 'customers' && (
        <OwnerCustomersPanel
          customers={customerRows}
          ownerUid={ownerProfile.uid}
          onRefresh={refreshOwnerMeta}
          onToast={onToast}
          onOpenOfferBroadcast={(seg) => {
            setBroadcastAudience(seg);
            setBroadcastSection('new_products');
            setReportsSubView('broadcasts');
            setTab('reports');
          }}
        />
      )}

      {tab === 'kitchen' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-[#303030]">
                Branch Staff Management
              </h2>
              <p className="text-[14px] text-[#4A4A4A] leading-relaxed">
                Invite Kitchen Staff by personal email. Staff privately create their own passwords
                via a single-use activation link—the Owner never sets or sees passwords.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStaffSubTab('active')}
                className={`px-3.5 py-2 text-[14px] font-semibold rounded-xl cursor-pointer ${
                  staffSubTab === 'active'
                    ? 'bg-[#303030] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                Staff Roster ({staff.length})
              </button>
              <button
                type="button"
                onClick={() => setStaffSubTab('reports')}
                className={`px-3.5 py-2 text-[14px] font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer ${
                  staffSubTab === 'reports'
                    ? 'bg-[#303030] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Issue Reports ({kitchenReports.filter((r) => r.status !== 'resolved').length})
              </button>
              <button
                type="button"
                onClick={() => setStaffSubTab('history')}
                className={`px-3.5 py-2 text-[14px] font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer ${
                  staffSubTab === 'history'
                    ? 'bg-[#303030] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                Previous Records ({employeeHistory.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  resetStaffForm();
                  setStaffSubTab('active');
                  setShowStaffForm((p) => !p);
                }}
                className="px-4 py-2 text-[14px] font-semibold bg-[#E34F4D] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Kitchen Staff
              </button>
            </div>
          </div>

          {inviteBanner && (
            <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[14px] font-bold uppercase tracking-wider text-[#E34F4D]">
                    {inviteBanner.result.emailSent
                      ? 'Invitation Email Sent'
                      : 'Single-Use Activation Link Ready'}
                  </p>
                  <p className="text-[16px] font-semibold text-[#303030]">
                    {inviteBanner.staffName} ({inviteBanner.branchLabel}) · {inviteBanner.email}
                  </p>
                  <p className="text-[14px] text-[#4A4A4A]">
                    {inviteBanner.result.emailSent
                      ? 'A 72-hour single-use activation link has been emailed to this staff member.'
                      : inviteBanner.result.emailWarning ||
                        'Share this link once with the staff member so they can create their own password.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteBanner(null)}
                  className="p-1 text-[#6E6E6E] hover:text-[#303030] cursor-pointer"
                  aria-label="Close invitation banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {inviteBanner.result.isPrivatePreviewUrl && (
                <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#F59E0B] text-[14px] text-[#92400E] leading-relaxed flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                  <span>
                    <strong>Heads up — Private Preview URL:</strong>{' '}
                    {inviteBanner.result.publicUrlWarning ||
                      'This link uses a private development URL that only your AI Studio session can open. Publish the app first (or set PUBLIC_APP_URL) before sending this link to staff on another device.'}
                  </span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteBanner.result.activationUrl}
                  aria-label="Staff activation URL"
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 px-3 py-2 text-[14px] font-mono bg-white border border-[#F4C4CF] rounded-xl text-[#303030]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const url = inviteBanner.result.activationUrl;
                    const fallbackCopy = () => {
                      const ta = document.createElement('textarea');
                      ta.value = url;
                      ta.setAttribute('readonly', '');
                      ta.style.position = 'fixed';
                      ta.style.opacity = '0';
                      document.body.appendChild(ta);
                      ta.select();
                      try {
                        document.execCommand('copy');
                      } finally {
                        document.body.removeChild(ta);
                      }
                    };
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard
                        .writeText(url)
                        .then(() => onToast('Copied single-use activation link to clipboard.'))
                        .catch(() => {
                          fallbackCopy();
                          onToast('Copied single-use activation link to clipboard.');
                        });
                    } else {
                      fallbackCopy();
                      onToast('Copied single-use activation link to clipboard.');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#303030] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Link
                </button>
              </div>
            </div>
          )}

          {staffSubTab === 'history' ? (
            <EmployeeHistoryViewer records={employeeHistory} />
          ) : staffSubTab === 'reports' ? (
            <div className="space-y-4">
              {kitchenReports.length === 0 ? (
                <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center text-[16px] text-[#4A4A4A]">
                  No kitchen issue or shortage reports have been submitted yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {kitchenReports.map((report) => (
                    <div
                      key={report.id}
                      className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="px-2 py-0.5 rounded-lg text-[12px] font-bold uppercase bg-[#FFF7F8] border border-[#F4C4CF] text-[#E34F4D]">
                              {report.reportType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[12px] font-bold uppercase ${
                                report.severity === 'high'
                                  ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                  : report.severity === 'medium'
                                    ? 'bg-[#FFFBEB] text-[#B45309]'
                                    : 'bg-[#F0FDF4] text-[#166534]'
                              }`}
                            >
                              {report.severity}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg text-[12px] font-semibold bg-[#F3F4F6] text-[#303030]">
                              {getBranchLabel(report.branch)}
                            </span>
                          </div>
                          <h3 className="font-semibold text-[16px] text-[#303030]">{report.title}</h3>
                          <p className="text-[13px] text-[#6E6E6E]">
                            Reported by {report.reportedByName} ({report.reportedByEmail})
                            {report.orderNumber ? ` · Order ${report.orderNumber}` : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[12px] font-bold uppercase shrink-0 ${
                            report.status === 'resolved'
                              ? 'bg-[#F0FDF4] text-[#166534]'
                              : report.status === 'in_review'
                                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'bg-[#FFF7ED] text-[#9A3412]'
                          }`}
                        >
                          {report.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-[14px] text-[#4A4A4A] leading-relaxed">{report.description}</p>
                      {report.itemName && (
                        <p className="text-[13px] text-[#303030]">
                          <strong>Item:</strong> {report.itemName}
                        </p>
                      )}
                      <div className="pt-2 border-t border-[#FFDBE2] space-y-2">
                        <input
                          type="text"
                          value={reportNotesMap[report.id] ?? report.ownerNote ?? ''}
                          onChange={(e) =>
                            setReportNotesMap((prev) => ({
                              ...prev,
                              [report.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional owner response note..."
                          className="w-full px-3 py-1.5 text-[14px] border border-[#F4C4CF] rounded-xl"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleUpdateReportStatus(report, 'in_review')}
                            className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] text-[13px] font-semibold cursor-pointer"
                          >
                            Mark In Review
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateReportStatus(report, 'resolved')}
                            className="px-3 py-1.5 rounded-lg bg-[#F0FDF4] text-[#166534] text-[13px] font-semibold cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {showStaffForm && (
                <form
                  onSubmit={handleAddStaff}
                  className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4"
                >
                  <div className="space-y-1">
                    <h3 className="font-display text-lg text-[#303030]">
                      {editingStaff
                        ? `Edit Staff Member: ${editingStaff.name}`
                        : 'Invite New Kitchen Staff Member'}
                    </h3>
                    <p className="text-[14px] text-[#4A4A4A] leading-relaxed">
                      {editingStaff
                        ? 'Update branch, contact details, job role, skills, capacity, or shift. To replace a departing employee while preserving history, use Replace Staff.'
                        : 'No password is entered here. Sending an invitation generates a single-use expiring link so the staff member creates their own private password during activation.'}
                    </p>
                  </div>

                  {sError && (
                    <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[14px] text-[#991B1B]">
                      {sError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={sName}
                        onChange={(e) => setSName(e.target.value)}
                        placeholder="Full Name"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Personal Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        disabled={Boolean(editingStaff)}
                        value={sEmail}
                        onChange={(e) => setSEmail(e.target.value)}
                        placeholder="Personal Email Address"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl disabled:opacity-60"
                      />
                      {matchedCustomerForEmail && (
                        <p className="mt-1.5 text-[13px] leading-snug text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
                          Existing Customer account found (<strong>{matchedCustomerForEmail.name}</strong>). Submitting opens a safe conversion preview with zero records deleted.
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required={!editingStaff}
                        value={sPhone}
                        onChange={(e) => setSPhone(e.target.value)}
                        placeholder="Phone Number"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Branch *
                      </label>
                      <select
                        value={sBranch}
                        onChange={(e) => setSBranch(e.target.value as BakeryBranch)}
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl bg-white"
                      >
                        {BAKERY_BRANCHES.map((b) => (
                          <option key={b} value={b}>
                            {getBranchLabel(b)} Branch
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Job Role / Designation *
                      </label>
                      <input
                        type="text"
                        required
                        value={sJobRole}
                        onChange={(e) => setSJobRole(e.target.value)}
                        placeholder="e.g., Cake Decorator, Head Baker"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Shift Hours
                      </label>
                      <input
                        type="text"
                        value={sShift}
                        onChange={(e) => setSShift(e.target.value)}
                        placeholder="Shift hours"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Skills
                      </label>
                      <input
                        type="text"
                        value={sSkills}
                        onChange={(e) => setSSkills(e.target.value)}
                        placeholder="Fresh Cream, Fondant, Photo"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Experience (years)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={sExpYears}
                        onChange={(e) => setSExpYears(e.target.value)}
                        placeholder="Experience (years)"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-[#4A4A4A] mb-1">
                        Max Active Orders
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={25}
                        value={sMaxCap}
                        onChange={(e) => setSMaxCap(e.target.value)}
                        placeholder="Max active orders"
                        className="w-full px-3.5 py-2.5 text-[16px] border border-[#F4C4CF] rounded-xl font-mono"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[14px] font-medium text-[#303030] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sTierExp}
                      onChange={(e) => setSTierExp(e.target.checked)}
                      className="accent-[#E34F4D]"
                    />
                    Experienced with Multi-Tier Cakes
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowStaffForm(false);
                        resetStaffForm();
                      }}
                      className="px-4 py-2.5 text-[14px] font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={sSaving}
                      className="px-5 py-2.5 text-[14px] font-semibold bg-[#E34F4D] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {!editingStaff && !matchedCustomerForEmail && <Mail className="w-3.5 h-3.5" />}
                      {sSaving
                        ? editingStaff
                          ? 'Saving...'
                          : matchedCustomerForEmail
                            ? 'Opening Preview...'
                            : 'Sending Invitation...'
                        : editingStaff
                          ? 'Save Staff Details'
                          : matchedCustomerForEmail
                            ? 'Review & Convert Account'
                            : 'Send Invitation'}
                    </button>
                  </div>
                </form>
              )}

              {/* Branch Filter */}
              <div className="flex flex-wrap items-center gap-2">
                {['all', ...BAKERY_BRANCHES, 'unassigned'].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setStaffBranchFilter(b)}
                    className={`px-3.5 py-2 rounded-xl text-[14px] font-semibold cursor-pointer ${
                      staffBranchFilter === b
                        ? 'bg-[#E34F4D] text-white'
                        : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                    }`}
                  >
                    {b === 'all'
                      ? 'All Branches'
                      : b === 'unassigned'
                        ? 'No Branch'
                        : getBranchLabel(b)}
                  </button>
                ))}
              </div>

              {staff.length === 0 ? (
                <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center text-[16px] text-[#4A4A4A]">
                  No kitchen staff members added yet. Invite your Nallur, Pooluvapatti, and Sathya
                  Colony East bakers using their personal email addresses.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {staff
                    .filter((m) => {
                      if (staffBranchFilter === 'all') return true;
                      if (staffBranchFilter === 'unassigned') return !m.branch;
                      return m.branch === staffBranchFilter;
                    })
                    .map((m) => {
                      const workload = getStaffActiveWorkload(m, orders);
                      const maxCap = m.maxActiveOrders ?? 4;
                      const accountStatus = getResolvedStaffAccountStatus(m);
                      const inviteExpired =
                        accountStatus === 'Pending Invitation' &&
                        Boolean(m.inviteExpiresAt?.toMillis && m.inviteExpiresAt.toMillis() <= Date.now());
                      const pendingEmail = (m.email || m.slotEmail || '').trim().toLowerCase();
                      const matchedPendingCustomer =
                        accountStatus === 'Pending Invitation' && !m.linkedUid && pendingEmail
                          ? users.find(
                              (u) =>
                                u.email.trim().toLowerCase() === pendingEmail &&
                                u.role === 'customer'
                            ) || null
                          : null;
                      return (
                        <div
                          key={m.id}
                          className="bg-white border border-[#F4C4CF] rounded-2xl p-5 flex flex-col justify-between gap-4 min-w-0"
                        >
                          <div className="space-y-3 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <h3 className="font-display text-lg text-[#303030] break-words">
                                  {m.name}
                                </h3>
                                <p className="text-[13px] font-medium text-[#E34F4D]">
                                  {m.jobRole || m.specialty}
                                </p>
                                <p className="text-[13px] font-mono text-[#6E6E6E] break-all">
                                  {m.email || m.slotEmail}
                                </p>
                                {m.phone && (
                                  <p className="text-[13px] text-[#4A4A4A]">{m.phone}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditStaffForm(m)}
                                  className="p-1.5 text-[#4A4A4A] hover:text-[#E34F4D] cursor-pointer"
                                  aria-label={`Edit ${m.name}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteKitchenStaffMember(m.id)}
                                  className="p-1.5 text-[#4A4A4A] hover:text-[#E34F4D] cursor-pointer"
                                  aria-label={`Remove ${m.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2 text-[12px] font-semibold">
                              <span className="px-2.5 py-0.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] text-[#303030]">
                                {getBranchLabel(m.branch)}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-lg border ${
                                  accountStatus === 'Active'
                                    ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                                    : accountStatus === 'Pending Invitation'
                                      ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                                      : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                                }`}
                              >
                                {inviteExpired ? 'Invitation Expired' : accountStatus}
                              </span>
                              {m.tierCakeExperience && (
                                <span className="px-2.5 py-0.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                                  Tier Cakes
                                </span>
                              )}
                            </div>

                            <p className="text-[14px] text-[#4A4A4A] leading-relaxed">
                              Exp: <strong>{m.experienceYears ?? 0} yr(s)</strong> · Workload:{' '}
                              <strong className={workload >= maxCap ? 'text-[#B91C1C]' : 'text-[#303030]'}>
                                {workload}/{maxCap}
                              </strong>{' '}
                              active · Completed: <strong>{m.completedOrdersCount ?? 0}</strong>
                            </p>
                            <p className="text-[13px] text-[#6E6E6E]">{m.shift}</p>
                          </div>

                          <div className="space-y-2.5 pt-4 border-t border-[#FFDBE2]">
                            {matchedPendingCustomer && (
                              <button
                                type="button"
                                onClick={() => {
                                  const ordersCount = orders.filter(
                                    (o) => o.customerId === matchedPendingCustomer.uid
                                  ).length;
                                  openConvertPreview({
                                    user: matchedPendingCustomer,
                                    existingStaffSlot: m,
                                    ordersCount,
                                    name: m.name,
                                    phone: m.phone || matchedPendingCustomer.phone || '',
                                    branch: (m.branch || 'Nallur') as BakeryBranch,
                                    jobRole: m.jobRole || m.specialty || 'Kitchen Staff',
                                    specialty: m.specialty || m.jobRole || 'Kitchen Staff',
                                    shift: m.shift || 'Morning · 09:00 – 17:00',
                                    skills:
                                      m.skills && m.skills.length > 0
                                        ? m.skills
                                        : [m.jobRole || 'Kitchen Staff'],
                                    experienceYears: m.experienceYears ?? 0,
                                    tierCakeExperience: Boolean(m.tierCakeExperience),
                                    maxActiveOrders: m.maxActiveOrders ?? 4,
                                  });
                                }}
                                className="w-full px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#F59E0B] text-[13px] font-semibold text-[#92400E] inline-flex items-center justify-center gap-1.5 text-center leading-snug hover:bg-[#FEF3C7] cursor-pointer"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                Review &amp; Convert Customer Account
                              </button>
                            )}

                            {accountStatus === 'Pending Invitation' && (
                              <button
                                type="button"
                                disabled={resendingStaffId === m.id}
                                onClick={() => void handleResendInvite(m)}
                                className="w-full px-3 py-2 rounded-lg bg-[#FFF0F3] border border-[#F4C4CF] text-[13px] font-semibold text-[#E34F4D] inline-flex items-center justify-center gap-1.5 text-center leading-snug hover:border-[#E34F4D] cursor-pointer disabled:opacity-60"
                              >
                                <Mail className="w-3.5 h-3.5 shrink-0" />
                                {resendingStaffId === m.id
                                  ? 'Sending...'
                                  : inviteExpired
                                    ? 'Resend Expired Invitation'
                                    : 'Resend Invitation'}
                              </button>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {accountStatus === 'Deactivated' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleAccountStatus(m, 'reactivate')}
                                  className="px-2.5 py-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[13px] font-semibold text-[#166534] inline-flex items-center justify-center gap-1.5 text-center leading-tight cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  Reactivate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleAccountStatus(m, 'deactivate')}
                                  className="px-2.5 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[13px] font-semibold text-[#B91C1C] inline-flex items-center justify-center gap-1.5 text-center leading-tight cursor-pointer"
                                >
                                  <ShieldBan className="w-3.5 h-3.5 shrink-0" />
                                  Deactivate
                                </button>
                              )}

                              {m.linkedUid ? (
                                <button
                                  type="button"
                                  onClick={() => void handleSendPasswordReset(m)}
                                  className="px-2.5 py-2 rounded-lg bg-white border border-[#F4C4CF] text-[13px] font-semibold text-[#303030] inline-flex items-center justify-center gap-1.5 text-center leading-tight hover:border-[#E34F4D] cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-[#E34F4D] shrink-0" />
                                  Reset Password
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setReplacingStaff(m)}
                                  className="px-2.5 py-2 rounded-lg bg-white border border-[#F4C4CF] text-[13px] font-semibold text-[#303030] inline-flex items-center justify-center gap-1.5 text-center leading-tight hover:border-[#E34F4D] cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 text-[#E34F4D] shrink-0" />
                                  Replace
                                </button>
                              )}
                            </div>

                            {m.linkedUid && (
                              <button
                                type="button"
                                onClick={() => setReplacingStaff(m)}
                                className="w-full px-3 py-2 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] text-[13px] font-semibold text-[#4A4A4A] inline-flex items-center justify-center gap-1.5 text-center leading-snug hover:border-[#E34F4D] hover:text-[#E34F4D] cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                                Replace Staff (Archive History)
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#F4C4CF] rounded-2xl p-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReportsSubView('broadcasts')}
                className={`px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  reportsSubView === 'broadcasts'
                    ? 'bg-[#E34F4D] text-white'
                    : 'text-[#4A4A4A] hover:bg-[#FFF7F8]'
                }`}
              >
                <BellRing className="w-3.5 h-3.5" />
                Broadcasts &amp; Enquiries
              </button>
              <button
                type="button"
                onClick={() => setReportsSubView('reports')}
                className={`px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  reportsSubView === 'reports'
                    ? 'bg-[#E34F4D] text-white'
                    : 'text-[#4A4A4A] hover:bg-[#FFF7F8]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Reports &amp; Analytics
              </button>
            </div>
            <button
              type="button"
              onClick={() => void refreshOwnerMeta()}
              className="px-3 py-2 text-xs font-semibold text-[#4A4A4A] hover:text-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Data
            </button>
          </div>

          {reportsSubView === 'broadcasts' ? (
            <OwnerBroadcastsPanel
              ownerProfile={ownerProfile}
              customerRows={customerRows}
              broadcasts={broadcasts}
              campaigns={campaigns}
              bulkEnquiries={bulkEnquiries}
              customCakeEnquiries={customCakeEnquiries}
              initialSection={broadcastSection}
              initialAudience={broadcastAudience}
              onRefresh={refreshOwnerMeta}
              onToast={onToast}
              onSendOfferBroadcast={handleSendOfferBroadcast}
              onNavigateToOrder={(orderId) => {
                const found = orders.find((o) => o.id === orderId);
                if (found) {
                  openOrderModal(found);
                } else {
                  setTab('orders');
                }
              }}
            />
          ) : (
            <OwnerReportsPanel
              orders={orders}
              users={users}
              staff={staff}
              ownerUid={ownerProfile.uid}
              onManageOrder={openOrderModal}
              onCheckTwoDayAlerts={handleCheckReminders}
            />
          )}
        </div>
      )}

      {/* Product CRUD Modal */}
      {showProductForm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowProductForm(false)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-[#303030]">
                {editingProduct ? 'Edit Cake+ Product' : 'Add & Publish New Product'}
              </h2>
              <button type="button" onClick={() => setShowProductForm(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Product Name *"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <select
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                placeholder="Base Price (₹)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
              />
              <input
                type="number"
                value={pMaxPrice}
                onChange={(e) => setPMaxPrice(e.target.value)}
                placeholder="Max Price (₹, optional)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
              />
              <input
                type="text"
                value={pCakeTypes}
                onChange={(e) => setPCakeTypes(e.target.value)}
                placeholder="Cake Types (Eggless, With Egg)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <input
                type="text"
                value={pWeights}
                onChange={(e) => setPWeights(e.target.value)}
                placeholder="Weights (0.5 Kg, 1 Kg, 2 Kg)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
            </div>
            <textarea
              rows={3}
              required
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="Product description *"
              className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
            />
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <label className="px-3.5 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl inline-flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[#E34F4D]" />
                  Upload Image
                  <input type="file" accept="image/*" onChange={handleProductImageUpload} className="sr-only" />
                </label>
                {pImagePreview && (
                  <img src={pImagePreview} alt="Preview" className="w-12 h-12 rounded-lg object-cover" />
                )}
              </div>
              {!pImagePreview && (
                <input
                  type="text"
                  value={pImageUrl}
                  onChange={(e) => setPImageUrl(e.target.value)}
                  placeholder="Image URL"
                  className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl font-mono"
                />
              )}
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-medium text-[#4A4A4A]">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pAvailable} onChange={(e) => setPAvailable(e.target.checked)} className="accent-[#E34F4D]" />
                In Stock
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} className="accent-[#E34F4D]" />
                Featured
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pPublished} onChange={(e) => setPPublished(e.target.checked)} className="accent-[#E34F4D]" />
                Published (notifies customers)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#FFDBE2]">
              <button type="button" onClick={() => setShowProductForm(false)} className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={pSaving} className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer disabled:opacity-60">
                {pSaving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Publish & Notify'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Review Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-xs text-[#E34F4D]">{selectedOrder.orderNumber}</p>
                <h2 className="font-display text-2xl text-[#303030]">{selectedOrder.customerName}</h2>
                <p className="text-xs text-[#4A4A4A]">
                  {selectedOrder.customerEmail} · {selectedOrder.customerPhone || 'No phone'}
                </p>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {selectedOrder.customCake && (() => {
              const cc = selectedOrder.customCake;
              const refIds = cc.referenceImageIds?.length
                ? cc.referenceImageIds
                : cc.referenceImageId
                  ? [cc.referenceImageId]
                  : [];
              return (
                <div className="p-4 bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#303030]">Custom Cake Requirements</p>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                        cc.quoteStatus === 'confirmed'
                          ? 'bg-[#ECFDF5] text-[#2F5E4E]'
                          : 'bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      {cc.quoteStatus === 'confirmed' ? 'Quote Confirmed' : 'Quote Pending'}
                    </span>
                  </div>
                  {refIds.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {refIds.map((imgId, idx) => (
                        <div
                          key={`${imgId}-${idx}`}
                          className="aspect-square rounded-xl overflow-hidden bg-white border border-[#F4C4CF]"
                        >
                          <SafeImage
                            imageId={imgId}
                            alt={`Custom cake reference ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[#4A4A4A]">
                    {cc.occasion ? `${cc.occasion} · ` : ''}
                    {cc.shape ? `${cc.shape} · ` : ''}
                    {cc.cakeType ? `${cc.cakeType} · ` : ''}
                    {cc.flavour} · {cc.size}
                  </p>
                  {(cc.frosting || cc.filling) && (
                    <p className="text-[#4A4A4A]">
                      {cc.frosting ? `Frosting: ${cc.frosting}` : ''}
                      {cc.frosting && cc.filling ? ' · ' : ''}
                      {cc.filling ? `Filling: ${cc.filling}` : ''}
                    </p>
                  )}
                  <p className="text-[#4A4A4A]">
                    Design: {cc.designStyle || 'See photo'} · Colours: {cc.colorCombination || 'See photo'}
                  </p>
                  {cc.decorations && cc.decorations.length > 0 && (
                    <p className="text-[#303030]">
                      Decorations: <strong>{cc.decorations.join(', ')}</strong>
                    </p>
                  )}
                  {cc.messageOnCake && (
                    <p className="italic text-[#303030]">Message: “{cc.messageOnCake}”</p>
                  )}
                  {cc.dietaryNotes && (
                    <p className="text-[#B91C1C] font-semibold">Dietary: {cc.dietaryNotes}</p>
                  )}
                  {cc.additionalInstructions && (
                    <p className="text-[#4A4A4A]">Notes: {cc.additionalInstructions}</p>
                  )}

                  <div className="pt-3 border-t border-[#F4C4CF] grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                        Confirmed Cake Price (₹) — Base Ref: {formatCurrency(cc.estimatedPrice)}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={orderQuotePrice}
                        onChange={(e) => setOrderQuotePrice(e.target.value)}
                        placeholder="Final cake price in ₹"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                        Customer Quote Note (Optional)
                      </label>
                      <input
                        type="text"
                        value={orderQuoteNote}
                        onChange={(e) => setOrderQuoteNote(e.target.value)}
                        placeholder="e.g., Includes fondant topper & advance note"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
            {/* Branch & Status / Payment / Deadline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Responsible Branch
                </label>
                <select
                  value={orderBranch}
                  onChange={(e) => setOrderBranch(e.target.value as BakeryBranch | '')}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                >
                  <option value="">Branch Not Assigned</option>
                  {BAKERY_BRANCHES.map((b) => (
                    <option key={b} value={b}>
                      {b} Branch
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Order Status
                </label>
                <select
                  value={orderStatus}
                  onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                >
                  {ALL_ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Preparation Deadline
                </label>
                <input
                  type="date"
                  value={orderDeadline}
                  onChange={(e) => setOrderDeadline(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Payment Status
                </label>
                <select
                  value={orderPayment}
                  onChange={(e) => setOrderPayment(e.target.value as Order['paymentStatus'])}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                >
                  <option value="pending">Pending</option>
                  <option value="paid">Paid</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>

            {/* Dual Allocation Method Switcher */}
            <div className="p-4 rounded-2xl bg-[#FFF7F8] border border-[#F4C4CF] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#303030]">
                  Staff Allocation Method
                </p>
                <div className="inline-flex p-1 bg-white border border-[#F4C4CF] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setOrderAllocationMethod('owner_assigned')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      orderAllocationMethod === 'owner_assigned'
                        ? 'bg-[#E34F4D] text-white'
                        : 'text-[#4A4A4A]'
                    }`}
                  >
                    Owner Assigns Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderAllocationMethod('staff_self_selection')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      orderAllocationMethod === 'staff_self_selection'
                        ? 'bg-[#2F5E4E] text-white'
                        : 'text-[#4A4A4A]'
                    }`}
                  >
                    Open for Staff Selection
                  </button>
                </div>
              </div>

              {orderAllocationMethod === 'owner_assigned' ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-[#4A4A4A]">
                    Select one or multiple staff members based on skills, tier-cake experience,
                    availability, and current workload. Cross-branch assignment is owner-controlled.
                  </p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {staff.length === 0 ? (
                      <p className="text-xs text-[#6E6E6E]">No staff members added yet.</p>
                    ) : (
                      staff.map((m) => {
                        const checked = orderSelectedStaffIds.includes(m.id);
                        const workload = getStaffActiveWorkload(m, orders);
                        const maxCap = m.maxActiveOrders ?? 4;
                        const isInactive = m.employmentStatus === 'Inactive';
                        return (
                          <div
                            key={m.id}
                            className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                              checked
                                ? 'bg-white border-[#E34F4D]'
                                : 'bg-white/70 border-[#F4C4CF]'
                            }`}
                          >
                            <label className="flex items-start gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={isInactive}
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setOrderSelectedStaffIds((prev) => [...prev, m.id]);
                                  } else {
                                    setOrderSelectedStaffIds((prev) =>
                                      prev.filter((id) => id !== m.id)
                                    );
                                  }
                                }}
                                className="accent-[#E34F4D] mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-[#303030]">
                                  {m.name}{' '}
                                  <span className="font-normal text-[#6E6E6E]">
                                    ({m.branch || 'No Branch'})
                                  </span>
                                  {isInactive && (
                                    <span className="ml-1.5 text-[10px] text-[#B91C1C]">
                                      Inactive
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-[#4A4A4A]">
                                  {(m.skills || [m.specialty]).join(', ')} ·{' '}
                                  {m.experienceYears ?? 0}y exp
                                  {m.tierCakeExperience ? ' · Tier Cakes' : ''} · Load:{' '}
                                  {workload}/{maxCap} · Done: {m.completedOrdersCount ?? 0}
                                </p>
                              </div>
                            </label>
                            {checked && (
                              <input
                                type="text"
                                value={orderRoleNotes[m.id] || ''}
                                onChange={(e) =>
                                  setOrderRoleNotes((prev) => ({
                                    ...prev,
                                    [m.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional task/role (e.g., Sponge & Tier Assembly)"
                                className="w-full px-2.5 py-1 text-[11px] bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg"
                              />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <p className="text-[#4A4A4A]">
                    Publish this order to <strong>Open Team Orders</strong> for{' '}
                    <strong>{orderBranch || 'the selected branch'}</strong>. Staff in that branch
                    can volunteer until the required team size is filled.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                        Staff Members Required
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={orderStaffRequired}
                        onChange={(e) => setOrderStaffRequired(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-xl font-mono"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 pt-5 cursor-pointer text-[#303030]">
                      <input
                        type="checkbox"
                        checked={orderKeepMembersOnReopen}
                        onChange={(e) => setOrderKeepMembersOnReopen(e.target.checked)}
                        className="accent-[#2F5E4E]"
                      />
                      Keep already joined staff members
                    </label>
                  </div>
                </div>
              )}
            </div>

            {selectedOrder.paymentMethod === 'online_razorpay_test' && (
              <p className="text-xs text-[#4A4A4A] bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl px-3.5 py-2.5">
                Payment: <strong>Razorpay Online (Test Mode)</strong> · Status:{' '}
                <strong className="capitalize">{selectedOrder.paymentStatus}</strong>
                {selectedOrder.razorpayPaymentId ? ` · Ref: ${selectedOrder.razorpayPaymentId}` : ''}
              </p>
            )}
            <textarea
              rows={2}
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Preparation instructions for kitchen team..."
              className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
            />

            <OrderTeamPanel
              order={selectedOrder}
              actor={ownerProfile}
              isOwner={true}
              isAssigned={true}
              onToast={onToast}
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-[#FFDBE2]">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={orderSaving}
                onClick={() => void handleSaveOrder()}
                className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer disabled:opacity-60"
              >
                {orderSaving
                  ? 'Saving...'
                  : orderAllocationMethod === 'staff_self_selection'
                    ? 'Publish to Open Team Orders'
                    : 'Save Assignment & Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {replacingStaff && (
        <StaffReplacementModal
          slot={replacingStaff}
          allOrders={orders}
          ownerProfile={ownerProfile}
          onClose={() => setReplacingStaff(null)}
          onReassignOrder={(ord) => {
            setReplacingStaff(null);
            openOrderModal(ord);
          }}
          onReplaced={(msg) => {
            onToast(msg);
            void refreshOwnerMeta();
          }}
        />
      )}

      {convertingCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Convert Existing Customer Account to Kitchen Staff"
          onClick={() => {
            if (!convertBusy) setConvertingCustomer(null);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-[#FFDBE2]">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#92400E] mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Pre-Conversion Audit Preview
                </p>
                <h2 className="font-display text-xl text-[#303030]">
                  Convert Customer Account to Kitchen Staff
                </h2>
              </div>
              <button
                type="button"
                disabled={convertBusy}
                onClick={() => setConvertingCustomer(null)}
                aria-label="Close conversion preview"
                className="w-8 h-8 rounded-full bg-[#FFF7F8] border border-[#F4C4CF] text-[#303030] hover:bg-[#E34F4D] hover:text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs text-[#303030]">
              {convertError && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                  {convertError}
                </div>
              )}

              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-4 space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E34F4D]">
                  Identified Existing Account
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[#6E6E6E] block">Name</span>
                    <span className="font-semibold">{convertingCustomer.name}</span>
                  </div>
                  <div>
                    <span className="text-[#6E6E6E] block">Email</span>
                    <span className="font-semibold break-all">{convertingCustomer.user.email}</span>
                  </div>
                  <div>
                    <span className="text-[#6E6E6E] block">Branch</span>
                    <span className="font-semibold">
                      {getBranchLabel(convertingCustomer.branch)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E6E6E] block">Job Role</span>
                    <span className="font-semibold">{convertingCustomer.jobRole}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#6E6E6E] block">Existing Firebase UID (Preserved)</span>
                    <span className="font-mono text-[11px] break-all">
                      {convertingCustomer.user.uid}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E6E6E] block">Current Role</span>
                    <span className="font-semibold">Customer</span>
                  </div>
                  <div>
                    <span className="text-[#6E6E6E] block">New Role</span>
                    <span className="font-semibold text-[#166534]">
                      Kitchen Staff (kitchen_staff)
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E6E6E] block">Existing Orders Preserved</span>
                    <span className="font-semibold">{convertingCustomer.ordersCount} order(s)</span>
                  </div>
                  <div>
                    <span className="text-[#6E6E6E] block">Staff Record (No Duplicate)</span>
                    <span className="font-semibold break-all">
                      {convertingCustomer.existingStaffSlot
                        ? `Reuse kitchenStaff/${convertingCustomer.existingStaffSlot.id}`
                        : 'Create 1 linked record'}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#6E6E6E] block">Pending Invitations</span>
                    <span className="font-semibold">
                      {convertingCustomer.pendingInvitationsCount === null
                        ? 'Checking matching pending invitations...'
                        : convertingCustomer.pendingInvitationsCount === 0
                          ? 'No open pending invitations found'
                          : `${convertingCustomer.pendingInvitationsCount} pending invitation(s) will be marked Activated (used)`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#303030]">
                  Exact Changes That Will Be Applied
                </p>
                <ul className="space-y-1.5 list-disc pl-4 text-[#4A4A4A] leading-relaxed">
                  <li>
                    <code>users/{convertingCustomer.user.uid}</code> role changes from{' '}
                    <strong>customer</strong> to <strong>kitchen_staff</strong>.
                  </li>
                  <li>
                    {convertingCustomer.existingStaffSlot ? (
                      <>
                        <code>kitchenStaff/{convertingCustomer.existingStaffSlot.id}</code> linked
                        to UID <strong>{convertingCustomer.user.uid}</strong> and set to{' '}
                        <strong>Active</strong> (no duplicate created).
                      </>
                    ) : (
                      <>One new linked <code>kitchenStaff</code> record created and set to <strong>Active</strong>.</>
                    )}
                  </li>
                  <li>
                    Profile updated to: Name <strong>{convertingCustomer.name}</strong>, Phone{' '}
                    <strong>{convertingCustomer.phone || '—'}</strong>, Branch{' '}
                    <strong>{getBranchLabel(convertingCustomer.branch)}</strong>, Job Role{' '}
                    <strong>{convertingCustomer.jobRole}</strong>.
                  </li>
                  <li>
                    Customer-only fields cleared/disabled: <strong>dateOfBirth</strong> cleared and{' '}
                    <strong>notifyNewProducts</strong> turned off.
                  </li>
                  <li>
                    Matching pending <code>staffInvitations</code> document(s) marked{' '}
                    <strong>Activated (used: true)</strong> so old links cannot be reused.
                  </li>
                  <li>
                    Active customer-role sessions are invalidated immediately via server timestamp
                    so this account must sign in again at <strong>Kitchen Staff Login</strong>.
                  </li>
                  <li>
                    An official Firebase <strong>Password Reset email</strong> is sent directly to{' '}
                    <strong>{convertingCustomer.user.email}</strong> so the staff member can set a
                    private password (works for Google-created accounts too; Cake+ Owner never sees
                    or sets their password).
                  </li>
                </ul>
              </div>

              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4 space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#166534]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Preserved With Zero Deletions
                </p>
                <ul className="space-y-1 list-disc pl-4 text-[#166534] leading-relaxed">
                  <li>Firebase Authentication account and UID remain unchanged.</li>
                  <li>All {convertingCustomer.ordersCount} existing order record(s) are preserved.</li>
                  <li>Saved addresses and other Customer/Owner/Staff accounts are untouched.</li>
                  <li>Customer login, Google sign-in, Account Dashboard, and Customer Orders will be blocked for this account.</li>
                </ul>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#FFF7F8] border-t border-[#FFDBE2] flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={convertBusy}
                onClick={() => setConvertingCustomer(null)}
                className="px-4 py-2.5 text-xs font-semibold border border-[#F4C4CF] bg-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={convertBusy}
                onClick={() => void handleConfirmConvertCustomer()}
                className="px-5 py-2.5 text-xs font-semibold bg-[#E34F4D] hover:bg-[#c93e3c] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Mail className="w-3.5 h-3.5" />
                {convertBusy
                  ? 'Converting Account...'
                  : 'Confirm Conversion & Send Password Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
