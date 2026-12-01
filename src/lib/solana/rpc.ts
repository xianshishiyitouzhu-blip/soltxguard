import {
  Connection,
  LAMPORTS_PER_SOL,
  type ParsedInstruction,
  type PartiallyDecodedInstruction,
  type TokenBalance,
  type VersionedTransactionResponse,
} from "@solana/web3.js";
import bs58 from "bs58";
import type {
  AccountPrivilege,
  BalanceDelta,
  DecodedInstruction,
  SimulationSummary,
  SolanaCluster,
} from "../types";
import { classifyProgram } from "./programs";
import {
  decodeInstructionPayload,
  type DeserializedTransactionInfo,
} from "./decoder";

const DEFAULT_RPC_URLS: Record<SolanaCluster, string> = {
  devnet:
    process.env.SOLANA_DEVNET_RPC_URL?.trim() || "https://api.devnet.solana.com",
  "mainnet-beta":
    process.env.SOLANA_MAINNET_RPC_URL?.trim() ||
    "https://api.mainnet-beta.solana.com",
};

export function resolveRpcUrl(cluster: SolanaCluster, customRpcUrl?: string): string {
  if (customRpcUrl && customRpcUrl.trim()) {
    const parsed = new URL(customRpcUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Custom RPC URL must use http:// or https://");
    }
    return parsed.toString();
  }
  return DEFAULT_RPC_URLS[cluster];
}

export function createConnection(cluster: SolanaCluster, customRpcUrl?: string): Connection {
  const endpoint = resolveRpcUrl(cluster, customRpcUrl);
  return new Connection(endpoint, {
    commitment: "confirmed",
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        signal: AbortSignal.timeout(12000),
      }),
  });
}

export function extractCpiProgramsFromLogs(logs: string[]): string[] {
  const cpiPrograms = new Set<string>();
  const invokeRegex = /^Program\s+([1-9A-HJ-NP-Za-km-z]{32,44})\s+invoke\s+\[(\d+)\]/;

  for (const line of logs) {
    const match = invokeRegex.exec(line.trim());
    if (!match) continue;
    const programId = match[1];
    const depth = Number.parseInt(match[2], 10);
    if (depth >= 2) {
      const meta = classifyProgram(programId);
      if (!meta.trustedNative && meta.category === "unknown") {
        cpiPrograms.add(programId);
      }
    }
  }
  return Array.from(cpiPrograms);
}

function formatLamportDelta(lamportsDiff: bigint): string {
  const sign = lamportsDiff < BigInt(0) ? "-" : "+";
  const abs = lamportsDiff < BigInt(0) ? -lamportsDiff : lamportsDiff;
  const whole = abs / BigInt(LAMPORTS_PER_SOL);
  const frac = abs % BigInt(LAMPORTS_PER_SOL);
  if (frac === BigInt(0)) return `${sign}${whole}`;
  const fracStr = frac.toString().padStart(9, "0").replace(/0+$/, "");
  return `${sign}${whole}.${fracStr}`;
}

export function computeBalanceDeltas(
  accountKeys: string[],
  preBalances: number[],
  postBalances: number[],
  preTokenBalances?: TokenBalance[] | null,
  postTokenBalances?: TokenBalance[] | null
): BalanceDelta[] {
  const deltas: BalanceDelta[] = [];

  for (let i = 0; i < Math.min(accountKeys.length, preBalances.length, postBalances.length); i++) {
    const diff = BigInt(postBalances[i]) - BigInt(preBalances[i]);
    if (diff !== BigInt(0)) {
      deltas.push({
        account: accountKeys[i],
        asset: "SOL",
        preAmount: (preBalances[i] / LAMPORTS_PER_SOL).toFixed(6),
        postAmount: (postBalances[i] / LAMPORTS_PER_SOL).toFixed(6),
        delta: formatLamportDelta(diff),
        direction: diff > BigInt(0) ? "in" : "out",
      });
    }
  }

  const tokenMap = new Map<
    string,
    { account: string; mint: string; pre: number; post: number; decimals: number }
  >();

  for (const b of preTokenBalances ?? []) {
    const key = `${b.accountIndex}:${b.mint}`;
    const amt = Number.parseFloat(b.uiTokenAmount.uiAmountString ?? "0");
    tokenMap.set(key, {
      account: b.owner ?? accountKeys[b.accountIndex] ?? `Account#${b.accountIndex}`,
      mint: b.mint,
      pre: Number.isNaN(amt) ? 0 : amt,
      post: 0,
      decimals: b.uiTokenAmount.decimals,
    });
  }

  for (const b of postTokenBalances ?? []) {
    const key = `${b.accountIndex}:${b.mint}`;
    const amt = Number.parseFloat(b.uiTokenAmount.uiAmountString ?? "0");
    const existing = tokenMap.get(key);
    if (existing) {
      existing.post = Number.isNaN(amt) ? 0 : amt;
    } else {
      tokenMap.set(key, {
        account: b.owner ?? accountKeys[b.accountIndex] ?? `Account#${b.accountIndex}`,
        mint: b.mint,
        pre: 0,
        post: Number.isNaN(amt) ? 0 : amt,
        decimals: b.uiTokenAmount.decimals,
      });
    }
  }

  for (const entry of tokenMap.values()) {
    const diff = entry.post - entry.pre;
    if (Math.abs(diff) > 1e-12) {
      const decimals = Math.min(entry.decimals, 6);
      const sign = diff > 0 ? "+" : "";
      deltas.push({
        account: entry.account,
        asset: `SPL (${entry.mint.slice(0, 4)}...${entry.mint.slice(-4)})`,
        mint: entry.mint,
        preAmount: entry.pre.toFixed(decimals),
        postAmount: entry.post.toFixed(decimals),
        delta: `${sign}${diff.toFixed(decimals)}`,
        direction: diff > 0 ? "in" : "out",
      });
    }
  }

  return deltas;
}

