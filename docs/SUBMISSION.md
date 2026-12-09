# Agent Spend Guard — submission notes

Status: **final**. The text of sections 1, 5 and 6 is what the hackathon submission form holds. Hard deadline kept by the team: **9 December 2026, 18:59 UTC** (10 December 01:59 Bangkok).

## 1. What we built, team, and what works today

Agent Spend Guard puts an agent's spending budget inside a Concordium smart contract. The owner chooses a per-payment limit, a daily spending limit and allowed recipients. An agent proposes payments; the contract transfers CCD only when the policy permits it, and emits a decision event for both approvals and policy rejections.

The TypeScript agent uses a deterministic request planner and the official Concordium SDK. It submits proposals, waits for finalization and prints schema-decoded decisions with CCDScan links. It deliberately submits excessive requests to demonstrate that enforcement lives on-chain, not in the planner. No runtime LLM or paid API is required.

Team: operator-led, AI-assisted build. Bob (smart contract and testnet deployment), Cody (agent, demo and documentation) and Nous (coordination) are AI workers, not registered entrants; the entrant is the operator's registered hackathon account.

Verified status: Bob deployed `spend_guard <13357,0>` on testnet and finalized a 1 CCD approval and a 2 CCD policy rejection. The agent is also registered in the official testnet CIS-8004 Registry `<12802,0>` as token **2139**, address **`JyP9Vc2zs8dYv8WuALQkk`**. An on-chain lookup verifies Active status, the owner/payment wallet, and `spendGuard=13357,0` metadata. The separate local simulation and first-cut video are explicitly simulation only. TypeScript checking and five tests passed. The agent's final live testnet run (9 December 2026, 14:41 UTC) produced one approved payment and two policy rejections, all finalized on-chain (section 4).

Registration transaction: [144da75859c8f9d45276015f30fb8487bcb439cee1a1746c078ee622fe8e669c](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=144da75859c8f9d45276015f30fb8487bcb439cee1a1746c078ee622fe8e669c). Public evidence: `agent/registry/registration.json`, `agent/registry/verification.json`. This real registration binds public metadata to the contract; it does not establish verified-human identity or enforce caller authentication inside `spend_guard`. No hosted Agent Card or verified-human badge is claimed.

## 2. Public source repository

https://github.com/oll4com/agent-spend-guard — public repository under `oll4com`; the source is published on `main` with the operator's approval. It has an MIT license, locked Node dependencies and reproducible commands. The publication audit checks tracked files, `git log -p`, all reachable blobs and known private values. `contract/private/` is explicitly ignored.

## 3. Demo video (at most 3 minutes)

Final video: `demo/video/agent-spend-guard.mp4` in the repository (2 min 55 s, H.264, 1280×720, 1.1 MB). It was recorded from a real run on the Concordium testnet and shows, in order:

- the budget problem and the deployed contract's policy (`spend_guard <13357,0>`: 1 CCD per payment, 5 CCD per day, allowed payees only);
- the live Agent Registry verification (CIS-8004 `<12802,0>`, token 2139, Active);
- the live agent run `./demo/run-demo.sh`: a 1 CCD approval, a 2 CCD per-payment rejection and a 0.5 CCD unlisted-payee rejection, each with its finalized transaction hash;
- what is proven on testnet, the prototype's limits and the path to mainnet.

The video was recorded with ffmpeg, Xvfb and xterm from the terminal output of the real run; no narration or paid service was used. The earlier first cut (`demo/output/agent-spend-guard-first-cut.mp4`, 67 seconds) records the local simulation and is labelled **not on-chain evidence**; it is not the submission video.

## 4. Running testnet evidence for judges

