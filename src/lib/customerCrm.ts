import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  Address,
  CustomerCrmRecord,
  CustomerSegment,
  KitchenStaff,
  NotificationType,
  Order,
  UserProfile,
} from '../types/bakery';

export interface CustomerRowData {
  user: UserProfile;
  orders: Order[];
  addresses: Address[];
  crm: CustomerCrmRecord | null;
  phone: string;
  phoneSource: 'profile' | 'order' | 'address' | 'none';
  addressSummary: string;
  totalOrders: number;
  completedOrders: number;
  totalSpend: number;
  segment: CustomerSegment;
  orderAllergens: string[];
}

export function isGenuineCustomer(
  user: UserProfile,
  staff: KitchenStaff[],
  ownerUid: string
): boolean {
  if (!user || !user.uid) return false;
  if (user.uid === ownerUid) return false;
  if (user.role !== 'customer') return false;
  if (user.staffSlotId && user.staffSlotId.trim().length > 0) return false;
  if (user.employmentStatus) return false;

  const userEmail = (user.email || '').trim().toLowerCase();
  const isLinkedToStaff = staff.some((s) => {
    if (s.linkedUid && s.linkedUid === user.uid) return true;
    const sEmail = (s.email || '').trim().toLowerCase();
    const sSlotEmail = (s.slotEmail || '').trim().toLowerCase();
    return Boolean(userEmail && ((sEmail && sEmail === userEmail) || (sSlotEmail && sSlotEmail === userEmail)));
  });

  return !isLinkedToStaff;
}

