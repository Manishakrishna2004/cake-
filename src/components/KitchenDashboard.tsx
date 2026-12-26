import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Hand,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  ShieldCheck,
  UserCircle,
  Users,
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { daysUntilDate, formatShortDate, formatTimestamp, getOrderUrgency } from '../lib/dateUtils';
import { updateOrderByKitchen, updateUserProfile } from '../lib/firestoreService';
import {
  getOrderAssignmentMethod,
  getOrderBranchLabel,
  orderBelongsToEmployeeTenure,
  updateOrderTask,
  volunteerForOrder,
} from '../lib/productionService';
import { createKitchenReport } from '../lib/staffInviteService';
import {
  KITCHEN_STATUSES,
  getBranchLabel,
  type BakeryBranch,
  type BakeryNotification,
  type KitchenReport,
  type KitchenReportSeverity,
  type KitchenReportType,
  type KitchenStaff,
  type Order,
  type OrderStatus,
  type OrderTask,
  type TaskStatus,
  type UserProfile,
} from '../types/bakery';
import { OrderTeamPanel } from './OrderTeamPanel';
import { SafeImage } from './SafeImage';

export type KitchenSection =
  | 'dashboard'
  | 'assigned'
  | 'schedule'
  | 'tasks'
  | 'notifications'
  | 'reports'
  | 'history'
  | 'profile';

interface KitchenDashboardProps {
  staffProfile: UserProfile;
  staffSlot?: KitchenStaff | null;
  orders: Order[];
  openBranchOrders?: Order[];
  notifications?: BakeryNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onProfileUpdated?: (next: UserProfile) => void;
  onSignOut: () => void;
  onToast: (message: string) => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  'Order Confirmed': 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
  Preparing: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  'Preparation Completed': 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  'Ready for Pickup / Out for Delivery': 'bg-[#FDF2F8] text-[#9D174D] border-[#FBCFE8]',
  Completed: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
};

