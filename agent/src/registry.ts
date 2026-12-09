import { readFile, writeFile, mkdir } from 'node:fs/promises';
import {
  AccountAddress, AccountTransactionType, BlockHash, CcdAmount, ContractAddress,
  ContractEvent, Energy, ModuleReference, Parameter, ReceiveName, TransactionExpiry,
  TransactionHash, TransactionKindString, TransactionSummaryType, buildAccountSigner,
  parseWallet, parseRawModuleSchema, signTransaction,
  type AccountTransaction, type UpdateContractInput,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

const ENDPOINT = 'https://agent-registry-mcp.concordium.com/mcp';
const GENESIS = '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';
const MODULE = '0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb';
const directory = new URL('../registry/', import.meta.url);
const journalPath = new URL('registration.json', directory);

export async function registryCall(name: string, args: Record<string, unknown>) {
  const response = await fetch(ENDPOINT, { method: 'POST', signal: AbortSignal.timeout(30_000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { ...args, network: 'testnet' } } }),
  });
  if (!response.ok) throw new Error(`Registry HTTP ${response.status}`);
  const text = await response.text();
  const rpc = JSON.parse(text.startsWith('{') ? text : text.split('\n').find(line => line.startsWith('data: '))!.slice(6));
  if (rpc.error || rpc.result?.isError) throw new Error(`Registry ${name} failed: ${JSON.stringify(rpc.error || rpc.result)}`);
  return JSON.parse(rpc.result.content.find((item: { type: string }) => item.type === 'text').text);
}

const json = (value: unknown) => JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2) + '\n';

