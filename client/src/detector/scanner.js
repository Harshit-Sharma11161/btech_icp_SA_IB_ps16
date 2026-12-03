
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
    zIndexThreshold = 9999,
    areaThresholdPct = 10,
  } = state;

  checkElementFingerprints(
    el,
    fingerprints,
    seenFpNodes,
    pushSignal
  );

  // Detect open shadow roots and inspect their children.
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
      walkForeignElements(shadowChildren[i], (child) =>
        inspectElement(child, state)
      );
    }
  }

  // Detect foreign iframes, dialogs and popovers.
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

  // Detect suspicious visible overlays.
  if (!seenOverlayNodes.has(el)) {
    const style = window.getComputedStyle(el);
    const position = style.position;

    if (
      ['fixed', 'absolute', 'sticky'].includes(position) &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      Number.parseFloat(style.opacity || '1') > 0
    ) {
      const zIndex = Number.parseInt(style.zIndex, 10);

      if (Number.isFinite(zIndex) && zIndex >= 100) {
        const rect = el.getBoundingClientRect();

        const viewportArea = Math.max(
          1,
          window.innerWidth * window.innerHeight
        );

        const areaPct =
          ((rect.width * rect.height) / viewportArea) * 100;

        const isLargeOverlay =
          rect.width >= 20 &&
          rect.height >= 20 &&
          areaPct > 2;

        const isHighZOverlay =
          zIndex >= Math.max(9999, zIndexThreshold) &&
          rect.width >= 24 &&
          rect.height >= 24;

        const isConfiguredOverlay =
          zIndex > zIndexThreshold &&
          areaPct > areaThresholdPct;

        if (isLargeOverlay || isHighZOverlay || isConfiguredOverlay) {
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
  checkDevToolsViewport(state);

  walkForeignElements(
    document.documentElement,
    (el) => inspectElement(el, state)
  );
}
