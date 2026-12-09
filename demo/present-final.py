#!/usr/bin/env python3
"""Record real testnet lookups and payments. Refuse to resend a saved live run."""
import json
import pathlib
import subprocess
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / 'demo/live-payments.jsonl'

def screen(title, lines):
    print('\033[2J\033[H', end='', flush=True)
    print('\033[1;36mAGENT SPEND GUARD\033[0m | CONCORDIUM TESTNET')
    print('Real finalized transactions / free faucet CCD / no mainnet funds')
    print('\n' + title + '\n' + '─' * 76)
    for line in lines:
        print(line, flush=True)

if EVIDENCE.exists():
    raise RuntimeError('Live evidence already exists: inspect it; do not resend for a recording.')

screen('A prompt is not a spending policy.', [
    'The owner funds spend_guard <13357,0> and configures:',
    '  1 CCD per payment | 5 CCD per day | allowed payees only',
    '',
    'Request -> deterministic planner -> official SDK -> contract decision',
    'The agent submits excessive requests too. The contract enforces policy.',
    '',
    'Qualifying component: real CIS-8004 Agent Registry integration.',
    'Next: verify its on-chain record, then send three real proposals.',
])
time.sleep(10)

screen('Live Agent Registry verification', [
    '$ cd agent && npx --no-install tsx src/registry.ts verify',
    '',
])
r = subprocess.run(['node', '--import', 'tsx', 'src/registry.ts', 'verify'],
    cwd=ROOT / 'agent', capture_output=True, text=True, timeout=65, check=True)
record = json.loads(r.stdout)
print(f"Registry <12802,0> | token {record['token_id']} | {record['status']}", flush=True)
print(f"Token address: {record['token_address']}", flush=True)
print(f"Owner: {record['owner_account']}", flush=True)
print(f"On-chain spendGuard metadata: {record['spendGuard']}", flush=True)
print('\nRegistration transaction (finalized):', flush=True)
print(json.loads((ROOT / 'agent/registry/registration.json').read_text())['transaction'], flush=True)
print('\nRegistry identity anchor; no verified-human badge claimed.', flush=True)
time.sleep(12)

screen('Live agent: sign, submit, wait for finalization, decode Decision', [
    '$ ./demo/run-demo.sh',
    '1 CCD allowed | 2 CCD exceeds cap | 0.5 CCD unlisted payee',
    '',
])
process = subprocess.Popen([str(ROOT / 'demo/run-demo.sh')], cwd=ROOT,
    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
rows = []
try:
    with EVIDENCE.open('x') as evidence, (ROOT / 'demo/output/live-agent.log').open('w') as log:
        for line in process.stdout:
            log.write(line); log.flush()
            if line.startswith('{'):
                row = json.loads(line)
                evidence.write(json.dumps(row) + '\n'); evidence.flush()
                rows.append(row)
                color = '\033[1;32m' if row['approved'] else '\033[1;31m'
                print(f"{color}{row['result']}\033[0m {int(row['amount']) / 1_000_000:g} CCD: {row['reasonText']}", flush=True)
                print(f"Finalized transaction: {row['transaction']}\n", flush=True)
            elif line.startswith('Submitted:'):
                print('Submitted; waiting for finalization...', flush=True)
            elif line.startswith('On-chain policy:'):
                state = json.loads(line.split(':', 1)[1])
                print(f"Chain view: cap {int(state['per_payment']) / 1_000_000:g} CCD; daily {int(state['daily']) / 1_000_000:g} CCD", flush=True)
            else:
                print(line.rstrip(), flush=True)
    if process.wait(timeout=5) != 0:
        raise RuntimeError('Live demo failed; inspect saved hashes before retrying')
finally:
    if process.poll() is None:
        process.terminate()
        process.wait(timeout=5)
assert len(rows) == 3 and sum(row['approved'] for row in rows) == 1
time.sleep(15)

screen('Proven on testnet / path to mainnet', [
    'Real SDK run: 1 approved payment + 2 finalized policy rejections.',
    'Real CIS-8004 token: 2139, Active, linked to spend_guard <13357,0>.',
    'All transaction hashes and decoded events are retained in the project.',
    '',
    'spend_guard.propose is permissionless. Registry metadata does not',
    'authenticate a caller or prevent duplicate payment intents.',
    'Mainnet needs signed intents, replay protection and a contract audit.',
    '',
    'No human identity proof, hosted Agent Card or verified badge claimed.',
    'github.com/oll4com/agent-spend-guard (publication handled by Nous)',
    'The separate first-cut video is simulation only; this run is live.',
])
time.sleep(12)
