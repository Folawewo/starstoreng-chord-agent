import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import dashboardHandler from "../api/dashboard.js";
import healthHandler from "../api/health.js";
import mcpHandler from "../api/mcp.js";
import stateHandler from "../api/state.js";
function loadDotEnv(): void {
    const envPath = path.resolve(process.cwd(), ".env");
    if (!fs.existsSync(envPath))
        return;
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#"))
            continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1)
            continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
        if (!process.env[key])
            process.env[key] = val;
    }
}
loadDotEnv();
const PORT = Number(process.env.PORT || 3000);
const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    try {
        if (url.pathname === "/mcp" || url.pathname === "/api/mcp") {
            return await mcpHandler(req, res);
        }
        if (url.pathname === "/health" || url.pathname === "/api/health") {
            return await healthHandler(req, res);
        }
        if (url.pathname === "/state" || url.pathname === "/api/state") {
            return await stateHandler(req, res);
        }
        if (url.pathname === "/" || url.pathname === "/api/dashboard") {
            return await dashboardHandler(req, res);
        }
        res.statusCode = 404;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Not Found" }));
    }
    catch (err: unknown) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Internal Server Error" }));
    }
});
server.listen(PORT, () => {
    console.log(`StarStoreNG MCP Server listening on http://localhost:${PORT}`);
    console.log(`  - MCP Endpoint : http://localhost:${PORT}/mcp`);
    console.log(`  - Ops Ledger   : http://localhost:${PORT}/`);
    console.log(`  - Health Check : http://localhost:${PORT}/health`);
});
