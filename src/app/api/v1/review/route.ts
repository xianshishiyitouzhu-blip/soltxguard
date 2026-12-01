import { NextRequest, NextResponse } from "next/server";
import { runTransactionReview } from "@/lib/solana/review-service";
import type { ReviewRequest } from "@/lib/types";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  let body: ReviewRequest;
  try {
    body = (await request.json()) as ReviewRequest;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    const report = await runTransactionReview(body);
    return NextResponse.json(report, { status: 200, headers: CORS_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to review transaction.";
    const status =
      message.includes("was not found") ? 404 : 400;
    return NextResponse.json(
      { error: message },
      { status, headers: CORS_HEADERS }
    );
  }
}
