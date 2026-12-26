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
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isTransientFirestoreError,
  KITCHEN_INBOX_UID,
  OperationType,
  OWNER_EMAIL,
  OWNER_INBOX_UID,
} from './firebase';
import { CAKEPLUS_CATALOG_PRODUCTS, DEFAULT_CUSTOM_CAKE_OPTIONS } from './seedData';
import { daysUntilDate, formatCurrency } from './dateUtils';
import {
  isKitchenRole,
  type Address,
  BakeryNotification,
  CustomCakeOptionsConfig,
  CustomCakeSpec,
  KitchenStaff,
  NotificationType,
  Order,
  OrderStatus,
  Product,
  ProductBroadcast,
  UserProfile,
  UserRole,
} from '../types/bakery';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

const inFlightProfiles = new Map<string, Promise<UserProfile>>();

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  initialData?: { phone?: string; dateOfBirth?: string }
): Promise<UserProfile> {
  const existingFlight = inFlightProfiles.get(uid);
  if (existingFlight && !initialData) {
    return existingFlight;
  }

  const run = async (): Promise<UserProfile> => {
    const ref = doc(db, 'users', uid);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        let createdNew = false;
        const result = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (snap.exists()) {
            const existing = snap.data() as UserProfile;
            if (existing.role === 'customer' && initialData) {
              const patch: { phone?: string; dateOfBirth?: string } = {};
              const cleanPhone = (initialData.phone ?? '').trim().slice(0, 32);
              const cleanDob = (initialData.dateOfBirth ?? '').trim().slice(0, 10);
              if (!existing.phone?.trim() && cleanPhone) patch.phone = cleanPhone;
              if (!existing.dateOfBirth?.trim() && cleanDob) patch.dateOfBirth = cleanDob;
              if (Object.keys(patch).length > 0) {
                tx.update(ref, { ...patch, updatedAt: serverTimestamp() });
                return { ...existing, ...patch };
              }
            }
            return existing;
          }
          createdNew = true;
          const isOwnerAccount = email.toLowerCase() === OWNER_EMAIL.toLowerCase();
          const profilePayload = {
            uid,
            name: (displayName || email.split('@')[0] || 'Cake Plus Guest').slice(0, 100),
            email: email.trim().slice(0, 160),
            phone: (initialData?.phone ?? '').trim().slice(0, 32),
            dateOfBirth: (initialData?.dateOfBirth ?? '').trim().slice(0, 10),
            role: (isOwnerAccount ? 'owner' : 'customer') as UserRole,
            notifyNewProducts: true,
            notifyOrderUpdates: true,
            notifyReminders: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          tx.set(ref, profilePayload);
          return {
            ...profilePayload,
            createdAt: null,
            updatedAt: null,
          } as UserProfile;
        });
        if (createdNew) {
          const committed = await getDoc(ref);
          if (committed.exists()) return committed.data() as UserProfile;
        }
        return result;
      } catch (err) {
        if (attempt === 0 && isTransientFirestoreError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          continue;
        }
        if (isTransientFirestoreError(err)) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }
    }
    handleFirestoreError(new Error('Unable to reach Firestore'), OperationType.WRITE, `users/${uid}`);
  };

  if (existingFlight) {
    // Wait for prior profile creation to settle before applying initialData patch
    await existingFlight.catch(() => {});
  }

  const promise = run();
  inFlightProfiles.set(uid, promise);
  try {
    return await promise;
  } finally {
    if (inFlightProfiles.get(uid) === promise) {
      inFlightProfiles.delete(uid);
    }
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      | 'name'
      | 'phone'
      | 'dateOfBirth'
      | 'notifyNewProducts'
      | 'notifyOrderUpdates'
      | 'notifyReminders'
      | 'role'
      | 'branch'
      | 'jobRole'
      | 'employmentStatus'
      | 'currentEmployeeId'
      | 'staffSlotId'
      | 'mustChangePassword'
      | 'sessionValidAfter'
    >
  >
): Promise<void> {
  const ref = doc(db, 'users', uid);
  try {
    const safePatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) safePatch.name = patch.name.trim().slice(0, 100);
    if (patch.phone !== undefined) safePatch.phone = patch.phone.trim().slice(0, 32);
    if (patch.dateOfBirth !== undefined) safePatch.dateOfBirth = patch.dateOfBirth.trim().slice(0, 10);
    if (patch.notifyNewProducts !== undefined) safePatch.notifyNewProducts = patch.notifyNewProducts;
    if (patch.notifyOrderUpdates !== undefined) safePatch.notifyOrderUpdates = patch.notifyOrderUpdates;
    if (patch.notifyReminders !== undefined) safePatch.notifyReminders = patch.notifyReminders;
    if (patch.role !== undefined) safePatch.role = patch.role;
    if (patch.branch !== undefined) safePatch.branch = patch.branch;
    if (patch.jobRole !== undefined) safePatch.jobRole = patch.jobRole.trim().slice(0, 100);
    if (patch.employmentStatus !== undefined) safePatch.employmentStatus = patch.employmentStatus;
    if (patch.currentEmployeeId !== undefined) safePatch.currentEmployeeId = patch.currentEmployeeId;
    if (patch.staffSlotId !== undefined) safePatch.staffSlotId = patch.staffSlotId;
    if (patch.mustChangePassword !== undefined) safePatch.mustChangePassword = patch.mustChangePassword;
    if (patch.sessionValidAfter !== undefined) safePatch.sessionValidAfter = patch.sessionValidAfter;
    await updateDoc(ref, safePatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveAddress(
  uid: string,
  address: Omit<Address, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId ?? makeSafeId('addr');
  const ref = doc(db, 'users', uid, 'addresses', id);
  try {
    if (existingId) {
      await updateDoc(ref, {
        label: address.label.trim().slice(0, 40),
        recipientName: address.recipientName.trim().slice(0, 100),
        phone: (address.phone ?? '').trim().slice(0, 32),
        street: address.street.trim().slice(0, 200),
        city: address.city.trim().slice(0, 80),
        postalCode: (address.postalCode ?? '').trim().slice(0, 24),
        instructions: (address.instructions ?? '').trim().slice(0, 250),
        isDefault: address.isDefault,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        label: address.label.trim().slice(0, 40),
        recipientName: address.recipientName.trim().slice(0, 100),
        phone: (address.phone ?? '').trim().slice(0, 32),
        street: address.street.trim().slice(0, 200),
        city: address.city.trim().slice(0, 80),
        postalCode: (address.postalCode ?? '').trim().slice(0, 24),
        instructions: (address.instructions ?? '').trim().slice(0, 250),
        isDefault: address.isDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/addresses/${id}`);
  }
}

export async function deleteAddress(uid: string, addressId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/addresses/${addressId}`);
  }
}

export async function uploadCompressedImage(
  ownerId: string,
  kind: 'product' | 'custom_cake' | 'promotion' | 'announcement' | 'bulk_enquiry',
  dataUrl: string,
  fileName: string
): Promise<string> {
  const prefixMap: Record<typeof kind, string> = {
    product: 'pimg',
    custom_cake: 'cimg',
    promotion: 'promo',
    announcement: 'ann',
    bulk_enquiry: 'bulk',
  };
  const imageId = makeSafeId(prefixMap[kind]);
  try {
    await setDoc(doc(db, 'productImages', imageId), {
      ownerId,
      kind,
      dataUrl,
      fileName: fileName.slice(0, 140),
      createdAt: serverTimestamp(),
    });
    return imageId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `productImages/${imageId}`);
  }
}

export async function fetchImageById(imageId: string): Promise<string | null> {
  if (!imageId) return null;
  try {
    const snap = await getDoc(doc(db, 'productImages', imageId));
    if (!snap.exists()) return null;
    return (snap.data().dataUrl as string) || null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `productImages/${imageId}`);
  }
}

/**
 * Imports the real 135-product catalog scraped directly from https://cakeplus.in/
 * into Firestore in safe batches so the owner can edit, update, or delete any item.
 */
export async function importCakePlusCatalogToFirestore(ownerUid: string): Promise<number> {
  let count = 0;
  try {
    const chunkSize = 40;
    for (let i = 0; i < CAKEPLUS_CATALOG_PRODUCTS.length; i += chunkSize) {
      const chunk = CAKEPLUS_CATALOG_PRODUCTS.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const ref = doc(db, 'products', item.id);
        batch.set(ref, {
          name: item.name.slice(0, 140),
          category: item.category.slice(0, 80),
          categories: (item.categories ?? [item.category]).slice(0, 10),
          flavour: item.flavour.slice(0, 120),
          price: Number(item.price),
          minPrice: Number(item.minPrice ?? item.price),
          maxPrice: Number(item.maxPrice ?? item.price),
          weight: (item.weight ?? '').slice(0, 120),
          cakeTypes: (item.cakeTypes ?? []).slice(0, 6),
          weights: (item.weights ?? []).slice(0, 10),
          description: (item.description || item.name).slice(0, 1400),
          nutrition: (item.nutrition ?? '').slice(0, 500),
          imageUrl: item.imageUrl.slice(0, 500),
          gallery: (item.gallery ?? []).slice(0, 6),
          isAvailable: item.isAvailable,
          isFeatured: item.isFeatured,
          isPublished: item.isPublished,
          createdBy: ownerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count += 1;
      }
      await batch.commit();
    }
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products/import_cakeplus');
  }
}

export async function saveProductAndNotify(
  ownerUid: string,
  payload: Omit<Product, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
  wasPreviouslyPublished = false
): Promise<{ productId: string; notifiedCount: number }> {
  const productId = existingId ?? makeSafeId('cp_prod');
  const ref = doc(db, 'products', productId);

  try {
    const cleanedDietary = (payload.dietary ?? []).slice(0, 8).filter(Boolean);
    const cleanedCakeTypes = (payload.cakeTypes ?? []).slice(0, 6).filter(Boolean);
    const cleanedWeights = (payload.weights ?? []).slice(0, 10).filter(Boolean);
    const cleanedCats = (payload.categories ?? [payload.category]).slice(0, 10).filter(Boolean);

    const fields: Record<string, unknown> = {
      name: payload.name.trim().slice(0, 140),
      category: payload.category.trim().slice(0, 80),
      categories: cleanedCats,
      flavour: payload.flavour.trim().slice(0, 120),
      price: Number(payload.price),
      minPrice: Number(payload.minPrice ?? payload.price),
      maxPrice: Number(payload.maxPrice ?? payload.price),
      weight: (payload.weight ?? '').trim().slice(0, 120),
      cakeTypes: cleanedCakeTypes,
      weights: cleanedWeights,
      description: payload.description.trim().slice(0, 1400),
      ingredients: (payload.ingredients ?? '').trim().slice(0, 500),
      nutrition: (payload.nutrition ?? '').trim().slice(0, 500),
      imageUrl: payload.imageUrl.trim().slice(0, 500),
      imageId: (payload.imageId ?? '').slice(0, 128),
      gallery: (payload.gallery ?? []).slice(0, 6),
      isAvailable: payload.isAvailable,
      isFeatured: payload.isFeatured,
      isPublished: payload.isPublished,
      dietary: cleanedDietary,
      updatedAt: serverTimestamp(),
    };

    if (existingId) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        ...fields,
        createdBy: ownerUid,
        createdAt: serverTimestamp(),
      });
    }

    let notifiedCount = 0;
    const shouldBroadcast = payload.isPublished && (!existingId || !wasPreviouslyPublished);
    if (shouldBroadcast) {
      notifiedCount = await broadcastNewProductNotification(
        ownerUid,
        productId,
        payload.name.trim(),
        payload.imageUrl.trim(),
        Number(payload.price)
      );
    }
    return { productId, notifiedCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${productId}`);
  }
}

export async function broadcastNewProductNotification(
  ownerUid: string,
  productId: string,
  productName: string,
  productImage: string,
  productPrice: number
): Promise<number> {
  const broadcastRef = doc(db, 'productBroadcasts', productId);
  try {
    const existingBroadcast = await getDoc(broadcastRef);
    if (existingBroadcast.exists()) {
      return existingBroadcast.data().recipientCount ?? 0;
    }

    const usersSnap = await getDocs(query(collection(db, 'users'), limit(200)));
    const targets = usersSnap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => u.notifyNewProducts !== false);

    // Check existing notifications for this product to prevent and count duplicates
    const existingNotifSnap = await getDocs(
      query(collection(db, 'notifications'), where('productId', '==', productId), limit(500))
    );
    const existingKeys = new Set<string>();
    existingNotifSnap.docs.forEach((d) => {
      const data = d.data();
      if (data.type === 'new_product' && data.recipientUid) {
        existingKeys.add(String(data.recipientUid));
      }
    });

    const eligibleCount = targets.length;
    const toCreate = targets.filter((u) => !existingKeys.has(u.uid));
    const skippedDuplicates = eligibleCount - toCreate.length;

    let sent = 0;
    for (let i = 0; i < toCreate.length; i += 400) {
      const chunk = toCreate.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const user of chunk) {
        const dedupeKey = `new_product_${productId}_${user.uid}`;
        const notifRef = doc(db, 'notifications', dedupeKey);
        batch.set(notifRef, {
          recipientUid: user.uid,
          recipientRole: user.role === 'owner' ? 'owner' : isKitchenRole(user.role) ? 'kitchen_staff' : 'customer',
          type: 'new_product' as NotificationType,
          title: `New at Cake+: ${productName}`.slice(0, 160),
          message: `Just added to Cake Plus for ${formatCurrency(productPrice)}. Tap to view details and order.`.slice(0, 500),
          productId,
          productName: productName.slice(0, 140),
          productImage: productImage.slice(0, 500),
          productPrice: Number(productPrice),
          isRead: false,
          dedupeKey,
          createdAt: serverTimestamp(),
        });
        sent += 1;
      }
      await batch.commit();
    }

    await setDoc(broadcastRef, {
      productId,
      productName: productName.slice(0, 140),
      productImage: productImage.slice(0, 500),
      productPrice: Number(productPrice),
      kind: 'product',
      eligibleCount,
      skippedDuplicates,
      recipientCount: sent,
      sentBy: ownerUid,
      status: 'sent',
      sentAt: serverTimestamp(),
    });
    return sent;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `productBroadcasts/${productId}`);
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function saveKitchenStaffMember(
  payload: Omit<KitchenStaff, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId ?? makeSafeId('staff');
  const ref = doc(db, 'kitchenStaff', id);
  const normalizedEmail = payload.email.trim().toLowerCase().slice(0, 160);
  try {
    const baseFields: Record<string, unknown> = {
      name: payload.name.trim().slice(0, 100),
      email: normalizedEmail,
      phone: (payload.phone ?? '').trim().slice(0, 32),
      branch: payload.branch ?? '',
      specialty: payload.specialty.trim().slice(0, 100),
      skills: (payload.skills ?? []).filter(Boolean).slice(0, 15),
      experienceYears: Math.max(0, Math.min(60, Number(payload.experienceYears ?? 0) || 0)),
      tierCakeExperience: Boolean(payload.tierCakeExperience),
      completedOrdersCount: Math.max(0, Math.floor(Number(payload.completedOrdersCount ?? 0) || 0)),
      maxActiveOrders: Math.max(1, Math.min(50, Math.floor(Number(payload.maxActiveOrders ?? 4) || 4))),
      shift: payload.shift.trim().slice(0, 60),
      status: payload.status,
      employmentStatus: payload.employmentStatus ?? 'Active',
      currentEmployeeId: (payload.currentEmployeeId ?? '').trim().slice(0, 128),
      linkedUid: (payload.linkedUid ?? '').trim().slice(0, 128),
      updatedAt: serverTimestamp(),
    };
    if (payload.sessionValidAfter !== undefined) {
      baseFields.sessionValidAfter = payload.sessionValidAfter;
    }
    if (payload.mustChangePassword !== undefined) {
      baseFields.mustChangePassword = payload.mustChangePassword;
    }

    if (existingId) {
      await updateDoc(ref, baseFields);
    } else {
      await setDoc(ref, {
        ...baseFields,
        joinedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `kitchenStaff/${id}`);
  }
}

export async function deleteKitchenStaffMember(staffId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'kitchenStaff', staffId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `kitchenStaff/${staffId}`);
  }
}

export async function provisionKitchenStaffLoginAccount(payload: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  branch?: KitchenStaff['branch'];
  currentEmployeeId?: string;
  staffSlotId?: string;
  mustChangePassword?: boolean;
}): Promise<{ uid: string; email: string; verificationSent: boolean; sessionValidAfter?: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as Admin first.');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/staff/create-account', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    uid?: string;
    email?: string;
    verificationSent?: boolean;
    sessionValidAfter?: number;
    error?: string;
  };

  if (!resp.ok || !data.uid || !data.email) {
    throw new Error(data.error || 'Unable to create Kitchen Staff login account.');
  }

  // Create the verified owner-provisioned user profile with role = 'kitchen'
  const userRef = doc(db, 'users', data.uid);
  try {
    await setDoc(userRef, {
      uid: data.uid,
      name: payload.name.trim().slice(0, 100),
      email: data.email.slice(0, 160),
      phone: (payload.phone ?? '').trim().slice(0, 32),
      role: 'kitchen' as UserRole,
      branch: payload.branch ?? '',
      employmentStatus: 'Active',
      currentEmployeeId: (payload.currentEmployeeId ?? '').slice(0, 128),
      staffSlotId: (payload.staffSlotId ?? '').slice(0, 128),
      ...(data.sessionValidAfter ? { sessionValidAfter: data.sessionValidAfter } : {}),
      mustChangePassword: payload.mustChangePassword ?? true,
      joinedAt: serverTimestamp(),
      notifyNewProducts: false,
      notifyOrderUpdates: true,
      notifyReminders: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${data.uid}`);
  }

  return {
    uid: data.uid,
    email: data.email,
    verificationSent: Boolean(data.verificationSent),
    sessionValidAfter: data.sessionValidAfter,
  };
}

