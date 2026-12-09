// Read-only calls against the deployed TESTNET contract. No signing keys needed.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { ConcordiumGRPCWebClient, AccountAddress, ContractAddress, ContractName,
  EntrypointName, ReceiveName, Parameter, ReturnValue, CcdAmount,
  serializeUpdateContractParameters, deserializeReceiveReturnValue } from '@concordium/web-sdk';
const file = p => new URL(`../${p}`,import.meta.url);
const deployment = JSON.parse(readFileSync(file('deployment.json')));
assert.equal(deployment.network,'testnet');
const client = new ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com',20000);
const contract = ContractAddress.create(BigInt(deployment.contract.index),BigInt(deployment.contract.subindex));
const name = ContractName.fromString('spend_guard');
const schema = Uint8Array.from(readFileSync(file('dist/spend_guard.schema.bin'))).buffer;
const owner = AccountAddress.fromBase58(deployment.owner);
// A contract invoker is never the account owner. invokeContract is simulation only.
const outsider = contract;
const checks = [];
const invoke = (ep,args,invoker=owner,amount=0) => client.invokeContract({contract,invoker,
  method:ReceiveName.fromString(`spend_guard.${ep}`),amount:CcdAmount.fromMicroCcd(amount),
  parameter:args===undefined ? Parameter.empty() : serializeUpdateContractParameters(name,EntrypointName.fromString(ep),args,schema)});
const decode = (ep,r) => deserializeReceiveReturnValue(Uint8Array.from(ReturnValue.toBuffer(r.returnValue)).buffer,schema,name,EntrypointName.fromString(ep));
const before = decode('view',await invoke('view'));
for (const [ep,args] of [['set_limits',{per_payment:'0',daily:'0'}],['allow',{payee:deployment.owner,enabled:false}],['withdraw','1']]) {
  const r = await invoke(ep,args,outsider);
  assert.equal(r.tag,'failure',`${ep} must reject non-owner`);
  assert.equal(r.reason?.tag,'RejectedReceive');
  assert.equal(r.reason.rejectReason,-2,'Expected Unauthorized error');
  checks.push(`${ep}: non-owner rejected with Unauthorized`);
}
const allowed = await invoke('propose',{recipient:deployment.owner,amount:'1',memo:'read-only public caller check'},outsider);
assert.equal(allowed.tag,'success');
assert.equal(decode('propose',allowed).approved,true);
checks.push('Public non-owner proposal allowed within policy');
const over = await invoke('propose',{recipient:deployment.owner,amount:'1000001',memo:'read-only rejection'});
assert.equal(over.tag,'success');
assert.deepEqual([decode('propose',over).approved,Number(decode('propose',over).reason)],[false,1]);
checks.push('Over-limit proposal succeeds with rejected Decision');
const unknownPayee = AccountAddress.toBase58(AccountAddress.fromBuffer(new Uint8Array(32).fill(7)));
const unlisted = await invoke('propose',{recipient:unknownPayee,amount:'1',memo:'unlisted'});
assert.equal(unlisted.tag,'success');
assert.equal(Number(decode('propose',unlisted).reason),3);
checks.push('Unlisted payee rejected before attempting transfer');
assert.equal((await invoke('withdraw','1')).tag,'success');
checks.push('Owner withdrawal succeeds');
assert.equal((await invoke('deposit',undefined,owner,1)).tag,'success');
checks.push('Payable deposit succeeds');
const malformed = await client.invokeContract({contract,invoker:owner,method:ReceiveName.fromString('spend_guard.propose'),parameter:Parameter.empty()});
assert.equal(malformed.tag,'failure');
checks.push('Malformed proposal rejects');
assert.deepEqual(decode('view',await invoke('view')),before,'Simulations must not alter chain state');
const evidence = {network:'testnet',contract:deployment.contract,checkedAt:new Date().toISOString(),checks,view:before};
writeFileSync(file('evidence/read-only-checks.json'),JSON.stringify(evidence,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');
console.log(`${checks.length} live read-only checks passed`);