export function KitchenDashboard({
  staffProfile,
  staffSlot = null,
  orders,
  openBranchOrders = [],
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onProfileUpdated,
  onSignOut,
  onToast,
}: KitchenDashboardProps) {
  const [section, setSection] = useState<KitchenSection>('dashboard');
  const [filter, setFilter] = useState<'active' | 'open_team' | 'due_soon' | 'ready' | 'all'>(
    'active'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tasks aggregated across assigned orders
  const [allTasks, setAllTasks] = useState<Array<OrderTask & { orderNumber: string }>>([]);

  // Issue & shortage reports
  const [reports, setReports] = useState<KitchenReport[]>([]);
  const [repType, setRepType] = useState<KitchenReportType>('shortage');
  const [repSeverity, setRepSeverity] = useState<KitchenReportSeverity>('medium');
  const [repTitle, setRepTitle] = useState('');
  const [repItemName, setRepItemName] = useState('');
  const [repOrderId, setRepOrderId] = useState('');
  const [repDescription, setRepDescription] = useState('');
  const [repSaving, setRepSaving] = useState(false);

  // Profile form state
  const [profName, setProfName] = useState(staffProfile.name);
  const [profPhone, setProfPhone] = useState(staffProfile.phone || '');
  const [profSaving, setProfSaving] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  const isOwner = staffProfile.role === 'owner';

  useEffect(() => {
    setProfName(staffProfile.name);
    setProfPhone(staffProfile.phone || '');
  }, [staffProfile.name, staffProfile.phone]);

  // Enforce fresh-workspace tenure isolation for non-owner Kitchen Staff
  const assignedOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'Rejected') return false;
      if (isOwner) return true;
      return orderBelongsToEmployeeTenure(o, staffProfile);
    });
  }, [orders, isOwner, staffProfile]);

  const completedHistoryOrders = useMemo(
    () =>
      assignedOrders
        .filter((o) => o.status === 'Completed')
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)),
    [assignedOrders]
  );

  const myOpenBranchOrders = useMemo(() => {
    if (!staffProfile.branch && !isOwner) return [];
    return openBranchOrders.filter((o) => {
      if (o.status === 'Rejected' || o.status === 'Completed') return false;
      if (o.assignmentMethod !== 'staff_self_selection' || !o.teamOpenForVolunteers) return false;
      if (isOwner) return true;
      return o.branch === staffProfile.branch;
    });
  }, [openBranchOrders, staffProfile.branch, isOwner]);

  const activeWorkloadCount = useMemo(() => {
    return assignedOrders.filter(
      (o) => o.status !== 'Completed' && o.status !== 'Ready for Pickup / Out for Delivery'
    ).length;
  }, [assignedOrders]);

  const maxCap = staffSlot?.maxActiveOrders ?? 5;

  // Live listener for tasks across active assigned orders (up to 12 orders to respect listener limits)
  const activeOrderRefs = useMemo(
    () =>
      assignedOrders
        .filter((o) => o.status !== 'Completed')
        .slice(0, 12)
        .map((o) => ({ id: o.id, orderNumber: o.orderNumber })),
    [assignedOrders]
  );
  const activeOrderRefsKey = activeOrderRefs.map((r) => r.id).join('|');

  useEffect(() => {
    if (activeOrderRefs.length === 0) {
      setAllTasks([]);
      return;
    }
    const bucket = new Map<string, Array<OrderTask & { orderNumber: string }>>();
    const unsubs = activeOrderRefs.map(({ id, orderNumber }) =>
      onSnapshot(
        query(collection(db, 'orders', id, 'tasks'), orderBy('createdAt', 'asc')),
        (snap) => {
          bucket.set(
            id,
            snap.docs.map(
              (d) =>
                ({
                  id: d.id,
                  orderNumber,
                  ...(d.data() as Omit<OrderTask, 'id'>),
                }) as OrderTask & { orderNumber: string }
            )
          );
          const merged = Array.from(bucket.values()).flat();
          setAllTasks(merged);
        },
        () => {
          // Ignore transient listener errors for inaccessible orders
        }
      )
    );
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [activeOrderRefsKey]);

  // Live listener for kitchenReports (Owner sees all; staff sees branch/own reports per Firestore rules)
  useEffect(() => {
    if (!staffProfile.uid) return;
    const unsub = onSnapshot(
      query(collection(db, 'kitchenReports'), orderBy('createdAt', 'desc')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as KitchenReport)
          .filter(
            (r) =>
              isOwner ||
              r.reportedByUid === staffProfile.uid ||
              (Boolean(staffProfile.branch) && r.branch === staffProfile.branch)
          );
        setReports(list);
      },
      () => {
        // Silently degrade if index or permission isn't ready yet
      }
    );
    return unsub;
  }, [staffProfile.uid, staffProfile.branch, isOwner]);

  const myTasks = useMemo(() => {
    if (isOwner) return allTasks;
    return allTasks.filter((t) => !t.assignedToUid || t.assignedToUid === staffProfile.uid);
  }, [allTasks, isOwner, staffProfile.uid]);

  const visibleAssignedOrders = useMemo(() => {
    return assignedOrders.filter((o) => {
      const urgency = getOrderUrgency(o);
      if (filter === 'active') {
        return o.status !== 'Completed' && o.status !== 'Ready for Pickup / Out for Delivery';
      }
      if (filter === 'due_soon') {
        return (
          o.status !== 'Completed' &&
          (urgency === 'due_soon' || urgency === 'today' || urgency === 'overdue')
        );
      }
      if (filter === 'ready') {
        return (
          o.status === 'Preparation Completed' ||
          o.status === 'Ready for Pickup / Out for Delivery' ||
          o.status === 'Completed'
        );
      }
      return true;
    });
  }, [assignedOrders, filter]);

  const scheduleGroups = useMemo(() => {
    const overdue: Order[] = [];
    const today: Order[] = [];
    const tomorrow: Order[] = [];
    const upcoming: Order[] = [];
    assignedOrders
      .filter((o) => o.status !== 'Completed')
      .forEach((o) => {
        const d = daysUntilDate(o.prepDeadline || o.deliveryDate);
        if (d < 0) overdue.push(o);
        else if (d === 0) today.push(o);
        else if (d === 1) tomorrow.push(o);
        else upcoming.push(o);
      });
    return [
      { key: 'overdue', title: 'Overdue Prep', tone: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]', orders: overdue },
      { key: 'today', title: 'Due Today', tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]', orders: today },
      { key: 'tomorrow', title: 'Tomorrow', tone: 'text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]', orders: tomorrow },
      { key: 'upcoming', title: 'Upcoming Schedule', tone: 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]', orders: upcoming },
    ];
  }, [assignedOrders]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const counts = useMemo(() => {
    const preparing = assignedOrders.filter((o) => o.status === 'Preparing').length;
    const ready = assignedOrders.filter(
      (o) => o.status === 'Ready for Pickup / Out for Delivery'
    ).length;
    const urgent = assignedOrders.filter((o) => {
      if (o.status === 'Completed') return false;
      const u = getOrderUrgency(o);
      return u === 'overdue' || u === 'today' || u === 'due_soon';
    }).length;
    const openTasks = myTasks.filter((t) => t.status !== 'completed').length;
    return {
      active: activeWorkloadCount,
      preparing,
      ready,
      urgent,
      openTeam: myOpenBranchOrders.length,
      openTasks,
    };
  }, [assignedOrders, activeWorkloadCount, myOpenBranchOrders.length, myTasks]);

  const handleStatusUpdate = async (order: Order, nextStatus: OrderStatus) => {
    setErrorMsg(null);
    setBusyId(order.id);
    try {
      await updateOrderByKitchen(order, nextStatus, staffProfile);
      onToast(`${order.orderNumber} updated to "${nextStatus}".`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to update order status. Please ensure this order is assigned to you.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleVolunteer = async (order: Order) => {
    setErrorMsg(null);
    setBusyId(order.id);
    try {
      const result = await volunteerForOrder({
        orderId: order.id,
        staffProfile,
        staffSlot,
        activeWorkloadCount,
      });
      onToast(
        result.filled
          ? `You joined ${order.orderNumber}. Team is now full (${result.joinedCount}/${result.required})!`
          : `You joined ${order.orderNumber} (${result.joinedCount}/${result.required} joined).`
      );
      setFilter('active');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join this team order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTaskStatusChange = async (task: OrderTask & { orderNumber: string }, nextStatus: TaskStatus) => {
    setBusyId(task.id);
    try {
      const parentOrder = assignedOrders.find((o) => o.id === task.orderId);
      if (!parentOrder) return;
      await updateOrderTask({
        order: parentOrder,
        task,
        actor: staffProfile,
        status: nextStatus,
      });
      onToast(`Task "${task.title}" marked ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update task status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!repTitle.trim() || !repDescription.trim()) return;
    setRepSaving(true);
    try {
      const linkedOrder = assignedOrders.find((o) => o.id === repOrderId);
      await createKitchenReport({
        reportType: repType,
        severity: repSeverity,
        title: repTitle.trim(),
        description: repDescription.trim(),
        branch: (staffProfile.branch || '') as BakeryBranch | '',
        orderId: linkedOrder?.id || '',
        orderNumber: linkedOrder?.orderNumber || '',
        itemName: repItemName.trim(),
        reportedByUid: staffProfile.uid,
        reportedByName: staffProfile.name,
        reportedByEmail: staffProfile.email,
        reportedByEmployeeId: staffProfile.currentEmployeeId || '',
      });
      setRepTitle('');
      setRepItemName('');
      setRepOrderId('');
      setRepDescription('');
      onToast('Report submitted to the Cake+ Owner.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setRepSaving(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profName.trim()) return;
    setProfSaving(true);
    try {
      await updateUserProfile(staffProfile.uid, {
        name: profName.trim(),
        phone: profPhone.trim(),
      });
      onProfileUpdated?.({
        ...staffProfile,
        name: profName.trim(),
        phone: profPhone.trim(),
      });
      onToast('Your profile details have been updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setProfSaving(false);
    }
  };

  const handleSelfPasswordReset = async () => {
    setResetBusy(true);
    try {
      await sendPasswordResetEmail(auth, staffProfile.email);
      onToast(`Password reset email sent to ${staffProfile.email}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send password reset email.');
    } finally {
      setResetBusy(false);
    }
  };

  // NOTE: Intentionally omits ALL prices, totals, subtotals, delivery fees, and payment details.
  const renderCakeDetails = (order: Order) => (
    <>
      {order.items.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E6E]">
            Order Items
          </p>
          <ul className="space-y-1.5 text-sm">
            {order.items.map((item, idx) => (
              <li
                key={`${item.productId}-${idx}`}
                className="text-[#303030] flex flex-wrap items-baseline gap-1.5"
              >
                <span className="font-mono font-semibold text-[#E34F4D]">{item.quantity}×</span>
                <span className="font-medium">{item.name}</span>
                {(item.cakeType || item.weight) && (
                  <span className="text-xs text-[#4A4A4A]">
                    ({[item.cakeType, item.weight].filter(Boolean).join(', ')})
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {order.customCake &&
        (() => {
          const cc = order.customCake;
          const refIds = cc.referenceImageIds?.length
            ? cc.referenceImageIds
            : cc.referenceImageId
              ? [cc.referenceImageId]
              : [];
          return (
            <div className="p-4 bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl space-y-3 text-xs">
              <p className="font-semibold uppercase tracking-wider text-[11px] text-[#E34F4D]">
                Custom Cake Requirements
              </p>

              {refIds.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {refIds.map((imgId, i) => (
                    <div
                      key={`${imgId}-${i}`}
                      className="aspect-square rounded-lg overflow-hidden bg-white border border-[#F4C4CF]"
                    >
                      <SafeImage
                        imageId={imgId}
                        alt={`Reference design ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[#303030]">
                <p>
                  <span className="text-[#6E6E6E]">Flavour:</span> <strong>{cc.flavour}</strong>
                </p>
                <p>
                  <span className="text-[#6E6E6E]">Weight / Size:</span>{' '}
                  <strong>
                    {cc.weight} ({cc.size})
                  </strong>
                </p>
                <p>
                  <span className="text-[#6E6E6E]">Type:</span>{' '}
                  <strong>{cc.cakeType || 'Custom'}</strong>
                </p>
                {cc.shape && (
                  <p>
                    <span className="text-[#6E6E6E]">Shape:</span> <strong>{cc.shape}</strong>
                  </p>
                )}
                {cc.frosting && (
                  <p>
                    <span className="text-[#6E6E6E]">Frosting:</span> {cc.frosting}
                  </p>
                )}
                {cc.filling && (
                  <p>
                    <span className="text-[#6E6E6E]">Filling:</span> {cc.filling}
                  </p>
                )}
                <p>
                  <span className="text-[#6E6E6E]">Design:</span>{' '}
                  {cc.designStyle || 'Follow reference image'}
                </p>
                <p>
                  <span className="text-[#6E6E6E]">Colours:</span>{' '}
                  {cc.colorCombination || 'Follow reference image'}
                </p>
              </div>

              {cc.decorations && cc.decorations.length > 0 && (
                <p className="text-[#303030]">
                  <span className="text-[#6E6E6E]">Decorations:</span>{' '}
                  <strong>{cc.decorations.join(', ')}</strong>
                </p>
              )}

              {cc.messageOnCake && (
                <p className="bg-white border border-[#F4C4CF] rounded-xl px-3 py-2 text-[#303030]">
                  <span className="text-[#6E6E6E] font-semibold">Message on Cake:</span>{' '}
                  <span className="italic">“{cc.messageOnCake}”</span>
                </p>
              )}

              {cc.dietaryNotes && (
                <p className="text-[#B91C1C] font-semibold">Dietary Note: {cc.dietaryNotes}</p>
              )}

              {cc.additionalInstructions && (
                <p className="text-[#4A4A4A] leading-relaxed">
                  <span className="font-semibold text-[#303030]">Special Instructions:</span>{' '}
                  {cc.additionalInstructions}
                </p>
              )}
            </div>
          );
        })()}

      {order.kitchenNotes && (
        <div className="flex items-start gap-2 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2.5 text-xs text-[#92400E]">
          <MessageSquareText className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Owner Prep Note: </span>
            {order.kitchenNotes}
          </div>
        </div>
      )}
    </>
  );

  // Exact 9 Authorised Navigation Sections for Kitchen Staff
  const navItems: Array<{
    id: KitchenSection | 'signout';
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'assigned', label: 'Assigned Orders', icon: ClipboardList, badge: counts.active || undefined },
    { id: 'schedule', label: 'Daily Preparation Schedule', icon: CalendarClock },
    { id: 'tasks', label: 'My Tasks', icon: ClipboardCheck, badge: counts.openTasks || undefined },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifCount || undefined },
    { id: 'reports', label: 'Issue & Shortage Reports', icon: AlertTriangle },
    { id: 'history', label: 'Completed Work History', icon: History },
    { id: 'profile', label: 'My Profile', icon: UserCircle },
    { id: 'signout', label: 'Sign Out', icon: LogOut },
  ];

  const renderOrderCard = (order: Order) => {
    const urgency = getOrderUrgency(order);
    const days = daysUntilDate(order.deliveryDate);
    const isLocked = order.status === 'Completed';
    const method = getOrderAssignmentMethod(order);
    const badgeStyle =
      STATUS_BADGE_MAP[order.status] ?? 'bg-[#FFF7F8] text-[#E34F4D] border-[#F4C4CF]';
    const isExpanded = expandedOrderId === order.id;
    const taskTotal = order.tasksCount ?? 0;
    const taskDone = order.tasksCompletedCount ?? 0;
    const readyBlocked =
      taskTotal > 0 && (taskDone < taskTotal || !order.finalQualityCheck?.passed);

    return (
      <article
        key={order.id}
        className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4 flex flex-col justify-between shadow-xs"
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#FFDBE2]">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold text-[#E34F4D]">
                  {order.orderNumber}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${
                    method === 'staff_self_selection'
                      ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                      : 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                  }`}
                >
                  {method === 'staff_self_selection' ? 'Team Order' : 'Owner Assigned'}
                </span>
                <span className="text-[11px] font-semibold text-[#4A4A4A]">
                  {getBranchLabel(getOrderBranchLabel(order))}
                </span>
              </div>
              <p className="text-xs text-[#6E6E6E] inline-flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-[#E34F4D]" />
                Ordered: {formatTimestamp(order.createdAt)} ·{' '}
                <span className="capitalize">{order.fulfillmentType}</span>
              </p>
            </div>

            <div className="sm:text-right space-y-0.5 shrink-0">
              <p
                className={`text-xs font-semibold inline-flex items-center gap-1 ${
                  urgency === 'overdue'
                    ? 'text-[#B91C1C]'
                    : urgency === 'due_soon' || urgency === 'today'
                      ? 'text-[#B45309]'
                      : 'text-[#303030]'
                }`}
              >
                {urgency === 'overdue' ? (
                  <AlertTriangle className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-[#E34F4D]" />
                )}
                {days < 0
                  ? `${Math.abs(days)}d overdue`
                  : days === 0
                    ? 'Prepare today'
                    : `Prep due in ${days}d`}
              </p>
              <p className="font-mono text-xs text-[#4A4A4A]">
                {formatShortDate(order.prepDeadline || order.deliveryDate)} · {order.deliveryTime}
              </p>
            </div>
          </div>

          {renderCakeDetails(order)}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {taskTotal > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] font-mono font-semibold text-[#1D4ED8]">
                  Tasks {taskDone}/{taskTotal}
                </span>
              )}
              {order.finalQualityCheck?.passed && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] font-semibold text-[#166534]">
                  <ShieldCheck className="w-3 h-3" />
                  QC Passed
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
              className="text-xs font-semibold text-[#E34F4D] hover:underline cursor-pointer"
            >
              {isExpanded ? 'Hide Team & Tasks' : 'Team, Tasks & Chat'}
            </button>
          </div>

          {isExpanded && (
            <OrderTeamPanel
              order={order}
              actor={staffProfile}
              isOwner={isOwner}
              isAssigned={true}
              onToast={onToast}
            />
          )}
        </div>

        <div className="pt-4 border-t border-[#FFDBE2] space-y-2">
          {readyBlocked && !isLocked && (
            <p className="text-[11px] text-[#B45309]">
              Complete all tasks and pass Final Quality Check before marking Ready.
            </p>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-lg border text-xs font-semibold w-fit ${badgeStyle}`}
            >
              {order.status}
            </span>

            {!isLocked && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor={`status-${order.id}`}
                  className="text-[11px] font-semibold text-[#6E6E6E]"
                >
                  Update Status
                </label>
                <select
                  id={`status-${order.id}`}
                  disabled={busyId === order.id}
                  value={
                    KITCHEN_STATUSES.includes(order.status) ? order.status : 'Order Confirmed'
                  }
                  onChange={(e) => handleStatusUpdate(order, e.target.value as OrderStatus)}
                  className="px-3 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl bg-white text-[#303030] cursor-pointer focus:outline-none focus:border-[#E34F4D] disabled:opacity-60"
                >
                  {KITCHEN_STATUSES.map((s) => (
                    <option
                      key={s}
                      value={s}
                      disabled={s === 'Ready for Pickup / Out for Delivery' && readyBlocked}
                    >
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Sidebar (9 Authorised Sections) */}
        <aside className="lg:col-span-3 bg-white border border-[#F4C4CF] rounded-3xl p-4 shadow-xs lg:sticky lg:top-24 space-y-4">
          <div className="px-2 pb-3 border-b border-[#FFDBE2] space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#E34F4D] inline-flex items-center gap-1.5">
              <ChefHat className="w-3.5 h-3.5" />
              Kitchen Portal
            </p>
            <p className="font-display text-lg text-[#303030] leading-tight truncate">
              {staffProfile.name}
            </p>
            <p className="text-[11px] text-[#6E6E6E] inline-flex items-center gap-1">
              <Building2 className="w-3 h-3 text-[#E34F4D]" />
              {getBranchLabel(staffProfile.branch)}
            </p>
            {staffProfile.jobRole && (
              <p className="text-[11px] font-medium text-[#E34F4D]">{staffProfile.jobRole}</p>
            )}
          </div>

          <nav aria-label="Kitchen Staff navigation" className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              const isSignOut = item.id === 'signout';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (isSignOut) {
                      onSignOut();
                    } else {
                      setSection(item.id as KitchenSection);
                    }
                  }}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isSignOut
                      ? 'text-[#B91C1C] hover:bg-[#FEF2F2] lg:mt-2 lg:border-t lg:border-[#FFDBE2] lg:rounded-t-none lg:pt-3'
                      : isActive
                        ? 'bg-[#E34F4D] text-white'
                        : 'text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#303030]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                        isActive ? 'bg-white/25 text-white' : 'bg-[#FFF0F3] text-[#E34F4D]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Panel */}
        <section className="lg:col-span-9 space-y-6">
          {errorMsg && (
            <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          {/* 1. DASHBOARD */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#F4C4CF] rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
                    Cake+ Kitchen Staff Dashboard
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl text-[#303030]">
                    Welcome, {staffProfile.name}
                  </h1>
                  <p className="text-sm text-[#4A4A4A]">
                    Branch: <strong>{getBranchLabel(staffProfile.branch)}</strong>
                    {staffProfile.jobRole ? ` · ${staffProfile.jobRole}` : ''}. Track your active
                    preparations, tasks, and branch updates below.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setFilter('active');
                    setSection('assigned');
                  }}
                  className="bg-white border border-[#F4C4CF] rounded-2xl p-5 text-left hover:border-[#E34F4D] cursor-pointer"
                >
                  <p className="font-mono text-2xl font-semibold text-[#303030] tabular-nums">
                    {counts.active}/{maxCap}
                  </p>
                  <p className="text-xs font-medium text-[#4A4A4A] mt-1">Active Assigned</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilter('open_team');
                    setSection('assigned');
                  }}
                  className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-5 text-left hover:border-[#166534] cursor-pointer"
                >
                  <p className="font-mono text-2xl font-semibold text-[#166534] tabular-nums">
                    {counts.openTeam}
                  </p>
                  <p className="text-xs font-medium text-[#166534] mt-1">Open Team Orders</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('schedule')}
                  className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-5 text-left hover:border-[#B45309] cursor-pointer"
                >
                  <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
                    {counts.urgent}
                  </p>
                  <p className="text-xs font-medium text-[#B45309] mt-1">Urgent / Due Soon</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('tasks')}
                  className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-5 text-left hover:border-[#1D4ED8] cursor-pointer"
                >
                  <p className="font-mono text-2xl font-semibold text-[#1D4ED8] tabular-nums">
                    {counts.openTasks}
                  </p>
                  <p className="text-xs font-medium text-[#1D4ED8] mt-1">Open Tasks</p>
                </button>
              </div>

              <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl text-[#303030]">Priority Prep Queue</h2>
                  <button
                    type="button"
                    onClick={() => setSection('assigned')}
                    className="text-xs font-semibold text-[#E34F4D] hover:underline cursor-pointer"
                  >
                    View All Assigned Orders
                  </button>
                </div>
                {assignedOrders.filter((o) => o.status !== 'Completed').length === 0 ? (
                  <p className="text-sm text-[#4A4A4A]">
                    You have no active orders right now. Check Open Team Orders under Assigned
                    Orders to volunteer for your branch.
                  </p>
                ) : (
                  <div className="divide-y divide-[#FFDBE2]">
                    {assignedOrders
                      .filter((o) => o.status !== 'Completed')
                      .slice(0, 5)
                      .map((o) => (
                        <div key={o.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono font-semibold text-[#E34F4D] mr-2">
                              {o.orderNumber}
                            </span>
                            <span className="text-[#303030] font-medium">
                              {o.customCake
                                ? `${o.customCake.flavour} (${o.customCake.weight})`
                                : o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[#6E6E6E]">
                              {formatShortDate(o.prepDeadline || o.deliveryDate)} · {o.deliveryTime}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg border font-semibold ${
                                STATUS_BADGE_MAP[o.status] ?? 'bg-[#FFF7F8] text-[#E34F4D] border-[#F4C4CF]'
                              }`}
                            >
                              {o.status}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. ASSIGNED ORDERS */}
          {section === 'assigned' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'active', label: `Active Assigned (${counts.active})` },
                    { id: 'open_team', label: `Open Team Orders (${counts.openTeam})` },
                    { id: 'due_soon', label: 'Due Soon / Overdue' },
                    { id: 'ready', label: 'Completed / Ready' },
                    { id: 'all', label: 'All My Orders' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilter(t.id)}
                    className={`px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer ${
                      filter === t.id
                        ? 'bg-[#E34F4D] text-white'
                        : 'bg-white border border-[#F4C4CF] text-[#4A4A4A] hover:border-[#E34F4D]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {filter === 'open_team' ? (
                myOpenBranchOrders.length === 0 ? (
                  <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
                    <Users className="w-10 h-10 text-[#E34F4D] mx-auto mb-3 stroke-[1.5]" />
                    <p className="font-display text-xl text-[#303030] mb-1">
                      No open team orders right now
                    </p>
                    <p className="text-sm text-[#4A4A4A]">
                      When the Cake+ Owner opens a team order for{' '}
                      {getBranchLabel(staffProfile.branch)}, it will appear here so you can volunteer.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    {myOpenBranchOrders.map((order) => {
                      const members = order.assignedMembers || [];
                      const joined = members.length;
                      const required = order.staffRequired || 1;
                      const alreadyJoined = (order.assignedStaffUids || []).includes(staffProfile.uid);
                      const isFull = joined >= required;
                      const isOffDuty = staffSlot?.status === 'off_duty';
                      const isUnavailable =
                        staffProfile.employmentStatus === 'Inactive' ||
                        staffProfile.employmentStatus === 'Leaving';
                      const atCap = activeWorkloadCount >= maxCap;
                      const canJoin =
                        !isOwner && !alreadyJoined && !isFull && !isOffDuty && !isUnavailable && !atCap;
                      const remaining = Math.max(0, required - joined);

                      return (
                        <article
                          key={order.id}
                          className="bg-white border border-[#BBF7D0] rounded-2xl p-6 space-y-4 shadow-xs flex flex-col justify-between"
                        >
                          <div className="space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#FFDBE2]">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-sm font-semibold text-[#E34F4D]">
                                    {order.orderNumber}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[10px] font-semibold text-[#166534]">
                                    {getBranchLabel(getOrderBranchLabel(order))} Branch
                                  </span>
                                </div>
                                <p className="text-xs text-[#6E6E6E] mt-1 inline-flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 text-[#E34F4D]" />
                                  Deadline: {formatShortDate(order.prepDeadline || order.deliveryDate)} ·{' '}
                                  {order.deliveryTime}
                                </p>
                              </div>
                              <span className="px-2.5 py-1 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-semibold text-[#166534]">
                                {joined} of {required} joined
                              </span>
                            </div>

                            <div className="p-4 rounded-2xl bg-[#F8FAF8] border border-[#D8E7DC] space-y-2.5">
                              <div className="flex items-center justify-between text-xs font-semibold text-[#303030]">
                                <span>Team members required</span>
                                <span className="text-[#2F5E4E]">
                                  {joined} of {required} joined
                                </span>
                              </div>
                              <div className="flex gap-1.5">
                                {Array.from({ length: required }).map((_, idx) => (
                                  <div
                                    key={idx}
                                    className={`flex-1 h-2.5 rounded-full ${
                                      idx < joined ? 'bg-[#39865B]' : 'bg-[#E5E7EB]'
                                    }`}
                                  />
                                ))}
                              </div>
                              <ul className="space-y-1 text-xs text-[#4A4A4A]">
                                {members.map((m, idx) => (
                                  <li key={`${m.uid}-${idx}`} className="font-medium text-[#166534]">
                                    • {m.name} – Joined
                                  </li>
                                ))}
                                {remaining > 0 && (
                                  <li className="text-[#6E6E6E]">
                                    •{' '}
                                    {remaining === 1
                                      ? 'One more staff member needed'
                                      : `${remaining} more staff members needed`}
                                  </li>
                                )}
                              </ul>
                            </div>

                            {renderCakeDetails(order)}

                            <OrderTeamPanel
                              order={order}
                              actor={staffProfile}
                              isOwner={isOwner}
                              isAssigned={alreadyJoined}
                              onToast={onToast}
                            />
                          </div>

                          <div className="pt-3 border-t border-[#FFDBE2]">
                            {isOwner ? (
                              <p className="text-xs text-[#6E6E6E] text-center">
                                Owner preview — open to {getBranchLabel(order.branch)} branch staff.
                              </p>
                            ) : (
                              <button
                                type="button"
                                disabled={!canJoin || busyId === order.id}
                                onClick={() => void handleVolunteer(order)}
                                className="w-full py-2.5 px-4 rounded-xl bg-[#39865B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2d6d49] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                              >
                                <Hand className="w-4 h-4" />
                                {busyId === order.id
                                  ? 'Joining...'
                                  : alreadyJoined
                                    ? 'Already Joined'
                                    : isFull
                                      ? 'Team Full'
                                      : isUnavailable || isOffDuty
                                        ? 'Unavailable / Off Duty'
                                        : atCap
                                          ? `Capacity Reached (${activeWorkloadCount}/${maxCap})`
                                          : "I'll Work on This Order"}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )
              ) : visibleAssignedOrders.length === 0 ? (
                <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
                  <ChefHat className="w-10 h-10 text-[#E34F4D] mx-auto mb-3 stroke-[1.5]" />
                  <p className="font-display text-xl text-[#303030] mb-1">
                    No assigned orders here
                  </p>
                  <p className="text-sm text-[#4A4A4A]">
                    Orders assigned to you by the Cake+ Owner or joined under Open Team Orders will
                    appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  {visibleAssignedOrders.map(renderOrderCard)}
                </div>
              )}
            </div>
          )}

          {/* 3. DAILY PREPARATION SCHEDULE */}
          {section === 'schedule' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl text-[#303030]">
                  Daily Preparation Schedule
                </h2>
                <p className="text-xs text-[#4A4A4A]">
                  Your active preparation deadlines grouped by urgency.
                </p>
              </div>
              {scheduleGroups.map((group) => (
                <div key={group.key} className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-3 py-1 rounded-lg border text-xs font-bold ${group.tone}`}>
                      {group.title}
                    </span>
                    <span className="text-xs font-mono text-[#6E6E6E]">
                      {group.orders.length} order(s)
                    </span>
                  </div>
                  {group.orders.length === 0 ? (
                    <p className="text-xs text-[#6E6E6E]">Nothing scheduled here.</p>
                  ) : (
                    <div className="divide-y divide-[#FFDBE2]">
                      {group.orders.map((o) => (
                        <div key={o.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div className="space-y-0.5">
                            <p className="font-semibold text-[#303030]">
                              <span className="font-mono text-[#E34F4D] mr-2">{o.orderNumber}</span>
                              {o.customCake
                                ? `${o.customCake.flavour} · ${o.customCake.weight}`
                                : o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                            </p>
                            <p className="text-[#6E6E6E]">
                              {formatShortDate(o.prepDeadline || o.deliveryDate)} · {o.deliveryTime} ·{' '}
                              <span className="capitalize">{o.fulfillmentType}</span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setFilter('all');
                              setExpandedOrderId(o.id);
                              setSection('assigned');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] font-semibold text-[#E34F4D] cursor-pointer self-start sm:self-center"
                          >
                            Open Order
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 4. MY TASKS */}
          {section === 'tasks' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl text-[#303030]">My Tasks</h2>
                <p className="text-xs text-[#4A4A4A]">
                  Preparation steps assigned to you across your active orders.
                </p>
              </div>
              {myTasks.length === 0 ? (
                <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
                  <ClipboardCheck className="w-10 h-10 text-[#E34F4D] mx-auto mb-3 stroke-[1.5]" />
                  <p className="font-display text-xl text-[#303030] mb-1">No tasks assigned yet</p>
                  <p className="text-sm text-[#4A4A4A]">
                    Tasks created inside your assigned orders will show up here for quick updates.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {myTasks.map((task) => (
                    <div
                      key={task.id}
                      className="bg-white border border-[#F4C4CF] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#E34F4D]">
                            {task.orderNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] text-[10px] font-semibold text-[#303030]">
                            {task.phase}
                          </span>
                        </div>
                        <p className="font-semibold text-sm text-[#303030]">{task.title}</p>
                        {task.notes && <p className="text-xs text-[#6E6E6E]">{task.notes}</p>}
                      </div>
                      <select
                        disabled={busyId === task.id}
                        value={task.status}
                        onChange={(e) =>
                          void handleTaskStatusChange(task, e.target.value as TaskStatus)
                        }
                        aria-label={`Status for ${task.title}`}
                        className="px-3 py-2 text-xs font-semibold rounded-xl border border-[#F4C4CF] bg-white text-[#303030] cursor-pointer disabled:opacity-60"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl text-[#303030]">Notifications</h2>
                  <p className="text-xs text-[#4A4A4A]">
                    Order assignments, team updates, reminders, and branch alerts.
                  </p>
                </div>
                {unreadNotifCount > 0 && onMarkAllNotificationsRead && (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="px-3.5 py-2 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] text-xs font-semibold text-[#E34F4D] cursor-pointer"
                  >
                    Mark All Read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
                  <Bell className="w-10 h-10 text-[#E34F4D] mx-auto mb-3 stroke-[1.5]" />
                  <p className="font-display text-xl text-[#303030] mb-1">All caught up</p>
                  <p className="text-sm text-[#4A4A4A]">
                    You have no kitchen notifications at the moment.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`border rounded-2xl p-4 flex items-start justify-between gap-3 ${
                        n.isRead
                          ? 'bg-white border-[#F4C4CF]'
                          : 'bg-[#FFF7F8] border-[#E34F4D]/40'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="font-semibold text-sm text-[#303030]">{n.title}</p>
                        <p className="text-xs text-[#4A4A4A]">{n.message}</p>
                        <p className="text-[10px] text-[#6E6E6E]">{formatTimestamp(n.createdAt)}</p>
                      </div>
                      {!n.isRead && onMarkNotificationRead && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(n.id)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#F4C4CF] text-[10px] font-semibold text-[#E34F4D] cursor-pointer shrink-0"
                        >
                          Mark Read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6. ISSUE & SHORTAGE REPORTS */}
          {section === 'reports' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl text-[#303030]">
                  Issue &amp; Shortage Reports
                </h2>
                <p className="text-xs text-[#4A4A4A]">
                  Alert the Cake+ Owner about ingredient shortages, equipment issues, or cake
                  preparation concerns for <strong>{getBranchLabel(staffProfile.branch)}</strong>.
                </p>
              </div>

              <form
                onSubmit={handleSubmitReport}
                className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display text-lg text-[#303030]">Submit a Report</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                      Report Type
                    </label>
                    <select
                      value={repType}
                      onChange={(e) => setRepType(e.target.value as KitchenReportType)}
                      className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl bg-white"
                    >
                      <option value="shortage">Ingredient Shortage</option>
                      <option value="equipment">Equipment Issue</option>
                      <option value="quality">Quality Concern</option>
                      <option value="delivery">Pickup / Delivery Issue</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                      Urgency
                    </label>
                    <select
                      value={repSeverity}
                      onChange={(e) => setRepSeverity(e.target.value as KitchenReportSeverity)}
                      className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl bg-white"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High (Urgent)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                      Related Order (optional)
                    </label>
                    <select
                      value={repOrderId}
                      onChange={(e) => setRepOrderId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl bg-white"
                    >
                      <option value="">None</option>
                      {assignedOrders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.orderNumber}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                      Short Title *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={140}
                      value={repTitle}
                      onChange={(e) => setRepTitle(e.target.value)}
                      placeholder="e.g., Low stock of whipping cream"
                      className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                      Ingredient / Item Name (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={repItemName}
                      onChange={(e) => setRepItemName(e.target.value)}
                      placeholder="e.g., Fresh Cream 1L"
                      className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                    Details *
                  </label>
                  <textarea
                    required
                    minLength={5}
                    maxLength={1200}
                    rows={3}
                    value={repDescription}
                    onChange={(e) => setRepDescription(e.target.value)}
                    placeholder="Describe the shortage or issue clearly so the Owner can arrange a restock or fix."
                    className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={repSaving}
                    className="px-5 py-2.5 rounded-xl bg-[#E34F4D] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {repSaving ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <h3 className="font-display text-lg text-[#303030]">
                  Submitted Branch Reports ({reports.length})
                </h3>
                {reports.length === 0 ? (
                  <p className="text-xs text-[#6E6E6E]">No reports submitted yet.</p>
                ) : (
                  reports.map((r) => (
                    <div
                      key={r.id}
                      className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-[#FFF7F8] border border-[#F4C4CF] text-[#E34F4D]">
                              {r.reportType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                                r.severity === 'high'
                                  ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                  : r.severity === 'medium'
                                    ? 'bg-[#FFFBEB] text-[#B45309]'
                                    : 'bg-[#F0FDF4] text-[#166534]'
                              }`}
                            >
                              {r.severity}
                            </span>
                          </div>
                          <p className="font-semibold text-sm text-[#303030]">{r.title}</p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                            r.status === 'resolved'
                              ? 'bg-[#F0FDF4] text-[#166534]'
                              : r.status === 'in_review'
                                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'bg-[#FFF7ED] text-[#9A3412]'
                          }`}
                        >
                          {r.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#4A4A4A]">{r.description}</p>
                      {r.ownerNote && (
                        <p className="text-xs bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] rounded-xl px-3 py-2">
                          <strong>Owner Note:</strong> {r.ownerNote}
                        </p>
                      )}
                      <p className="text-[10px] text-[#6E6E6E]">
                        By {r.reportedByName} · {formatTimestamp(r.createdAt)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 7. COMPLETED WORK HISTORY */}
          {section === 'history' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl text-[#303030]">Completed Work History</h2>
                <p className="text-xs text-[#4A4A4A]">
                  Orders completed during your tenure ({completedHistoryOrders.length} total).
                </p>
              </div>
              {completedHistoryOrders.length === 0 ? (
                <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
                  <CheckCircle2 className="w-10 h-10 text-[#166534] mx-auto mb-3 stroke-[1.5]" />
                  <p className="font-display text-xl text-[#303030] mb-1">
                    No completed orders yet
                  </p>
                  <p className="text-sm text-[#4A4A4A]">
                    Completed orders you worked on will be logged here automatically.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  {completedHistoryOrders.map(renderOrderCard)}
                </div>
              )}
            </div>
          )}

          {/* 8. MY PROFILE */}
          {section === 'profile' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl text-[#303030]">My Profile</h2>
                <p className="text-xs text-[#4A4A4A]">
                  Review your Cake+ Kitchen Staff details and manage your contact information or
                  password reset.
                </p>
              </div>

              <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF]">
                    <p className="text-[#6E6E6E] font-semibold">Email Address</p>
                    <p className="text-sm font-medium text-[#303030] mt-0.5 break-all">
                      {staffProfile.email}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF]">
                    <p className="text-[#6E6E6E] font-semibold">Role</p>
                    <p className="text-sm font-medium text-[#303030] mt-0.5">Kitchen Staff</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF]">
                    <p className="text-[#6E6E6E] font-semibold">Branch</p>
                    <p className="text-sm font-medium text-[#303030] mt-0.5">
                      {getBranchLabel(staffProfile.branch)}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF]">
                    <p className="text-[#6E6E6E] font-semibold">Job Role / Designation</p>
                    <p className="text-sm font-medium text-[#303030] mt-0.5">
                      {staffProfile.jobRole || staffSlot?.specialty || 'Kitchen Staff'}
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4 pt-2 border-t border-[#FFDBE2]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={profName}
                        onChange={(e) => setProfName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A4A4A] mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={resetBusy}
                      onClick={() => void handleSelfPasswordReset()}
                      className="px-4 py-2.5 rounded-xl bg-white border border-[#F4C4CF] text-xs font-semibold text-[#303030] inline-flex items-center gap-1.5 hover:border-[#E34F4D] cursor-pointer disabled:opacity-60"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#E34F4D]" />
                      {resetBusy ? 'Sending Email...' : 'Send Password Reset Email'}
                    </button>
                    <button
                      type="submit"
                      disabled={profSaving}
                      className="px-5 py-2.5 rounded-xl bg-[#E34F4D] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {profSaving ? 'Saving...' : 'Save Profile'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
