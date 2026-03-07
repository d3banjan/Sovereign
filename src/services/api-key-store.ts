import { isTauri } from '../db/database';

let storeInstance: any = null;

async function getStore() {
  if (storeInstance) return storeInstance;

  if (isTauri()) {
    const { Store } = await import('@tauri-apps/plugin-store');
    storeInstance = await Store.load('settings.json');
  } else {
    // Browser fallback
    storeInstance = {
      async get(key: string) {
        return localStorage.getItem(`sanctuary_setting_${key}`);
      },
      async set(key: string, value: string) {
        localStorage.setItem(`sanctuary_setting_${key}`, value);
      },
      async delete(key: string) {
        localStorage.removeItem(`sanctuary_setting_${key}`);
      },
      async save() {},
    };
  }
  return storeInstance;
}

export async function saveApiKey(key: string): Promise<void> {
  const store = await getStore();
  await store.set('anthropic_api_key', key);
  if (store.save) await store.save();
}

export async function getApiKey(): Promise<string | null> {
  const store = await getStore();
  return (await store.get('anthropic_api_key')) || null;
}

export async function clearApiKey(): Promise<void> {
  const store = await getStore();
  await store.delete('anthropic_api_key');
  if (store.save) await store.save();
}
