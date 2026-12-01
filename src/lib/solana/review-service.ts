import type { ReviewReport, ReviewRequest, SolanaCluster } from "../types";
import { deserializeBase64Transaction } from "./decoder";
import { getPresetById } from "./presets";
import { enhanceBriefWithLlm, evaluateTransactionRisk } from "./risk-engine";
import {
  fetchAndDecodeOnChainTransaction,
  simulatePreFlightTransaction,
} from "./rpc";

const PACKAGE_VERSION = "0.1.0";

function normalizeCluster(cluster?: string): SolanaCluster {
  if (cluster === "mainnet-beta") return "mainnet-beta";
  return "devnet";
}

function buildExplorerUrl(signature: string | null, cluster: SolanaCluster): string | null {
  if (!signature) return null;
  const suffix = cluster === "devnet" ? "?cluster=devnet" : "";
  return `https://explorer.solana.com/tx/${signature}${suffix}`;
}

export async function runTransactionReview(req: ReviewRequest): Promise<ReviewReport> {
  const cluster = normalizeCluster(req.cluster);
  const includeSimulation = req.includeSimulation !== false;
  const includeAiSummary = req.includeAiSummary !== false;

  const trimmedSig = req.signature?.trim() || "";
  const trimmedBase64 = req.transactionBase64?.trim() || "";
  const trimmedPreset = req.presetId?.trim() || "";

  if (!trimmedSig && !trimmedBase64 && !trimmedPreset) {
    throw new Error(
      "Provide one of 'signature', 'transactionBase64', or 'presetId'."
    );
  }

  let inputType: ReviewReport["inputType"];
  let signature: string | null = null;
  let transactionVersion: "legacy" | "0";
  let feePayer: string | null;
  let recentBlockhash: string | null;
  let accountPrivileges;
  let instructions;
  let simulation;

  if (trimmedSig) {
    inputType = "signature";
    signature = trimmedSig;
    const onChain = await fetchAndDecodeOnChainTransaction(
      trimmedSig,
      cluster,
      req.rpcUrl
    );
    transactionVersion = onChain.version;
    feePayer = onChain.feePayer;
    recentBlockhash = onChain.recentBlockhash;
    accountPrivileges = onChain.accountPrivileges;
    instructions = onChain.instructions;
    simulation = onChain.simulation;
  } else {
    let base64Payload = trimmedBase64;
    if (!base64Payload && trimmedPreset) {
      const preset = getPresetById(trimmedPreset);
      if (!preset) {
        throw new Error(`Unknown presetId '${trimmedPreset}'.`);
      }
      inputType = "preset";
      base64Payload = preset.buildBase64();
    } else {
      inputType = "base64";
    }

    const deserialized = deserializeBase64Transaction(base64Payload);
    transactionVersion = deserialized.version;
    feePayer = deserialized.feePayer;
    recentBlockhash = deserialized.recentBlockhash;
    accountPrivileges = deserialized.accountPrivileges;

    const simResult = await simulatePreFlightTransaction(
      deserialized,
      cluster,
      includeSimulation,
      req.rpcUrl
    );
    simulation = simResult.simulation;
    instructions = [...deserialized.instructions, ...simResult.extraInnerInstructions];
  }

  const risk = evaluateTransactionRisk({
    instructions,
    accountPrivileges,
    simulation,
    feePayer,
  });

  const briefResult = includeAiSummary
    ? await enhanceBriefWithLlm({
        deterministicBrief: risk.deterministicBrief,
        riskScore: risk.riskScore,
        riskLevel: risk.riskLevel,
        verdict: risk.verdict,
        instructions,
        findings: risk.findings,
      })
    : { brief: risk.deterministicBrief, source: "deterministic" as const };

  return {
    version: PACKAGE_VERSION,
    reviewedAt: new Date().toISOString(),
    cluster,
    inputType,
    signature,
    transactionVersion,
    feePayer,
    recentBlockhash,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    verdict: risk.verdict,
    findings: risk.findings,
    instructions,
    accountPrivileges,
    simulation,
    plainEnglishBrief: briefResult.brief,
    briefSource: briefResult.source,
    explorerUrl: buildExplorerUrl(signature, cluster),
  };
}
