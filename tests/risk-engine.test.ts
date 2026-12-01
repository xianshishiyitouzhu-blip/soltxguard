import { describe, expect, it } from "vitest";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { deserializeBase64Transaction } from "@/lib/solana/decoder";
import { evaluateTransactionRisk } from "@/lib/solana/risk-engine";
import {
  computeBalanceDeltas,
  extractCpiProgramsFromLogs,
} from "@/lib/solana/rpc";
import { buildOpenApiSpec } from "@/lib/openapi";
import type { SimulationSummary } from "@/lib/types";

const DUMMY_BLOCKHASH = "11111111111111111111111111111111";

const EMPTY_SIM: SimulationSummary = {
  executed: true,
  mode: "rpc-simulate",
  rpcError: null,
  simulationError: null,
  unitsConsumed: 1200,
  feeLamports: 5000,
  logs: [],
  innerInstructionCount: 0,
  unknownCpiPrograms: [],
  balanceDeltas: [],
};

describe("Deterministic Risk Engine & OpenAPI Spec", () => {
  it("detects System::Assign takeover as CRITICAL BLOCK", () => {
    const payer = Keypair.generate().publicKey;
    const rogueProgram = Keypair.generate().publicKey;

    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: DUMMY_BLOCKHASH,
    }).add(
      SystemProgram.assign({
        accountPubkey: payer,
        programId: rogueProgram,
      })
    );
    const b64 = Buffer.from(
      tx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");
    const decoded = deserializeBase64Transaction(b64);

    const res = evaluateTransactionRisk({
      instructions: decoded.instructions,
      accountPrivileges: decoded.accountPrivileges,
      simulation: EMPTY_SIM,
      feePayer: decoded.feePayer,
    });

    expect(res.findings.some((f) => f.ruleId === "STG-002")).toBe(true);
    expect(res.verdict).toBe("BLOCK");
    expect(res.riskScore).toBeGreaterThanOrEqual(60);
  });

  it("extracts unknown CPI programs from Solana RPC simulation logs", () => {
    const rogueProgram = Keypair.generate().publicKey.toBase58();
    const logs = [
      `Program 11111111111111111111111111111111 invoke [1]`,
      `Program ${rogueProgram} invoke [2]`,
      `Program ${rogueProgram} consumed 4500 of 200000 compute units`,
      `Program ${rogueProgram} success`,
    ];

    const unknownCpis = extractCpiProgramsFromLogs(logs);
    expect(unknownCpis).toEqual([rogueProgram]);

    const res = evaluateTransactionRisk({
      instructions: [],
      accountPrivileges: [],
      simulation: {
        ...EMPTY_SIM,
        logs,
        unknownCpiPrograms: unknownCpis,
      },
      feePayer: null,
    });
    expect(res.findings.some((f) => f.ruleId === "STG-009B")).toBe(true);
  });

  it("computes SOL balance deltas and flags large fee-payer net outflows", () => {
    const payer = Keypair.generate().publicKey.toBase58();
    const dest = Keypair.generate().publicKey.toBase58();

    const deltas = computeBalanceDeltas(
      [payer, dest],
      [5 * LAMPORTS_PER_SOL, 0],
      [2 * LAMPORTS_PER_SOL, 3 * LAMPORTS_PER_SOL]
    );

    expect(deltas).toHaveLength(2);
    expect(deltas[0].direction).toBe("out");
    expect(deltas[0].delta).toBe("-3");

    const res = evaluateTransactionRisk({
      instructions: [],
      accountPrivileges: [],
      simulation: {
        ...EMPTY_SIM,
        balanceDeltas: deltas,
      },
      feePayer: payer,
    });
    expect(res.findings.some((f) => f.ruleId === "STG-007")).toBe(true);
  });

  it("produces an OpenAPI 3.0.3 spec compatible with openapi-agent-bridge", () => {
    const spec = buildOpenApiSpec("https://soltxguard.example.com");
    expect(spec.openapi).toBe("3.0.3");
    const reviewOp = spec.paths["/api/v1/review"].post;
    expect(reviewOp.operationId).toBe("reviewSolanaTransaction");
    const bodySchema = reviewOp.requestBody.content["application/json"].schema;
    expect(bodySchema.type).toBe("object");
    expect(Object.keys(bodySchema.properties)).toContain("transactionBase64");
    expect(Object.keys(bodySchema.properties)).toContain("signature");
  });

  it("flags unknown standalone program invocation", () => {
    const payer = Keypair.generate().publicKey;
    const unknownProg = Keypair.generate().publicKey;
    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: DUMMY_BLOCKHASH,
    }).add(
      new TransactionInstruction({
        programId: unknownProg,
        keys: [{ pubkey: payer, isSigner: true, isWritable: true }],
        data: Buffer.from([1, 2, 3]),
      })
    );
    const decoded = deserializeBase64Transaction(
      Buffer.from(
        tx.serialize({ requireAllSignatures: false, verifySignatures: false })
      ).toString("base64")
    );
    const res = evaluateTransactionRisk({
      instructions: decoded.instructions,
      accountPrivileges: decoded.accountPrivileges,
      simulation: EMPTY_SIM,
      feePayer: decoded.feePayer,
    });
    expect(res.findings.some((f) => f.ruleId === "STG-009")).toBe(true);
    expect(res.riskLevel).toBe("MEDIUM");
  });
});
