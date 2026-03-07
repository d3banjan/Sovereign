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

export { getDb, isTauri };
