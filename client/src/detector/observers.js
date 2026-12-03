
import {
  checkDevToolsViewport,
  inspectElement,
  isProctorOwned,
  walkForeignElements,
} from './scanner.js';

export function attachObservers(state) {
  const { pushSignal } = state;
  let blurTimer = null;

  const inspectAddedNode = (node) => {
    if (node instanceof Element) {
      if (!isProctorOwned(node)) {
        walkForeignElements(node, (el) =>
          inspectElement(el, state)
        );
      }
      return;
    }

    if (node instanceof DocumentFragment) {
      const children = node.children;

      for (let i = 0; i < children.length; i += 1) {
        inspectAddedNode(children[i]);
      }
    }
  };

  const observer = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i += 1) {
      const mutation = mutations[i];

      if (mutation.type === 'childList') {
        const addedNodes = mutation.addedNodes;

        for (let j = 0; j < addedNodes.length; j += 1) {
          inspectAddedNode(addedNodes[j]);
        }
      }

      if (
        mutation.type === 'attributes' &&
        mutation.target instanceof Element &&
        !isProctorOwned(mutation.target)
      ) {
        inspectElement(mutation.target, state);
      }
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['style', 'class', 'id', 'hidden', 'open'],
  });

  const handleBlur = () => {
    pushSignal({
      code: 'WINDOW_BLUR',
      severity: 'LOW',
      t: Date.now(),
      meta: {},
    });

    if (blurTimer) clearTimeout(blurTimer);

    blurTimer = setTimeout(() => {
      blurTimer = null;

      if (
        document.visibilityState === 'visible' &&
        !document.hasFocus()
      ) {
        pushSignal({
          code: 'FOCUS_LOST',
          severity: 'MED',
          t: Date.now(),
          meta: { reason: 'window_blur_sustained' },
        });
      }
    }, 300);
  };

  const handleFocus = () => {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = null;
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }

      pushSignal({
        code: 'TAB_SWITCH',
        severity: 'MED',
        t: Date.now(),
        meta: { reason: 'visibility_hidden' },
      });

      pushSignal({
        code: 'TAB_HIDDEN',
        severity: 'LOW',
        t: Date.now(),
        meta: {},
      });
    }
  };

  const handleContextMenu = () => {
    pushSignal({
      code: 'INSPECT_ATTEMPT',
      severity: 'MED',
      t: Date.now(),
      meta: { reason: 'contextmenu' },
    });
  };

  const handleKeyDown = (e) => {
    const key = (e.key || '').toUpperCase();
    const isF12 = key === 'F12';

    const isDevToolsShortcut =
      ((e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        ['I', 'J', 'C'].includes(key)) ||
      (e.metaKey &&
        e.altKey &&
        ['I', 'J', 'C'].includes(key)) ||
      ((e.ctrlKey || e.metaKey) && key === 'U');

    if (isF12 || isDevToolsShortcut) {
      pushSignal({
        code: 'INSPECT_ATTEMPT',
        severity: 'MED',
        t: Date.now(),
        meta: { reason: 'shortcut', key },
      });
      return;
    }

    if (e.metaKey && key === 'D') {
      pushSignal({
        code: 'TAB_SWITCH',
        severity: 'MED',
        t: Date.now(),
        meta: { reason: 'win_d_shortcut' },
      });
    }
  };

  const handleResize = () => {
    checkDevToolsViewport(state);
  };

  window.addEventListener('blur', handleBlur);
  window.addEventListener('focus', handleFocus);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  document.addEventListener('contextmenu', handleContextMenu);
  window.addEventListener('keydown', handleKeyDown, true);
  window.addEventListener('resize', handleResize);

  return () => {
    if (blurTimer) clearTimeout(blurTimer);

    observer.disconnect();

    window.removeEventListener('blur', handleBlur);
    window.removeEventListener('focus', handleFocus);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    document.removeEventListener('contextmenu', handleContextMenu);
    window.removeEventListener('keydown', handleKeyDown, true);
    window.removeEventListener('resize', handleResize);
  };
}
