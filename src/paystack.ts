const PAYSTACK_BASE_URL = "https://api.paystack.co";
const DEFAULT_TIMEOUT_MS = 12000;
export interface PaystackErrorResult {
    ok: false;
    code: string;
    message: string;
    retryable: boolean;
    http_status?: number;
}
export interface PaystackSuccessResult<T> {
    ok: true;
    data: T;
    message?: string;
    mode: "mock" | "paystack_test";
}
export type PaystackResult<T> = PaystackSuccessResult<T> | PaystackErrorResult;
export interface PaystackInitData {
    authorization_url: string;
    access_code: string;
    reference: string;
}
export interface PaystackTxData {
    reference: string;
    status: string;
    amount: number;
    currency: string;
    gateway_response?: string;
    channel?: string | null;
    paid_at?: string | null;
    created_at?: string | null;
    customer?: {
        email?: string;
    };
    metadata?: Record<string, unknown> | string | null;
}
const mockTransactions = new Map<string, PaystackTxData>();
export function resetMockPaystack(): void {
    mockTransactions.clear();
}
export function setMockTransactionState(reference: string, patch: Partial<PaystackTxData>): void {
    const existing = mockTransactions.get(reference);
    if (!existing) {
        throw new Error(`Mock transaction not found: ${reference}`);
    }
    mockTransactions.set(reference, { ...existing, ...patch });
}
export function isMockMode(): boolean {
    return String(process.env.PAYSTACK_MOCK_MODE || "").toLowerCase() === "true";
}
function getSecretKey(): {
    ok: true;
    key: string;
} | PaystackErrorResult {
    const key = (process.env.PAYSTACK_SECRET_KEY || "").trim();
    if (!key) {
        return {
            ok: false,
            code: "PAYSTACK_NOT_CONFIGURED",
            message: "PAYSTACK_SECRET_KEY is not configured on the MCP server.",
            retryable: false,
        };
    }
    const allowLive = String(process.env.ALLOW_LIVE_KEYS || "").toLowerCase() === "true";
    if (key.startsWith("sk_live_") && !allowLive) {
        return {
            ok: false,
            code: "LIVE_KEY_BLOCKED",
            message: "Live Paystack keys (sk_live_*) are blocked in sandbox mode. Use a Paystack Test Secret Key (sk_test_*) or explicitly set ALLOW_LIVE_KEYS=true for production.",
            retryable: false,
        };
    }
    if (!key.startsWith("sk_test_") && !key.startsWith("sk_live_")) {
        return {
            ok: false,
            code: "INVALID_PAYSTACK_KEY_FORMAT",
            message: "PAYSTACK_SECRET_KEY must start with sk_test_.",
            retryable: false,
        };
    }
    return { ok: true, key };
}
async function paystackRequest<T>(path: string, options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown> | null;
} = {}): Promise<PaystackResult<T>> {
    const keyCheck = getSecretKey();
    if (!keyCheck.ok)
        return keyCheck;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    try {
        const res = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
            method: options.method || "GET",
            headers: {
                Authorization: `Bearer ${keyCheck.key}`,
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: options.body ? JSON.stringify(options.body) : undefined,
            signal: controller.signal,
        });
        const rawText = await res.text();
        let payload: {
            status?: boolean;
            message?: string;
            data?: T;
        } | null = null;
        try {
            payload = rawText ? JSON.parse(rawText) : null;
        }
        catch {
            payload = null;
        }
        if (res.status === 404) {
            return {
                ok: false,
                code: "PAYSTACK_NOT_FOUND",
                http_status: 404,
                message: payload?.message || "Transaction reference was not found on Paystack.",
                retryable: false,
            };
        }
        if (res.status === 401 || res.status === 403) {
            return {
                ok: false,
                code: "PAYSTACK_AUTH_ERROR",
                http_status: res.status,
                message: payload?.message || "Paystack rejected the configured secret key.",
                retryable: false,
            };
        }
        if (res.status === 429 || res.status >= 500) {
            return {
                ok: false,
                code: "PAYSTACK_UPSTREAM_UNAVAILABLE",
                http_status: res.status,
                message: payload?.message || `Paystack returned HTTP ${res.status}.`,
                retryable: true,
            };
        }
        if (!res.ok || !payload || payload.status === false || payload.data === undefined) {
            return {
                ok: false,
                code: "PAYSTACK_REQUEST_REJECTED",
                http_status: res.status,
                message: payload?.message || `Paystack request failed with HTTP ${res.status}.`,
                retryable: false,
            };
        }
        return { ok: true, data: payload.data, message: payload.message, mode: "paystack_test" };
    }
    catch (err: unknown) {
        const isTimeout = err instanceof Error && err.name === "AbortError";
        const msg = err instanceof Error ? err.message : "unknown error";
        return {
            ok: false,
            code: isTimeout ? "PAYSTACK_TIMEOUT" : "PAYSTACK_NETWORK_ERROR",
            message: isTimeout
                ? `Paystack did not respond within ${DEFAULT_TIMEOUT_MS / 1000}s.`
                : `Network error calling Paystack: ${msg}`,
            retryable: true,
        };
    }
    finally {
        clearTimeout(timer);
    }
}
export async function initializeTransaction(params: {
    email: string;
    amount_kobo: number;
    reference: string;
    currency?: string;
    metadata?: Record<string, unknown>;
    callback_url?: string;
}): Promise<PaystackResult<PaystackInitData>> {
    const currency = params.currency || "NGN";
    if (isMockMode()) {
        const access_code = `mock_${params.reference.slice(-8).toLowerCase()}`;
        const authorization_url = `https://checkout.paystack.com/${access_code}`;
        mockTransactions.set(params.reference, {
            reference: params.reference,
            status: "abandoned",
            amount: Math.round(params.amount_kobo),
            currency,
            gateway_response: "Checkout initialized; awaiting customer payment",
            channel: null,
            paid_at: null,
            created_at: new Date().toISOString(),
            customer: { email: params.email },
            metadata: params.metadata || {},
        });
        return {
            ok: true,
            data: { authorization_url, access_code, reference: params.reference },
            mode: "mock",
        };
    }
    const body: Record<string, unknown> = {
        email: params.email,
        amount: Math.round(params.amount_kobo),
        reference: params.reference,
        currency,
        channels: ["card", "bank", "ussd", "bank_transfer"],
        metadata: params.metadata || {},
    };
    if (params.callback_url) {
        body.callback_url = params.callback_url;
    }
    return paystackRequest<PaystackInitData>("/transaction/initialize", {
        method: "POST",
        body,
    });
}
export async function verifyTransaction(reference: string): Promise<PaystackResult<PaystackTxData>> {
    const cleanRef = String(reference || "").trim();
    if (!cleanRef) {
        return {
            ok: false,
            code: "INVALID_REFERENCE",
            message: "Order reference is required to verify payment.",
            retryable: false,
        };
    }
    if (isMockMode()) {
        const tx = mockTransactions.get(cleanRef);
        if (!tx) {
            return {
                ok: false,
                code: "PAYSTACK_NOT_FOUND",
                http_status: 404,
                message: `Transaction reference '${cleanRef}' not found.`,
                retryable: false,
            };
        }
        return { ok: true, data: tx, mode: "mock" };
    }
    return paystackRequest<PaystackTxData>(`/transaction/verify/${encodeURIComponent(cleanRef)}`, {
        method: "GET",
    });
}
export async function listTransactions(options: {
    status?: string | null;
    perPage?: number;
} = {}): Promise<PaystackResult<PaystackTxData[]>> {
    const perPage = options.perPage ?? 100;
    if (isMockMode()) {
        let items = Array.from(mockTransactions.values());
        if (options.status) {
            items = items.filter((tx) => tx.status === options.status);
        }
        items.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
        return { ok: true, data: items.slice(0, perPage), mode: "mock" };
    }
    const qs = new URLSearchParams({ perPage: String(perPage) });
    if (options.status)
        qs.set("status", options.status);
    const result = await paystackRequest<PaystackTxData[]>(`/transaction?${qs.toString()}`, {
        method: "GET",
    });
    if (!result.ok)
        return result;
    return {
        ok: true,
        data: Array.isArray(result.data) ? result.data : [],
        mode: result.mode,
    };
}
