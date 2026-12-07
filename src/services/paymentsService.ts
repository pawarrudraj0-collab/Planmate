import { isSupabaseConfigured, supabase } from '../lib/supabase';

const rawRazorpayKey = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;
export const razorpayPublicKeyId: string | null = rawRazorpayKey?.trim() || null;

export const isRazorpayLiveConfigured: boolean = Boolean(
  isSupabaseConfigured && supabase && razorpayPublicKeyId
);

export interface CreateOrderResponse {
  order_id: string;
  amount_paise: number;
  currency: string;
  key_id: string;
}

export interface VerifyPaymentPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => {
    open: () => void;
    on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
  };
}

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    const win = window as RazorpayWindow;
    if (win.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function isHoldExpired(holdExpiresAt?: string | null): boolean {
  if (!holdExpiresAt) return false;
  return new Date(holdExpiresAt).getTime() <= Date.now();
}

export async function createRazorpayOrder(
  planId: string,
  holdExpiresAt?: string | null
): Promise<{ data: CreateOrderResponse | null; error: string | null }> {
  if (isHoldExpired(holdExpiresAt)) {
    return {
      data: null,
      error: 'Your 15-minute seat hold has expired. Please request to join again.',
    };
  }
  if (!supabase) {
    return { data: null, error: 'Supabase client is not configured.' };
  }

  const { data, error } = await supabase.functions.invoke<CreateOrderResponse>(
    'create-razorpay-order',
    {
      body: { plan_id: planId },
    }
  );

  if (error || !data) {
    return {
      data: null,
      error: error?.message ?? 'Could not initialize Razorpay order.',
    };
  }

  return { data, error: null };
}

export async function verifyRazorpayPayment(
  payload: VerifyPaymentPayload
): Promise<{ verified: boolean; error: string | null }> {
  if (!supabase) {
    return { verified: false, error: 'Supabase client is not configured.' };
  }

  const { data, error } = await supabase.functions.invoke<{
    verified: boolean;
    status: string;
    participant_status?: string;
  }>('verify-razorpay-payment', {
    body: payload,
  });

  if (error || !data?.verified) {
    return {
      verified: false,
      error: error?.message ?? 'Payment signature verification failed.',
    };
  }

  return { verified: true, error: null };
}

export async function openRazorpayCheckout(options: {
  order: CreateOrderResponse;
  planTitle: string;
  userEmail?: string | null;
  userName?: string | null;
  onVerified: () => Promise<void> | void;
  onError: (message: string) => void;
  onDismiss?: () => void;
}): Promise<void> {
  const loaded = await loadRazorpayScript();
  const win = window as RazorpayWindow;

  if (!loaded || !win.Razorpay) {
    options.onError('Could not load Razorpay Checkout script. Check your network connection.');
    return;
  }

  const instance = new win.Razorpay({
    key: options.order.key_id || razorpayPublicKeyId,
    amount: options.order.amount_paise,
    currency: options.order.currency,
    name: 'PlanMate',
    description: options.planTitle,
    order_id: options.order.order_id,
    prefill: {
      name: options.userName ?? '',
      email: options.userEmail ?? '',
    },
    theme: {
      color: '#153E35',
    },
    modal: {
      ondismiss: () => {
        options.onDismiss?.();
      },
    },
    handler: async (response: VerifyPaymentPayload) => {
      const verification = await verifyRazorpayPayment(response);
      if (!verification.verified) {
        options.onError(verification.error ?? 'Payment verification failed.');
        return;
      }
      await options.onVerified();
    },
  });

  instance.on('payment.failed', (res) => {
    options.onError(res.error?.description ?? 'Razorpay payment failed or was declined.');
  });

  instance.open();
}
