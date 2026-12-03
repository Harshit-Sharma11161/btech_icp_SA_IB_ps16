import { DEFAULT_THRESHOLDS, SIGNAL_WEIGHTS } from './thresholds.js';

export function getSignalWeight(signal) {
  if (signal.code === 'KNOWN_FINGERPRINT' && signal.meta?.allowed) {
    return 2;
  }
  return SIGNAL_WEIGHTS[signal.code] || 1;
}

export function evaluateSignalWindow({
  windowSignals,
  sensitivity = 'MEDIUM',
  thresholdConfig,
}) {
  const config = thresholdConfig || DEFAULT_THRESHOLDS[sensitivity] || DEFAULT_THRESHOLDS.MEDIUM;
  if (!windowSignals || windowSignals.length === 0) {
    return { shouldFlag: false, score: 0, threshold: config.flagScore };
  }

  let score = 0;
  let hasDisallowedFingerprint = false;
  let hasAllowedFingerprint = false;
  let topSignal = windowSignals[0];
  let topWeight = -1;

  for (const sig of windowSignals) {
    const w = getSignalWeight(sig);
    score += w;
    if (sig.code === 'KNOWN_FINGERPRINT') {
      if (sig.meta?.allowed) {
        hasAllowedFingerprint = true;
      } else {
        hasDisallowedFingerprint = true;
      }
    }
    if (w >= topWeight) {
      topWeight = w;
      topSignal = sig;
    }
  }

  if (score < config.flagScore) {
    return { shouldFlag: false, score, threshold: config.flagScore };
  }

  let severity = 'LOW';
  if (hasDisallowedFingerprint || score >= 10) {
    severity = 'HIGH';
  } else if (hasAllowedFingerprint && topSignal.code === 'KNOWN_FINGERPRINT') {
    severity = 'LOW';
  } else if (score >= 5) {
    severity = 'MED';
  }

  const evidence = {
    score,
    threshold: config.flagScore,
    sensitivity,
    signalCount: windowSignals.length,
    signals: windowSignals.slice(-10).map((s) => ({
      code: s.code,
      severity: s.severity || 'LOW',
      t: s.t,
      meta: s.meta || {},
    })),
  };

  return {
    shouldFlag: true,
    code: topSignal.code,
    severity,
    score,
    threshold: config.flagScore,
    evidence,
  };
}
