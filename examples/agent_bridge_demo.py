"""
SolTxGuard x openapi-agent-bridge integration example.

Demonstrates how to load SolTxGuard's OpenAPI 3.0.3 schema using
`openapi-agent-bridge` (https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge),
generate DeepSeek/OpenAI-compatible function-calling tool schemas, and run an
automated pre-flight security check before signing a Solana transaction.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.request

try:
    from openapi_agent_bridge import OpenAPIAgentBridge
except ImportError:
    print(
        "openapi-agent-bridge is not installed.\n"
        "Install it with:\n"
        "  pip install git+https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge.git",
        file=sys.stderr,
    )
    sys.exit(1)


BASE_URL = os.environ.get("SOLTXGUARD_URL", "http://localhost:3000").rstrip("/")
SAMPLE_TX_BASE64 = os.environ.get("SAMPLE_TX_BASE64", "")


def fetch_openapi_spec(base_url: str) -> dict:
    spec_url = f"{base_url}/api/v1/openapi.json"
    with urllib.request.urlopen(spec_url, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    print(f"[1/3] Fetching OpenAPI spec from {BASE_URL}/api/v1/openapi.json ...")
    spec = fetch_openapi_spec(BASE_URL)

    bridge = OpenAPIAgentBridge(spec=spec, base_url=BASE_URL, timeout=30)
    tools = bridge.get_tools()

    print(f"[2/3] Generated {len(tools)} LLM tool definition(s):")
    print(json.dumps(tools, indent=2))

    # Build a synthetic review payload (or pass SAMPLE_TX_BASE64 / signature)
    arguments = {
        "cluster": "devnet",
        "includeSimulation": True,
        "includeAiSummary": False,
    }
    if SAMPLE_TX_BASE64:
        arguments["transactionBase64"] = SAMPLE_TX_BASE64
    else:
        # Ask SolTxGuard to evaluate a built-in Devnet sample preset or provide your own signature
        arguments["presetId"] = "risky-set-authority"

    print("\n[3/3] Executing tool call `reviewSolanaTransaction` via openapi-agent-bridge ...")
    tool_call = {
        "function": {
            "name": "reviewSolanaTransaction",
            "arguments": json.dumps(arguments),
        }
    }
    raw_result = bridge.execute_tool_call(tool_call)
    print(raw_result)


if __name__ == "__main__":
    main()
