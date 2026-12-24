# Agent Spend Guard contract integration

Status: **deployed and verified on Concordium TESTNET**, 9 December 2026. Bob's contract scope is complete.

Contract address: **`<13357,0>`**. Contract name: **`spend_guard`**.
Machine-readable integration data: `contract/deployment.json`.

Project root: `/home/proxmoxusr/agent-workspace/active/20261209-concordium-hackathon`.
Source: `contract/src/lib.rs`. Contract name: `spend_guard` (V1).

## Interface

All `Amount` values in JSON are decimal **strings in microCCD** (1 CCD = 1,000,000 microCCD).
Account addresses use Concordium base58 encoding.

| Entrypoint | Parameter | Permissions / result |
| --- | --- | --- |
| init | `{"per_payment":"1000000","daily":"5000000"}` | Transaction origin becomes owner; initial allow-list empty |
| deposit | none | Any caller; attach CCD to fund the contract |
| propose | `{"recipient":"<account>","amount":"1000000","memo":"demo"}` | Any caller; return and emit `Decision` |
| set_limits | `{"per_payment":"1000000","daily":"5000000"}` | Owner only |
| allow | `{"payee":"<account>","enabled":true}` | Owner only |
| withdraw | `"1000000"` | Owner only; transfers to owner |
| view | none | Read current limits, owner, spent_today, UTC epoch day and balance |

Decision fields in serialization order: recipient (32 bytes), amount (u64 LE), approved (bool), reason (u8). No enum tag. Reasons: 0 approved, 1 over per-payment limit, 2 over daily limit, 3 payee not allowed, 4 insufficient contract balance. Checks run in that order. Policy denials are **successful transactions** with `approved: false`; inspect the event, not only transaction success. Malformed inputs and execution/transfer failures may still reject a transaction.

Daily accounting uses chain slot time, UTC midnight boundaries. Owner withdrawals are budget recovery, not agent spending. Memo is accepted but is not in the Decision event. Proposals are intentionally publicly callable: this enforces aggregate spending policy, not agent authentication, replay prevention, or invoice uniqueness.

## Deployment / keys

Module reference: `e8d2b9f10ce40bcc9c30b58f011a5b90756123b4fce99ec45911bf9ee34a7e11`.
Deployment finalized: [a85fa541259acf7d0b0738ac4f2254272e209620b4a495b7f22a8dece5927c6f](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=a85fa541259acf7d0b0738ac4f2254272e209620b4a495b7f22a8dece5927c6f).
Contract instance: `{ "index": 13357, "subindex": 0 }`.

### Finalized demo transactions

| Action | CCDScan transaction |
| --- | --- |
| Initialize | [07bf16bcbacef90f090f02ed03391b05737bed5b26076d72d2963294ec1c9c85](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=07bf16bcbacef90f090f02ed03391b05737bed5b26076d72d2963294ec1c9c85) |
| Deposit 10 CCD | [44fd7a74f9cb0afe8339be970fcb63180379896ed3acb0eb08a7fc46460dd91f](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=44fd7a74f9cb0afe8339be970fcb63180379896ed3acb0eb08a7fc46460dd91f) |
| Allow demo payee | [a3f1098fe1fae92b41087b439583f17e587144117b45e7d04478bbf826b928af](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=a3f1098fe1fae92b41087b439583f17e587144117b45e7d04478bbf826b928af) |
| **Approve and transfer 1 CCD** | [0fe6d8d29a281472918adceb68b47d75ca954d8d0a920cfef5e005a305ecbdf5](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=0fe6d8d29a281472918adceb68b47d75ca954d8d0a920cfef5e005a305ecbdf5) |
| **Reject 2 CCD proposal by policy** | [8772a837152d5f7d55feea6f32d41d5acb71def0110f1a2290dc1dd7cbc357ab](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=8772a837152d5f7d55feea6f32d41d5acb71def0110f1a2290dc1dd7cbc357ab) |

Both proposal transactions succeeded at the chain level. Their decoded decisions are respectively
`{ "amount": "1000000", "approved": true, "reason": 0 }` and
`{ "amount": "2000000", "approved": false, "reason": 1 }`.
The recipient in both is the owner account below, used as the demo payee.
Finalized transaction summaries, including transfer and log events, are in `contract/evidence/`.

