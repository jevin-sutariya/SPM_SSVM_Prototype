const OFFLINE_QUEUE_KEY = "borrowit-v11:offline-queue";

export function getOfflineQueue() {
  try {
    const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
    return Array.isArray(queue) ? queue : [];
  } catch (error) {
    console.error("Could not read the offline checklist queue:", error);
    return [];
  }
}

export function queueOfflineChecklist(change) {
  const queue = getOfflineQueue();
  const entry = {
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: "checklist-confirmation",
    createdAt: new Date().toISOString(),
    synced: false,
    ...change
  };
  queue.push(entry);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  return entry;
}

export function syncOfflineQueue(forceOffline = false) {
  if (forceOffline || !navigator.onLine) return { synced: 0, remaining: getOfflineQueue().length };
  const queue = getOfflineQueue();
  const pending = queue.filter((entry) => !entry.synced);
  if (!pending.length) return { synced: 0, remaining: 0 };

  const updated = queue.map((entry) => entry.synced ? entry : { ...entry, synced: true, syncedAt: new Date().toISOString() });
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(updated));
  return { synced: pending.length, remaining: 0 };
}
