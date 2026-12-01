import type {
  AccountPrivilege,
  DecodedInstruction,
  FindingSeverity,
  RiskFinding,
  RiskLevel,
  SimulationSummary,
} from "../types";
import { classifyProgram, shortenAddress } from "./programs";

const SEVERITY_ORDER: Record<FindingSeverity, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  INFO: 1,
};

const MAX_U64_THRESHOLD = BigInt("18000000000000000000"); // near u64::MAX unlimited approval pattern

export interface RiskEvaluationInput {
  instructions: DecodedInstruction[];
  accountPrivileges: AccountPrivilege[];
  simulation: SimulationSummary;
  feePayer: string | null;
}

export interface RiskEvaluationOutput {
  riskScore: number;
  riskLevel: RiskLevel;
  verdict: "ALLOW" | "CAUTION" | "BLOCK";
  findings: RiskFinding[];
  deterministicBrief: string;
}

export function scoreToRiskLevel(score: number): {
  riskLevel: RiskLevel;
  verdict: "ALLOW" | "CAUTION" | "BLOCK";
} {
  if (score >= 70) {
    return { riskLevel: "CRITICAL", verdict: "BLOCK" };
  }
  if (score >= 45) {
    return { riskLevel: "HIGH", verdict: "BLOCK" };
  }
  if (score >= 20) {
    return { riskLevel: "MEDIUM", verdict: "CAUTION" };
  }
  return { riskLevel: "LOW", verdict: "ALLOW" };
}

