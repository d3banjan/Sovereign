import { createSignal, For, Show } from 'solid-js';
import { invoke } from '@tauri-apps/api/core';
import { showStatus } from '../StatusMessages';
import './VaultSidebar.css';

export interface VaultNode {
  id: string;
  name: string;
  parentId: string | null;
  path: string;
  sharingConsent: boolean | null;
  createdAt: number;
}

interface VaultSidebarProps {
  visible: boolean;
  onClose: () => void;
  onSelectVault?: (vaultId: string) => void;
}

/** Recursively sort vaults into a flat display list with depth info. */
function buildTreeList(
  vaults: VaultNode[],
): Array<{ vault: VaultNode; depth: number }> {
  const result: Array<{ vault: VaultNode; depth: number }> = [];
  const childrenMap = new Map<string | null, VaultNode[]>();

  for (const v of vaults) {
    const key = v.parentId;
    if (!childrenMap.has(key)) {
      childrenMap.set(key, []);
    }
    childrenMap.get(key)!.push(v);
  }

  // Sort children alphabetically at each level
  for (const children of childrenMap.values()) {
    children.sort((a, b) => a.name.localeCompare(b.name));
  }

  function walk(parentId: string | null, depth: number) {
    const children = childrenMap.get(parentId) || [];
    for (const child of children) {
      result.push({ vault: child, depth });
      walk(child.id, depth + 1);
    }
  }

  walk(null, 0);
  return result;
}

export default function VaultSidebar(props: VaultSidebarProps) {
  const [vaults, setVaults] = createSignal<VaultNode[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [newName, setNewName] = createSignal('');
  const [creating, setCreating] = createSignal(false);

  const treeList = () => buildTreeList(vaults());

  async function handleCreate() {
    const name = newName().trim();
    if (!name) return;

    setCreating(true);
    try {
      const vault = await invoke<VaultNode>('create_vault', {
        input: { name, parentId: selectedId() },
      });
      setVaults((prev) => [...prev, vault]);
      setNewName('');
      showStatus(`Vault "${name}" created`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Failed to create vault:', err);
      showStatus(`Failed to create vault: ${msg}`);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(vaultId: string) {
    try {
      await invoke('delete_vault', { vaultId });
      setVaults((prev) => {
        // Reparent children of deleted vault
        const deleted = prev.find((v) => v.id === vaultId);
        const parentId = deleted?.parentId ?? null;
        return prev
          .filter((v) => v.id !== vaultId)
          .map((v) =>
            v.parentId === vaultId ? { ...v, parentId } : v,
          );
      });
      if (selectedId() === vaultId) {
        setSelectedId(null);
      }
      showStatus('Vault deleted');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Failed to delete vault:', err);
      showStatus(`Failed to delete vault: ${msg}`);
    }
  }

  function handleSelect(vaultId: string) {
    setSelectedId(vaultId);
    props.onSelectVault?.(vaultId);
  }

  function consentClass(consent: boolean | null): string {
    if (consent === true) return 'vault-consent--granted';
    if (consent === false) return 'vault-consent--denied';
    return 'vault-consent--unset';
  }

  function consentTitle(consent: boolean | null): string {
    if (consent === true) return 'Sharing: allowed';
    if (consent === false) return 'Sharing: denied';
    return 'Sharing: not set';
  }

  return (
    <Show when={props.visible}>
      <div class="vault-backdrop" onClick={props.onClose} />
      <div class="vault-sidebar">
        <h2>Vaults</h2>

        <div class="vault-tree">
          <Show
            when={treeList().length > 0}
            fallback={
              <div class="vault-empty">
                No vaults yet. Create one below.
              </div>
            }
          >
            <For each={treeList()}>
              {(item) => (
                <div
                  class="vault-item"
                  classList={{ 'vault-item--selected': selectedId() === item.vault.id }}
                  style={{ 'padding-left': `${item.depth * 20 + 8}px` }}
                  onClick={() => handleSelect(item.vault.id)}
                  onDblClick={() => handleDelete(item.vault.id)}
                  title={`${item.vault.path} (double-click to delete)`}
                >
                  {/* Folder icon */}
                  <span class="vault-item__icon">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                    </svg>
                  </span>
                  <span class="vault-item__name">{item.vault.name}</span>
                  <span
                    class={`vault-item__consent ${consentClass(item.vault.sharingConsent)}`}
                    title={consentTitle(item.vault.sharingConsent)}
                  >
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <circle cx="12" cy="12" r="6" />
                    </svg>
                  </span>
                </div>
              )}
            </For>
          </Show>
        </div>

        <div class="vault-new-section">
          <div class="vault-new-row">
            <input
              class="vault-new-input"
              type="text"
              placeholder={
                selectedId()
                  ? 'new sub-vault name...'
                  : 'new vault name...'
              }
              value={newName()}
              onInput={(e) => setNewName(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreate();
              }}
            />
            <button
              class="vault-btn vault-btn--primary"
              onClick={handleCreate}
              disabled={!newName().trim() || creating()}
            >
              create
            </button>
          </div>
          <Show when={selectedId()}>
            <div
              style={{
                'font-size': 'var(--font-size-xs)',
                color: 'var(--color-text-muted)',
                'margin-top': 'var(--space-xs)',
                'letter-spacing': 'var(--letter-spacing-wide)',
              }}
            >
              creating under selected vault
            </div>
          </Show>
        </div>
      </div>
    </Show>
  );
}
