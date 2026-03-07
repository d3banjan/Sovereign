import { Show, createSignal } from 'solid-js';
import { canvasState, removeNode, addNode } from '../../stores/canvas-store';
import { executeCommand } from '../../engine/undo-manager';
import { NodeRepository } from '../../db/index';
import type { SpatialNode } from '../../types';

interface NodeDetailProps {
  nodeId: string | null;
  onClose: () => void;
  onSynthesize?: () => void;
}

export default function NodeDetail(props: NodeDetailProps) {
  const [showControls, setShowControls] = createSignal(false);

  const selectedNode = () => {
    if (!props.nodeId) return null;
    return canvasState.nodes.find((n) => n.id === props.nodeId) || null;
  };

  function handleDelete() {
    const node = selectedNode();
    if (!node) return;
    const nodeCopy = { ...node };

    executeCommand({
      execute: () => {
        removeNode(nodeCopy.id);
        NodeRepository.softDelete(nodeCopy.id).catch(console.error);
      },
      undo: () => {
        addNode(nodeCopy);
      },
      description: 'removed thought',
    });

    props.onClose();
  }

  function formatTime(ts: number): string {
    const d = new Date(ts);
    const hours = d.getHours();
    const mins = d.getMinutes().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'pm' : 'am';
    return `${hours % 12 || 12}:${mins} ${ampm}`;
  }

  return (
    <Show when={selectedNode()}>
      {(node) => (
        <div
          onMouseEnter={() => setShowControls(true)}
          onMouseLeave={() => setShowControls(false)}
          style={{
            position: 'fixed',
            top: '24px',
            right: '24px',
            width: '320px',
            'max-height': '400px',
            'background-color': 'var(--color-bg-secondary)',
            'border-radius': 'var(--radius-lg)',
            padding: 'var(--space-lg)',
            'z-index': '200',
            animation: 'fade-in-up 400ms var(--transition-easing) forwards',
            border: '1px solid var(--color-bg-surface)',
            overflow: 'auto',
          }}
        >
          <div
            style={{
              'font-size': 'var(--font-size-body)',
              'line-height': 'var(--line-height-body)',
              color: 'var(--color-text-primary)',
              'margin-bottom': 'var(--space-md)',
              'user-select': 'text',
            }}
          >
            {node().text}
          </div>
          <div
            style={{
              'font-size': 'var(--font-size-xs)',
              color: 'var(--color-text-muted)',
              'letter-spacing': 'var(--letter-spacing-wide)',
              'margin-bottom': 'var(--space-md)',
            }}
          >
            {formatTime(node().createdAt)} · {node().emotionAtCreation}
          </div>
          <Show when={showControls()}>
            <div
              style={{
                display: 'flex',
                gap: 'var(--space-sm)',
                animation: 'fade-in 200ms ease forwards',
              }}
            >
              <button
                onClick={handleDelete}
                style={{
                  padding: 'var(--space-xs) var(--space-md)',
                  'border-radius': 'var(--radius-sm)',
                  'font-size': 'var(--font-size-xs)',
                  color: 'var(--color-text-muted)',
                  cursor: 'pointer',
                  'letter-spacing': 'var(--letter-spacing-wide)',
                  transition: 'color 200ms',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-text-primary)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-text-muted)')}
              >
                release
              </button>
              <Show when={props.onSynthesize}>
                <button
                  onClick={props.onSynthesize}
                  style={{
                    padding: 'var(--space-xs) var(--space-md)',
                    'border-radius': 'var(--radius-sm)',
                    'font-size': 'var(--font-size-xs)',
                    color: 'var(--color-accent-dim)',
                    cursor: 'pointer',
                    'letter-spacing': 'var(--letter-spacing-wide)',
                    transition: 'color 200ms',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-accent)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-accent-dim)')}
                >
                  find threads
                </button>
              </Show>
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
}
