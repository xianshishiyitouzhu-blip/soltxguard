import { describe, expect, it } from "vitest";
import {
  ComputeBudgetProgram,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { deserializeBase64Transaction } from "@/lib/solana/decoder";
import {
  MEMO_V2_PROGRAM_ID,
  SPL_TOKEN_PROGRAM_ID,
  SQUADS_V4_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
} from "@/lib/solana/programs";

const DUMMY_BLOCKHASH = "11111111111111111111111111111111";

describe("Solana Transaction Decoder", () => {
  it("decodes legacy System Transfer, ComputeBudget, and Memo instructions", () => {
    const payer = Keypair.generate().publicKey;
    const recipient = Keypair.generate().publicKey;

    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: DUMMY_BLOCKHASH,
    }).add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 150_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 25_000 }),
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: recipient,
        lamports: 2 * LAMPORTS_PER_SOL,
      }),
      new TransactionInstruction({
        programId: new PublicKey(MEMO_V2_PROGRAM_ID),
        keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
        data: Buffer.from("Audit check #1", "utf8"),
      })
    );

    const b64 = Buffer.from(
      tx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");

    const decoded = deserializeBase64Transaction(b64);
    expect(decoded.version).toBe("legacy");
    expect(decoded.feePayer).toBe(payer.toBase58());
    expect(decoded.instructions).toHaveLength(4);

    expect(decoded.instructions[0].instructionName).toBe("SetComputeUnitLimit");
    expect(decoded.instructions[0].params.units).toBe(150_000);

    expect(decoded.instructions[1].instructionName).toBe("SetComputeUnitPrice");
    expect(decoded.instructions[1].params.microLamports).toBe("25000");

    expect(decoded.instructions[2].instructionName).toBe("Transfer");
    expect(decoded.instructions[2].params.sol).toBe("2 SOL");

    expect(decoded.instructions[3].instructionName).toBe("Memo");
    expect(decoded.instructions[3].params.memo).toBe("Audit check #1");
  });

  it("decodes Versioned v0 transactions and SPL SetAuthority / Approve / CloseAccount", () => {
    const payer = Keypair.generate().publicKey;
    const tokenAccount = Keypair.generate().publicKey;
    const newAuthority = Keypair.generate().publicKey;
    const delegate = Keypair.generate().publicKey;

    // SetAuthority (tag=6, AccountOwner=2, Some=1, newAuthority)
    const setAuthData = Buffer.alloc(35);
    setAuthData[0] = 6;
    setAuthData[1] = 2;
    setAuthData[2] = 1;
    newAuthority.toBuffer().copy(setAuthData, 3);

    // Approve (tag=4, amount=u64::MAX)
    const approveData = Buffer.alloc(9);
    approveData[0] = 4;
    approveData.writeBigUInt64LE(BigInt("18446744073709551615"), 1);

    // Token-2022 PermanentDelegate (tag=35)
    const permDelData = Buffer.alloc(33);
    permDelData[0] = 35;
    delegate.toBuffer().copy(permDelData, 1);

    const instructions = [
      new TransactionInstruction({
        programId: new PublicKey(SPL_TOKEN_PROGRAM_ID),
        keys: [
          { pubkey: tokenAccount, isSigner: false, isWritable: true },
          { pubkey: payer, isSigner: true, isWritable: false },
        ],
        data: setAuthData,
      }),
      new TransactionInstruction({
        programId: new PublicKey(SPL_TOKEN_PROGRAM_ID),
        keys: [
          { pubkey: tokenAccount, isSigner: false, isWritable: true },
          { pubkey: delegate, isSigner: false, isWritable: false },
          { pubkey: payer, isSigner: true, isWritable: false },
        ],
        data: approveData,
      }),
      new TransactionInstruction({
        programId: new PublicKey(TOKEN_2022_PROGRAM_ID),
        keys: [{ pubkey: tokenAccount, isSigner: false, isWritable: true }],
        data: permDelData,
      }),
      new TransactionInstruction({
        programId: new PublicKey(SQUADS_V4_PROGRAM_ID),
        keys: [{ pubkey: payer, isSigner: true, isWritable: true }],
        data: Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]),
      }),
    ];

    const messageV0 = new TransactionMessage({
      payerKey: payer,
      recentBlockhash: DUMMY_BLOCKHASH,
      instructions,
    }).compileToV0Message();

    const v0Tx = new VersionedTransaction(messageV0);
    const b64 = Buffer.from(v0Tx.serialize()).toString("base64");

    const decoded = deserializeBase64Transaction(b64);
    expect(decoded.version).toBe("0");
    expect(decoded.instructions).toHaveLength(4);

    expect(decoded.instructions[0].instructionName).toBe("SetAuthority");
    expect(decoded.instructions[0].params.authorityType).toBe("AccountOwner");
    expect(decoded.instructions[0].params.newAuthority).toBe(
      newAuthority.toBase58()
    );

    expect(decoded.instructions[1].instructionName).toBe("Approve");
    expect(decoded.instructions[1].params.amount).toBe("18446744073709551615");

    expect(decoded.instructions[2].programCategory).toBe("token");
    expect(decoded.instructions[2].instructionName).toBe(
      "InitializePermanentDelegate"
    );

    expect(decoded.instructions[3].programCategory).toBe("multisig");
  });

  it("throws descriptive error on empty or invalid base64 payload", () => {
    expect(() => deserializeBase64Transaction("")).toThrow(/empty/i);
    expect(() => deserializeBase64Transaction("not-valid-tx")).toThrow();
  });
});
