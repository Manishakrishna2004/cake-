import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  addDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import {
  BakeryBranch,
  KitchenReportSeverity,
  KitchenReportStatus,
  KitchenReportType,
  KitchenStaff,
  StaffInvitation,
  UserProfile,
} from '../types/bakery';

// Prevent App.tsx auth listener from racing to create a default customer profile during staff activation.
let staffActivationInProgress = false;

export function isStaffActivationInProgress(): boolean {
  return staffActivationInProgress;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface SendInvitationApiResult {
  tokenHash: string;
  activationUrl: string;
  expiresAtIso: string;
  expiresAtMs: number;
  emailSent: boolean;
  emailWarning?: string;
  isPrivatePreviewUrl?: boolean;
  publicUrlWarning?: string;
}

export interface CreateStaffInvitationInput {
  name: string;
  email: string;
  phone: string;
  branch: BakeryBranch;
  jobRole: string;
  specialty?: string;
  shift?: string;
  skills?: string[];
  experienceYears?: number;
  tierCakeExperience?: boolean;
  maxActiveOrders?: number;
  existingStaffId?: string;
  ownerUid: string;
  ownerName: string;
}

async function requestInvitationToken(payload: {
  name: string;
  email: string;
  phone: string;
  branch: BakeryBranch;
  jobRole: string;
}): Promise<SendInvitationApiResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as the Cake+ Owner to send staff invitations.');
  }
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/staff/send-invitation', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<SendInvitationApiResult> & {
    error?: string;
  };
  if (!resp.ok || !data.tokenHash || !data.activationUrl || !data.expiresAtMs) {
    throw new Error(data.error || 'Unable to generate staff invitation.');
  }
  return {
    tokenHash: data.tokenHash,
    activationUrl: data.activationUrl,
    expiresAtIso: data.expiresAtIso || new Date(data.expiresAtMs).toISOString(),
    expiresAtMs: data.expiresAtMs,
    emailSent: Boolean(data.emailSent),
    emailWarning: data.emailWarning,
    isPrivatePreviewUrl: Boolean(data.isPrivatePreviewUrl),
    publicUrlWarning: data.publicUrlWarning,
  };
}