- Contract instance: **`<13357,0>`**, testnet. Deployment and finalized contract-demo approval/rejection URLs are in `docs/CONTRACT.md` and the root README.
- Agent Registry entry: official testnet registry **`<12802,0>`**, token **2139**, token address **`JyP9Vc2zs8dYv8WuALQkk`**, verified Active with spending-contract metadata.
- Agent-approved transaction (1 CCD to the allowed payee): [e087f890c4732dcaa07dc544ec7aa678d28a36df19ecfbda0574ad0e3aa42036](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=e087f890c4732dcaa07dc544ec7aa678d28a36df19ecfbda0574ad0e3aa42036).
- Agent per-payment rejection transaction (2 CCD): [7c919bd7ae644590b9cbbb8ad42920f23d757d45b81e2b17b175afb49bdb1ca1](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=7c919bd7ae644590b9cbbb8ad42920f23d757d45b81e2b17b175afb49bdb1ca1).
- Agent unlisted-payee rejection transaction (0.5 CCD): [b9d867c02cd9322788615897fd43d8b61ea35a155e37f5b3194a24d314e06d69](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=b9d867c02cd9322788615897fd43d8b61ea35a155e37f5b3194a24d314e06d69).

The live script emits one JSON audit record per payment with the transaction URL. A policy rejection is a successful contract invocation carrying `approved: false`, not necessarily a failed blockchain transaction.

## 5. Concordium components used

**Qualifying integration implemented: CIS-8004 Agent Registry and official Registry MCP service.** `agent/src/registry.ts` obtains a registration payload from the official testnet service, pins the expected contract/module, signs locally, waits for finalization, decodes the Registered event, and verifies the record and contract metadata through on-chain lookups. Private keys never go to MCP. The registry entry supplies an identity anchor alongside spending controls; it does not change contract permissions.

Also used: Concordium Rust/Wasm smart contracts (`concordium-std`), native CCD custody and transfers, account signatures/nonces, testnet gRPC, official `@concordium/web-sdk`, versioned schemas, transaction finalization and CCDScan testnet. All funds are free faucet CCD. No human identity-proof, verified badge or verifiable-credential integration is claimed.

## 6. Honest path to mainnet

The current design is a deliberately small testnet prototype. Anyone can call `propose`; an allow-list constrains destinations but does not authenticate the agent or prove a payment was requested by the owner. Before mainnet, define authorized proposers or signed payment intents and replay protection; review and audit contract limits, day rollover and transfers; add secure operational signing and monitoring; then run a small capped pilot. A future LLM planner can replace the deterministic planner without changing the contract's role as spending authority. No mainnet deployment or audit is claimed.

## Submission receipt

Programme URL: https://www.encodeclub.com/programmes/concordium-trusted-agents-hackathon . The official brief says to submit from the project page and gives a 23:59 UTC closing time; this project retains the earlier 18:59 UTC working deadline.

The approved minimal qualifying addition is now real: testnet CIS-8004 Agent Registry registration plus Registry MCP build/lookup integration. Final eligibility remains the organisers' assessment.

Authenticated project page: reached on 9 December 2026 with the entrant's existing Encode Club session (programme dashboard: `https://www.encodeclub.com/my-programmes/concordium-trusted-agents-hackathon`). No new account was created.

Submitted: **yes**, 9 December 2026 at 16:46 UTC (one press of "Submit Checkpoint"; the page showed "Success! Your submission has been saved." and the checkpoint button changed from "Submit Now" to "View / Edit Submission"). Evidence: `demo/output/encode-confirmation.png`.

Final project URL: the platform gives no separate public project URL. The submission is on the authenticated programme page https://www.encodeclub.com/my-programmes/concordium-trusted-agents-hackathon (Checkpoint 2/2: Final Submissions, "View / Edit Submission").

Fields as submitted: description, code repository https://github.com/oll4com/agent-spend-guard, demo video https://github.com/oll4com/agent-spend-guard/blob/main/demo/video/agent-spend-guard.mp4 (the draft held the repository link in this field; it was replaced before submitting), testnet link, components (Agent Registry MCP server only; no badge), path to mainnet. Slides and Live Demo were left empty (optional). No confirmation e-mail had been looked for at the time of this note.
