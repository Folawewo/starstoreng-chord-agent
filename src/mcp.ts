import crypto from "node:crypto";
import { TOOL_DEFINITIONS, executeTool, type ToolContext } from "./tools.js";
const SERVER_INFO = {
    name: "starstoreng-order-desk-mcp",
    version: "1.0.0",
};
const SUPPORTED_PROTOCOL_VERSIONS = new Set(["2025-06-18", "2025-03-26", "2024-11-05"]);
const DEFAULT_PROTOCOL_VERSION = "2025-03-26";
export interface HttpResponse {
    status: number;
    headers: Record<string, string>;
    body: string | null;
}
interface JsonRpcRequest {
    jsonrpc: string;
    id?: string | number | null;
    method: string;
    params?: Record<string, unknown>;
}
export function verifyBearerAuth(authHeader?: string): {
    ok: true;
    mode: string;
} | {
    ok: false;
    error: string;
} {
    const expected = (process.env.MCP_AUTH_TOKEN || "").trim();
    if (!expected) {
        return { ok: true, mode: "open" };
    }
    const header = String(authHeader || "");
    if (!header.toLowerCase().startsWith("bearer ")) {
        return { ok: false, error: "Missing Authorization: Bearer token" };
    }
    const provided = header.slice(7).trim();
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { ok: false, error: "Invalid Bearer token" };
    }
    return { ok: true, mode: "bearer" };
}
function jsonRpcSuccess(id: string | number | null, result: unknown) {
    return { jsonrpc: "2.0", id, result };
}
function jsonRpcError(id: string | number | null, code: number, message: string, data?: unknown) {
    const err: Record<string, unknown> = { code, message };
    if (data !== undefined)
        err.data = data;
    return { jsonrpc: "2.0", id, error: err };
}
async function handleSingleRpc(raw: unknown, context: ToolContext): Promise<Record<string, unknown> | null> {
    const msg = raw as Partial<JsonRpcRequest> | null;
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
        return jsonRpcError(msg?.id ?? null, -32600, "Invalid JSON-RPC 2.0 request");
    }
    const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined;
    const id = hasId ? (msg.id ?? null) : null;
    const { method, params = {} } = msg;
    if (!hasId || method.startsWith("notifications/")) {
        return null;
    }
    switch (method) {
        case "initialize": {
            const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
            const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requested)
                ? requested
                : DEFAULT_PROTOCOL_VERSION;
            return jsonRpcSuccess(id, {
                protocolVersion,
                capabilities: {
                    tools: { listChanged: false },
                },
                serverInfo: SERVER_INFO,
                instructions: "StarStoreNG Order Desk MCP server. Always check live blank stock and lead time before quoting, collect customization brief before generating a Paystack link, and verify Paystack settlement before validating production ('Payment validates order').",
            });
        }
        case "ping":
            return jsonRpcSuccess(id, {});
        case "tools/list":
            return jsonRpcSuccess(id, {
                tools: TOOL_DEFINITIONS,
            });
        case "tools/call": {
            const toolName = typeof params.name === "string" ? params.name : "";
            const toolArgs = params.arguments && typeof params.arguments === "object"
                ? (params.arguments as Record<string, unknown>)
                : {};
            if (!toolName) {
                return jsonRpcError(id, -32602, "tools/call requires a string 'name' parameter");
            }
            const known = TOOL_DEFINITIONS.find((t) => t.name === toolName);
            if (!known) {
                return jsonRpcError(id, -32602, `Unknown tool: ${toolName}`);
            }
            try {
                const result = await executeTool(toolName, toolArgs, context);
                return jsonRpcSuccess(id, {
                    content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
                    structuredContent: result,
                    isError: false,
                });
            }
            catch (err) {
                const fallback = {
                    ok: false,
                    code: "INTERNAL_TOOL_ERROR",
                    message: err instanceof Error ? err.message : "Unexpected error executing tool",
                };
                return jsonRpcSuccess(id, {
                    content: [{ type: "text", text: JSON.stringify(fallback, null, 2) }],
                    isError: true,
                });
            }
        }
        default:
            return jsonRpcError(id, -32601, `Method not found: ${method}`);
    }
}
export async function handleMcpHttpRequest(input: {
    method?: string;
    headers?: Record<string, string | string[] | undefined>;
    body?: unknown;
}): Promise<HttpResponse> {
    const method = input.method || "GET";
    const normalizedHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(input.headers || {})) {
        if (v !== undefined) {
            normalizedHeaders[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
        }
    }
    if (method === "OPTIONS") {
        return {
            status: 204,
            headers: {
                Allow: "POST, OPTIONS",
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "POST, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept, Mcp-Session-Id",
            },
            body: null,
        };
    }
    if (method !== "POST") {
        return {
            status: 405,
            headers: {
                Allow: "POST, OPTIONS",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                error: "Method Not Allowed",
                message: "This MCP server uses stateless Streamable HTTP over POST.",
            }),
        };
    }
    const auth = verifyBearerAuth(normalizedHeaders["authorization"]);
    if (!auth.ok) {
        return {
            status: 401,
            headers: {
                "Content-Type": "application/json",
                "WWW-Authenticate": 'Bearer realm="starstoreng-order-desk-mcp"',
            },
            body: JSON.stringify({
                jsonrpc: "2.0",
                id: null,
                error: { code: -32001, message: auth.error },
            }),
        };
    }
    let parsed: unknown = input.body;
    if (typeof input.body === "string") {
        try {
            parsed = JSON.parse(input.body);
        }
        catch {
            return {
                status: 400,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(jsonRpcError(null, -32700, "Parse error: invalid JSON body")),
            };
        }
    }
    if (!parsed || (typeof parsed !== "object" && !Array.isArray(parsed))) {
        return {
            status: 400,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(jsonRpcError(null, -32600, "Invalid JSON-RPC request payload")),
        };
    }
    const context: ToolContext = {
        channel: normalizedHeaders["x-chord-channel"] || "whatsapp",
    };
    if (Array.isArray(parsed)) {
        const responses: Array<Record<string, unknown>> = [];
        for (const item of parsed) {
            const resp = await handleSingleRpc(item, context);
            if (resp !== null)
                responses.push(resp);
        }
        if (responses.length === 0) {
            return { status: 202, headers: {}, body: null };
        }
        return {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(responses),
        };
    }
    const response = await handleSingleRpc(parsed, context);
    if (response === null) {
        return { status: 202, headers: {}, body: null };
    }
    return {
        status: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(response),
    };
}
