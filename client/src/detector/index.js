
import { DEFAULT_FINGERPRINTS } from './fingerprints.js';
import { runPeriodicScan } from './scanner.js';
import { attachObservers } from './observers.js';
import { createBatcher } from './batcher.js';

export function startDetector(sendBatch, options = {}) {
  const fingerprints =
    Array.isArray(options.fingerprints) && options.fingerprints.length > 0
      ? options.fingerprints
      : DEFAULT_FINGERPRINTS;

  const batcher = createBatcher(
    sendBatch,
    options.flushMs || 2500
  );

  const state = {
    fingerprints,
    seenOverlayNodes: new WeakSet(),
    seenShadowNodes: new WeakSet(),
    seenFpNodes: new WeakSet(),
    seenPopupNodes: new WeakSet(),
    devToolsOpen: false,

    zIndexThreshold:
      Number.isFinite(options.zIndexThreshold) &&
      options.zIndexThreshold >= 0
        ? options.zIndexThreshold
        : 9999,

    areaThresholdPct:
      Number.isFinite(options.areaThresholdPct) &&
      options.areaThresholdPct >= 0 &&
      options.areaThresholdPct <= 100
        ? options.areaThresholdPct
        : 10,

    pushSignal: (signal) => batcher.push(signal),
  };

  runPeriodicScan(state);

  const scanTimer = setInterval(
    () => runPeriodicScan(state),
    options.scanMs || 5000
  );

  const detachObservers = attachObservers(state);

  return function cleanup() {
    clearInterval(scanTimer);
    detachObservers();
    return batcher.stop();
  };
}