function decodeParsedOrPartialInner(
  ix: ParsedInstruction | PartiallyDecodedInstruction,
  index: number,
  parentIndex: number
): DecodedInstruction {
  const programId = ix.programId.toBase58();
  if ("data" in ix && typeof ix.data === "string") {
    const raw = bs58.decode(ix.data);
    const accounts = (ix.accounts ?? []).map((pk) => ({
      pubkey: pk.toBase58(),
      isSigner: false,
      isWritable: false,
    }));
    return decodeInstructionPayload(index, programId, raw, accounts, {
      isInner: true,
      parentIndex,
    });
  }

  const meta = classifyProgram(programId);
  const parsedObj = "parsed" in ix ? (ix.parsed as { type?: string; info?: Record<string, unknown> }) : undefined;
  const action = parsedObj?.type ?? "ParsedInnerInstruction";
  return {
    index,
    programId,
    programName: meta.name,
    programCategory: meta.category,
    instructionName: action,
    summary: `CPI -> ${meta.name}::${action}`,
    accounts: [],
    params: parsedObj?.info ? { info: JSON.stringify(parsedObj.info) } : {},
    rawDataBase58: "",
    isInner: true,
    parentIndex,
  };
}

export interface OnChainInspectionResult {
  version: "legacy" | "0";
  feePayer: string | null;
  recentBlockhash: string;
  accountPrivileges: AccountPrivilege[];
  instructions: DecodedInstruction[];
  simulation: SimulationSummary;
}

