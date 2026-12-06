const OFFLINE_QUEUE_KEY = "borrowit-v11:offline-queue";
const DATABASE_NAME = "borrowit-offline";
const STORE_NAME = "operations";

function readMirror() {
  try {
    const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
    return Array.isArray(queue) ? queue : [];
  } catch (error) {
    console.error("Could not read the offline checklist queue:", error);
    return [];
  }
}

function writeMirror(queue) {
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
}

function openQueue() {
  if (!window.indexedDB) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function persistEntry(entry) {
  try {
    const database = await openQueue();
    if (!database) return;
    await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME).put(entry);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.warn("IndexedDB offline queue unavailable; local mirror retained.", error);
  }
}

export function getOfflineQueue() {
  return readMirror();
}

export function queueOfflineChecklist(change) {
  const entry = {
    id: globalThis.crypto?.randomUUID?.() || `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: "checklist-confirmation",
    createdAt: new Date().toISOString(),
    synced: false,
    attempts: 0,
    ...change
  };
  const queue = getOfflineQueue();
  queue.push(entry);
  writeMirror(queue);
  persistEntry(entry);
  return entry;
}

export async function syncOfflineQueue(forceOffline = false) {
  const queue = getOfflineQueue();
  const pending = queue.filter((entry) => !entry.synced);
  if (forceOffline || !navigator.onLine || !pending.length) {
    return { synced: 0, failed: 0, remaining: pending.length };
  }
  let response;
  try {
    response = await fetch("/api/offline-sync", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operations: pending })
    });
  } catch (error) {
    return { synced: 0, failed: 0, remaining: pending.length, error: error.message };
  }
  let payload = {};
  try { payload = await response.json(); } catch (_) {}
  if (!response.ok) {
    return { synced: 0, failed: 0, remaining: pending.length, error: payload.error || "Synchronization failed." };
  }
  const outcomes = new Map((payload.results || []).map((result) => [result.id, result]));
  const updated = queue.map((entry) => {
    const result = outcomes.get(entry.id);
    if (!result) return entry;
    if (result.status === "synchronized") {
      const synced = { ...entry, synced: true, syncedAt: new Date().toISOString(), serverResult: result };
      persistEntry(synced);
      return synced;
    }
    const failed = { ...entry, attempts: (entry.attempts || 0) + 1, lastError: result.error || "Synchronization failed." };
    persistEntry(failed);
    return failed;
  });
  writeMirror(updated);
  const failed = updated.filter((entry) => !entry.synced).length;
  return { synced: pending.length - failed, failed, remaining: failed };
}
