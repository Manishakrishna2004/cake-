import { auth } from './firebase';

interface RazorpayConfigResponse {
  configured: boolean;
  mode: 'test';
  keyId: string | null;
  error?: string;
}

interface RazorpayCreateOrderResponse {
  razorpayOrderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
  mode?: 'test';
  error?: string;
}

interface RazorpayVerifyResponse {
  verified: boolean;
  mode?: 'test';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  error?: string;
}

interface RazorpaySuccessHandlerArgs {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureEvent {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: 'payment.failed', handler: (response: RazorpayFailureEvent) => void) => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayCheckoutInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export type RazorpayFlowResult =
  | {
      outcome: 'paid';
      razorpayOrderId: string;
      razorpayPaymentId: string;
    }
  | {
      outcome: 'cancelled';
      razorpayOrderId: string;
    }
  | {
      outcome: 'failed';
      razorpayOrderId?: string;
      reason: string;
    };

let checkoutScriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (checkoutScriptPromise) {
    return checkoutScriptPromise;
  }
  checkoutScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      checkoutScriptPromise = null;
      reject(new Error('Could not load Razorpay Checkout script. Check your internet connection.'));
    };
    document.body.appendChild(script);
  });
  return checkoutScriptPromise;
}

export async function fetchRazorpayConfig(): Promise<RazorpayConfigResponse> {
  try {
    const resp = await fetch('/api/payments/razorpay/config');
    const data = (await resp.json()) as RazorpayConfigResponse;
    return data;
  } catch {
    return {
      configured: false,
      mode: 'test',
      keyId: null,
      error: 'Payment server is currently unavailable.',
    };
  }
}

export async function runRazorpayTestCheckout(params: {
  appOrderId: string;
  orderNumber: string;
  amountRupees: number;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
}): Promise<RazorpayFlowResult> {
  const user = auth.currentUser;
  if (!user) {
    return { outcome: 'failed', reason: 'Please sign in before starting online payment.' };
  }

  let idToken: string;
  try {
    idToken = await user.getIdToken();
  } catch {
    return { outcome: 'failed', reason: 'Unable to verify your login session. Please sign in again.' };
  }

  // 1. Load official Razorpay Standard Checkout SDK
  try {
    await loadRazorpayCheckoutScript();
  } catch (err) {
    return {
      outcome: 'failed',
      reason: err instanceof Error ? err.message : 'Unable to load Razorpay Checkout.',
    };
  }

  if (!window.Razorpay) {
    return { outcome: 'failed', reason: 'Razorpay Checkout failed to initialize.' };
  }

  // 2. Ask backend to create a Razorpay Test Mode order
  let created: RazorpayCreateOrderResponse;
  try {
    const resp = await fetch('/api/payments/razorpay/create-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        appOrderId: params.appOrderId,
        orderNumber: params.orderNumber,
        amountRupees: params.amountRupees,
      }),
    });
    created = (await resp.json()) as RazorpayCreateOrderResponse;
    if (!resp.ok || !created.razorpayOrderId || !created.keyId || typeof created.amount !== 'number') {
      return {
        outcome: 'failed',
        reason: created.error || 'Could not initialize Razorpay test payment.',
      };
    }
  } catch {
    return { outcome: 'failed', reason: 'Could not reach the payment server. Please try again.' };
  }

  const razorpayOrderId = created.razorpayOrderId;

  // 3. Open Razorpay Standard Checkout modal and handle success / failure / dismissal
  return new Promise<RazorpayFlowResult>((resolve) => {
    let settled = false;
    const finish = (res: RazorpayFlowResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const rzp = new window.Razorpay!({
      key: created.keyId,
      amount: created.amount,
      currency: created.currency || 'INR',
      name: 'Cake Plus (Test Mode)',
      description: `Order #${params.orderNumber} — Test Payment`,
      image: 'https://cakeplus.in/wp-content/uploads/2026/03/cropped-cropped-Cake_Favicon_48x48-px-192x192.png',
      order_id: razorpayOrderId,
      prefill: {
        name: params.customerName,
        email: params.customerEmail,
        contact: params.customerPhone || '',
      },
      notes: {
        appOrderId: params.appOrderId,
        orderNumber: params.orderNumber,
        mode: 'TEST_MODE_ONLY',
      },
      theme: {
        color: '#E34F4D',
      },
      modal: {
        ondismiss: () => {
          finish({ outcome: 'cancelled', razorpayOrderId });
        },
      },
      handler: async (response: RazorpaySuccessHandlerArgs) => {
        // 4. Verify signature and payment capture status strictly on the backend
        try {
          const freshToken = await user.getIdToken();
          const verifyResp = await fetch('/api/payments/razorpay/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${freshToken}`,
            },
            body: JSON.stringify({
              appOrderId: params.appOrderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyData = (await verifyResp.json()) as RazorpayVerifyResponse;
          if (!verifyResp.ok || !verifyData.verified || !verifyData.razorpayPaymentId) {
            finish({
              outcome: 'failed',
              razorpayOrderId,
              reason: verifyData.error || 'Payment verification failed on server. Order remains unpaid.',
            });
            return;
          }
          finish({
            outcome: 'paid',
            razorpayOrderId: verifyData.razorpayOrderId || razorpayOrderId,
            razorpayPaymentId: verifyData.razorpayPaymentId,
          });
        } catch {
          finish({
            outcome: 'failed',
            razorpayOrderId,
            reason: 'Could not verify payment signature with server. Order remains unpaid.',
          });
        }
      },
    });

    rzp.on('payment.failed', (evt: RazorpayFailureEvent) => {
      finish({
        outcome: 'failed',
        razorpayOrderId,
        reason: evt.error?.description || evt.error?.reason || 'Payment failed in Razorpay Checkout.',
      });
    });

    rzp.open();
  });
}
