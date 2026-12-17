const MAX_CACHE_SIZE = 1000;
const processedUpdates = new Set();

export function isDuplicateUpdate(updateId) {
  if (!updateId) return false;

  if (processedUpdates.has(updateId)) {
    return true;
  }

  processedUpdates.add(updateId);

  // Prevent unbounded memory growth
  if (processedUpdates.size > MAX_CACHE_SIZE) {
    const oldestKey = processedUpdates.values().next().value;
    processedUpdates.delete(oldestKey);
  }

  return false;
}