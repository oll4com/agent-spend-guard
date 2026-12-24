# Agent Spend Guard

A small Concordium **testnet** prototype: an agent proposes CCD payments, while a smart contract holds a budget and enforces the owner's spending rules. Built for the Concordium Trusted Agents Hackathon.

## The problem

Giving an AI agent a wallet does not constrain what it can spend. A prompt asking it to stay under budget is not an enforceable spending policy. Agent Spend Guard moves the policy into a Concordium smart contract: a per-payment cap, a daily cap and an allow-list of recipients.

## How it works

1. The owner deposits faucet CCD into `spend_guard`, sets its limits and allows payees.
2. A deterministic TypeScript planner turns requests such as `pay 5 CCD to hosting for testnet hosting` into `{recipient, amount, memo}` proposals. No model API or paid service is needed to run it.
3. The agent submits **every** proposal, including requests that exceed the budget, using the official Concordium SDK. The contract is the authority.
4. The contract records `Decision { recipient, amount, approved, reason }`. Approved requests transfer CCD; policy rejections record their reason without transferring CCD.
5. The agent waits for finalization, decodes the on-chain event using the contract's schema, checks it matches the proposal and prints a JSON audit line with a CCDScan testnet link.

Reasons: `0` approved; `1` per-payment cap; `2` daily cap; `3` payee not allowed; `4` insufficient contract balance. Infrastructure or execution errors are reported separately from policy rejection.

### Architecture

```text
Owner ── deposits / sets limits / allows payees ──► spend_guard
                                                    ▲
Requests ─► deterministic planner ─► SDK propose ────┘
                                                    │
                               CCD transfer ◄── approved?
                                                    │
                           audit + CCDScan ◄── Decision event
```

`agent/src/core.ts` parses requests and validates decoded decisions. `agent/src/chain.ts` signs testnet contract updates and reads finalized events. `agent/src/main.ts` runs the proposals sequentially. `contract/` is the separate contract workstream. Simulation uses an explicitly labelled local stub and never substitutes for a failed live transaction.

## Concordium components

- Rust/Wasm smart contracts and `concordium-std` (see [contract notes](docs/CONTRACT.md)).
- Native CCD balances and transfers; account signatures, nonces and transaction finalization.
- Official `@concordium/web-sdk` Node gRPC client, versioned module schemas and contract events.
- Concordium testnet, free faucet CCD and CCDScan testnet transaction evidence.
- **CIS-8004 Agent Registry**, using the official Registry MCP payload builder, a locally signed testnet transaction, and on-chain record/metadata lookups.

This prototype does not implement Concordium identity proofs, verifiable credentials or an LLM planner. It demonstrates on-chain spending controls around a deterministic agent.

### Real Agent Registry registration

Agent **2139**, token address **`JyP9Vc2zs8dYv8WuALQkk`**, is **Active** in the official testnet CIS-8004 registry `<12802,0>`. Its on-chain `spendGuard` metadata is `13357,0`; its owner and payment wallet are `4okXASFzhSdXwmeCzPkzGXVV2QPxEPSgxrehCNThSZRd7Ss1hE`.

Registration transaction: [144da75859c8f9d45276015f30fb8487bcb439cee1a1746c078ee622fe8e669c](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=144da75859c8f9d45276015f30fb8487bcb439cee1a1746c078ee622fe8e669c).

This is a real finalized registration, not a simulation. It supplies a discoverable identity record linked to the spending contract; it does **not** authenticate calls to `propose`. No verified-human badge, identity proof, hosted Agent Card, or cross-chain binding is claimed. The testnet identity provider used for the wallet did not authenticate a human.

Recheck the owner, Active status and spending-contract metadata without a wallet:

```sh
cd agent
npx --no-install tsx src/registry.ts verify
```

Evidence: `agent/registry/registration.json` and `agent/registry/verification.json`. The `register` command journals its transaction and resumes it rather than minting again after a timeout.

## Quickstart

Requires Node.js 20.11+ and npm.

```sh
cd agent
npm ci
npm run typecheck
npm test
cd ..
./demo/run-demo.sh --simulate
```

Simulation is clearly labelled and produces **no blockchain transactions or explorer links**. To run the real demo:

1. Use the deployed testnet address and versioned module schema in `docs/CONTRACT.md`. The agent decodes logs using the event schema, or the `propose` return schema (Bob returns and logs the same `Decision` struct).
2. Copy `agent/.env.example` to `agent/.env`. Set the contract index, schema path, a funded **testnet** wallet export and two real testnet account addresses. Keep the wallet in ignored `secrets/`, with file mode `600`.
3. Bob's documented deployment uses a 1 CCD per-payment limit, a 5 CCD daily limit and a 10 CCD deposit. The `.env.example` selects `demo-testnet-requests.json` to match it: 1 CCD approved, 2 CCD over the cap, 0.5 CCD to an unlisted payee. The contract needs at least 1 CCD available balance and daily allowance. `DEMO_ALLOWED_PAYEE` is the account Bob allowed; `DEMO_STRANGER_PAYEE` must be a different account outside the allow-list. Follow Bob's contract instructions for setup; the agent does not silently alter owner policy.
4. Run:

