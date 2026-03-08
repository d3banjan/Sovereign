import { createSignal, createResource, Show, type JSX } from 'solid-js';
import { checkSubscription, startCheckout, type SubscriptionStatus } from '~/services/subscription';

interface PaymentGateProps {
  children: JSX.Element;
}

const DEFAULT_STATUS: SubscriptionStatus = { active: true, trial: true, daysRemaining: 5 };

export default function PaymentGate(props: PaymentGateProps) {
  const [status] = createResource<SubscriptionStatus>(checkSubscription, {
    initialValue: DEFAULT_STATUS,
  });
  const [checkingOut, setCheckingOut] = createSignal(false);

  async function handleCheckout() {
    setCheckingOut(true);
    try {
      await startCheckout();
    } catch (err) {
      console.error('Failed to open checkout:', err);
      throw err;
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <>
      {/* Loading state -- let the app through while we check */}
      <Show when={!status.loading} fallback={props.children}>

        {/* Trial banner -- gentle reminder when trial is active */}
        <Show when={status()?.trial && status()?.active}>
          <div style={trialBannerStyle}>
            <span>
              {status()!.daysRemaining} day{status()!.daysRemaining === 1 ? '' : 's'} left in your
              free trial
            </span>
          </div>
        </Show>

        {/* Main gate decision */}
        <Show
          when={status()?.active}
          fallback={<Paywall onCheckout={handleCheckout} loading={checkingOut()} />}
        >
          {props.children}
        </Show>

      </Show>
    </>
  );
}

// ---------------------------------------------------------------------------
// Paywall sub-component
// ---------------------------------------------------------------------------

interface PaywallProps {
  onCheckout: () => void;
  loading: boolean;
}

function Paywall(props: PaywallProps) {
  return (
    <div style={overlayStyle}>
      <div style={cardStyle}>
        <h2 style={headingStyle}>your sanctuary needs your support</h2>

        <p style={bodyStyle}>
          Your free trial has ended. To keep your cognitive sanctuary running,
          a small contribution keeps the lights on.
        </p>

        <div style={priceStyle}>
          <span style={priceAmountStyle}>$1</span>
          <span style={priceUnitStyle}>/month</span>
        </div>

        <button
          onClick={() => props.onCheckout()}
          disabled={props.loading}
          style={buttonStyle}
          onMouseEnter={(e) => {
            e.currentTarget.style.opacity = '1';
            e.currentTarget.style.transform = 'translateY(-1px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.opacity = '0.9';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          {props.loading ? 'opening checkout...' : 'continue with subscription'}
        </button>

        <p style={footnoteStyle}>
          You will be redirected to Stripe's secure checkout page.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Styles (inline, matching app theme via CSS custom properties)
// ---------------------------------------------------------------------------

const trialBannerStyle: JSX.CSSProperties = {
  position: 'fixed',
  top: '0',
  left: '0',
  right: '0',
  'text-align': 'center',
  padding: '6px 0',
  'font-size': 'var(--font-size-xs, 12px)',
  'letter-spacing': 'var(--letter-spacing-wide, 0.05em)',
  color: 'var(--color-text-muted, #999)',
  'background-color': 'var(--color-bg-secondary, rgba(0,0,0,0.3))',
  'z-index': '9999',
  'pointer-events': 'none',
};

const overlayStyle: JSX.CSSProperties = {
  position: 'fixed',
  inset: '0',
  display: 'flex',
  'align-items': 'center',
  'justify-content': 'center',
  'background-color': 'var(--color-bg, #0a0a0a)',
  'z-index': '10000',
};

const cardStyle: JSX.CSSProperties = {
  'max-width': '400px',
  width: '90%',
  padding: '48px 36px',
  'border-radius': 'var(--radius-lg, 16px)',
  'background-color': 'var(--color-bg-secondary, #141414)',
  border: '1px solid var(--color-border, rgba(255,255,255,0.06))',
  'text-align': 'center',
};

const headingStyle: JSX.CSSProperties = {
  margin: '0 0 16px 0',
  'font-family': 'var(--font-display, "Playfair Display", serif)',
  'font-size': 'var(--font-size-lg, 20px)',
  'font-weight': '400',
  color: 'var(--color-text-primary, #e0e0e0)',
  'line-height': '1.4',
};

const bodyStyle: JSX.CSSProperties = {
  margin: '0 0 32px 0',
  'font-size': 'var(--font-size-sm, 14px)',
  color: 'var(--color-text-secondary, #aaa)',
  'line-height': '1.6',
};

const priceStyle: JSX.CSSProperties = {
  margin: '0 0 32px 0',
  display: 'flex',
  'align-items': 'baseline',
  'justify-content': 'center',
  gap: '4px',
};

const priceAmountStyle: JSX.CSSProperties = {
  'font-family': 'var(--font-display, "Playfair Display", serif)',
  'font-size': '48px',
  'font-weight': '400',
  color: 'var(--color-accent, #7c6f9f)',
};

const priceUnitStyle: JSX.CSSProperties = {
  'font-size': 'var(--font-size-sm, 14px)',
  color: 'var(--color-text-muted, #888)',
};

const buttonStyle: JSX.CSSProperties = {
  display: 'inline-block',
  padding: '12px 32px',
  'border-radius': 'var(--radius-full, 9999px)',
  border: 'none',
  background: 'var(--color-accent, #7c6f9f)',
  color: 'var(--color-bg, #0a0a0a)',
  'font-size': 'var(--font-size-sm, 14px)',
  'font-weight': '500',
  'letter-spacing': 'var(--letter-spacing-wide, 0.05em)',
  cursor: 'pointer',
  opacity: '0.9',
  transition: 'opacity 200ms, transform 200ms',
};

const footnoteStyle: JSX.CSSProperties = {
  margin: '20px 0 0 0',
  'font-size': '11px',
  color: 'var(--color-text-muted, #666)',
};
