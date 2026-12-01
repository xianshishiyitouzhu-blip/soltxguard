import type { Metadata } from "next";
import { SolanaProviders } from "@/components/SolanaProviders";
import "./globals.css";

export const metadata: Metadata = {
  title: "SolTxGuard — Solana Transaction & Multisig Pre-Flight Security Reviewer",
  description:
    "Deterministic + AI-assisted pre-flight security analyzer for Solana transactions, live RPC simulation, Devnet wallet verification, and OpenAPI agent integration.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        <SolanaProviders>{children}</SolanaProviders>
      </body>
    </html>
  );
}