export async function createAndSendStaffInvitation(
  input: CreateStaffInvitationInput
): Promise<{
  staffId: string;
  employeeId: string;
  invitation: SendInvitationApiResult;
}> {
  const cleanName = input.name.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanPhone = input.phone.trim();
  const cleanJobRole = input.jobRole.trim();
  const cleanSpecialty = (input.specialty || cleanJobRole || 'Cake Preparation').trim();
  const cleanShift = (input.shift || 'Morning (7 AM - 3 PM)').trim();

  const invitation = await requestInvitationToken({
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    branch: input.branch,
    jobRole: cleanJobRole,
  });

  const staffRef = input.existingStaffId
    ? doc(db, 'kitchenStaff', input.existingStaffId)
    : doc(collection(db, 'kitchenStaff'));
  const staffId = staffRef.id;
  const employeeId = `emp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const inviteRef = doc(db, 'staffInvitations', invitation.tokenHash);
  const expiresAtTs = Timestamp.fromMillis(invitation.expiresAtMs);

  const batch = writeBatch(db);

  if (!input.existingStaffId) {
    batch.set(staffRef, {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      branch: input.branch,
      jobRole: cleanJobRole,
      specialty: cleanSpecialty,
      skills: input.skills && input.skills.length > 0 ? input.skills : [cleanJobRole],
      experienceYears: input.experienceYears ?? 0,
      tierCakeExperience: Boolean(input.tierCakeExperience),
      completedOrdersCount: 0,
      maxActiveOrders: Math.min(Math.max(input.maxActiveOrders ?? 5, 1), 50),
      shift: cleanShift,
      status: 'off_duty',
      employmentStatus: 'Active',
      accountStatus: 'Pending Invitation',
      pendingInviteHash: invitation.tokenHash,
      inviteExpiresAt: expiresAtTs,
      lastInvitedAt: serverTimestamp(),
      currentEmployeeId: employeeId,
      linkedUid: '',
      mustChangePassword: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(staffRef, {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      branch: input.branch,
      jobRole: cleanJobRole,
      specialty: cleanSpecialty,
      shift: cleanShift,
      accountStatus: 'Pending Invitation',
      pendingInviteHash: invitation.tokenHash,
      inviteExpiresAt: expiresAtTs,
      lastInvitedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(inviteRef, {
    staffSlotId: staffId,
    currentEmployeeId: employeeId,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    branch: input.branch,
    jobRole: cleanJobRole,
    role: 'kitchen_staff',
    status: 'Pending Invitation',
    used: false,
    expiresAt: expiresAtTs,
    createdBy: input.ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  return { staffId, employeeId, invitation };
}

export async function resendStaffInvitation(
  staff: KitchenStaff,
  ownerUid: string
): Promise<SendInvitationApiResult> {
  const branch = (staff.branch || 'Nallur') as BakeryBranch;
  const jobRole = (staff.jobRole || staff.specialty || 'Kitchen Staff').trim();

  const invitation = await requestInvitationToken({
    name: staff.name,
    email: staff.email,
    phone: staff.phone || '',
    branch,
    jobRole,
  });

  const expiresAtTs = Timestamp.fromMillis(invitation.expiresAtMs);
  const batch = writeBatch(db);

  // Revoke previous pending invite so only the latest link works.
  if (staff.pendingInviteHash && /^[a-f0-9]{64}$/.test(staff.pendingInviteHash)) {
    const oldRef = doc(db, 'staffInvitations', staff.pendingInviteHash);
    const oldSnap = await getDoc(oldRef).catch(() => null);
    if (oldSnap && oldSnap.exists() && oldSnap.data()?.status === 'Pending Invitation') {
      batch.update(oldRef, {
        status: 'Revoked',
        used: true,
        updatedAt: serverTimestamp(),
      });
    }
  }

  const newInviteRef = doc(db, 'staffInvitations', invitation.tokenHash);
  batch.set(newInviteRef, {
    staffSlotId: staff.id,
    currentEmployeeId: staff.currentEmployeeId || '',
    name: staff.name,
    email: staff.email.trim().toLowerCase(),
    phone: staff.phone || '',
    branch,
    jobRole,
    role: 'kitchen_staff',
    status: 'Pending Invitation',
    used: false,
    expiresAt: expiresAtTs,
    createdBy: ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'kitchenStaff', staff.id), {
    pendingInviteHash: invitation.tokenHash,
    inviteExpiresAt: expiresAtTs,
    lastInvitedAt: serverTimestamp(),
    accountStatus: 'Pending Invitation',
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return invitation;
}

export async function fetchStaffInvitationByRawToken(rawToken: string): Promise<{
  tokenHash: string;
  invitation: StaffInvitation | null;
  reason?: 'invalid' | 'used' | 'revoked' | 'expired' | 'network';
}> {
  const clean = rawToken.trim();
  if (!clean || clean.length < 16 || clean.length > 200) {
    return { tokenHash: '', invitation: null, reason: 'invalid' };
  }
  const tokenHash = await sha256Hex(clean);
  let snap;
  try {
    snap = await getDoc(doc(db, 'staffInvitations', tokenHash));
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      (err instanceof Error &&
        (err.message.toLowerCase().includes('offline') ||
          err.message.toLowerCase().includes('network')))
    ) {
      return { tokenHash, invitation: null, reason: 'network' };
    }
    throw err;
  }
  if (!snap.exists()) {
    return { tokenHash, invitation: null, reason: 'invalid' };
  }
  const inv = { id: snap.id, ...snap.data() } as StaffInvitation;
  if (inv.status === 'Revoked') {
    return { tokenHash, invitation: inv, reason: 'revoked' };
  }
  if (inv.used || inv.status === 'Activated') {
    return { tokenHash, invitation: inv, reason: 'used' };
  }
  const expiresMs = inv.expiresAt?.toMillis?.() ?? 0;
  if (!expiresMs || expiresMs <= Date.now() || inv.status === 'Expired') {
    return { tokenHash, invitation: inv, reason: 'expired' };
  }
  if (!inv.email || !inv.staffSlotId) {
    return { tokenHash, invitation: inv, reason: 'invalid' };
  }
  return { tokenHash, invitation: inv };
}

export async function activateStaffInvitation(
  rawToken: string,
  password: string
): Promise<{ email: string; name: string; verificationSent: boolean }> {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  const checked = await fetchStaffInvitationByRawToken(rawToken);
  if (!checked.invitation || checked.reason) {
    if (checked.reason === 'network') {
      throw new Error('Could not reach Cake+ right now. Please check your internet connection and try again.');
    }
    if (checked.reason === 'used') {
      throw new Error('This invitation link has already been used. Please sign in at the Kitchen Staff login page.');
    }
    if (checked.reason === 'expired') {
      throw new Error('This invitation link has expired. Please ask the Cake+ Owner to resend your invitation.');
    }
    if (checked.reason === 'revoked') {
      throw new Error('This invitation link is no longer active. Please use the latest email from the Cake+ Owner.');
    }
    throw new Error('Invalid invitation link. Please check the URL sent by the Cake+ Owner.');
  }

  const inv = checked.invitation;
  const email = inv.email.trim().toLowerCase();

  staffActivationInProgress = true;
  let createdUid: string | null = null;
  let verificationSent = false;

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    createdUid = cred.user.uid;

    await updateProfile(cred.user, { displayName: inv.name }).catch(() => {});

    // Atomically mark invitation used, create kitchen_staff profile, and link kitchenStaff record.
    const batch = writeBatch(db);
    batch.update(doc(db, 'staffInvitations', checked.tokenHash), {
      used: true,
      status: 'Activated',
      activatedByUid: cred.user.uid,
      activatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', cred.user.uid), {
      uid: cred.user.uid,
      name: inv.name,
      email,
      phone: inv.phone || '',
      role: 'kitchen_staff',
      branch: inv.branch,
      jobRole: inv.jobRole,
      employmentStatus: 'Active',
      currentEmployeeId: inv.currentEmployeeId || '',
      staffSlotId: inv.staffSlotId,
      inviteHash: checked.tokenHash,
      joinedAt: serverTimestamp(),
      mustChangePassword: false,
      notifyNewProducts: false,
      notifyOrderUpdates: true,
      notifyReminders: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'kitchenStaff', inv.staffSlotId), {
      linkedUid: cred.user.uid,
      accountStatus: 'Active',
      employmentStatus: 'Active',
      status: 'active',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    try {
      await sendEmailVerification(cred.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }

    // Sign out so staff explicitly verifies email and signs in cleanly via Kitchen Staff login.
    await signOut(auth).catch(() => {});
    return { email, name: inv.name, verificationSent };
  } catch (err: unknown) {
    // If auth account was just created but Firestore batch failed, sign out to avoid leaving an unlinked session.
    if (createdUid) {
      await signOut(auth).catch(() => {});
    }
    const code = typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
    if (code === 'auth/email-already-in-use') {
      const existingErr = new Error(
        'An existing Cake+ account uses this email. Verify ownership below to convert it to Kitchen Staff.'
      );
      existingErr.name = 'ExistingAccountActivationError';
      throw existingErr;
    }
    if (code === 'auth/weak-password') {
      throw new Error('Please choose a stronger password with at least 8 characters.');
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password sign-in is disabled in Firebase Console. Please ask the administrator to enable it.'
      );
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('Network error. Please check your internet connection and try again.');
    }
    if (code === 'permission-denied') {
      throw new Error(
        'This invitation could not be linked to your staff slot (it may have been updated or replaced). Please ask the Cake+ Owner to click "Resend Invitation" and open the newest link.'
      );
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Unable to activate staff account. Please try again.');
  } finally {
    staffActivationInProgress = false;
  }
}

export interface ActivateExistingStaffInput {
  rawToken: string;
  method: 'password' | 'google';
  currentPassword?: string;
  newPassword?: string;
}

export async function activateExistingStaffInvitation(
  input: ActivateExistingStaffInput
): Promise<{
  email: string;
  name: string;
  branch: BakeryBranch;
  jobRole: string;
  convertedFromCustomer: boolean;
  passwordUpdated: boolean;
  verificationSent: boolean;
  alreadyKitchenStaff?: boolean;
  needsPasswordSetup?: boolean;
  passwordSetupEmailSent?: boolean;
}> {
  const newPass = (input.newPassword || '').trim();
  if (newPass && newPass.length < 8) {
    throw new Error('New Kitchen Staff password must be at least 8 characters long.');
  }
  if (input.method === 'password' && !(input.currentPassword || '')) {
    throw new Error('Please enter the current password for your existing account to verify ownership.');
  }

  const checked = await fetchStaffInvitationByRawToken(input.rawToken);
  if (!checked.invitation || checked.reason) {
    if (checked.reason === 'network') {
      throw new Error('Could not reach Cake+ right now. Please check your internet connection and try again.');
    }
    if (checked.reason === 'used') {
      throw new Error('This invitation link has already been used. Please sign in at Kitchen Staff Login.');
    }
    if (checked.reason === 'expired') {
      throw new Error('This invitation link has expired. Please ask the Cake+ Owner to resend your invitation.');
    }
    if (checked.reason === 'revoked') {
      throw new Error('This invitation link is no longer active. Please use the latest email from the Cake+ Owner.');
    }
    throw new Error('Invalid invitation link. Please check the URL sent by the Cake+ Owner.');
  }

  const inv = checked.invitation;
  const email = inv.email.trim().toLowerCase();

  staffActivationInProgress = true;
  let signedInUid: string | null = null;
  let passwordUpdated = false;
  let verificationSent = false;
  let convertedFromCustomer = false;

  try {
    const cred =
      input.method === 'google'
        ? await signInWithPopup(auth, googleProvider)
        : await signInWithEmailAndPassword(auth, email, input.currentPassword || '');
    signedInUid = cred.user.uid;

    const authedEmail = (cred.user.email || '').trim().toLowerCase();
    if (authedEmail !== email) {
      await signOut(auth).catch(() => {});
      throw new Error(
        `You signed in as ${authedEmail || 'a different account'}. Please verify ownership using ${email}.`
      );
    }

    const userRef = doc(db, 'users', cred.user.uid);
    const userSnap = await getDoc(userRef);
    const existingData = userSnap.exists() ? (userSnap.data() as Partial<UserProfile>) : null;
    const existingRole = existingData?.role || 'customer';

    if (existingRole === 'owner') {
      await signOut(auth).catch(() => {});
      throw new Error('Owner accounts cannot be converted to Kitchen Staff.');
    }

    // If the user wants a new private password, set/link it AFTER fresh authentication
    // and BEFORE consuming the single-use invitation token.
    const hadPasswordProvider = cred.user.providerData.some(
      (p) => p.providerId === 'password'
    );
    if (newPass) {
      if (hadPasswordProvider) {
        await updatePassword(cred.user, newPass);
      } else {
        const emailCred = EmailAuthProvider.credential(email, newPass);
        await linkWithCredential(cred.user, emailCred);
      }
      passwordUpdated = true;
    }

    const needsPasswordSetup = !hadPasswordProvider && !passwordUpdated;
    let passwordSetupEmailSent = false;

    // If already converted earlier (e.g., by Owner Dashboard), finish cleanly.
    if (existingRole === 'kitchen_staff' || existingRole === 'kitchen') {
      await updateProfile(cred.user, { displayName: inv.name }).catch(() => {});
      if (!cred.user.emailVerified) {
        try {
          await sendEmailVerification(cred.user);
          verificationSent = true;
        } catch {
          verificationSent = false;
        }
      }
      if (needsPasswordSetup) {
        try {
          await sendPasswordResetEmail(auth, email);
          passwordSetupEmailSent = true;
        } catch {
          passwordSetupEmailSent = false;
        }
      }
      await signOut(auth).catch(() => {});
      return {
        email,
        name: inv.name,
        branch: inv.branch,
        jobRole: inv.jobRole,
        convertedFromCustomer: false,
        passwordUpdated,
        verificationSent,
        alreadyKitchenStaff: true,
        needsPasswordSetup,
        passwordSetupEmailSent,
      };
    }

    await updateProfile(cred.user, { displayName: inv.name }).catch(() => {});

    // Atomically mark invitation Activated, convert users/{uid} preserving UID & order history,
    // and link the existing kitchenStaff slot with zero duplicates.
    const batch = writeBatch(db);
    batch.update(doc(db, 'staffInvitations', checked.tokenHash), {
      used: true,
      status: 'Activated',
      activatedByUid: cred.user.uid,
      activatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (userSnap.exists()) {
      batch.update(userRef, {
        name: inv.name,
        phone: inv.phone || existingData?.phone || '',
        dateOfBirth: '',
        role: 'kitchen_staff',
        branch: inv.branch,
        jobRole: inv.jobRole,
        employmentStatus: 'Active',
        currentEmployeeId: inv.currentEmployeeId || '',
        staffSlotId: inv.staffSlotId,
        inviteHash: checked.tokenHash,
        joinedAt: serverTimestamp(),
        mustChangePassword: false,
        notifyNewProducts: false,
        notifyOrderUpdates: true,
        notifyReminders: true,
        updatedAt: serverTimestamp(),
      });
      convertedFromCustomer = true;
    } else {
      batch.set(userRef, {
        uid: cred.user.uid,
        name: inv.name,
        email,
        phone: inv.phone || '',
        dateOfBirth: '',
        role: 'kitchen_staff',
        branch: inv.branch,
        jobRole: inv.jobRole,
        employmentStatus: 'Active',
        currentEmployeeId: inv.currentEmployeeId || '',
        staffSlotId: inv.staffSlotId,
        inviteHash: checked.tokenHash,
        joinedAt: serverTimestamp(),
        mustChangePassword: false,
        notifyNewProducts: false,
        notifyOrderUpdates: true,
        notifyReminders: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'kitchenStaff', inv.staffSlotId), {
      linkedUid: cred.user.uid,
      accountStatus: 'Active',
      employmentStatus: 'Active',
      status: 'active',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    if (!cred.user.emailVerified) {
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
    }

    if (needsPasswordSetup) {
      try {
        await sendPasswordResetEmail(auth, email);
        passwordSetupEmailSent = true;
      } catch {
        passwordSetupEmailSent = false;
      }
    }

    // Sign out cleanly so staff signs in via Kitchen Staff Login with a fresh kitchen_staff session.
    await signOut(auth).catch(() => {});
    return {
      email,
      name: inv.name,
      branch: inv.branch,
      jobRole: inv.jobRole,
      convertedFromCustomer,
      passwordUpdated,
      verificationSent,
      needsPasswordSetup,
      passwordSetupEmailSent,
    };
  } catch (err: unknown) {
    if (signedInUid) {
      await signOut(auth).catch(() => {});
    }
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/user-not-found'
    ) {
      throw new Error(
        'Incorrect current password. If you originally signed up with Google, use "Verify with Google" below, or click "Forgot current password?" to reset it first.'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('Please choose a stronger new password with at least 8 characters.');
    }
    if (code === 'auth/credential-already-in-use') {
      throw new Error('This password credential is already linked. Try leaving the new password blank or signing in with your existing password.');
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google verification was canceled before completion.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Your browser blocked the Google verification window. Please allow popups or open this link in Chrome/Safari and try again.');
    }
    if (code === 'auth/operation-not-supported-in-this-environment') {
      throw new Error('Google sign-in is not supported inside this in-app browser. Please open the invitation link in Chrome or Safari and try again.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('This domain is not yet authorized for Google sign-in in Firebase Authentication. Enter your existing password or ask the Cake+ Owner to add this domain in Firebase Console.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Too many failed attempts. Please wait a moment and try again.');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('Network error. Please check your internet connection and try again.');
    }
    if (code === 'permission-denied') {
      throw new Error(
        'This invitation could not be linked to your staff slot (it may have been replaced or already converted). Please ask the Cake+ Owner to resend your invitation.'
      );
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Unable to convert and activate your existing account. Please try again.');
  } finally {
    staffActivationInProgress = false;
  }
}

export async function toggleStaffAccountStatus(
  staff: KitchenStaff,
  action: 'deactivate' | 'reactivate'
): Promise<void> {
  const isDeactivating = action === 'deactivate';
  const cutoffSec = Math.floor(Date.now() / 1000) + 2;
  const batch = writeBatch(db);

  batch.update(doc(db, 'kitchenStaff', staff.id), {
    accountStatus: isDeactivating
      ? 'Deactivated'
      : staff.linkedUid
        ? 'Active'
        : 'Pending Invitation',
    employmentStatus: isDeactivating ? 'Inactive' : 'Active',
    status: isDeactivating ? 'off_duty' : 'active',
    ...(isDeactivating ? { sessionValidAfter: cutoffSec } : {}),
    updatedAt: serverTimestamp(),
  });

  if (staff.linkedUid) {
    batch.update(doc(db, 'users', staff.linkedUid), {
      employmentStatus: isDeactivating ? 'Inactive' : 'Active',
      ...(isDeactivating
        ? { sessionValidAfter: cutoffSec, accessRevokedAt: serverTimestamp() }
        : {}),
      updatedAt: serverTimestamp(),
    });
  }

  // If deactivating an unactivated invite, revoke the pending invitation link too.
  if (isDeactivating && staff.pendingInviteHash && /^[a-f0-9]{64}$/.test(staff.pendingInviteHash)) {
    const oldRef = doc(db, 'staffInvitations', staff.pendingInviteHash);
    const oldSnap = await getDoc(oldRef).catch(() => null);
    if (oldSnap && oldSnap.exists() && oldSnap.data()?.status === 'Pending Invitation') {
      batch.update(oldRef, {
        status: 'Revoked',
        used: true,
        updatedAt: serverTimestamp(),
      });
    }
  }

  await batch.commit();
}

export interface CreateKitchenReportInput {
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
}

export async function createKitchenReport(input: CreateKitchenReportInput): Promise<string> {
  const ref = await addDoc(collection(db, 'kitchenReports'), {
    reportType: input.reportType,
    severity: input.severity,
    title: input.title.trim(),
    description: input.description.trim(),
    branch: input.branch || '',
    orderId: input.orderId?.trim() || '',
    orderNumber: input.orderNumber?.trim() || '',
    itemName: input.itemName?.trim() || '',
    reportedByUid: input.reportedByUid,
    reportedByName: input.reportedByName.trim(),
    reportedByEmail: input.reportedByEmail.trim().toLowerCase(),
    reportedByEmployeeId: input.reportedByEmployeeId || '',
    status: 'open',
    ownerNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateKitchenReportStatus(
  reportId: string,
  status: KitchenReportStatus,
  ownerNote?: string
): Promise<void> {
  await updateDoc(doc(db, 'kitchenReports', reportId), {
    status,
    ...(ownerNote !== undefined ? { ownerNote: ownerNote.trim() } : {}),
    ...(status === 'resolved' ? { resolvedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export interface ConvertCustomerToStaffInput {
  existingUser: UserProfile;
  existingStaffSlot: KitchenStaff | null;
  name: string;
  phone: string;
  branch: BakeryBranch;
  jobRole: string;
  specialty?: string;
  shift?: string;
  skills?: string[];
  experienceYears?: number;
  tierCakeExperience?: boolean;
  maxActiveOrders?: number;
}

export interface ConvertCustomerToStaffResult {
  staffId: string;
  employeeId: string;
  reusedStaffSlot: boolean;
  sessionValidAfter: number;
  resetEmailSent: boolean;
  resetWarning?: string;
  consumedInvitationsCount: number;
}

export async function convertExistingCustomerToKitchenStaff(
  input: ConvertCustomerToStaffInput
): Promise<ConvertCustomerToStaffResult> {
  const { existingUser, existingStaffSlot } = input;
  if (existingUser.role === 'owner') {
    throw new Error('Owner accounts cannot be converted to Kitchen Staff.');
  }
  if (existingUser.role !== 'customer') {
    throw new Error('Only existing Customer accounts can be converted to Kitchen Staff here.');
  }

  const caller = auth.currentUser;
  if (!caller) {
    throw new Error('Please sign in as the Cake+ Owner to convert an account.');
  }

  const cleanName = input.name.trim();
  const cleanEmail = existingUser.email.trim().toLowerCase();
  const cleanPhone = input.phone.trim();
  const cleanJobRole = input.jobRole.trim();
  const cleanSpecialty = (input.specialty || cleanJobRole || 'Cake Preparation').trim();
  const cleanShift = (input.shift || 'Morning · 09:00 – 17:00').trim();
  const safeSkills =
    input.skills && input.skills.length > 0 ? input.skills : [cleanJobRole || 'Kitchen Staff'];

  // Ask server for authoritative sessionValidAfter cutoff and trigger official Firebase password reset email
  const idToken = await caller.getIdToken();
  const resp = await fetch('/api/staff/prepare-replacement', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      email: cleanEmail,
      sendReset: true,
    }),
  });
  const apiData = (await resp.json().catch(() => ({}))) as {
    sessionValidAfter?: number;
    resetEmailSent?: boolean;
    resetWarning?: string;
    error?: string;
  };
  if (!resp.ok || typeof apiData.sessionValidAfter !== 'number') {
    throw new Error(
      apiData.error || 'Unable to invalidate outdated sessions on the server. Please try again.'
    );
  }

  const sessionValidAfter = apiData.sessionValidAfter;
  const resetEmailSent = Boolean(apiData.resetEmailSent);
  const resetWarning = apiData.resetWarning;

  const staffRef = existingStaffSlot
    ? doc(db, 'kitchenStaff', existingStaffSlot.id)
    : doc(collection(db, 'kitchenStaff'));
  const staffId = staffRef.id;
  const employeeId =
    existingStaffSlot?.currentEmployeeId ||
    `emp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const batch = writeBatch(db);

  if (existingStaffSlot) {
    batch.update(staffRef, {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      branch: input.branch,
      jobRole: cleanJobRole,
      specialty: cleanSpecialty,
      skills: safeSkills,
      experienceYears: input.experienceYears ?? existingStaffSlot.experienceYears ?? 0,
      tierCakeExperience:
        input.tierCakeExperience ?? Boolean(existingStaffSlot.tierCakeExperience),
      maxActiveOrders: Math.min(Math.max(input.maxActiveOrders ?? 5, 1), 50),
      shift: cleanShift,
      status: 'active',
      employmentStatus: 'Active',
      accountStatus: 'Active',
      currentEmployeeId: employeeId,
      linkedUid: existingUser.uid,
      sessionValidAfter,
      mustChangePassword: !resetEmailSent,
      joinedAt: serverTimestamp(),
      ...(resetEmailSent ? { passwordResetSentAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(staffRef, {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      branch: input.branch,
      jobRole: cleanJobRole,
      specialty: cleanSpecialty,
      skills: safeSkills,
      experienceYears: input.experienceYears ?? 0,
      tierCakeExperience: Boolean(input.tierCakeExperience),
      completedOrdersCount: 0,
      maxActiveOrders: Math.min(Math.max(input.maxActiveOrders ?? 5, 1), 50),
      shift: cleanShift,
      status: 'active',
      employmentStatus: 'Active',
      accountStatus: 'Active',
      currentEmployeeId: employeeId,
      linkedUid: existingUser.uid,
      sessionValidAfter,
      mustChangePassword: !resetEmailSent,
      joinedAt: serverTimestamp(),
      ...(resetEmailSent ? { passwordResetSentAt: serverTimestamp() } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Convert existing user profile atomically — preserves UID, email, createdAt, and all existing orders/addresses.
  batch.update(doc(db, 'users', existingUser.uid), {
    name: cleanName,
    phone: cleanPhone,
    dateOfBirth: '',
    role: 'kitchen_staff',
    branch: input.branch,
    jobRole: cleanJobRole,
    employmentStatus: 'Active',
    currentEmployeeId: employeeId,
    staffSlotId: staffId,
    sessionValidAfter,
    mustChangePassword: !resetEmailSent,
    joinedAt: serverTimestamp(),
    notifyNewProducts: false,
    notifyOrderUpdates: true,
    notifyReminders: true,
    updatedAt: serverTimestamp(),
  });

  // Mark all matching pending invitations as Activated (used: true) using Owner-permitted fields only
  // so old single-use links cannot be reused after conversion.
  const handledInviteIds = new Set<string>();
  const inviteRefsToCheck: ReturnType<typeof doc>[] = [];
  if (
    existingStaffSlot?.pendingInviteHash &&
    /^[a-f0-9]{64}$/.test(existingStaffSlot.pendingInviteHash)
  ) {
    inviteRefsToCheck.push(doc(db, 'staffInvitations', existingStaffSlot.pendingInviteHash));
    handledInviteIds.add(existingStaffSlot.pendingInviteHash);
  }
  const byEmailSnap = await getDocs(
    query(collection(db, 'staffInvitations'), where('email', '==', cleanEmail))
  ).catch(() => null);
  let consumedInvitationsCount = 0;
  if (byEmailSnap) {
    byEmailSnap.forEach((d) => {
      if (!handledInviteIds.has(d.id) && d.data()?.status === 'Pending Invitation') {
        handledInviteIds.add(d.id);
        batch.update(d.ref, {
          status: 'Activated',
          used: true,
          updatedAt: serverTimestamp(),
        });
        consumedInvitationsCount += 1;
      }
    });
  }
  for (const ref of inviteRefsToCheck) {
    const snap = await getDoc(ref).catch(() => null);
    if (snap && snap.exists() && snap.data()?.status === 'Pending Invitation') {
      batch.update(ref, {
        status: 'Activated',
        used: true,
        updatedAt: serverTimestamp(),
      });
      consumedInvitationsCount += 1;
    }
  }

  await batch.commit();

  return {
    staffId,
    employeeId,
    reusedStaffSlot: Boolean(existingStaffSlot),
    sessionValidAfter,
    resetEmailSent,
    resetWarning,
    consumedInvitationsCount,
  };
}

export async function countPendingInvitationsForStaff(
  email: string,
  pendingInviteHash?: string
): Promise<number> {
  const cleanEmail = email.trim().toLowerCase();
  const ids = new Set<string>();
  if (pendingInviteHash && /^[a-f0-9]{64}$/.test(pendingInviteHash)) {
    const snap = await getDoc(doc(db, 'staffInvitations', pendingInviteHash)).catch(() => null);
    if (snap && snap.exists() && snap.data()?.status === 'Pending Invitation') {
      ids.add(snap.id);
    }
  }
  if (cleanEmail) {
    const qSnap = await getDocs(
      query(collection(db, 'staffInvitations'), where('email', '==', cleanEmail))
    ).catch(() => null);
    if (qSnap) {
      qSnap.forEach((d) => {
        if (d.data()?.status === 'Pending Invitation') {
          ids.add(d.id);
        }
      });
    }
  }
  return ids.size;
}

export function getResolvedStaffAccountStatus(staff: KitchenStaff): 'Pending Invitation' | 'Active' | 'Deactivated' {
  if (staff.employmentStatus === 'Inactive' || staff.accountStatus === 'Deactivated') {
    return 'Deactivated';
  }
  if (staff.accountStatus === 'Pending Invitation' && !staff.linkedUid) {
    return 'Pending Invitation';
  }
  if (staff.linkedUid) {
    return 'Active';
  }
  if (staff.accountStatus) {
    return staff.accountStatus;
  }
  return 'Pending Invitation';
}
