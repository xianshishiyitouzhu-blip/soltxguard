# Superteam Agentic Engineering Grant Application — SolTxGuard

> **Note**: This document follows the public grant-application-in-repo format so evaluators can inspect scope, milestones, Solana integration details, and verifiable Proof of Work in one place.

---

## Project Name & One-Liner

**SolTxGuard** — *A deterministic and AI-assisted Solana transaction & multisig pre-flight security reviewer (Web App + OpenAPI 3.0 Agent Endpoint) that translates raw transactions and live RPC simulations into clear risk reports before signing.*

---

## Problem & Motivation

As AI coding/trading agents and multisig signers increasingly construct or review Solana transactions, verifying what an unsigned Base64 payload or multi-instruction proposal actually executes remains error-prone:

- **Blind signing risks**: Raw Base64 messages and complex multi-instruction transactions hide critical state changes such as `SetAuthority`, `SystemProgram::Assign`, SPL token delegation (`Approve` / `ApproveChecked`), account closures (`CloseAccount`), abnormal priority fees, and hidden cross-program invocations (CPIs).
- **Post-mortem gap**: Block explorers excel *after* a transaction lands on-chain, whereas autonomous agents and human multisig reviewers need a deterministic **pre-flight gate** *before* signing.
- **Agent tool-use readiness**: AI agents need a machine-readable OpenAPI endpoint that evaluates a candidate transaction and returns structured risk scores and actionable findings before requesting wallet signatures.

---

## Clear & Shippable MVP Scope (2-Week Delivery)

1. **Transaction & Simulation Inspector (Web App)**
   - Inspect any Solana **Devnet or Mainnet-beta** transaction signature (`getTransaction`) or raw unsigned/signed Base64 payload (Legacy & Versioned `v0` transactions via `@solana/web3.js`).
   - Run live RPC `simulateTransaction` (`sigVerify: false`, `replaceRecentBlockhash: true` for pre-flight unsigned payloads) to capture compute units consumed, simulation errors, program logs, inner CPI instruction traces, writable/signer privilege matrices, and pre/post SOL & token balance deltas.

