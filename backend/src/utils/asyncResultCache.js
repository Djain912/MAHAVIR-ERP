/**
 * Tiny bounded cache for expensive read-only calculations.
 * It also coalesces identical requests that arrive while the first is running.
 */
export const createAsyncResultCache = ({ ttlMs = 5000, maxEntries = 4 } = {}) => {
  const values = new Map();
  const inFlight = new Map();

  const prune = (now) => {
    for (const [key, entry] of values) {
      if (entry.expiresAt <= now) values.delete(key);
    }
    while (values.size > maxEntries) {
      values.delete(values.keys().next().value);
    }
  };

  return async (key, loader) => {
    const now = Date.now();
    const cached = values.get(key);
    if (cached && cached.expiresAt > now) return cached.value;
    if (cached) values.delete(key);

    if (inFlight.has(key)) return inFlight.get(key);

    const request = Promise.resolve()
      .then(loader)
      .then(value => {
        values.set(key, { value, expiresAt: Date.now() + ttlMs });
        prune(Date.now());
        return value;
      })
      .finally(() => inFlight.delete(key));

    inFlight.set(key, request);
    return request;
  };
};

export default createAsyncResultCache;
