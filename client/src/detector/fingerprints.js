
export const DEFAULT_FINGERPRINTS = [
  {
    name: 'Chrome Extension Iframe',
    tool: 'extension-iframe',
    matcher: 'iframe[src^="chrome-extension://"]',
    weight: 10,
    severity: 'HIGH',
    allowed: false,
  },
  {
    name: 'Sider AI Overlay',
    tool: 'sider',
    matcher: '[id*="sider" i], [class*="sider-" i]',
    weight: 10,
    severity: 'HIGH',
    allowed: false,
  },
  {
    name: 'Cluely Overlay',
    tool: 'cluely',
    matcher: '[id*="cluely" i], [class*="cluely" i]',
    weight: 10,
    severity: 'HIGH',
    allowed: false,
  },
  {
    name: 'Grammarly Desktop Integration',
    tool: 'grammarly',
    matcher:
      'grammarly-desktop-integration, grammarly-extension, [data-grammarly-shadow-root]',
    weight: 2,
    severity: 'LOW',
    allowed: true,
  },
];

const VALID_SEVERITIES = ['LOW', 'MED', 'HIGH'];

export function validateFingerprints(fingerprints) {
  if (!Array.isArray(fingerprints)) return [];

  const validated = [];
  const seen = new Set();

  for (const fingerprint of fingerprints) {
    if (
      !fingerprint ||
      typeof fingerprint !== 'object' ||
      typeof fingerprint.matcher !== 'string' ||
      !fingerprint.matcher.trim()
    ) {
      continue;
    }

    const matcher = fingerprint.matcher.trim();

    if (seen.has(matcher)) continue;

    try {
      document.createDocumentFragment().querySelector(matcher);
    } catch {
      continue;
    }

    seen.add(matcher);

    validated.push({
      ...fingerprint,
      matcher,
      name: fingerprint.name || 'Custom Fingerprint',
      tool: fingerprint.tool || fingerprint.name || 'unknown',
      weight:
        Number.isFinite(fingerprint.weight) && fingerprint.weight >= 0
          ? fingerprint.weight
          : 1,
      severity: VALID_SEVERITIES.includes(fingerprint.severity)
        ? fingerprint.severity
        : 'MED',
      allowed: Boolean(fingerprint.allowed),
    });
  }

  return validated;
}

export function checkElementFingerprints(
  el,
  fingerprints,
  seenFpNodes,
  pushSignal
) {
  if (!(el instanceof Element) || el.closest('[data-proctor]')) return;

  for (const fp of fingerprints) {
    if (!fp.matcher) continue;

    let matched = false;

    try {
      matched = el.matches(fp.matcher);
    } catch {
      matched = false;
    }

    if (matched && !seenFpNodes.has(el)) {
      seenFpNodes.add(el);

      pushSignal({
        code: 'KNOWN_FINGERPRINT',
        severity: fp.allowed ? 'LOW' : fp.severity || 'HIGH',
        t: Date.now(),
        meta: {
          tool: fp.tool || fp.name,
          match: fp.matcher,
          allowed: Boolean(fp.allowed),
          tag: el.tagName,
        },
      });

      break;
    }
  }
}
