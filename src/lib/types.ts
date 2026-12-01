export type SolanaCluster = "devnet" | "mainnet-beta";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type FindingSeverity = "INFO" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface AccountPrivilege {
  pubkey: string;
  isSigner: boolean;
  isWritable: boolean;
  isProgram: boolean;
  source: "static" | "lookup-writable" | "lookup-readonly";
  label?: string;
}

export interface DecodedInstruction {
  index: number;
  programId: string;
  programName: string;
  programCategory:
    | "system"
    | "token"
    | "compute"
    | "ata"
    | "memo"
    | "multisig"
    | "defi"
    | "unknown";
  instructionName: string;
  summary: string;
  accounts: {
    pubkey: string;
    role?: string;
    isSigner: boolean;
    isWritable: boolean;
  }[];
  params: Record<string, string | number | boolean | null>;
  rawDataBase58: string;
  isInner?: boolean;
  parentIndex?: number;
}

export interface RiskFinding {
  ruleId: string;
  severity: FindingSeverity;
  scoreDelta: number;
  title: string;
  description: string;
  evidence: string[];
  recommendation: string;
  instructionIndices: number[];
}

export interface BalanceDelta {
  account: string;
  asset: string;
  mint?: string;
  preAmount: string;
  postAmount: string;
  delta: string;
  direction: "in" | "out" | "unchanged";
}

export interface SimulationSummary {
  executed: boolean;
  mode: "rpc-simulate" | "on-chain-tx" | "skipped";
  rpcError: string | null;
  simulationError: string | null;
  unitsConsumed: number | null;
  feeLamports: number | null;
  logs: string[];
  innerInstructionCount: number;
  unknownCpiPrograms: string[];
  balanceDeltas: BalanceDelta[];
}

export interface ReviewRequest {
  cluster?: SolanaCluster;
  rpcUrl?: string;
  signature?: string;
  transactionBase64?: string;
  presetId?: string;
  includeSimulation?: boolean;
  includeAiSummary?: boolean;
}

export interface ReviewReport {
  version: string;
  reviewedAt: string;
  cluster: SolanaCluster;
  inputType: "signature" | "base64" | "preset";
  signature: string | null;
  transactionVersion: "legacy" | "0";
  feePayer: string | null;
  recentBlockhash: string | null;
  riskScore: number;
  riskLevel: RiskLevel;
  verdict: "ALLOW" | "CAUTION" | "BLOCK";
  findings: RiskFinding[];
  instructions: DecodedInstruction[];
  accountPrivileges: AccountPrivilege[];
  simulation: SimulationSummary;
  plainEnglishBrief: string;
  briefSource: "llm" | "deterministic";
  explorerUrl: string | null;
}

export interface SamplePreset {
  id: string;
  name: string;
  badge: "SAFE" | "CAUTION" | "DANGEROUS";
  description: string;
  cluster: SolanaCluster;
  buildBase64: () => string;
}
