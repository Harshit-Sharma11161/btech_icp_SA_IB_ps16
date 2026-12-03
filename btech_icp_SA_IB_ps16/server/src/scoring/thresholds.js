import { Threshold } from '../models/Threshold.js';

export const SIGNAL_WEIGHTS = {
  KNOWN_FINGERPRINT: 10,
  DEVTOOLS_OPEN: 10,
  POPUP_OVERLAY: 6,
  FIXED_HIGH_Z_NODE: 5,
  SHADOW_ROOT: 5,
  TAB_SWITCH: 5,
  INSPECT_ATTEMPT: 5,
  FOCUS_LOST: 5,
  WINDOW_BLUR: 1,
  TAB_HIDDEN: 1,
};

export const DEFAULT_THRESHOLDS = {
  LOW: { sensitivity: 'LOW', windowMs: 30000, flagScore: 10 },
  MEDIUM: { sensitivity: 'MEDIUM', windowMs: 30000, flagScore: 5 },
  HIGH: { sensitivity: 'HIGH', windowMs: 30000, flagScore: 3 },
};

export const SEVERITY_RANK = {
  LOW: 1,
  MED: 2,
  HIGH: 3,
};

let cache = { loadedAt: 0, map: { ...DEFAULT_THRESHOLDS } };

export async function getThresholdConfig(sensitivity = 'MEDIUM') {
  const now = Date.now();
  if (now - cache.loadedAt > 10000) {
    try {
      const docs = await Threshold.find().lean();
      const next = { ...DEFAULT_THRESHOLDS };
      for (const doc of docs) {
        next[doc.sensitivity] = {
          sensitivity: doc.sensitivity,
          windowMs: doc.windowMs || 30000,
          flagScore: doc.flagScore,
        };
      }
      cache = { loadedAt: now, map: next };
    } catch {
      // Keep cached/default thresholds if DB unavailable
    }
  }
  return cache.map[sensitivity] || DEFAULT_THRESHOLDS.MEDIUM;
}

export function clearThresholdCache() {
  cache = { loadedAt: 0, map: { ...DEFAULT_THRESHOLDS } };
}
