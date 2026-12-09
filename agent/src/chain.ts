import { readFile } from 'node:fs/promises';
import {
  AccountAddress, AccountTransactionType, BlockHash, CcdAmount, ContractAddress,
  ContractEvent, ContractName, Energy, EntrypointName, Parameter, ReceiveName,
  TransactionExpiry, TransactionHash, TransactionKindString, TransactionSummaryType, ReturnValue,
  buildAccountSigner, parseWallet, parseRawModuleSchema,
  serializeUpdateContractParameters, deserializeReceiveReturnValue, signTransaction,
  type AccountTransaction, type UpdateContractInput,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';
import { parseDecision, type Decision, type Proposal } from './core.js';

// Concordium testnet genesis, also published in the official SDK constants.
const TESTNET_GENESIS_HASH = '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}; configure agent/.env using .env.example and docs/CONTRACT.md`);
  return value;
}
function bytes(value: Uint8Array): ArrayBuffer { return Uint8Array.from(value).buffer; }

export async function connect() {
  const index = required('CONTRACT_INDEX');
  const subindex = process.env.CONTRACT_SUBINDEX || '0';
  if (!/^\d+$/.test(index) || !/^\d+$/.test(subindex)) throw new Error('Contract index/subindex must be nonnegative integers');
  const address = ContractAddress.create(BigInt(index), BigInt(subindex));
  const schema = bytes(await readFile(required('CONTRACT_SCHEMA')));
  const moduleSchema = parseRawModuleSchema({ type: 'versioned', buffer: schema });
  const contractSchema = [...moduleSchema.module.contracts].find(([name]) => String(name) === 'spend_guard')?.[1];
  if (!contractSchema) throw new Error('spend_guard schema not found');
  // Bob's contract returns and logs the very same Decision struct (docs/CONTRACT.md).
  // Older module schemas may describe that return value without a separate event schema.
  const eventSchema = ('event' in contractSchema ? contractSchema.event : undefined)
    ?? [...contractSchema.receive].find(([name]) => String(name) === 'propose')?.[1].returnValue;
  if (!eventSchema) throw new Error('Decision event / propose return-value schema not found');
  const decisionSchema = eventSchema;
  const walletText = await readFile(required('CONCORDIUM_WALLET'), 'utf8');
  let wallet: ReturnType<typeof parseWallet>;
  try { wallet = parseWallet(walletText); }
  catch { throw new Error('Invalid wallet export; use a Concordium testnet wallet export (contents withheld)'); }
  if (wallet.environment.toLowerCase() !== 'testnet') throw new Error('Only testnet wallet exports are accepted');
  const sender = AccountAddress.fromBase58(wallet.value.address);
  const signer = buildAccountSigner(wallet);
  const client = new ConcordiumGRPCNodeClient(
    process.env.CONCORDIUM_GRPC_HOST || 'grpc.testnet.concordium.com',
    Number(process.env.CONCORDIUM_GRPC_PORT || '20000'),
    process.env.CONCORDIUM_GRPC_TLS === 'false' ? credentials.createInsecure() : credentials.createSsl(),
    { timeout: 30_000 },
  );
  const consensus = await client.getConsensusStatus();
  if (BlockHash.toHexString(consensus.genesisBlock) !== TESTNET_GENESIS_HASH) throw new Error('Connected node is not Concordium testnet');
  const info = await client.getInstanceInfo(address);
  if (String(info.name) !== 'init_spend_guard') throw new Error('Contract is not spend_guard');

  async function view(): Promise<unknown> {
    const result = await client.invokeContract({ contract: address, method: ReceiveName.fromString('spend_guard.view'), parameter: Parameter.empty() });
    if (result.tag !== 'success' || !result.returnValue) throw new Error('Contract view failed');
    return deserializeReceiveReturnValue(bytes(ReturnValue.toBuffer(result.returnValue)), schema,
      ContractName.fromString('spend_guard'), EntrypointName.fromString('view'));
  }

  async function propose(proposal: Proposal): Promise<{ decision: Decision; transaction: string }> {
    AccountAddress.fromBase58(proposal.recipient);
    const message = serializeUpdateContractParameters(ContractName.fromString('spend_guard'), EntrypointName.fromString('propose'),
      { recipient: proposal.recipient, amount: proposal.amount.toString(), memo: proposal.memo }, schema);
    const nonce = await client.getNextAccountNonce(sender);
    if (!nonce.allFinal) throw new Error('Sender has pending transactions; retry after finalization to avoid nonce conflicts');
    const tx: AccountTransaction<AccountTransactionType.Update, UpdateContractInput> = {
      type: AccountTransactionType.Update,
      header: { sender, nonce: nonce.nonce, expiry: TransactionExpiry.fromDate(new Date(Date.now() + 300_000)) },
      payload: { address, receiveName: ReceiveName.fromString('spend_guard.propose'),
        amount: CcdAmount.fromMicroCcd(0n), message, maxContractExecutionEnergy: Energy.create(30_000n) },
    };
    const signature = await signTransaction(tx, signer);
    const hash = await client.sendAccountTransaction(tx, signature);
    const transaction = TransactionHash.toHexString(hash);
    // Print before waiting: if the RPC times out, inspect this hash rather than blindly resending.
    console.error(`Submitted: https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=${transaction}`);
    const { summary } = await client.waitForTransactionFinalization(hash, 120_000);
    if (!summary || summary.type !== TransactionSummaryType.AccountTransaction || summary.transactionType !== TransactionKindString.Update) {
      throw new Error(`Transaction ${transaction} did not finalize as a successful contract update; inspect CCDScan`);
    }
    const decisions: Decision[] = [];
    for (const event of summary.events) {
      if (!event || !('events' in event) || !ContractAddress.equals(event.address, address)) continue;
      for (const log of event.events) decisions.push(parseDecision(ContractEvent.parseWithSchemaType(log, decisionSchema)));
    }
    if (decisions.length !== 1) throw new Error(`Expected one Decision event in ${transaction}; found ${decisions.length}`);
    const decision = decisions[0];
    if (decision.recipient !== proposal.recipient || decision.amount !== proposal.amount) throw new Error('Decision does not match proposal');
    return { decision, transaction };
  }
  return { view, propose };
}
