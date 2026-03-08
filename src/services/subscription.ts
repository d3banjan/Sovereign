import { isTauri } from '../db/database';

// -- Types ------------------------------------------------------------------

export interface SubscriptionStatus {
  active: boolean;
  trial: boolean;
  daysRemaining: number;
}

// -- Constants ---------------------------------------------------------------

const TRIAL_DURATION_DAYS = 5;
const TRIAL_START_KEY = 'trial_start';
const SUBSCRIPTION_ACTIVE_KEY = 'subscription_active';

/** Placeholder — replace with real Stripe Checkout URL once configured. */
const STRIPE_CHECKOUT_URL = 'https://checkout.stripe.com/placeholder';

/** Placeholder — replace with real verification endpoint. */
const VERIFY_ENDPOINT = 'https://api.sovereign-sanctuary.app/verify-subscription';

// -- Store access (mirrors api-key-store.ts pattern) -------------------------

let storeInstance: any = null;

async function getStore() {
  if (storeInstance) return storeInstance;

  if (isTauri()) {
    const { Store } = await import('@tauri-apps/plugin-store');
    storeInstance = await Store.load('settings.json');
  } else {
    // Browser / test fallback
    storeInstance = {
      async get(key: string) {
        const raw = localStorage.getItem(`sanctuary_setting_${key}`);
        if (raw === null) return null;
        try {
          return JSON.parse(raw);
        } catch {
          return raw;
        }
      },
      async set(key: string, value: unknown) {
        localStorage.setItem(`sanctuary_setting_${key}`, JSON.stringify(value));
      },
      async delete(key: string) {
        localStorage.removeItem(`sanctuary_setting_${key}`);
      },
      async save() {},
    };
  }
  return storeInstance;
}

// -- Helpers -----------------------------------------------------------------

async function ensureTrialStart(): Promise<number> {
  const store = await getStore();
  const existing = await store.get(TRIAL_START_KEY);
  if (typeof existing === 'number' && existing > 0) {
    return existing;
  }
  const now = Date.now();
  await store.set(TRIAL_START_KEY, now);
  if (store.save) await store.save();
  return now;
}

function daysBetween(a: number, b: number): number {
  return Math.floor((b - a) / (1000 * 60 * 60 * 24));
}

// -- Public API --------------------------------------------------------------

/**
 * Returns the number of full days remaining in the 5-day free trial.
 * Returns 0 if the trial has expired.
 */
export async function getTrialDaysRemaining(): Promise<number> {
  const trialStart = await ensureTrialStart();
  const elapsed = daysBetween(trialStart, Date.now());
  const remaining = TRIAL_DURATION_DAYS - elapsed;
  return Math.max(0, remaining);
}

/**
 * Checks whether the user has an active subscription or is still within
 * the free trial window.
 */
export async function checkSubscription(): Promise<SubscriptionStatus> {
  const store = await getStore();

  // Check explicit subscription flag first
  const subscriptionActive = await store.get(SUBSCRIPTION_ACTIVE_KEY);
  if (subscriptionActive === true) {
    return { active: true, trial: false, daysRemaining: 0 };
  }

  // Fall back to trial check
  const daysRemaining = await getTrialDaysRemaining();
  const inTrial = daysRemaining > 0;

  return {
    active: inTrial,
    trial: inTrial,
    daysRemaining,
  };
}

/**
 * Opens the Stripe Checkout page in the user's default browser.
 */
export async function startCheckout(): Promise<void> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-shell');
    await open(STRIPE_CHECKOUT_URL);
  } else {
    window.open(STRIPE_CHECKOUT_URL, '_blank');
  }
}

/**
 * Verifies a completed Stripe Checkout session by calling the backend
 * verification endpoint. On success, persists the subscription flag locally.
 */
export async function verifySubscription(sessionId: string): Promise<boolean> {
  const response = await fetch(`${VERIFY_ENDPOINT}?session_id=${encodeURIComponent(sessionId)}`);

  if (!response.ok) {
    throw new Error(
      `Subscription verification failed: ${response.status} ${response.statusText}`
    );
  }

  const data = await response.json();
  const verified = data?.active === true;

  if (verified) {
    const store = await getStore();
    await store.set(SUBSCRIPTION_ACTIVE_KEY, true);
    if (store.save) await store.save();
  }

  return verified;
}