export function evaluateTransactionRisk(input: RiskEvaluationInput): RiskEvaluationOutput {
  const findings: RiskFinding[] = [];
  const { instructions, accountPrivileges, simulation, feePayer } = input;

  for (const ix of instructions) {
    if (ix.programCategory === "token" && ix.instructionName === "SetAuthority") {
      const hasNewAuthority = Boolean(ix.params.hasNewAuthority);
      const authorityType = String(ix.params.authorityType ?? "Unknown");
      const newAuthority = ix.params.newAuthority ? String(ix.params.newAuthority) : null;

      if (hasNewAuthority) {
        findings.push({
          ruleId: "STG-001",
          severity: "CRITICAL",
          scoreDelta: 55,
          title: `Token Authority Transfer (${authorityType})`,
          description: `Instruction #${ix.index + 1} transfers ${authorityType} control to ${newAuthority ? shortenAddress(newAuthority) : "an external address"}. This permanently changes ownership or mint/freeze permissions.`,
          evidence: [
            `Program: ${ix.programName}`,
            `Target: ${ix.accounts[0]?.pubkey ?? "unknown"}`,
            `New Authority: ${newAuthority ?? "unknown"}`,
          ],
          recommendation:
            "Do not sign unless you explicitly intend to hand over token/mint authority to the destination address.",
          instructionIndices: [ix.index],
        });
      } else {
        findings.push({
          ruleId: "STG-001B",
          severity: "MEDIUM",
          scoreDelta: 25,
          title: `Irreversible Authority Renounce (${authorityType})`,
          description: `Instruction #${ix.index + 1} permanently sets ${authorityType} authority to None.`,
          evidence: [`Target: ${ix.accounts[0]?.pubkey ?? "unknown"}`],
          recommendation:
            "Confirm you intend to permanently revoke this authority; renouncing cannot be undone.",
          instructionIndices: [ix.index],
        });
      }
    }

    if (
      ix.programCategory === "system" &&
      (ix.instructionName === "Assign" || ix.instructionName === "AssignWithSeed")
    ) {
      const newOwner = String(ix.params.newOwner ?? "unknown");
      findings.push({
        ruleId: "STG-002",
        severity: "CRITICAL",
        scoreDelta: 60,
        title: "Account Program Ownership Reassignment (System::Assign)",
        description: `Instruction #${ix.index + 1} reassigns the owning program of ${shortenAddress(ix.accounts[0]?.pubkey ?? "unknown")} to ${shortenAddress(newOwner)}. Malicious transactions use Assign to seize user-owned accounts.`,
        evidence: [
          `Target Account: ${ix.accounts[0]?.pubkey ?? "unknown"}`,
          `New Program Owner: ${newOwner}`,
        ],
        recommendation:
          "Reject immediately unless executing a known wallet/program account migration you initiated.",
        instructionIndices: [ix.index],
      });
    }

    if (
      ix.programCategory === "token" &&
      (ix.instructionName === "Approve" || ix.instructionName === "ApproveChecked")
    ) {
      const delegate = ix.params.delegate ? String(ix.params.delegate) : "unknown";
      let isUnlimited = false;
      try {
        if (ix.params.amount && BigInt(String(ix.params.amount)) >= MAX_U64_THRESHOLD) {
          isUnlimited = true;
        }
      } catch {
        isUnlimited = false;
      }

      findings.push({
        ruleId: "STG-003",
        severity: isUnlimited ? "CRITICAL" : "HIGH",
        scoreDelta: isUnlimited ? 55 : 40,
        title: isUnlimited
          ? "Unlimited SPL Token Delegate Approval"
          : "SPL Token Delegate Approval",
        description: `Instruction #${ix.index + 1} grants spending delegate rights to ${shortenAddress(delegate)} (raw allowance: ${ix.params.amount ?? "unknown"}).`,
        evidence: [
          `Delegate: ${delegate}`,
          `Raw Amount: ${ix.params.amount ?? "unknown"}`,
        ],
        recommendation:
          "Verify the delegate contract address and ensure allowance is bounded strictly to the intended swap/transfer amount.",
        instructionIndices: [ix.index],
      });
    }

    if (ix.programCategory === "token" && ix.instructionName === "CloseAccount") {
      const destination = ix.params.destination ? String(ix.params.destination) : "unknown";
      const externalDest = Boolean(feePayer && destination !== feePayer);
      findings.push({
        ruleId: "STG-004",
        severity: "HIGH",
        scoreDelta: externalDest ? 40 : 30,
        title: "Token Account Closure & Rent Sweep",
        description: `Instruction #${ix.index + 1} closes token account ${shortenAddress(ix.accounts[0]?.pubkey ?? "unknown")} and sweeps rent lamports to ${shortenAddress(destination)}.`,
        evidence: [
          `Account Closed: ${ix.accounts[0]?.pubkey ?? "unknown"}`,
          `SOL Destination: ${destination}`,
        ],
        recommendation:
          "Confirm the token account balance is expected to be zero and the rent recipient belongs to you.",
        instructionIndices: [ix.index],
      });
    }

    if (ix.programCategory === "system" && ix.instructionName === "AuthorizeNonceAccount") {
      findings.push({
        ruleId: "STG-005",
        severity: "HIGH",
        scoreDelta: 45,
        title: "Durable Nonce Authority Transfer",
        description: `Instruction #${ix.index + 1} transfers durable nonce authority to ${String(ix.params.newAuthority ?? "unknown")}.`,
        evidence: [`New Authority: ${String(ix.params.newAuthority ?? "unknown")}`],
        recommendation: "Verify the target authority before transferring durable nonce control.",
        instructionIndices: [ix.index],
      });
    }

    if (ix.programCategory === "token" && ix.instructionName === "InitializePermanentDelegate") {
      findings.push({
        ruleId: "STG-006",
        severity: "HIGH",
        scoreDelta: 40,
        title: "Token-2022 Permanent Delegate Enabled",
        description: `Instruction #${ix.index + 1} configures a Token-2022 permanent delegate that can transfer or burn tokens from any holder account.`,
        evidence: [`Permanent Delegate: ${String(ix.params.delegate ?? "unknown")}`],
        recommendation: "Ensure this mint extension is intentional for regulated/custodial token logic.",
        instructionIndices: [ix.index],
      });
    }

    if (ix.programCategory === "compute" && ix.instructionName === "SetComputeUnitPrice") {
      try {
        const price = BigInt(String(ix.params.microLamports ?? "0"));
        if (price >= BigInt(1_000_000)) {
          findings.push({
            ruleId: "STG-008",
            severity: "MEDIUM",
            scoreDelta: 20,
            title: "Unusually High Priority Fee Rate",
            description: `Instruction #${ix.index + 1} sets compute unit price to ${price.toString()} micro-lamports/CU, which may drain extra SOL in fees.`,
            evidence: [`Compute Unit Price: ${price.toString()} micro-lamports/CU`],
            recommendation: "Double-check priority fee estimation to prevent accidental fee overpayment.",
            instructionIndices: [ix.index],
          });
        }
      } catch {
        // ignore unparseable integer
      }
    }

    if (ix.programCategory === "unknown") {
      findings.push({
        ruleId: "STG-009",
        severity: "MEDIUM",
        scoreDelta: 25,
        title: `Unverified External Program Invocation (${shortenAddress(ix.programId)})`,
        description: `Instruction #${ix.index + 1} invokes an unverified program (${ix.programId}) whose ABI/IDL is not locally registered.`,
        evidence: [
          `Program ID: ${ix.programId}`,
          `Payload Bytes: ${String(ix.params.dataBytes ?? "?")}`,
        ],
        recommendation:
          "Inspect the simulation balance deltas and verify the program address against official protocol documentation.",
        instructionIndices: [ix.index],
      });
    }

    if (ix.programCategory === "multisig") {
      findings.push({
        ruleId: "STG-011",
        severity: "INFO",
        scoreDelta: 0,
        title: `Multisig Context Detected (${ix.programName})`,
        description: `Instruction #${ix.index + 1} interacts with ${ix.programName}. Review proposed inner instructions and vault authority scopes carefully.`,
        evidence: [`Program ID: ${ix.programId}`],
        recommendation:
          "Confirm proposal transaction hash and inner target instructions match your governance vote.",
        instructionIndices: [ix.index],
      });
    }
  }

  // Simulation-based rules
  if (simulation.unknownCpiPrograms.length > 0) {
    const unknownLabels = simulation.unknownCpiPrograms.map((id) => {
      const meta = classifyProgram(id);
      return `${meta.name} (${id})`;
    });
    findings.push({
      ruleId: "STG-009B",
      severity: "HIGH",
      scoreDelta: 30,
      title: "Hidden / Unverified CPI Program Detected During Simulation",
      description: `Live RPC simulation revealed cross-program invocations into ${simulation.unknownCpiPrograms.length} unverified program(s).`,
      evidence: unknownLabels,
      recommendation:
        "Inspect inner CPI instructions and post-simulation balance deltas before signing.",
      instructionIndices: [],
    });
  }

  const netOutflows = simulation.balanceDeltas.filter(
    (d) => d.direction === "out" && (!feePayer || d.account === feePayer)
  );
  if (netOutflows.length > 0) {
    const solOutflow = netOutflows.find((d) => d.asset === "SOL");
    let largeOutflow = false;
    if (solOutflow) {
      const numeric = Math.abs(Number.parseFloat(solOutflow.delta));
      if (!Number.isNaN(numeric) && numeric >= 1) {
        largeOutflow = true;
      }
    }
    const tokenOutflows = netOutflows.filter((d) => d.asset !== "SOL");
    if (largeOutflow || tokenOutflows.length > 0) {
      findings.push({
        ruleId: "STG-007",
        severity: largeOutflow ? "HIGH" : "MEDIUM",
        scoreDelta: largeOutflow ? 30 : 20,
        title: "Fee-Payer Net Asset Outflow Detected",
        description: `Transaction reduces fee-payer or signer asset balances across ${netOutflows.length} balance entry(ies).`,
        evidence: netOutflows.map(
          (d) => `${shortenAddress(d.account)}: ${d.delta} ${d.asset}`
        ),
        recommendation: "Confirm recipient accounts and exact outgoing amounts match your intent.",
        instructionIndices: [],
      });
    }
  } else {
    // Fallback check when simulation could not populate balanceDeltas (e.g. unsigned dummy keys): check System::Transfer lamports
    for (const ix of instructions) {
      if (ix.programCategory === "system" && ix.instructionName === "Transfer" && ix.params.lamports) {
        try {
          const lamports = BigInt(String(ix.params.lamports));
          if (lamports >= BigInt(1_000_000_000)) {
            findings.push({
              ruleId: "STG-007B",
              severity: "MEDIUM",
              scoreDelta: 20,
              title: `Significant SOL Transfer (${String(ix.params.sol)})`,
              description: `Instruction #${ix.index + 1} transfers ${String(ix.params.sol)} from ${shortenAddress(ix.accounts[0]?.pubkey ?? "unknown")} to ${shortenAddress(ix.accounts[1]?.pubkey ?? "unknown")}.`,
              evidence: [
                `From: ${ix.accounts[0]?.pubkey ?? "unknown"}`,
                `To: ${ix.accounts[1]?.pubkey ?? "unknown"}`,
                `Amount: ${String(ix.params.sol)}`,
              ],
              recommendation: "Verify the destination wallet address character-by-character before signing.",
              instructionIndices: [ix.index],
            });
          }
        } catch {
          // ignore
        }
      }
    }
  }

  if (simulation.simulationError) {
    findings.push({
      ruleId: "STG-010",
      severity: "MEDIUM",
      scoreDelta: 25,
      title: "Pre-Flight RPC Simulation Failed",
      description: `Solana RPC simulateTransaction returned an execution error: ${simulation.simulationError}`,
      evidence: [simulation.simulationError],
      recommendation:
        "Do not broadcast a transaction that fails pre-flight simulation unless you understand why (e.g., missing Devnet account state).",
      instructionIndices: [],
    });
  }

  const nonProgramWritableCount = accountPrivileges.filter(
    (acc) => acc.isWritable && !acc.isProgram && acc.pubkey !== feePayer
  ).length;
  const hasUnknownProgram = instructions.some((ix) => ix.programCategory === "unknown");
  if (nonProgramWritableCount >= 6 && hasUnknownProgram) {
    findings.push({
      ruleId: "STG-012",
      severity: "MEDIUM",
      scoreDelta: 15,
      title: "Broad Writable Account Privilege Surface",
      description: `Transaction grants writable permissions to ${nonProgramWritableCount} non-fee-payer accounts alongside an unverified program call.`,
      evidence: accountPrivileges
        .filter((a) => a.isWritable && !a.isProgram)
        .slice(0, 8)
        .map((a) => `${a.pubkey}${a.isSigner ? " [signer]" : ""}`),
      recommendation:
        "Ensure all writable accounts belong to the intended operation; writable privileges allow state mutation or lamport drainage.",
      instructionIndices: [],
    });
  }

  // Sort findings highest severity first
  findings.sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]);

  const rawScore = findings.reduce((acc, f) => acc + f.scoreDelta, 0);
  const riskScore = Math.max(0, Math.min(100, rawScore));
  const { riskLevel, verdict } = scoreToRiskLevel(riskScore);

  const deterministicBrief = buildDeterministicBrief({
    riskScore,
    riskLevel,
    verdict,
    findings,
    instructions,
    simulation,
  });

  return {
    riskScore,
    riskLevel,
    verdict,
    findings,
    deterministicBrief,
  };
}

