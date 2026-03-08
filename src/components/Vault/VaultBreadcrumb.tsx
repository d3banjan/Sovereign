import { For, Show } from 'solid-js';

interface VaultBreadcrumbProps {
  path: string;
  onNavigate?: (path: string) => void;
}

export default function VaultBreadcrumb(props: VaultBreadcrumbProps) {
  const segments = () => {
    const parts = props.path.split('/').filter(Boolean);
    return parts.map((name, i) => ({
      name,
      path: '/' + parts.slice(0, i + 1).join('/'),
    }));
  };

  return (
    <Show when={props.path && props.path !== '/'}>
      <div
        style={{
          position: 'fixed',
          top: '0',
          left: '0',
          right: '0',
          height: '32px',
          display: 'flex',
          'align-items': 'center',
          'padding-left': 'var(--space-lg)',
          'padding-right': 'var(--space-lg)',
          'background-color': 'var(--color-bg-secondary)',
          'border-bottom': '1px solid var(--color-bg-surface)',
          'z-index': '90',
          'font-family': 'var(--font-sans)',
          'font-size': 'var(--font-size-xs)',
          'letter-spacing': 'var(--letter-spacing-wide)',
          color: 'var(--color-text-muted)',
          gap: '0',
          opacity: '0.85',
        }}
      >
        <span
          style={{
            cursor: props.onNavigate ? 'pointer' : 'default',
            transition: 'color 200ms',
          }}
          onClick={() => props.onNavigate?.('/')}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--color-text-secondary)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = 'var(--color-text-muted)';
          }}
        >
          /
        </span>
        <For each={segments()}>
          {(segment, index) => (
            <>
              <Show when={index() > 0}>
                <span
                  style={{
                    margin: '0 4px',
                    color: 'var(--color-text-muted)',
                    opacity: '0.5',
                  }}
                >
                  /
                </span>
              </Show>
              <span
                style={{
                  cursor: props.onNavigate ? 'pointer' : 'default',
                  transition: 'color 200ms',
                  color:
                    index() === segments().length - 1
                      ? 'var(--color-text-secondary)'
                      : 'var(--color-text-muted)',
                }}
                onClick={() => props.onNavigate?.(segment.path)}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = 'var(--color-accent)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color =
                    index() === segments().length - 1
                      ? 'var(--color-text-secondary)'
                      : 'var(--color-text-muted)';
                }}
              >
                {segment.name}
              </span>
            </>
          )}
        </For>
      </div>
    </Show>
  );
}
