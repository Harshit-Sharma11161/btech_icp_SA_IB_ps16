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
    seenPopupNodes,
    pushSignal,
  } = state;

  // 1. Check known extension fingerprints
  checkElementFingerprints(el, fingerprints, seenFpNodes, pushSignal);

  // 2. Check open shadow roots attached to non-proctor elements and inspect inside
  if (el.shadowRoot) {
    if (!seenShadowNodes.has(el)) {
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
    const shadowChildren = el.shadowRoot.children;
    for (let i = 0; i < shadowChildren.length; i += 1) {
      walkForeignElements(shadowChildren[i], (child) => inspectElement(child, state));
    }
  }

  // 3. Check foreign iframes, open <dialog>, or open [popover] elements
  if (seenPopupNodes && !seenPopupNodes.has(el)) {
    const tag = el.tagName;
    const isDialogOpen = tag === 'DIALOG' && el.hasAttribute('open');
    const isForeignIframe = tag === 'IFRAME';
    let isPopoverOpen = false;
    try {
      isPopoverOpen = el.matches(':popover-open');
    } catch {
      isPopoverOpen = false;
    }

    if (isForeignIframe || isDialogOpen || isPopoverOpen) {
      seenPopupNodes.add(el);
      pushSignal({
        code: 'POPUP_OVERLAY',
        severity: 'MED',
        t: Date.now(),
        meta: {
          tag,
          id: el.id || '',
          src: isForeignIframe ? el.getAttribute('src') || '' : '',
        },
      });
    }
  }

  // 4. Check fixed/absolute/sticky visible overlays & floating popups
  if (!seenOverlayNodes.has(el)) {
    const style = window.getComputedStyle(el);
    const pos = style.position;
    if (
      (pos === 'fixed' || pos === 'absolute' || pos === 'sticky') &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      Number.parseFloat(style.opacity || '1') > 0
    ) {
      const zIndex = Number.parseInt(style.zIndex, 10);
      if (Number.isFinite(zIndex) && zIndex >= 100) {
        const rect = el.getBoundingClientRect();
        const viewportArea = Math.max(1, window.innerWidth * window.innerHeight);
        const areaPct = ((rect.width * rect.height) / viewportArea) * 100;
        if (
          (rect.width >= 20 && rect.height >= 20 && areaPct > 2) ||
          (zIndex >= 9999 && rect.width >= 24 && rect.height >= 24)
        ) {
          seenOverlayNodes.add(el);
          pushSignal({
            code: 'FIXED_HIGH_Z_NODE',
            severity: 'MED',
            t: Date.now(),
            meta: {
              zIndex,
              areaPct: Math.round(areaPct),
              tag: el.tagName,
              id: el.id || '',
            },
          });
        }
      }
    }
  }
}

export function checkDevToolsViewport(state) {
  const widthDiff = window.outerWidth - window.innerWidth;
  const heightDiff = window.outerHeight - window.innerHeight;
  const isOpen = widthDiff > 160 || heightDiff > 220;

  if (isOpen && !state.devToolsOpen) {
    state.devToolsOpen = true;
    state.pushSignal({
      code: 'DEVTOOLS_OPEN',
      severity: 'HIGH',
      t: Date.now(),
      meta: { widthDiff, heightDiff },
    });
  } else if (!isOpen && state.devToolsOpen) {
    state.devToolsOpen = false;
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
  checkDevToolsViewport(state);
  walkForeignElements(document.documentElement, (el) => inspectElement(el, state));
}