async function main() {
  const mode = process.argv[2];
  if (!['register', 'verify'].includes(mode)) throw new Error('Usage: tsx src/registry.ts register|verify');
  await mkdir(directory, { recursive: true });
  let journal: Record<string, any> = {};
  try { journal = JSON.parse(await readFile(journalPath, 'utf8')); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  // Registered carries a CIS-2 byte-string token id: u64 encoded little-endian.
  if (journal.status === 'finalized' && journal.tokenId === undefined) {
    const registered = journal.events?.find((event: any) => event.Registered)?.Registered[0];
    if (!registered || !/^[0-9a-f]{16}$/i.test(registered.token_id)) throw new Error('Missing valid Registered event');
    journal.tokenId = Buffer.from(registered.token_id, 'hex').readBigUInt64LE().toString();
    await writeFile(journalPath, json(journal));
  }
  if (mode === 'verify') {
    if (journal.tokenId === undefined) throw new Error('No finalized registry token; run register first');
    const record = await registryCall('agent_of', { token_id: journal.tokenId });
    if (!record || record.network !== 'testnet' || record.token_id !== journal.tokenId || record.owner_account !== journal.owner || record.status !== 'Active') throw new Error('Registry record owner/status mismatch');
    const metadata = await registryCall('get_metadata', { token_id: journal.tokenId, key: 'spendGuard' });
    if (metadata.value_text !== `${journal.spendGuard.index},${journal.spendGuard.subindex}`) throw new Error('Registry spending-contract binding mismatch');
    const evidence = { checkedAt: new Date().toISOString(), ...record, spendGuard: metadata.value_text };
    await writeFile(new URL('verification.json', directory), json(evidence));
    console.log(json(evidence));
    return;
  }
  if (journal.status === 'finalized' && journal.tokenId !== undefined) {
    console.log(json(journal));
    return;
  }
  // Resume the journal rather than minting a second NFT after a timeout.
  const wallet = parseWallet(await readFile(process.env.CONCORDIUM_WALLET || '../contract/private/account.json', 'utf8'));
  if (wallet.environment.toLowerCase() !== 'testnet') throw new Error('Testnet wallet required');
  const sender = AccountAddress.fromBase58(wallet.value.address);
  const deployment = JSON.parse(await readFile(new URL('../../contract/deployment.json', import.meta.url), 'utf8'));
  if (deployment.network !== 'testnet' || !deployment.contract || deployment.transactions.allow.status !== 'finalized') throw new Error('Spend guard deployment is not ready');
  const client = new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl(), { timeout: 30_000 });
  if (BlockHash.toHexString((await client.getConsensusStatus()).genesisBlock) !== GENESIS) throw new Error('Wrong network');
  const address = ContractAddress.create(12802n, 0n);
  const info = await client.getInstanceInfo(address);
  if (ModuleReference.toHexString(info.sourceModule) !== MODULE || String(info.name) !== 'init_CIS-8004') throw new Error('Unexpected Registry deployment');
  if (!journal.transaction) {
    const metadata = { name: 'Agent Spend Guard', spendGuard: `${deployment.contract.index},${deployment.contract.subindex}`,
      source: 'https://github.com/oll4com/agent-spend-guard', identity: 'testnet registration only; no verified-human claim' };
    const payload = await registryCall('build_register', { sender: wallet.value.address,
      initial_metadata: Object.entries(metadata).map(([key, value]) => ({ key, value_hex: Buffer.from(value).toString('hex') })) });
    if (payload.network !== 'testnet' || payload.contract_address.index !== 12802 || payload.contract_address.subindex !== 0 || payload.receive_name !== 'CIS-8004.register') throw new Error('Unexpected builder target');
    const nonce = await client.getNextAccountNonce(sender);
    if (!nonce.allFinal) throw new Error('Sender has pending transactions; wait for Bob before retrying');
    const tx: AccountTransaction<AccountTransactionType.Update, UpdateContractInput> = {
      type: AccountTransactionType.Update,
      header: { sender, nonce: nonce.nonce, expiry: TransactionExpiry.fromDate(new Date(Date.now() + 300_000)) },
      payload: { address, receiveName: ReceiveName.fromString(payload.receive_name), amount: CcdAmount.fromMicroCcd(0n),
        message: Parameter.fromHexString(payload.parameter_hex), maxContractExecutionEnergy: Energy.create(30_000n) },
    };
    const hash = await client.sendAccountTransaction(tx, await signTransaction(tx, buildAccountSigner(wallet)));
    journal = { network: 'testnet', registry: { index: '12802', subindex: '0' }, owner: wallet.value.address,
      spendGuard: deployment.contract, metadata, transaction: TransactionHash.toHexString(hash), status: 'submitted' };
    await writeFile(journalPath, json(journal));
    console.error(`Submitted Registry registration: ${journal.transaction}`);
  }
  const { summary } = await client.waitForTransactionFinalization(TransactionHash.fromHexString(journal.transaction), 120_000);
  if (!summary || summary.type !== TransactionSummaryType.AccountTransaction || summary.transactionType !== TransactionKindString.Update) throw new Error('Registration not successful; inspect saved transaction before retrying');
  const raw = await client.getEmbeddedSchema(info.sourceModule);
  if (!raw) throw new Error('Registry embedded schema missing');
  const moduleSchema = parseRawModuleSchema(raw);
  if (moduleSchema.version !== 3) throw new Error('Registry event schema requires version 3');
  const schema = moduleSchema.module.contracts.get('CIS-8004');
  if (!schema?.event) throw new Error('Registry event schema missing');
  const eventSchema = schema.event;
  const events = summary.events.flatMap(event => event && 'events' in event && ContractAddress.equals(event.address, address)
    ? event.events.map(log => ContractEvent.parseWithSchemaType(log, eventSchema)) : []);
  journal.events = events;
  const registered = (events as any[]).find(event => event.Registered)?.Registered[0];
  if (!registered || !/^[0-9a-f]{16}$/i.test(registered.token_id)) throw new Error('Missing valid Registered event');
  journal.tokenId = Buffer.from(registered.token_id, 'hex').readBigUInt64LE().toString();
  journal.status = 'finalized';
  journal.explorer = `https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=${journal.transaction}`;
  await writeFile(journalPath, json(journal));
  console.log(json(journal));
}

main().catch(error => { console.error(error instanceof Error ? error.message : 'Registry failure'); process.exitCode = 1; });
