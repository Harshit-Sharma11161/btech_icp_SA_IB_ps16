
import {
  inspectElement,
  isProctorOwned,
  walkForeignElements,
} from './scanner.js';

export function attachObservers(state) {
  const { pushSignal } = state;

  // Scan newly added elements and their descendants.
  const inspectAddedNode = (node) => {
    if (node instanceof Element) {
      if (!isProctorOwned(node)) {
        walkForeignElements(node, (el) =>
          inspectElement(el, state)
        );
      }
      return;
    }

    // Handle DocumentFragments where applicable.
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

      // Re-check existing elements when relevant attributes change.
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
    attributeFilter: ['style', 'class', 'id', 'hidden'],
  });

  const handleBlur = () => {
    pushSignal({
      code: 'WINDOW_BLUR',
      severity: 'LOW',
      t: Date.now(),
      meta: {},
    });
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      pushSignal({
        code: 'TAB_HIDDEN',
        severity: 'LOW',
        t: Date.now(),
        meta: {},
      });
    }
  };

  window.addEventListener('blur', handleBlur);
  document.addEventListener(
    'visibilitychange',
    handleVisibilityChange
  );

  return () => {
    observer.disconnect();

    window.removeEventListener('blur', handleBlur);
    document.removeEventListener(
      'visibilitychange',
      handleVisibilityChange
    );
  };
}
