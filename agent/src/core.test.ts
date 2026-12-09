import { test } from 'node:test';
import assert from 'node:assert/strict';
import { microCCD, planPayment, simulate, parseDecision, auditLine, type Policy } from './core.js';

test('CCD uses exact integers through u64 boundary; rejects rounding and malformed amounts', () => {
  assert.equal(microCCD('0.000001'), 1n);
  assert.equal(microCCD('5.123456'), 5_123_456n);
  assert.equal(microCCD('18446744073709.551615'), 18_446_744_073_709_551_615n);
  for (const value of ['-1', '1e6', '0.0000001', '01', 'NaN', '18446744073709.551616']) assert.throws(() => microCCD(value));
});

test('planner proposes overspending without authorizing it; unknown aliases fail', () => {
  assert.deepEqual(planPayment('pay 50 CCD to hosting for hosting', { hosting: 'payee' }), { recipient: 'payee', amount: 50_000_000n, memo: 'hosting' });
  assert.throws(() => planPayment('pay 2 CCD to stranger for service', {}));
});

test('stub models limit boundaries and never changes budget after rejection', () => {
  const policy: Policy = { perPayment: 10n, daily: 20n, spentToday: 0n, balance: 25n, allowList: new Set(['allowed']) };
  const propose = (amount: bigint, recipient = 'allowed') => simulate({ amount, recipient, memo: 'test' }, policy);
  assert.equal(propose(11n).reason, 1);
  assert.equal(propose(1n, 'stranger').reason, 3);
  assert.equal(policy.spentToday, 0n);
  assert.equal(propose(10n).approved, true);
  assert.equal(propose(10n).approved, true);
  assert.equal(propose(1n).reason, 2);
  assert.equal(policy.spentToday, 20n);
  assert.equal(policy.balance, 5n);
  policy.spentToday = 0n;
  assert.equal(propose(6n).reason, 4);
});

test('schema-decoded Decision preserves large amounts and rejects contradictory evidence', () => {
  const input = { recipient: 'account', amount: '9007199254740993', approved: false, reason: 1 };
  assert.equal(parseDecision({ Decision: [input] }).amount, 9_007_199_254_740_993n);
  assert.throws(() => parseDecision({ ...input, approved: true }));
  assert.throws(() => parseDecision({ ...input, amount: 9_007_199_254_740_993 }));
  assert.throws(() => parseDecision({ ...input, reason: 99 }));
  assert.equal(JSON.parse(auditLine(parseDecision(input), 'simulation')).explorer, undefined);
});
