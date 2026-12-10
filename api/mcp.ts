import type { IncomingMessage, ServerResponse } from "node:http";
import { handleMcpHttpRequest } from "../src/mcp.js";
type ReqWithBody = IncomingMessage & {
    body?: unknown;
};
async function readRawBody(req: ReqWithBody): Promise<unknown> {
    if (req.body !== undefined && req.body !== null) {
        return req.body;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
}
export default async function handler(req: ReqWithBody, res: ServerResponse): Promise<void> {
    const body = req.method === "POST" ? await readRawBody(req) : null;
    const result = await handleMcpHttpRequest({
        method: req.method,
        headers: req.headers,
        body,
    });
    for (const [k, v] of Object.entries(result.headers)) {
        res.setHeader(k, v);
    }
    res.statusCode = result.status;
    if (result.body === null) {
        res.end();
    }
    else {
        res.end(result.body);
    }
}