export async function fetchAndDecodeOnChainTransaction(
  signature: string,
  cluster: SolanaCluster,
  customRpcUrl?: string
): Promise<OnChainInspectionResult> {
  const connection = createConnection(cluster, customRpcUrl);
  const txResp: VersionedTransactionResponse | null = await connection.getTransaction(
    signature,
    {
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    }
  );

  if (!txResp) {
    throw new Error(
      `Transaction '${signature}' was not found on ${cluster}. Check the cluster or signature.`
    );
  }

  const msg = txResp.transaction.message;
  const version: "legacy" | "0" = txResp.version === "legacy" ? "legacy" : "0";
  const staticKeys = msg.staticAccountKeys.map((k) => k.toBase58());
  const writableLoaded = txResp.meta?.loadedAddresses?.writable.map((k) => k.toBase58()) ?? [];
  const readonlyLoaded = txResp.meta?.loadedAddresses?.readonly.map((k) => k.toBase58()) ?? [];
  const allAccountKeys = [...staticKeys, ...writableLoaded, ...readonlyLoaded];

  const compiledInstructions = msg.compiledInstructions;
  const programIndices = new Set(compiledInstructions.map((ix) => ix.programIdIndex));

  const accountPrivileges: AccountPrivilege[] = allAccountKeys.map((pubkey, idx) => {
    const inStatic = idx < staticKeys.length;
    const isSigner = inStatic ? msg.isAccountSigner(idx) : false;
    const isWritable = inStatic
      ? msg.isAccountWritable(idx)
      : idx < staticKeys.length + writableLoaded.length;
    const source: AccountPrivilege["source"] = inStatic
      ? "static"
      : idx < staticKeys.length + writableLoaded.length
        ? "lookup-writable"
        : "lookup-readonly";

    return {
      pubkey,
      isSigner,
      isWritable,
      isProgram: programIndices.has(idx),
      source,
    };
  });

  const topInstructions: DecodedInstruction[] = compiledInstructions.map((ix, idx) => {
    const programId = allAccountKeys[ix.programIdIndex] ?? `LookupProgram#${ix.programIdIndex}`;
    const accounts = ix.accountKeyIndexes.map((accIdx) => {
      const priv = accountPrivileges[accIdx];
      return priv
        ? { pubkey: priv.pubkey, isSigner: priv.isSigner, isWritable: priv.isWritable }
        : { pubkey: `LookupAccount#${accIdx}`, isSigner: false, isWritable: false };
    });
    return decodeInstructionPayload(idx, programId, ix.data, accounts);
  });

  const innerInstructions: DecodedInstruction[] = [];
  let innerIdx = topInstructions.length;
  for (const group of txResp.meta?.innerInstructions ?? []) {
    for (const innerIx of group.instructions) {
      const programId = allAccountKeys[innerIx.programIdIndex] ?? `LookupProgram#${innerIx.programIdIndex}`;
      const accounts = innerIx.accounts.map((accIdx) => {
        const priv = accountPrivileges[accIdx];
        return priv
          ? { pubkey: priv.pubkey, isSigner: priv.isSigner, isWritable: priv.isWritable }
          : { pubkey: `LookupAccount#${accIdx}`, isSigner: false, isWritable: false };
      });
      const dataBytes = bs58.decode(innerIx.data);
      innerInstructions.push(
        decodeInstructionPayload(innerIdx++, programId, dataBytes, accounts, {
          isInner: true,
          parentIndex: group.index,
        })
      );
    }
  }

  const logs = txResp.meta?.logMessages ?? [];
  const unknownCpiPrograms = Array.from(
    new Set([
      ...extractCpiProgramsFromLogs(logs),
      ...innerInstructions
        .filter((ix) => ix.programCategory === "unknown")
        .map((ix) => ix.programId),
    ])
  );

  const balanceDeltas = txResp.meta
    ? computeBalanceDeltas(
        allAccountKeys,
        txResp.meta.preBalances,
        txResp.meta.postBalances,
        txResp.meta.preTokenBalances,
        txResp.meta.postTokenBalances
      )
    : [];

  return {
    version,
    feePayer: staticKeys[0] ?? null,
    recentBlockhash: msg.recentBlockhash,
    accountPrivileges,
    instructions: [...topInstructions, ...innerInstructions],
    simulation: {
      executed: true,
      mode: "on-chain-tx",
      rpcError: null,
      simulationError: txResp.meta?.err ? JSON.stringify(txResp.meta.err) : null,
      unitsConsumed: txResp.meta?.computeUnitsConsumed ?? null,
      feeLamports: txResp.meta?.fee ?? null,
      logs,
      innerInstructionCount: innerInstructions.length,
      unknownCpiPrograms,
      balanceDeltas,
    },
  };
}

export async function simulatePreFlightTransaction(
  deserialized: DeserializedTransactionInfo,
  cluster: SolanaCluster,
  includeSimulation: boolean,
  customRpcUrl?: string
): Promise<{ simulation: SimulationSummary; extraInnerInstructions: DecodedInstruction[] }> {
  if (!includeSimulation) {
    return {
      simulation: {
        executed: false,
        mode: "skipped",
        rpcError: null,
        simulationError: null,
        unitsConsumed: null,
        feeLamports: null,
        logs: [],
        innerInstructionCount: 0,
        unknownCpiPrograms: [],
        balanceDeltas: [],
      },
      extraInnerInstructions: [],
    };
  }

  try {
    const connection = createConnection(cluster, customRpcUrl);
    const resp = await connection.simulateTransaction(deserialized.versionedTx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "processed",
      innerInstructions: true,
    });

    const value = resp.value;
    const logs = value.logs ?? [];
    const extraInner: DecodedInstruction[] = [];
    let nextIdx = deserialized.instructions.length;

    for (const group of value.innerInstructions ?? []) {
      for (const ix of group.instructions) {
        extraInner.push(decodeParsedOrPartialInner(ix, nextIdx++, group.index));
      }
    }

    const unknownCpiPrograms = Array.from(
      new Set([
        ...extractCpiProgramsFromLogs(logs),
        ...extraInner
          .filter((ix) => ix.programCategory === "unknown")
          .map((ix) => ix.programId),
      ])
    );

    return {
      simulation: {
        executed: true,
        mode: "rpc-simulate",
        rpcError: null,
        simulationError: value.err ? JSON.stringify(value.err) : null,
        unitsConsumed: value.unitsConsumed ?? null,
        feeLamports: null,
        logs,
        innerInstructionCount: extraInner.length,
        unknownCpiPrograms,
        balanceDeltas: [],
      },
      extraInnerInstructions: extraInner,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      simulation: {
        executed: false,
        mode: "rpc-simulate",
        rpcError: `RPC simulation failed cleanly (static decode preserved): ${message}`,
        simulationError: null,
        unitsConsumed: null,
        feeLamports: null,
        logs: [],
        innerInstructionCount: 0,
        unknownCpiPrograms: [],
        balanceDeltas: [],
      },
      extraInnerInstructions: [],
    };
  }
}
