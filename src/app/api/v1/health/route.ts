import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "soltxguard",
      version: "0.1.0",
      timestamp: new Date().toISOString(),
      clusters: ["devnet", "mainnet-beta"],
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
    }
  );
}
