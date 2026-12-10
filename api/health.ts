import type { IncomingMessage, ServerResponse } from "node:http";
import { isMockMode } from "../src/paystack.js";
import { TOOL_DEFINITIONS } from "../src/tools.js";
export default async function handler(_req: IncomingMessage, res: ServerResponse): Promise<void> {
    const key = (process.env.PAYSTACK_SECRET_KEY || "").trim();
    const paystackMode = isMockMode()
        ? "mock"
        : key.startsWith("sk_test_")
            ? "paystack_test"
            : key.startsWith("sk_live_")
                ? "live_blocked"
                : "unconfigured";
    res.setHeader("Content-Type", "application/json");
    res.statusCode = 200;
    res.end(JSON.stringify({
        status: "ok",
        service: "starstoreng-mcp",
        transport: "streamable_http",
        mcp_endpoint: "/mcp",
        paystack_mode: paystackMode,
        auth_enabled: Boolean((process.env.MCP_AUTH_TOKEN || "").trim()),
        tools: TOOL_DEFINITIONS.map((t) => t.name),
        timestamp: new Date().toISOString(),
    }));
}
