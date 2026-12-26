import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  PackageCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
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
  computeAlertsReport,
  computeFulfillmentReports,
  computeOrderReports,
  computeSalesReports,
} from '../lib/broadcastService';
import { daysUntilDate, formatCurrency, formatShortDate } from '../lib/dateUtils';
import type { KitchenStaff, Order, UserProfile } from '../types/bakery';

type ReportSection = 'sales' | 'orders' | 'fulfillment' | 'alerts';

interface OwnerReportsPanelProps {
  orders: Order[];
  users: UserProfile[];
  staff: KitchenStaff[];
  ownerUid: string;
  onManageOrder: (order: Order) => void;
  onCheckTwoDayAlerts: () => Promise<void>;
}

export function OwnerReportsPanel({
  orders,
  users,
  staff,
  ownerUid,
  onManageOrder,
  onCheckTwoDayAlerts,
}: OwnerReportsPanelProps) {
  const [section, setSection] = useState<ReportSection>('sales');
  const [salesRange, setSalesRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [checkingAlerts, setCheckingAlerts] = useState(false);

  const sales = useMemo(() => computeSalesReports(orders), [orders]);
  const orderStats = useMemo(
    () => computeOrderReports(orders, users, staff, ownerUid),
    [orders, users, staff, ownerUid]
  );
  const fulfillment = useMemo(() => computeFulfillmentReports(orders), [orders]);
  const alerts = useMemo(() => computeAlertsReport(orders), [orders]);

  const activeSeries =
    salesRange === 'daily'
      ? sales.dailySeries
      : salesRange === 'weekly'
        ? sales.weeklySeries
        : sales.monthlySeries;

  const totalAlertsCount =
    alerts.dueWithinTwoDays.length +
    alerts.overduePrep.length +
    alerts.unassignedOrders.length +
    alerts.pendingCustomConfirmations.length;

  const handleRunAlertsCheck = async () => {
    setCheckingAlerts(true);
    try {
      await onCheckTwoDayAlerts();
    } finally {
      setCheckingAlerts(false);
    }
  };

  const tabs: { id: ReportSection; label: string; icon: typeof IndianRupee }[] = [
    { id: 'sales', label: 'Sales Reports', icon: IndianRupee },
    { id: 'orders', label: 'Order Reports', icon: ShoppingBag },
    { id: 'fulfillment', label: 'Fulfillment Reports', icon: Truck },
    {
      id: 'alerts',
      label: totalAlertsCount > 0 ? `Alerts & Deadlines (${totalAlertsCount})` : 'Alerts & Deadlines',
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => {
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

      {orders.length === 0 ? (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center">
          <p className="font-semibold text-sm text-[#303030] mb-1">No order records yet</p>
          <p className="text-xs text-[#6E6E6E]">
            Reports automatically populate from live orders and payment records in Firestore.
          </p>
        </div>
      ) : null}

      {section === 'sales' && orders.length > 0 && (
        <div className="space-y-6">
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl px-4 py-3 text-xs text-[#92400E]">
            <strong>Recognised Sales Policy:</strong> Only orders marked <strong>Paid</strong> and
            not Rejected/Cancelled are counted as recognised revenue. Unpaid COD / Pay-on-Pickup
            orders are shown separately below so revenue is never overstated.
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#6E6E6E] mb-1">Recognised Sales (Paid)</p>
              <p className="font-mono text-2xl font-semibold text-[#E34F4D] tabular-nums">
                {formatCurrency(sales.totalRecognisedSales)}
              </p>
              <p className="text-[11px] text-[#6E6E6E] mt-1">{sales.recognisedCount} paid order(s)</p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#6E6E6E] mb-1">Pending / Unpaid Value</p>
              <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
                {formatCurrency(sales.pendingUnpaidValue)}
              </p>
              <p className="text-[11px] text-[#6E6E6E] mt-1">{sales.unpaidCount} awaiting payment</p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#6E6E6E] mb-1">Cancelled / Rejected</p>
              <p className="font-mono text-2xl font-semibold text-[#4A4A4A] tabular-nums">
                {formatCurrency(sales.cancelledTotal)}
              </p>
              <p className="text-[11px] text-[#6E6E6E] mt-1">Excluded from revenue</p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#6E6E6E] mb-1">Refunded</p>
              <p className="font-mono text-2xl font-semibold text-[#4A4A4A] tabular-nums">
                {formatCurrency(sales.refundedTotal)}
              </p>
              <p className="text-[11px] text-[#6E6E6E] mt-1">Excluded from revenue</p>
            </div>
          </div>

          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="font-display text-xl text-[#303030]">Recognised Sales Trend (₹)</h3>
                <p className="text-xs text-[#6E6E6E]">Paid non-cancelled orders only.</p>
              </div>
              <div className="flex gap-1 p-1 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl">
                {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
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
                <BarChart data={activeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#FFDBE2" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4A4A4A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4A4A4A' }} />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Bar dataKey="sales" fill="#E34F4D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
              <h3 className="font-display text-lg text-[#303030] mb-4 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#E34F4D]" />
                Branch-wise Recognised Sales
              </h3>
              <div className="divide-y divide-[#FFDBE2]">
                {sales.byBranch.map((b) => (
                  <div key={b.branch} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-[#303030]">{b.branch}</p>
                      <p className="text-xs text-[#6E6E6E]">{b.orders} paid order(s)</p>
                    </div>
                    <span className="font-mono font-semibold text-[#E34F4D] tabular-nums">
                      {formatCurrency(b.sales)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
              <h3 className="font-display text-lg text-[#303030] mb-4 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#E34F4D]" />
                Payment Method Breakdown
              </h3>
              {sales.byPaymentMethod.length === 0 ? (
                <p className="text-xs text-[#6E6E6E] py-6 text-center">
                  No paid orders recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-[#FFDBE2]">
                  {sales.byPaymentMethod.map((pm) => (
                    <div key={pm.method} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-semibold text-[#303030]">{pm.method}</p>
                        <p className="text-xs text-[#6E6E6E]">{pm.count} paid order(s)</p>
                      </div>
                      <span className="font-mono font-semibold text-[#303030] tabular-nums">
                        {formatCurrency(pm.sales)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'orders' && orders.length > 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Orders', value: orderStats.total, tone: 'text-[#303030]' },
              { label: 'Pending', value: orderStats.pending, tone: 'text-[#B45309]' },
              { label: 'Confirmed', value: orderStats.confirmed, tone: 'text-[#1D4ED8]' },
              { label: 'Preparing', value: orderStats.preparing, tone: 'text-[#7C3AED]' },
              { label: 'Ready / Out', value: orderStats.ready, tone: 'text-[#0F766E]' },
              { label: 'Completed', value: orderStats.completed, tone: 'text-[#166534]' },
              { label: 'Cancelled / Rejected', value: orderStats.cancelled, tone: 'text-[#B91C1C]' },
              { label: 'Custom Cake Orders', value: orderStats.customCakeOrders, tone: 'text-[#E34F4D]' },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
                <p className="text-xs text-[#6E6E6E] mb-1">{item.label}</p>
                <p className={`font-mono text-2xl font-semibold tabular-nums ${item.tone}`}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
              <h3 className="font-display text-lg text-[#303030] mb-4">Orders by Branch</h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={orderStats.byBranch}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#FFDBE2" vertical={false} />
                    <XAxis dataKey="branch" tick={{ fontSize: 11, fill: '#4A4A4A' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#4A4A4A' }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#FD85B2" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 flex flex-col justify-center gap-4">
              <h3 className="font-display text-lg text-[#303030]">New vs Repeat Customer Orders</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-5">
                  <p className="text-xs text-[#6E6E6E]">First-Time Customers</p>
                  <p className="font-mono text-3xl font-semibold text-[#303030] mt-1 tabular-nums">
                    {orderStats.newCustomerOrders}
                  </p>
                  <p className="text-[11px] text-[#6E6E6E] mt-1">1 valid order</p>
                </div>
                <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-5">
                  <p className="text-xs text-[#166534]">Repeat Customers</p>
                  <p className="font-mono text-3xl font-semibold text-[#166534] mt-1 tabular-nums">
                    {orderStats.repeatCustomerOrders}
                  </p>
                  <p className="text-[11px] text-[#166534] mt-1">2+ valid orders</p>
                </div>
              </div>
              <p className="text-xs text-[#6E6E6E]">
                Calculated from non-rejected orders placed by genuine customer accounts.
              </p>
            </div>
          </div>
        </div>
      )}

      {section === 'fulfillment' && orders.length > 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {[
              { label: 'Awaiting Preparation', value: fulfillment.awaitingPrep, tone: 'text-[#B45309]' },
              { label: 'Being Prepared', value: fulfillment.beingPrepared, tone: 'text-[#7C3AED]' },
              { label: 'Preparation Completed', value: fulfillment.prepCompleted, tone: 'text-[#1D4ED8]' },
              { label: 'Ready for Pickup', value: fulfillment.readyForPickup, tone: 'text-[#0F766E]' },
              { label: 'Out for Delivery', value: fulfillment.outForDelivery, tone: 'text-[#E34F4D]' },
              { label: 'Completed', value: fulfillment.completed, tone: 'text-[#166534]' },
              { label: 'Delayed / Overdue', value: fulfillment.delayed, tone: 'text-[#B91C1C]' },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
                <p className="text-xs text-[#6E6E6E] mb-1">{item.label}</p>
                <p className={`font-mono text-2xl font-semibold tabular-nums ${item.tone}`}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 overflow-x-auto">
            <h3 className="font-display text-lg text-[#303030] mb-4 flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-[#E34F4D]" />
              Branch-wise Fulfillment Performance
            </h3>
            <table className="w-full text-sm text-left min-w-[520px]">
              <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Branch</th>
                  <th className="px-4 py-2.5 font-semibold">Total Active + Done</th>
                  <th className="px-4 py-2.5 font-semibold">Completed</th>
                  <th className="px-4 py-2.5 font-semibold">In Progress / Open</th>
                  <th className="px-4 py-2.5 font-semibold">Delayed</th>
                  <th className="px-4 py-2.5 font-semibold">Completion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFDBE2]">
                {fulfillment.byBranch.map((b) => {
                  const pct = b.total > 0 ? Math.round((b.completed / b.total) * 100) : 0;
                  return (
                    <tr key={b.branch}>
                      <td className="px-4 py-3 font-semibold text-[#303030]">{b.branch}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{b.total}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#166534]">{b.completed}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#4A4A4A]">{b.active}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#B91C1C]">{b.delayed}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {fulfillment.delayedOrders.length > 0 && (
            <div className="bg-white border border-[#FECACA] rounded-2xl p-6">
              <h3 className="font-display text-lg text-[#991B1B] mb-3">Delayed Orders</h3>
              <div className="divide-y divide-[#FEE2E2]">
                {fulfillment.delayedOrders.map((o) => (
                  <div key={o.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#303030]">
                        <span className="font-mono">{o.orderNumber}</span> · {o.customerName}
                      </p>
                      <p className="text-xs text-[#6E6E6E]">
                        Due {formatShortDate(o.deliveryDate)} ({Math.abs(daysUntilDate(o.deliveryDate))}d overdue) ·{' '}
                        {o.status} · {o.branch || 'Unassigned Branch'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onManageOrder(o)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg cursor-pointer self-start"
                    >
                      Manage Order
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'alerts' && orders.length > 0 && (
        <div className="space-y-6">
          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg text-[#303030]">
                Alerts &amp; Deadline Monitor
              </h3>
              <p className="text-xs text-[#6E6E6E]">
                Reuses Cake+&apos;s live 2-day delivery reminder logic to surface urgent actions without duplicate alerts.
              </p>
            </div>
            <button
              type="button"
              disabled={checkingAlerts}
              onClick={() => void handleRunAlertsCheck()}
              className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <BellRing className="w-3.5 h-3.5" />
              {checkingAlerts ? 'Checking...' : 'Run 2-Day Alert Sync'}
            </button>
          </div>

          {(
            [
              {
                title: 'Orders Due Within 2 Days',
                items: alerts.dueWithinTwoDays,
                empty: 'No orders due in the next 2 days.',
                tone: 'border-[#FDE68A]',
                badge: 'bg-[#FFFBEB] text-[#B45309]',
              },
              {
                title: 'Overdue Preparation / Delivery',
                items: alerts.overduePrep,
                empty: 'No overdue orders right now.',
                tone: 'border-[#FECACA]',
                badge: 'bg-[#FEF2F2] text-[#B91C1C]',
              },
              {
                title: 'Missing Preparation Updates (Due ≤ 1 Day)',
                items: alerts.missingPrepUpdates,
                empty: 'All near-term orders have preparation updates.',
                tone: 'border-[#F4C4CF]',
                badge: 'bg-[#FFF7F8] text-[#E34F4D]',
              },
              {
                title: 'Unassigned Active Orders',
                items: alerts.unassignedOrders,
                empty: 'All active orders have assigned kitchen staff.',
                tone: 'border-[#F4C4CF]',
                badge: 'bg-[#FFF7F8] text-[#4A4A4A]',
              },
              {
                title: 'Pending Custom Cake Confirmations',
                items: alerts.pendingCustomConfirmations,
                empty: 'No custom cakes awaiting price confirmation.',
                tone: 'border-[#F4C4CF]',
                badge: 'bg-[#FFF0F3] text-[#E34F4D]',
              },
            ] as const
          ).map((group) => (
            <div key={group.title} className={`bg-white border ${group.tone} rounded-2xl p-5`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h4 className="font-semibold text-sm text-[#303030] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#E34F4D]" />
                  {group.title}
                </h4>
                <span className={`px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded-full ${group.badge}`}>
                  {group.items.length}
                </span>
              </div>
              {group.items.length === 0 ? (
                <p className="text-xs text-[#6E6E6E] flex items-center gap-1.5 py-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534]" />
                  {group.empty}
                </p>
              ) : (
                <div className="divide-y divide-[#FFDBE2]">
                  {group.items.map((o) => {
                    const days = daysUntilDate(o.deliveryDate);
                    return (
                      <div key={o.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-[#303030]">
                            <span className="font-mono">{o.orderNumber}</span> · {o.customerName}
                          </p>
                          <p className="text-[11px] text-[#6E6E6E]">
                            Due {formatShortDate(o.deliveryDate)} (
                            {days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Today' : `In ${days}d`}) ·{' '}
                            {o.status} · Staff: {o.assignedStaffName || (o.assignedMembers?.length ? `${o.assignedMembers.length} assigned` : 'Unassigned')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onManageOrder(o)}
                          className="px-3 py-1.5 text-[11px] font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg hover:border-[#E34F4D] cursor-pointer self-start"
                        >
                          Manage Order
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
