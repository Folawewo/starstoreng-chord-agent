import type { IncomingMessage, ServerResponse } from "node:http";
import { isMockMode } from "../src/paystack.js";
import { getEscalations, getLiveInventory, getRecentOrders } from "../src/store.js";
export default async function handler(_req: IncomingMessage, res: ServerResponse): Promise<void> {
    const [inventory, ordersRes] = await Promise.all([
        getLiveInventory(),
        getRecentOrders({ limit: 25 }),
    ]);
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 200;
    res.end(JSON.stringify({
        timestamp: new Date().toISOString(),
        paystack_mode: isMockMode() ? "mock" : "paystack_test",
        inventory,
        orders: ordersRes.ok ? ordersRes.orders : [],
        orders_error: ordersRes.ok ? null : ordersRes.error,
        escalations: getEscalations(),
    }));
}
