import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSignalWindow } from './score.js';
import { createDebounceStore } from './debounce.js';
import { DEFAULT_THRESHOLDS } from './thresholds.js';

test('lone WINDOW_BLUR does not raise a flag', () => {
  const result = evaluateSignalWindow({
    windowSignals: [{ code: 'WINDOW_BLUR', severity: 'LOW', t: Date.now() }],
    sensitivity: 'MEDIUM',
    thresholdConfig: DEFAULT_THRESHOLDS.MEDIUM,
  });

  assert.equal(result.shouldFlag, false);
  assert.equal(result.score, 1);
});

test('KNOWN_FINGERPRINT + FIXED_HIGH_Z_NODE raises one HIGH flag with evidence', () => {
  const now = Date.now();
  const result = evaluateSignalWindow({
    windowSignals: [
      { code: 'FIXED_HIGH_Z_NODE', severity: 'MED', t: now, meta: { zIndex: 2147483647 } },
      { code: 'KNOWN_FINGERPRINT', severity: 'HIGH', t: now + 20, meta: { tool: 'sider' } },
    ],
    sensitivity: 'MEDIUM',
    thresholdConfig: DEFAULT_THRESHOLDS.MEDIUM,
  });

  assert.equal(result.shouldFlag, true);
  assert.equal(result.severity, 'HIGH');
  assert.equal(result.code, 'KNOWN_FINGERPRINT');
  assert.equal(result.score, 15);
  assert.equal(result.evidence.signals.length, 2);
});

test('same overlay in the next batch within 60s is debounced', () => {
  const debounce = createDebounceStore();
  const t0 = 100000;

  const first = debounce.shouldRaise({
    sessionId: 'sess-1',
    code: 'KNOWN_FINGERPRINT',
    severity: 'HIGH',
    now: t0,
  });
  const second = debounce.shouldRaise({
    sessionId: 'sess-1',
    code: 'KNOWN_FINGERPRINT',
    severity: 'HIGH',
    now: t0 + 2500,
  });

  assert.equal(first, true);
  assert.equal(second, false);
});

test('debounce allows re-flag when severity escalates within 60s', () => {
  const debounce = createDebounceStore();
  const t0 = 100000;

  assert.equal(
    debounce.shouldRaise({ sessionId: 'sess-2', code: 'FIXED_HIGH_Z_NODE', severity: 'MED', now: t0 }),
    true
  );
  assert.equal(
    debounce.shouldRaise({
      sessionId: 'sess-2',
      code: 'FIXED_HIGH_Z_NODE',
      severity: 'HIGH',
      now: t0 + 3000,
    }),
    true
  );
});

test('allowed fingerprint (e.g. Grammarly) downgrades severity to LOW', () => {
  const now = Date.now();
  const result = evaluateSignalWindow({
    windowSignals: [
      { code: 'KNOWN_FINGERPRINT', severity: 'LOW', t: now, meta: { tool: 'grammarly', allowed: true } },
      { code: 'WINDOW_BLUR', severity: 'LOW', t: now + 10 },
      { code: 'TAB_HIDDEN', severity: 'LOW', t: now + 20 },
      { code: 'WINDOW_BLUR', severity: 'LOW', t: now + 30 },
    ],
    sensitivity: 'HIGH',
    thresholdConfig: DEFAULT_THRESHOLDS.HIGH,
  });

  assert.equal(result.shouldFlag, true);
  assert.equal(result.severity, 'LOW');
  assert.equal(result.score, 5);
});

test('TAB_SWITCH, INSPECT_ATTEMPT, POPUP_OVERLAY, and DEVTOOLS_OPEN raise flags on MEDIUM threshold', () => {
  const now = Date.now();
  for (const [code, expectedSev] of [
    ['TAB_SWITCH', 'MED'],
    ['INSPECT_ATTEMPT', 'MED'],
    ['FOCUS_LOST', 'MED'],
    ['POPUP_OVERLAY', 'MED'],
    ['DEVTOOLS_OPEN', 'HIGH'],
  ]) {
    const res = evaluateSignalWindow({
      windowSignals: [{ code, severity: expectedSev, t: now }],
      sensitivity: 'MEDIUM',
      thresholdConfig: DEFAULT_THRESHOLDS.MEDIUM,
    });
    assert.equal(res.shouldFlag, true, `${code} should flag`);
    assert.equal(res.code, code);
    assert.equal(res.severity, expectedSev);
  }
});

test('distinct equal-weight signals pick latest code so debounce does not suppress new violation', () => {
  const now = Date.now();
  const res = evaluateSignalWindow({
    windowSignals: [
      { code: 'TAB_SWITCH', severity: 'MED', t: now },
      { code: 'INSPECT_ATTEMPT', severity: 'MED', t: now + 1000 },
    ],
    sensitivity: 'MEDIUM',
    thresholdConfig: DEFAULT_THRESHOLDS.MEDIUM,
  });
  assert.equal(res.shouldFlag, true);
  assert.equal(res.code, 'INSPECT_ATTEMPT');
});
