export interface CatalogProduct {
    sku: string;
    name: string;
    aliases: string[];
    category: "Bags & Pouches" | "Apparel" | "Business Packaging" | "Stationery & Souvenirs";
    unit_label: string;
    base_price_ngn: number;
    moq: number;
    base_stock_units: number;
    supports_handle_print: boolean;
    handle_print_addon_ngn: number;
    supports_double_sided_print: boolean;
    double_sided_addon_ngn: number;
    lead_days_standard: number;
    lead_days_bulk: number;
    restock_eta: string | null;
    alternative_skus?: string[];
}
export interface BulkTier {
    min_qty: number;
    discount_pct: number;
    label: string;
}
export interface DeliveryZoneSpec {
    code: string;
    label: string;
    fee_ngn: number;
    free_eligible: boolean;
    transit_days_max: number;
    eta_text: string;
    requires_manual_quote?: boolean;
}
export const BUSINESS_INFO = {
    name: "StarStoreNG",
    handle: "@starstoreng",
    city: "Lagos, Nigeria",
    currency: "NGN",
    policy_tagline: "Payment validates order",
    free_lagos_delivery_threshold_ngn: 200000,
    max_self_serve_order_ngn: 2000000,
    support_email: "orders@starstoreng.example",
} as const;
export const CATALOG: CatalogProduct[] = [
    {
        sku: "STAR-TOTE-LG",
        name: "Custom Large Canvas Tote Bag",
        aliases: ["large tote", "large tote bag", "tote bag", "tote", "gym tote", "yoga tote", "big tote"],
        category: "Bags & Pouches",
        unit_label: "pcs",
        base_price_ngn: 4500,
        moq: 1,
        base_stock_units: 250,
        supports_handle_print: true,
        handle_print_addon_ngn: 1000,
        supports_double_sided_print: true,
        double_sided_addon_ngn: 800,
        lead_days_standard: 4,
        lead_days_bulk: 6,
        restock_eta: null,
    },
    {
        sku: "STAR-TOTE-MD",
        name: "Custom Medium Canvas Tote Bag",
        aliases: ["medium tote", "medium tote bag", "souvenir tote", "small tote"],
        category: "Bags & Pouches",
        unit_label: "pcs",
        base_price_ngn: 3500,
        moq: 1,
        base_stock_units: 300,
        supports_handle_print: true,
        handle_print_addon_ngn: 1000,
        supports_double_sided_print: true,
        double_sided_addon_ngn: 800,
        lead_days_standard: 4,
        lead_days_bulk: 6,
        restock_eta: null,
    },
    {
        sku: "STAR-DRAW-01",
        name: "Custom Drawstring Backpack / Gym Bag",
        aliases: ["drawstring", "drawstring bag", "drawstring backpack", "gym bag"],
        category: "Bags & Pouches",
        unit_label: "pcs",
        base_price_ngn: 3800,
        moq: 1,
        base_stock_units: 120,
        supports_handle_print: false,
        handle_print_addon_ngn: 0,
        supports_double_sided_print: true,
        double_sided_addon_ngn: 700,
        lead_days_standard: 4,
        lead_days_bulk: 6,
        restock_eta: null,
    },
    {
        sku: "STAR-POUCH-01",
        name: "Custom Skincare & Makeup Essentials Pouch",
        aliases: ["pouch", "makeup pouch", "skincare pouch", "mini pouch", "essentials pouch"],
        category: "Bags & Pouches",
        unit_label: "pcs",
        base_price_ngn: 3200,
        moq: 1,
        base_stock_units: 35,
        supports_handle_print: false,
        handle_print_addon_ngn: 0,
        supports_double_sided_print: true,
        double_sided_addon_ngn: 600,
        lead_days_standard: 4,
        lead_days_bulk: 6,
        restock_eta: "Next Tuesday",
    },
    {
        sku: "STAR-TEE-01",
        name: "Branded Cotton T-Shirt (Custom Print)",
        aliases: ["t-shirt", "tshirt", "tee", "tees", "branded tee", "shirt", "clothing"],
        category: "Apparel",
        unit_label: "pcs",
        base_price_ngn: 7500,
        moq: 1,
        base_stock_units: 180,
        supports_handle_print: false,
        handle_print_addon_ngn: 0,
        supports_double_sided_print: true,
        double_sided_addon_ngn: 1500,
        lead_days_standard: 5,
        lead_days_bulk: 7,
        restock_eta: null,
    },
    {
        sku: "STAR-JRNL-01",
        name: "Personalized Journal & Pen Gift Set",
        aliases: ["journal", "journal and pen", "journal set", "pen set", "notebook", "souvenir set"],
        category: "Stationery & Souvenirs",
        unit_label: "sets",
        base_price_ngn: 8000,
        moq: 1,
        base_stock_units: 160,
        supports_handle_print: false,
        handle_print_addon_ngn: 0,
        supports_double_sided_print: false,
        double_sided_addon_ngn: 0,
        lead_days_standard: 4,
        lead_days_bulk: 6,
        restock_eta: null,
    },
    {
        sku: "STAR-PPR-A4",
        name: "Custom A4 Branded Business Paper Bag",
        aliases: ["paper bag", "a4 paper bag", "a4 bag", "packaging bag", "branded paper bag"],
        category: "Business Packaging",
        unit_label: "pcs",
        base_price_ngn: 1800,
        moq: 25,
        base_stock_units: 500,
        supports_handle_print: false,
        handle_print_addon_ngn: 0,
        supports_double_sided_print: true,
        double_sided_addon_ngn: 400,
        lead_days_standard: 5,
        lead_days_bulk: 6,
        restock_eta: null,
    },
    {
        sku: "STAR-BOX-01",
        name: "Custom Collapsible Magnetic Gift Box",
        aliases: ["collapsible box", "gift box", "magnetic box", "packaging box", "box"],
        category: "Business Packaging",
        unit_label: "pcs",
        base_price_ngn: 5500,
        moq: 20,
        base_stock_units: 0,
        supports_handle_print: false,
        handle_print_addon_ngn: 0,
        supports_double_sided_print: false,
        double_sided_addon_ngn: 0,
        lead_days_standard: 6,
        lead_days_bulk: 8,
        restock_eta: "Next Friday",
        alternative_skus: ["STAR-PPR-A4", "STAR-TOTE-MD"],
    },
];
export const BULK_DISCOUNT_TIERS: BulkTier[] = [
    { min_qty: 100, discount_pct: 25, label: "100+ pcs (25% bulk off)" },
    { min_qty: 50, discount_pct: 18, label: "50-99 pcs (18% bulk off)" },
    { min_qty: 20, discount_pct: 10, label: "20-49 pcs (10% bulk off)" },
];
export const DELIVERY_ZONES: Record<string, DeliveryZoneSpec> = {
    lagos_mainland: {
        code: "lagos_mainland",
        label: "Lagos Mainland (Ikeja, Yaba, Surulere, Gbagada, Ogba, Maryland, Festac)",
        fee_ngn: 4500,
        free_eligible: true,
        transit_days_max: 1,
        eta_text: "1 business day after production completes",
    },
    lagos_island: {
        code: "lagos_island",
        label: "Lagos Island (Victoria Island, Ikoyi, Lekki Phase 1, Ajah, Oniru, VGC)",
        fee_ngn: 6500,
        free_eligible: true,
        transit_days_max: 1,
        eta_text: "1 business day after production completes",
    },
    interstate: {
        code: "interstate",
        label: "Nationwide Interstate Waybill (Abuja, Port Harcourt, Ibadan, Enugu, Kano, Benin)",
        fee_ngn: 12000,
        free_eligible: false,
        transit_days_max: 3,
        eta_text: "2-4 business days via GIGL / waybill after production completes",
    },
    studio_pickup: {
        code: "studio_pickup",
        label: "Lagos Studio Pickup",
        fee_ngn: 0,
        free_eligible: true,
        transit_days_max: 0,
        eta_text: "Ready for pickup on completion day (Mon-Sat, 9:00 AM-6:00 PM WAT)",
    },
    international: {
        code: "international",
        label: "International Shipping (UK / London, US, Canada, Europe via DHL)",
        fee_ngn: 0,
        free_eligible: false,
        transit_days_max: 7,
        eta_text: "5-7 business days via DHL Express (custom freight quote required)",
        requires_manual_quote: true,
    },
};
export function getBulkTierForQty(qty: number): BulkTier | null {
    for (const tier of BULK_DISCOUNT_TIERS) {
        if (qty >= tier.min_qty)
            return tier;
    }
    return null;
}
export function normalizeDeliveryZone(input?: string | null): DeliveryZoneSpec | null {
    if (!input)
        return null;
    const raw = String(input).trim().toLowerCase();
    if (DELIVERY_ZONES[raw])
        return DELIVERY_ZONES[raw];
    const hints: Array<{
        key: string;
        words: string[];
    }> = [
        { key: "international", words: ["london", "uk", "united kingdom", "usa", "us", "canada", "europe", "international", "abroad", "dhl", "dubai", "ghana"] },
        { key: "studio_pickup", words: ["pickup", "pick up", "collect", "studio", "walk in"] },
        { key: "lagos_island", words: ["island", "lekki", "vi", "victoria island", "ikoyi", "ajah", "oniru", "vgc", "chevron", "banana island"] },
        { key: "lagos_mainland", words: ["mainland", "ikeja", "surulere", "yaba", "gbagada", "ogba", "maryland", "festac", "oshodi", "isolo", "lagos"] },
        { key: "interstate", words: ["interstate", "abuja", "fct", "port harcourt", "ph", "ibadan", "enugu", "kano", "benin", "warri", "owerri", "kaduna", "abeokuta", "waybill"] },
    ];
    for (const hint of hints) {
        if (hint.words.some((w) => raw.includes(w))) {
            return DELIVERY_ZONES[hint.key];
        }
    }
    return null;
}
export function findCatalogItem(skuOrName?: string | null): CatalogProduct | null {
    if (!skuOrName)
        return null;
    const query = String(skuOrName).trim().toLowerCase();
    const exactSku = CATALOG.find((p) => p.sku.toLowerCase() === query);
    if (exactSku)
        return exactSku;
    if (query.includes("medium") && query.includes("tote")) {
        return CATALOG.find((p) => p.sku === "STAR-TOTE-MD") || null;
    }
    if (query.includes("large") && query.includes("tote")) {
        return CATALOG.find((p) => p.sku === "STAR-TOTE-LG") || null;
    }
    const direct = CATALOG.find((p) => p.name.toLowerCase().includes(query) ||
        p.aliases.some((a) => query.includes(a) || a.includes(query)));
    if (direct)
        return direct;
    const tokens = query.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
    if (tokens.length === 0)
        return null;
    let best: CatalogProduct | null = null;
    let bestScore = 0;
    for (const product of CATALOG) {
        const haystack = `${product.sku} ${product.name} ${product.aliases.join(" ")}`.toLowerCase();
        const score = tokens.reduce((acc, t) => acc + (haystack.includes(t) ? 1 : 0), 0);
        if (score > bestScore) {
            bestScore = score;
            best = product;
        }
    }
    return bestScore > 0 ? best : null;
}
export function addBusinessDays(startDate: Date, businessDays: number): Date {
    const result = new Date(startDate.getTime());
    let added = 0;
    while (added < businessDays) {
        result.setUTCDate(result.getUTCDate() + 1);
        if (result.getUTCDay() !== 0) {
            added += 1;
        }
    }
    return result;
}
export function formatIsoDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}
export function formatNgn(amount: number): string {
    return `₦${Math.round(Number(amount || 0)).toLocaleString("en-NG")}`;
}
