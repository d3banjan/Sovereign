import { createSignal, createMemo, Show, onMount, onCleanup } from 'solid-js';
import { SpatialCanvas, BrainDumpInput, NodeDetail, RadialMenu } from './Canvas';
import SettingsPanel from './Settings/SettingsPanel';
import StatusMessages from './StatusMessages';
import DoodleTrail from './Doodle/DoodleTrail';
import { canvasState, selectNode, addConnections } from '../stores/canvas-store';
import { currentEmotion } from '../stores/emotion-store';
import { getApiKey } from '../services/api-key-store';
import { synthesizeConnections } from '../services/synthesis';
import { ConnectionRepository, EmbeddingRepository } from '../db/index';
import { showStatus } from './StatusMessages';
import { undo, redo } from '../engine/undo-manager';
import { generateEmbedding, findSimilar } from '../services/embeddings';
import { invoke } from '@tauri-apps/api/core';
import { createPipeline } from '../orchestrator/pipeline';
import { createCanvasEventReducer } from '../stores/canvas-event-reducer';
import { VaultSidebar, VaultBreadcrumb } from './Vault';

export default function Workspace() {
  const [showSettings, setShowSettings] = createSignal(false);
  const [showVaults, setShowVaults] = createSignal(false);
  const [currentVaultPath, setCurrentVaultPath] = createSignal('');
  const [selectedNode, setSelectedNode] = createSignal<string | null>(null);
  const [toolbarVisible, setToolbarVisible] = createSignal(false);

  // Orchestration pipeline
  const reducer = createCanvasEventReducer();
  const pipeline = createPipeline(reducer);

  // Show toolbar after first brain dump
  const hasNodes = () => canvasState.nodes.length > 0;

  const selectedNodeConnections = createMemo(() => {
    const nodeId = selectedNode();
    if (!nodeId) return [];
    return canvasState.connections.filter(c => c.fromId === nodeId || c.toId === nodeId);
  });

  const selectedNodeObj = createMemo(() => {
    const nodeId = selectedNode();
    if (!nodeId) return null;
    return canvasState.nodes.find(n => n.id === nodeId) || null;
  });

  // Keyboard shortcuts
  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'z' && (e.ctrlKey || e.metaKey) && e.shiftKey) {
      e.preventDefault();
      redo();
    } else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      undo();
    } else if (e.key === 'Escape') {
      setSelectedNode(null);
      selectNode(null);
      setShowSettings(false);
      setShowVaults(false);
    }
  }

  onMount(() => {
    window.addEventListener('keydown', handleKeyDown);
    // Start a new event log session
    invoke('start_session').catch((e: unknown) =>
      console.warn('[sanctuary] Failed to start session:', e)
    );
  });

  onCleanup(() => {
    window.removeEventListener('keydown', handleKeyDown);
  });

  async function handleSynthesize() {
    const apiKey = await getApiKey();
    if (!apiKey) {
      showStatus('Set your API key in settings to find threads');
      setShowSettings(true);
      return;
    }

    showStatus('Gathering past thoughts...');

    const nodes = canvasState.nodes;

    // Retrieve past context via embeddings
    let pastContext: string[] = [];
    try {
      const allEmbeddings = await EmbeddingRepository.getAll();
      if (allEmbeddings.length > 0) {
        const currentText = nodes.map(n => n.text).join(' ');
        const queryEmbedding = await generateEmbedding(currentText);
        const similar = findSimilar(queryEmbedding, allEmbeddings, 5);
        pastContext = similar.map(s => s.text);
      }
    } catch (err) {
      console.warn('Embedding retrieval failed:', err);
    }

    try {
      showStatus('Finding threads...');
      const connections = await synthesizeConnections(nodes, apiKey, pastContext);

      if (connections.length > 0) {
        addConnections(connections);
        ConnectionRepository.saveMany(connections).catch((e) => { throw e; });
        showStatus(`Found ${connections.length} thread${connections.length > 1 ? 's' : ''}`);
      } else {
        showStatus('No strong threads found yet — keep untangling');
      }
    } catch (err) {
      console.error('Synthesis failed:', err);
      showStatus(`Thread synthesis failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }

  return (
    <div style={{ position: 'fixed', inset: '0' }}>
      {/* Vault breadcrumb */}
      <VaultBreadcrumb
        path={currentVaultPath()}
        onNavigate={(path) => setCurrentVaultPath(path)}
      />

      {/* Background doodle layer */}
      <DoodleTrail />

      {/* Main spatial canvas */}
      <SpatialCanvas
        onNodeSelect={(id) => setSelectedNode(id)}
      />

      {/* Brain dump input */}
      <BrainDumpInput hasNodes={hasNodes()} pipeline={pipeline} />

      {/* Node detail panel */}
      <NodeDetail
        nodeId={selectedNode()}
        onClose={() => {
          setSelectedNode(null);
          selectNode(null);
        }}
        onSynthesize={handleSynthesize}
      />

      {/* Radial menu for connected nodes */}
      <Show when={selectedNodeObj() && selectedNodeConnections().length > 0}>
        <RadialMenu
          anchorNode={selectedNodeObj()!}
          connections={selectedNodeConnections()}
          allNodes={canvasState.nodes}
          onNavigate={(id) => {
            setSelectedNode(id);
            selectNode(id);
          }}
          onClose={() => {
            setSelectedNode(null);
            selectNode(null);
          }}
        />
      </Show>

      {/* Status messages */}
      <StatusMessages />

      {/* Settings gear - fades in after first brain dump */}
      <Show when={hasNodes()}>
        <button
          onClick={() => setShowSettings(true)}
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '24px',
            width: '36px',
            height: '36px',
            'border-radius': 'var(--radius-full)',
            display: 'flex',
            'align-items': 'center',
            'justify-content': 'center',
            cursor: 'pointer',
            color: 'var(--color-text-muted)',
            'font-size': '18px',
            'z-index': '100',
            transition: 'color 200ms, opacity 200ms',
            opacity: '0.6',
            animation: 'fade-in 600ms var(--transition-easing) forwards',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.opacity = '1';
            e.currentTarget.style.color = 'var(--color-text-secondary)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.opacity = '0.6';
            e.currentTarget.style.color = 'var(--color-text-muted)';
          }}
          title="Settings"
        >
          {/* Simple gear SVG */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </Show>

      {/* Synthesize button */}
      <Show when={canvasState.nodes.length >= 2}>
        <button
          onClick={handleSynthesize}
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '72px',
            padding: 'var(--space-xs) var(--space-md)',
            'border-radius': 'var(--radius-full)',
            'font-size': 'var(--font-size-xs)',
            color: 'var(--color-text-muted)',
            cursor: 'pointer',
            'letter-spacing': 'var(--letter-spacing-wide)',
            'z-index': '100',
            opacity: '0.6',
            transition: 'all 200ms',
            animation: 'fade-in 600ms var(--transition-easing) forwards',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.opacity = '1';
            e.currentTarget.style.color = 'var(--color-accent)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.opacity = '0.6';
            e.currentTarget.style.color = 'var(--color-text-muted)';
          }}
        >
          find threads
        </button>
      </Show>

      {/* Vault button */}
      <Show when={hasNodes()}>
        <button
          onClick={() => setShowVaults(true)}
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '120px',
            width: '36px',
            height: '36px',
            'border-radius': 'var(--radius-full)',
            display: 'flex',
            'align-items': 'center',
            'justify-content': 'center',
            cursor: 'pointer',
            color: 'var(--color-text-muted)',
            'font-size': '18px',
            'z-index': '100',
            transition: 'color 200ms, opacity 200ms',
            opacity: '0.6',
            animation: 'fade-in 600ms var(--transition-easing) forwards',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.opacity = '1';
            e.currentTarget.style.color = 'var(--color-text-secondary)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.opacity = '0.6';
            e.currentTarget.style.color = 'var(--color-text-muted)';
          }}
          title="Vaults"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
          </svg>
        </button>
      </Show>

      {/* Vault sidebar */}
      <VaultSidebar
        visible={showVaults()}
        onClose={() => setShowVaults(false)}
        onSelectVault={(vaultId) => {
          // For now, just log the selection; future: load vault contents
          console.log('[sanctuary] Selected vault:', vaultId);
        }}
      />

      {/* Settings panel */}
      <Show when={showSettings()}>
        <SettingsPanel onClose={() => setShowSettings(false)} />
      </Show>
    </div>
  );
}