2. **Deterministic Instruction Decoders & Risk Rules + Plain-English Brief**
   - Parse core Solana programs deterministically: System Program (`Transfer`, `Assign`, `CreateAccount`, `AuthorizeNonceAccount`), SPL Token & Token-2022 (`Transfer`, `TransferChecked`, `SetAuthority`, `Approve`, `ApproveChecked`, `CloseAccount`, `MintTo`, `Burn`), Compute Budget (`SetComputeUnitLimit`, `SetComputeUnitPrice`), Associated Token Program, Memo, and known multisig program contexts (e.g., Squads v3/v4 program identification).
   - Score transactions deterministically (`0–100` across `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) with explicit rule IDs and evidence, paired with a plain-English risk summary (deterministic fallback built-in, plus optional OpenAI-compatible LLM enhancement).

3. **Interactive Devnet Demo Flow (Wallet Adapter Loop)**
   - Connect a Solana wallet (Phantom / Solflare) on **Devnet** via `@solana/wallet-adapter-react`.
   - Load curated safe vs. risky sample transactions (e.g., Safe Memo Audit Ping vs. Simulated `SetAuthority` / `Assign` / `CloseAccount` drains), or construct a live Devnet test transaction, run the pre-flight security check, sign & broadcast to Devnet, and verify directly on Solana Explorer.

4. **OpenAPI / Agent-Ready Endpoint (`/api/v1/review` & `/api/v1/openapi.json`)**
   - Expose a clean REST API with an OpenAPI 3.0.3 schema compatible with [`openapi-agent-bridge`](https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge), enabling AI agents to run automated pre-flight security checks as a standard LLM tool call.

---

## Solana Integration

- **JSON-RPC Inspection & Simulation**: Direct integration via `@solana/web3.js` (`getTransaction`, `simulateTransaction`, `getAccountInfo`, `getLatestBlockhash`) supporting both Legacy and Versioned (`v0`) messages across `devnet` and `mainnet-beta`.
- **Wallet Adapter End-to-End Loop**: Live Devnet transaction construction, pre-flight review, wallet signing, broadcast, confirmation, and clickable **Solana Explorer (`?cluster=devnet`)** proof links.
- **Deterministic On-Chain Awareness**: Recognizes System, SPL Token, Token-2022, Compute Budget, Associated Token, Memo, and Squads multisig program IDs without requiring custom on-chain program deployment.

---

## How I Will Use Agentic Engineering Tools (2-Week Sprint)

I use agentic coding workflows (high-reasoning coding models + automated test generation and verification) to compress a 4–6 week security tooling build into a focused 2-week shippable sprint:

- **Days 1–3**: Scaffold the Next.js TypeScript full-stack app, `@solana/web3.js` transaction decoder (Legacy + `v0`), and RPC simulation service alongside unit tests for core instruction parsers.
- **Days 4–7**: Implement deterministic risk-scoring rules, simulation log/CPI & balance-delta analyzers, `/api/v1/review` + `/api/v1/openapi.json`, and Python `openapi-agent-bridge` integration example + fixture test suite.
- **Days 8–11**: Build the interactive inspection UI, integrate Solana Wallet Adapter for live Devnet transaction signing/broadcasting, and deploy the live MVP to Vercel.
- **Days 12–14**: Execute end-to-end Devnet verification, publish complete documentation & OpenAPI spec, and record a 2–3 minute walkthrough video for final tranche verification.

---

## Tranche Verification Deliverables

- **Live Public MVP URL**: [`https://soltxguard.vercel.app`](https://soltxguard.vercel.app) (deployed on Vercel with working Solana Devnet/Mainnet inspection, live RPC simulation, and Devnet Wallet Adapter test flow; OpenAPI spec at `https://soltxguard.vercel.app/api/v1/openapi.json`).
- **Public Open-Source Repository**: [`https://github.com/xianshishiyitouzhu-blip/soltxguard`](https://github.com/xianshishiyitouzhu-blip/soltxguard) with clean README, architecture docs, automated tests, and OpenAPI schema.
- **Verifiable Devnet Proof**: Live Solana Devnet transaction pre-flight checked (`ALLOW`, score `0/100`, `40,879 CU`) and confirmed on-chain with Memo `SolTxGuard Pre-Flight Verified on Devnet | https://soltxguard.vercel.app`: [`4NUoMNYTZ9...b3ZV2Kr` on Solana Explorer (Devnet)](https://explorer.solana.com/tx/4NUoMNYTZ9BsixBrsCXtteWJ3VWMxXPabPun15WLoLxE57nnka9JS8uTAbtrYc3cwfwFTsan5ZKySD6KAb3ZV2Kr?cluster=devnet).

---

## Builder Background & Proof of Work

- **GitHub**: [`https://github.com/xianshishiyitouzhu-blip`](https://github.com/xianshishiyitouzhu-blip)
- **AI Agent Tooling**: Author of [`openapi-agent-bridge`](https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge) (Python, MIT, `v0.1.0`), a lightweight bridge converting OpenAPI v3 specifications into DeepSeek/OpenAI-compatible function-calling schemas with dynamic HTTP execution.
- **Web3 Infrastructure & Indexing**: Active open-source contributor to [`gloam-labs/wraith`](https://github.com/gloam-labs/wraith) with **7 merged production PRs** (`+4,245 / -237` lines across `#480`, `#501`, `#502`, `#503`, `#504`, `#505`, `#506`) covering RPC filter batching (`<=5x5`), webhook order state-machine guards, HostFnLog serialization, and CSV/Parquet export backpressure; plus merged PR [`Farm-credit/stellar-app-os#1940`](https://github.com/Farm-credit/stellar-app-os/pull/1940) (`+2,662 / -469` lines, perceptual-hashing duplicate detection).
- **Security Focus**: Independent Web3 security researcher with hands-on experience auditing Solana ecosystem protocols and multisig workflows *(respecting responsible disclosure confidentiality)*.
