# SolTxGuard

**Deterministic & AI-Assisted Solana Transaction & Multisig Pre-Flight Security Reviewer**

🌐 **Live Demo**: https://soltxguard.vercel.app · 🔌 **OpenAPI Spec**: https://soltxguard.vercel.app/api/v1/openapi.json · ✅ **Verified Devnet Proof TX**: [`4NUoMNYTZ9...b3ZV2Kr`](https://explorer.solana.com/tx/4NUoMNYTZ9BsixBrsCXtteWJ3VWMxXPabPun15WLoLxE57nnka9JS8uTAbtrYc3cwfwFTsan5ZKySD6KAb3ZV2Kr?cluster=devnet)

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org/)
[![Solana](https://img.shields.io/badge/Solana-@solana/web3.js-14F195.svg)](https://solana.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**SolTxGuard** acts as a pre-flight safety gate for human multisig signers and autonomous AI agents. Paste a Solana transaction signature, an unsigned/signed Base64 payload (Legacy or `v0`), or connect a Devnet wallet to decode instructions, run live RPC `simulateTransaction`, evaluate deterministic risk rules (`0–100` score), and expose an OpenAPI 3.0.3 endpoint compatible with [`openapi-agent-bridge`](https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge).

---

## Architecture

```mermaid
flowchart LR
    U["User / Multisig Signer / AI Agent"] -->|"Signature or Raw Base64"| API["POST /api/v1/review"]
    U -->|"OpenAPI Tool Discovery"| SPEC["GET /api/v1/openapi.json"]
    API --> DEC["Binary Instruction Decoder (Legacy & v0)"]
    API --> RPC["Solana JSON-RPC (getTransaction / simulateTransaction)"]
    DEC --> ENG["Deterministic Risk Engine (STG-001 .. STG-012)"]
    RPC --> ENG
    ENG --> BRIEF["Plain-English Risk Brief (Deterministic + Optional LLM)"]
    BRIEF --> UI["Web Inspector + Devnet Wallet Lab"]
```

---

## Key Capabilities

- **Multi-Mode Inspection**:
  - **On-Chain Signature**: Fetches confirmed Legacy and `v0` transactions (including Address Lookup Table `loadedAddresses`, inner CPI instructions, and pre/post SOL + SPL Token balance deltas).
  - **Raw Base64 Pre-Flight**: Deserializes unsigned/signed transactions or raw messages and runs `simulateTransaction` (`sigVerify: false`, `replaceRecentBlockhash: true`) to surface compute units, simulation errors, logs, and hidden CPI program invocations.
- **Deterministic Risk Engine (`STG-001` – `STG-012`)**:
  - Flags SPL Token & Token-2022 `SetAuthority`, `Approve` / `ApproveChecked` (including unlimited `u64::MAX` allowances), `CloseAccount` rent sweeps, and `InitializePermanentDelegate`.
  - Flags System Program `Assign` / `AssignWithSeed` ownership takeovers and `AuthorizeNonceAccount`.
  - Flags abnormal priority fees (`SetComputeUnitPrice`), unverified programs, hidden simulation CPIs, simulation reverts, and fee-payer net asset outflows.
  - Recognizes Squads Multisig v3/v4 contexts alongside System, SPL Token, Token-2022, Compute Budget, ATA, and Memo programs.
- **Interactive Devnet Demo Flow**:
  - Connect Phantom or Solflare on Devnet via `@solana/wallet-adapter-react`, construct a live `0.0001 SOL` self-transfer test transaction, run SolTxGuard pre-flight inspection, sign & broadcast to Devnet, and verify on Solana Explorer.
- **OpenAPI 3.0.3 Agent Integration**:
  - Serve `/api/v1/openapi.json` directly to [`openapi-agent-bridge`](https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge) (see [`examples/agent_bridge_demo.py`](./examples/agent_bridge_demo.py)).

---

## Quick Start

### 1. Install & Run Locally

```bash
pnpm install
cp .env.example .env.local   # optional: configure custom RPC or LLM_API_KEY
pnpm dev
```

Open `http://localhost:3000`.

### 2. Run Type-Check, Tests, and Production Build

```bash
pnpm lint
pnpm test
pnpm build
```

### 3. Call the Pre-Flight API

```bash
curl -X POST http://localhost:3000/api/v1/review \
  -H "Content-Type: application/json" \
  -d '{
    "cluster": "devnet",
    "presetId": "risky-set-authority",
    "includeSimulation": true
  }'
```

### 4. Use with `openapi-agent-bridge` (Python)

```bash
pip install git+https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge.git
python examples/agent_bridge_demo.py
```

---

## Documentation

- [Grant Application (`docs/GRANT-APPLICATION.md`)](./docs/GRANT-APPLICATION.md)
- [Proposal Review & Engineering Notes (`docs/PROPOSAL-REVIEW.md`)](./docs/PROPOSAL-REVIEW.md)

## License

MIT
