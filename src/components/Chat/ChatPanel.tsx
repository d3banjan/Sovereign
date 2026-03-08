import { For, Show, createEffect, onCleanup, type JSX } from 'solid-js';
import ChatMessage from './ChatMessage';

export interface ChatMessageData {
  id: string;
  text: string;
  tone: string;
  sourceAgent: string;
  timestamp: number;
  isFollowUp?: boolean;
  relatedNodeIds?: string[];
}

export interface ChatPanelProps {
  messages: ChatMessageData[];
  visible: boolean;
  position?: 'right' | 'bottom';
}

export default function ChatPanel(props: ChatPanelProps): JSX.Element {
  let scrollRef: HTMLDivElement | undefined;

  // Auto-scroll to bottom when messages change
  createEffect(() => {
    const _count = props.messages.length;
    if (scrollRef) {
      requestAnimationFrame(() => {
        scrollRef!.scrollTop = scrollRef!.scrollHeight;
      });
    }
  });

  const pos = () => props.position ?? 'right';

  const containerStyle = (): JSX.CSSProperties => {
    const isRight = pos() === 'right';
    const isVisible = props.visible;

    const base: JSX.CSSProperties = {
      position: 'fixed',
      'z-index': '200',
      background: 'var(--color-bg-primary, #0a0a0f)',
      'border-color': 'rgba(255,255,255,0.06)',
      'border-style': 'solid',
      'border-width': '0',
      display: 'flex',
      'flex-direction': 'column',
      transition: 'transform 300ms var(--transition-easing, cubic-bezier(0.4, 0, 0.2, 1)), opacity 300ms var(--transition-easing, cubic-bezier(0.4, 0, 0.2, 1))',
      opacity: isVisible ? '1' : '0',
      'pointer-events': isVisible ? 'auto' : 'none',
    };

    if (isRight) {
      return {
        ...base,
        top: '0',
        right: '0',
        bottom: '0',
        width: '340px',
        'border-left-width': '1px',
        transform: isVisible ? 'translateX(0)' : 'translateX(100%)',
      };
    }

    // bottom drawer
    return {
      ...base,
      left: '0',
      right: '0',
      bottom: '0',
      height: '260px',
      'border-top-width': '1px',
      transform: isVisible ? 'translateY(0)' : 'translateY(100%)',
    };
  };

  const headerStyle: JSX.CSSProperties = {
    padding: 'var(--space-sm, 8px) var(--space-md, 16px)',
    'font-family': 'var(--font-sans)',
    'font-size': 'var(--font-size-xs, 11px)',
    'letter-spacing': 'var(--letter-spacing-wide, 0.05em)',
    'text-transform': 'lowercase',
    color: 'var(--color-text-muted)',
    'border-bottom': '1px solid rgba(255,255,255,0.06)',
    'flex-shrink': '0',
    'user-select': 'none',
  };

  const scrollAreaStyle: JSX.CSSProperties = {
    flex: '1',
    'overflow-y': 'auto',
    'overflow-x': 'hidden',
    padding: 'var(--space-md, 16px)',
    display: 'flex',
    'flex-direction': 'column',
    gap: 'var(--space-md, 16px)',
  };

  const emptyStyle: JSX.CSSProperties = {
    'font-family': 'var(--font-sans)',
    'font-size': 'var(--font-size-small, 13px)',
    color: 'var(--color-text-muted)',
    opacity: '0.5',
    'text-align': 'center',
    'margin-top': 'var(--space-lg, 24px)',
    'user-select': 'none',
  };

  return (
    <div style={containerStyle()} data-testid="chat-panel">
      <div style={headerStyle}>sanctuary chat</div>
      <div ref={scrollRef} style={scrollAreaStyle}>
        <Show
          when={props.messages.length > 0}
          fallback={<div style={emptyStyle}>no messages yet</div>}
        >
          <For each={props.messages}>
            {(msg) => (
              <ChatMessage
                text={msg.text}
                tone={msg.tone}
                sourceAgent={msg.sourceAgent}
                timestamp={msg.timestamp}
                isFollowUp={msg.isFollowUp}
                relatedNodeIds={msg.relatedNodeIds}
              />
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}
