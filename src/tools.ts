import crypto from "node:crypto";
import { BULK_DISCOUNT_TIERS, BUSINESS_INFO, DELIVERY_ZONES, addBusinessDays, findCatalogItem, formatIsoDate, formatNgn, getBulkTierForQty, normalizeDeliveryZone, type DeliveryZoneSpec, } from "./catalog.js";
import { initializeTransaction, verifyTransaction } from "./paystack.js";
import { getLiveInventory, getRecentOrders, parseMetadata, recordEscalation, type LiveInventoryItem, } from "./store.js";
export interface McpToolDefinition {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
}
export interface ToolContext {
    channel?: string;
}
interface RequestedItemInput {
    sku_or_name: string;
    quantity: number;
    handle_print?: boolean;
    double_sided_print?: boolean;
}
interface QuotedLine {
    sku: string;
    name: string;
    quantity: number;
    unit_label: string;
    base_unit_price_ngn: number;
    bulk_discount_pct: number;
    bulk_tier_label: string | null;
    discounted_base_unit_ngn: number;
    handle_print: boolean;
    handle_print_addon_ngn: number;
    double_sided_print: boolean;
    double_sided_addon_ngn: number;
    final_unit_price_ngn: number;
    line_total_ngn: number;
    lead_days: number;
    available_units: number;
}
export const TOOL_DEFINITIONS: McpToolDefinition[] = [
    {
        name: "quote_custom_order",
        description: "Check live blank inventory (reconciled against settled Paystack orders), validate customization options (e.g. handle print, double-sided print), apply bulk quantity discount tiers, calculate Lagos/interstate delivery fees, and verify production lead time against the buyer's needed_by_date. Pass empty items [] to view the full catalog.",
        inputSchema: {
            type: "object",
            properties: {
                items: {
                    type: "array",
                    description: "Custom merch items and quantities to quote. Omit or pass [] to view the full StarStoreNG catalog.",
                    items: {
                        type: "object",
                        properties: {
                            sku_or_name: {
                                type: "string",
                                description: "SKU (e.g. STAR-TOTE-LG) or item name (e.g. large tote bag, journal and pen set, branded t-shirt).",
                            },
                            quantity: {
                                type: "integer",
                                minimum: 1,
                                description: "Number of pieces or sets.",
                            },
                            handle_print: {
                                type: "boolean",
                                description: "Set true if the buyer wants custom print on the tote bag handles (+₦1,000/pc; tote bags only).",
                            },
                            double_sided_print: {
                                type: "boolean",
                                description: "Set true if the buyer wants front-and-back / double-sided printing.",
                            },
                        },
                        required: ["sku_or_name", "quantity"],
                    },
                },
                delivery_zone: {
                    type: "string",
                    description: "Delivery zone or city (e.g. 'lagos_mainland', 'lagos_island', 'interstate', 'studio_pickup', 'international', or city/area like 'Lekki', 'Abuja', 'London').",
                },
                needed_by_date: {
                    type: "string",
                    description: "Optional event or target delivery date in YYYY-MM-DD format so production lead time can be checked.",
                },
            },
            additionalProperties: false,
        },
    },
    {
        name: "create_order_and_payment_link",
        description: "Validate blank stock, print options, customization notes, and production timeline server-side, then initialize a real Paystack Test Mode checkout link (STAR-...) for StarStoreNG. Only call AFTER confirming items, customization brief, customer name, phone, and delivery address/zone. Does NOT validate production until payment succeeds.",
        inputSchema: {
            type: "object",
            properties: {
                customer_name: {
                    type: "string",
                    description: "Customer's full name.",
                },
                customer_phone: {
                    type: "string",
                    description: "Customer's phone number for production updates & dispatch.",
                },
                customer_email: {
                    type: "string",
                    description: "Optional email for Paystack receipt. If omitted, a synthetic order email is generated.",
                },
                event_or_brand: {
                    type: "string",
                    description: "Brand name or event name (e.g. 'Tolu & Chidi Wedding', 'Lumi Skincare Launch').",
                },
                customization_notes: {
                    type: "string",
                    description: "Print text, bag/ink color, logo/artwork summary (e.g. 'Cream large totes with emerald green logo on front + text on handles').",
                },
                delivery_zone: {
                    type: "string",
                    description: "Delivery zone or city (lagos_mainland, lagos_island, interstate, studio_pickup).",
                },
                delivery_address: {
                    type: "string",
                    description: "Street address or studio pickup note.",
                },
                needed_by_date: {
                    type: "string",
                    description: "Optional target date in YYYY-MM-DD format.",
                },
                items: {
                    type: "array",
                    minItems: 1,
                    description: "Confirmed custom items to order.",
                    items: {
                        type: "object",
                        properties: {
                            sku_or_name: { type: "string" },
                            quantity: { type: "integer", minimum: 1 },
                            handle_print: { type: "boolean" },
                            double_sided_print: { type: "boolean" },
                        },
                        required: ["sku_or_name", "quantity"],
                    },
                },
            },
            required: [
                "customer_name",
                "customer_phone",
                "customization_notes",
                "delivery_zone",
                "delivery_address",
                "items",
            ],
            additionalProperties: false,
        },
    },
    {
        name: "verify_payment_and_validate_order",
        description: "Enforce StarStoreNG's 'Payment validates order' policy by calling Paystack GET /transaction/verify/{reference}. Verifies settled status, exact kobo amount, and NGN currency before issuing a Production Job ID (PROD-...) and locking production.",
        inputSchema: {
            type: "object",
            properties: {
                order_reference: {
                    type: "string",
                    description: "The StarStoreNG order reference (e.g. STAR-20261210-A1B2C3).",
                },
            },
            required: ["order_reference"],
            additionalProperties: false,
        },
    },
    {
        name: "get_order_status",
        description: "Look up an existing StarStoreNG order by STAR-* reference or search recent orders by customer phone number directly from Paystack.",
        inputSchema: {
            type: "object",
            properties: {
                order_reference: { type: "string", description: "Exact STAR-* order reference." },
                customer_phone: { type: "string", description: "Customer phone number when reference is unknown." },
            },
            additionalProperties: false,
        },
    },
    {
        name: "escalate_to_production_team",
        description: "Log a structured escalation ticket (ESC-...) for StarStoreNG's human production desk for international shipping quotes (UK/London/US DHL), rush deadlines shorter than standard lead time, complex custom artwork/dielines, orders above ₦2,000,000, refunds, or failed-payment debit disputes.",
        inputSchema: {
            type: "object",
            properties: {
                reason_category: {
                    type: "string",
                    enum: [
                        "international_shipping",
                        "rush_deadline",
                        "custom_artwork_or_dieline",
                        "high_value_order",
                        "payment_dispute",
                        "refund_or_reprint",
                        "other",
                    ],
                    description: "Escalation category.",
                },
                customer_name: { type: "string", description: "Customer name (or 'Unknown' if not provided yet)." },
                customer_contact: { type: "string", description: "Phone or email if provided." },
                summary: { type: "string", description: "Concise factual summary of the request and what was checked." },
                order_reference: { type: "string", description: "Optional related STAR-* order reference." },
                urgency: {
                    type: "string",
                    enum: ["normal", "high"],
                    description: "Use 'high' for payment debit disputes or urgent rush deadlines.",
                },
            },
            required: ["reason_category", "customer_name", "summary"],
            additionalProperties: false,
        },
    },
];
function evaluateItems(requested: RequestedItemInput[], inventory: LiveInventoryItem[]) {
    const bySku = new Map(inventory.map((i) => [i.sku, i]));
    const issues: Array<Record<string, unknown>> = [];
    const validLines: QuotedLine[] = [];
    const qtyPerSku = new Map<string, number>();
    for (const req of requested) {
        const qty = Number(req.quantity);
        if (!Number.isInteger(qty) || qty < 1) {
            issues.push({
                type: "invalid_quantity",
                input: req.sku_or_name,
                message: `Quantity must be a positive whole number for '${req.sku_or_name}'.`,
            });
            continue;
        }
        const match = findCatalogItem(req.sku_or_name);
        if (!match) {
            issues.push({
                type: "unknown_product",
                input: req.sku_or_name,
                message: `No StarStoreNG catalog item matched '${req.sku_or_name}'.`,
                available_skus: inventory.map((i) => `${i.sku} (${i.name})`),
            });
            continue;
        }
        const live = bySku.get(match.sku)!;
        const prevQty = qtyPerSku.get(live.sku) || 0;
        qtyPerSku.set(live.sku, prevQty + qty);
        const handlePrint = Boolean(req.handle_print);
        const doubleSided = Boolean(req.double_sided_print);
        if (handlePrint && !live.supports_handle_print) {
            issues.push({
                type: "unsupported_customization",
                sku: live.sku,
                name: live.name,
                message: `Handle printing is only available on Custom Canvas Tote Bags (Medium & Large), not ${live.name}.`,
            });
            continue;
        }
        if (doubleSided && !live.supports_double_sided_print) {
            issues.push({
                type: "unsupported_customization",
                sku: live.sku,
                name: live.name,
                message: `Double-sided printing is not available on ${live.name}.`,
            });
            continue;
        }
        if (live.available_units <= 0) {
            const alternatives = (live.alternative_skus || [])
                .map((altSku) => bySku.get(altSku))
                .filter((a): a is LiveInventoryItem => Boolean(a && a.available_units > 0))
                .map((a) => ({
                sku: a.sku,
                name: a.name,
                base_price_ngn: a.base_price_ngn,
                available_units: a.available_units,
            }));
            issues.push({
                type: "out_of_stock",
                sku: live.sku,
                name: live.name,
                requested_units: qty,
                available_units: 0,
                restock_eta: live.restock_eta || "To be confirmed by production desk",
                alternatives,
                message: `${live.name} (${live.sku}) is currently out of blank stock. Expected restock: ${live.restock_eta || "TBD"}.`,
            });
            continue;
        }
        if (qty < live.moq) {
            issues.push({
                type: "below_moq",
                sku: live.sku,
                name: live.name,
                requested_units: qty,
                moq: live.moq,
                message: `${live.name} (${live.sku}) requires a minimum order quantity (MOQ) of ${live.moq} ${live.unit_label}.`,
            });
            continue;
        }
        if ((qtyPerSku.get(live.sku) || 0) > live.available_units) {
            issues.push({
                type: "insufficient_stock",
                sku: live.sku,
                name: live.name,
                requested_units: qtyPerSku.get(live.sku),
                available_units: live.available_units,
                restock_eta: live.restock_eta || "Next week",
                message: `Only ${live.available_units} blank ${live.unit_label} of ${live.name} (${live.sku}) are in stock right now (requested ${qtyPerSku.get(live.sku)}).`,
            });
            continue;
        }
        const tier = getBulkTierForQty(qty);
        const discountPct = tier ? tier.discount_pct : 0;
        const discountedBase = Math.round(live.base_price_ngn * (1 - discountPct / 100));
        const handleAddon = handlePrint ? live.handle_print_addon_ngn : 0;
        const doubleAddon = doubleSided ? live.double_sided_addon_ngn : 0;
        const finalUnit = discountedBase + handleAddon + doubleAddon;
        const leadDays = qty >= 50 ? live.lead_days_bulk : live.lead_days_standard;
        validLines.push({
            sku: live.sku,
            name: live.name,
            quantity: qty,
            unit_label: live.unit_label,
            base_unit_price_ngn: live.base_price_ngn,
            bulk_discount_pct: discountPct,
            bulk_tier_label: tier ? tier.label : null,
            discounted_base_unit_ngn: discountedBase,
            handle_print: handlePrint,
            handle_print_addon_ngn: handleAddon,
            double_sided_print: doubleSided,
            double_sided_addon_ngn: doubleAddon,
            final_unit_price_ngn: finalUnit,
            line_total_ngn: finalUnit * qty,
            lead_days: leadDays,
            available_units: live.available_units,
        });
    }
    return { validLines, issues };
}
function evaluateTimeline(validLines: QuotedLine[], zone: DeliveryZoneSpec | null, neededByRaw?: string) {
    const productionDays = validLines.reduce((max, l) => Math.max(max, l.lead_days), 4);
    const transitDays = zone ? zone.transit_days_max : 1;
    const totalBusinessDays = productionDays + transitDays;
    const now = new Date();
    const readyDate = addBusinessDays(now, productionDays);
    const earliestDeliveryDate = addBusinessDays(now, totalBusinessDays);
    let deadlineIssue: Record<string, unknown> | null = null;
    let parsedNeededBy: string | null = null;
    if (neededByRaw && String(neededByRaw).trim()) {
        const cleaned = String(neededByRaw).trim();
        const target = new Date(`${cleaned}T00:00:00Z`);
        if (Number.isNaN(target.getTime())) {
            deadlineIssue = {
                type: "invalid_date",
                input: cleaned,
                message: `Could not parse needed_by_date '${cleaned}'. Use YYYY-MM-DD format.`,
            };
        }
        else {
            parsedNeededBy = formatIsoDate(target);
            if (target.getTime() < earliestDeliveryDate.getTime()) {
                deadlineIssue = {
                    type: "rush_deadline_required",
                    needed_by_date: parsedNeededBy,
                    earliest_standard_delivery_date: formatIsoDate(earliestDeliveryDate),
                    production_business_days: productionDays,
                    transit_business_days: transitDays,
                    message: `Standard production (${productionDays} business days) + delivery (${transitDays} business day(s)) reaches ${formatIsoDate(earliestDeliveryDate)}, which is after ${parsedNeededBy}. Escalate to the production team to confirm rush capacity before taking payment.`,
                };
            }
        }
    }
    return {
        production_business_days: productionDays,
        estimated_production_ready_date: formatIsoDate(readyDate),
        earliest_delivery_date: formatIsoDate(earliestDeliveryDate),
        needed_by_date: parsedNeededBy,
        deadline_feasible: deadlineIssue === null,
        deadline_issue: deadlineIssue,
    };
}
function computeTotals(validLines: QuotedLine[], zone: DeliveryZoneSpec | null) {
    const merchandiseSubtotal = validLines.reduce((sum, l) => sum + l.line_total_ngn, 0);
    let deliveryFee = 0;
    let deliveryWaived = false;
    if (zone && !zone.requires_manual_quote) {
        if (zone.free_eligible && merchandiseSubtotal >= BUSINESS_INFO.free_lagos_delivery_threshold_ngn) {
            deliveryFee = 0;
            deliveryWaived = zone.fee_ngn > 0;
        }
        else {
            deliveryFee = zone.fee_ngn;
        }
    }
    const totalNgn = merchandiseSubtotal + deliveryFee;
    return {
        merchandise_subtotal_ngn: merchandiseSubtotal,
        delivery_fee_ngn: deliveryFee,
        delivery_fee_waived: deliveryWaived,
        total_ngn: totalNgn,
        total_kobo: totalNgn * 100,
        exceeds_self_serve_limit: totalNgn > BUSINESS_INFO.max_self_serve_order_ngn,
    };
}
export async function executeTool(name: string, args: Record<string, unknown> = {}, context: ToolContext = {}): Promise<Record<string, unknown>> {
    switch (name) {
        case "quote_custom_order":
            return handleQuoteCustomOrder(args);
        case "create_order_and_payment_link":
            return handleCreateOrderAndPaymentLink(args, context);
        case "verify_payment_and_validate_order":
            return handleVerifyPaymentAndValidateOrder(args);
        case "get_order_status":
            return handleGetOrderStatus(args);
        case "escalate_to_production_team":
            return handleEscalate(args, context);
        default:
            return {
                ok: false,
                code: "UNKNOWN_TOOL",
                message: `Tool '${name}' is not supported by this MCP server.`,
            };
    }
}
async function handleQuoteCustomOrder(args: Record<string, unknown>) {
    const inventory = await getLiveInventory();
    const requested = Array.isArray(args.items) ? (args.items as RequestedItemInput[]) : [];
    if (requested.length === 0) {
        return {
            ok: true,
            mode: "catalog_overview",
            business: BUSINESS_INFO.name,
            policy: BUSINESS_INFO.policy_tagline,
            reconciled_from_paystack: inventory.reconciled_from_paystack,
            warning: inventory.warning,
            currency: "NGN",
            catalog: inventory.items.map((p) => ({
                sku: p.sku,
                name: p.name,
                category: p.category,
                base_price_ngn: p.base_price_ngn,
                base_price_formatted: formatNgn(p.base_price_ngn),
                moq: p.moq,
                available_units: p.available_units,
                supports_handle_print: p.supports_handle_print,
                handle_print_addon_ngn: p.handle_print_addon_ngn,
                supports_double_sided_print: p.supports_double_sided_print,
                double_sided_addon_ngn: p.double_sided_addon_ngn,
                status: p.available_units === 0 ? "OUT_OF_STOCK" : p.available_units <= 40 ? "LOW_STOCK" : "IN_STOCK",
                restock_eta: p.restock_eta,
            })),
            bulk_discount_tiers: BULK_DISCOUNT_TIERS,
            delivery_zones: Object.values(DELIVERY_ZONES),
            free_lagos_delivery_threshold_ngn: BUSINESS_INFO.free_lagos_delivery_threshold_ngn,
        };
    }
    const zoneInput = typeof args.delivery_zone === "string" ? args.delivery_zone : null;
    const zone = zoneInput ? normalizeDeliveryZone(zoneInput) : null;
    const zoneUnrecognized = Boolean(zoneInput && !zone);
    const { validLines, issues } = evaluateItems(requested, inventory.items);
    const timeline = evaluateTimeline(validLines, zone, typeof args.needed_by_date === "string" ? args.needed_by_date : undefined);
    const totals = computeTotals(validLines, zone);
    if (timeline.deadline_issue) {
        issues.push(timeline.deadline_issue);
    }
    if (zone?.requires_manual_quote) {
        issues.push({
            type: "international_shipping_quote_required",
            delivery_zone: zone.label,
            message: "International shipping (e.g. UK/London, US, Canada via DHL Express) requires a custom weight-based freight quote from the StarStoreNG production desk. Share the merchandise subtotal above and call escalate_to_production_team with reason_category='international_shipping'.",
        });
    }
    return {
        ok: true,
        can_checkout_self_serve: issues.length === 0 &&
            !zoneUnrecognized &&
            !zone?.requires_manual_quote &&
            !totals.exceeds_self_serve_limit,
        reconciled_from_paystack: inventory.reconciled_from_paystack,
        warning: inventory.warning,
        quoted_items: validLines,
        issues,
        delivery_zone: zone
            ? {
                code: zone.code,
                label: zone.label,
                fee_ngn: totals.delivery_fee_ngn,
                fee_waived: totals.delivery_fee_waived,
                requires_manual_quote: Boolean(zone.requires_manual_quote),
                eta_text: zone.eta_text,
            }
            : null,
        delivery_zone_error: zoneUnrecognized
            ? `Delivery location '${zoneInput}' was not recognized. Valid zones: ${Object.keys(DELIVERY_ZONES).join(", ")}.`
            : null,
        timeline: {
            production_business_days: timeline.production_business_days,
            estimated_production_ready_date: timeline.estimated_production_ready_date,
            earliest_delivery_date: timeline.earliest_delivery_date,
            needed_by_date: timeline.needed_by_date,
            deadline_feasible: timeline.deadline_feasible,
        },
        pricing: {
            currency: "NGN",
            merchandise_subtotal_ngn: totals.merchandise_subtotal_ngn,
            delivery_fee_ngn: totals.delivery_fee_ngn,
            total_ngn: totals.total_ngn,
            total_formatted: formatNgn(totals.total_ngn),
            requires_manager_approval: totals.exceeds_self_serve_limit,
        },
    };
}
function buildReceiptEmail(rawEmail: unknown, phone: unknown): string {
    const email = String(rawEmail || "").trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return email;
    }
    const digits = String(phone || "").replace(/\D+/g, "").slice(-10) || "guest";
    return `order.${digits}@example.com`;
}
async function handleCreateOrderAndPaymentLink(args: Record<string, unknown>, context: ToolContext) {
    const required = ["customer_name", "customer_phone", "customization_notes", "delivery_zone", "delivery_address"];
    const missing = required.filter((f) => !String(args[f] || "").trim());
    if (missing.length > 0) {
        return {
            ok: false,
            code: "MISSING_ORDER_FIELDS",
            missing_fields: missing,
            message: `Cannot generate checkout link yet. Collect missing details first: ${missing.join(", ")}.`,
        };
    }
    const requested = Array.isArray(args.items) ? (args.items as RequestedItemInput[]) : [];
    if (requested.length === 0) {
        return {
            ok: false,
            code: "EMPTY_ORDER",
            message: "At least one custom item is required to create an order.",
        };
    }
    const zone = normalizeDeliveryZone(String(args.delivery_zone));
    if (!zone) {
        return {
            ok: false,
            code: "INVALID_DELIVERY_ZONE",
            message: `Unrecognized delivery zone '${String(args.delivery_zone)}'.`,
        };
    }
    if (zone.requires_manual_quote) {
        return {
            ok: false,
            code: "INTERNATIONAL_QUOTE_REQUIRED",
            message: "International shipping requires a custom DHL freight quote before checkout. Call escalate_to_production_team with reason_category='international_shipping'.",
        };
    }
    const inventory = await getLiveInventory();
    const { validLines, issues } = evaluateItems(requested, inventory.items);
    const timeline = evaluateTimeline(validLines, zone, typeof args.needed_by_date === "string" ? args.needed_by_date : undefined);
    if (timeline.deadline_issue) {
        issues.push(timeline.deadline_issue);
    }
    if (issues.length > 0) {
        return {
            ok: false,
            code: "ORDER_VALIDATION_FAILED",
            message: "Order failed stock, customization, or deadline validation. Resolve with the buyer or escalate before creating a payment link.",
            issues,
        };
    }
    const totals = computeTotals(validLines, zone);
    if (totals.exceeds_self_serve_limit) {
        return {
            ok: false,
            code: "EXCEEDS_SELF_SERVE_LIMIT",
            total_ngn: totals.total_ngn,
            max_self_serve_ngn: BUSINESS_INFO.max_self_serve_order_ngn,
            message: `Order total (${formatNgn(totals.total_ngn)}) exceeds the ${formatNgn(BUSINESS_INFO.max_self_serve_order_ngn)} self-serve WhatsApp checkout limit. Call escalate_to_production_team with reason_category='high_value_order'.`,
        };
    }
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
    const orderReference = `STAR-${datePart}-${randPart}`;
    const receiptEmail = buildReceiptEmail(args.customer_email, args.customer_phone);
    const metadata: Record<string, unknown> = {
        source: "chord_whatsapp_agent",
        merchant: BUSINESS_INFO.name,
        order_reference: orderReference,
        customer_name: String(args.customer_name).trim(),
        customer_phone: String(args.customer_phone).trim(),
        event_or_brand: String(args.event_or_brand || "").trim() || null,
        customization_notes: String(args.customization_notes).trim(),
        delivery_zone: zone.code,
        delivery_zone_label: zone.label,
        delivery_address: String(args.delivery_address).trim(),
        needed_by_date: timeline.needed_by_date,
        production_business_days: timeline.production_business_days,
        estimated_production_ready_date: timeline.estimated_production_ready_date,
        earliest_delivery_date: timeline.earliest_delivery_date,
        channel: context.channel || "whatsapp",
        items: validLines.map((l) => ({
            sku: l.sku,
            name: l.name,
            quantity: l.quantity,
            handle_print: l.handle_print,
            double_sided_print: l.double_sided_print,
            final_unit_price_ngn: l.final_unit_price_ngn,
            line_total_ngn: l.line_total_ngn,
        })),
        merchandise_subtotal_ngn: totals.merchandise_subtotal_ngn,
        delivery_fee_ngn: totals.delivery_fee_ngn,
        total_ngn: totals.total_ngn,
        expected_amount_kobo: totals.total_kobo,
    };
    const psResult = await initializeTransaction({
        email: receiptEmail,
        amount_kobo: totals.total_kobo,
        reference: orderReference,
        currency: "NGN",
        metadata,
        callback_url: (process.env.PAYSTACK_CALLBACK_URL || "").trim() || undefined,
    });
    if (!psResult.ok) {
        return {
            ok: false,
            code: psResult.code,
            retryable: psResult.retryable,
            message: psResult.message,
            next_step: psResult.retryable
                ? "Paystack is temporarily unavailable. Ask the customer to wait a moment and retry, or escalate if it persists."
                : "Do not share manual bank account numbers or invent links. Escalate to the production team.",
        };
    }
    return {
        ok: true,
        order_reference: orderReference,
        status: "AWAITING_PAYMENT",
        production_validated: false,
        payment_mode: psResult.mode,
        authorization_url: psResult.data.authorization_url,
        access_code: psResult.data.access_code,
        receipt_email: receiptEmail,
        customer_name: metadata.customer_name,
        event_or_brand: metadata.event_or_brand,
        customization_notes: metadata.customization_notes,
        delivery_zone: zone.label,
        delivery_address: metadata.delivery_address,
        estimated_production_ready_date: timeline.estimated_production_ready_date,
        earliest_delivery_date: timeline.earliest_delivery_date,
        items: validLines,
        pricing: {
            currency: "NGN",
            merchandise_subtotal_ngn: totals.merchandise_subtotal_ngn,
            delivery_fee_ngn: totals.delivery_fee_ngn,
            total_ngn: totals.total_ngn,
            total_formatted: formatNgn(totals.total_ngn),
        },
        next_step: "Send the customer their Paystack checkout link and order_reference. Remind them that 'Payment validates order' - production does NOT start until they reply after paying and you verify settlement with verify_payment_and_validate_order.",
    };
}
async function handleVerifyPaymentAndValidateOrder(args: Record<string, unknown>) {
    const ref = String(args.order_reference || "").trim();
    if (!ref) {
        return {
            ok: false,
            verified: false,
            production_validated: false,
            code: "MISSING_REFERENCE",
            message: "Ask the customer for their STAR-* order reference before verifying payment.",
        };
    }
    const psResult = await verifyTransaction(ref);
    if (!psResult.ok) {
        if (psResult.code === "PAYSTACK_NOT_FOUND") {
            return {
                ok: true,
                verified: false,
                production_validated: false,
                order_reference: ref,
                payment_status: "not_found",
                message: `No Paystack record was found for reference '${ref}'. Ask the customer to double-check their STAR-* reference; never validate production from a screenshot or unverified claim.`,
            };
        }
        return {
            ok: false,
            verified: false,
            production_validated: false,
            order_reference: ref,
            code: psResult.code,
            retryable: psResult.retryable,
            message: psResult.message,
            next_step: psResult.retryable
                ? "Paystack verification timed out or hit a transient error. Offer to re-check shortly; do NOT validate production yet."
                : "Escalate to the production team.",
        };
    }
    const tx = psResult.data;
    const meta = parseMetadata(tx.metadata);
    const status = String(tx.status || "unknown").toLowerCase();
    const paidKobo = Number(tx.amount || 0);
    const expectedKobo = Number(meta.expected_amount_kobo || paidKobo);
    const currency = String(tx.currency || "NGN").toUpperCase();
    if (status === "success") {
        if (currency !== "NGN" || (meta.expected_amount_kobo && paidKobo !== expectedKobo)) {
            return {
                ok: true,
                verified: false,
                production_validated: false,
                order_reference: tx.reference,
                payment_status: "amount_mismatch",
                paid_amount_ngn: Math.round(paidKobo / 100),
                expected_amount_ngn: Math.round(expectedKobo / 100),
                currency,
                message: `Payment settled for ${formatNgn(Math.round(paidKobo / 100))} (${currency}) instead of expected ${formatNgn(Math.round(expectedKobo / 100))} (NGN). Do NOT validate production - call escalate_to_production_team with reason_category='payment_dispute' and urgency='high'.`,
            };
        }
        const productionJobId = `PROD-${tx.reference.replace(/^STAR-/, "")}`;
        return {
            ok: true,
            verified: true,
            production_validated: true,
            order_reference: tx.reference,
            production_job_id: productionJobId,
            payment_status: "success",
            paid_amount_ngn: Math.round(paidKobo / 100),
            paid_amount_formatted: formatNgn(Math.round(paidKobo / 100)),
            currency,
            channel: tx.channel || "card",
            gateway_response: tx.gateway_response || "Successful",
            paid_at: tx.paid_at || new Date().toISOString(),
            customer_name: meta.customer_name || null,
            event_or_brand: meta.event_or_brand || null,
            customization_notes: meta.customization_notes || null,
            delivery_zone: meta.delivery_zone_label || meta.delivery_zone || null,
            delivery_address: meta.delivery_address || null,
            estimated_production_ready_date: meta.estimated_production_ready_date || null,
            earliest_delivery_date: meta.earliest_delivery_date || null,
            items: Array.isArray(meta.items) ? meta.items : [],
            message: `Payment verified on Paystack (${formatNgn(Math.round(paidKobo / 100))} via ${tx.channel || "Paystack"}). Order ${tx.reference} is now PRODUCTION_VALIDATED (${productionJobId}) - blanks allocated and queued for printing!`,
        };
    }
    if (status === "abandoned") {
        return {
            ok: true,
            verified: false,
            production_validated: false,
            order_reference: tx.reference,
            payment_status: "abandoned",
            gateway_response: tx.gateway_response || "Checkout not completed",
            expected_amount_ngn: Math.round(expectedKobo / 100),
            message: `Paystack shows order ${tx.reference} is still unpaid (status: abandoned). Under StarStoreNG's 'Payment validates order' policy, production has NOT started. Ask the customer to complete checkout on their link or offer a fresh link.`,
        };
    }
    if (status === "failed" || status === "reversed") {
        return {
            ok: true,
            verified: false,
            production_validated: false,
            order_reference: tx.reference,
            payment_status: status,
            gateway_response: tx.gateway_response || "Transaction failed",
            expected_amount_ngn: Math.round(expectedKobo / 100),
            message: `Paystack reports payment ${status} for ${tx.reference} (${tx.gateway_response || "no gateway reason"}). Production has NOT started. Offer a fresh checkout link to retry - and if the customer says their bank was debited, call escalate_to_production_team with reason_category='payment_dispute' and urgency='high'.`,
        };
    }
    return {
        ok: true,
        verified: false,
        production_validated: false,
        order_reference: tx.reference,
        payment_status: status,
        gateway_response: tx.gateway_response || "Payment is still processing",
        message: `Payment for ${tx.reference} is currently '${status}' on Paystack. Advise the customer NOT to pay twice yet, wait 1-2 minutes, and message back to re-verify.`,
    };
}
async function handleGetOrderStatus(args: Record<string, unknown>) {
    const ref = String(args.order_reference || "").trim();
    if (ref) {
        return handleVerifyPaymentAndValidateOrder({ order_reference: ref });
    }
    const phone = String(args.customer_phone || "").trim();
    if (!phone) {
        return {
            ok: false,
            code: "MISSING_LOOKUP_KEY",
            message: "Provide either an order_reference (STAR-...) or customer_phone to check order status.",
        };
    }
    const res = await getRecentOrders({ customer_phone: phone, limit: 5 });
    if (!res.ok) {
        return {
            ok: false,
            code: res.error.code,
            retryable: res.error.retryable,
            message: res.error.message,
        };
    }
    return {
        ok: true,
        count: res.orders.length,
        orders: res.orders,
        message: res.orders.length === 0
            ? "No recent StarStoreNG orders were found for that phone number."
            : `Found ${res.orders.length} recent order(s).`,
    };
}
async function handleEscalate(args: Record<string, unknown>, context: ToolContext) {
    const urgency = args.urgency === "high" ? "high" : "normal";
    const ticket = recordEscalation({
        reason_category: String(args.reason_category || "other"),
        customer_name: String(args.customer_name || "Unknown").trim(),
        customer_contact: String(args.customer_contact || "Not provided").trim(),
        summary: String(args.summary || "").trim(),
        order_reference: args.order_reference ? String(args.order_reference).trim() : null,
        urgency,
        channel: context.channel || "whatsapp",
    });
    const sla = urgency === "high"
        ? "within 15 minutes during studio hours (Mon-Sat, 9:00 AM-6:00 PM WAT)"
        : "within 1-2 business hours (Mon-Sat, 9:00 AM-6:00 PM WAT)";
    return {
        ok: true,
        ticket_id: ticket.ticket_id,
        urgency: ticket.urgency,
        status: ticket.status,
        sla,
        production_desk_email: BUSINESS_INFO.support_email,
        message: `Escalation ticket ${ticket.ticket_id} logged for the StarStoreNG production desk. Expected reply: ${sla}.`,
    };
}
