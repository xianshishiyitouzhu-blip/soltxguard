"use client";

import React, { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  ComputeBudgetProgram,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { ReviewRequest } from "@/lib/types";

interface DevnetLabPanelProps {
  onRunReview: (req: ReviewRequest) => Promise<void>;
  isReviewing: boolean;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function DevnetLabPanel({ onRunReview, isReviewing }: DevnetLabPanelProps) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, connected } = useWallet();

  const [pendingTx, setPendingTx] = useState<Transaction | null>(null);
  const [building, setBuilding] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [labError, setLabError] = useState<string | null>(null);

  const handleConstructAndCheckSafeTx = async () => {
    if (!publicKey) return;
    setLabError(null);
    setTxSignature(null);
    setBuilding(true);
    try {
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      const tx = new Transaction({
        feePayer: publicKey,
        recentBlockhash: blockhash,
      }).add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: 100_000 }),
        SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: publicKey,
          lamports: 100_000, // 0.0001 SOL self-transfer test on Devnet
        })
      );

      const serialized = tx.serialize({
        requireAllSignatures: false,
        verifySignatures: false,
      });
      const base64 = uint8ToBase64(serialized);
      setPendingTx(tx);

      await onRunReview({
        cluster: "devnet",
        transactionBase64: base64,
        includeSimulation: true,
        includeAiSummary: true,
      });
    } catch (err) {
      setLabError(
        err instanceof Error ? err.message : "Failed to construct Devnet transaction."
      );
    } finally {
      setBuilding(false);
    }
  };

  const handleBroadcastSafeTx = async () => {
    if (!publicKey || !pendingTx) return;
    setLabError(null);
    setBroadcasting(true);
    try {
      const latest = await connection.getLatestBlockhash("confirmed");
      pendingTx.recentBlockhash = latest.blockhash;
      const sig = await sendTransaction(pendingTx, connection);
      await connection.confirmTransaction(
        {
          signature: sig,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        },
        "confirmed"
      );
      setTxSignature(sig);
    } catch (err) {
      setLabError(
        err instanceof Error ? err.message : "Wallet signing or Devnet broadcast failed."
      );
    } finally {
      setBroadcasting(false);
    }
  };

  const handlePreviewRiskyBlocked = async () => {
    setLabError(null);
    setPendingTx(null);
    await onRunReview({
      cluster: "devnet",
      presetId: "risky-set-authority",
      includeSimulation: true,
      includeAiSummary: true,
    });
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Interactive Devnet Pre-Flight & Broadcast Flow
          </h3>
        </div>
        <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
          {connected && publicKey
            ? `Connected: ${publicKey.toBase58().slice(0, 4)}...${publicKey.toBase58().slice(-4)}`
            : "Connect Phantom / Solflare (Devnet) in header"}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-slate-400">
        Build a live Devnet self-transfer (<code className="text-slate-200">0.0001 SOL</code> + ComputeBudget), verify it through{" "}
        <code className="text-slate-200">simulateTransaction</code> & deterministic rules first, then sign and broadcast on Devnet with an Explorer proof link.
      </p>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={handleConstructAndCheckSafeTx}
          disabled={!connected || building || isReviewing}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {building ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          1. Build Safe Devnet TX & Run Pre-Flight
        </button>

        <button
          type="button"
          onClick={handleBroadcastSafeTx}
          disabled={!connected || !pendingTx || broadcasting}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {broadcasting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          2. Sign & Broadcast to Devnet
        </button>

        <button
          type="button"
          onClick={handlePreviewRiskyBlocked}
          disabled={isReviewing}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          Simulate Malicious Proposal (Broadcast Locked)
        </button>
      </div>

      {labError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
          {labError}
        </div>
      )}

      {txSignature && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2.5 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>Confirmed on Devnet:</span>
            <code className="font-mono text-emerald-100">
              {txSignature.slice(0, 12)}...{txSignature.slice(-10)}
            </code>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onRunReview({
                  cluster: "devnet",
                  signature: txSignature,
                  includeAiSummary: true,
                })
              }
              className="underline decoration-emerald-400/60 underline-offset-2 hover:text-white"
            >
              Inspect Confirmed TX
            </button>
            <a
              href={`https://explorer.solana.com/tx/${txSignature}?cluster=devnet`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-white"
            >
              Solana Explorer
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
