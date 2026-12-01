export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: "3.0.3",
    info: {
      title: "SolTxGuard Pre-Flight Security API",
      version: "0.1.0",
      description:
        "Deterministic and AI-assisted Solana transaction pre-flight security reviewer. Compatible with openapi-agent-bridge and OpenAI/DeepSeek function-calling tool loops.",
    },
    servers: [
      {
        url: serverUrl.replace(/\/+$/, ""),
        description: "Active SolTxGuard deployment server",
      },
    ],
    paths: {
      "/api/v1/review": {
        post: {
          operationId: "reviewSolanaTransaction",
          summary: "Run pre-flight security review on a Solana transaction",
          description:
            "Decodes a Solana transaction signature, raw Base64 transaction, or preset ID; runs optional RPC simulateTransaction; evaluates deterministic risk rules (SetAuthority, Assign, Approve, CloseAccount, unknown CPI, outflows); and returns a risk score (0-100), verdict (ALLOW/CAUTION/BLOCK), and plain-English brief.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    cluster: {
                      type: "string",
                      enum: ["devnet", "mainnet-beta"],
                      default: "devnet",
                      description: "Target Solana cluster for RPC inspection and simulation.",
                    },
                    signature: {
                      type: "string",
                      description:
                        "On-chain Base58 Solana transaction signature to inspect via getTransaction.",
                    },
                    transactionBase64: {
                      type: "string",
                      description:
                        "Raw unsigned or signed Base64-serialized Solana transaction (Legacy or v0).",
                    },
                    presetId: {
                      type: "string",
                      enum: [
                        "safe-memo-ping",
                        "caution-sol-transfer",
                        "risky-set-authority",
                        "risky-system-assign",
                      ],
                      description:
                        "Optional built-in preset sample ID for automated testing without external payloads.",
                    },
                    includeSimulation: {
                      type: "boolean",
                      default: true,
                      description:
                        "Whether to run live Solana RPC simulateTransaction for Base64 inputs.",
                    },
                    includeAiSummary: {
                      type: "boolean",
                      default: true,
                      description:
                        "Whether to allow optional LLM enhancement over the deterministic brief.",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Pre-flight security review report",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      version: { type: "string" },
                      cluster: { type: "string" },
                      riskScore: { type: "integer", minimum: 0, maximum: 100 },
                      riskLevel: {
                        type: "string",
                        enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
                      },
                      verdict: {
                        type: "string",
                        enum: ["ALLOW", "CAUTION", "BLOCK"],
                      },
                      plainEnglishBrief: { type: "string" },
                      findings: {
                        type: "array",
                        items: { type: "object" },
                      },
                      instructions: {
                        type: "array",
                        items: { type: "object" },
                      },
                    },
                  },
                },
              },
            },
            "400": {
              description: "Invalid transaction payload or missing input fields",
            },
          },
        },
      },
      "/api/v1/health": {
        get: {
          operationId: "getSolTxGuardHealth",
          summary: "Check SolTxGuard service health",
          description: "Returns service status, API version, and configured RPC defaults.",
          responses: {
            "200": {
              description: "Service healthy",
            },
          },
        },
      },
    },
  };
}