function buildDeterministicBrief(args: {
  riskScore: number;
  riskLevel: RiskLevel;
  verdict: "ALLOW" | "CAUTION" | "BLOCK";
  findings: RiskFinding[];
  instructions: DecodedInstruction[];
  simulation: SimulationSummary;
}): string {
  const { riskScore, riskLevel, verdict, findings, instructions, simulation } = args;
  const programNames = Array.from(new Set(instructions.map((i) => i.programName))).join(", ");
  const actionable = findings.filter((f) => f.severity !== "INFO");

  const simStatus = !simulation.executed
    ? `RPC simulation was ${simulation.mode === "skipped" ? "skipped" : "unavailable"}`
    : simulation.simulationError
      ? `RPC simulation returned an error (${simulation.simulationError})`
      : `RPC simulation succeeded (${simulation.unitsConsumed ?? "unknown"} CU consumed)`;

  if (actionable.length === 0) {
    return (
      `Pre-flight assessment: ${verdict} (${riskLevel}, score ${riskScore}/100). ` +
      `Inspected ${instructions.length} instruction(s) across [${programNames || "none"}]. ` +
      `No privilege escalation, authority transfers, or suspicious token approvals were flagged. ` +
      `${simStatus}.`
    );
  }

  const topFindings = actionable
    .slice(0, 3)
    .map((f) => `[${f.severity}] ${f.title}`)
    .join("; ");

  return (
    `Pre-flight assessment: ${verdict} (${riskLevel}, score ${riskScore}/100). ` +
    `Inspected ${instructions.length} instruction(s) across [${programNames || "none"}]. ` +
    `Key risk signals: ${topFindings}. ` +
    `${simStatus}. Review the flagged instructions and account privileges before signing.`
  );
}

