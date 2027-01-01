import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface FirebaseConfigFile {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseConfigFile {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseConfigFile;
  } catch {
    return {};
  }
}

const FIREBASE_CFG = loadFirebaseConfig();
const FIREBASE_WEB_API_KEY = FIREBASE_CFG.apiKey || '';
const FIREBASE_PROJECT_ID = FIREBASE_CFG.projectId || '';
const FIRESTORE_DATABASE_ID = FIREBASE_CFG.firestoreDatabaseId || '(default)';
const BOOTSTRAPPED_OWNER_EMAIL = 'krishnamani744@gmail.com';

interface RazorpayConfigState {
  configured: boolean;
  mode: 'test';
  keyId: string | null;
  keySecret: string | null;
  blockedLiveKey: boolean;
}

function getRazorpayConfig(): RazorpayConfigState {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  if (!keyId || !keySecret) {
    return {
      configured: false,
      mode: 'test',
      keyId: null,
      keySecret: null,
      blockedLiveKey: false,
    };
  }

  // Strictly block live merchant keys during development / test mode setup.
  if (!keyId.startsWith('rzp_test_')) {
    return {
      configured: false,
      mode: 'test',
      keyId: null,
      keySecret: null,
      blockedLiveKey: true,
    };
  }

  return {
    configured: true,
    mode: 'test',
    keyId,
    keySecret,
    blockedLiveKey: false,
  };
}

interface VerifiedCaller {
  uid: string;
  email: string;
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096 || !FIREBASE_WEB_API_KEY) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user.email || !user.emailVerified) return null;
    return { uid: user.localId, email: user.email };
  } catch {
    return null;
  }
}

async function isVerifiedOwnerCaller(req: Request, caller: VerifiedCaller): Promise<boolean> {
  if (caller.email.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase()) {
    return true;
  }
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ') || !FIREBASE_PROJECT_ID) return false;
  const idToken = authHeader.slice(7).trim();
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/admins/${encodeURIComponent(
      caller.uid
    )}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

interface PaymentSession {
  razorpayOrderId: string;
  appOrderId: string;
  orderNumber: string;
  uid: string;
  amountPaise: number;
  currency: 'INR';
  status: 'created' | 'verified';
  verifiedPaymentId?: string;
  createdAtMs: number;
}

// Track server-created Razorpay test orders to validate ownership, amount, and prevent replay.
const paymentSessions = new Map<string, PaymentSession>();
const MAX_SESSIONS = 1000;

function pruneOldSessions(): void {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [id, session] of paymentSessions.entries()) {
    if (session.createdAtMs < cutoff) {
      paymentSessions.delete(id);
    }
  }
  if (paymentSessions.size > MAX_SESSIONS) {
    const firstKey = paymentSessions.keys().next().value;
    if (firstKey) paymentSessions.delete(firstKey);
  }
}

