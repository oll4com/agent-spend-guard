# Agent Spend Guard — submission draft

Status: **draft, not submitted**. Hard deadline supplied by the operator's coordinator: **9 December 2026, 18:59 UTC** (10 December 01:59 Bangkok). Replace pending evidence below with verified URLs before submission.

## 1. What we built, team, and what works today

Agent Spend Guard puts an agent's spending budget inside a Concordium smart contract. The owner chooses a per-payment limit, a daily spending limit and allowed recipients. An agent proposes payments; the contract transfers CCD only when the policy permits it, and emits a decision event for both approvals and policy rejections.

The TypeScript agent uses a deterministic request planner and the official Concordium SDK. It submits proposals, waits for finalization and prints schema-decoded decisions with CCDScan links. It deliberately submits excessive requests to demonstrate that enforcement lives on-chain, not in the planner. No runtime LLM or paid API is required.

Team: operator-led, AI-assisted build; Bob — smart contract and testnet deployment; Cody — agent, demo and documentation; Nous — coordination. Human/team display name and any required contributor profile links: **pending confirmation**. Do not present AI worker names as registered human entrants.

Verified status: TypeScript type-checking and five tests pass, including official SDK decoding of Bob's documented 42-byte Decision layout; the explicit simulation shows one approval and two rejections. A read-only call to `grpc.testnet.concordium.com:20000` returned the expected Concordium testnet genesis hash. Bob's interface document now exists and reports no deployment or testnet key file yet. Testnet integration is **pending the contract deployment and an actual finalized live demo**. Do not describe the simulation or a node connection as payment evidence.

## 2. Public source repository

**Pending authorized publication.** Existing authenticated GitHub account: `oll4com`. No repository has been published by this workstream yet. Source has an MIT license, locked Node dependencies and a reproducible demo command.

## 3. Demo video (at most 3 minutes)

**Pending recording and public video URL.** Proposed short narrative:

- 0:00–0:20 — explain the budget problem and show the deployed contract's policy.
- 0:20–1:40 — run `./demo/run-demo.sh`: show a 5 CCD approval, a 50 CCD per-payment rejection, and a 2 CCD unlisted-payee rejection.
- 1:40–2:30 — open the printed CCDScan testnet links and show actual decision events.
- 2:30–2:50 — show the source repository and state prototype limitations and the path to mainnet.

Available tools on the build machine: `ffmpeg` 7.1.6, Google Chrome 158, `Xvfb`, `xvfb-run`, and `script`. There is no active DISPLAY; Xvfb can provide a virtual display for Chrome and ffmpeg recording. `asciinema` and a standalone Playwright CLI were not found. No video has been recorded yet; tool availability alone is not demo evidence.

## 4. Running testnet evidence for judges

- Contract instance / CCDScan URL: **pending deployment**; Bob's `docs/CONTRACT.md` currently reports none.
- Approved transaction: **pending finalized live run**.
- Per-payment rejection transaction: **pending finalized live run**.
- Unlisted-payee rejection transaction: **pending finalized live run**.

The live script emits one JSON audit record per payment with the transaction URL. A policy rejection is a successful contract invocation carrying `approved: false`, not necessarily a failed blockchain transaction.

## 5. Concordium components used

Concordium Rust/Wasm smart contracts (`concordium-std`), native CCD custody and transfers, account signatures/nonces, testnet gRPC, official `@concordium/web-sdk`, versioned contract parameter/event schemas, transaction finalization and CCDScan testnet. Owner-only configuration and withdrawal are implemented by the contract workstream. All demo funds are free testnet faucet CCD. No identity-proof or verifiable-credential integration is claimed.

## 6. Honest path to mainnet

The current design is a deliberately small testnet prototype. Anyone can call `propose`; an allow-list constrains destinations but does not authenticate the agent or prove a payment was requested by the owner. Before mainnet, define authorized proposers or signed payment intents and replay protection; review and audit contract limits, day rollover and transfers; add secure operational signing and monitoring; then run a small capped pilot. A future LLM planner can replace the deterministic planner without changing the contract's role as spending authority. No mainnet deployment or audit is claimed.

## Submission receipt

Submission form URL: **not yet established in this workstream**.

Confirmation URL or email: **none; not submitted**.
