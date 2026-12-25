import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  History,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { daysUntilDate, formatShortDate, formatTimestamp, getOrderUrgency } from '../lib/dateUtils';
import {
  getOrderAssignmentMethod,
  getOrderBranchLabel,
} from '../lib/productionService';
import type { Order, ProductionAuditLog } from '../types/bakery';

type ProductionSection =
  | 'owner_assigned'
  | 'open_team'
  | 'staff_selected'
  | 'waiting_staff'
  | 'fully_staffed'
  | 'in_progress'
  | 'completed';

interface OwnerProductionPanelProps {
  orders: Order[];
  auditLogs: ProductionAuditLog[];
  onManageOrder: (order: Order) => void;
}

const SECTION_TABS: { id: ProductionSection; label: string }[] = [
  { id: 'waiting_staff', label: 'Orders Waiting for Staff' },
  { id: 'open_team', label: 'Open Team Orders' },
  { id: 'owner_assigned', label: 'Owner Assigned Orders' },
  { id: 'staff_selected', label: 'Staff-Selected Orders' },
  { id: 'fully_staffed', label: 'Fully Staffed Orders' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed Orders' },
];

export function OwnerProductionPanel({
  orders,
  auditLogs,
  onManageOrder,
}: OwnerProductionPanelProps) {
  const [section, setSection] = useState<ProductionSection>('waiting_staff');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [showAudit, setShowAudit] = useState(false);

  const nonRejected = useMemo(
    () => orders.filter((o) => o.status !== 'Rejected'),
    [orders]
  );

  const countForSection = (sec: ProductionSection): number => {
    return nonRejected.filter((o) => matchesSection(o, sec)).length;
  };

  function matchesSection(o: Order, sec: ProductionSection): boolean {
    const method = getOrderAssignmentMethod(o);
    const joined = (o.assignedMembers?.length ?? 0) || (o.assignedStaffId ? 1 : 0);
    const required = o.staffRequired || 1;
    const isDone = o.status === 'Completed';
    const isInProgress =
      o.status === 'Preparing' ||
      o.status === 'Preparation Started' ||
      o.status === 'In Progress' ||
      o.status === 'Preparation Completed' ||
      o.status === 'Ready for Pickup / Out for Delivery' ||
      o.status === 'Ready for Pickup / Delivery' ||
      o.status === 'Out for Delivery';

    switch (sec) {
      case 'owner_assigned':
        return method === 'owner_assigned' && !isDone;
      case 'open_team':
        return method === 'staff_self_selection' && Boolean(o.teamOpenForVolunteers) && !isDone;
      case 'staff_selected':
        return method === 'staff_self_selection' && !isDone;
      case 'waiting_staff':
        return !isDone && (joined === 0 || (Boolean(o.teamOpenForVolunteers) && joined < required));
      case 'fully_staffed':
        return !isDone && joined >= required && required > 0 && !o.teamOpenForVolunteers;
      case 'in_progress':
        return isInProgress;
      case 'completed':
        return isDone;
    }
  }

  const visibleOrders = useMemo(() => {
    return nonRejected.filter((o) => {
      if (!matchesSection(o, section)) return false;
      if (branchFilter === 'unassigned') return !o.branch;
      if (branchFilter !== 'all') return o.branch === branchFilter;
      return true;
    });
  }, [nonRejected, section, branchFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl text-[#303030]">
            Centralised Production Management
          </h2>
          <p className="text-xs text-[#4A4A4A]">
            Track Owner Assigned and Staff Self-Selected orders across Nallur, Pooluvapatti, and
            Sathya Colony.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] rounded-xl"
          >
            <option value="all">All Branches</option>
            <option value="Nallur">Nallur</option>
            <option value="Pooluvapatti">Pooluvapatti</option>
            <option value="Sathya Colony">Sathya Colony</option>
            <option value="unassigned">Branch Not Assigned</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAudit((p) => !p)}
            className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] rounded-xl inline-flex items-center gap-1.5 hover:border-[#E34F4D] cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-[#E34F4D]" />
            {showAudit ? 'Hide Audit Trail' : `Audit Trail (${auditLogs.length})`}
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {SECTION_TABS.map((t) => {
          const count = countForSection(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                section === t.id
                  ? 'bg-[#E34F4D] text-white'
                  : 'bg-white border border-[#F4C4CF] text-[#4A4A4A] hover:border-[#E34F4D]'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                  section === t.id ? 'bg-white/25 text-white' : 'bg-[#FFF0F3] text-[#E34F4D]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Audit Trail Drawer */}
      {showAudit && (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D]">
            Timestamped Production &amp; Staff Audit Trail (Read-Only)
          </p>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#6E6E6E]">No audit events recorded yet.</p>
          ) : (
            <div className="max-h-60 overflow-y-auto divide-y divide-[#FFDBE2] pr-1">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <p className="text-[#303030]">
                    <span className="font-semibold text-[#E34F4D]">
                      {log.actorName}
                    </span>{' '}
                    — {log.summary}
                  </p>
                  <span className="text-[10px] font-mono text-[#6E6E6E] shrink-0">
                    {formatTimestamp(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Orders Grid */}
      {visibleOrders.length === 0 ? (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center text-sm text-[#4A4A4A]">
          No orders in this production view right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleOrders.map((order) => {
            const method = getOrderAssignmentMethod(order);
            const branchLabel = getOrderBranchLabel(order);
            const members = order.assignedMembers || [];
            const joined = members.length || (order.assignedStaffId ? 1 : 0);
            const required = order.staffRequired || 1;
            const urgency = getOrderUrgency(order);
            const days = daysUntilDate(order.deliveryDate);
            const needsMore =
              order.status !== 'Completed' && (joined === 0 || (order.teamOpenForVolunteers && joined < required));
            const taskTotal = order.tasksCount ?? 0;
            const taskDone = order.tasksCompletedCount ?? 0;

            return (
              <div
                key={order.id}
                className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-3 flex flex-col justify-between shadow-xs"
              >
                <div className="space-y-3">
                  {/* Top row */}
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-[#FFDBE2]">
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
                          {method === 'staff_self_selection'
                            ? 'Staff Self-Selected'
                            : 'Owner Assigned'}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] text-[10px] font-semibold text-[#303030]">
                          <Building2 className="w-3 h-3 text-[#E34F4D]" />
                          {branchLabel}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#303030]">
                        {order.customCake
                          ? `Custom ${order.customCake.flavour} (${order.customCake.weight})`
                          : order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </p>
                    </div>

                    <div className="text-right text-[11px] shrink-0">
                      <p
                        className={`font-semibold inline-flex items-center gap-1 ${
                          urgency === 'overdue'
                            ? 'text-[#B91C1C]'
                            : urgency === 'today' || urgency === 'due_soon'
                              ? 'text-[#B45309]'
                              : 'text-[#303030]'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {days < 0
                          ? `${Math.abs(days)}d overdue`
                          : days === 0
                            ? 'Due today'
                            : `${days}d left`}
                      </p>
                      <p className="font-mono text-[#6E6E6E]">
                        {formatShortDate(order.prepDeadline || order.deliveryDate)} ·{' '}
                        {order.deliveryTime}
                      </p>
                    </div>
                  </div>

                  {/* Team Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#303030] inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#E34F4D]" />
                        Team: {joined} of {required}
                      </span>
                      {needsMore ? (
                        <span className="text-[11px] font-semibold text-[#B45309]">
                          Needs {Math.max(1, required - joined)} more
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#166534] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Staffed
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1">
                      {Array.from({ length: Math.max(1, required) }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-2 flex-1 rounded-full ${
                            idx < joined ? 'bg-[#39865B]' : 'bg-[#F4C4CF]/50'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-[#4A4A4A]">
                      <strong>Working:</strong>{' '}
                      {members.length > 0
                        ? members.map((m) => `${m.name} (${m.method === 'volunteer' ? 'Joined' : 'Assigned'})`).join(', ')
                        : order.assignedStaffName || 'Unassigned'}
                      {order.assignedByName ? ` · Assigned by ${order.assignedByName}` : ''}
                    </p>
                  </div>

                  {/* Task & QC & Help badges */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] font-semibold text-[#303030]">
                      {order.status}
                    </span>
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
                    {order.helpRequested?.active && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] font-semibold text-[#B91C1C]">
                        <AlertTriangle className="w-3 h-3" />
                        Help Requested
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-[#FFDBE2]">
                  <button
                    type="button"
                    onClick={() => onManageOrder(order)}
                    className="px-4 py-1.5 rounded-xl bg-[#303030] text-white text-xs font-semibold hover:bg-[#E34F4D] transition-colors cursor-pointer"
                  >
                    Manage Allocation &amp; Team
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
