import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ConcordiumHdWallet, createCredentialPayload, signCredentialTransaction,
  serializeCredentialDeploymentPayload, getAccountAddress, ConcordiumGRPCWebClient,
  TransactionExpiry, AccountAddress, TransactionHash } from '@concordium/web-sdk';
const path = name => new URL(`../private/${name}`, import.meta.url);
if (existsSync(path('account.json')) || existsSync(path('account.pending.json'))) throw Error('Account export already exists; resume its recorded transaction instead of creating another');
const seed = readFileSync(path('seed.secret'),'utf8').trim();
const ip = JSON.parse(readFileSync(new URL('../.tools/ip-info.json',import.meta.url))).find(x=>x.ipInfo.ipIdentity===0);
const globalContext = JSON.parse(readFileSync(new URL('../.tools/global.json',import.meta.url))).value;
const result = JSON.parse(readFileSync(path('identity-result.json')));
if (result.status !== 'done') throw Error('Identity not ready');
const wallet = ConcordiumHdWallet.fromHex(seed,'Testnet');
const signKey = wallet.getAccountSigningKey(0,0,0).toString('hex');
const verifyKey = wallet.getAccountPublicKey(0,0,0).toString('hex');
const expiry = TransactionExpiry.fromDate(new Date(Date.now()+3600000));
const credential = createCredentialPayload({ipInfo:ip.ipInfo,arsInfos:ip.arsInfos,globalContext,
  idObject:result.token.identityObject.value,revealedAttributes:[],credNumber:0,identityIndex:0,seedAsHex:seed,net:'Testnet'},expiry);
const signature = await signCredentialTransaction(credential, signKey);
const address = getAccountAddress(credential.unsignedCdi.credId);
const account = {type:'concordium-browser-wallet-account', v:0, environment:'testnet',
  value:{address:AccountAddress.toBase58(address), accountKeys:{keys:{0:{keys:{0:{signKey,verifyKey}},threshold:1}},threshold:1},credentials:{0:credential.unsignedCdi.credId}}};
writeFileSync(path('account.pending.json'),JSON.stringify(account),{mode:0o600});
const client = new ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com',20000);
const hash = await client.sendCredentialDeploymentTransaction(serializeCredentialDeploymentPayload([signature],credential),expiry);
writeFileSync(path('credential-transaction.json'),JSON.stringify({hash:TransactionHash.toHexString(hash)}),{mode:0o600});
console.log('Account credential submitted:',TransactionHash.toHexString(hash));
const status = await client.waitForTransactionFinalization(hash, 300000);
writeFileSync(path('account.json'),JSON.stringify(account),{mode:0o600});
writeFileSync(new URL('../account-public.json',import.meta.url),JSON.stringify({network:'testnet',address:account.value.address,credentialTransaction:TransactionHash.toHexString(hash),status},(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');
console.log('Account finalized:',account.value.address);
