import { describe, expect, it } from "vitest";
import { runTransactionReview } from "@/lib/solana/review-service";

describe("runTransactionReview with Built-In Presets (Offline Simulation Skipped)", () => {
  it("marks safe-memo-ping as LOW / ALLOW", async () => {
    const report = await runTransactionReview({
      cluster: "devnet",
      presetId: "safe-memo-ping",
      includeSimulation: false,
      includeAiSummary: false,
    });

    expect(report.riskScore).toBe(0);
    expect(report.riskLevel).toBe("LOW");
    expect(report.verdict).toBe("ALLOW");
    expect(report.instructions).toHaveLength(3);
    expect(report.briefSource).toBe("deterministic");
  });

  it("marks caution-sol-transfer as MEDIUM / CAUTION", async () => {
    const report = await runTransactionReview({
      cluster: "devnet",
      presetId: "caution-sol-transfer",
      includeSimulation: false,
      includeAiSummary: false,
    });

    expect(report.riskLevel).toBe("MEDIUM");
    expect(report.verdict).toBe("CAUTION");
    expect(report.findings.some((f) => f.ruleId === "STG-007B")).toBe(true);
  });

  it("marks risky-set-authority as CRITICAL / BLOCK", async () => {
    const report = await runTransactionReview({
      cluster: "devnet",
      presetId: "risky-set-authority",
      includeSimulation: false,
      includeAiSummary: false,
    });

    expect(report.riskLevel).toBe("CRITICAL");
    expect(report.verdict).toBe("BLOCK");
    expect(report.riskScore).toBeGreaterThanOrEqual(85);
    expect(report.findings.some((f) => f.ruleId === "STG-001")).toBe(true);
    expect(report.findings.some((f) => f.ruleId === "STG-004")).toBe(true);
  });

  it("rejects empty requests without signature, base64, or presetId", async () => {
    await expect(
      runTransactionReview({ cluster: "devnet" })
    ).rejects.toThrow(/Provide one of/i);
  });
});
