import { checkElementFingerprints } from './fingerprints.js';

export function isProctorOwned(node) {
  if (!(node instanceof Element)) return true;
  return Boolean(node.closest('[data-proctor]'));
}

export function inspectElement(el, state) {
  if (isProctorOwned(el)) return;

  const { fingerprints, seenOverlayNodes, seenShadowNodes, seenFpNodes, pushSignal } = state;

  // 1. Check known extension fingerprints
  checkElementFingerprints(el, fingerprints, seenFpNodes, pushSignal);

  // 2. Check open shadow roots attached to non-proctor elements
  if (el.shadowRoot && !seenShadowNodes.has(el)) {
    seenShadowNodes.add(el);
    pushSignal({
      code: 'SHADOW_ROOT',
      severity: 'MED',
      t: Date.now(),
      meta: {
        tag: el.tagName,
        id: el.id || '',
      },
    });
  }

  // 3. Check fixed/absolute + z-index > 9999 + area > 10% viewport
  if (!seenOverlayNodes.has(el)) {
    const style = window.getComputedStyle(el);
    const pos = style.position;
    if (pos === 'fixed' || pos === 'absolute') {
      const zIndex = Number.parseInt(style.zIndex, 10);
      if (Number.isFinite(zIndex) && zIndex > 9999) {
        const rect = el.getBoundingClientRect();
        const viewportArea = Math.max(1, window.innerWidth * window.innerHeight);
        const areaPct = ((rect.width * rect.height) / viewportArea) * 100;
        if (areaPct > 10) {
          seenOverlayNodes.add(el);
          pushSignal({
            code: 'FIXED_HIGH_Z_NODE',
            severity: 'MED',
            t: Date.now(),
            meta: {
              zIndex,
              areaPct: Math.round(areaPct),
              tag: el.tagName,
            },
          });
        }
      }
    }
  }
}

/**
 * Walks documentElement while skipping any subtree tagged with [data-proctor]
 * so our own React application UI is skipped in O(1).
 */
export function walkForeignElements(root, callback) {
  if (!(root instanceof Element)) return;
  if (root.hasAttribute('data-proctor') || root.closest('[data-proctor]')) return;

  callback(root);
  const children = root.children;
  for (let i = 0; i < children.length; i += 1) {
    walkForeignElements(children[i], callback);
  }
}

export function runPeriodicScan(state) {
  walkForeignElements(document.documentElement, (el) => inspectElement(el, state));
}
