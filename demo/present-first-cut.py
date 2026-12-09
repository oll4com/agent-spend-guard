#!/usr/bin/env python3
"""Actual terminal presentation for the explicitly labelled simulation first cut."""
import json
import pathlib
import subprocess
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]

def screen(title, lines):
    print('\033[2J\033[H', end='', flush=True)
    print('\033[1;36mAGENT SPEND GUARD\033[0m  |  Concordium Trusted Agents Hackathon')
    print('\033[1;33mFIRST CUT / LOCAL SIMULATION / NOT ON-CHAIN EVIDENCE\033[0m')
    print('\n' + title + '\n' + '─' * 76)
    for line in lines:
        print(line, flush=True)

screen('The problem: a prompt is not a spending policy.', [
    'An agent proposes a payment. A contract holds the owner\'s budget.',
    '',
    'spend_guard enforces:',
    '  1. A per-payment limit',
    '  2. A daily spending limit',
    '  3. An owner-managed allow-list of payees',
    '  4. Available contract balance',
    '',
    'Today: executable agent + local demo. Live contract evidence pending.',
])
time.sleep(11)

screen('Architecture / implemented SDK path', [
    'Plain-language payment request',
    '    -> deterministic planner (no paid model API)',
    '    -> official Concordium SDK / signed propose transaction',
    '    -> spend_guard policy and CCD transfer',
    '    -> finalized Decision event',
    '    -> schema decoding + audit line + CCDScan testnet link',
    '',
    'The live adapter checks the testnet genesis before signing.',
    'The planner submits excessive requests too: policy belongs on-chain.',
    '',
    'Next screen executes the LOCAL STUB, not the live SDK path.',
])
time.sleep(14)

screen('Running the existing demo command', [
    '$ ./demo/run-demo.sh --simulate',
    '',
    'Policy: 10 CCD per payment | 20 CCD per day | hosting allowed',
    '',
])
result = subprocess.run([str(ROOT / 'demo/run-demo.sh'), '--simulate'], cwd=ROOT,
                        capture_output=True, text=True, check=True)
rows = [json.loads(line) for line in result.stdout.splitlines() if line.strip()]
for row in rows:
    amount = int(row['amount']) / 1_000_000
    payee = 'hosting' if row['recipient'] == 'SIMULATED_ALLOWED_PAYEE' else 'stranger'
    color = '\033[1;32m' if row['approved'] else '\033[1;31m'
    print(f"{color}{row['result']:8s}\033[0m  {amount:g} CCD -> {payee}", flush=True)
    print(f"          Reason {row['reason']}: {row['reasonText']}\n", flush=True)
    time.sleep(6)
assert sum(row['approved'] for row in rows) == 1
assert all(row['network'] == 'simulation' and 'explorer' not in row for row in rows)
print('Actual run complete: 1 approved / 2 rejected. No blockchain transactions.', flush=True)
time.sleep(9)

screen('What is proven, and what is next', [
    'PROVEN LOCALLY',
    '  The executable planner and stub show approval and policy rejections.',
    '  TypeScript + 5 tests pass, including real SDK Decision decoding.',
    '  Official testnet gRPC connectivity and genesis were verified.',
    '',
    'STILL PENDING',
    '  Live agent payments, finalized CCDScan links and the final video.',
    '',
    'Mainnet: authorized intents/proposers, replay protection and audit.',
    'Today propose is permissionless; the policy limits destinations/budget.',
    '',
    'Project repository: github.com/oll4com/agent-spend-guard',
    'Source upload pending. This first cut is not the final submission demo.',
])
time.sleep(15)