export async function enhanceBriefWithLlm(params: {
  deterministicBrief: string;
  riskScore: number;
  riskLevel: RiskLevel;
  verdict: "ALLOW" | "CAUTION" | "BLOCK";
  instructions: DecodedInstruction[];
  findings: RiskFinding[];
}): Promise<{ brief: string; source: "llm" | "deterministic" }> {
  const apiKey = process.env.LLM_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return { brief: params.deterministicBrief, source: "deterministic" };
  }

  const baseUrl = (process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.LLM_MODEL?.trim() || "gpt-4o-mini";

  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 220,
        messages: [
          {
            role: "system",
            content:
              "You are SolTxGuard, a Solana transaction security reviewer. Summarize the pre-flight findings concisely in 2-3 plain-English sentences. Never invent addresses or contradict deterministic findings.",
          },
          {
            role: "user",
            content: JSON.stringify({
              verdict: params.verdict,
              riskLevel: params.riskLevel,
              riskScore: params.riskScore,
              instructions: params.instructions.map((ix) => ({
                program: ix.programName,
                action: ix.instructionName,
                summary: ix.summary,
              })),
              findings: params.findings.map((f) => ({
                ruleId: f.ruleId,
                severity: f.severity,
                title: f.title,
                description: f.description,
              })),
            }),
          },
        ],
      }),
    });

    if (!resp.ok) {
      return { brief: params.deterministicBrief, source: "deterministic" };
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { brief: params.deterministicBrief, source: "deterministic" };
    }
    return { brief: content, source: "llm" };
  } catch {
    return { brief: params.deterministicBrief, source: "deterministic" };
  }
}
