import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AccountAddress, ContractEvent, type SchemaType } from '@concordium/web-sdk';
import { parseDecision } from './core.js';

// Independent binary fixture from docs/CONTRACT.md: 32-byte account, u64 LE, bool, u8.
// This tests the real SDK decoder against Bob's documented ABI, not a simulated payment.
test('official SDK decodes Bob\'s 42-byte Decision layout without an enum tag', () => {
  const schema: SchemaType = { type: 'Struct', fields: { type: 'Named', fields: [
    { name: 'recipient', field: { type: 'AccountAddress' } },
    { name: 'amount', field: { type: 'Amount' } },
    { name: 'approved', field: { type: 'Bool' } },
    { name: 'reason', field: { type: 'U8' } },
  ] } };
  // Synthetic bytes are not a deployed account and are never used by the live demo.
  const raw = new Uint8Array(42);
  raw.fill(7, 0, 32);
  new DataView(raw.buffer).setBigUint64(32, 9_007_199_254_740_993n, true);
  raw[40] = 0; raw[41] = 1;
  const decision = parseDecision(ContractEvent.parseWithSchemaType(ContractEvent.fromBuffer(raw.buffer), schema));
  assert.equal(decision.amount, 9_007_199_254_740_993n);
  assert.equal(decision.approved, false);
  assert.equal(decision.reason, 1);
  assert.deepEqual(AccountAddress.toBuffer(AccountAddress.fromBase58(decision.recipient)), raw.slice(0, 32));
});
