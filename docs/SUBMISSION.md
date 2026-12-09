# Agent Spend Guard — submission draft

Status: **draft, not submitted**. Hard deadline supplied by the operator's coordinator: **9 December 2026, 18:59 UTC** (10 December 01:59 Bangkok). Replace pending evidence below with verified URLs before submission.

## 1. What we built, team, and what works today

Agent Spend Guard puts an agent's spending budget inside a Concordium smart contract. The owner chooses a per-payment limit, a daily spending limit and allowed recipients. An agent proposes payments; the contract transfers CCD only when the policy permits it, and emits a decision event for both approvals and policy rejections.

The TypeScript agent uses a deterministic request planner and the official Concordium SDK. It submits proposals, waits for finalization and prints schema-decoded decisions with CCDScan links. It deliberately submits excessive requests to demonstrate that enforcement lives on-chain, not in the planner. No runtime LLM or paid API is required.

Team: operator-led, AI-assisted build; Bob — smart contract and testnet deployment; Cody — agent, demo and documentation; Nous — coordination. Human/team display name and any required contributor profile links: **pending confirmation**. Do not present AI worker names as registered human entrants.

Verified status: Bob deployed `spend_guard <13357,0>` on testnet and finalized a 1 CCD approval and a 2 CCD policy rejection. The agent is also registered in the official testnet CIS-8004 Registry `<12802,0>` as token **2139**, address **`JyP9Vc2zs8dYv8WuALQkk`**. An on-chain lookup verifies Active status, the owner/payment wallet, and `spendGuard=13357,0` metadata. The separate local simulation and first-cut video are explicitly simulation only. TypeScript checking and five tests passed before integration; the final agent live run is recorded below when complete.

Registration transaction: [144da75859c8f9d45276015f30fb8487bcb439cee1a1746c078ee622fe8e669c](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=144da75859c8f9d45276015f30fb8487bcb439cee1a1746c078ee622fe8e669c). Public evidence: `agent/registry/registration.json`, `agent/registry/verification.json`. This real registration binds public metadata to the contract; it does not establish verified-human identity or enforce caller authentication inside `spend_guard`. No hosted Agent Card or verified-human badge is claimed.

## 2. Public source repository

https://github.com/oll4com/agent-spend-guard — public repository created under `oll4com`; source publication is handled by Nous after the operator's release approval. This session commits locally and does not push. Source has an MIT license, locked Node dependencies and reproducible commands. The publication audit checks tracked files, `git log -p`, all reachable blobs and known private values. `contract/private/` is explicitly ignored.

## 3. Demo video (at most 3 minutes)

First cut recorded: `demo/output/agent-spend-guard-first-cut.mp4` (67.13 seconds, H.264, 1280×720). It records the actual simulation command with one approval and two rejections, and is visibly labelled **not on-chain evidence** throughout. Final live recording and public video URL remain pending. Proposed final narrative:

- 0:00–0:20 — explain the budget problem and show the deployed contract's policy.
- 0:20–1:40 — run `./demo/run-demo.sh` using Bob's deployed policy: show a 1 CCD approval, a 2 CCD per-payment rejection, and a 0.5 CCD unlisted-payee rejection.
- 1:40–2:30 — open the printed CCDScan testnet links and show actual decision events.
- 2:30–2:50 — show the source repository and state prototype limitations and the path to mainnet.

The first cut was recorded with ffmpeg 7.1.6, Xvfb and xterm; a frame was visually checked for readable labels/results. Chrome 158 is also available. No narration or paid service was used.

## 4. Running testnet evidence for judges

- Contract instance: **`<13357,0>`**, testnet. Deployment and finalized contract-demo approval/rejection URLs are in `docs/CONTRACT.md` and the root README.
- Agent Registry entry: official testnet registry **`<12802,0>`**, token **2139**, token address **`JyP9Vc2zs8dYv8WuALQkk`**, verified Active with spending-contract metadata.
- Approved transaction: **pending finalized live run**.
- Per-payment rejection transaction: **pending finalized live run**.
- Unlisted-payee rejection transaction: **pending finalized live run**.

The live script emits one JSON audit record per payment with the transaction URL. A policy rejection is a successful contract invocation carrying `approved: false`, not necessarily a failed blockchain transaction.

## 5. Concordium components used

**Qualifying integration implemented: CIS-8004 Agent Registry and official Registry MCP service.** `agent/src/registry.ts` obtains a registration payload from the official testnet service, pins the expected contract/module, signs locally, waits for finalization, decodes the Registered event, and verifies the record and contract metadata through on-chain lookups. Private keys never go to MCP. The registry entry supplies an identity anchor alongside spending controls; it does not change contract permissions.

Also used: Concordium Rust/Wasm smart contracts (`concordium-std`), native CCD custody and transfers, account signatures/nonces, testnet gRPC, official `@concordium/web-sdk`, versioned schemas, transaction finalization and CCDScan testnet. All funds are free faucet CCD. No human identity-proof, verified badge or verifiable-credential integration is claimed.

## 6. Honest path to mainnet

The current design is a deliberately small testnet prototype. Anyone can call `propose`; an allow-list constrains destinations but does not authenticate the agent or prove a payment was requested by the owner. Before mainnet, define authorized proposers or signed payment intents and replay protection; review and audit contract limits, day rollover and transfers; add secure operational signing and monitoring; then run a small capped pilot. A future LLM planner can replace the deterministic planner without changing the contract's role as spending authority. No mainnet deployment or audit is claimed.

## Submission receipt

Programme URL: https://www.encodeclub.com/programmes/concordium-trusted-agents-hackathon . The official brief says to submit from the project page and gives a 23:59 UTC closing time; this project retains the earlier 18:59 UTC working deadline.

The approved minimal qualifying addition is now real: testnet CIS-8004 Agent Registry registration plus Registry MCP build/lookup integration. Final eligibility remains the organisers' assessment.

Authenticated project/submission page: **not yet reached**. The public programme page displays **Sign In / Sign Up**; existing Encode account access is needed to reach the entrant's project page. No new account was created. The local browser attempt loaded the page shell but the application bundle did not finish loading; a direct read of that bundle timed out. The public brief was read through Jina's webpage renderer.

Confirmation URL or email: **none; not submitted**.
