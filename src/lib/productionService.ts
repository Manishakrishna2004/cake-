import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import { auth, db, handleFirestoreError, OperationType, OWNER_INBOX_UID } from './firebase';
import {
  isKitchenRole,
  type AuditLogType,
  type BakeryBranch,
  type EmployeeHistoryRecord,
  type EmployeeOrderSummary,
  type KitchenStaff,
  type Order,
  type OrderComment,
  type OrderStatus,
  type OrderTask,
  type OrderTeamMember,
  type ProductionAuditLog,
  type TaskPhase,
  type TaskStatus,
  type UserProfile,
} from '../types/bakery';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function makeEmployeeId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `emp_${Date.now().toString(36)}_${rand}`;
}

export function getOrderAssignmentMethod(order: Order): 'owner_assigned' | 'staff_self_selection' {
  return order.assignmentMethod === 'staff_self_selection'
    ? 'staff_self_selection'
    : 'owner_assigned';
}

export function getOrderBranchLabel(order: Order): string {
  return order.branch && order.branch.trim() ? order.branch : 'Branch Not Assigned';
}

export function getAssignedUidsForOrder(order: Order): string[] {
  const set = new Set<string>();
  if (Array.isArray(order.assignedStaffUids)) {
    order.assignedStaffUids.forEach((uid) => {
      if (uid) set.add(uid);
    });
  }
  if (order.assignedStaffUid) {
    set.add(order.assignedStaffUid);
  }
  return Array.from(set);
}

export function isOrderActiveForProduction(order: Order): boolean {
  return order.status !== 'Completed' && order.status !== 'Rejected';
}

export function orderBelongsToEmployeeTenure(order: Order, userProfile: UserProfile): boolean {
  const uid = userProfile.uid;
  const currentEmpId = userProfile.currentEmployeeId;

  if (Array.isArray(order.assignedMembers) && order.assignedMembers.length > 0) {
    return order.assignedMembers.some(
      (m) => m.uid === uid && (!currentEmpId || m.employeeId === currentEmpId)
    );
  }

  // Legacy order with no assignedMembers array
  if (order.assignedStaffUid !== uid) return false;
  if (userProfile.joinedAt && order.assignedAt) {
    return order.assignedAt.toMillis() >= userProfile.joinedAt.toMillis() - 60_000;
  }
  // If user has been through a replacement (has joinedAt) and order has no assignedAt, exclude old completed legacy orders
  if (userProfile.joinedAt && !isOrderActiveForProduction(order)) {
    return false;
  }
  return true;
}

export function getStaffActiveWorkload(member: KitchenStaff, orders: Order[]): number {
  const uid = member.linkedUid;
  const empId = member.currentEmployeeId;
  return orders.filter((o) => {
    if (!isOrderActiveForProduction(o)) return false;
    if (Array.isArray(o.assignedMembers) && o.assignedMembers.length > 0) {
      return o.assignedMembers.some(
        (m) =>
          (m.staffSlotId === member.id || (uid && m.uid === uid)) &&
          (!empId || m.employeeId === empId)
      );
    }
    return o.assignedStaffId === member.id || (Boolean(uid) && o.assignedStaffUid === uid);
  }).length;
}

export async function writeProductionAuditLog(entry: {
  type: AuditLogType;
  orderId?: string;
  orderNumber?: string;
  branch?: BakeryBranch | '';
  staffSlotId?: string;
  actorUid: string;
  actorEmployeeId?: string;
  actorName: string;
  actorRole: UserProfile['role'];
  targetUid?: string;
  targetEmployeeId?: string;
  targetName?: string;
  summary: string;
}): Promise<void> {
  const id = makeSafeId('audit');
  await setDoc(doc(db, 'productionAuditLogs', id), {
    type: entry.type,
    orderId: entry.orderId ?? '',
    orderNumber: entry.orderNumber ?? '',
    branch: entry.branch ?? '',
    staffSlotId: entry.staffSlotId ?? '',
    actorUid: entry.actorUid,
    actorEmployeeId: entry.actorEmployeeId ?? '',
    actorName: entry.actorName.slice(0, 100),
    actorRole: entry.actorRole,
    targetUid: entry.targetUid ?? '',
    targetEmployeeId: entry.targetEmployeeId ?? '',
    targetName: (entry.targetName ?? '').slice(0, 100),
    summary: entry.summary.slice(0, 400),
    createdAt: serverTimestamp(),
  });
}

