import crypto from "node:crypto";
import { CATALOG, type CatalogProduct } from "./catalog.js";
import { listTransactions, type PaystackErrorResult } from "./paystack.js";
export interface LiveInventoryItem extends CatalogProduct {
    sold_units: number;
    available_units: number;
    in_stock: boolean;
}
export interface LiveInventorySnapshot {
    items: LiveInventoryItem[];
    reconciled_from_paystack: boolean;
    warning: string | null;
}
export interface OrderSummary {
    order_reference: string;
    status: string;
    production_status: "PRODUCTION_VALIDATED" | "AWAITING_PAYMENT" | "PAYMENT_FAILED" | "PENDING_CHECK";
    amount_ngn: number;
    currency: string;
    gateway_response: string | null;
    channel: string | null;
    paid_at: string | null;
    created_at: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    event_or_brand: string | null;
    delivery_zone: string | null;
    delivery_address: string | null;
    needed_by_date: string | null;
    estimated_production_ready_date: string | null;
    customization_notes: string | null;
    items: Array<Record<string, unknown>>;
}
export interface EscalationTicket {
    ticket_id: string;
    created_at: string;
    status: "OPEN";
    reason_category: string;
    customer_name: string;
    customer_contact: string;
    summary: string;
    order_reference: string | null;
    urgency: "normal" | "high";
    channel: string;
}
const localEscalations: EscalationTicket[] = [];
export function resetLocalStore(): void {
    localEscalations.length = 0;
}
function isStarStoreRef(ref?: string): boolean {
    return typeof ref === "string" && ref.toUpperCase().startsWith("STAR-");
}
export function parseMetadata(raw: unknown): Record<string, unknown> {
    if (!raw)
        return {};
    if (typeof raw === "object")
        return raw as Record<string, unknown>;
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            return typeof parsed === "object" && parsed ? (parsed as Record<string, unknown>) : {};
        }
        catch {
            return {};
        }
    }
    return {};
}
export async function getLiveInventory(): Promise<LiveInventorySnapshot> {
    const soldBySku = new Map<string, number>();
    let reconciledFromPaystack = false;
    let warning: string | null = null;
    const txResult = await listTransactions({ status: "success", perPage: 100 });
    if (txResult.ok) {
        reconciledFromPaystack = true;
        for (const tx of txResult.data) {
            if (!isStarStoreRef(tx.reference))
                continue;
            const meta = parseMetadata(tx.metadata);
            const items = Array.isArray(meta.items) ? meta.items : [];
            for (const item of items) {
                const record = item as Record<string, unknown>;
                if (typeof record.sku !== "string")
                    continue;
                const prev = soldBySku.get(record.sku) || 0;
                soldBySku.set(record.sku, prev + Number(record.quantity || 0));
            }
        }
    }
    else {
        warning = `Live stock reconciliation degraded (${txResult.code}): using base studio stock snapshot.`;
    }
    const items: LiveInventoryItem[] = CATALOG.map((p) => {
        const sold = soldBySku.get(p.sku) || 0;
        const available = Math.max(0, p.base_stock_units - sold);
        return {
            ...p,
            sold_units: sold,
            available_units: available,
            in_stock: available > 0,
        };
    });
    return {
        items,
        reconciled_from_paystack: reconciledFromPaystack,
        warning,
    };
}
export async function getRecentOrders(options: {
    customer_phone?: string | null;
    limit?: number;
} = {}): Promise<{
    ok: true;
    orders: OrderSummary[];
} | {
    ok: false;
    error: PaystackErrorResult;
}> {
    const limit = options.limit ?? 25;
    const txResult = await listTransactions({ perPage: 50 });
    if (!txResult.ok) {
        return { ok: false, error: txResult };
    }
    const normalizePhone = (v: unknown) => String(v || "").replace(/\D+/g, "");
    const targetPhone = options.customer_phone ? normalizePhone(options.customer_phone) : null;
    const orders: OrderSummary[] = [];
    for (const tx of txResult.data) {
        if (!isStarStoreRef(tx.reference))
            continue;
        const meta = parseMetadata(tx.metadata);
        if (targetPhone) {
            const txPhone = normalizePhone(meta.customer_phone);
            if (!txPhone ||
                (!txPhone.endsWith(targetPhone.slice(-10)) && !targetPhone.endsWith(txPhone.slice(-10)))) {
                continue;
            }
        }
        const status = String(tx.status || "unknown").toLowerCase();
        const productionStatus = status === "success"
            ? "PRODUCTION_VALIDATED"
            : status === "failed" || status === "reversed"
                ? "PAYMENT_FAILED"
                : status === "abandoned"
                    ? "AWAITING_PAYMENT"
                    : "PENDING_CHECK";
        orders.push({
            order_reference: tx.reference,
            status,
            production_status: productionStatus,
            amount_ngn: Math.round(Number(tx.amount || 0) / 100),
            currency: tx.currency || "NGN",
            gateway_response: tx.gateway_response || null,
            channel: tx.channel || null,
            paid_at: tx.paid_at || null,
            created_at: tx.created_at || null,
            customer_name: typeof meta.customer_name === "string" ? meta.customer_name : null,
            customer_phone: typeof meta.customer_phone === "string" ? meta.customer_phone : null,
            event_or_brand: typeof meta.event_or_brand === "string" ? meta.event_or_brand : null,
            delivery_zone: typeof meta.delivery_zone === "string" ? meta.delivery_zone : null,
            delivery_address: typeof meta.delivery_address === "string" ? meta.delivery_address : null,
            needed_by_date: typeof meta.needed_by_date === "string" ? meta.needed_by_date : null,
            estimated_production_ready_date: typeof meta.estimated_production_ready_date === "string" ? meta.estimated_production_ready_date : null,
            customization_notes: typeof meta.customization_notes === "string" ? meta.customization_notes : null,
            items: Array.isArray(meta.items) ? (meta.items as Array<Record<string, unknown>>) : [],
        });
    }
    return { ok: true, orders: orders.slice(0, limit) };
}
export function recordEscalation(input: Omit<EscalationTicket, "ticket_id" | "created_at" | "status">): EscalationTicket {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randPart = crypto.randomBytes(2).toString("hex").toUpperCase();
    const ticket: EscalationTicket = {
        ticket_id: `ESC-${datePart}-${randPart}`,
        created_at: new Date().toISOString(),
        status: "OPEN",
        ...input,
    };
    localEscalations.unshift(ticket);
    if (localEscalations.length > 50)
        localEscalations.length = 50;
    return ticket;
}
export function getEscalations(): EscalationTicket[] {
    return [...localEscalations];
}
