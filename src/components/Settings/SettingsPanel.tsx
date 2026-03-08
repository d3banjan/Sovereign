import { createSignal, onMount, Show } from 'solid-js';
import { saveApiKey, getApiKey, clearApiKey } from '../../services/api-key-store';
import { testConnection } from '../../services/claude';
import { clearAllData } from '../../db/database';
import { clearAll } from '../../stores/canvas-store';
import { showStatus } from '../StatusMessages';
import './SettingsPanel.css';

interface SettingsPanelProps {
  onClose: () => void;
}

export default function SettingsPanel(props: SettingsPanelProps) {
  const [key, setKey] = createSignal('');
  const [showKey, setShowKey] = createSignal(false);
  const [status, setStatus] = createSignal<'none' | 'testing' | 'connected' | 'invalid' | 'saved'>('none');
  const [hasExistingKey, setHasExistingKey] = createSignal(false);

  onMount(async () => {
    const existing = await getApiKey();
    if (existing) {
      setKey(existing);
      setHasExistingKey(true);
      setStatus('saved');
    }
  });

  async function handleSave() {
    const k = key().trim();
    if (!k) return;

    setStatus('testing');
    const ok = await testConnection(k);

    if (ok) {
      await saveApiKey(k);
      setStatus('connected');
      setHasExistingKey(true);
    } else {
      setStatus('invalid');
    }
  }

  async function handleClear() {
    await clearApiKey();
    setKey('');
    setHasExistingKey(false);
    setStatus('none');
  }

  return (
    <>
      <div class="settings-backdrop" onClick={props.onClose} />
      <div class="settings-panel">
        <h2>Settings</h2>

        <div class="settings-field">
          <label class="settings-label">anthropic api key</label>
          <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
            <input
              class="settings-input"
              type={showKey() ? 'text' : 'password'}
              value={key()}
              onInput={(e) => setKey(e.currentTarget.value)}
              placeholder="sk-ant-..."
            />
            <button
              class="settings-btn settings-btn--ghost"
              onClick={() => setShowKey(!showKey())}
            >
              {showKey() ? 'hide' : 'show'}
            </button>
          </div>

          <div
            class="settings-status"
            classList={{
              'settings-status--ok': status() === 'connected' || status() === 'saved',
              'settings-status--error': status() === 'invalid',
            }}
          >
            <Show when={status() === 'none'}>not configured</Show>
            <Show when={status() === 'testing'}>testing connection...</Show>
            <Show when={status() === 'connected'}>connected</Show>
            <Show when={status() === 'saved'}>key saved</Show>
            <Show when={status() === 'invalid'}>invalid key or connection failed</Show>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-sm)', 'margin-top': 'var(--space-md)' }}>
          <button class="settings-btn settings-btn--primary" onClick={handleSave}>
            save & test
          </button>
          <Show when={hasExistingKey()}>
            <button class="settings-btn settings-btn--ghost" onClick={handleClear}>
              clear key
            </button>
          </Show>
        </div>

        <div style={{ 'margin-top': 'var(--space-xl)', 'border-top': '1px solid var(--color-bg-surface)', 'padding-top': 'var(--space-lg)' }}>
          <div class="settings-label" style={{ 'margin-bottom': 'var(--space-sm)' }}>
            session
          </div>
          <p style={{ 'font-size': 'var(--font-size-xs)', color: 'var(--color-text-muted)', 'margin-bottom': 'var(--space-sm)', 'line-height': '1.5' }}>
            Clear all thoughts, connections, and embeddings to start fresh.
          </p>
          <button
            class="settings-btn settings-btn--ghost"
            style={{ color: 'var(--color-text-muted)' }}
            onClick={async () => {
              await clearAllData();
              clearAll();
              showStatus('Fresh canvas');
              props.onClose();
            }}
          >
            new session
          </button>
        </div>

        <div style={{ 'margin-top': 'var(--space-xl)', 'border-top': '1px solid var(--color-bg-surface)', 'padding-top': 'var(--space-lg)' }}>
          <div class="settings-label" style={{ 'margin-bottom': 'var(--space-md)' }}>
            about sanctuary
          </div>
          <p style={{ 'font-size': 'var(--font-size-small)', color: 'var(--color-text-muted)', 'line-height': '1.6' }}>
            A local-first cognitive exoskeleton. Your thoughts are stored only on
            this device. An Anthropic API key is required for emotion sensing and
            thread synthesis.
          </p>
        </div>
      </div>
    </>
  );
}
