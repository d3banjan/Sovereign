import { createSignal, createEffect, Show } from 'solid-js';
import { recordKeystroke, getTypingMetrics } from '../../engine/typing-tracker';
import { classifyEmotion } from '../../engine/emotion-classifier';
import { setEmotion, currentEmotion } from '../../stores/emotion-store';
import { addNodes, updateNodeOpacity } from '../../stores/canvas-store';
import { parseTextToNodes } from '../../engine/text-parser';
import { BrainDumpRepository, NodeRepository } from '../../db/index';
import { showStatus } from '../StatusMessages';
import { therapeuticDelay, therapeuticMessage } from '../../engine/therapeutic-pause';
import type { BrainDumpEntry } from '../../types';
import type { Pipeline } from '../../orchestrator/pipeline';

interface BrainDumpInputProps {
  hasNodes: boolean;
  pipeline?: Pipeline;
}

export default function BrainDumpInput(props: BrainDumpInputProps) {
  const [text, setText] = createSignal('');
  const [isFocused, setIsFocused] = createSignal(false);
  let textareaRef: HTMLTextAreaElement | undefined;

  function autoResize() {
    if (!textareaRef) return;
    textareaRef.style.height = 'auto';
    textareaRef.style.height = `${Math.min(textareaRef.scrollHeight, 200)}px`;
  }

  function handleKeyDown(e: KeyboardEvent) {
    recordKeystroke(e.key === 'Backspace');

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitBrainDump();
    }
  }

  async function submitBrainDump() {
    const raw = text().trim();
    if (!raw) return;

    showStatus('Sketching connections...');

    const brainDumpId = crypto.randomUUID();

    // Classify emotion from current text + typing patterns
    const metrics = getTypingMetrics();
    const { state: emotion, confidence } = await classifyEmotion(raw, metrics.speed, metrics.backspaceRatio);
    setEmotion(emotion, confidence);

    // Therapeutic pause
    showStatus(therapeuticMessage(emotion));
    setText('');
    if (textareaRef) textareaRef.style.height = 'auto';
    await new Promise(r => setTimeout(r, therapeuticDelay(emotion)));

    // Parse into spatial nodes
    const nodes = parseTextToNodes(raw, 0, 0, emotion, brainDumpId);

    // Save brain dump entry
    const entry: BrainDumpEntry = {
      id: brainDumpId,
      rawText: raw,
      timestamp: Date.now(),
      emotion,
      nodeIds: nodes.map((n) => n.id),
    };

    // Add to canvas
    addNodes(nodes);

    // Animate nodes in
    for (const node of nodes) {
      const delay = 100 + Math.random() * 400;
      setTimeout(() => updateNodeOpacity(node.id, 1), delay);
    }

    // Persist
    BrainDumpRepository.save(entry).catch((e) => {
      console.error('[sanctuary] Failed to save brain dump:', e);
      showStatus(`Save failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    });
    NodeRepository.saveMany(nodes).catch((e) => {
      console.error('[sanctuary] Failed to save nodes:', e);
      showStatus(`Save failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    });

    // Fire-and-forget: run orchestration pipeline for agent processing
    if (props.pipeline) {
      props.pipeline.process(raw, emotion).catch((err) => {
        console.error('[sanctuary] Pipeline failed:', err);
        showStatus(`Agent pipeline failed: ${err instanceof Error ? err.message : 'unknown error'}`);
      });
    }

    // Fire-and-forget: generate and save embedding for semantic memory
    (async () => {
      try {
        const { generateEmbedding } = await import('../../services/embeddings');
        const { EmbeddingRepository } = await import('../../db/index');
        const embedding = await generateEmbedding(raw);
        await EmbeddingRepository.save({
          id: crypto.randomUUID(),
          brainDumpId,
          text: raw,
          embedding,
          createdAt: Date.now(),
        });
      } catch (err) {
        console.warn('Embedding generation failed:', err);
      }
    })();

    setTimeout(() => showStatus(''), 2000);
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: props.hasNodes ? '32px' : '50%',
        left: '50%',
        transform: props.hasNodes ? 'translateX(-50%)' : 'translate(-50%, 50%)',
        width: 'min(560px, 90vw)',
        'z-index': '100',
        transition: `all var(--transition-duration) var(--transition-easing)`,
      }}
    >
      <Show when={!props.hasNodes}>
        <div
          style={{
            'text-align': 'center',
            'margin-bottom': 'var(--space-lg)',
            'font-family': 'var(--font-serif)',
            'font-size': 'var(--font-size-h2)',
            color: 'var(--color-text-secondary)',
            'letter-spacing': 'var(--letter-spacing-wide)',
            opacity: '0.8',
            animation: 'fade-in-up 1200ms var(--transition-easing) forwards',
          }}
        >
          What are we untangling today?
        </div>
      </Show>
      <div
        style={{
          'background-color': 'var(--color-bg-secondary)',
          'border-radius': 'var(--radius-lg)',
          padding: 'var(--space-md)',
          transition: `all var(--transition-duration) var(--transition-easing)`,
          animation: isFocused() ? 'none' : `warm-glow var(--animation-breathe-speed) ease-in-out infinite`,
          border: `1px solid ${isFocused() ? 'var(--color-accent-dim)' : 'transparent'}`,
        }}
      >
        <textarea
          ref={textareaRef}
          value={text()}
          onInput={(e) => {
            setText(e.currentTarget.value);
            autoResize();
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={props.hasNodes ? 'Keep untangling...' : 'Start typing, or just let it spill...'}
          rows={1}
          style={{
            width: '100%',
            resize: 'none',
            'background-color': 'transparent',
            color: 'var(--color-text-primary)',
            'font-size': 'var(--font-size-body)',
            'line-height': 'var(--line-height-body)',
            border: 'none',
            outline: 'none',
            'font-family': 'var(--font-sans)',
          }}
        />
        <div
          style={{
            display: 'flex',
            'justify-content': 'space-between',
            'align-items': 'center',
            'margin-top': 'var(--space-xs)',
            'font-size': 'var(--font-size-xs)',
            color: 'var(--color-text-muted)',
          }}
        >
          <span style={{ opacity: text().length > 0 ? '1' : '0', transition: 'opacity 300ms' }}>
            enter to untangle
          </span>
          <span style={{ opacity: text().length > 0 ? '1' : '0', transition: 'opacity 300ms' }}>
            shift+enter for new line
          </span>
        </div>
      </div>
    </div>
  );
}