Verified post-demo state at `2026-12-09T14:15:15.577Z`: balance **9 CCD**, spent_today **1 CCD**, per-payment limit **1 CCD**, daily limit **5 CCD**. Later agent transactions can change this snapshot.
Testnet account: `4okXASFzhSdXwmeCzPkzGXVV2QPxEPSgxrehCNThSZRd7Ss1hE`.
Official test identity provider issued the credential without human authentication.
Account creation finalized: `65324e1c7fa073f70fd7a42097f6bbfb23ed0306887cd4670c8cacff63c92c9f`.
Official faucet finalized: `869b069387ca3b08a98f67cbcc94c2a6428e88b3265bcdc07c793ad797e8023b` (20,000 free test CCD).

Private SDK/browser-wallet-format export: `contract/private/account.json`, mode `0600`; directory mode `0700`.
Seed and identity material are in the same ignored private directory. Never commit, print, publish, or include them in a submission ZIP.
Public metadata is in `contract/account-public.json` and `contract/faucet.json`.

The resumable `contract/scripts/deploy-testnet.mjs` deploys, initializes, deposits 10 CCD, allows the owner as demo payee, proposes 1 CCD (approved), then proposes 2 CCD (rejected by the 1 CCD per-payment cap). It saves transaction hashes before finalization in `contract/deployment.json` and chain summaries in `contract/evidence/`.

Official setup and faucet: https://docs.concordium.com/en/mainnet/tutorials/setup-env.html
Official testnet wallet proxy: https://wallet-proxy.testnet.concordium.com
Official testnet gRPC endpoint: https://grpc.testnet.concordium.com:20000

Local toolchain installs are kept under `contract/.cargo`, `contract/.rustup` and `contract/.tools` (gitignored).

## Commands

From the project root:

```sh
bash contract/scripts/build.sh
npm ci --prefix contract/scripts --no-audit --no-fund
node contract/scripts/deploy-testnet.mjs
node contract/scripts/verify-testnet.mjs
```

The deployment command resumes the transaction journal; keep `deployment.json` to avoid repeat deposits/proposals.
It is pinned to the official TESTNET node and rejects account exports marked for another environment.
The verification command only simulates calls and needs no private keys.
It works on a fresh clone without the Rust build, because `contract/dist/spend_guard.schema.bin` is committed; the other `dist` files come from `build.sh`.

Built artifacts: `contract/dist/spend_guard.wasm.v1` (versioned deployable module),
`contract/dist/spend_guard.schema.bin` (versioned module schema),
`contract/dist/spend_guard.schema.b64`, and readable schemas in `contract/dist/schema/`.

SDK integration uses `@concordium/web-sdk` v12 (exact dependency resolution in `contract/scripts/package-lock.json`).
Use `serializeUpdateContractParameters(ContractName.fromString('spend_guard'), EntrypointName.fromString('propose'), params, schemaBuffer)`.
Pass an exact-size ArrayBuffer, e.g. `Uint8Array.from(fs.readFileSync(schemaPath)).buffer`, rather than a pooled Node Buffer's untrimmed `.buffer`.
Init payload field `initName` takes a **ContractName** (`spend_guard`), not an InitName: the SDK prefixes `init_` when serializing.
Actual updates use `Transaction.updateContract` with a 30,000 execution-energy cap in the demo.
Wait for finalization and decode logged `Decision` bytes using `ContractEvent.toBuffer(event)`.
Read-only results are SDK `ReturnValue` objects: unwrap with `ReturnValue.toBuffer()` before schema decoding.
Schema-decoded integer fields such as `reason` may be JavaScript `bigint`; use `Number(reason)` for the small reason code. `Amount` fields are decimal strings.

Build verified with Rust 1.100.1, `concordium-std` 11.0.0, cargo-concordium 5.0.0 and target `wasm32v1-none`.
All three unit tests passed (policy precedence/boundaries, overflow, UTC day rollover).
Nine live read-only checks passed: all three owner-only methods reject a non-owner; public callers can propose; over-limit and unlisted proposals return policy decisions; owner withdrawal and payable deposit work; malformed proposals reject. The check also confirms that simulations leave chain state unchanged. Evidence: `contract/evidence/read-only-checks.json`.
The module has an embedded schema; a containerized `--verifiable` build was not used.
An initial initialization attempt rejected with `InvalidInitMethod` due to a double `init_` prefix; the fixed script uses `ContractName`. The failed attempt is preserved as `initRejected` in the journal.
The deployment script hashes `Transaction.serializeBlockItem(signed)` directly because the SDK 12.1 V0 hash helper omits the block-item kind. Node-returned hashes are recorded and were verified against finalized chain results.