function safeTimingEqualHex(expectedHex: string, receivedHex: string): boolean {
  if (!expectedHex || !receivedHex) return false;
  if (!/^[a-fA-F0-9]+$/.test(expectedHex) || !/^[a-fA-F0-9]+$/.test(receivedHex)) {
    return false;
  }
  const a = Buffer.from(expectedHex.toLowerCase(), 'hex');
  const b = Buffer.from(receivedHex.toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

// Public config check (never returns secret key)
app.get('/api/payments/razorpay/config', (_req: Request, res: Response) => {
  const cfg = getRazorpayConfig();
  if (cfg.blockedLiveKey) {
    res.status(403).json({
      configured: false,
      mode: 'test',
      keyId: null,
      error: 'Live Razorpay keys are blocked. Configure Test Mode (rzp_test_) credentials only.',
    });
    return;
  }
  res.json({
    configured: cfg.configured,
    mode: 'test',
    keyId: cfg.keyId,
  });
});

// Create a Razorpay Test Mode order for a signed-in user
app.post('/api/payments/razorpay/create-order', async (req: Request, res: Response) => {
  const cfg = getRazorpayConfig();
  if (cfg.blockedLiveKey) {
    res.status(403).json({
      error: 'Live Razorpay keys are disabled. Only rzp_test_ Test Mode keys are allowed.',
    });
    return;
  }
  if (!cfg.configured || !cfg.keyId || !cfg.keySecret) {
    res.status(503).json({
      error: 'Online payment is currently unavailable.',
    });
    return;
  }

  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Please sign in with a verified account to pay online.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const amountRupees = Number(body.amountRupees);
  const appOrderId = typeof body.appOrderId === 'string' ? body.appOrderId.trim() : '';
  const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';

  if (
    !Number.isFinite(amountRupees) ||
    amountRupees < 1 ||
    amountRupees > 500000 ||
    !/^[a-zA-Z0-9_-]{4,128}$/.test(appOrderId) ||
    !/^[a-zA-Z0-9_-]{2,32}$/.test(orderNumber)
  ) {
    res.status(400).json({ error: 'Invalid payment order amount or order reference.' });
    return;
  }

  const amountPaise = Math.round(amountRupees * 100);
  const basicAuth = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');

  try {
    const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: orderNumber.slice(0, 40),
        notes: {
          appOrderId,
          orderNumber,
          environment: 'test_mode',
          customerUid: caller.uid,
        },
      }),
    });

    const rzpJson = (await rzpResp.json()) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };

    if (!rzpResp.ok || !rzpJson.id || typeof rzpJson.amount !== 'number') {
      res.status(502).json({
        error: rzpJson.error?.description || 'Unable to create Razorpay test order.',
      });
      return;
    }

    pruneOldSessions();
    paymentSessions.set(rzpJson.id, {
      razorpayOrderId: rzpJson.id,
      appOrderId,
      orderNumber,
      uid: caller.uid,
      amountPaise: rzpJson.amount,
      currency: 'INR',
      status: 'created',
      createdAtMs: Date.now(),
    });

    res.json({
      razorpayOrderId: rzpJson.id,
      amount: rzpJson.amount,
      currency: rzpJson.currency || 'INR',
      keyId: cfg.keyId,
      mode: 'test',
    });
  } catch {
    res.status(502).json({ error: 'Could not reach Razorpay Test Mode API. Please try again.' });
  }
});

