import {
  ComputeBudgetProgram,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import type { SamplePreset } from "../types";
import { MEMO_V2_PROGRAM_ID, SPL_TOKEN_PROGRAM_ID } from "./programs";

// Deterministic public test pubkeys (do not correspond to funded keys; purely for structural inspection & simulation tests)
const DEMO_FEE_PAYER = new PublicKey("11111111111111111111111111111112");
const DEMO_RECIPIENT = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const DEMO_TOKEN_ACCOUNT = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const DEMO_ATTACKER_KEY = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const DEMO_BLOCKHASH = "11111111111111111111111111111111";

function serializeLegacyTx(instructions: TransactionInstruction[]): string {
  const tx = new Transaction({
    feePayer: DEMO_FEE_PAYER,
    recentBlockhash: DEMO_BLOCKHASH,
  });
  for (const ix of instructions) {
    tx.add(ix);
  }
  const bytes = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  return Buffer.from(bytes).toString("base64");
}

function buildMemoInstruction(message: string): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(MEMO_V2_PROGRAM_ID),
    keys: [{ pubkey: DEMO_FEE_PAYER, isSigner: true, isWritable: false }],
    data: Buffer.from(message, "utf8"),
  });
}

function buildSetAuthorityInstruction(): TransactionInstruction {
  // SPL Token SetAuthority opcode = 6, authorityType = 2 (AccountOwner), hasNewAuthority = 1, newAuthority = 32 bytes
  const data = Buffer.alloc(35);
  data[0] = 6;
  data[1] = 2; // AccountOwner
  data[2] = 1; // Some(newAuthority)
  DEMO_ATTACKER_KEY.toBuffer().copy(data, 3);

  return new TransactionInstruction({
    programId: new PublicKey(SPL_TOKEN_PROGRAM_ID),
    keys: [
      { pubkey: DEMO_TOKEN_ACCOUNT, isSigner: false, isWritable: true },
      { pubkey: DEMO_FEE_PAYER, isSigner: true, isWritable: false },
    ],
    data,
  });
}

function buildCloseAccountInstruction(): TransactionInstruction {
  // SPL Token CloseAccount opcode = 9
  return new TransactionInstruction({
    programId: new PublicKey(SPL_TOKEN_PROGRAM_ID),
    keys: [
      { pubkey: DEMO_TOKEN_ACCOUNT, isSigner: false, isWritable: true },
      { pubkey: DEMO_ATTACKER_KEY, isSigner: false, isWritable: true },
      { pubkey: DEMO_FEE_PAYER, isSigner: true, isWritable: false },
    ],
    data: Buffer.from([9]),
  });
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "safe-memo-ping",
    name: "Safe Memo Audit Ping",
    badge: "SAFE",
    description:
      "ComputeBudget + SPL Memo v2 transaction with zero asset outflows or authority changes.",
    cluster: "devnet",
    buildBase64: () =>
      serializeLegacyTx([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1_000 }),
        buildMemoInstruction("SolTxGuard Devnet Pre-Flight Verified"),
      ]),
  },
  {
    id: "caution-sol-transfer",
    name: "2.5 SOL Transfer + Memo",
    badge: "CAUTION",
    description:
      "Standard SystemProgram::Transfer moving 2.5 SOL; triggers outflow confirmation check.",
    cluster: "devnet",
    buildBase64: () =>
      serializeLegacyTx([
        SystemProgram.transfer({
          fromPubkey: DEMO_FEE_PAYER,
          toPubkey: DEMO_RECIPIENT,
          lamports: Math.round(2.5 * LAMPORTS_PER_SOL),
        }),
        buildMemoInstruction("Treasury invoice #1042"),
      ]),
  },
  {
    id: "risky-set-authority",
    name: "Malicious SetAuthority + CloseAccount",
    badge: "DANGEROUS",
    description:
      "Hidden token account owner takeover (SetAuthority) paired with CloseAccount rent drain.",
    cluster: "devnet",
    buildBase64: () =>
      serializeLegacyTx([
        buildMemoInstruction("Claim Airdrop"),
        buildSetAuthorityInstruction(),
        buildCloseAccountInstruction(),
      ]),
  },
  {
    id: "risky-system-assign",
    name: "Malicious System::Assign Takeover",
    badge: "DANGEROUS",
    description:
      "Reassigns account program ownership via System Program Assign — classic blind-signing drain pattern.",
    cluster: "devnet",
    buildBase64: () =>
      serializeLegacyTx([
        SystemProgram.assign({
          accountPubkey: DEMO_FEE_PAYER,
          programId: DEMO_ATTACKER_KEY,
        }),
      ]),
  },
];

export function getPresetById(presetId: string): SamplePreset | undefined {
  return SAMPLE_PRESETS.find((preset) => preset.id === presetId);
}
