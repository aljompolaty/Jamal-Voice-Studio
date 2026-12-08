import type { SavedTake } from './dialectEngine';

/**
 * Takes (including their audio) live in IndexedDB. localStorage holds only
 * ~5 MB, which fits two or three takes of base64 audio, so older takes were
 * silently dropped on reload.
 */

const DB_NAME = 'jamal_voice_studio';
const DB_VERSION = 1;
const STORE = 'takes';
const LEGACY_LOCALSTORAGE_KEY = 'jamal_voice_studio_takes_v1';

export const MAX_STORED_TAKES = 40;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
      })
  );
}

function newestFirst(a: SavedTake, b: SavedTake): number {
  return b.createdAt.localeCompare(a.createdAt);
}

/** Moves takes saved by older versions (localStorage) into IndexedDB once. */
async function migrateLegacyTakes(): Promise<void> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const take of parsed as SavedTake[]) {
        if (take && typeof take.id === 'string' && typeof take.audioBase64 === 'string') {
          await run('readwrite', (s) => s.put(take));
        }
      }
    }
    localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
  } catch {
    // Leave the legacy data in place if anything fails; we retry next load.
  }
}

export async function loadTakes(): Promise<SavedTake[]> {
  await migrateLegacyTakes();
  const all = (await run<SavedTake[]>('readonly', (s) => s.getAll() as IDBRequest<SavedTake[]>)) ?? [];
  return all.sort(newestFirst);
}

/** Saves a take and prunes the oldest ones beyond MAX_STORED_TAKES. Returns removed ids. */
export async function saveTake(take: SavedTake): Promise<string[]> {
  await run('readwrite', (s) => s.put(take));
  const all = await loadTakes();
  const excess = all.slice(MAX_STORED_TAKES).map((t) => t.id);
  for (const id of excess) {
    await run('readwrite', (s) => s.delete(id));
  }
  return excess;
}

export async function deleteTake(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id));
}