export async function assignOrderToMultipleStaff(params: {
  order: Order;
  ownerProfile: UserProfile;
  branch: BakeryBranch | '';
  selectedStaff: KitchenStaff[];
  prepDeadline: string;
  kitchenNotes: string;
  status: OrderStatus;
  paymentStatus?: Order['paymentStatus'];
  roleNotes?: Record<string, string>;
  customCake?: Order['customCake'];
  subtotal?: number;
  total?: number;
  users?: UserProfile[];
}): Promise<void> {
  const {
    order,
    ownerProfile,
    branch,
    selectedStaff,
    prepDeadline,
    kitchenNotes,
    status,
    paymentStatus,
    roleNotes = {},
    customCake,
    subtotal,
    total,
    users = [],
  } = params;

  const nowMs = Date.now();
  const members: OrderTeamMember[] = selectedStaff.map((s) => {
    const resolvedUid =
      s.linkedUid ||
      users.find(
        (u) => isKitchenRole(u.role) && u.email.toLowerCase() === s.email.toLowerCase()
      )?.uid ||
      '';
    return {
      staffSlotId: s.id,
      uid: resolvedUid,
      employeeId: s.currentEmployeeId || s.id,
      name: s.name,
      branch: s.branch || branch || '',
      method: 'owner_assigned',
      joinedAtMs: nowMs,
      roleNote: (roleNotes[s.id] || '').trim().slice(0, 120),
    };
  });

  const uids = Array.from(new Set(members.map((m) => m.uid).filter(Boolean)));
  const namesSummary = selectedStaff.map((s) => s.name).join(', ').slice(0, 100);
  const lead = selectedStaff[0];
  const leadUid = members[0]?.uid || '';

  const updateData: Record<string, unknown> = {
    status,
    branch,
    assignmentMethod: 'owner_assigned',
    assignedByUid: ownerProfile.uid,
    assignedByName: ownerProfile.name.slice(0, 100),
    assignedAt: serverTimestamp(),
    staffRequired: Math.max(1, selectedStaff.length || 1),
    teamOpenForVolunteers: false,
    assignedStaffId: lead?.id || '',
    assignedStaffUid: leadUid,
    assignedStaffName: namesSummary,
    assignedStaffUids: uids,
    assignedMembers: members,
    prepDeadline: prepDeadline || order.prepDeadline,
    kitchenNotes: kitchenNotes.slice(0, 600),
    updatedAt: serverTimestamp(),
  };

  if (paymentStatus !== undefined) updateData.paymentStatus = paymentStatus;
  if (customCake !== undefined) updateData.customCake = customCake;
  if (subtotal !== undefined) updateData.subtotal = Number(subtotal);
  if (total !== undefined) updateData.total = Number(total);

  try {
    await updateDoc(doc(db, 'orders', order.id), updateData);

    // Notify every newly assigned staff member
    const prevUids = new Set(getAssignedUidsForOrder(order));
    for (const m of members) {
      if (m.uid && !prevUids.has(m.uid)) {
        const key = `assign_${order.id}_${m.uid}_${nowMs}`;
        await setDoc(doc(db, 'notifications', key), {
          recipientUid: m.uid,
          recipientRole: 'kitchen',
          type: 'order_status',
          title: `Assigned: ${order.orderNumber}${branch ? ` (${branch})` : ''}`.slice(0, 160),
          message: `${ownerProfile.name} assigned you to ${order.orderNumber}. Prep deadline: ${prepDeadline || order.prepDeadline} (${order.deliveryTime}).`.slice(0, 500),
          orderId: order.id,
          orderNumber: order.orderNumber,
          isRead: false,
          dedupeKey: key,
          createdAt: serverTimestamp(),
        });
      }
    }

    await writeProductionAuditLog({
      type: 'owner_assigned',
      orderId: order.id,
      orderNumber: order.orderNumber,
      branch,
      actorUid: ownerProfile.uid,
      actorName: ownerProfile.name,
      actorRole: 'owner',
      summary:
        selectedStaff.length > 0
          ? `Assigned ${selectedStaff.map((s) => s.name).join(', ')} to ${order.orderNumber}${branch ? ` (${branch})` : ''}.`
          : `Updated ${order.orderNumber} (${branch || 'Branch Not Assigned'}) as unassigned Owner Assigned.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function publishOrderForVolunteers(params: {
  order: Order;
  ownerProfile: UserProfile;
  branch: BakeryBranch;
  staffRequired: number;
  prepDeadline: string;
  kitchenNotes: string;
  branchStaff: KitchenStaff[];
  keepExistingMembers?: boolean;
  status?: OrderStatus;
}): Promise<void> {
  const {
    order,
    ownerProfile,
    branch,
    staffRequired,
    prepDeadline,
    kitchenNotes,
    branchStaff,
    keepExistingMembers = false,
    status,
  } = params;

  const existingMembers = keepExistingMembers ? order.assignedMembers || [] : [];
  const existingUids = keepExistingMembers
    ? Array.from(new Set(existingMembers.map((m) => m.uid).filter(Boolean)))
    : [];
  const clampedRequired = Math.max(1, Math.min(15, Math.floor(staffRequired)));
  const isOpen = existingUids.length < clampedRequired;

  try {
    await updateDoc(doc(db, 'orders', order.id), {
      branch,
      assignmentMethod: 'staff_self_selection',
      assignedByUid: ownerProfile.uid,
      assignedByName: ownerProfile.name.slice(0, 100),
      assignedAt: serverTimestamp(),
      staffRequired: clampedRequired,
      teamOpenForVolunteers: isOpen,
      assignedStaffUids: existingUids,
      assignedMembers: existingMembers,
      assignedStaffId: existingMembers[0]?.staffSlotId || '',
      assignedStaffUid: existingUids[0] || '',
      assignedStaffName: existingMembers.map((m) => m.name).join(', ').slice(0, 100),
      prepDeadline: prepDeadline || order.prepDeadline,
      kitchenNotes: kitchenNotes.slice(0, 600),
      status: status || (order.status === 'Order Received' ? 'Order Confirmed' : order.status),
      updatedAt: serverTimestamp(),
    });

    // Notify active staff in the selected branch
    const eligibleStaff = branchStaff.filter(
      (s) =>
        s.branch === branch &&
        s.employmentStatus !== 'Inactive' &&
        s.status === 'active' &&
        s.linkedUid &&
        !existingUids.includes(s.linkedUid)
    );
    const stamp = Date.now().toString(36);
    for (const member of eligibleStaff) {
      if (!member.linkedUid) continue;
      const key = `team_open_${order.id}_${member.linkedUid}_${stamp}`;
      await setDoc(doc(db, 'notifications', key), {
        recipientUid: member.linkedUid,
        recipientRole: 'kitchen',
        type: 'team_open',
        title: `Open Team Order: ${order.orderNumber} (${branch})`.slice(0, 160),
        message: `${clampedRequired} staff needed. Due ${prepDeadline || order.prepDeadline} (${order.deliveryTime}). Open Kitchen Dashboard to volunteer.`.slice(0, 500),
        orderId: order.id,
        orderNumber: order.orderNumber,
        isRead: false,
        dedupeKey: key,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }

    await writeProductionAuditLog({
      type: keepExistingMembers ? 'team_reopened' : 'opened_for_volunteers',
      orderId: order.id,
      orderNumber: order.orderNumber,
      branch,
      actorUid: ownerProfile.uid,
      actorName: ownerProfile.name,
      actorRole: 'owner',
      summary: `${keepExistingMembers ? 'Reopened' : 'Published'} ${order.orderNumber} for ${branch} branch staff self-selection (${existingUids.length}/${clampedRequired} joined).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function volunteerForOrder(params: {
  orderId: string;
  staffProfile: UserProfile;
  staffSlot: KitchenStaff | null;
  activeWorkloadCount: number;
}): Promise<{ filled: boolean; joinedCount: number; required: number }> {
  const { orderId, staffProfile, staffSlot, activeWorkloadCount } = params;

  if (staffProfile.employmentStatus === 'Inactive' || staffProfile.employmentStatus === 'Leaving') {
    throw new Error('Your current availability status does not allow joining new team orders.');
  }
  if (staffSlot && staffSlot.status === 'off_duty') {
    throw new Error('You are currently marked Off Duty and cannot volunteer for new orders.');
  }
  const maxCap = staffSlot?.maxActiveOrders ?? 5;
  if (activeWorkloadCount >= maxCap) {
    throw new Error(`You are already at your active capacity (${activeWorkloadCount}/${maxCap} orders).`);
  }
  if (!staffProfile.branch) {
    throw new Error('No branch is assigned to your staff account. Contact Cake+ Admin.');
  }

  const orderRef = doc(db, 'orders', orderId);
  let orderNumber = '';
  let orderBranch: BakeryBranch | '' = '';
  let filled = false;
  let joinedCount = 0;
  let required = 1;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('This order no longer exists.');
      }
      const data = snap.data() as Order;
      orderNumber = data.orderNumber;
      orderBranch = data.branch || '';
      required = data.staffRequired || 1;

      if (data.assignmentMethod !== 'staff_self_selection' || !data.teamOpenForVolunteers) {
        throw new Error('This order is no longer open for volunteering.');
      }
      if (data.branch !== staffProfile.branch) {
        throw new Error(`Only ${data.branch || 'matching branch'} staff can volunteer for this order.`);
      }
      const currentUids = Array.isArray(data.assignedStaffUids) ? [...data.assignedStaffUids] : [];
      if (currentUids.includes(staffProfile.uid)) {
        throw new Error('You have already joined this order.');
      }
      if (currentUids.length >= required) {
        throw new Error('The required team size has already been reached.');
      }

      const currentMembers = Array.isArray(data.assignedMembers) ? [...data.assignedMembers] : [];
      const newMember: OrderTeamMember = {
        staffSlotId: staffSlot?.id || staffProfile.staffSlotId || '',
        uid: staffProfile.uid,
        employeeId: staffProfile.currentEmployeeId || staffProfile.uid,
        name: staffProfile.name,
        branch: staffProfile.branch || '',
        method: 'volunteer',
        joinedAtMs: Date.now(),
      };

      const nextUids = [...currentUids, staffProfile.uid];
      const nextMembers = [...currentMembers, newMember];
      joinedCount = nextUids.length;
      filled = joinedCount >= required;

      const patch: Record<string, unknown> = {
        assignedStaffUids: nextUids,
        assignedMembers: nextMembers,
        teamOpenForVolunteers: !filled,
        updatedAt: serverTimestamp(),
      };
      if (filled) {
        patch.teamClosedAtMs = Date.now();
      }
      tx.update(orderRef, patch);
    });

    await writeProductionAuditLog({
      type: 'staff_volunteered',
      orderId,
      orderNumber,
      branch: orderBranch,
      staffSlotId: staffSlot?.id || staffProfile.staffSlotId || '',
      actorUid: staffProfile.uid,
      actorEmployeeId: staffProfile.currentEmployeeId || staffProfile.uid,
      actorName: staffProfile.name,
      actorRole: 'kitchen',
      summary: `${staffProfile.name} volunteered for ${orderNumber} (${joinedCount}/${required} joined).`,
    });

    if (filled) {
      const key = `team_filled_${orderId}_${Date.now().toString(36)}`;
      await setDoc(doc(db, 'notifications', key), {
        recipientUid: OWNER_INBOX_UID,
        recipientRole: 'owner',
        type: 'team_filled',
        title: `Team Filled: ${orderNumber} (${orderBranch})`.slice(0, 160),
        message: `All ${required} staff positions have been filled for ${orderNumber}. ${staffProfile.name} joined last.`.slice(0, 500),
        orderId,
        orderNumber,
        isRead: false,
        dedupeKey: key,
        createdAt: serverTimestamp(),
      });

      await writeProductionAuditLog({
        type: 'team_filled',
        orderId,
        orderNumber,
        branch: orderBranch,
        actorUid: staffProfile.uid,
        actorEmployeeId: staffProfile.currentEmployeeId || staffProfile.uid,
        actorName: staffProfile.name,
        actorRole: 'kitchen',
        summary: `Team filled (${joinedCount}/${required}) for ${orderNumber}. Volunteer selection closed automatically.`,
      });
    }

    return { filled, joinedCount, required };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function syncOrderTaskCounts(orderId: string): Promise<{ total: number; completed: number }> {
  const snap = await getDocs(collection(db, 'orders', orderId, 'tasks'));
  const total = snap.size;
  const completed = snap.docs.filter((d) => (d.data() as OrderTask).status === 'completed').length;
  await updateDoc(doc(db, 'orders', orderId), {
    tasksCount: total,
    tasksCompletedCount: completed,
    updatedAt: serverTimestamp(),
  });
  return { total, completed };
}

export async function createOrderTask(params: {
  order: Order;
  actor: UserProfile;
  title: string;
  phase: TaskPhase;
  assignedToUid: string;
  assignedToEmployeeId: string;
  assignedToName: string;
  notes?: string;
}): Promise<string> {
  const { order, actor, title, phase, assignedToUid, assignedToEmployeeId, assignedToName, notes } =
    params;
  const taskId = makeSafeId('task');
  await setDoc(doc(db, 'orders', order.id, 'tasks', taskId), {
    orderId: order.id,
    title: title.trim().slice(0, 160),
    phase,
    status: 'pending' as TaskStatus,
    assignedToUid,
    assignedToEmployeeId,
    assignedToName: assignedToName.slice(0, 100),
    notes: (notes || '').trim().slice(0, 400),
    delayReason: '',
    createdByUid: actor.uid,
    createdByEmployeeId: actor.currentEmployeeId || actor.uid,
    createdByName: actor.name.slice(0, 100),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await syncOrderTaskCounts(order.id);
  await writeProductionAuditLog({
    type: 'task_created',
    orderId: order.id,
    orderNumber: order.orderNumber,
    branch: order.branch || '',
    actorUid: actor.uid,
    actorEmployeeId: actor.currentEmployeeId || actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    targetUid: assignedToUid,
    targetEmployeeId: assignedToEmployeeId,
    targetName: assignedToName,
    summary: `Added task "${title.trim()}" (${phase}) assigned to ${assignedToName || 'Unassigned'} on ${order.orderNumber}.`,
  });
  return taskId;
}

export async function updateOrderTask(params: {
  order: Order;
  task: OrderTask;
  actor: UserProfile;
  status?: TaskStatus;
  notes?: string;
  delayReason?: string;
  assignedToUid?: string;
  assignedToEmployeeId?: string;
  assignedToName?: string;
}): Promise<void> {
  const {
    order,
    task,
    actor,
    status,
    notes,
    delayReason,
    assignedToUid,
    assignedToEmployeeId,
    assignedToName,
  } = params;

  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (status !== undefined) {
    patch.status = status;
    if (status === 'in_progress' && !task.startedAtMs) {
      patch.startedAtMs = Date.now();
    }
    if (status === 'completed') {
      if (!task.startedAtMs) patch.startedAtMs = Date.now();
      patch.completedAtMs = Date.now();
    }
  }
  if (notes !== undefined) patch.notes = notes.trim().slice(0, 400);
  if (delayReason !== undefined) patch.delayReason = delayReason.trim().slice(0, 240);
  if (assignedToUid !== undefined) patch.assignedToUid = assignedToUid;
  if (assignedToEmployeeId !== undefined) patch.assignedToEmployeeId = assignedToEmployeeId;
  if (assignedToName !== undefined) patch.assignedToName = assignedToName.slice(0, 100);

  await updateDoc(doc(db, 'orders', order.id, 'tasks', task.id), patch);
  if (status !== undefined) {
    await syncOrderTaskCounts(order.id);
  }
  await writeProductionAuditLog({
    type: 'task_updated',
    orderId: order.id,
    orderNumber: order.orderNumber,
    branch: order.branch || '',
    actorUid: actor.uid,
    actorEmployeeId: actor.currentEmployeeId || actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Updated task "${task.title}" on ${order.orderNumber}${status ? ` → ${status.replace('_', ' ')}` : ''}.`,
  });
}

export async function deleteOrderTask(orderId: string, taskId: string): Promise<void> {
  await deleteDoc(doc(db, 'orders', orderId, 'tasks', taskId));
  await syncOrderTaskCounts(orderId);
}

export async function postOrderComment(params: {
  order: Order;
  actor: UserProfile;
  message: string;
}): Promise<void> {
  const { order, actor, message } = params;
  const trimmed = message.trim();
  if (!trimmed) return;
  const id = makeSafeId('msg');
  await setDoc(doc(db, 'orders', order.id, 'comments', id), {
    orderId: order.id,
    authorUid: actor.uid,
    authorEmployeeId: actor.currentEmployeeId || actor.uid,
    authorName: actor.name.slice(0, 100),
    authorRole: actor.role,
    branch: actor.branch || '',
    message: trimmed.slice(0, 600),
    createdAt: serverTimestamp(),
  });
}

export async function setOrderFinalQualityCheck(params: {
  order: Order;
  actor: UserProfile;
  passed: boolean;
  note?: string;
}): Promise<void> {
  const { order, actor, passed, note } = params;
  await updateDoc(doc(db, 'orders', order.id), {
    finalQualityCheck: {
      passed,
      checkedByUid: actor.uid,
      checkedByEmployeeId: actor.currentEmployeeId || actor.uid,
      checkedByName: actor.name.slice(0, 100),
      checkedAtMs: Date.now(),
      note: (note || '').trim().slice(0, 240),
    },
    updatedAt: serverTimestamp(),
  });
  await writeProductionAuditLog({
    type: 'quality_check',
    orderId: order.id,
    orderNumber: order.orderNumber,
    branch: order.branch || '',
    actorUid: actor.uid,
    actorEmployeeId: actor.currentEmployeeId || actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `${actor.name} marked final quality check as ${passed ? 'PASSED' : 'PENDING'} on ${order.orderNumber}.`,
  });
}

export async function requestOrderHelp(params: {
  order: Order;
  actor: UserProfile;
  reason: string;
}): Promise<void> {
  const { order, actor, reason } = params;
  await updateDoc(doc(db, 'orders', order.id), {
    helpRequested: {
      active: true,
      reason: reason.trim().slice(0, 240),
      requestedByUid: actor.uid,
      requestedByEmployeeId: actor.currentEmployeeId || actor.uid,
      requestedByName: actor.name.slice(0, 100),
      requestedAtMs: Date.now(),
    },
    updatedAt: serverTimestamp(),
  });
  const key = `help_${order.id}_${Date.now().toString(36)}`;
  await setDoc(doc(db, 'notifications', key), {
    recipientUid: OWNER_INBOX_UID,
    recipientRole: 'owner',
    type: 'help_requested',
    title: `Help Requested: ${order.orderNumber}`.slice(0, 160),
    message: `${actor.name} requested extra help on ${order.orderNumber}: ${reason.trim()}`.slice(0, 500),
    orderId: order.id,
    orderNumber: order.orderNumber,
    isRead: false,
    dedupeKey: key,
    createdAt: serverTimestamp(),
  });
  await writeProductionAuditLog({
    type: 'help_requested',
    orderId: order.id,
    orderNumber: order.orderNumber,
    branch: order.branch || '',
    actorUid: actor.uid,
    actorEmployeeId: actor.currentEmployeeId || actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `${actor.name} requested additional help on ${order.orderNumber}: ${reason.trim()}`,
  });
}

export async function resolveOrderHelpRequest(order: Order, owner: UserProfile): Promise<void> {
  await updateDoc(doc(db, 'orders', order.id), {
    helpRequested: {
      active: false,
      reason: '',
      requestedByName: owner.name.slice(0, 100),
      requestedAtMs: Date.now(),
    },
    updatedAt: serverTimestamp(),
  });
}

export interface ReplacementPreviewData {
  ordersWorked: EmployeeOrderSummary[];
  pendingOrders: Order[];
  totalOrdersWorked: number;
  completedTasksCount: number;
  pendingTasksCount: number;
}

export async function collectEmployeeWorkHistory(
  slot: KitchenStaff,
  allOrders: Order[]
): Promise<ReplacementPreviewData> {
  const empId = slot.currentEmployeeId || '';
  const uid = slot.linkedUid || '';

  const matchingOrders = allOrders.filter((o) => {
    if (Array.isArray(o.assignedMembers) && o.assignedMembers.length > 0) {
      return o.assignedMembers.some(
        (m) =>
          (empId && m.employeeId === empId) ||
          (!empId && (m.staffSlotId === slot.id || (uid && m.uid === uid)))
      );
    }
    return o.assignedStaffId === slot.id || (Boolean(uid) && o.assignedStaffUid === uid);
  });

  const ordersWorked: EmployeeOrderSummary[] = [];
  const pendingOrders: Order[] = [];
  let completedTasksCount = 0;
  let pendingTasksCount = 0;

  for (const order of matchingOrders) {
    if (isOrderActiveForProduction(order)) {
      pendingOrders.push(order);
    }

    const tasksSnap = await getDocs(collection(db, 'orders', order.id, 'tasks')).catch(() => null);
    const allTasks = tasksSnap
      ? tasksSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderTask, 'id'>) }))
      : [];
    const empTasks = allTasks.filter((t) =>
      empId
        ? t.assignedToEmployeeId === empId
        : Boolean(uid) && t.assignedToUid === uid
    );

    const assignedCount = empTasks.length;
    const completedCount = empTasks.filter((t) => t.status === 'completed').length;
    const pendCount = empTasks.filter((t) => t.status !== 'completed').length;
    completedTasksCount += completedCount;
    pendingTasksCount += pendCount;

    const starts = empTasks.map((t) => t.startedAtMs || 0).filter((v) => v > 0);
    const ends = empTasks.map((t) => t.completedAtMs || 0).filter((v) => v > 0);
    const delays = empTasks
      .map((t) => t.delayReason?.trim() || '')
      .filter(Boolean);

    const memberEntry = order.assignedMembers?.find(
      (m) => (empId && m.employeeId === empId) || m.staffSlotId === slot.id || (uid && m.uid === uid)
    );

    ordersWorked.push({
      orderId: order.id,
      orderNumber: order.orderNumber,
      branch: order.branch || slot.branch || '',
      roleNote: memberEntry?.roleNote || memberEntry?.method || 'Assigned',
      orderStatus: order.status,
      tasksAssigned: assignedCount,
      tasksCompleted: completedCount,
      taskTitles: empTasks.map((t) => `${t.title} [${t.status}]`).slice(0, 20),
      prepNotes: order.kitchenNotes || '',
      delays,
      startedAtMs: starts.length > 0 ? Math.min(...starts) : undefined,
      completedAtMs: ends.length > 0 ? Math.max(...ends) : undefined,
    });
  }

  return {
    ordersWorked,
    pendingOrders,
    totalOrdersWorked: ordersWorked.length,
    completedTasksCount,
    pendingTasksCount,
  };
}

export async function sendStaffPasswordResetEmail(
  email: string
): Promise<{ sent: boolean; serverTimeSec?: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as Cake+ Admin first.');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/staff/send-password-reset', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    sent?: boolean;
    serverTimeSec?: number;
    error?: string;
  };
  if (!resp.ok || !data.sent) {
    throw new Error(data.error || 'Could not send password reset email.');
  }
  return { sent: true, serverTimeSec: data.serverTimeSec };
}

export async function replaceStaffMemberWorkflow(params: {
  slot: KitchenStaff;
  preview: ReplacementPreviewData;
  ownerProfile: UserProfile;
  replacementReason: string;
  newEmployeeName: string;
  newEmployeeEmail?: string;
  newInitialPassword?: string;
  newBranch: BakeryBranch;
  newSkills: string[];
  newExperienceYears: number;
  newTierCakeExperience: boolean;
  newShift: string;
  newPhone: string;
  newMaxActiveOrders: number;
  sendResetEmail: boolean;
}): Promise<{
  archivedHistoryId: string;
  newEmployeeId: string;
  sessionValidAfter: number;
  resetEmailSent: boolean;
  verificationSent?: boolean;
  createdNewStaffId?: string;
  resetWarning?: string;
}> {
  const {
    slot,
    preview,
    ownerProfile,
    replacementReason,
    newEmployeeName,
    newEmployeeEmail,
    newInitialPassword,
    newBranch,
    newSkills,
    newExperienceYears,
    newTierCakeExperience,
    newShift,
    newPhone,
    newMaxActiveOrders,
    sendResetEmail,
  } = params;

  if (preview.pendingOrders.length > 0) {
    throw new Error(
      `Reassign ${preview.pendingOrders.length} pending order(s) before replacing ${slot.name}.`
    );
  }

  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as Cake+ Admin first.');
  const idToken = await user.getIdToken();

  const oldEmail = (slot.email || slot.slotEmail || '').trim().toLowerCase();
  const normalizedNewEmail = (newEmployeeEmail || '').trim().toLowerCase();
  const useNewPersonalEmail = Boolean(normalizedNewEmail) && normalizedNewEmail !== oldEmail;

  const oldEmployeeId = slot.currentEmployeeId || makeSafeId(`emp_prev_${slot.id.slice(0, 8)}`);
  const newEmployeeId = makeEmployeeId();
  const nowMs = Date.now();

  const baseHistoryDoc: Record<string, unknown> = {
    employmentId: oldEmployeeId,
    slotId: slot.id,
    email: oldEmail,
    ...(slot.slotEmail ? { slotEmail: slot.slotEmail.toLowerCase() } : { slotEmail: oldEmail }),
    linkedUid: slot.linkedUid || '',
    employeeName: slot.name,
    branch: slot.branch || '',
    skills: slot.skills || [],
    experienceYears: slot.experienceYears ?? 0,
    tierCakeExperience: Boolean(slot.tierCakeExperience),
    phone: slot.phone || '',
    shift: slot.shift,
    joinedAtMs: slot.joinedAt?.toMillis?.() ?? slot.createdAt?.toMillis?.() ?? nowMs,
    leftAtMs: nowMs,
    replacedByOwnerUid: ownerProfile.uid,
    replacedByOwnerName: ownerProfile.name.slice(0, 100),
    replacementReason: replacementReason.trim().slice(0, 300) || 'Employee left bakery',
    successorEmployeeId: newEmployeeId,
    successorName: newEmployeeName.trim().slice(0, 100),
    historyBackupConfirmed: true,
    totalOrdersWorked: preview.totalOrdersWorked,
    completedTasksCount: preview.completedTasksCount,
    pendingTasksReassigned: preview.pendingTasksCount,
    ordersWorked: preview.ordersWorked,
    createdAt: serverTimestamp(),
  };

  if (useNewPersonalEmail) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedNewEmail) || normalizedNewEmail.length > 160) {
      throw new Error('Please enter a valid personal email address for the replacement employee.');
    }

    let newUid = '';
    let verificationSent = false;
    let newSessionValidAfter = Math.floor(Date.now() / 1000);

    if (newInitialPassword && newInitialPassword.length > 0) {
      if (newInitialPassword.length < 8) {
        throw new Error('Initial password must be at least 8 characters long.');
      }
      const createResp = await fetch('/api/staff/create-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          name: newEmployeeName.trim(),
          email: normalizedNewEmail,
          password: newInitialPassword,
        }),
      });
      const createData = (await createResp.json().catch(() => ({}))) as {
        uid?: string;
        verificationSent?: boolean;
        sessionValidAfter?: number;
        error?: string;
      };
      if (!createResp.ok || !createData.uid) {
        throw new Error(createData.error || 'Unable to create login account for the new employee.');
      }
      newUid = createData.uid;
      verificationSent = Boolean(createData.verificationSent);
      newSessionValidAfter = createData.sessionValidAfter ?? newSessionValidAfter;
    }

    // Lock out departing employee immediately (never deleting or overwriting their email/identity)
    const oldSessionValidAfter = Math.floor(Date.now() / 1000) + 2;
    const newStaffId = makeSafeId('staff');

    const batch = writeBatch(db);
    batch.set(doc(db, 'employeeHistory', oldEmployeeId), baseHistoryDoc);

    batch.update(doc(db, 'kitchenStaff', slot.id), {
      employmentStatus: 'Inactive',
      status: 'off_duty',
      sessionValidAfter: oldSessionValidAfter,
      updatedAt: serverTimestamp(),
    });

    if (slot.linkedUid) {
      batch.update(doc(db, 'users', slot.linkedUid), {
        employmentStatus: 'Inactive',
        sessionValidAfter: oldSessionValidAfter,
        accessRevokedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'kitchenStaff', newStaffId), {
      name: newEmployeeName.trim().slice(0, 100),
      email: normalizedNewEmail,
      phone: newPhone.trim().slice(0, 32),
      branch: newBranch,
      specialty: (newSkills.join(', ') || 'Fresh Cream & Custom Cakes').slice(0, 100),
      skills: newSkills.slice(0, 15),
      experienceYears: Math.max(0, Math.min(60, Number(newExperienceYears) || 0)),
      tierCakeExperience: Boolean(newTierCakeExperience),
      maxActiveOrders: Math.max(1, Math.min(50, Math.floor(newMaxActiveOrders || 4))),
      completedOrdersCount: 0,
      shift: newShift.trim().slice(0, 60) || slot.shift,
      status: 'active',
      employmentStatus: 'Active',
      currentEmployeeId: newEmployeeId,
      linkedUid: newUid,
      joinedAt: serverTimestamp(),
      ...(newUid ? { sessionValidAfter: newSessionValidAfter, mustChangePassword: true } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (newUid) {
      batch.set(doc(db, 'users', newUid), {
        uid: newUid,
        name: newEmployeeName.trim().slice(0, 100),
        email: normalizedNewEmail.slice(0, 160),
        phone: newPhone.trim().slice(0, 32),
        role: 'kitchen',
        branch: newBranch,
        employmentStatus: 'Active',
        currentEmployeeId: newEmployeeId,
        staffSlotId: newStaffId,
        sessionValidAfter: newSessionValidAfter,
        mustChangePassword: true,
        joinedAt: serverTimestamp(),
        notifyNewProducts: false,
        notifyOrderUpdates: true,
        notifyReminders: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    await writeProductionAuditLog({
      type: 'staff_replaced',
      branch: newBranch,
      staffSlotId: newStaffId,
      actorUid: ownerProfile.uid,
      actorName: ownerProfile.name,
      actorRole: 'owner',
      targetUid: newUid,
      targetEmployeeId: newEmployeeId,
      targetName: newEmployeeName.trim(),
      summary: `Archived & locked ${slot.name} (${oldEmployeeId}); added replacement ${newEmployeeName.trim()} (${newEmployeeId}) with personal email ${normalizedNewEmail}.`,
    });

    return {
      archivedHistoryId: oldEmployeeId,
      newEmployeeId,
      sessionValidAfter: oldSessionValidAfter,
      resetEmailSent: false,
      verificationSent,
      createdNewStaffId: newStaffId,
      resetWarning: !newUid
        ? 'No initial password was entered. Add a login account or link an existing user before the new employee signs in.'
        : !verificationSent
          ? 'Replacement account created, though the verification email could not be confirmed. The employee can resend it on login.'
          : undefined,
    };
  }

  // Same-account replacement mode (preserves existing behavior for legacy records when owner keeps the same email)
  const prepResp = await fetch('/api/staff/prepare-replacement', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      email: oldEmail,
      sendReset: sendResetEmail,
    }),
  });
  const prepData = (await prepResp.json().catch(() => ({}))) as {
    ok?: boolean;
    sessionValidAfter?: number;
    resetEmailSent?: boolean;
    resetWarning?: string;
    error?: string;
  };
  if (!prepResp.ok || !prepData.ok || !prepData.sessionValidAfter) {
    throw new Error(prepData.error || 'Could not prepare secure account replacement.');
  }

  const sessionValidAfter = prepData.sessionValidAfter;

  const batch = writeBatch(db);
  batch.set(doc(db, 'employeeHistory', oldEmployeeId), baseHistoryDoc);

  batch.update(doc(db, 'kitchenStaff', slot.id), {
    name: newEmployeeName.trim().slice(0, 100),
    branch: newBranch,
    specialty: (newSkills.join(', ') || slot.specialty || 'Fresh Cream & Custom Cakes').slice(0, 100),
    skills: newSkills.slice(0, 15),
    experienceYears: Math.max(0, Math.min(60, Number(newExperienceYears) || 0)),
    tierCakeExperience: Boolean(newTierCakeExperience),
    shift: newShift.trim().slice(0, 60) || slot.shift,
    phone: newPhone.trim().slice(0, 32),
    maxActiveOrders: Math.max(1, Math.min(50, Math.floor(newMaxActiveOrders || 4))),
    completedOrdersCount: 0,
    status: 'active',
    employmentStatus: 'Active',
    currentEmployeeId: newEmployeeId,
    joinedAt: serverTimestamp(),
    sessionValidAfter,
    mustChangePassword: true,
    ...(prepData.resetEmailSent ? { passwordResetSentAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });

  if (slot.linkedUid) {
    batch.update(doc(db, 'users', slot.linkedUid), {
      name: newEmployeeName.trim().slice(0, 100),
      branch: newBranch,
      phone: newPhone.trim().slice(0, 32),
      employmentStatus: 'Active',
      currentEmployeeId: newEmployeeId,
      staffSlotId: slot.id,
      sessionValidAfter,
      mustChangePassword: true,
      joinedAt: serverTimestamp(),
      accessRevokedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();

  await writeProductionAuditLog({
    type: 'staff_replaced',
    branch: newBranch,
    staffSlotId: slot.id,
    actorUid: ownerProfile.uid,
    actorName: ownerProfile.name,
    actorRole: 'owner',
    targetUid: slot.linkedUid || '',
    targetEmployeeId: newEmployeeId,
    targetName: newEmployeeName.trim(),
    summary: `Replaced ${slot.name} (${oldEmployeeId}) with ${newEmployeeName.trim()} (${newEmployeeId}) on ${oldEmail}. Previous session locked out.`,
  });

  if (prepData.resetEmailSent) {
    await writeProductionAuditLog({
      type: 'password_reset_sent',
      branch: newBranch,
      staffSlotId: slot.id,
      actorUid: ownerProfile.uid,
      actorName: ownerProfile.name,
      actorRole: 'owner',
      targetUid: slot.linkedUid || '',
      targetEmployeeId: newEmployeeId,
      targetName: newEmployeeName.trim(),
      summary: `Sent official Firebase password-reset email to ${oldEmail} for ${newEmployeeName.trim()}.`,
    });
  }

  return {
    archivedHistoryId: oldEmployeeId,
    newEmployeeId,
    sessionValidAfter,
    resetEmailSent: Boolean(prepData.resetEmailSent),
    resetWarning: prepData.resetWarning,
  };
}

export async function deactivateStaffSlot(
  slot: KitchenStaff,
  ownerProfile: UserProfile,
  status: 'Inactive' | 'Leaving' | 'Active'
): Promise<void> {
  const sessionValidAfter =
    status === 'Inactive' ? Math.floor(Date.now() / 1000) + 2 : slot.sessionValidAfter;

  const batch = writeBatch(db);
  batch.update(doc(db, 'kitchenStaff', slot.id), {
    employmentStatus: status,
    status: status === 'Active' ? 'active' : 'off_duty',
    ...(status === 'Inactive' && sessionValidAfter ? { sessionValidAfter } : {}),
    updatedAt: serverTimestamp(),
  });
  if (slot.linkedUid) {
    const userRef = doc(db, 'users', slot.linkedUid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      batch.update(userRef, {
        employmentStatus: status,
        ...(status === 'Inactive' && sessionValidAfter
          ? { sessionValidAfter, accessRevokedAt: serverTimestamp() }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }
  }
  await batch.commit();

  await writeProductionAuditLog({
    type: 'staff_deactivated',
    branch: slot.branch || '',
    staffSlotId: slot.id,
    actorUid: ownerProfile.uid,
    actorName: ownerProfile.name,
    actorRole: 'owner',
    targetUid: slot.linkedUid || '',
    targetEmployeeId: slot.currentEmployeeId || '',
    targetName: slot.name,
    summary: `Set ${slot.name} (${slot.email}) employment status to ${status}${status === 'Inactive' ? ' and locked out active sessions' : ''}.`,
  });
}

export async function fetchAllEmployeeHistory(): Promise<EmployeeHistoryRecord[]> {
  const snap = await getDocs(
    query(collection(db, 'employeeHistory'), orderBy('leftAtMs', 'desc'), limit(100))
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<EmployeeHistoryRecord, 'id'>),
  }));
}

export async function fetchProductionAuditLogs(): Promise<ProductionAuditLog[]> {
  const snap = await getDocs(
    query(collection(db, 'productionAuditLogs'), orderBy('createdAt', 'desc'), limit(120))
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ProductionAuditLog, 'id'>),
  }));
}

export function exportEmployeeHistoryPdf(record: EmployeeHistoryRecord): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const pageWidth = pdf.internal.pageSize.getWidth();
  let y = 52;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(227, 79, 77);
  pdf.text('Cake+ Employee Work History Record', margin, y);
  y += 20;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(74, 74, 74);
  pdf.text(`Archived ID: ${record.employmentId}  |  Email: ${record.email || record.slotEmail || 'N/A'}`, margin, y);
  y += 18;

  pdf.setDrawColor(244, 196, 207);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 20;

  pdf.setTextColor(48, 48, 48);
  pdf.setFontSize(11);
  const details = [
    `Employee Name: ${record.employeeName}`,
    `Branch: ${record.branch || 'Not Assigned'}`,
    `Skills: ${(record.skills || []).join(', ') || 'General Kitchen'}`,
    `Experience: ${record.experienceYears || 0} year(s)  |  Tier Cakes: ${record.tierCakeExperience ? 'Yes' : 'No'}`,
    `Shift: ${record.shift || 'Standard'}`,
    `Joined: ${new Date(record.joinedAtMs).toLocaleDateString('en-IN')}`,
    `Left / Replaced: ${new Date(record.leftAtMs).toLocaleString('en-IN')}`,
    `Replaced By: ${record.replacedByOwnerName}  |  Reason: ${record.replacementReason}`,
    `Successor: ${record.successorName} (${record.successorEmployeeId})`,
    `Totals: ${record.totalOrdersWorked} order(s) | ${record.completedTasksCount} completed task(s) | ${record.pendingTasksReassigned} reassigned task(s)`,
  ];

  for (const line of details) {
    pdf.text(line, margin, y);
    y += 16;
  }

  y += 10;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text('Order & Task History', margin, y);
  y += 18;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  if (!record.ordersWorked || record.ordersWorked.length === 0) {
    pdf.text('No recorded orders were worked on during this tenure.', margin, y);
  } else {
    for (const ow of record.ordersWorked) {
      if (y > 760) {
        pdf.addPage();
        y = 48;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.text(
        `${ow.orderNumber} (${ow.branch || 'N/A'}) — ${ow.orderStatus} — Tasks: ${ow.tasksCompleted}/${ow.tasksAssigned}`,
        margin,
        y
      );
      y += 13;
      pdf.setFont('helvetica', 'normal');
      if (ow.taskTitles?.length) {
        const wrapped = pdf.splitTextToSize(
          `Tasks: ${ow.taskTitles.join('; ')}`,
          pageWidth - margin * 2
        );
        pdf.text(wrapped, margin + 8, y);
        y += wrapped.length * 12;
      }
      if (ow.prepNotes) {
        const wrapped = pdf.splitTextToSize(`Notes: ${ow.prepNotes}`, pageWidth - margin * 2);
        pdf.text(wrapped, margin + 8, y);
        y += wrapped.length * 12;
      }
      if (ow.delays?.length) {
        const wrapped = pdf.splitTextToSize(`Delays/Issues: ${ow.delays.join('; ')}`, pageWidth - margin * 2);
        pdf.text(wrapped, margin + 8, y);
        y += wrapped.length * 12;
      }
      y += 8;
    }
  }

  const safeName = record.employeeName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  pdf.save(`cakeplus_history_${safeName}_${record.employmentId}.pdf`);
}