export async function createOrder(
  payload: Omit<
    Order,
    | 'id'
    | 'orderNumber'
    | 'status'
    | 'assignedStaffId'
    | 'assignedStaffName'
    | 'kitchenNotes'
    | 'reminderSentTwoDays'
    | 'createdAt'
    | 'updatedAt'
  >
): Promise<{ orderId: string; orderNumber: string }> {
  const orderId = makeSafeId('ord');
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `CP-${suffix}`;

  try {
    const orderDoc: Record<string, unknown> = {
      orderNumber,
      customerId: payload.customerId,
      customerName: payload.customerName.trim().slice(0, 100),
      customerEmail: payload.customerEmail.trim().slice(0, 160),
      customerPhone: (payload.customerPhone ?? '').trim().slice(0, 32),
      orderType: payload.orderType,
      items: payload.items.slice(0, 25),
      fulfillmentType: payload.fulfillmentType,
      deliveryAddress: (payload.deliveryAddress ?? '').trim().slice(0, 400),
      deliveryDate: payload.deliveryDate,
      deliveryTime: payload.deliveryTime,
      prepDeadline: payload.prepDeadline || payload.deliveryDate,
      subtotal: Number(payload.subtotal),
      deliveryFee: Number(payload.deliveryFee),
      total: Number(payload.total),
      paymentMethod: payload.paymentMethod,
      paymentStatus: payload.paymentStatus,
      status: 'Order Received',
      assignedStaffId: '',
      assignedStaffUid: '',
      assignedStaffName: '',
      kitchenNotes: '',
      reminderSentTwoDays: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.customCake) {
      orderDoc.customCake = payload.customCake;
    }

    await setDoc(doc(db, 'orders', orderId), orderDoc);

    const isPendingQuote = payload.customCake?.quoteStatus === 'pending_quote';
    const dedupeKey = `new_order_${orderId}_${OWNER_INBOX_UID}`;
    await setDoc(doc(db, 'notifications', dedupeKey), {
      recipientUid: OWNER_INBOX_UID,
      recipientRole: 'owner',
      type: 'new_order',
      title: `${isPendingQuote ? 'Custom Quote Request' : 'New Order'} ${orderNumber}`.slice(0, 160),
      message: isPendingQuote
        ? `${payload.customerName} requested a custom cake quote due ${payload.deliveryDate} (${payload.customCake?.flavour}, ${payload.customCake?.weight}). Review & confirm final price.`
        : `${payload.customerName} placed a ${payload.orderType.replace('_', ' ')} order due ${payload.deliveryDate} (${formatCurrency(payload.total)}).`.slice(0, 500),
      orderId,
      orderNumber,
      isRead: false,
      dedupeKey,
      createdAt: serverTimestamp(),
    });

    return { orderId, orderNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function recordOrderPaymentResult(
  orderId: string,
  result:
    | {
        status: 'paid';
        razorpayOrderId: string;
        razorpayPaymentId: string;
        paymentMode: 'test';
      }
    | {
        status: 'failed' | 'pending';
        razorpayOrderId?: string;
      }
): Promise<void> {
  const ref = doc(db, 'orders', orderId);
  try {
    const patch: Record<string, unknown> = {
      paymentStatus: result.status,
      updatedAt: serverTimestamp(),
    };
    if (result.razorpayOrderId) {
      patch.razorpayOrderId = result.razorpayOrderId.slice(0, 80);
    }
    if (result.status === 'paid') {
      patch.razorpayPaymentId = result.razorpayPaymentId.slice(0, 80);
      patch.paymentMode = 'test';
    }
    await updateDoc(ref, patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function updateOrderByOwner(
  order: Order,
  patch: {
    status?: OrderStatus;
    assignedStaffId?: string;
    assignedStaffUid?: string;
    assignedStaffName?: string;
    prepDeadline?: string;
    kitchenNotes?: string;
    paymentStatus?: Order['paymentStatus'];
    customCake?: CustomCakeSpec;
    subtotal?: number;
    total?: number;
  }
): Promise<void> {
  const ref = doc(db, 'orders', order.id);
  try {
    const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) updateData.status = patch.status;
    if (patch.assignedStaffId !== undefined) updateData.assignedStaffId = patch.assignedStaffId;
    if (patch.assignedStaffUid !== undefined)
      updateData.assignedStaffUid = patch.assignedStaffUid.slice(0, 128);
    if (patch.assignedStaffName !== undefined)
      updateData.assignedStaffName = patch.assignedStaffName.slice(0, 100);
    if (patch.prepDeadline !== undefined) updateData.prepDeadline = patch.prepDeadline;
    if (patch.kitchenNotes !== undefined) updateData.kitchenNotes = patch.kitchenNotes.slice(0, 600);
    if (patch.paymentStatus !== undefined) updateData.paymentStatus = patch.paymentStatus;
    if (patch.customCake !== undefined) updateData.customCake = patch.customCake;
    if (patch.subtotal !== undefined) updateData.subtotal = Number(patch.subtotal);
    if (patch.total !== undefined) updateData.total = Number(patch.total);

    await updateDoc(ref, updateData);

    const quoteJustConfirmed =
      patch.customCake?.quoteStatus === 'confirmed' &&
      order.customCake?.quoteStatus !== 'confirmed';
    const priceChanged =
      patch.customCake?.confirmedPrice !== undefined &&
      patch.customCake.confirmedPrice !== order.customCake?.confirmedPrice;

    if ((patch.status && patch.status !== order.status) || quoteJustConfirmed || priceChanged) {
      const nextStatus = patch.status ?? order.status;
      const slug = (quoteJustConfirmed ? 'quote_confirmed_' : '') +
        nextStatus.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
      const dedupeKey = `order_status_${order.id}_${slug}`;
      const priceText =
        patch.customCake?.quoteStatus === 'confirmed' && patch.total !== undefined
          ? ` Confirmed quote total: ${formatCurrency(patch.total)}.`
          : '';
      const noteText = patch.customCake?.quoteNote ? ` Note: ${patch.customCake.quoteNote}` : '';
      await setDoc(doc(db, 'notifications', dedupeKey), {
        recipientUid: order.customerId,
        recipientRole: 'customer',
        type: 'order_status',
        title: quoteJustConfirmed
          ? `Quote Confirmed: ${order.orderNumber}`.slice(0, 160)
          : `Order ${order.orderNumber}: ${nextStatus}`.slice(0, 160),
        message: `Your Cake Plus order status is now ${nextStatus}.${priceText}${noteText} Scheduled ${order.fulfillmentType} date: ${order.deliveryDate}.`.slice(0, 500),
        orderId: order.id,
        orderNumber: order.orderNumber,
        isRead: false,
        dedupeKey,
        createdAt: serverTimestamp(),
      });
    }

    if (
      (patch.assignedStaffId && patch.assignedStaffId !== order.assignedStaffId) ||
      (patch.assignedStaffUid && patch.assignedStaffUid !== order.assignedStaffUid) ||
      (patch.status === 'Order Confirmed' && order.status !== 'Order Confirmed') ||
      (patch.status === 'Confirmed' && order.status !== 'Confirmed')
    ) {
      const staffName = patch.assignedStaffName || order.assignedStaffName || 'Kitchen Team';
      const targetUid = patch.assignedStaffUid || order.assignedStaffUid || KITCHEN_INBOX_UID;
      const dedupeKey = `kitchen_assign_${order.id}_${patch.assignedStaffUid || patch.assignedStaffId || 'confirmed'}`;
      await setDoc(doc(db, 'notifications', dedupeKey), {
        recipientUid: targetUid,
        recipientRole: 'kitchen',
        type: 'order_status',
        title: `Assigned: ${order.orderNumber} (${staffName})`.slice(0, 160),
        message: `Preparation required by ${patch.prepDeadline || order.prepDeadline} (${order.deliveryTime}).`.slice(0, 500),
        orderId: order.id,
        orderNumber: order.orderNumber,
        isRead: false,
        dedupeKey,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function updateOrderByKitchen(
  order: Order,
  status: OrderStatus,
  actor?: UserProfile
): Promise<void> {
  if (
    status === 'Ready for Pickup / Out for Delivery' &&
    (order.tasksCount ?? 0) > 0
  ) {
    if ((order.tasksCompletedCount ?? 0) < (order.tasksCount ?? 0)) {
      throw new Error('Complete all required preparation tasks before marking this order Ready.');
    }
    if (!order.finalQualityCheck?.passed) {
      throw new Error('Complete the Final Quality Check before marking this order Ready.');
    }
  }

  const ref = doc(db, 'orders', order.id);
  try {
    await updateDoc(ref, {
      status,
      updatedAt: serverTimestamp(),
    });

    const slug = status.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    const customerKey = `order_status_${order.id}_${slug}`;
    await setDoc(doc(db, 'notifications', customerKey), {
      recipientUid: order.customerId,
      recipientRole: 'customer',
      type: 'order_status',
      title: `Order ${order.orderNumber}: ${status}`.slice(0, 160),
      message: `Cake Plus kitchen update — your order is now "${status}". Scheduled for ${order.deliveryDate}.`.slice(0, 500),
      orderId: order.id,
      orderNumber: order.orderNumber,
      isRead: false,
      dedupeKey: customerKey,
      createdAt: serverTimestamp(),
    });

    const ownerKey = `owner_update_${order.id}_${slug}`;
    const actorName = actor?.name || order.assignedStaffName || 'Kitchen';
    await setDoc(doc(db, 'notifications', ownerKey), {
      recipientUid: OWNER_INBOX_UID,
      recipientRole: 'owner',
      type: 'order_status',
      title: `Kitchen updated ${order.orderNumber}: ${status}`.slice(0, 160),
      message: `${actorName} moved ${order.customerName}'s order to ${status}.`.slice(0, 500),
      orderId: order.id,
      orderNumber: order.orderNumber,
      isRead: false,
      dedupeKey: ownerKey,
      createdAt: serverTimestamp(),
    });

    if (actor) {
      const logId = makeSafeId('audit');
      await setDoc(doc(db, 'productionAuditLogs', logId), {
        type: 'order_status_updated',
        orderId: order.id,
        orderNumber: order.orderNumber,
        branch: order.branch || '',
        staffSlotId: actor.staffSlotId || '',
        actorUid: actor.uid,
        actorEmployeeId: actor.currentEmployeeId || actor.uid,
        actorName: actor.name.slice(0, 100),
        actorRole: actor.role,
        targetUid: '',
        targetEmployeeId: '',
        targetName: '',
        summary: `${actor.name} updated ${order.orderNumber} status to "${status}".`.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function syncTwoDayDeliveryReminders(orders: Order[]): Promise<number> {
  let triggered = 0;
  try {
    for (const order of orders) {
      if (order.status === 'Completed' || order.status === 'Rejected') continue;
      const days = daysUntilDate(order.deliveryDate);
      if (days <= 2 && !order.reminderSentTwoDays) {
        const isOverdue = days < 0;
        const type: NotificationType = isOverdue ? 'overdue_alert' : 'deadline_reminder';
        const titlePrefix = isOverdue
          ? `Overdue: ${order.orderNumber}`
          : days === 0
            ? `Due Today: ${order.orderNumber}`
            : `2-Day Reminder: ${order.orderNumber}`;
        const desc = isOverdue
          ? `${order.customerName}'s order passed its delivery date (${order.deliveryDate}). Current status: ${order.status}.`
          : `${order.customerName}'s order is due in ${days === 0 ? 'less than 24 hours' : `${days} day${days === 1 ? '' : 's'}`} (${order.deliveryDate}). Assigned: ${order.assignedStaffName || 'Unassigned'}.`;

        const ownerKey = `reminder_2d_${order.id}_${OWNER_INBOX_UID}`;
        const kitchenKey = `reminder_2d_${order.id}_${KITCHEN_INBOX_UID}`;
        const batch = writeBatch(db);
        batch.set(doc(db, 'notifications', ownerKey), {
          recipientUid: OWNER_INBOX_UID,
          recipientRole: 'owner',
          type,
          title: titlePrefix.slice(0, 160),
          message: desc.slice(0, 500),
          orderId: order.id,
          orderNumber: order.orderNumber,
          isRead: false,
          dedupeKey: ownerKey,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'notifications', kitchenKey), {
          recipientUid: KITCHEN_INBOX_UID,
          recipientRole: 'kitchen',
          type,
          title: titlePrefix.slice(0, 160),
          message: desc.slice(0, 500),
          orderId: order.id,
          orderNumber: order.orderNumber,
          isRead: false,
          dedupeKey: kitchenKey,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'orders', order.id), {
          reminderSentTwoDays: true,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        triggered += 1;
      }
    }
    return triggered;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'notifications/reminders');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notifications: BakeryNotification[]): Promise<void> {
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread.slice(0, 400)) {
      batch.update(doc(db, 'notifications', n.id), { isRead: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications/markAllRead');
  }
}

export async function fetchBroadcastHistory(): Promise<ProductBroadcast[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'productBroadcasts'), orderBy('sentAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductBroadcast, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'productBroadcasts');
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(500)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchCustomCakeOptions(): Promise<CustomCakeOptionsConfig> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'customCakeOptions'));
    if (!snap.exists()) return DEFAULT_CUSTOM_CAKE_OPTIONS;
    const data = snap.data() as Partial<CustomCakeOptionsConfig>;
    return {
      occasions: data.occasions?.length ? data.occasions : DEFAULT_CUSTOM_CAKE_OPTIONS.occasions,
      shapes: data.shapes?.length ? data.shapes : DEFAULT_CUSTOM_CAKE_OPTIONS.shapes,
      cakeTypes: data.cakeTypes?.length ? data.cakeTypes : DEFAULT_CUSTOM_CAKE_OPTIONS.cakeTypes,
      flavours: data.flavours?.length ? data.flavours : DEFAULT_CUSTOM_CAKE_OPTIONS.flavours,
      sizes: data.sizes?.length ? data.sizes : DEFAULT_CUSTOM_CAKE_OPTIONS.sizes,
      frostings: data.frostings?.length ? data.frostings : DEFAULT_CUSTOM_CAKE_OPTIONS.frostings,
      fillings: data.fillings?.length ? data.fillings : DEFAULT_CUSTOM_CAKE_OPTIONS.fillings,
      colors: data.colors?.length ? data.colors : DEFAULT_CUSTOM_CAKE_OPTIONS.colors,
      themes: data.themes?.length ? data.themes : DEFAULT_CUSTOM_CAKE_OPTIONS.themes,
      decorations: data.decorations?.length
        ? data.decorations
        : DEFAULT_CUSTOM_CAKE_OPTIONS.decorations,
      updatedAt: data.updatedAt ?? null,
    };
  } catch {
    return DEFAULT_CUSTOM_CAKE_OPTIONS;
  }
}

export async function saveCustomCakeOptions(config: CustomCakeOptionsConfig): Promise<void> {
  const ref = doc(db, 'settings', 'customCakeOptions');
  try {
    await setDoc(ref, {
      occasions: config.occasions.slice(0, 30),
      shapes: config.shapes.slice(0, 20),
      cakeTypes: config.cakeTypes.slice(0, 10),
      flavours: config.flavours.slice(0, 60),
      sizes: config.sizes.slice(0, 20),
      frostings: config.frostings.slice(0, 20),
      fillings: config.fillings.slice(0, 20),
      colors: config.colors.slice(0, 30),
      themes: config.themes.slice(0, 30),
      decorations: config.decorations.slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/customCakeOptions');
  }
}
