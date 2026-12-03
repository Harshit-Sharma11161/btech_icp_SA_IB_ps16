import { SEVERITY_RANK } from './thresholds.js';

export const DEBOUNCE_MS = 60 * 1000;

export function createDebounceStore() {
  const map = new Map();

  return {
    /**
     * Returns true if a flag for (sessionId, code) should be raised,
     * suppressing duplicates within 60s unless severity escalates.
     */
    shouldRaise({ sessionId, code, severity, now = Date.now(), debounceMs = DEBOUNCE_MS }) {
      const key = `${sessionId}:${code}`;
      const prev = map.get(key);

      if (!prev || now - prev.lastFlaggedAt >= debounceMs) {
        map.set(key, { lastFlaggedAt: now, severity });
        return true;
      }

      if (SEVERITY_RANK[severity] > SEVERITY_RANK[prev.severity]) {
        map.set(key, { lastFlaggedAt: now, severity });
        return true;
      }

      return false;
    },

    clear() {
      map.clear();
    },
  };
}
