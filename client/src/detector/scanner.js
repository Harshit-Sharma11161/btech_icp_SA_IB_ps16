
import { checkElementFingerprints } from './fingerprints.js';

export function isProctorOwned(node) {
  if (!(node instanceof Element)) return true;

  return Boolean(node.closest('[data-proctor]'));
}

export function inspectElement(el, state) {
  if (isProctorOwned(el)) return;

  const {
    fingerprints,
    seenOverlayNodes,
    seenShadowNodes,
    seenFpNodes,
    pushSignal,
    zIndexThreshold = 9999,
    areaThresholdPct = 10,
  } = state;

  // Check known extension fingerprints.
  checkElementFingerprints(
    el,
    fingerprints,
    seenFpNodes,
    pushSignal
  );

  // Detect open shadow roots.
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

  // Detect suspicious fixed or absolute overlays.
  if (!seenOverlayNodes.has(el)) {
    const style = window.getComputedStyle(el);
    const position = style.position;

    if (position === 'fixed' || position === 'absolute') {
      const zIndex = Number.parseInt(style.zIndex, 10);

      if (
        Number.isFinite(zIndex) &&
        zIndex > zIndexThreshold
      ) {
        const rect = el.getBoundingClientRect();

        const viewportArea = Math.max(
          1,
          window.innerWidth * window.innerHeight
        );

        const areaPct =
          ((rect.width * rect.height) / viewportArea) * 100;

        if (areaPct > areaThresholdPct) {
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

export function walkForeignElements(root, callback) {
  if (!(root instanceof Element)) return;

  if (
    root.hasAttribute('data-proctor') ||
    root.closest('[data-proctor]')
  ) {
    return;
  }

  callback(root);

  const children = root.children;

  for (let i = 0; i < children.length; i += 1) {
    walkForeignElements(children[i], callback);
  }
}

export function runPeriodicScan(state) {
  walkForeignElements(
    document.documentElement,
    (el) => inspectElement(el, state)
  );
}
