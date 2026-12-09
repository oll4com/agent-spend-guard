// Official Concordium test IDP only. Never logs secret material or issuance URLs.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createIdentityRequest } from '@concordium/web-sdk';

const privateDir = fileURLToPath(new URL('../private/', import.meta.url));
mkdirSync(privateDir, { recursive: true, mode: 0o700 });
const save = (name, data) => writeFileSync(`${privateDir}/${name}`, typeof data === 'string' ? data : JSON.stringify(data), { mode: 0o600 });
const seedPath = `${privateDir}/seed.secret`;
if (!existsSync(seedPath)) save('seed.secret', randomBytes(64).toString('hex'));
const seed = readFileSync(seedPath, 'utf8').trim();
const ip = JSON.parse(readFileSync(new URL('../.tools/ip-info.json', import.meta.url))).find(p => p.ipInfo.ipIdentity === 0);
const globalContext = JSON.parse(readFileSync(new URL('../.tools/global.json', import.meta.url))).value;
if (ip.metadata.issuanceStart !== 'https://id-service.testnet.concordium.com/api/v1/identity') throw Error('Unexpected identity service');
let request;
if (existsSync(`${privateDir}/request.json`)) request = JSON.parse(readFileSync(`${privateDir}/request.json`));
else {
  request = createIdentityRequest({ seed, net: 'Testnet', identityIndex: 0, ipInfo: ip.ipInfo, arsInfos: ip.arsInfos,
    globalContext, arThreshold: Math.max(1, Object.keys(ip.arsInfos).length - 1) });
  save('request.json', request);
}
const url = new URL(ip.metadata.issuanceStart);
url.search = new URLSearchParams({ scope: 'identity', response_type: 'code', redirect_uri: 'http://localhost:8787/identity', state: JSON.stringify({ idObjectRequest: request }) });
const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
if (!response.ok) throw Error(`Test IDP HTTP ${response.status}`);
save('identity-form.html', await response.text());
save('identity-form-url.secret', response.url);
console.log('Testnet seed and identity request stored privately; identity form saved for inspection.');
