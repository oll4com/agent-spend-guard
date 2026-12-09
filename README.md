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

## Concordium components

- Rust/Wasm smart contracts and `concordium-std` (see [contract notes](docs/CONTRACT.md), once provided by the contract workstream).
- Native CCD balances and transfers; account signatures, nonces and transaction finalization.
- Official `@concordium/web-sdk` Node gRPC client, versioned module schemas and contract events.
- Concordium testnet, free faucet CCD and CCDScan testnet transaction evidence.

This prototype does not implement Concordium identity proofs, verifiable credentials or an LLM planner. It demonstrates on-chain spending controls around a deterministic agent.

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
3. The owner configures a 10 CCD per-payment limit, a 20 CCD daily limit, at least 5 CCD available balance and remaining daily allowance, and allows `DEMO_ALLOWED_PAYEE`. `DEMO_STRANGER_PAYEE` must be a different account outside the allow-list. Follow Bob's contract instructions for setup; the agent does not silently alter owner policy.
4. Run:

```sh
./demo/run-demo.sh
```

The demo submits 5 CCD to the allowed payee, 50 CCD to that payee, and 2 CCD to the unlisted payee. It requires at least one finalized approval and one finalized rejection to report success. **Rerunning sends new transactions** and consumes another approved payment and transaction fees in faucet CCD. If finalization times out, inspect the printed transaction hash before retrying.

Amounts are exact integer microCCD (1 CCD = 1,000,000 microCCD). Before signing, the client checks the node's genesis hash against Concordium testnet and the wallet's testnet environment. Only one process should submit transactions from the demo sender at a time.

## Evidence and current status

- Public repository: **pending authorized publication**.
- Testnet contract: **pending Bob's deployment handoff** in `docs/CONTRACT.md`.
- Approved / rejected transactions: **pending live demo**; links are printed by the agent.
- Demo video (maximum 3 minutes): **pending live demo recording**.

The agent integration matches the interface now documented in `docs/CONTRACT.md`; Bob reports it is not deployed yet. The official testnet gRPC endpoint was reached successfully and its genesis hash verified. A simulation or a node connection is not a deployed-contract proof. See [submission draft](docs/SUBMISSION.md).

## Scope and path to mainnet

This is a testnet prototype, not an audited treasury. As specified, `propose` is permissionless: any caller can spend the available allowance to an allowed recipient. The allowance is global, not a caller-specific authorization or payment-intent signature. The agent also controls its own transaction-fee account; the contract constrains only the deposited budget. Mainnet work needs an explicit authorized-proposer or signed-intent design, replay protection, contract review, stronger operational key custody and monitoring, then a small capped pilot. The demo's fixed planner can later be replaced by an LLM without giving that planner owner rights.

## Team and license

Operator-led, AI-assisted build. Bob handles the contract and deployment; Cody handles the agent, demo and documentation; Nous coordinates. Public human/team attribution is pending operator confirmation. MIT licensed.
