import { inspectElement, isProctorOwned, walkForeignElements } from './scanner.js';

export function attachObservers(state) {
  const { pushSignal } = state;

  const observer = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i += 1) {
      const added = mutations[i].addedNodes;
      for (let j = 0; j < added.length; j += 1) {
        const node = added[j];
        if (!isProctorOwned(node)) {
          walkForeignElements(node, (el) => inspectElement(el, state));
        }
      }
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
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
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    observer.disconnect();
    window.removeEventListener('blur', handleBlur);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
