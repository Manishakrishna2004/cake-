import { useMemo, useState } from 'react';
import { AlertTriangle, BellRing, ChefHat, Clock } from 'lucide-react';
import { daysUntilDate, formatShortDate, getOrderUrgency } from '../lib/dateUtils';
import { syncTwoDayDeliveryReminders, updateOrderByKitchen } from '../lib/firestoreService';
import { KITCHEN_STATUSES, type Order, type OrderStatus } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface KitchenDashboardProps {
  orders: Order[];
  onToast: (message: string) => void;
}

export function KitchenDashboard({ orders, onToast }: KitchenDashboardProps) {
  const [filter, setFilter] = useState<'active' | 'due_soon' | 'overdue' | 'completed'>('active');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'Rejected') return false;
      const urgency = getOrderUrgency(o);
      if (filter === 'active') return o.status !== 'Completed';
      if (filter === 'due_soon') return urgency === 'due_soon' || urgency === 'today';
      if (filter === 'overdue') return urgency === 'overdue';
      if (filter === 'completed')
        return o.status === 'Completed' || o.status === 'Ready for Pickup / Delivery';
      return true;
    });
  }, [orders, filter]);

  const counts = useMemo(() => {
    const active = orders.filter((o) => o.status !== 'Completed' && o.status !== 'Rejected').length;
    const dueSoon = orders.filter((o) => {
      const u = getOrderUrgency(o);
      return u === 'due_soon' || u === 'today';
    }).length;
    const overdue = orders.filter((o) => getOrderUrgency(o) === 'overdue').length;
    return { active, dueSoon, overdue };
  }, [orders]);

  const handleStatusUpdate = async (order: Order, nextStatus: OrderStatus) => {
    setBusyId(order.id);
    try {
      const note = notesDraft[order.id] ?? order.kitchenNotes;
      await updateOrderByKitchen(order, nextStatus, note);
      onToast(`${order.orderNumber} updated to "${nextStatus}".`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
            Cake Plus Kitchen Board
          </p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#303030]">Preparation Queue</h1>
        </div>
        <button
          onClick={async () => {
            const n = await syncTwoDayDeliveryReminders(orders);
            onToast(n > 0 ? `Sent ${n} 2-day alert(s).` : 'All 2-day alerts already sent.');
          }}
          className="px-4 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] rounded-xl inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <BellRing className="w-3.5 h-3.5 text-[#E34F4D]" />
          Check 2-Day Alerts
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
          <p className="text-xs text-[#4A4A4A] mb-1">Active Queue</p>
          <p className="font-mono text-2xl font-semibold text-[#303030] tabular-nums">
            {counts.active}
          </p>
        </div>
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
          <p className="text-xs text-[#4A4A4A] mb-1">Due in 2 Days</p>
          <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
            {counts.dueSoon}
          </p>
        </div>
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
          <p className="text-xs text-[#4A4A4A] mb-1">Overdue</p>
          <p className="font-mono text-2xl font-semibold text-[#B91C1C] tabular-nums">
            {counts.overdue}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { id: 'active', label: 'Active Queue' },
            { id: 'due_soon', label: '2-Day Reminders' },
            { id: 'overdue', label: 'Overdue' },
            { id: 'completed', label: 'Ready / Completed' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setFilter(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer ${
              filter === t.id
                ? 'bg-[#E34F4D] text-white'
                : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {visibleOrders.length === 0 ? (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
          <ChefHat className="w-10 h-10 text-[#E34F4D] mx-auto mb-3 stroke-[1.5]" />
          <p className="font-display text-xl text-[#303030] mb-1">Queue is clear</p>
          <p className="text-sm text-[#4A4A4A]">No orders currently match this filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleOrders.map((order) => {
            const urgency = getOrderUrgency(order);
            const days = daysUntilDate(order.deliveryDate);
            const isLocked = order.status === 'Completed';
            return (
              <article
                key={order.id}
                className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#FFDBE2]">
                    <div>
                      <p className="text-xs">
                        <span className="font-mono font-semibold text-[#E34F4D]">
                          {order.orderNumber}
                        </span>{' '}
                        · {order.customerName}
                      </p>
                      <p className="text-xs text-[#4A4A4A] mt-0.5">
                        Assigned: {order.assignedStaffName || 'Kitchen Pool'} ·{' '}
                        <span className="capitalize">{order.fulfillmentType}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-semibold inline-flex items-center gap-1 ${
                          urgency === 'overdue'
                            ? 'text-[#B91C1C]'
                            : urgency === 'due_soon' || urgency === 'today'
                              ? 'text-[#B45309]'
                              : 'text-[#4A4A4A]'
                        }`}
                      >
                        {urgency === 'overdue' ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {days < 0
                          ? `${Math.abs(days)}d overdue`
                          : days === 0
                            ? 'Due today'
                            : `Due in ${days}d`}
                      </p>
                      <p className="font-mono text-[11px] text-[#4A4A4A]">
                        {formatShortDate(order.deliveryDate)} · {order.deliveryTime}
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-1 text-sm">
                    {order.items.map((item, idx) => (
                      <li key={`${item.productId}-${idx}`} className="text-[#303030]">
                        <span className="font-mono font-semibold">{item.quantity}×</span> {item.name}
                        {(item.cakeType || item.weight) && (
                          <span className="text-xs text-[#E34F4D] ml-1.5">
                            ({[item.cakeType, item.weight].filter(Boolean).join(', ')})
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>

                  {order.customCake && (() => {
                    const cc = order.customCake;
                    const refIds = cc.referenceImageIds?.length
                      ? cc.referenceImageIds
                      : cc.referenceImageId
                        ? [cc.referenceImageId]
                        : [];
                    return (
                      <div className="p-4 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold uppercase tracking-wider text-[11px] text-[#E34F4D]">
                            Custom Cake Spec
                          </span>
                          {cc.quoteStatus === 'pending_quote' ? (
                            <span className="text-[11px] font-semibold text-[#B45309]">
                              Awaiting Owner Quote
                            </span>
                          ) : cc.quoteStatus === 'confirmed' ? (
                            <span className="text-[11px] font-semibold text-[#2F5E4E]">
                              Owner Confirmed
                            </span>
                          ) : null}
                        </div>
                        {refIds.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {refIds.map((imgId, i) => (
                              <div
                                key={`${imgId}-${i}`}
                                className="aspect-square rounded-lg overflow-hidden bg-white border border-[#F4C4CF]"
                              >
                                <SafeImage
                                  imageId={imgId}
                                  alt={`Customer cake reference ${i + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-[#303030]">
                          <strong>{cc.cakeType || 'Custom'}</strong>
                          {cc.occasion ? ` · ${cc.occasion}` : ''}
                          {cc.shape ? ` · ${cc.shape}` : ''} · {cc.flavour} · {cc.size} ({cc.weight})
                        </p>
                        {(cc.frosting || cc.filling) && (
                          <p className="text-[#4A4A4A]">
                            {cc.frosting ? `Frosting: ${cc.frosting}` : ''}
                            {cc.frosting && cc.filling ? ' · ' : ''}
                            {cc.filling ? `Filling: ${cc.filling}` : ''}
                          </p>
                        )}
                        <p className="text-[#4A4A4A]">
                          Design: {cc.designStyle || 'See reference'} · Colours:{' '}
                          {cc.colorCombination || 'See reference'}
                        </p>
                        {cc.decorations && cc.decorations.length > 0 && (
                          <p className="text-[#303030]">
                            Decorations: <strong>{cc.decorations.join(', ')}</strong>
                          </p>
                        )}
                        {cc.messageOnCake && (
                          <p className="italic text-[#303030]">
                            Message: “{cc.messageOnCake}”
                          </p>
                        )}
                        {cc.dietaryNotes && (
                          <p className="text-[#B91C1C] font-semibold">
                            Dietary: {cc.dietaryNotes}
                          </p>
                        )}
                        {cc.additionalInstructions && (
                          <p className="text-[#4A4A4A]">
                            Notes: {cc.additionalInstructions}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  <input
                    type="text"
                    disabled={isLocked}
                    value={notesDraft[order.id] ?? order.kitchenNotes}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder="Kitchen preparation note..."
                    className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl bg-[#FFF7F8]"
                  />
                </div>

                <div className="pt-3 border-t border-[#FFDBE2] flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#E34F4D]">{order.status}</span>
                  {!isLocked && (
                    <select
                      disabled={busyId === order.id}
                      value={KITCHEN_STATUSES.includes(order.status) ? order.status : 'Order Received'}
                      onChange={(e) => handleStatusUpdate(order, e.target.value as OrderStatus)}
                      className="px-3 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl bg-white cursor-pointer"
                    >
                      {KITCHEN_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