// Verify Razorpay payment signature + server-side payment status before marking paid
app.post('/api/payments/razorpay/verify', async (req: Request, res: Response) => {
  const cfg = getRazorpayConfig();
  if (cfg.blockedLiveKey || !cfg.configured || !cfg.keyId || !cfg.keySecret) {
    res.status(503).json({
      verified: false,
      error: 'Razorpay Test Mode credentials are not configured on the server.',
    });
    return;
  }

  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ verified: false, error: 'Authentication required for verification.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const appOrderId = typeof body.appOrderId === 'string' ? body.appOrderId.trim() : '';
  const razorpayOrderId =
    typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
  const razorpayPaymentId =
    typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
  const razorpaySignature =
    typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

  if (
    !/^order_[a-zA-Z0-9]+$/.test(razorpayOrderId) ||
    !/^pay_[a-zA-Z0-9]+$/.test(razorpayPaymentId) ||
    !/^[a-fA-F0-9]{64}$/.test(razorpaySignature) ||
    !/^[a-zA-Z0-9_-]{4,128}$/.test(appOrderId)
  ) {
    res.status(400).json({ verified: false, error: 'Invalid payment verification payload.' });
    return;
  }

  const session = paymentSessions.get(razorpayOrderId);
  if (!session) {
    res.status(404).json({
      verified: false,
      error: 'Payment session not found or expired. Please contact Cake+ if amount was debited.',
    });
    return;
  }
  if (session.uid !== caller.uid || session.appOrderId !== appOrderId) {
    res.status(403).json({ verified: false, error: 'Payment session does not match this order.' });
    return;
  }
  if (session.status === 'verified' && session.verifiedPaymentId === razorpayPaymentId) {
    res.json({
      verified: true,
      mode: 'test',
      razorpayOrderId,
      razorpayPaymentId,
      amountPaise: session.amountPaise,
    });
    return;
  }

  // 1. Cryptographic HMAC-SHA256 signature verification
  const expectedSignature = crypto
    .createHmac('sha256', cfg.keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (!safeTimingEqualHex(expectedSignature, razorpaySignature)) {
    res.status(400).json({
      verified: false,
      error: 'Payment signature verification failed. Order remains unpaid.',
    });
    return;
  }

  // 2. Confirm payment status, order binding, and exact amount directly with Razorpay API
  const basicAuth = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
  try {
    const payResp = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`,
      {
        headers: { Authorization: `Basic ${basicAuth}` },
      }
    );
    if (!payResp.ok) {
      res.status(502).json({
        verified: false,
        error: 'Unable to confirm payment status with Razorpay. Order remains unpaid.',
      });
      return;
    }

    const payment = (await payResp.json()) as {
      id?: string;
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };

    const validStatus = payment.status === 'captured' || payment.status === 'authorized';
    if (
      payment.id !== razorpayPaymentId ||
      payment.order_id !== razorpayOrderId ||
      payment.amount !== session.amountPaise ||
      payment.currency !== 'INR' ||
      !validStatus
    ) {
      res.status(400).json({
        verified: false,
        error: 'Payment details did not match this order or payment was not completed.',
      });
      return;
    }

    session.status = 'verified';
    session.verifiedPaymentId = razorpayPaymentId;

    res.json({
      verified: true,
      mode: 'test',
      razorpayOrderId,
      razorpayPaymentId,
      amountPaise: session.amountPaise,
      paymentStatus: payment.status,
    });
  } catch {
    res.status(502).json({
      verified: false,
      error: 'Could not reach Razorpay to confirm payment. Order remains unpaid.',
    });
  }
});

// Admin-only endpoint to provision a Kitchen Staff Firebase Auth account without signing out the Admin
app.post('/api/staff/create-account', async (req: Request, res: Response) => {
  if (!FIREBASE_WEB_API_KEY) {
    res.status(500).json({ error: 'Firebase configuration is missing on the server.' });
    return;
  }

  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required. Please sign in as Cake+ Admin.' });
    return;
  }

  const ownerAllowed = await isVerifiedOwnerCaller(req, caller);
  if (!ownerAllowed) {
    res.status(403).json({ error: 'Only the Cake+ Admin/Owner can create Kitchen Staff accounts.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Please provide a staff name between 2 and 100 characters.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    res.status(400).json({ error: 'Please provide a valid staff email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Please provide a password between 8 and 128 characters.' });
    return;
  }

  try {
    const signUpResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(
        FIREBASE_WEB_API_KEY
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          displayName: name,
          returnSecureToken: true,
        }),
      }
    );

    const signUpJson = (await signUpResp.json()) as {
      localId?: string;
      idToken?: string;
      error?: { message?: string };
    };

    if (!signUpResp.ok || !signUpJson.localId || !signUpJson.idToken) {
      const msg = signUpJson.error?.message || '';
      if (msg.includes('EMAIL_EXISTS')) {
        res.status(409).json({
          error:
            'An account with this email address already exists in Firebase Authentication. Use a different personal email address, or link the existing user account if they should have Kitchen Staff access.',
        });
        return;
      }
      if (msg.includes('INVALID_EMAIL')) {
        res.status(400).json({ error: 'Please enter a valid personal email address.' });
        return;
      }
      if (msg.includes('WEAK_PASSWORD')) {
        res.status(400).json({
          error: 'Password is too weak. Please choose a stronger password with at least 8 characters.',
        });
        return;
      }
      if (msg.includes('OPERATION_NOT_ALLOWED')) {
        res.status(400).json({
          error:
            'Email/Password sign-in is disabled in Firebase Console. Enable Email/Password under Authentication → Sign-in method, then try again.',
        });
        return;
      }
      res.status(400).json({ error: msg || 'Unable to create Kitchen Staff login account.' });
      return;
    }

    // Set display name & send email verification link
    await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${encodeURIComponent(
        FIREBASE_WEB_API_KEY
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: signUpJson.idToken,
          displayName: name,
          returnSecureToken: false,
        }),
      }
    ).catch(() => {});

    let verificationSent = false;
    try {
      const verifyResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(
          FIREBASE_WEB_API_KEY
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestType: 'VERIFY_EMAIL',
            idToken: signUpJson.idToken,
          }),
        }
      );
      verificationSent = verifyResp.ok;
    } catch {
      verificationSent = false;
    }

    res.status(201).json({
      uid: signUpJson.localId,
      email,
      name,
      verificationSent,
      sessionValidAfter: Math.floor(Date.now() / 1000),
    });
  } catch {
    res.status(502).json({ error: 'Could not reach Firebase Authentication service.' });
  }
});

// Helper to send an official Firebase Password Reset email (never stores plain-text passwords)
async function sendFirebasePasswordResetEmail(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(
      FIREBASE_WEB_API_KEY
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: 'PASSWORD_RESET',
        email,
      }),
    }
  );
  if (!resp.ok) {
    const json = (await resp.json().catch(() => ({}))) as { error?: { message?: string } };
    return { ok: false, error: json.error?.message || 'Unable to send password reset email.' };
  }
  return { ok: true };
}

// Admin-only endpoint to trigger a secure Firebase password-reset email for a staff member
app.post('/api/staff/send-password-reset', async (req: Request, res: Response) => {
  if (!FIREBASE_WEB_API_KEY) {
    res.status(500).json({ error: 'Firebase configuration is missing on the server.' });
    return;
  }

  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required. Please sign in as Cake+ Admin.' });
    return;
  }

  const ownerAllowed = await isVerifiedOwnerCaller(req, caller);
  if (!ownerAllowed) {
    res.status(403).json({ error: 'Only the Cake+ Admin/Owner can reset staff passwords.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    res.status(400).json({ error: 'Please provide a valid staff email address.' });
    return;
  }

  try {
    const result = await sendFirebasePasswordResetEmail(email);
    if (!result.ok) {
      res.status(400).json({
        error: result.error?.includes('EMAIL_NOT_FOUND')
          ? 'No Firebase login account found for this email yet.'
          : result.error || 'Could not send password reset email.',
      });
      return;
    }
    res.json({
      sent: true,
      email,
      serverTimeSec: Math.floor(Date.now() / 1000),
    });
  } catch {
    res.status(502).json({ error: 'Could not reach Firebase Authentication service.' });
  }
});

// Admin-only endpoint to issue server-side session lockout cutoff + official password reset email during employee replacement
app.post('/api/staff/prepare-replacement', async (req: Request, res: Response) => {
  if (!FIREBASE_WEB_API_KEY) {
    res.status(500).json({ error: 'Firebase configuration is missing on the server.' });
    return;
  }

  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required. Please sign in as Cake+ Admin.' });
    return;
  }

  const ownerAllowed = await isVerifiedOwnerCaller(req, caller);
  if (!ownerAllowed) {
    res.status(403).json({ error: 'Only the Cake+ Admin/Owner can replace staff members.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const sendReset = body.sendReset !== false;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    res.status(400).json({ error: 'Please provide a valid staff email address.' });
    return;
  }

  // Server-authoritative cutoff slightly ahead of current second so any existing auth_time is strictly rejected
  const sessionValidAfter = Math.floor(Date.now() / 1000) + 2;
  let resetEmailSent = false;
  let resetWarning: string | undefined;

  if (sendReset) {
    try {
      const result = await sendFirebasePasswordResetEmail(email);
      resetEmailSent = result.ok;
      if (!result.ok) {
        resetWarning = result.error?.includes('EMAIL_NOT_FOUND')
          ? 'This employee record is not linked to a Firebase login account yet. Create or link a login before issuing a password reset email.'
          : result.error || 'Password reset email could not be sent.';
      }
    } catch {
      resetWarning = 'Could not reach Firebase Auth to send password reset email.';
    }
  }

  res.json({
    ok: true,
    email,
    sessionValidAfter,
    resetEmailSent,
    resetWarning,
    serverTimeIso: new Date().toISOString(),
  });
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getBranchDisplayLabel(branch: string): string {
  if (branch === 'Sathya Colony') return 'Sathya Colony East';
  return branch;
}

function isPrivatePreviewHost(baseUrl: string): boolean {
  try {
    const { hostname } = new URL(baseUrl);
    const lower = hostname.toLowerCase();
    return (
      lower === 'localhost' ||
      lower === '127.0.0.1' ||
      lower === '0.0.0.0' ||
      /^ais-dev-[a-z0-9-]+\./i.test(lower)
    );
  } catch {
    return false;
  }
}

function resolvePublicBaseUrl(req: Request): {
  baseUrl: string;
  isPrivatePreviewUrl: boolean;
  publicUrlWarning?: string;
} {
  const publicEnvUrl = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  const appEnvUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');

  let baseUrl = '';
  if (/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/.*)?$/.test(publicEnvUrl)) {
    baseUrl = publicEnvUrl;
  } else if (/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/.*)?$/.test(appEnvUrl)) {
    baseUrl = appEnvUrl;
  } else {
    const host = (req.get('host') || '').trim();
    const safeHost = /^[a-zA-Z0-9.-]+(:\d+)?$/.test(host) ? host : `localhost:${PORT}`;
    const proto = req.protocol === 'https' ? 'https' : 'http';
    baseUrl = `${proto}://${safeHost}`;
  }

  const isPrivatePreviewUrl = isPrivatePreviewHost(baseUrl);
  const publicUrlWarning = isPrivatePreviewUrl
    ? 'This link currently points to a private development preview URL (ais-dev / localhost) that requires the owner’s AI Studio session. Publish the app first (or set PUBLIC_APP_URL to your live public domain) before sending invitation links to staff.'
    : undefined;

  return { baseUrl, isPrivatePreviewUrl, publicUrlWarning };
}

// Owner-only endpoint to create a single-use expiring Kitchen Staff invitation token
// Only the SHA-256 token hash is returned for Firestore storage; passwords are never handled here.
app.post('/api/staff/send-invitation', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required. Please sign in as Cake+ Owner.' });
    return;
  }

  const ownerAllowed = await isVerifiedOwnerCaller(req, caller);
  if (!ownerAllowed) {
    res.status(403).json({ error: 'Only the Cake+ Owner can invite Kitchen Staff.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const branch = typeof body.branch === 'string' ? body.branch.trim() : '';
  const jobRole = typeof body.jobRole === 'string' ? body.jobRole.trim() : '';

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Please provide a full name between 2 and 100 characters.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    res.status(400).json({ error: 'Please provide a valid personal email address.' });
    return;
  }
  if (phone && (phone.length < 7 || phone.length > 32)) {
    res.status(400).json({ error: 'Please provide a valid phone number.' });
    return;
  }
  if (!['Nallur', 'Pooluvapatti', 'Sathya Colony'].includes(branch)) {
    res.status(400).json({ error: 'Please select a valid Cake+ branch.' });
    return;
  }
  if (jobRole.length < 2 || jobRole.length > 100) {
    res.status(400).json({ error: 'Please specify a job role or designation.' });
    return;
  }

  // Generate 256-bit random token and store only its SHA-256 digest in Firestore
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAtMs = Date.now() + 72 * 60 * 60 * 1000; // 72 hours
  const expiresAtIso = new Date(expiresAtMs).toISOString();
  const { baseUrl, isPrivatePreviewUrl, publicUrlWarning } = resolvePublicBaseUrl(req);
  // Use path + query string (not #hash) so redirects and email/mobile link proxies never drop the token.
  const activationUrl = `${baseUrl}/activate-staff?token=${encodeURIComponent(rawToken)}`;
  const branchLabel = getBranchDisplayLabel(branch);

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const emailFrom = (process.env.EMAIL_FROM || '').trim();
  let emailSent = false;
  let emailWarning: string | undefined;

  if (resendApiKey && emailFrom) {
    try {
      const safeName = escapeHtml(name);
      const safeBranch = escapeHtml(branchLabel);
      const safeRole = escapeHtml(jobRole);
      const safeUrl = escapeHtml(activationUrl);
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; background: #FFF7F8; padding: 28px; border-radius: 20px; border: 1px solid #F4C4CF; color: #303030;">
          <h2 style="margin: 0 0 8px; color: #E34F4D; font-size: 24px;">Welcome to Cake+!</h2>
          <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6;">
            Hello ${safeName}, you have been invited to join the Cake+ Kitchen team as <strong>${safeRole}</strong> at our <strong>${safeBranch}</strong> branch.
          </p>
          <p style="margin: 0 0 22px; font-size: 14px; line-height: 1.6;">
            Use the button below to activate your account and privately create your own password. This invitation link works once and expires in 72 hours.
          </p>
          <a href="${safeUrl}" style="display: inline-block; background: #E34F4D; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 999px;">
            Activate Staff Account
          </a>
          <p style="margin: 22px 0 0; font-size: 12px; color: #666;">
            If you were not expecting this invitation, you can safely ignore this email.
          </p>
        </div>
      `;
      const text = [
        `Hello ${name},`,
        '',
        `You have been invited to join Cake+ as ${jobRole} at our ${branchLabel} branch.`,
        `Activate your account and create your own password using this single-use link (expires in 72 hours):`,
        activationUrl,
        '',
        'If you were not expecting this invitation, you can safely ignore this email.',
      ].join('\n');

      const mailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [email],
          subject: `Activate your Cake+ Kitchen Staff account (${branchLabel})`,
          html,
          text,
        }),
      });
      if (mailResp.ok) {
        emailSent = true;
      } else {
        emailWarning = 'Invitation created, but the email provider rejected the delivery. Share the one-time activation link manually or verify RESEND_API_KEY and EMAIL_FROM.';
      }
    } catch {
      emailWarning = 'Invitation created, but the email service could not be reached. Share the one-time activation link manually.';
    }
  } else {
    emailWarning = 'Automatic email delivery is not configured yet (set RESEND_API_KEY and EMAIL_FROM). Share the single-use activation link below directly with the staff member.';
  }

  res.status(201).json({
    tokenHash,
    activationUrl,
    expiresAtIso,
    expiresAtMs,
    emailSent,
    emailWarning,
    isPrivatePreviewUrl,
    publicUrlWarning,
  });
});

function sanitizeHttpImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function formatInrAmount(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

// Owner-only endpoint to deliver New Product Alert emails via Resend.
// Returns real Resend acceptance counts only; safely reports configured: false when env vars are missing.
app.post('/api/products/send-new-product-emails', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required. Please sign in as Cake+ Owner.' });
    return;
  }

  const ownerAllowed = await isVerifiedOwnerCaller(req, caller);
  if (!ownerAllowed) {
    res.status(403).json({ error: 'Only the Cake+ Owner can send New Product Alert emails.' });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
  const productName = typeof body.productName === 'string' ? body.productName.trim().slice(0, 140) : '';
  const productPrice = Number(body.productPrice);
  const productSection = body.productSection === 'cakes' ? 'cakes' : 'products';
  const safeImageUrl = sanitizeHttpImageUrl(body.productImage);
  const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];

  if (!productId || productId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(productId)) {
    res.status(400).json({ error: 'Invalid productId.' });
    return;
  }
  if (!productName) {
    res.status(400).json({ error: 'productName is required.' });
    return;
  }
  if (!Number.isFinite(productPrice) || productPrice < 0 || productPrice > 100000) {
    res.status(400).json({ error: 'Invalid productPrice.' });
    return;
  }
  if (rawRecipients.length > 50) {
    res.status(400).json({ error: 'Send at most 50 recipients per batch.' });
    return;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const seenEmails = new Set<string>();
  const validRecipients: Array<{ email: string; name: string }> = [];
  let skippedInvalidCount = 0;

  for (const item of rawRecipients) {
    const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawEmail = typeof rec.email === 'string' ? rec.email.trim().toLowerCase() : '';
    const rawName = typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : '';
    if (!rawEmail || rawEmail.length > 160 || !emailRegex.test(rawEmail)) {
      skippedInvalidCount += 1;
      continue;
    }
    if (seenEmails.has(rawEmail)) {
      continue;
    }
    seenEmails.add(rawEmail);
    validRecipients.push({ email: rawEmail, name: rawName || 'Valued Customer' });
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const emailFrom = (process.env.EMAIL_FROM || '').trim();

  if (!resendApiKey || !emailFrom) {
    res.json({
      configured: false,
      provider: 'resend',
      accepted: false,
      sentCount: 0,
      failedCount: 0,
      skippedInvalidCount,
      message:
        'Email delivery is disabled because RESEND_API_KEY and/or EMAIL_FROM is not configured on the server.',
    });
    return;
  }

  if (validRecipients.length === 0) {
    res.json({
      configured: true,
      provider: 'resend',
      accepted: false,
      sentCount: 0,
      failedCount: 0,
      skippedInvalidCount,
      message: 'No valid recipient email addresses in this batch.',
    });
    return;
  }

  const { baseUrl, isPrivatePreviewUrl } = resolvePublicBaseUrl(req);
  const productUrl = `${baseUrl}/${productSection}`;
  const formattedPrice = formatInrAmount(productPrice);
  const safeProductName = escapeHtml(productName);
  const safeProductUrl = escapeHtml(productUrl);
  const safePrice = escapeHtml(formattedPrice);
  const imageBlock = safeImageUrl
    ? `<div style="margin: 0 0 18px; border-radius: 14px; overflow: hidden; background: #ffffff; border: 1px solid #F4C4CF;">
         <img src="${escapeHtml(safeImageUrl)}" alt="${safeProductName}" style="display: block; width: 100%; max-height: 280px; object-fit: cover;" />
       </div>`
    : '';

  let sentCount = 0;
  let failedCount = 0;
  let lastErrorMessage = '';

  const sendOne = async (recipient: { email: string; name: string }): Promise<void> => {
    const safeGreetingName = escapeHtml(recipient.name);
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; background: #FFF7F8; padding: 28px; border-radius: 20px; border: 1px solid #F4C4CF; color: #303030;">
        <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #E34F4D;">New at Cake+</p>
        <h2 style="margin: 0 0 14px; color: #303030; font-size: 24px; line-height: 1.25;">${safeProductName}</h2>
        ${imageBlock}
        <p style="margin: 0 0 10px; font-size: 15px; line-height: 1.55;">
          Hi ${safeGreetingName}, we just added <strong>${safeProductName}</strong> to our bakery menu for <strong>${safePrice}</strong>.
        </p>
        <p style="margin: 0 0 22px; font-size: 14px; line-height: 1.55; color: #4A4A4A;">
          Freshly made and ready to explore. Visit Cake+ to check flavours, weights, availability, and place your order.
        </p>
        <a href="${safeProductUrl}" style="display: inline-block; background: #E34F4D; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 999px;">
          View on Cake+
        </a>
        <p style="margin: 24px 0 0; font-size: 11px; color: #6E6E6E; line-height: 1.5;">
          You received this email because you opted in to New Product Alerts in your Cake+ customer account. You can update this preference anytime in your account settings.
        </p>
      </div>
    `;
    const text = [
      `Hi ${recipient.name},`,
      '',
      `New at Cake+: ${productName} (${formattedPrice})`,
      `View product details and order at: ${productUrl}`,
      '',
      'You received this email because you opted in to New Product Alerts in your Cake+ customer account.',
    ].join('\n');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const mailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [recipient.email],
          subject: `New at Cake+: ${productName}`,
          html,
          text,
        }),
        signal: controller.signal,
      });

      if (!mailResp.ok) {
        failedCount += 1;
        lastErrorMessage = `Resend rejected delivery (HTTP ${mailResp.status}). Verify RESEND_API_KEY, EMAIL_FROM, and sender domain.`;
        return;
      }

      const payload = (await mailResp.json().catch(() => null)) as Record<string, unknown> | null;
      if (payload && typeof payload.id === 'string' && payload.id.trim().length > 0) {
        sentCount += 1;
      } else {
        failedCount += 1;
        lastErrorMessage = 'Resend returned an unexpected response without a message ID.';
      }
    } catch {
      failedCount += 1;
      lastErrorMessage = 'Could not reach Resend email service before timeout.';
    } finally {
      clearTimeout(timer);
    }
  };

  // Send in small concurrent groups of 5 to avoid bursting provider rate limits
  for (let i = 0; i < validRecipients.length; i += 5) {
    const slice = validRecipients.slice(i, i + 5);
    await Promise.all(slice.map((r) => sendOne(r)));
  }

  let message = '';
  if (sentCount > 0 && failedCount === 0) {
    message = `Accepted by Resend for ${sentCount} recipient(s).`;
  } else if (sentCount > 0 && failedCount > 0) {
    message = `Accepted ${sentCount}, failed ${failedCount}. ${lastErrorMessage}`.trim();
  } else {
    message = lastErrorMessage || 'Resend did not accept any emails in this batch.';
  }
  if (isPrivatePreviewUrl && sentCount > 0) {
    message = `${message} Note: product link uses a preview URL; set PUBLIC_APP_URL to your live domain.`;
  }

  res.json({
    configured: true,
    provider: 'resend',
    accepted: sentCount > 0,
    sentCount,
    failedCount,
    skippedInvalidCount,
    message: message.slice(0, 380),
  });
});

async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cake+ server running on http://localhost:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

void startServer();
