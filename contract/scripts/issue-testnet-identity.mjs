import { readFileSync, writeFileSync } from 'node:fs';
const path = name => new URL(`../private/${name}`, import.meta.url);
const html = readFileSync(path('identity-form.html'), 'utf8');
if (/type=["']password|captcha/i.test(html)) throw Error('Interactive authorization needed; stop');
const formUrl = new URL(readFileSync(path('identity-form-url.secret'), 'utf8'));
if (!formUrl.hostname.endsWith('.testnet.concordium.com')) throw Error('Not official testnet');
const params = new URLSearchParams();
for (const tag of html.matchAll(/<input\b[^>]+>/g)) {
  if (!/type="hidden"/.test(tag[0])) continue;
  const name = tag[0].match(/name="([^"]+)"/)?.[1];
  const value = tag[0].match(/value="([^"]*)"/)?.[1];
  if (name && value !== undefined) params.set(name, value);
}
// Explicitly fictitious attributes for the official no-verification TEST identity service.
for (const [k,v] of Object.entries({ firstName:'Test', lastName:'SpendGuard', dob:'20000101',
  countryOfResidence:'DK', nationality:'DK', idDocType:'1', idDocNo:'TEST-SPEND-GUARD',
  idDocIssuer:'DK', idDocIssuedAt:'20260101', idDocExpiresAt:'20271231', expiry:'202712' })) params.set(k,v);
const action = new URL(html.match(/action="([^"]+)"/)?.[1] ?? '/api/submit', formUrl);
let r = await fetch(action, { method:'POST', body:params, redirect:'manual', signal:AbortSignal.timeout(60000) });
for (let i=0; i<5; i++) {
  const location = r.headers.get('location');
  if (!location) throw Error(`Identity issuance HTTP ${r.status}; no redirect`);
  const next = new URL(location, action);
  if (next.hostname === 'localhost') {
    const code = next.hash.match(/code_uri=([^&]+)/)?.[1];
    if (!code) throw Error('Identity issuance returned no code URI');
    const identityUrl = decodeURIComponent(code);
    if (!new URL(identityUrl).hostname.endsWith('.testnet.concordium.com')) throw Error('Unexpected identity URL');
    const result = await fetch(identityUrl, {signal:AbortSignal.timeout(60000)});
    const token = await result.json();
    writeFileSync(path('identity-result.json'), JSON.stringify(token), {mode:0o600});
    console.log('Official test identity status:', token.status);
    if (token.status !== 'done') throw Error('Identity is not issued yet');
    process.exit(0);
  }
  if (!next.hostname.endsWith('.testnet.concordium.com')) throw Error('Unexpected identity redirect');
  r = await fetch(next, {redirect:'manual', signal:AbortSignal.timeout(60000)});
}
throw Error('Too many identity redirects');
