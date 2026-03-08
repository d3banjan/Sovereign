import { createSignal, createRoot, Show, onCleanup } from 'solid-js';

const { statusMessage, setStatusMessage, statusVisible, setStatusVisible } = createRoot(() => {
  const [statusMessage, setStatusMessage] = createSignal<string | null>(null);
  const [statusVisible, setStatusVisible] = createSignal(false);
  return { statusMessage, setStatusMessage, statusVisible, setStatusVisible };
});

let hideTimer: ReturnType<typeof setTimeout> | null = null;

export function showStatus(message: string, durationMs: number = 3000): void {
  if (hideTimer) clearTimeout(hideTimer);

  setStatusMessage(message);
  // Small delay to trigger CSS transition
  requestAnimationFrame(() => setStatusVisible(true));

  hideTimer = setTimeout(() => {
    setStatusVisible(false);
    setTimeout(() => setStatusMessage(null), 600);
  }, durationMs);
}

export default function StatusMessages() {
  onCleanup(() => { if (hideTimer) clearTimeout(hideTimer); });

  return (
    <Show when={statusMessage()}>
      <div
        style={{
          position: 'fixed',
          bottom: '100px',
          left: '50%',
          transform: 'translateX(-50%)',
          'font-family': 'var(--font-sans)',
          'font-size': 'var(--font-size-small)',
          color: 'var(--color-text-muted)',
          'letter-spacing': 'var(--letter-spacing-wide)',
          'text-transform': 'lowercase',
          opacity: statusVisible() ? '1' : '0',
          transition: `opacity var(--transition-duration) var(--transition-easing)`,
          'pointer-events': 'none',
          'z-index': '50',
          'user-select': 'none',
        }}
      >
        {statusMessage()}
      </div>
    </Show>
  );
}
