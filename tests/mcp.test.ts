import assert from "node:assert/strict";
import test from "node:test";
import { handleMcpHttpRequest } from "../src/mcp.js";
import { resetMockPaystack, setMockTransactionState } from "../src/paystack.js";
import { resetLocalStore } from "../src/store.js";
const AUTH_TOKEN = "starstore-test-bearer-token-9876";
function setupEnv() {
    process.env.PAYSTACK_MOCK_MODE = "true";
    process.env.MCP_AUTH_TOKEN = AUTH_TOKEN;
    resetMockPaystack();
    resetLocalStore();
}
async function rpc(payload: Record<string, unknown>, headers: Record<string, string> = {}) {
    const res = await handleMcpHttpRequest({
        method: "POST",
        headers: {
            "content-type": "application/json",
            authorization: `Bearer ${AUTH_TOKEN}`,
            ...headers,
        },
        body: JSON.stringify(payload),
    });
    return {
        status: res.status,
        json: res.body ? JSON.parse(res.body) : null,
    };
}
async function callTool(name: string, args: Record<string, unknown> = {}) {
    const { status, json } = await rpc({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
    });
    assert.equal(status, 200);
    assert.equal(json.result.isError, false);
    return JSON.parse(json.result.content[0].text);
}
test("MCP auth rejects invalid bearer token", async () => {
    setupEnv();
    const res = await handleMcpHttpRequest({
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer nope" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    assert.equal(res.status, 401);
});
test("MCP Streamable HTTP handshake, notification 202, and tool discovery", async () => {
    setupEnv();
    const init = await rpc({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "chord", version: "1.0" } },
    });
    assert.equal(init.status, 200);
    assert.equal(init.json.result.protocolVersion, "2025-03-26");
    assert.equal(init.json.result.serverInfo.name, "starstoreng-order-desk-mcp");
    const notif = await rpc({ jsonrpc: "2.0", method: "notifications/initialized" });
    assert.equal(notif.status, 202);
    assert.equal(notif.json, null);
    const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.equal(list.status, 200);
    const names = list.json.result.tools.map((t: {
        name: string;
    }) => t.name);
    assert.deepEqual(names, [
        "quote_custom_order",
        "create_order_and_payment_link",
        "verify_payment_and_validate_order",
        "get_order_status",
        "escalate_to_production_team",
    ]);
});
test("Quote handles StarStoreNG bulk tiers, handle print, out-of-stock box, and unsupported print option", async () => {
    setupEnv();
    const edge = await callTool("quote_custom_order", {
        items: [
            { sku_or_name: "collapsible gift box", quantity: 25 },
            { sku_or_name: "drawstring bag", quantity: 20, handle_print: true },
        ],
        delivery_zone: "Lekki Phase 1",
    });
    assert.equal(edge.can_checkout_self_serve, false);
    assert.equal(edge.issues.length, 2);
    assert.equal(edge.issues[0].type, "out_of_stock");
    assert.equal(edge.issues[1].type, "unsupported_customization");
    const quote = await callTool("quote_custom_order", {
        items: [
            { sku_or_name: "large tote bag", quantity: 50, handle_print: true },
            { sku_or_name: "journal and pen set", quantity: 100 },
        ],
        delivery_zone: "Victoria Island",
    });
    assert.equal(quote.can_checkout_self_serve, true);
    assert.equal(quote.quoted_items[0].final_unit_price_ngn, 4690);
    assert.equal(quote.quoted_items[1].final_unit_price_ngn, 6000);
    assert.equal(quote.pricing.merchandise_subtotal_ngn, 834500);
    assert.equal(quote.pricing.delivery_fee_ngn, 0);
    assert.equal(quote.delivery_zone.fee_waived, true);
    assert.equal(quote.pricing.total_ngn, 834500);
});
test("Rush deadline and international shipping (London) are flagged before checkout", async () => {
    setupEnv();
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
    const rush = await callTool("quote_custom_order", {
        items: [{ sku_or_name: "branded t-shirt", quantity: 60 }],
        delivery_zone: "Ikeja",
        needed_by_date: tomorrow,
    });
    assert.equal(rush.timeline.deadline_feasible, false);
    assert.equal(rush.can_checkout_self_serve, false);
    const london = await callTool("create_order_and_payment_link", {
        customer_name: "Sade Adeyemi",
        customer_phone: "+447700900123",
        event_or_brand: "Sade's 30th London",
        customization_notes: "White medium totes with gold text",
        delivery_zone: "London, UK",
        delivery_address: "22 Canary Wharf, London",
        items: [{ sku_or_name: "medium tote", quantity: 30 }],
    });
    assert.equal(london.ok, false);
    assert.equal(london.code, "INTERNATIONAL_QUOTE_REQUIRED");
});
test("Closed-loop 'Payment validates order': create link -> abandoned -> failed -> amount_mismatch -> success -> blank stock drops", async () => {
    setupEnv();
    const order = await callTool("create_order_and_payment_link", {
        customer_name: "Bola Okafor",
        customer_phone: "+2348091112233",
        event_or_brand: "GlowSpa Lagos Launch",
        customization_notes: "Blush pink skincare pouches with black 'GlowSpa' logo on front",
        delivery_zone: "Surulere",
        delivery_address: "18 Bode Thomas St, Surulere, Lagos",
        items: [{ sku_or_name: "skincare pouch", quantity: 20 }],
    });
    assert.equal(order.ok, true);
    assert.match(order.order_reference, /^STAR-\d{8}-[A-F0-9]{6}$/);
    assert.match(order.authorization_url, /^https:\/\/checkout\.paystack\.com\//);
    assert.equal(order.status, "AWAITING_PAYMENT");
    assert.equal(order.production_validated, false);
    assert.equal(order.pricing.total_ngn, 62100);
    const fake = await callTool("verify_payment_and_validate_order", { order_reference: "STAR-FAKE-123456" });
    assert.equal(fake.verified, false);
    assert.equal(fake.payment_status, "not_found");
    assert.equal(fake.production_validated, false);
    const unpaid = await callTool("verify_payment_and_validate_order", { order_reference: order.order_reference });
    assert.equal(unpaid.verified, false);
    assert.equal(unpaid.payment_status, "abandoned");
    assert.equal(unpaid.production_validated, false);
    setMockTransactionState(order.order_reference, {
        status: "failed",
        gateway_response: "Insufficient Funds",
    });
    const failed = await callTool("verify_payment_and_validate_order", { order_reference: order.order_reference });
    assert.equal(failed.verified, false);
    assert.equal(failed.payment_status, "failed");
    assert.equal(failed.gateway_response, "Insufficient Funds");
    assert.equal(failed.production_validated, false);
    setMockTransactionState(order.order_reference, {
        status: "success",
        amount: 20000 * 100,
        gateway_response: "Approved",
        channel: "card",
    });
    const mismatch = await callTool("verify_payment_and_validate_order", { order_reference: order.order_reference });
    assert.equal(mismatch.verified, false);
    assert.equal(mismatch.payment_status, "amount_mismatch");
    assert.equal(mismatch.production_validated, false);
    setMockTransactionState(order.order_reference, {
        status: "success",
        amount: 62100 * 100,
        gateway_response: "Approved",
        channel: "bank_transfer",
        paid_at: new Date().toISOString(),
    });
    const validated = await callTool("verify_payment_and_validate_order", { order_reference: order.order_reference });
    assert.equal(validated.verified, true);
    assert.equal(validated.production_validated, true);
    assert.match(validated.production_job_id, /^PROD-/);
    const afterStock = await callTool("quote_custom_order", {
        items: [{ sku_or_name: "STAR-POUCH-01", quantity: 20 }],
    });
    assert.equal(afterStock.can_checkout_self_serve, false);
    assert.equal(afterStock.issues[0].type, "insufficient_stock");
    assert.equal(afterStock.issues[0].available_units, 15);
});
test("Safety guard blocks sk_live_ Paystack keys by default", async () => {
    process.env.PAYSTACK_MOCK_MODE = "false";
    process.env.ALLOW_LIVE_KEYS = "false";
    process.env.PAYSTACK_SECRET_KEY = "sk_live_blocked_in_sandbox_mode";
    process.env.MCP_AUTH_TOKEN = AUTH_TOKEN;
    const verify = await callTool("verify_payment_and_validate_order", { order_reference: "STAR-20261210-123456" });
    assert.equal(verify.ok, false);
    assert.equal(verify.code, "LIVE_KEY_BLOCKED");
});
test("Production escalation logs structured ticket", async () => {
    setupEnv();
    const esc = await callTool("escalate_to_production_team", {
        reason_category: "international_shipping",
        customer_name: "Sade Adeyemi",
        customer_contact: "+447700900123",
        summary: "Needs DHL freight quote to London for 50 custom wedding tote bags.",
        urgency: "normal",
    });
    assert.equal(esc.ok, true);
    assert.match(esc.ticket_id, /^ESC-\d{8}-[A-F0-9]{4}$/);
});
