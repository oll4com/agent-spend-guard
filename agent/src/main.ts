import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { auditLine, microCCD, planPayment, simulate, type Policy } from './core.js';

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--simulate', '--require-mixed'].includes(arg))) throw new Error('Usage: npm start -- [--simulate] [--require-mixed]');
  const simulation = args.includes('--simulate');
  const requestFile = process.env.DEMO_REQUESTS ? resolve(process.env.DEMO_REQUESTS) : new URL('../demo-requests.json', import.meta.url);
  const config = JSON.parse(await readFile(requestFile, 'utf8')) as {
    policy: { perPaymentCCD: string; dailyCCD: string; spentTodayCCD: string; balanceCCD: string; allowList: string[] };
    requests: string[];
  };
  const payees: Record<string, string> = simulation
    ? { hosting: 'SIMULATED_ALLOWED_PAYEE', stranger: 'SIMULATED_STRANGER_PAYEE' }
    : { hosting: process.env.DEMO_ALLOWED_PAYEE || '', stranger: process.env.DEMO_STRANGER_PAYEE || '' };
  // Validate every request before sending any transaction.
  const proposals = config.requests.map(request => planPayment(request, payees));
  if (!simulation) {
    const { AccountAddress } = await import('@concordium/web-sdk');
    for (const proposal of proposals) AccountAddress.fromBase58(proposal.recipient);
    if (payees.hosting === payees.stranger) throw new Error('Demo requires different allowed and unlisted payees');
  }
  const policy: Policy = { perPayment: microCCD(config.policy.perPaymentCCD), daily: microCCD(config.policy.dailyCCD),
    spentToday: microCCD(config.policy.spentTodayCCD), balance: microCCD(config.policy.balanceCCD),
    allowList: new Set(config.policy.allowList.map(alias => payees[alias])) };
  console.error(simulation ? 'LOCAL SIMULATION — no transactions, no testnet evidence' : 'Agent Spend Guard — Concordium TESTNET');
  const chain = simulation ? undefined : await (await import('./chain.js')).connect();
  if (chain) console.error('On-chain policy:', JSON.stringify(await chain.view(), (_, value) => typeof value === 'bigint' ? value.toString() : value));
  let approved = 0; let rejected = 0;
  for (const proposal of proposals) {
    const result = chain ? await chain.propose(proposal) : { decision: simulate(proposal, policy), transaction: undefined };
    result.decision.approved ? approved++ : rejected++;
    console.log(auditLine(result.decision, simulation ? 'simulation' : 'testnet', result.transaction));
  }
  if (args.includes('--require-mixed') && (!approved || !rejected)) throw new Error('Demo requires at least one approval and one rejection; check on-chain limits, allow-list, balance and spending today');
  console.error(`Complete: ${approved} approved, ${rejected} rejected (${simulation ? 'simulation only' : 'finalized testnet events'}).`);
}

main().catch(error => { console.error(`ERROR: ${error instanceof Error ? error.message : 'Unknown failure'}`); process.exitCode = 1; });
