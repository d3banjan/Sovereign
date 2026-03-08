import type { JSX } from 'solid-js';

export interface ChatMessageProps {
  text: string;
  tone: string;
  sourceAgent: string;
  timestamp: number;
  isFollowUp?: boolean;
  relatedNodeIds?: string[];
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}

export default function ChatMessage(props: ChatMessageProps): JSX.Element {
  const bubbleStyle = (): JSX.CSSProperties => ({
    padding: 'var(--space-sm) var(--space-md)',
    'border-radius': props.isFollowUp ? '12px 12px 12px 4px' : '12px 12px 4px 12px',
    background: props.isFollowUp
      ? 'var(--color-bg-tertiary, rgba(255,255,255,0.04))'
      : 'var(--color-bg-secondary)',
    border: props.isFollowUp
      ? '1px solid var(--color-accent, rgba(255,255,255,0.1))'
      : '1px solid rgba(255,255,255,0.06)',
    'max-width': '100%',
    'word-wrap': 'break-word',
    'overflow-wrap': 'break-word',
    transition: 'background var(--transition-duration, 300ms) var(--transition-easing, ease)',
  });

  const textStyle = (): JSX.CSSProperties => ({
    'font-family': 'var(--font-sans)',
    'font-size': 'var(--font-size-small, 13px)',
    'line-height': '1.55',
    color: props.isFollowUp
      ? 'var(--color-accent, var(--color-text-secondary))'
      : 'var(--color-text-primary)',
    margin: '0',
  });

  const metaStyle: JSX.CSSProperties = {
    display: 'flex',
    'align-items': 'center',
    gap: 'var(--space-xs, 4px)',
    'margin-top': 'var(--space-xs, 4px)',
    'font-family': 'var(--font-mono)',
    'font-size': '10px',
    color: 'var(--color-text-muted)',
    'letter-spacing': 'var(--letter-spacing-wide, 0.05em)',
    opacity: '0.7',
  };

  return (
    <div
      style={{
        display: 'flex',
        'flex-direction': 'column',
        gap: '2px',
        'padding-left': props.isFollowUp ? '12px' : '0',
      }}
    >
      <div style={bubbleStyle()}>
        {props.isFollowUp && (
          <span
            style={{
              display: 'inline-block',
              'margin-right': 'var(--space-xs, 4px)',
              'font-size': '14px',
              opacity: '0.6',
              'vertical-align': 'middle',
            }}
            aria-hidden="true"
          >
            ?
          </span>
        )}
        <p style={textStyle()}>{props.text}</p>
      </div>
      <div style={metaStyle}>
        <span>{props.sourceAgent}</span>
        <span aria-hidden="true">{'·'}</span>
        <span>{formatTime(props.timestamp)}</span>
        {props.tone && (
          <>
            <span aria-hidden="true">{'·'}</span>
            <span>{props.tone}</span>
          </>
        )}
      </div>
    </div>
  );
}