function getOrderTimeMs(order: Order): number {
  const ts = order.createdAt as { toMillis?: () => number } | null | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

export function resolveCustomerPhone(
  user: UserProfile,
  customerOrders: Order[],
  addresses: Address[]
): { value: string; source: 'profile' | 'order' | 'address' | 'none' } {
  const profilePhone = (user.phone ?? '').trim();
  if (profilePhone) return { value: profilePhone, source: 'profile' };

  const sortedOrders = [...customerOrders].sort((a, b) => getOrderTimeMs(b) - getOrderTimeMs(a));
  const orderWithPhone = sortedOrders.find((o) => (o.customerPhone ?? '').trim().length > 0);
  if (orderWithPhone?.customerPhone) {
    return { value: orderWithPhone.customerPhone.trim(), source: 'order' };
  }

  const defaultAddr = addresses.find((a) => a.isDefault && (a.phone ?? '').trim().length > 0);
  if (defaultAddr?.phone) {
    return { value: defaultAddr.phone.trim(), source: 'address' };
  }
  const anyAddr = addresses.find((a) => (a.phone ?? '').trim().length > 0);
  if (anyAddr?.phone) {
    return { value: anyAddr.phone.trim(), source: 'address' };
  }

  return { value: '', source: 'none' };
}

export function resolveCustomerAddress(customerOrders: Order[], addresses: Address[]): string {
  const preferred = addresses.find((a) => a.isDefault) ?? addresses[0];
  if (preferred) {
    return `${preferred.street}, ${preferred.city}${preferred.postalCode ? ` ${preferred.postalCode}` : ''}`.trim();
  }

  const sortedOrders = [...customerOrders].sort((a, b) => getOrderTimeMs(b) - getOrderTimeMs(a));
  const deliveryOrder = sortedOrders.find(
    (o) =>
      o.fulfillmentType === 'delivery' &&
      (o.deliveryAddress ?? '').trim().length > 0 &&
      !(o.deliveryAddress ?? '').startsWith('Cake Plus Pickup')
  );
  if (deliveryOrder?.deliveryAddress) {
    return deliveryOrder.deliveryAddress.trim();
  }

  return '';
}

export function computeCustomerSpend(customerOrders: Order[]): number {
  return customerOrders
    .filter((o) => o.status !== 'Rejected')
    .reduce((sum, o) => sum + (Number.isFinite(o.total) ? o.total : 0), 0);
}

export function classifyCustomerType(orderCount: number, totalSpend: number): CustomerSegment {
  if (orderCount >= 5 || totalSpend >= 5000) return 'VIP';
  if (orderCount >= 3) return 'Repeat';
  if (orderCount === 2) return 'Regular';
  return 'New';
}

export function extractOrderAllergens(customerOrders: Order[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const order of customerOrders) {
    const note = (order.customCake?.dietaryNotes ?? '').trim();
    if (note && !seen.has(note.toLowerCase())) {
      seen.add(note.toLowerCase());
      result.push(note);
    }
  }
  return result;
}

export function buildCustomerRows(
  users: UserProfile[],
  orders: Order[],
  staff: KitchenStaff[],
  ownerUid: string,
  crmMap: Record<string, CustomerCrmRecord>,
  addressesMap: Record<string, Address[]>
): CustomerRowData[] {
  return users
    .filter((u) => isGenuineCustomer(u, staff, ownerUid))
    .map((user) => {
      const customerOrders = orders
        .filter((o) => o.customerId === user.uid)
        .sort((a, b) => getOrderTimeMs(b) - getOrderTimeMs(a));
      const addresses = addressesMap[user.uid] ?? [];
      const crm = crmMap[user.uid] ?? null;
      const phoneInfo = resolveCustomerPhone(user, customerOrders, addresses);
      const validOrders = customerOrders.filter((o) => o.status !== 'Rejected');
      const totalOrders = validOrders.length;
      const completedOrders = customerOrders.filter((o) => o.status === 'Completed').length;
      const totalSpend = computeCustomerSpend(customerOrders);
      const segment = classifyCustomerType(totalOrders, totalSpend);
      return {
        user,
        orders: customerOrders,
        addresses,
        crm,
        phone: phoneInfo.value,
        phoneSource: phoneInfo.source,
        addressSummary: resolveCustomerAddress(customerOrders, addresses),
        totalOrders,
        completedOrders,
        totalSpend,
        segment,
        orderAllergens: extractOrderAllergens(customerOrders),
      };
    })
    .sort((a, b) => b.totalSpend - a.totalSpend || b.totalOrders - a.totalOrders);
}

export async function fetchAllCustomerCrmRecords(): Promise<Record<string, CustomerCrmRecord>> {
  try {
    const snap = await getDocs(query(collection(db, 'customerCrm'), limit(200)));
    const map: Record<string, CustomerCrmRecord> = {};
    snap.docs.forEach((d) => {
      map[d.id] = d.data() as CustomerCrmRecord;
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'customerCrm');
  }
}

export async function saveCustomerCrmRecord(
  uid: string,
  ownerUid: string,
  payload: {
    customerNotes: string;
    complaintNotes: string;
    preferences: string;
    allergens: string;
  }
): Promise<void> {
  const ref = doc(db, 'customerCrm', uid);
  try {
    await setDoc(ref, {
      uid,
      customerNotes: payload.customerNotes.trim().slice(0, 1000),
      complaintNotes: payload.complaintNotes.trim().slice(0, 1000),
      preferences: payload.preferences.trim().slice(0, 600),
      allergens: payload.allergens.trim().slice(0, 600),
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `customerCrm/${uid}`);
  }
}

export async function fetchCustomerAddressesForOwner(uid: string): Promise<Address[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'addresses'), limit(20)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Address, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/addresses`);
  }
}

export async function broadcastOfferToSegment(params: {
  ownerUid: string;
  audience: CustomerSegment | 'all_customers';
  title: string;
  message: string;
  eligibleCustomers: CustomerRowData[];
}): Promise<number> {
  const broadcastId = `offer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const broadcastRef = doc(db, 'productBroadcasts', broadcastId);
  const cleanTitle = params.title.trim().slice(0, 140);
  const cleanMessage = params.message.trim().slice(0, 500);

  try {
    let sent = 0;
    for (let i = 0; i < params.eligibleCustomers.length; i += 400) {
      const chunk = params.eligibleCustomers.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const row of chunk) {
        const dedupeKey = `${broadcastId}_${row.user.uid}`;
        const notifRef = doc(db, 'notifications', dedupeKey);
        batch.set(notifRef, {
          recipientUid: row.user.uid,
          recipientRole: 'customer',
          type: 'offer_broadcast' as NotificationType,
          title: cleanTitle,
          message: cleanMessage,
          isRead: false,
          dedupeKey,
          createdAt: serverTimestamp(),
        });
        sent += 1;
      }
      await batch.commit();
    }

    await setDoc(broadcastRef, {
      productId: broadcastId,
      productName: cleanTitle,
      productPrice: 0,
      kind: 'offer',
      audience: params.audience,
      message: cleanMessage,
      recipientCount: sent,
      sentBy: params.ownerUid,
      status: 'sent',
      sentAt: serverTimestamp(),
    });

    return sent;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `productBroadcasts/${broadcastId}`);
  }
}
