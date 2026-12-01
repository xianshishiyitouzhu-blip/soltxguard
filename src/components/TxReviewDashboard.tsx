"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  KeyRound,
  Loader2,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type {
  FindingSeverity,
  ReviewReport,
  ReviewRequest,
  SolanaCluster,
} from "@/lib/types";
import { DevnetLabPanel } from "./DevnetLabPanel";

const WalletMultiButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then(
      (mod) => mod.WalletMultiButton
    ),
  { ssr: false }
);

export interface ClientPresetItem {
  id: string;
  name: string;
  badge: "SAFE" | "CAUTION" | "DANGEROUS";
  description: string;
  cluster: SolanaCluster;
  sampleBase64: string;
}

interface TxReviewDashboardProps {
  presets: ClientPresetItem[];
}

type InputTab = "base64" | "signature" | "devnet-lab";

function badgeColors(verdict: ReviewReport["verdict"]) {
  if (verdict === "ALLOW") {
    return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
  }
  if (verdict === "CAUTION") {
    return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  return "border-rose-500/40 bg-rose-500/15 text-rose-300";
}

function severityPill(severity: FindingSeverity) {
  switch (severity) {
    case "CRITICAL":
      return "border-rose-500/50 bg-rose-500/20 text-rose-200";
    case "HIGH":
      return "border-orange-500/50 bg-orange-500/20 text-orange-200";
    case "MEDIUM":
      return "border-amber-500/50 bg-amber-500/20 text-amber-200";
    case "LOW":
      return "border-sky-500/50 bg-sky-500/20 text-sky-200";
    default:
      return "border-slate-600 bg-slate-800 text-slate-300";
  }
}

function shorten(val: string | null | undefined, head = 6, tail = 6) {
  if (!val) return "N/A";
  if (val.length <= head + tail + 3) return val;
  return `${val.slice(0, head)}...${val.slice(-tail)}`;
}

const VERIFIED_DEVNET_PROOF_SIG =
  "4NUoMNYTZ9BsixBrsCXtteWJ3VWMxXPabPun15WLoLxE57nnka9JS8uTAbtrYc3cwfwFTsan5ZKySD6KAb3ZV2Kr";

export function TxReviewDashboard({ presets }: TxReviewDashboardProps) {
  const [activeTab, setActiveTab] = useState<InputTab>("base64");
  const [cluster, setCluster] = useState<SolanaCluster>("devnet");
  const [signatureInput, setSignatureInput] = useState("");
  const [base64Input, setBase64Input] = useState(
    presets[2]?.sampleBase64 ?? ""
  );
  const [customRpcUrl, setCustomRpcUrl] = useState("");
  const [showAdvancedRpc, setShowAdvancedRpc] = useState(false);
  const [includeSimulation, setIncludeSimulation] = useState(true);
  const [showAgentDrawer, setShowAgentDrawer] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [isReviewing, setIsReviewing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<ReviewReport | null>(null);

  const runReview = async (payload: ReviewRequest) => {
    setErrorMsg(null);
    setIsReviewing(true);
    try {
      const res = await fetch("/api/v1/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          rpcUrl: customRpcUrl.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }
      setReport(json as ReviewReport);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Review failed.");
    } finally {
      setIsReviewing(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === "signature") {
      await runReview({
        cluster,
        signature: signatureInput.trim(),
        includeAiSummary: true,
      });
    } else if (activeTab === "base64") {
      await runReview({
        cluster,
        transactionBase64: base64Input.trim(),
        includeSimulation,
        includeAiSummary: true,
      });
    }
  };

  const handleSelectPreset = async (preset: ClientPresetItem) => {
    setActiveTab("base64");
    setCluster(preset.cluster);
    setBase64Input(preset.sampleBase64);
    await runReview({
      cluster: preset.cluster,
      transactionBase64: preset.sampleBase64,
      includeSimulation,
      includeAiSummary: true,
    });
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard permissions error
    }
  };

  const originHint =
    typeof window !== "undefined" ? window.location.origin : "https://your-soltxguard.vercel.app";

  const curlExample = `curl -X POST ${originHint}/api/v1/review \\
  -H "Content-Type: application/json" \\
  -d '{"cluster":"devnet","presetId":"risky-set-authority","includeSimulation":true}'`;

  return (
    <div className="min-h-screen bg-[#060911] text-slate-200">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060911]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  SolTxGuard
                </h1>
                <span className="rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                  v0.1.0
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Deterministic & AI-Assisted Solana Pre-Flight Security Reviewer
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowAgentDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/60 hover:text-white"
            >
              <Bot className="h-3.5 w-3.5 text-cyan-400" />
              OpenAPI / Agent Tool
            </button>
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              <Code2 className="h-3.5 w-3.5" />
              openapi.json
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
            <WalletMultiButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Agent / OpenAPI Integration Drawer */}
        {showAgentDrawer && (
          <section className="rounded-xl border border-cyan-500/30 bg-slate-900/80 p-4 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">
                  Agent-Ready REST & OpenAPI 3.0.3 Bridge
                </h2>
              </div>
              <span className="text-xs text-slate-400">
                Compatible with{" "}
                <code className="text-cyan-300">openapi-agent-bridge</code>
              </span>
            </div>
            <p className="mb-3 text-xs text-slate-400">
              AI trading or coding agents can inspect candidate transactions via{" "}
              <code className="text-slate-200">POST /api/v1/review</code> before
              prompting signers.
            </p>
            <div className="relative rounded-lg border border-slate-800 bg-[#04070d] p-3 font-mono text-xs text-slate-300">
              <button
                type="button"
                onClick={() => handleCopy("curl", curlExample)}
                className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                {copiedKey === "curl" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy curl
                  </>
                )}
              </button>
              <pre className="overflow-x-auto pr-20">{curlExample}</pre>
            </div>
          </section>
        )}

        {/* Top Input & Sample Presets */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 shadow-sm">
              {/* Tabs */}
              <div className="mb-4 flex rounded-lg border border-slate-800 bg-[#05080f] p-1">
                {(
                  [
                    { id: "base64", label: "Raw Base64 TX" },
                    { id: "signature", label: "TX Signature" },
                    { id: "devnet-lab", label: "Devnet Lab" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                      activeTab === tab.id
                        ? "bg-slate-800 text-white shadow"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === "devnet-lab" ? (
                <DevnetLabPanel
                  onRunReview={runReview}
                  isReviewing={isReviewing}
                />
              ) : (
                <form onSubmit={handleSubmitForm} className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300">
                      Solana Cluster
                    </label>
                    <div className="flex rounded-lg border border-slate-800 bg-[#05080f] p-0.5 text-xs">
                      {(["devnet", "mainnet-beta"] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setCluster(c)}
                          className={`rounded-md px-2.5 py-1 font-medium transition ${
                            cluster === c
                              ? "bg-cyan-600/30 text-cyan-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeTab === "signature" ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-medium text-slate-300">
                          Transaction Signature (Base58)
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            setCluster("devnet");
                            setSignatureInput(VERIFIED_DEVNET_PROOF_SIG);
                            await runReview({
                              cluster: "devnet",
                              signature: VERIFIED_DEVNET_PROOF_SIG,
                              includeAiSummary: true,
                            });
                          }}
                          disabled={isReviewing}
                          className="text-[11px] font-medium text-cyan-400 underline decoration-cyan-500/40 underline-offset-2 hover:text-cyan-300 disabled:opacity-50"
                        >
                          Load Verified Devnet Proof TX
                        </button>
                      </div>
                      <input
                        type="text"
                        value={signatureInput}
                        onChange={(e) => setSignatureInput(e.target.value)}
                        placeholder="Paste a Devnet or Mainnet-beta transaction signature..."
                        className="w-full rounded-lg border border-slate-700 bg-[#05080f] px-3 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Unsigned or Signed Base64 Transaction (Legacy / v0)
                      </label>
                      <textarea
                        rows={5}
                        value={base64Input}
                        onChange={(e) => setBase64Input(e.target.value)}
                        placeholder="Paste raw Base64 serialized transaction..."
                        className="w-full rounded-lg border border-slate-700 bg-[#05080f] px-3 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                      />
                      <label className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                        <input
                          type="checkbox"
                          checked={includeSimulation}
                          onChange={(e) =>
                            setIncludeSimulation(e.target.checked)
                          }
                          className="rounded border-slate-700 bg-slate-900 accent-cyan-500"
                        />
                        Run live RPC{" "}
                        <code className="text-slate-300">
                          simulateTransaction
                        </code>{" "}
                        (sigVerify: false)
                      </label>
                    </div>
                  )}

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedRpc((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      {showAdvancedRpc ? (
                        <ChevronDown className="h-3 w-3" />
                      ) : (
                        <ChevronRight className="h-3 w-3" />
                      )}
                      Optional Custom RPC Endpoint
                    </button>
                    {showAdvancedRpc && (
                      <input
                        type="url"
                        value={customRpcUrl}
                        onChange={(e) => setCustomRpcUrl(e.target.value)}
                        placeholder="https://api.devnet.solana.com"
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#05080f] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                      />
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isReviewing}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isReviewing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing & Simulating...
                      </>
                    ) : (
                      <>
                        <Search className="h-4 w-4" />
                        Run Pre-Flight Security Review
                      </>
                    )}
                  </button>
                </form>
              )}

              {errorMsg && (
                <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* One-Click Curated Sample Presets */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Curated Pre-Flight Test Presets
                </h2>
                <span className="text-[11px] text-slate-500">
                  Click to inspect
                </span>
              </div>
              <div className="space-y-2">
                {presets.map((preset) => {
                  const badgeStyle =
                    preset.badge === "SAFE"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                      : preset.badge === "CAUTION"
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : "bg-rose-500/15 text-rose-300 border-rose-500/30";
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      disabled={isReviewing}
                      className="w-full rounded-lg border border-slate-800 bg-[#05080f] p-3 text-left transition hover:border-cyan-500/50 hover:bg-slate-900 disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100">
                          {preset.name}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                        >
                          {preset.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Pane: Security Report */}
          <div className="space-y-5 lg:col-span-7">
            {!report ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/20 p-8 text-center">
                <ShieldCheck className="mb-3 h-10 w-10 text-cyan-500/70" />
                <h2 className="text-base font-semibold text-slate-200">
                  Ready for Pre-Flight Inspection
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                  Paste a Solana transaction signature or raw Base64 payload, select a preset on the left, or open{" "}
                  <span className="text-cyan-300">Devnet Lab</span> to construct and verify a live Devnet wallet transaction.
                </p>
              </div>
            ) : (
              <>
                {/* Verdict & Plain-English Summary Card */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold ${badgeColors(
                            report.verdict
                          )}`}
                        >
                          {report.verdict === "ALLOW" ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : report.verdict === "CAUTION" ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          )}
                          {report.verdict} · {report.riskLevel}
                        </span>
                        <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                          {report.cluster}
                        </span>
                        <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                          tx:{report.transactionVersion}
                        </span>
                        <span className="rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-400">
                          {report.briefSource === "llm"
                            ? "AI Summary"
                            : "Deterministic Brief"}
                        </span>
                      </div>
                      <h2 className="pt-1 text-sm font-semibold text-white">
                        Pre-Flight Security Summary
                      </h2>
                    </div>

                    <div className="text-right">
                      <div className="font-mono text-2xl font-bold text-white">
                        {report.riskScore}
                        <span className="text-sm font-normal text-slate-500">
                          /100
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Risk Score
                      </div>
                    </div>
                  </div>

                  {/* Score Bar */}
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all ${
                        report.riskScore >= 45
                          ? "bg-rose-500"
                          : report.riskScore >= 20
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${Math.max(4, report.riskScore)}%` }}
                    />
                  </div>

                  <p className="mt-3.5 rounded-lg border border-slate-800/80 bg-[#05080f] p-3 text-xs leading-relaxed text-slate-200">
                    {report.plainEnglishBrief}
                  </p>

                  {/* Key Metadata Strip */}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-800/70 bg-slate-950/60 p-2">
                      <div className="text-[10px] text-slate-500">Fee Payer</div>
                      <div className="mt-0.5 font-mono text-slate-200">
                        {shorten(report.feePayer, 5, 5)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800/70 bg-slate-950/60 p-2">
                      <div className="text-[10px] text-slate-500">
                        Simulation
                      </div>
                      <div className="mt-0.5 font-mono text-slate-200">
                        {report.simulation.executed
                          ? report.simulation.simulationError
                            ? "Reverted"
                            : "OK"
                          : report.simulation.mode}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800/70 bg-slate-950/60 p-2">
                      <div className="text-[10px] text-slate-500">
                        Compute Units
                      </div>
                      <div className="mt-0.5 font-mono text-slate-200">
                        {report.simulation.unitsConsumed ?? "N/A"}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800/70 bg-slate-950/60 p-2">
                      <div className="text-[10px] text-slate-500">
                        Instructions / CPIs
                      </div>
                      <div className="mt-0.5 font-mono text-slate-200">
                        {report.instructions.length} ({report.simulation.innerInstructionCount} inner)
                      </div>
                    </div>
                  </div>

                  {report.simulation.rpcError && (
                    <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
                      {report.simulation.rpcError}
                    </div>
                  )}

                  {report.explorerUrl && (
                    <div className="mt-3 flex justify-end">
                      <a
                        href={report.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
                      >
                        View Transaction on Solana Explorer
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </div>

                {/* Risk Findings */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-amber-400" />
                      <h3 className="text-sm font-semibold text-white">
                        Deterministic Risk Findings ({report.findings.length})
                      </h3>
                    </div>
                  </div>
                  {report.findings.length === 0 ? (
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-3 text-xs text-emerald-300">
                      No deterministic risk triggers fired for this transaction.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {report.findings.map((finding, idx) => (
                        <div
                          key={`${finding.ruleId}-${idx}`}
                          className="rounded-lg border border-slate-800 bg-[#05080f] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${severityPill(
                                  finding.severity
                                )}`}
                              >
                                {finding.severity}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {finding.ruleId}
                              </span>
                              <span className="text-xs font-semibold text-slate-100">
                                {finding.title}
                              </span>
                            </div>
                            {finding.scoreDelta > 0 && (
                              <span className="font-mono text-[11px] text-rose-300">
                                +{finding.scoreDelta} risk
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-slate-300">
                            {finding.description}
                          </p>
                          {finding.evidence.length > 0 && (
                            <ul className="mt-2 space-y-0.5 border-l-2 border-slate-800 pl-2.5 font-mono text-[11px] text-slate-400">
                              {finding.evidence.map((ev, eIdx) => (
                                <li key={eIdx} className="break-all">
                                  {ev}
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="mt-2 text-[11px] text-cyan-300/90">
                            Recommendation: {finding.recommendation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Decoded Instructions */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <FileCode2 className="h-4 w-4 text-cyan-400" />
                    <h3 className="text-sm font-semibold text-white">
                      Decoded Instructions ({report.instructions.length})
                    </h3>
                  </div>
                  <div className="space-y-2.5">
                    {report.instructions.map((ix) => (
                      <div
                        key={ix.index}
                        className={`rounded-lg border border-slate-800 bg-[#05080f] p-3 ${
                          ix.isInner ? "ml-5 border-l-2 border-l-cyan-500/60" : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                              {ix.isInner
                                ? `CPI #${(ix.parentIndex ?? 0) + 1}`
                                : `#${ix.index + 1}`}
                            </span>
                            <span className="text-xs font-semibold text-cyan-300">
                              {ix.programName}
                            </span>
                            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-100">
                              {ix.instructionName}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-500">
                            {shorten(ix.programId, 5, 5)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-300">
                          {ix.summary}
                        </p>
                        {ix.accounts.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {ix.accounts.map((acc, aIdx) => (
                              <span
                                key={`${acc.pubkey}-${aIdx}`}
                                className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] text-slate-300"
                              >
                                {acc.role ? (
                                  <span className="text-slate-500">
                                    {acc.role}:
                                  </span>
                                ) : null}
                                {shorten(acc.pubkey, 4, 4)}
                                {acc.isSigner && (
                                  <span className="text-amber-300">S</span>
                                )}
                                {acc.isWritable && (
                                  <span className="text-rose-300">W</span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Balance Deltas & Account Privileges */}
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <div className="mb-2.5 flex items-center gap-2">
                      <Activity className="h-4 w-4 text-emerald-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Balance Deltas
                      </h3>
                    </div>
                    {report.simulation.balanceDeltas.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {report.inputType === "signature"
                          ? "No net SOL or SPL balance changes recorded."
                          : "Balance deltas require an on-chain signature or funded Devnet simulation accounts."}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {report.simulation.balanceDeltas.map((d, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between rounded border border-slate-800 bg-[#05080f] px-2.5 py-1.5 font-mono text-xs"
                          >
                            <span className="text-slate-300">
                              {shorten(d.account, 4, 4)} · {d.asset}
                            </span>
                            <span
                              className={
                                d.direction === "in"
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }
                            >
                              {d.delta}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <div className="mb-2.5 flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-amber-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Account Privilege Matrix ({report.accountPrivileges.length})
                      </h3>
                    </div>
                    <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                      {report.accountPrivileges.map((acc) => (
                        <div
                          key={acc.pubkey}
                          className="flex items-center justify-between rounded border border-slate-800 bg-[#05080f] px-2.5 py-1.5 font-mono text-[11px]"
                        >
                          <span className="text-slate-300">
                            {shorten(acc.pubkey, 5, 5)}
                          </span>
                          <div className="flex items-center gap-1">
                            {acc.isProgram && (
                              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-300">
                                PROG
                              </span>
                            )}
                            {acc.isSigner && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                                SIGNER
                              </span>
                            )}
                            {acc.isWritable && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                                WRITABLE
                              </span>
                            )}
                            {!acc.isSigner && !acc.isWritable && !acc.isProgram && (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                                READ
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Simulation Logs */}
                {report.simulation.logs.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <button
                      type="button"
                      onClick={() => setShowLogs((v) => !v)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-slate-300"
                    >
                      <span>
                        RPC Program Logs ({report.simulation.logs.length} lines)
                      </span>
                      {showLogs ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    {showLogs && (
                      <pre className="mt-3 max-h-64 overflow-auto rounded-lg border border-slate-800 bg-[#04070d] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                        {report.simulation.logs.join("\n")}
                      </pre>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
