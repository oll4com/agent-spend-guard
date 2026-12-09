// Resumable TESTNET-only deployment and demonstration. Never logs signing keys.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ConcordiumGRPCWebClient, AccountAddress, Transaction, TransactionHash,
  TransactionExpiry, Energy, CcdAmount, ModuleReference, ContractName,
  EntrypointName, ReceiveName, ContractAddress, ContractEvent, ReturnValue, Parameter, buildBasicAccountSigner,
  serializeInitContractParameters, serializeUpdateContractParameters,
  deserializeReceiveReturnValue, isRejectTransaction } from '@concordium/web-sdk';

const file = p => new URL(`../${p}`, import.meta.url);
const json = value => JSON.stringify(value, (_,v) => typeof v === 'bigint' ? v.toString() : v, 2)+'\n';
const account = JSON.parse(readFileSync(file('private/account.json')));
if (account.environment !== 'testnet') throw Error('TESTNET account required');
const client = new ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com', 20000);
const sender = AccountAddress.fromBase58(account.value.address);
const signer = buildBasicAccountSigner(account.value.accountKeys.keys[0].keys[0].signKey);
const module = readFileSync(file('dist/spend_guard.wasm.v1'));
const schema = Uint8Array.from(readFileSync(file('dist/spend_guard.schema.bin'))).buffer;
const name = ContractName.fromString('spend_guard');
const moduleSha256 = createHash('sha256').update(module).digest('hex');
const journalFile = file('deployment.json');
const journal = existsSync(journalFile) ? JSON.parse(readFileSync(journalFile)) : {
  network:'testnet', owner:account.value.address, moduleSha256, transactions:{}
};
if (journal.moduleSha256 !== moduleSha256) throw Error('Module changed since deployment journal was created');
const save = () => writeFileSync(journalFile,json(journal));
mkdirSync(file('evidence/'),{recursive:true});

async function transact(label, builder) {
  let record = journal.transactions[label];
  if (!record) {
    const {nonce} = await client.getNextAccountNonce(sender);
    const tx = builder.addMetadata({sender,nonce,expiry:TransactionExpiry.fromDate(new Date(Date.now()+3600000))}).build();
    const signed = await Transaction.signAndFinalize(tx,signer);
    // Persist the expected hash before sending to prevent duplicate transactions on restart.
    // SDK 12.1's V0 hash helper omits the block-item kind; hash the complete wire bytes.
    const hash = createHash('sha256').update(Transaction.serializeBlockItem(signed)).digest('hex');
    journal.transactions[label] = record = {hash,status:'submitting',ccdscan:`https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=${hash}`};
    save();
    const submitted = await client.sendTransaction(signed);
    const submittedHash = TransactionHash.toHexString(submitted);
    if (submittedHash!==hash) {
      record.localHash=hash;
      record.hash=submittedHash;
      record.ccdscan=`https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=${submittedHash}`;
      record.status='submitted'; save();
      throw Error('Node hash differs from local hash; recorded node hash for safe resume');
    }
    record.status='submitted'; save();
    console.log(label,'submitted:',hash);
  }
  const result = await client.waitForTransactionFinalization(TransactionHash.fromHexString(record.hash),300000);
  writeFileSync(file(`evidence/${label}.json`),json(result));
  if (!result.summary || isRejectTransaction(result.summary)) {
    record.status='rejected'; save();
    throw Error(`${label} rejected; inspect evidence/${label}.json`);
  }
  record.status='finalized'; save();
  console.log(label,'finalized:',record.hash);
  return result.summary;
}

const deployed = await transact('deploy',Transaction.deployModule({source:module}));
journal.moduleRef = typeof deployed.moduleDeployed.contents==='string' ? deployed.moduleDeployed.contents : ModuleReference.toHexString(deployed.moduleDeployed.contents);
save();
const initialized = await transact('init',Transaction.initContract({
  amount:CcdAmount.fromMicroCcd(0),moduleRef:ModuleReference.fromHexString(journal.moduleRef),
  initName:name,
  param:serializeInitContractParameters(name,{per_payment:'1000000',daily:'5000000'},schema)
},Energy.create(30000)));
journal.contract = {index:initialized.contractInitialized.address.index.toString(),subindex:initialized.contractInitialized.address.subindex.toString()};
save();
const address = ContractAddress.create(BigInt(journal.contract.index),BigInt(journal.contract.subindex));
const receive = ep => ReceiveName.fromString(`spend_guard.${ep}`);
const update = (ep,args,amount=0) => Transaction.updateContract({address,amount:CcdAmount.fromMicroCcd(amount),
  receiveName:receive(ep),message:args===undefined ? Parameter.empty() : serializeUpdateContractParameters(name,EntrypointName.fromString(ep),args,schema)
},Energy.create(30000));
await transact('deposit',update('deposit',undefined,10000000));
await transact('allow',update('allow',{payee:account.value.address,enabled:true}));
const approved = await transact('approved',update('propose',{recipient:account.value.address,amount:'1000000',memo:'approved demo'}));
const rejected = await transact('rejected',update('propose',{recipient:account.value.address,amount:'2000000',memo:'over per-payment limit'}));

function decision(summary,expected) {
  const logs = summary.events.flatMap(e => e?.events ?? []);
  const bytes = logs.map(h=>Buffer.from(ContractEvent.toBuffer(h))).find(b=>b.length===42);
  if (!bytes) throw Error('Missing Decision event');
  const event = {recipient:AccountAddress.toBase58(AccountAddress.fromBuffer(bytes.subarray(0,32))),
    amount:bytes.readBigUInt64LE(32).toString(),approved:bytes[40]===1,reason:bytes[41]};
  if (event.approved!==(expected===0) || event.reason!==expected) throw Error('Unexpected Decision');
  return event;
}
journal.decisions = {approved:decision(approved,0),rejected:decision(rejected,1)};
const invocation = await client.invokeContract({contract:address,method:receive('view'),parameter:Parameter.empty()});
if (invocation.tag!=='success' || !invocation.returnValue) throw Error('View invocation failed');
journal.view = deserializeReceiveReturnValue(Uint8Array.from(ReturnValue.toBuffer(invocation.returnValue)).buffer,schema,name,EntrypointName.fromString('view'));
if (journal.view.spent_today!=='1000000' || journal.view.balance!=='9000000') throw Error('Unexpected post-demo accounting');
journal.verifiedAt = new Date().toISOString(); save();
console.log(json({contract:journal.contract,moduleRef:journal.moduleRef,decisions:journal.decisions,view:journal.view}));
