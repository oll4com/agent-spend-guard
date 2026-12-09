export const REASONS: Record<number, string> = {
  0: 'approved', 1: 'per-payment limit exceeded', 2: 'daily limit exceeded',
  3: 'payee not allowed', 4: 'insufficient contract balance',
};
export type Proposal = { recipient: string; amount: bigint; memo: string };
export type Decision = { recipient: string; amount: bigint; approved: boolean; reason: number };
export type Policy = { perPayment: bigint; daily: bigint; spentToday: bigint; balance: bigint; allowList: Set<string> };

export function microCCD(value: string): bigint {
  if (!/^(0|[1-9]\d*)(\.\d{1,6})?$/.test(value)) throw new Error('CCD amount must be a nonnegative decimal with at most six decimal places');
  const [whole, fraction = ''] = value.split('.');
  const amount = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'));
  if (amount > 18_446_744_073_709_551_615n) throw new Error('Amount exceeds u64 microCCD');
  return amount;
}

/** Deliberately deterministic planner; the contract, not this parser, authorizes spending. */
export function planPayment(request: string, payees: Record<string, string>): Proposal {
  const match = /^pay (\d+(?:\.\d+)?) CCD to ([\w-]+) for (.+)$/.exec(request);
  if (!match) throw new Error(`Unsupported request: ${request}`);
  const [, value, alias, memo] = match;
  const recipient = payees[alias];
  if (!recipient) throw new Error(`No account configured for payee alias ${alias}`);
  if (Buffer.byteLength(memo, 'utf8') > 256) throw new Error('Memo exceeds 256 bytes');
  return { recipient, amount: microCCD(value), memo };
}

/** Local interface stub only. Never used to decide whether to send a live proposal. */
export function simulate(proposal: Proposal, policy: Policy): Decision {
  const reason = proposal.amount > policy.perPayment ? 1
    : policy.spentToday + proposal.amount > policy.daily ? 2
    : !policy.allowList.has(proposal.recipient) ? 3
    : proposal.amount > policy.balance ? 4 : 0;
  if (reason === 0) { policy.spentToday += proposal.amount; policy.balance -= proposal.amount; }
  return { recipient: proposal.recipient, amount: proposal.amount, approved: reason === 0, reason };
}

/** Accept either a Decision struct or a single-field Decision enum variant from the module schema. */
export function parseDecision(value: unknown): Decision {
  let data: unknown = value;
  if (data && typeof data === 'object' && 'Decision' in data) {
    data = (data as { Decision: unknown }).Decision;
    if (Array.isArray(data) && data.length === 1) data = data[0];
  }
  if (!data || typeof data !== 'object') throw new Error('Invalid Decision event');
  const d = data as Record<string, unknown>;
  // The official SDK's schema decoder represents integer fields (including u8) as bigint.
  const reason = typeof d.reason === 'bigint' && d.reason >= 0n && d.reason <= 4n ? Number(d.reason) : d.reason;
  if (typeof d.recipient !== 'string' || typeof d.approved !== 'boolean'
      || typeof reason !== 'number' || !(reason in REASONS)
      || !['string', 'number', 'bigint'].includes(typeof d.amount)) throw new Error('Invalid Decision fields');
  if (typeof d.amount === 'number' && !Number.isSafeInteger(d.amount)) throw new Error('Lossy Decision amount');
  const amount = BigInt(d.amount as string | number | bigint);
  if (amount < 0n || amount > 18_446_744_073_709_551_615n || d.approved !== (reason === 0)) throw new Error('Inconsistent Decision event');
  return { recipient: d.recipient, amount, approved: d.approved, reason };
}

export function auditLine(decision: Decision, source: 'testnet' | 'simulation', transaction?: string): string {
  return JSON.stringify({ network: source, ...decision, amount: decision.amount.toString(),
    result: decision.approved ? 'APPROVED' : 'REJECTED', reasonText: REASONS[decision.reason],
    ...(transaction ? { transaction, explorer: `https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=${transaction}` } : {}) });
}
