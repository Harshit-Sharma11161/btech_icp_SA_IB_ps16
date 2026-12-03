import { DEFAULT_FINGERPRINTS } from './fingerprints.js';
import { runPeriodicScan } from './scanner.js';
import { attachObservers } from './observers.js';
import { createBatcher } from './batcher.js';

/**
 * Starts layered overlay detection on the exam page.
 * Returns a cleanup function to disconnect observers and intervals.
 */
export function startDetector(sendBatch, options = {}) {
  const fingerprints =
    Array.isArray(options.fingerprints) && options.fingerprints.length > 0
      ? options.fingerprints
      : DEFAULT_FINGERPRINTS;

  const batcher = createBatcher(sendBatch, options.flushMs || 2500);

  const state = {
    fingerprints,
    seenOverlayNodes: new WeakSet(),
    seenShadowNodes: new WeakSet(),
    seenFpNodes: new WeakSet(),
    seenPopupNodes: new WeakSet(),
    devToolsOpen: false,
    pushSignal: (sig) => batcher.push(sig),
  };

  // Run an initial scan + periodic 5s scan + MutationObserver + focus/visibility
  runPeriodicScan(state);
  const scanTimer = setInterval(() => runPeriodicScan(state), options.scanMs || 5000);
  const detachObservers = attachObservers(state);

  return function cleanup() {
    clearInterval(scanTimer);
    detachObservers();
    batcher.stop();
  };
}