```sh
./demo/run-demo.sh
```

The live request file submits 1 CCD to the allowed payee, 2 CCD to that payee, and 0.5 CCD to the unlisted payee. Without `DEMO_REQUESTS`, the default local fixture remains 5/50/2 CCD with a simulated 10/20 CCD policy. The live demo requires at least one finalized approval and one finalized rejection to report success. **Rerunning sends new transactions** and consumes another approved payment and transaction fees in faucet CCD. If finalization times out, inspect the printed transaction hash before retrying.

To check the deployed contract's rules yourself, without a wallet or any transaction:

```sh
npm ci --prefix contract/scripts
node contract/scripts/verify-testnet.mjs
```

Amounts are exact integer microCCD (1 CCD = 1,000,000 microCCD). Before signing, the client checks the node's genesis hash against Concordium testnet and the wallet's testnet environment. Only one process should submit transactions from the demo sender at a time.

## Evidence and current status

- Public repository: https://github.com/oll4com/agent-spend-guard — public, source published on `main`.
- Testnet contract: **`<13357,0>`**, deployed and verified in `docs/CONTRACT.md`.
- The agent's own live testnet run (9 December 2026): one approved payment and two policy rejections, all finalized on-chain. The JSON audit records are in `demo/live-payments.jsonl`.
- Demo video (maximum 3 minutes): [`demo/video/agent-spend-guard.mp4`](demo/video/agent-spend-guard.mp4) — 2 min 55 s, H.264, 1280×720. It records the live Agent Registry verification and the real testnet payments below.

First-cut simulation recording: `demo/output/agent-spend-guard-first-cut.mp4`, generated with `python3 demo/record-first-cut.py` (requires ffmpeg, Xvfb and xterm). It records an actual local simulation run and explicitly labels it as not on-chain evidence. The final video is generated with `python3 demo/present-final.py`; that script refuses to run again once `demo/live-payments.jsonl` exists, so the live payments were sent once and are kept as evidence.

### Live evidence

| Evidence | URL / status |
| --- | --- |
| Contract instance | `<13357,0>` on Concordium testnet |
| Registry record | CIS-8004 `<12802,0>`, agent `2139`, Active; linked to `13357,0` |
| Contract demo: approved 1 CCD | [0fe6d8d29a281472918adceb68b47d75ca954d8d0a920cfef5e005a305ecbdf5](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=0fe6d8d29a281472918adceb68b47d75ca954d8d0a920cfef5e005a305ecbdf5) |
| Contract demo: rejected 2 CCD | [8772a837152d5f7d55feea6f32d41d5acb71def0110f1a2290dc1dd7cbc357ab](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=8772a837152d5f7d55feea6f32d41d5acb71def0110f1a2290dc1dd7cbc357ab) |
| Agent-approved payment (1 CCD to the allowed payee) | [e087f890c4732dcaa07dc544ec7aa678d28a36df19ecfbda0574ad0e3aa42036](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=e087f890c4732dcaa07dc544ec7aa678d28a36df19ecfbda0574ad0e3aa42036) |
| Agent-rejected payment (2 CCD, over the per-payment cap) | [7c919bd7ae644590b9cbbb8ad42920f23d757d45b81e2b17b175afb49bdb1ca1](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=7c919bd7ae644590b9cbbb8ad42920f23d757d45b81e2b17b175afb49bdb1ca1) |
| Agent-rejected payment (0.5 CCD, payee not allowed) | [b9d867c02cd9322788615897fd43d8b61ea35a155e37f5b3194a24d314e06d69](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=b9d867c02cd9322788615897fd43d8b61ea35a155e37f5b3194a24d314e06d69) |
| Final video, at most 3 minutes | [`demo/video/agent-spend-guard.mp4`](demo/video/agent-spend-guard.mp4) |
| Submission confirmation | Submitted 9 December 2026, 16:46 UTC; see the [submission notes](docs/SUBMISSION.md) |

The agent integration matches the deployed interface documented in `docs/CONTRACT.md`. The separate `--simulate` run and first-cut video remain local simulation only. See the [submission notes](docs/SUBMISSION.md).

## Scope and path to mainnet

This is a testnet prototype, not an audited treasury. As specified, `propose` is permissionless: any caller can spend the available allowance to an allowed recipient. The allowance is global, not a caller-specific authorization or payment-intent signature. The agent also controls its own transaction-fee account; the contract constrains only the deposited budget. Mainnet work needs an explicit authorized-proposer or signed-intent design, replay protection, contract review, stronger operational key custody and monitoring, then a small capped pilot. The demo's fixed planner can later be replaced by an LLM without giving that planner owner rights.

## Team and license

Operator-led, AI-assisted build. Bob handles the contract and deployment; Cody handles the agent, demo and documentation; Nous coordinates. The entrant is the operator's registered hackathon account; the AI workers are not registered entrants. MIT licensed.
