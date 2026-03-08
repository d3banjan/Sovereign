import type { SpatialNode, NodeConnection, CanvasViewport, BrainDumpEntry, EmotionState } from '../types';

// Runtime detection of Tauri environment
function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let db: any = null;

async function getDb() {
  if (db) return db;

  if (isTauri()) {
    const { default: Database } = await import('@tauri-apps/plugin-sql');
    db = await Database.load('sqlite:sanctuary.db');
  } else {
    // Browser fallback — use localStorage with a simple adapter
    db = createLocalStorageAdapter();
  }
  return db;
}

// Minimal localStorage adapter matching the SQL plugin's select/execute interface
function createLocalStorageAdapter() {
  const getStore = (key: string) => {
    try {
      return JSON.parse(localStorage.getItem(`sanctuary_${key}`) || '[]');
    } catch {
      return [];
    }
  };
  const setStore = (key: string, data: any) => {
    localStorage.setItem(`sanctuary_${key}`, JSON.stringify(data));
  };

  return {
    async select(query: string, bindings?: any[]): Promise<any[]> {
      // Parse simple SELECT queries for localStorage fallback
      if (query.includes('FROM nodes')) return getStore('nodes');
      if (query.includes('FROM connections')) return getStore('connections');
      if (query.includes('FROM brain_dumps')) return getStore('brain_dumps');
      if (query.includes('FROM emotion_history')) return getStore('emotion_history');
      if (query.includes('FROM viewport_state')) return getStore('viewport_state');
      if (query.includes('FROM embeddings')) return getStore('embeddings');
      return [];
    },
    async execute(query: string, bindings?: any[]): Promise<any> {
      // For localStorage, we handle persistence through the repository layer
      return { rowsAffected: 0 };
    },
    // Extra helper for localStorage mode
    _setStore: setStore,
    _getStore: getStore,
    _isLocalStorage: true,
  };
}

async function clearAllData(): Promise<void> {
  const database = await getDb();
  if (database._isLocalStorage) {
    const keys = ['nodes', 'connections', 'brain_dumps', 'emotion_history', 'viewport_state', 'embeddings'];
    for (const key of keys) {
      database._setStore(key, []);
    }
    return;
  }
  await database.execute('DELETE FROM connections');
  await database.execute('DELETE FROM nodes');
  await database.execute('DELETE FROM embeddings');
  await database.execute('DELETE FROM brain_dumps');
  await database.execute('DELETE FROM emotion_history');
  await database.execute('UPDATE viewport_state SET offset_x = 0, offset_y = 0, zoom = 1.0, updated_at = 0 WHERE id = 1');
}

export { getDb, isTauri, clearAllData };
