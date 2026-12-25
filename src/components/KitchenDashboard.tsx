import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  ChefHat,
  Clock,
  Hand,
  MessageSquareText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { daysUntilDate, formatShortDate, formatTimestamp, getOrderUrgency } from '../lib/dateUtils';
import { updateOrderByKitchen } from '../lib/firestoreService';
import {
  getOrderAssignmentMethod,
  getOrderBranchLabel,
  orderBelongsToEmployeeTenure,
  volunteerForOrder,
} from '../lib/productionService';
import {
  KITCHEN_STATUSES,
  type KitchenStaff,
  type Order,
  type OrderStatus,
  type UserProfile,
} from '../types/bakery';
import { OrderTeamPanel } from './OrderTeamPanel';
import { SafeImage } from './SafeImage';

interface KitchenDashboardProps {
  staffProfile: UserProfile;
  staffSlot?: KitchenStaff | null;
  orders: Order[];
  openBranchOrders?: Order[];
  onToast: (message: string) => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  'Order Confirmed': 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
  Preparing: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  'Preparation Completed': 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  'Ready for Pickup / Out for Delivery': 'bg-[#FDF2F8] text-[#9D174D] border-[#FBCFE8]',
};

export function KitchenDashboard({
  staffProfile,
  staffSlot = null,
  orders,
  openBranchOrders = [],
  onToast,
}: KitchenDashboardProps) {
  const [filter, setFilter] = useState<'active' | 'open_team' | 'due_soon' | 'ready' | 'all'>(
    'active'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isOwner = staffProfile.role === 'owner';

  // Enforce fresh-workspace tenure isolation for non-owner Kitchen Staff
  const assignedOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'Rejected') return false;
      if (isOwner) return true;
      return orderBelongsToEmployeeTenure(o, staffProfile);
    });
  }, [orders, isOwner, staffProfile]);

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

  const counts = useMemo(() => {
    const preparing = assignedOrders.filter((o) => o.status === 'Preparing').length;
    const ready = assignedOrders.filter(
      (o) => o.status === 'Ready for Pickup / Out for Delivery'
    ).length;
    return {
      active: activeWorkloadCount,
      preparing,
      ready,
      openTeam: myOpenBranchOrders.length,
    };
  }, [assignedOrders, activeWorkloadCount, myOpenBranchOrders.length]);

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
            <span className="font-semibold">Admin Prep Note: </span>
            {order.kitchenNotes}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-6">
      {/* Staff Welcome Header */}
      <div className="bg-white border border-[#F4C4CF] rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] inline-flex items-center gap-1.5">
              <ChefHat className="w-3.5 h-3.5" />
              Cake Plus Kitchen Staff Dashboard
            </p>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] text-[11px] font-semibold text-[#303030]">
              <Building2 className="w-3 h-3 text-[#E34F4D]" />
              {staffProfile.branch ? `${staffProfile.branch} Branch` : 'Branch Not Assigned'}
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl text-[#303030]">
            Welcome, {staffProfile.name}
          </h1>
          <p className="text-sm text-[#4A4A4A]">
            Manage your assigned cake preparations, split tasks with teammates, and volunteer for
            open {staffProfile.branch || 'branch'} team orders.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl px-4 py-3 text-center min-w-[84px]">
            <p className="font-mono text-2xl font-semibold text-[#303030] tabular-nums">
              {counts.active}/{maxCap}
            </p>
            <p className="text-[11px] font-medium text-[#4A4A4A]">My Load</p>
          </div>
          <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl px-4 py-3 text-center min-w-[84px]">
            <p className="font-mono text-2xl font-semibold text-[#166534] tabular-nums">
              {counts.openTeam}
            </p>
            <p className="text-[11px] font-medium text-[#166534]">Open Team</p>
          </div>
          <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl px-4 py-3 text-center min-w-[84px]">
            <p className="font-mono text-2xl font-semibold text-[#1D4ED8] tabular-nums">
              {counts.preparing}
            </p>
            <p className="text-[11px] font-medium text-[#4A4A4A]">Preparing</p>
          </div>
          <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl px-4 py-3 text-center min-w-[84px]">
            <p className="font-mono text-2xl font-semibold text-[#166534] tabular-nums">
              {counts.ready}
            </p>
            <p className="text-[11px] font-medium text-[#4A4A4A]">Ready</p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* Filter Tabs */}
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
            className={`px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer transition-colors ${
              filter === t.id
                ? 'bg-[#E34F4D] text-white'
                : 'bg-white border border-[#F4C4CF] text-[#4A4A4A] hover:border-[#E34F4D]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* OPEN TEAM ORDERS (Branch Self-Selection) */}
      {filter === 'open_team' ? (
        myOpenBranchOrders.length === 0 ? (
          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
            <Users className="w-10 h-10 text-[#E34F4D] mx-auto mb-3 stroke-[1.5]" />
            <p className="font-display text-xl text-[#303030] mb-1">No open team orders right now</p>
            <p className="text-sm text-[#4A4A4A]">
              When the Cake+ Owner opens a team order for{' '}
              {staffProfile.branch || 'your branch'}, it will appear here so you can volunteer.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                            {getOrderBranchLabel(order)} Branch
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

                    {/* Visual Team Slots Progress Bar */}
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
                            • {remaining === 1 ? 'One more staff member needed' : `${remaining} more staff members needed`}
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
                        Owner preview — open to {order.branch} branch staff.
                      </p>
                    ) : (
                      <button
                        type="button"
                        disabled={!canJoin || busyId === order.id}
                        onClick={() => void handleVolunteer(order)}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#39865B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2d6d49] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
          <p className="font-display text-xl text-[#303030] mb-1">No assigned orders here</p>
          <p className="text-sm text-[#4A4A4A]">
            Orders assigned to you by the Cake+ Admin or joined under Open Team Orders will appear
            here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleAssignedOrders.map((order) => {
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
                  {/* Header */}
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
                          {getOrderBranchLabel(order)}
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
                        {formatShortDate(order.prepDeadline || order.deliveryDate)} ·{' '}
                        {order.deliveryTime}
                      </p>
                    </div>
                  </div>

                  {renderCakeDetails(order)}

                  {/* Quick Task/QC summary toggle */}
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

                {/* Status Badge & Update Control (ONLY allowed 4 statuses) */}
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
          })}
        </div>
      )}
    </div>
  );
}
