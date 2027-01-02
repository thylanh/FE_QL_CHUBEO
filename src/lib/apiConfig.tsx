import { Role, User, Branch, BranchSummaryMetrics, BranchesSummaryOverview, BestSellingItem, ReportOverviewPeriod, ReportTopDishesResponse, ReportOverviewResponse, ReportMonthlySalesResponse, ReportDashboardResponse, SystemReportTargetKey, SystemReportTargets, ReportIndicator, CreateReportIndicatorInput, UpdateReportIndicatorInput, ReportIndicatorsResponse, FinancialSummaryRow, FinancialSummaryResponse, CreateBranchInput, UpdateBranchInput, MenuItem, InventoryItem, CreateInventoryItemInput, UpdateInventoryItemInput, CreateOrderInput, Order, OrderReceipt, OrderStatus, DeliveryPlatform, GrabFoodConfig, UpdateGrabFoodConfigInput, GrabFoodWebhookLogItem, SimulateGrabOrderInput, AiParsedDeliveryOrderPreview, CreatePreviewDeliveryOrderInput, GrabFoodWebhookResponse, CalendarEvent, Employee, EmployeeAttendance, AttendanceApprovalStatus, AttendanceSummary, UpdateAttendanceInput, EmployeePayroll, CalculatePayrollInput, UpdatePayrollInput, AttendanceStatus, CashbookListResponse, CashbookType, CreateCashbookEntryInput, CashbookEntry, CreateInventoryStockInInput, CreateInventoryStockOutInput, BatchInventoryMovementInput, BatchInventoryMovementResponse, InventoryTransactionSummaryResponse, InventoryTransactionsResponse } from "@/type/interface";
import type { AiParseInventoryResult } from "@/lib/inventoryAiParser";
import { removeDiacritics } from "@/lib/inventoryAiParser";
import type { AiParseCashbookResult } from "@/lib/cashbookAiParser";

export type OrderPeriod = "today" | "week" | "month";

export const API_ENDPOINTS = {
    AUTH: {
        LOGIN: "/api/auth/login",
        LOGOUT: "/api/auth/logout",
        ME: "/api/auth/me",
        SWITCH_BRANCH: "/api/auth/switch-branch",
        USERS: "/api/users",
        REGISTER: "/api/users/register",
        USER_BY_ID: (id: string) => `/api/users/${id}`,
    },
    MENU: {
        LIST: "/api/menu",
        CREATE: "/api/menu",
        UPDATE: (id: string) => `/api/menu/${id}`,
        DELETE: (id: string) => `/api/menu/${id}`,
        ITEM_BY_ID: (id: string) => `/api/menu/${id}`,
    },
    ORDERS: {
        LIST: "/api/orders",
        CREATE: "/api/orders",
        UPDATE_STATUS: (id: string) => `/api/orders/${id}/status`,
        RECEIPT: (id: string) => `/api/orders/${id}/receipt`,
    },
    GRABFOOD: {
        CONFIG: "/api/integrations/grabfood/config",
        REGENERATE_TOKEN: "/api/integrations/grabfood/regenerate-token",
        LOGS: "/api/integrations/grabfood/logs",
        SIMULATE: "/api/integrations/grabfood/simulate",
        AI_PARSE: "/api/integrations/grabfood/ai-parse",
        CREATE_FROM_PREVIEW: "/api/integrations/grabfood/create-from-preview",
        WEBHOOK: "/api/integrations/grabfood/webhook",
        WEBHOOK_BY_TOKEN: (token: string) => `/api/integrations/grabfood/webhook/${token}`,
        SHOPEE_WEBHOOK: "/api/integrations/shopeefood/webhook",
        SHOPEE_WEBHOOK_BY_TOKEN: (token: string) => `/api/integrations/shopeefood/webhook/${token}`,
    },
    INVENTORY: {
        LIST: "/api/inventory",
        CREATE: "/api/inventory",
        ITEM_BY_ID: (id: string) => `/api/inventory/${id}`,
        STOCK_IN: (id: string) => `/api/inventory/${id}/stock-in`,
        STOCK_OUT: (id: string) => `/api/inventory/${id}/stock-out`,
        AI_PARSE: "/api/inventory/ai-parse",
        BATCH_TRANSACTIONS: "/api/inventory/batch-transactions",
        TRANSACTIONS: "/api/inventory/transactions",
        TRANSACTION_SUMMARY: "/api/inventory/transactions/summary",
        SUMMARY: "/api/inventory/summary",
    },
    CALENDAR: {
        LIST: "/api/calendar",
        CREATE: "/api/calendar",
        ITEM_BY_ID: (id: string) => `/api/calendar/${id}`,
    },
    EMPLOYEES: {
        LIST: "/api/employees",
        CREATE: "/api/employees",
        ITEM_BY_ID: (id: string) => `/api/employees/${id}`,
        ATTENDANCE: {
            LIST: "/api/employees/attendance",
            CREATE: "/api/employees/attendance",
        },
    },
    ATTENDANCE: {
        LIST: "/api/attendance",
        SUMMARY: "/api/attendance/summary",
        CHECK_IN: "/api/attendance/check-in",
        CHECK_OUT: "/api/attendance/check-out",
        ITEM_BY_ID: (id: string) => `/api/attendance/${id}`,
        APPROVE: (id: string) => `/api/attendance/${id}/approve`,
    },
    PAYROLL: {
        LIST: "/api/payroll",
        MY: "/api/payroll/my",
        CALCULATE: "/api/payroll/calculate",
        ITEM_BY_ID: (id: string) => `/api/payroll/${id}`,
        CONFIRM: (id: string) => `/api/payroll/${id}/confirm`,
        PAY: (id: string) => `/api/payroll/${id}/pay`,
    },
    REPORTS: {
        REVENUE: (from?: string, to?: string, branchId?: string) => {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/revenue${query ? `?${query}` : ""}`;
        },
        BEST_SELLING: (from?: string, to?: string, branchId?: string, limit: number = 5) => {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            if (limit) params.append("limit", String(limit));
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/best-selling${query ? `?${query}` : ""}`;
        },
        TOP_DISHES: (from?: string, to?: string, branchId?: string, limit: number = 5) => {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            if (limit) params.append("limit", String(limit));
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/top-dishes${query ? `?${query}` : ""}`;
        },
        OVERVIEW: (filters: {
            period?: ReportOverviewPeriod;
            year?: number;
            month?: string;
            quarter?: number;
            from?: string;
            to?: string;
            branchId?: string;
        } = {}) => {
            const params = new URLSearchParams();
            if (filters.period) params.append("period", filters.period);
            if (filters.year) params.append("year", String(filters.year));
            if (filters.month) params.append("month", filters.month);
            if (filters.quarter) params.append("quarter", String(filters.quarter));
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/overview${query ? `?${query}` : ""}`;
        },
        MONTHLY_SALES: (year?: number, branchId?: string) => {
            const params = new URLSearchParams();
            if (year) params.append("year", String(year));
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/monthly-sales${query ? `?${query}` : ""}`;
        },
        DASHBOARD: (filters: {
            period?: ReportOverviewPeriod;
            year?: number;
            from?: string;
            to?: string;
            branchId?: string;
        } = {}) => {
            const params = new URLSearchParams();
            if (filters.period) params.append("period", filters.period);
            if (filters.year) params.append("year", String(filters.year));
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/dashboard${query ? `?${query}` : ""}`;
        },
        FINANCIAL_SUMMARY: (filters: {
            month?: string;
            from?: string;
            to?: string;
            branchId?: string;
        } = {}) => {
            const params = new URLSearchParams();
            if (filters.month) params.append("month", filters.month);
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/financial-summary${query ? `?${query}` : ""}`;
        },
        INDICATORS: (month?: string, branchId?: string) => {
            const params = new URLSearchParams();
            if (month) params.append("month", month);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/indicators${query ? `?${query}` : ""}`;
        },
        INDICATOR_BY_ID: (id: string) => `/api/reports/indicators/${id}`,
        TARGETS: (month?: string, branchId?: string) => {
            const params = new URLSearchParams();
            if (month) params.append("month", month);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/targets${query ? `?${query}` : ""}`;
        },
    },
    CASHBOOK: {
        LIST: "/api/cashbook",
        CREATE: "/api/cashbook",
        AI_PARSE: "/api/cashbook/ai-parse",
        BATCH: "/api/cashbook/batch",
    },
    BRANCHES: {
        LIST: "/api/branches",
        CREATE: "/api/branches",
        SUMMARY: "/api/branches/summary",
        ITEM_BY_ID: (id: string) => `/api/branches/${id}`,
        ITEM_SUMMARY: (id: string) => `/api/branches/${id}/summary`,
        SWITCH: (id: string) => `/api/branches/${id}/switch`,
    },
    UPLOADS: {
        IMAGE: "/api/uploads/image",
    },
} as const;
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
const API_TIMEOUT_MS = Math.max(15000, Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS || 20000));
const API_COLD_START_TIMEOUT_MS = Math.max(70000, API_TIMEOUT_MS);
const API_CACHE_TTL_MS = Number(process.env.NEXT_PUBLIC_API_CACHE_TTL_MS || 60000);
const API_STALE_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 giờ giữ dữ liệu cũ trong localStorage để mở tab mới hiển thị tức thì (SWR)
const API_CACHE_STORAGE_PREFIX = "bunchubeo_api_cache_v2_";
const LEGACY_API_CACHE_STORAGE_KEY = "bunchubeo_api_cache_v1";

// ==========================================
// Phân Quyền Nghiệp Vụ (RBAC)
// ==========================================
export type ActionPermission =
    | "MANAGE_USERS"          // ADMIN
    | "MANAGE_BRANCHES"       // ADMIN, MANAGER
    | "VIEW_ORDERS"           // ADMIN, MANAGER, STAFF
    | "CREATE_ORDER"          // ADMIN, MANAGER, STAFF
    | "UPDATE_ORDER_STATUS"   // ADMIN, MANAGER
    | "MANAGE_MENU"           // ADMIN, MANAGER
    | "VIEW_INVENTORY"        // ADMIN, MANAGER, STAFF
    | "ADJUST_INVENTORY"      // ADMIN, MANAGER
    | "MANAGE_CASHBOOK"       // ADMIN, MANAGER, STAFF
    | "MANAGE_ATTENDANCE"     // ADMIN, MANAGER, STAFF
    | "APPROVE_ATTENDANCE"    // ADMIN, MANAGER
    | "MANAGE_PAYROLL"        // ADMIN, MANAGER
    | "VIEW_REPORTS";         // ADMIN, MANAGER
export const ROLE_PERMISSIONS: Record<ActionPermission, Role[]> = {
    MANAGE_USERS: ["ADMIN"],
    MANAGE_BRANCHES: ["ADMIN", "MANAGER"],
    VIEW_ORDERS: ["ADMIN", "MANAGER", "STAFF"],
    CREATE_ORDER: ["ADMIN", "MANAGER", "STAFF"],
    UPDATE_ORDER_STATUS: ["ADMIN", "MANAGER"],
    MANAGE_MENU: ["ADMIN", "MANAGER"],
    VIEW_INVENTORY: ["ADMIN", "MANAGER", "STAFF"],
    ADJUST_INVENTORY: ["ADMIN", "MANAGER"],
    MANAGE_CASHBOOK: ["ADMIN", "MANAGER", "STAFF"],
    MANAGE_ATTENDANCE: ["ADMIN", "MANAGER", "STAFF"],
    APPROVE_ATTENDANCE: ["ADMIN", "MANAGER"],
    MANAGE_PAYROLL: ["ADMIN", "MANAGER"],
    VIEW_REPORTS: ["ADMIN", "MANAGER"],
};
export function hasPermission(role: Role | undefined | null, action: ActionPermission): boolean {
    if (!role) return false;
    return ROLE_PERMISSIONS[action]?.includes(role) ?? false;
}

// ==========================================
// Client Storage Helper (Token & User)
// ==========================================
const TOKEN_KEY = "bunchubeo_token";
const USER_KEY = "bunchubeo_user";
const SELECTED_BRANCH_KEY = "bunchubeo_selected_branch";

export function getActiveBranchId(explicitBranchId?: string): string | undefined {
    if (explicitBranchId === "ALL") return undefined;
    if (explicitBranchId) return explicitBranchId;
    if (typeof window === "undefined") return undefined;
    try {
        const user = authStorage.getUser();
        if (user && user.role !== "ADMIN") {
            return user.branchId || undefined;
        }
        const saved = localStorage.getItem(SELECTED_BRANCH_KEY);
        return saved && saved !== "ALL" ? saved : undefined;
    } catch {
        return undefined;
    }
}

export function withBranchQuery(url: string, explicitBranchId?: string): string {
    const branchId = getActiveBranchId(explicitBranchId);
    if (!branchId) return url;
    const separator = url.includes("?") ? "&" : "?";
    return `${url}${separator}branchId=${encodeURIComponent(branchId)}`;
}

function withBranchBody<T extends Record<string, unknown>>(data: T, explicitBranchId?: string): T {
    const existing = typeof data.branchId === "string" && data.branchId ? data.branchId : undefined;
    const branchId = existing || getActiveBranchId(explicitBranchId);
    if (!branchId) return data;
    return { ...data, branchId };
}
export const authStorage = {
    getToken(): string | null {
        if (typeof window === "undefined") return null;
        try {
            return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
        } catch {
            return null;
        }
    },
    setToken(token: string, remember: boolean = true): void {
        if (typeof window === "undefined") return;
        try {
            if (remember) {
                localStorage.setItem(TOKEN_KEY, token);
            } else {
                sessionStorage.setItem(TOKEN_KEY, token);
            }
        } catch { }
    },
    getUser(): User | null {
        if (typeof window === "undefined") return null;
        try {
            const str = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
            if (!str) return null;
            return JSON.parse(str);
        } catch {
            return null;
        }
    },
    setUser(user: User, remember: boolean = true): void {
        if (typeof window === "undefined") return;
        try {
            const val = JSON.stringify(user);
            if (remember) {
                localStorage.setItem(USER_KEY, val);
            } else {
                sessionStorage.setItem(USER_KEY, val);
            }
        } catch { }
    },
    clear(): void {
        if (typeof window === "undefined") return;
        try {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(USER_KEY);
            sessionStorage.removeItem(LEGACY_API_CACHE_STORAGE_KEY);
        } catch { }
        invalidateAllCache();
    },
};

const CONFIRMED_PAYROLLS_KEY = "bunchubeo_confirmed_payrolls";

export function getLocalConfirmedPayrolls(): Record<string, { confirmedAt: string; note?: string; confirmedBy?: string }> {
    if (typeof window === "undefined") return {};
    try {
        const raw = localStorage.getItem(CONFIRMED_PAYROLLS_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

export function saveLocalConfirmedPayroll(
    payrollId: string,
    info: { confirmedAt?: string; note?: string; confirmedBy?: string } = {}
): void {
    if (typeof window === "undefined") return;
    try {
        const confirmed = getLocalConfirmedPayrolls();
        confirmed[payrollId] = {
            confirmedAt: info.confirmedAt || new Date().toISOString(),
            note: info.note,
            confirmedBy: info.confirmedBy,
        };
        localStorage.setItem(CONFIRMED_PAYROLLS_KEY, JSON.stringify(confirmed));
    } catch { }
}

// ==========================================
// Typed API Client
// ==========================================
type CacheEntry = {
    data: unknown;
    freshUntil: number;
    expiresAt: number;
    stale?: boolean;
};

type ApiResponse<T> = {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
    details?: null;
    status?: number;
};

function extractApiErrorMessage(errorObj: Record<string, unknown>, status: number): string {
    const rawMessage = errorObj.message;
    if (typeof rawMessage === "string" && rawMessage.trim()) {
        return rawMessage.trim();
    }
    if (Array.isArray(rawMessage)) {
        const joined = rawMessage
            .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
            .join(", ");
        if (joined) return joined;
    }
    if (typeof errorObj.error === "string" && errorObj.error.trim()) {
        return errorObj.error.trim();
    }
    return `HTTP error ${status}`;
}

const pendingRequests = new Map<string, Promise<ApiResponse<unknown>>>();
const responseCache = new Map<string, CacheEntry>();
let hydratedCacheKey: string | null = null;
let lastWarmupAt = 0;
let hasServerResponded = false;
let lastServerResponseAt = 0;
const SERVER_IDLE_SLEEP_MS = 14 * 60 * 1000;
let inFlightColdRequests = 0;
let isWakingServer = false;
let wakingDelayTimer: number | null = null;
let keepAliveStarted = false;
const coldStartListeners = new Set<(isWaking: boolean) => void>();

function notifyColdStartListeners(waking: boolean): void {
    if (isWakingServer === waking) return;
    isWakingServer = waking;
    for (const listener of coldStartListeners) {
        try {
            listener(waking);
        } catch { }
    }
}

export function subscribeColdStartStatus(listener: (isWaking: boolean) => void): () => void {
    coldStartListeners.add(listener);
    listener(isWakingServer);
    return () => {
        coldStartListeners.delete(listener);
    };
}

function isServerLikelyCold(): boolean {
    if (!hasServerResponded) return true;
    return Date.now() - lastServerResponseAt > SERVER_IDLE_SLEEP_MS;
}

function markServerAlive(): void {
    hasServerResponded = true;
    lastServerResponseAt = Date.now();
    if (typeof window !== "undefined" && wakingDelayTimer !== null) {
        window.clearTimeout(wakingDelayTimer);
        wakingDelayTimer = null;
    }
    notifyColdStartListeners(false);
}

function beginColdRequestTracking(): () => void {
    inFlightColdRequests += 1;
    if (
        typeof window !== "undefined" &&
        inFlightColdRequests === 1 &&
        isServerLikelyCold() &&
        wakingDelayTimer === null
    ) {
        wakingDelayTimer = window.setTimeout(() => {
            wakingDelayTimer = null;
            if (inFlightColdRequests > 0 && isServerLikelyCold()) {
                notifyColdStartListeners(true);
            }
        }, 3500);
    }

    let ended = false;
    return () => {
        if (ended) return;
        ended = true;
        inFlightColdRequests = Math.max(0, inFlightColdRequests - 1);
        if (inFlightColdRequests === 0) {
            if (typeof window !== "undefined" && wakingDelayTimer !== null) {
                window.clearTimeout(wakingDelayTimer);
                wakingDelayTimer = null;
            }
            notifyColdStartListeners(false);
        }
    };
}

function getCacheStorageKey(): string {
    const userId = authStorage.getUser()?.id;
    return `${API_CACHE_STORAGE_PREFIX}${userId || "anon"}`;
}

function hydrateCacheFromStorage(): void {
    if (typeof window === "undefined") return;
    const storageKey = getCacheStorageKey();
    if (hydratedCacheKey === storageKey) return;
    responseCache.clear();
    hydratedCacheKey = storageKey;
    try {
        const raw = localStorage.getItem(storageKey) || sessionStorage.getItem(LEGACY_API_CACHE_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
        const now = Date.now();
        for (const [key, entry] of Object.entries(parsed)) {
            if (entry && typeof entry.expiresAt === "number" && now <= entry.expiresAt) {
                responseCache.set(key, {
                    ...entry,
                    stale: true, // Dữ liệu từ lần mở trước hiển thị tức thì và tự động làm mới ngầm
                });
            }
        }
    } catch { }
}

function persistCacheToStorage(): void {
    if (typeof window === "undefined") return;
    try {
        const now = Date.now();
        const entries = Array.from(responseCache.entries())
            .filter(([, entry]) => now <= entry.expiresAt)
            .slice(-30);
        localStorage.setItem(getCacheStorageKey(), JSON.stringify(Object.fromEntries(entries)));
    } catch { }
}

function getRequestCacheKey(url: string, options: RequestInit): string {
    const method = (options.method || "GET").toUpperCase();
    const body = method === "GET" || method === "HEAD" ? "" : (options.body ?? "");
    return `${method}:${url}:${body}`;
}

function getFreshCachedResponse<T>(cacheKey: string): T | undefined {
    hydrateCacheFromStorage();
    const cached = responseCache.get(cacheKey);
    if (!cached) return undefined;

    const now = Date.now();
    if (now > cached.expiresAt) {
        responseCache.delete(cacheKey);
        return undefined;
    }

    if (cached.stale || now > cached.freshUntil) {
        return undefined;
    }

    return cached.data as T;
}

export function getCachedApiData<T>(url: string): T | undefined {
    hydrateCacheFromStorage();
    const cacheKey = getRequestCacheKey(url, { method: "GET" });
    const cached = responseCache.get(cacheKey);
    if (!cached) return undefined;

    if (Date.now() > cached.expiresAt) {
        responseCache.delete(cacheKey);
        return undefined;
    }

    return cached.data as T;
}

function setCachedResponse<T>(cacheKey: string, data: T): void {
    const now = Date.now();
    responseCache.set(cacheKey, {
        data,
        freshUntil: now + API_CACHE_TTL_MS,
        expiresAt: now + API_STALE_MAX_AGE_MS,
        stale: false,
    });
    persistCacheToStorage();
}

export function markAllCacheStale(): void {
    hydrateCacheFromStorage();
    for (const entry of responseCache.values()) {
        entry.stale = true;
    }
}

export function invalidateAllCache(): void {
    responseCache.clear();
    hydratedCacheKey = null;
    if (typeof window !== "undefined") {
        try {
            sessionStorage.removeItem(LEGACY_API_CACHE_STORAGE_KEY);
            for (let i = localStorage.length - 1; i >= 0; i -= 1) {
                const key = localStorage.key(i);
                if (key && key.startsWith(API_CACHE_STORAGE_PREFIX)) {
                    localStorage.removeItem(key);
                }
            }
        } catch { }
    }
}

export function invalidateCacheByPrefix(prefix: string): void {
    hydrateCacheFromStorage();
    const normalizedPrefix = prefix.replace(/\/$/, "");
    let changed = false;
    for (const cacheKey of Array.from(responseCache.keys())) {
        if (cacheKey.includes(`GET:${normalizedPrefix}`) || cacheKey.includes(`GET:${API_BASE_URL}${normalizedPrefix}`) || cacheKey.includes(`${normalizedPrefix}?`)) {
            responseCache.delete(cacheKey);
            changed = true;
        }
    }
    if (changed) {
        persistCacheToStorage();
    }
}

export function warmupApiServer(force: boolean = false): void {
    if (typeof window === "undefined" || !API_BASE_URL) return;
    const now = Date.now();
    if (!force && now - lastWarmupAt < 4 * 60 * 1000) return;
    lastWarmupAt = now;
    try {
        void fetch(`${API_BASE_URL}/`, {
            method: "GET",
            mode: "no-cors",
            cache: "no-store",
        })
            .then(() => {
                markServerAlive();
            })
            .catch(() => { });
    } catch { }
}

export function startServerKeepAlive(): void {
    if (typeof window === "undefined" || !API_BASE_URL || keepAliveStarted) return;
    keepAliveStarted = true;

    const pingIfVisible = () => {
        if (document.visibilityState === "visible") {
            const idleFor = Date.now() - lastServerResponseAt;
            if (!hasServerResponded || idleFor >= 9 * 60 * 1000) {
                warmupApiServer(true);
            }
        }
    };

    window.setInterval(pingIfVisible, 9 * 60 * 1000);
    document.addEventListener("visibilitychange", pingIfVisible);
}

if (typeof window !== "undefined") {
    warmupApiServer();
}

async function fetchSingleAttempt<T>(
    requestUrl: string,
    options: RequestInit,
    headers: Record<string, string>
): Promise<{ response?: ApiResponse<T>; retryable: boolean }> {
    const timeoutMs = isServerLikelyCold() ? API_COLD_START_TIMEOUT_MS : API_TIMEOUT_MS;
    const endColdTracking = beginColdRequestTracking();
    const controller = new AbortController();
    const timeoutId = typeof window !== "undefined"
        ? window.setTimeout(() => controller.abort(), timeoutMs)
        : undefined;

    try {
        const response = await fetch(requestUrl, {
            ...options,
            headers,
            credentials: "include",
            signal: controller.signal,
        });

        markServerAlive();

        const rawText = await response.text();
        let json: Record<string, unknown> | unknown = {};
        if (rawText) {
            try {
                json = JSON.parse(rawText);
            } catch {
                json = {};
            }
        }

        if (!response.ok) {
            const errorObj = (json && typeof json === "object") ? (json as Record<string, unknown>) : {};
            const retryable = response.status === 502 || response.status === 503 || response.status === 504;
            const extractedMessage = extractApiErrorMessage(errorObj, response.status);
            return {
                retryable,
                response: {
                    success: false,
                    status: response.status,
                    error: extractedMessage,
                    message: extractedMessage,
                    details: (errorObj.details as null | undefined) ?? undefined,
                },
            };
        }

        if (json && typeof json === "object" && "success" in json && (json as { success?: unknown }).success === false) {
            const errorObj = json as Record<string, unknown>;
            const extractedMessage = extractApiErrorMessage(errorObj, response.status);
            return {
                retryable: false,
                response: {
                    ...(json as ApiResponse<T>),
                    success: false,
                    status: response.status,
                    error: extractedMessage,
                    message: extractedMessage,
                },
            };
        }

        const normalizedResponse: ApiResponse<T> = (json && typeof json === "object" && "success" in json && "data" in json)
            ? (json as ApiResponse<T>)
            : {
                success: true,
                data: json as T,
            };

        return {
            retryable: false,
            response: {
                ...normalizedResponse,
                status: response.status,
            },
        };
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            return {
                retryable: false,
                response: {
                    success: false,
                    error: `Yêu cầu API quá thời gian chờ (${Math.round(timeoutMs / 1000)}s). Máy chủ có thể đang khởi động lại, vui lòng thử lại.`,
                },
            };
        }

        return {
            retryable: true,
            response: {
                success: false,
                error: "lỗi kết nối máy chủ.",
            },
        };
    } finally {
        endColdTracking();
        if (typeof window !== "undefined" && timeoutId) {
            window.clearTimeout(timeoutId);
        }
    }
}

async function fetchWithAuth<T>(
    url: string,
    options: RequestInit = {},
    skipBranchHeader: boolean = false
): Promise<ApiResponse<T>> {
    const method = (options.method || "GET").toUpperCase();
    const cacheKey = getRequestCacheKey(url, options);

    if (method === "GET") {
        const freshCachedData = getFreshCachedResponse<T>(cacheKey);
        if (freshCachedData !== undefined) {
            return {
                success: true,
                data: freshCachedData,
            };
        }

        const existingRequest = pendingRequests.get(cacheKey);
        if (existingRequest) {
            return existingRequest as Promise<ApiResponse<T>>;
        }
    }

    const requestPromise = (async (): Promise<ApiResponse<T>> => {
        const token = authStorage.getToken();
        const currentUser = authStorage.getUser();
        const isFormDataBody = typeof FormData !== "undefined" && options.body instanceof FormData;
        const headers: Record<string, string> = {
            ...(options.body !== undefined && !isFormDataBody ? { "Content-Type": "application/json" } : {}),
            ...(options.headers as Record<string, string>),
        };
        if (token) {
            headers["Authorization"] = `Bearer ${token}`;
        }
        // ADMIN gửi thêm header x-branch-id cho các API nghiệp vụ (khi không phải auth/branches summary)
        if (
            !skipBranchHeader &&
            currentUser?.role === "ADMIN" &&
            !url.startsWith("/api/auth/") &&
            !url.startsWith("/api/branches") &&
            !headers["x-branch-id"]
        ) {
            const activeBranch = getActiveBranchId();
            if (activeBranch) {
                headers["x-branch-id"] = activeBranch;
            }
        }

        const requestUrl = url.startsWith("http") ? url : `${API_BASE_URL}${url}`;
        const maxAttempts = method === "GET" ? 2 : 1;
        let lastResult: ApiResponse<T> = { success: false, error: "lỗi kết nối máy chủ." };

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const { response, retryable } = await fetchSingleAttempt<T>(requestUrl, options, headers);
            if (response) {
                lastResult = response;
            }
            if (response?.success || !retryable || attempt === maxAttempts - 1) {
                break;
            }
            await new Promise((resolve) => setTimeout(resolve, 600));
        }

        if (method === "GET" && lastResult.success && lastResult.data !== undefined) {
            setCachedResponse(cacheKey, lastResult.data);
        }

        return lastResult;
    })();

    if (method === "GET") {
        pendingRequests.set(cacheKey, requestPromise as Promise<ApiResponse<unknown>>);
    }

    try {
        return await requestPromise;
    } finally {
        if (method === "GET") {
            pendingRequests.delete(cacheKey);
        }
    }
}
export function normalizeTopDishesPayload(raw: unknown): ReportTopDishesResponse {
    if (Array.isArray(raw)) {
        return { items: raw as BestSellingItem[], branch: null };
    }
    if (!raw || typeof raw !== "object") {
        return { items: [], branch: null };
    }
    const obj = raw as Record<string, unknown>;
    const candidateList =
        (Array.isArray(obj.items) && obj.items) ||
        (Array.isArray(obj.topDishes) && obj.topDishes) ||
        (Array.isArray(obj.bestSelling) && obj.bestSelling) ||
        (Array.isArray(obj.dishes) && obj.dishes) ||
        (Array.isArray(obj.data) && obj.data) ||
        [];
    const branch =
        obj.branch && typeof obj.branch === "object"
            ? (obj.branch as Pick<Branch, "id" | "code" | "name">)
            : null;
    return {
        items: candidateList as BestSellingItem[],
        branch,
    };
}

function toNumericArray(value: unknown): number[] {
    if (!Array.isArray(value)) return [];
    return value.map((v) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
    });
}

export function normalizeOverviewPayload(raw: unknown, fallbackPeriod?: string): ReportOverviewResponse {
    const empty: ReportOverviewResponse = {
        period: fallbackPeriod,
        labels: [],
        revenueSeries: [],
        expenseSeries: [],
        totalRevenue: 0,
        totalExpense: 0,
    };
    if (!raw || typeof raw !== "object") return empty;

    const obj = raw as Record<string, unknown>;
    const totals = (obj.totals && typeof obj.totals === "object"
        ? obj.totals
        : obj.summary && typeof obj.summary === "object"
            ? obj.summary
            : {}) as Record<string, unknown>;

    let labels: string[] = [];
    let revenueSeries: number[] = [];
    let expenseSeries: number[] = [];

    const pointList =
        (Array.isArray(obj.points) && obj.points) ||
        (Array.isArray(obj.items) && obj.items) ||
        (Array.isArray(obj.chart) && obj.chart) ||
        (Array.isArray(obj.timeline) && obj.timeline) ||
        (Array.isArray(obj.data) && obj.data) ||
        (Array.isArray(obj.breakdown) && obj.breakdown) ||
        null;

    if (pointList && pointList.length > 0 && typeof pointList[0] === "object" && pointList[0] !== null) {
        for (let idx = 0; idx < pointList.length; idx += 1) {
            const pt = pointList[idx] as Record<string, unknown>;
            const lbl = pt.label ?? pt.name ?? pt.period ?? pt.month ?? pt.date ?? `#${idx + 1}`;
            labels.push(String(lbl));
            revenueSeries.push(Number(pt.revenue ?? pt.totalRevenue ?? pt.income ?? pt.sales ?? 0) || 0);
            expenseSeries.push(Number(pt.expense ?? pt.totalExpense ?? pt.cost ?? pt.cogs ?? 0) || 0);
        }
    } else {
        const rawLabels = (Array.isArray(obj.labels) && obj.labels) || (Array.isArray(obj.categories) && obj.categories) || [];
        labels = rawLabels.map((l) => String(l));

        if (Array.isArray(obj.series)) {
            for (const s of obj.series) {
                if (!s || typeof s !== "object") continue;
                const sObj = s as Record<string, unknown>;
                const name = String(sObj.name ?? sObj.key ?? "").toLowerCase();
                const vals = toNumericArray(sObj.data);
                if (name.includes("chi") || name.includes("expense") || name.includes("cost")) {
                    expenseSeries = vals;
                } else {
                    revenueSeries = vals;
                }
            }
        } else {
            revenueSeries = toNumericArray(obj.revenue ?? obj.revenues ?? obj.revenueSeries);
            expenseSeries = toNumericArray(obj.expense ?? obj.expenses ?? obj.expenseSeries ?? obj.cost);
        }
    }

    const sumRev = revenueSeries.reduce((acc, v) => acc + v, 0);
    const sumExp = expenseSeries.reduce((acc, v) => acc + v, 0);

    return {
        period: typeof obj.period === "string" ? obj.period : fallbackPeriod,
        labels,
        revenueSeries,
        expenseSeries,
        totalRevenue: Number(totals.revenue ?? totals.totalRevenue ?? obj.totalRevenue ?? sumRev) || 0,
        totalExpense: Number(totals.expense ?? totals.totalExpense ?? obj.totalExpense ?? sumExp) || 0,
    };
}

const DEFAULT_MONTH_LABELS = [
    "Thg 1", "Thg 2", "Thg 3", "Thg 4", "Thg 5", "Thg 6",
    "Thg 7", "Thg 8", "Thg 9", "Thg 10", "Thg 11", "Thg 12",
];

export function normalizeMonthlySalesPayload(raw: unknown, fallbackYear: number): ReportMonthlySalesResponse {
    const empty: ReportMonthlySalesResponse = {
        year: fallbackYear,
        labels: DEFAULT_MONTH_LABELS,
        data: Array(12).fill(0),
        totalRevenue: 0,
    };
    if (!raw) return empty;

    if (Array.isArray(raw)) {
        const data = Array(12).fill(0);
        const labels = [...DEFAULT_MONTH_LABELS];
        for (let idx = 0; idx < raw.length; idx += 1) {
            const item = raw[idx];
            if (typeof item === "number") {
                if (idx < 12) data[idx] = Number.isFinite(item) ? item : 0;
            } else if (item && typeof item === "object") {
                const pt = item as Record<string, unknown>;
                const mNum = Number(pt.monthNumber ?? pt.month ?? idx + 1);
                const slot = Number.isFinite(mNum) && mNum >= 1 && mNum <= 12 ? mNum - 1 : idx;
                if (slot < 12) {
                    if (typeof pt.label === "string" && pt.label) labels[slot] = pt.label;
                    data[slot] = Number(pt.revenue ?? pt.totalRevenue ?? pt.sales ?? pt.total ?? pt.amount ?? 0) || 0;
                }
            }
        }
        return {
            year: fallbackYear,
            labels,
            data,
            totalRevenue: data.reduce((s, v) => s + v, 0),
        };
    }

    if (typeof raw !== "object") return empty;
    const obj = raw as Record<string, unknown>;
    const year = Number(obj.year) || fallbackYear;
    const arr =
        (Array.isArray(obj.months) && obj.months) ||
        (Array.isArray(obj.items) && obj.items) ||
        (Array.isArray(obj.monthlySales) && obj.monthlySales) ||
        (Array.isArray(obj.series) && obj.series) ||
        (Array.isArray(obj.data) && obj.data) ||
        null;

    if (arr) {
        const normalizedArr = normalizeMonthlySalesPayload(arr, year);
        const labels =
            Array.isArray(obj.labels) && obj.labels.length > 0
                ? obj.labels.map((l) => String(l))
                : normalizedArr.labels;
        return {
            year,
            labels,
            data: normalizedArr.data,
            totalRevenue: Number(obj.totalRevenue ?? obj.total ?? normalizedArr.totalRevenue) || 0,
        };
    }

    return empty;
}

export function normalizeReportDashboardPayload(
    rawInput: unknown,
    fallbackYear: number,
    fallbackPeriod: ReportOverviewPeriod = "year"
): ReportDashboardResponse {
    const raw = (rawInput && typeof rawInput === "object" ? rawInput : {}) as Record<string, unknown>;
    const rawTop = raw.topDishes ?? raw.bestSelling ?? raw.dishes;
    const rawOverview = raw.overview ?? raw.statistics ?? raw;
    const rawMonthly = raw.monthlySales ?? raw.monthly ?? raw.sales;
    const topParsed = normalizeTopDishesPayload(rawTop);
    const branchObj =
        raw.branch && typeof raw.branch === "object"
            ? (raw.branch as Pick<Branch, "id" | "code" | "name">)
            : topParsed.branch ?? null;
    return {
        branch: branchObj,
        overview: normalizeOverviewPayload(rawOverview, fallbackPeriod),
        topDishes: topParsed.items,
        monthlySales: normalizeMonthlySalesPayload(rawMonthly, fallbackYear),
    };
}

const SYSTEM_TARGET_KEYS: SystemReportTargetKey[] = [
    "REVENUE",
    "COGS",
    "GROSS_PROFIT",
    "PAYROLL",
    "CASHBOOK_EXPENSE",
    "NET_PROFIT",
];

const SYSTEM_ROW_KEY_ALIASES: Record<string, string> = {
    revenue: "REVENUE",
    doanhthu: "REVENUE",
    cogs: "COGS",
    cost: "COGS",
    giavon: "COGS",
    grossprofit: "GROSS_PROFIT",
    gross_profit: "GROSS_PROFIT",
    laigop: "GROSS_PROFIT",
    payroll: "PAYROLL",
    luongnhanvien: "PAYROLL",
    cashbookexpense: "CASHBOOK_EXPENSE",
    cashbook_expense: "CASHBOOK_EXPENSE",
    cashbook: "CASHBOOK_EXPENSE",
    misc: "CASHBOOK_EXPENSE",
    netprofit: "NET_PROFIT",
    net_profit: "NET_PROFIT",
    profit: "NET_PROFIT",
    loinhuan: "NET_PROFIT",
    inventory: "INVENTORY",
    tonkho: "INVENTORY",
};

const DEFAULT_SYSTEM_LABELS: Record<string, string> = {
    REVENUE: "Doanh thu",
    COGS: "Giá vốn",
    GROSS_PROFIT: "Lãi gộp",
    PAYROLL: "Lương nhân viên",
    CASHBOOK_EXPENSE: "Tổng chi phí sổ thu chi",
    NET_PROFIT: "Lợi nhuận",
    INVENTORY: "Tồn kho",
};

const EXPENSE_CHART_COLORS = [
    "#3b82f6",
    "#ef4444",
    "#f59e0b",
    "#22a35a",
    "#8b5cf6",
    "#ec4899",
    "#06b6d4",
    "#84cc16",
];

function canonicalizeSummaryKey(rawKey?: unknown, rawName?: unknown): string {
    const keyCandidate = typeof rawKey === "string" ? rawKey.trim() : "";
    if (keyCandidate) {
        const upper = keyCandidate.toUpperCase();
        if (upper in DEFAULT_SYSTEM_LABELS) return upper;
        const compact = keyCandidate.toLowerCase().replace(/[^a-z0-9_]/g, "");
        if (compact in SYSTEM_ROW_KEY_ALIASES) return SYSTEM_ROW_KEY_ALIASES[compact];
        return upper;
    }
    const nameCandidate = typeof rawName === "string" ? rawName.trim().toLowerCase() : "";
    if (nameCandidate.includes("doanh thu")) return "REVENUE";
    if (nameCandidate.includes("giá vốn")) return "COGS";
    if (nameCandidate.includes("lãi gộp")) return "GROSS_PROFIT";
    if (nameCandidate.includes("lương")) return "PAYROLL";
    if (nameCandidate.includes("thu chi")) return "CASHBOOK_EXPENSE";
    if (nameCandidate.includes("lợi nhuận")) return "NET_PROFIT";
    if (nameCandidate.includes("tồn kho")) return "INVENTORY";
    return nameCandidate || "CUSTOM";
}

function extractTargetsFromObject(rawTargets: unknown): SystemReportTargets {
    const result: SystemReportTargets = {};
    if (!rawTargets || typeof rawTargets !== "object") return result;

    if (Array.isArray(rawTargets)) {
        for (const item of rawTargets) {
            if (!item || typeof item !== "object") continue;
            const rec = item as Record<string, unknown>;
            const key = canonicalizeSummaryKey(rec.key ?? rec.code ?? rec.indicatorKey, rec.name);
            const val = Number(rec.target ?? rec.amount ?? rec.value);
            if (SYSTEM_TARGET_KEYS.includes(key as SystemReportTargetKey) && Number.isFinite(val) && val >= 0) {
                result[key as SystemReportTargetKey] = val;
            }
        }
        return result;
    }

    const obj = rawTargets as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
        const canonical = canonicalizeSummaryKey(k);
        const val = Number(v);
        if (SYSTEM_TARGET_KEYS.includes(canonical as SystemReportTargetKey) && Number.isFinite(val) && val >= 0) {
            result[canonical as SystemReportTargetKey] = val;
        }
    }
    return result;
}

export function normalizeIndicatorsPayload(rawInput: unknown, fallbackMonth: string = ""): ReportIndicatorsResponse {
    if (Array.isArray(rawInput)) {
        return {
            indicators: (rawInput as ReportIndicator[]).map((item) => ({
                ...item,
                month: item.month || fallbackMonth,
                actual: Number(item.actual) || 0,
                target: Number(item.target) || 0,
            })),
            targets: {},
        };
    }
    if (!rawInput || typeof rawInput !== "object") {
        return { indicators: [], targets: {} };
    }
    const obj = rawInput as Record<string, unknown>;
    const rawList =
        (Array.isArray(obj.indicators) && obj.indicators) ||
        (Array.isArray(obj.customIndicators) && obj.customIndicators) ||
        (Array.isArray(obj.items) && obj.items) ||
        (Array.isArray(obj.data) && obj.data) ||
        [];
    const indicators = (rawList as ReportIndicator[]).map((item) => ({
        ...item,
        month: item.month || fallbackMonth,
        actual: Number(item.actual) || 0,
        target: Number(item.target) || 0,
    }));
    const targets = extractTargetsFromObject(obj.targets ?? obj.systemTargets ?? obj.system);
    return { indicators, targets };
}

function parseFinancialRow(rawRow: Record<string, unknown>, idx: number): FinancialSummaryRow {
    const key = canonicalizeSummaryKey(rawRow.key ?? rawRow.code ?? rawRow.type, rawRow.name ?? rawRow.label);
    const isBuiltIn = key in DEFAULT_SYSTEM_LABELS && !rawRow.isCustom && rawRow.isSystem !== false;
    const isCustom = Boolean(rawRow.isCustom) || (!isBuiltIn && (Boolean(rawRow.id) || rawRow.isSystem === false));
    const actual = Number(rawRow.actual ?? rawRow.value ?? rawRow.amount ?? 0) || 0;
    const rawTarget = rawRow.target;
    const target =
        rawTarget !== undefined && rawTarget !== null && Number.isFinite(Number(rawTarget))
            ? Number(rawTarget)
            : null;
    const rawPct = rawRow.completionPercent ?? rawRow.completionRate ?? rawRow.progress ?? rawRow.percent;
    const completionPercent =
        rawPct !== undefined && rawPct !== null && Number.isFinite(Number(rawPct))
            ? Number(rawPct)
            : target && target > 0
                ? (actual / target) * 100
                : null;
    const rawDiff = rawRow.difference ?? rawRow.diff;
    const difference =
        rawDiff !== undefined && rawDiff !== null && Number.isFinite(Number(rawDiff))
            ? Number(rawDiff)
            : target !== null
                ? actual - target
                : null;

    return {
        id: typeof rawRow.id === "string" ? rawRow.id : undefined,
        key: isCustom && typeof rawRow.id === "string" ? rawRow.id : `${key || `ROW_${idx}`}`,
        name: String(rawRow.name ?? rawRow.label ?? DEFAULT_SYSTEM_LABELS[key] ?? `Chỉ tiêu ${idx + 1}`),
        kind: typeof rawRow.kind === "string" ? rawRow.kind : undefined,
        isSystem: !isCustom,
        isCustom,
        actual,
        target,
        completionPercent,
        difference,
    };
}

export function normalizeFinancialSummaryPayload(rawInput: unknown, fallbackMonth?: string): FinancialSummaryResponse {
    const empty: FinancialSummaryResponse = {
        month: fallbackMonth,
        rows: [],
        targets: {},
        customIndicators: [],
        expenseBreakdown: [],
    };
    if (!rawInput) return empty;

    if (Array.isArray(rawInput)) {
        const rows = rawInput
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
            .map((item, idx) => parseFinancialRow(item, idx));
        const targets: SystemReportTargets = {};
        for (const r of rows) {
            if (r.isSystem && r.target !== null && SYSTEM_TARGET_KEYS.includes(r.key as SystemReportTargetKey)) {
                targets[r.key as SystemReportTargetKey] = r.target;
            }
        }
        return {
            month: fallbackMonth,
            rows,
            targets,
            customIndicators: [],
            expenseBreakdown: buildExpenseBreakdownFromRows(rows),
        };
    }

    if (typeof rawInput !== "object") return empty;
    const obj = rawInput as Record<string, unknown>;
    const rawRowArray =
        (Array.isArray(obj.rows) && obj.rows) ||
        (Array.isArray(obj.items) && obj.items) ||
        (Array.isArray(obj.indicators) && obj.indicators) ||
        (Array.isArray(obj.summary) && obj.summary) ||
        (Array.isArray(obj.data) && obj.data) ||
        null;

    let rows: FinancialSummaryRow[] = [];
    if (rawRowArray) {
        rows = rawRowArray
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
            .map((item, idx) => parseFinancialRow(item, idx));
    } else {
        const systemKeyOrder: Array<[string, string[]]> = [
            ["REVENUE", ["revenue", "REVENUE"]],
            ["COGS", ["cogs", "COGS", "cost"]],
            ["GROSS_PROFIT", ["grossProfit", "GROSS_PROFIT"]],
            ["PAYROLL", ["payroll", "PAYROLL"]],
            ["CASHBOOK_EXPENSE", ["cashbookExpense", "CASHBOOK_EXPENSE", "cashbook"]],
            ["NET_PROFIT", ["netProfit", "NET_PROFIT", "profit"]],
            ["INVENTORY", ["inventory", "INVENTORY"]],
        ];
        for (const [sysKey, candidates] of systemKeyOrder) {
            const matchKey = candidates.find((c) => obj[c] !== undefined);
            if (!matchKey) continue;
            const rawVal = obj[matchKey];
            if (rawVal && typeof rawVal === "object") {
                rows.push(parseFinancialRow({ key: sysKey, name: DEFAULT_SYSTEM_LABELS[sysKey], ...(rawVal as Record<string, unknown>) }, rows.length));
            } else if (typeof rawVal === "number") {
                rows.push(parseFinancialRow({ key: sysKey, name: DEFAULT_SYSTEM_LABELS[sysKey], actual: rawVal }, rows.length));
            }
        }
    }

    const parsedTargets = extractTargetsFromObject(obj.targets ?? obj.systemTargets);
    for (const r of rows) {
        if (r.isSystem && r.target !== null && SYSTEM_TARGET_KEYS.includes(r.key as SystemReportTargetKey)) {
            if (parsedTargets[r.key as SystemReportTargetKey] === undefined) {
                parsedTargets[r.key as SystemReportTargetKey] = r.target;
            }
        }
    }

    const customIndicators: ReportIndicator[] = Array.isArray(obj.customIndicators)
        ? (obj.customIndicators as ReportIndicator[])
        : rows
            .filter((r) => r.isCustom)
            .map((r) => ({
                id: r.id || r.key,
                key: r.key,
                name: r.name,
                kind: r.kind || "EXPENSE",
                month: typeof obj.month === "string" ? obj.month : (fallbackMonth || ""),
                actual: r.actual,
                target: r.target ?? 0,
                completionPercent: r.completionPercent,
                difference: r.difference,
            }));

    const expenseBreakdown = Array.isArray(obj.expenseBreakdown)
        ? (obj.expenseBreakdown as Array<Record<string, unknown>>).map((item, idx) => ({
            label: String(item.label ?? item.name ?? `Chi phí ${idx + 1}`),
            value: Number(item.value ?? item.amount ?? item.actual ?? 0) || 0,
            color: typeof item.color === "string" ? item.color : EXPENSE_CHART_COLORS[idx % EXPENSE_CHART_COLORS.length],
        }))
        : buildExpenseBreakdownFromRows(rows);

    return {
        month: typeof obj.month === "string" ? obj.month : fallbackMonth,
        from: typeof obj.from === "string" ? obj.from : undefined,
        to: typeof obj.to === "string" ? obj.to : undefined,
        rows,
        targets: parsedTargets,
        customIndicators,
        expenseBreakdown,
    };
}

function buildExpenseBreakdownFromRows(rows: FinancialSummaryRow[]): { label: string; value: number; color: string }[] {
    const result: { label: string; value: number; color: string }[] = [];
    const cogs = rows.find((r) => r.key === "COGS");
    if (cogs) result.push({ label: cogs.name || "Giá vốn", value: Math.max(0, cogs.actual), color: EXPENSE_CHART_COLORS[0] });

    const payroll = rows.find((r) => r.key === "PAYROLL");
    if (payroll) result.push({ label: payroll.name || "Lương nhân viên", value: Math.max(0, payroll.actual), color: EXPENSE_CHART_COLORS[1] });

    const cashbook = rows.find((r) => r.key === "CASHBOOK_EXPENSE");
    if (cashbook) result.push({ label: cashbook.name || "Tổng chi phí sổ thu chi", value: Math.max(0, cashbook.actual), color: EXPENSE_CHART_COLORS[2] });

    let colorIdx = 3;
    for (const row of rows) {
        if (row.isCustom && row.kind !== "INCOME" && row.actual > 0) {
            result.push({
                label: row.name,
                value: row.actual,
                color: EXPENSE_CHART_COLORS[colorIdx % EXPENSE_CHART_COLORS.length],
            });
            colorIdx += 1;
        }
    }
    return result;
}

function toFiniteNumber(value: unknown): number | undefined {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) return parsed;
    }
    return undefined;
}

function hasSummaryMetrics(record: Record<string, unknown>): boolean {
    const keys = [
        "revenue",
        "totalRevenue",
        "todayRevenue",
        "monthRevenue",
        "orders",
        "orderCount",
        "totalOrders",
        "inventory",
        "inventoryCount",
        "inventoryValue",
        "totalInventoryValue",
        "cashbook",
        "menuCount",
        "totalMenuCount",
        "employeeCount",
        "totalEmployees",
    ];
    return keys.some((key) => record[key] !== undefined && record[key] !== null);
}

export function normalizeBranchSummaryItem(raw: unknown): BranchSummaryMetrics {
    if (!raw || typeof raw !== "object") return {};
    const obj = raw as Record<string, unknown>;
    const nestedSummary =
        obj.summary && typeof obj.summary === "object" && !Array.isArray(obj.summary)
            ? (obj.summary as Record<string, unknown>)
            : null;
    const nestedBranch =
        obj.branch && typeof obj.branch === "object" && !Array.isArray(obj.branch)
            ? (obj.branch as Record<string, unknown>)
            : null;

    const merged: Record<string, unknown> = {
        ...(nestedSummary ?? {}),
        ...obj,
    };

    const revenue = toFiniteNumber(merged.revenue);
    const totalRevenue = toFiniteNumber(merged.totalRevenue);
    const todayRevenue = toFiniteNumber(merged.todayRevenue);
    const monthRevenue = toFiniteNumber(merged.monthRevenue);
    const orderCount = toFiniteNumber(merged.orderCount);
    const totalOrders = toFiniteNumber(merged.totalOrders);
    const inventoryCount = toFiniteNumber(merged.inventoryCount);
    const inventoryValue = toFiniteNumber(merged.inventoryValue);
    const totalInventoryValue = toFiniteNumber(merged.totalInventoryValue);
    const menuCount = toFiniteNumber(merged.menuCount);
    const totalMenuCount = toFiniteNumber(merged.totalMenuCount);
    const employeeCount = toFiniteNumber(merged.employeeCount);
    const totalEmployees = toFiniteNumber(merged.totalEmployees);
    const tableCount = toFiniteNumber(merged.tableCount ?? nestedBranch?.tableCount);

    return {
        ...(merged as BranchSummaryMetrics),
        branchId:
            (typeof merged.branchId === "string" && merged.branchId) ||
            (typeof nestedBranch?.id === "string" ? nestedBranch.id : undefined),
        id:
            (typeof merged.id === "string" && merged.id) ||
            (typeof nestedBranch?.id === "string" ? nestedBranch.id : undefined),
        code:
            (typeof merged.code === "string" && merged.code) ||
            (typeof nestedBranch?.code === "string" ? nestedBranch.code : undefined),
        name:
            (typeof merged.name === "string" && merged.name) ||
            (typeof nestedBranch?.name === "string" ? nestedBranch.name : undefined),
        status: (merged.status ?? nestedBranch?.status) as BranchSummaryMetrics["status"],
        isHeadquarters:
            typeof merged.isHeadquarters === "boolean"
                ? merged.isHeadquarters
                : typeof nestedBranch?.isHeadquarters === "boolean"
                    ? nestedBranch.isHeadquarters
                    : undefined,
        ...(tableCount !== undefined ? { tableCount } : {}),
        ...(revenue !== undefined ? { revenue } : {}),
        ...(totalRevenue !== undefined ? { totalRevenue } : {}),
        ...(todayRevenue !== undefined ? { todayRevenue } : {}),
        ...(monthRevenue !== undefined ? { monthRevenue } : {}),
        ...(orderCount !== undefined ? { orderCount } : {}),
        ...(totalOrders !== undefined ? { totalOrders } : {}),
        ...(inventoryCount !== undefined ? { inventoryCount } : {}),
        ...(inventoryValue !== undefined ? { inventoryValue } : {}),
        ...(totalInventoryValue !== undefined ? { totalInventoryValue } : {}),
        ...(menuCount !== undefined ? { menuCount } : {}),
        ...(totalMenuCount !== undefined ? { totalMenuCount } : {}),
        ...(employeeCount !== undefined ? { employeeCount } : {}),
        ...(totalEmployees !== undefined ? { totalEmployees } : {}),
    };
}

export function normalizeBranchesSummaryPayload(
    raw: unknown,
    from?: string,
    to?: string
): BranchesSummaryOverview {
    if (Array.isArray(raw)) {
        return {
            branches: raw.map(normalizeBranchSummaryItem),
            totals: null,
            from,
            to,
        };
    }

    if (!raw || typeof raw !== "object") {
        return { branches: [], totals: null, from, to };
    }

    const obj = raw as Record<string, unknown>;
    const rawList =
        (Array.isArray(obj.branches) && obj.branches) ||
        (Array.isArray(obj.items) && obj.items) ||
        (Array.isArray(obj.data) && obj.data) ||
        (Array.isArray(obj.summary) && obj.summary) ||
        [];

    const branches = rawList.map(normalizeBranchSummaryItem);

    const rootTotalsCandidate =
        obj.totals && typeof obj.totals === "object" && !Array.isArray(obj.totals)
            ? (obj.totals as Record<string, unknown>)
            : obj.summary && typeof obj.summary === "object" && !Array.isArray(obj.summary)
                ? (obj.summary as Record<string, unknown>)
                : null;

    const mergedRoot: Record<string, unknown> = {
        ...(rootTotalsCandidate ?? {}),
        ...obj,
    };

    const totals = hasSummaryMetrics(mergedRoot) ? normalizeBranchSummaryItem(mergedRoot) : null;

    return {
        branches,
        totals,
        from: typeof obj.from === "string" ? obj.from : from,
        to: typeof obj.to === "string" ? obj.to : to,
    };
}

export const apiClient = {
    clearCache: invalidateAllCache,
    markCacheStale: markAllCacheStale,
    invalidateCache: invalidateCacheByPrefix,
    getCached: getCachedApiData,
    auth: {
        async login(username: string, password: string, remember: boolean = true, branchId?: string): Promise<{
            success: boolean;
            data?: { user: User; token: string };
            error?: string;
        }> {
            const res = await fetchWithAuth<{
                user?: Partial<User> & {
                    username?: string;
                    active?: boolean;
                    email?: string;
                    status?: User["status"];
                };
                token?: string;
                accessToken?: string;
                branchId?: string;
                branch?: Branch | null;
            }>(API_ENDPOINTS.AUTH.LOGIN, {
                method: "POST",
                body: JSON.stringify({
                    username,
                    password,
                    ...(branchId ? { branchId } : {}),
                }),
            });

            const payload = (res.data ?? (res as {
                accessToken?: string;
                token?: string;
                branchId?: string;
                branch?: Branch | null;
                user?: Partial<User> & {
                    username?: string;
                    active?: boolean;
                    email?: string;
                    status?: User["status"];
                };
            })) as {
                user?: Partial<User> & {
                    username?: string;
                    active?: boolean;
                    email?: string;
                    status?: User["status"];
                };
                token?: string;
                accessToken?: string;
                branchId?: string;
                branch?: Branch | null;
            } | undefined;

            const token = payload?.accessToken ?? payload?.token;
            const backendUser = payload?.user;

            if (backendUser && token) {
                const resolvedBranch = backendUser.branch ?? payload?.branch ?? null;
                const resolvedBranchId = backendUser.branchId ?? payload?.branchId ?? resolvedBranch?.id ?? null;
                const resolvedBranchName = backendUser.branchName ?? resolvedBranch?.name ?? null;
                const user: User = {
                    id: backendUser.id || "",
                    name: backendUser.name || backendUser.username || "User",
                    email: backendUser.email || backendUser.username || `${backendUser.name || "user"}@local`,
                    role: backendUser.role || "STAFF",
                    status: backendUser.status || (backendUser.active === false ? "INACTIVE" : "ACTIVE"),
                    phone: backendUser.phone,
                    branchId: resolvedBranchId,
                    branchName: resolvedBranchName,
                    branch: resolvedBranch,
                    createdAt: backendUser.createdAt || new Date().toISOString(),
                };

                invalidateAllCache();
                authStorage.setToken(token, remember);
                authStorage.setUser(user, remember);
                if (typeof window !== "undefined" && resolvedBranchId) {
                    localStorage.setItem(SELECTED_BRANCH_KEY, resolvedBranchId);
                }

                return {
                    success: true,
                    data: { user, token },
                };
            }
            return {
                success: false,
                error: res.error || "Đăng nhập không thành công.",
            };
        },
        async me(): Promise<ApiResponse<{
            user: User;
            branchId: string | null;
            branch: User["branch"];
        }>> {
            const res = await fetchWithAuth<{
                user?: Partial<User> & { username?: string; active?: boolean };
                branchId?: string | null;
                branch?: Branch | null;
            }>(API_ENDPOINTS.AUTH.ME);
            if (!res.success || !res.data) {
                return {
                    ...res,
                    data: undefined,
                };
            }
            const raw = res.data;
            const currentStored = authStorage.getUser();
            const backendUser = raw.user ?? (raw as unknown as Partial<User> & { username?: string; active?: boolean });
            const resolvedBranch = raw.branch ?? backendUser.branch ?? currentStored?.branch ?? null;
            const resolvedBranchId = raw.branchId ?? backendUser.branchId ?? resolvedBranch?.id ?? currentStored?.branchId ?? null;
            const resolvedBranchName = resolvedBranch?.name ?? backendUser.branchName ?? currentStored?.branchName ?? null;
            const mergedUser: User = {
                id: backendUser.id || currentStored?.id || "",
                name: backendUser.name || backendUser.username || currentStored?.name || "User",
                email: backendUser.email || currentStored?.email || "",
                role: backendUser.role || currentStored?.role || "STAFF",
                status: backendUser.status || currentStored?.status || "ACTIVE",
                phone: backendUser.phone ?? currentStored?.phone,
                branchId: resolvedBranchId,
                branchName: resolvedBranchName,
                branch: resolvedBranch,
                createdAt: backendUser.createdAt || currentStored?.createdAt || new Date().toISOString(),
            };
            const remember = typeof window !== "undefined" && !!localStorage.getItem(TOKEN_KEY);
            authStorage.setUser(mergedUser, remember);
            return {
                success: true,
                data: {
                    user: mergedUser,
                    branchId: resolvedBranchId,
                    branch: resolvedBranch,
                },
            };
        },
        async switchBranch(branchId: string) {
            const response = await fetchWithAuth<{
                branchId?: string;
                branch?: Branch;
                user?: Partial<User>;
            }>(API_ENDPOINTS.AUTH.SWITCH_BRANCH, {
                method: "POST",
                body: JSON.stringify({ branchId }),
            });
            if (response.success) {
                invalidateAllCache();
            }
            return response;
        },
        async logout() {
            authStorage.clear();
            return fetchWithAuth(API_ENDPOINTS.AUTH.LOGOUT, { method: "POST" });
        },
        async getUsers(branchId?: string) {
            if (branchId === "ALL") {
                return fetchWithAuth<User[]>(API_ENDPOINTS.AUTH.USERS, {}, true);
            }
            return fetchWithAuth<User[]>(withBranchQuery(API_ENDPOINTS.AUTH.USERS, branchId));
        },
        async register(data: {
            username?: string;
            displayName?: string;
            name?: string;
            email?: string;
            password: string;
            role: Role;
            phone?: string;
            branchId?: string;
        }) {
            const payload = {
                username: data.username || data.email || data.name || "",
                displayName: data.displayName || data.name || "",
                name: data.name || data.displayName || data.username || "",
                email: data.email || "",
                password: data.password,
                role: data.role,
                phone: data.phone,
                ...(data.branchId ? { branchId: data.branchId } : {}),
            };

            const response = await fetchWithAuth<User>(API_ENDPOINTS.AUTH.REGISTER, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.AUTH.USERS);
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.LIST);
            }
            return response;
        },
        async updateUser(id: string, data: Partial<{ name: string; role: Role; phone: string; password: string; status: "ACTIVE" | "INACTIVE"; branchId: string | null }>) {
            const response = await fetchWithAuth<User>(API_ENDPOINTS.AUTH.USER_BY_ID(id), {
                method: "PATCH",
                body: JSON.stringify(data),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.AUTH.USERS);
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.LIST);
            }
            return response;
        },
        async deleteUser(id: string) {
            const response = await fetchWithAuth<User>(API_ENDPOINTS.AUTH.USER_BY_ID(id), {
                method: "DELETE",
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.AUTH.USERS);
            }
            return response;
        },
    },
    inventory: {
        async getInventory(branchId?: string) {
            return fetchWithAuth<InventoryItem[]>(withBranchQuery(API_ENDPOINTS.INVENTORY.LIST, branchId));
        },
        async getSummary(branchId?: string) {
            return fetchWithAuth<{ itemCount?: number; totalValue?: number; lowStockCount?: number; outOfStockCount?: number }>(
                withBranchQuery(API_ENDPOINTS.INVENTORY.SUMMARY, branchId)
            );
        },
        async getTransactions(filters: {
            from?: string;
            to?: string;
            inventoryItemId?: string;
            type?: "IN" | "OUT" | "ADJUSTMENT";
            branchId?: string;
        } = {}) {
            const params = new URLSearchParams();
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            if (filters.inventoryItemId) params.append("inventoryItemId", filters.inventoryItemId);
            if (filters.type) params.append("type", filters.type);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return fetchWithAuth<InventoryTransactionsResponse>(
                `${API_ENDPOINTS.INVENTORY.TRANSACTIONS}${query ? `?${query}` : ""}`
            );
        },
        async getTransactionSummary(filters: {
            from?: string;
            to?: string;
            inventoryItemId?: string;
            branchId?: string;
        } = {}) {
            const params = new URLSearchParams();
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            if (filters.inventoryItemId) params.append("inventoryItemId", filters.inventoryItemId);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return fetchWithAuth<InventoryTransactionSummaryResponse>(
                `${API_ENDPOINTS.INVENTORY.TRANSACTION_SUMMARY}${query ? `?${query}` : ""}`
            );
        },
        async createInventoryItem(data: CreateInventoryItemInput) {
            const payload = withBranchBody(data as CreateInventoryItemInput & Record<string, unknown>);
            const response = await fetchWithAuth<InventoryItem>(API_ENDPOINTS.INVENTORY.CREATE, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.TRANSACTIONS);
            }
            return response;
        },
        async updateInventoryItem(id: string, data: UpdateInventoryItemInput) {
            let response = await fetchWithAuth<InventoryItem>(API_ENDPOINTS.INVENTORY.ITEM_BY_ID(id), {
                method: "PATCH",
                body: JSON.stringify(data),
            });
            if (!response.success && response.error?.includes("405")) {
                response = await fetchWithAuth<InventoryItem>(API_ENDPOINTS.INVENTORY.ITEM_BY_ID(id), {
                    method: "PUT",
                    body: JSON.stringify(data),
                });
            }
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.TRANSACTIONS);
            }
            return response;
        },
        async deleteInventoryItem(id: string) {
            const response = await fetchWithAuth<InventoryItem>(API_ENDPOINTS.INVENTORY.ITEM_BY_ID(id), {
                method: "DELETE",
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.TRANSACTIONS);
            }
            return response;
        },
        async stockIn(id: string, data: CreateInventoryStockInInput) {
            const payload = withBranchBody(data as CreateInventoryStockInInput & Record<string, unknown>);
            const response = await fetchWithAuth<InventoryItem>(API_ENDPOINTS.INVENTORY.STOCK_IN(id), {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.TRANSACTIONS);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.SUMMARY);
            }
            return response;
        },
        async stockOut(id: string, data: CreateInventoryStockOutInput) {
            const payload = withBranchBody(data as CreateInventoryStockOutInput & Record<string, unknown>);
            const response = await fetchWithAuth<InventoryItem>(API_ENDPOINTS.INVENTORY.STOCK_OUT(id), {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.TRANSACTIONS);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.SUMMARY);
            }
            return response;
        },
        async aiParse(options: { file?: File; text?: string; geminiApiKey?: string; branchId?: string }) {
            const formData = new FormData();
            if (options.file) formData.append("file", options.file);
            if (options.text) formData.append("text", options.text);
            if (options.geminiApiKey) formData.append("geminiApiKey", options.geminiApiKey);
            return fetchWithAuth<AiParseInventoryResult>(
                withBranchQuery(API_ENDPOINTS.INVENTORY.AI_PARSE, options.branchId),
                {
                    method: "POST",
                    body: formData,
                }
            );
        },
        async batchTransactions(data: BatchInventoryMovementInput, branchId?: string): Promise<ApiResponse<BatchInventoryMovementResponse>> {
            const response = await fetchWithAuth<BatchInventoryMovementResponse>(
                withBranchQuery(API_ENDPOINTS.INVENTORY.BATCH_TRANSACTIONS, branchId),
                {
                    method: "POST",
                    body: JSON.stringify({
                        ...(data.referenceId ? { referenceId: data.referenceId } : {}),
                        ...(data.note ? { note: data.note } : {}),
                        items: data.items,
                    }),
                }
            );

            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.TRANSACTIONS);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.SUMMARY);
                return response;
            }

            // Fallback when remote server hasn't deployed /batch-transactions yet (404)
            if (response.status === 404) {
                const invRes = await apiClient.inventory.getInventory(branchId);
                const knownByKey = new Map<string, InventoryItem>();
                for (const item of invRes.data ?? []) {
                    knownByKey.set(removeDiacritics(item.name), item);
                }

                let createdItemsCount = 0;
                const resolved: Array<{
                    inventoryItemId: string;
                    type: "IN" | "OUT";
                    quantity: number;
                    inputUnit?: string;
                    unitCost?: number;
                    totalCost?: number;
                    referenceId?: string;
                    note?: string;
                }> = [];

                for (const entry of data.items) {
                    let targetId = entry.inventoryItemId?.trim() || "";
                    if (!targetId && entry.createIfMissing) {
                        const key = removeDiacritics(entry.createIfMissing.name);
                        const found = knownByKey.get(key);
                        if (found) {
                            targetId = found.id;
                        } else {
                            const created = await apiClient.inventory.createInventoryItem({
                                ...(branchId ? { branchId } : {}),
                                name: entry.createIfMissing.name.trim(),
                                unit: entry.createIfMissing.unit.trim() || "kg",
                                purchaseUnit: entry.createIfMissing.unit.trim() || "kg",
                                conversionRate: 1,
                                quantity: 0,
                                minQuantity: entry.createIfMissing.minQuantity ?? 0,
                                costPrice: entry.createIfMissing.costPrice ?? 0,
                            });
                            if (!created.success || !created.data) {
                                return {
                                    success: false,
                                    error: created.error || `Không thể tạo nguyên liệu "${entry.createIfMissing.name}".`,
                                };
                            }
                            knownByKey.set(key, created.data);
                            targetId = created.data.id;
                            createdItemsCount += 1;
                        }
                    }

                    if (!targetId) {
                        return {
                            success: false,
                            error: "Thiếu nguyên liệu cho dòng giao dịch.",
                        };
                    }

                    resolved.push({
                        inventoryItemId: targetId,
                        type: entry.type,
                        quantity: entry.quantity,
                        inputUnit: entry.inputUnit,
                        unitCost: entry.unitCost,
                        totalCost: entry.totalCost,
                        referenceId: entry.referenceId || data.referenceId,
                        note: entry.note || data.note,
                    });
                }

                const ordered = [
                    ...resolved.filter((item) => item.type === "IN"),
                    ...resolved.filter((item) => item.type === "OUT"),
                ];

                let processedCount = 0;
                for (const op of ordered) {
                    const stepRes = op.type === "IN"
                        ? await apiClient.inventory.stockIn(op.inventoryItemId, {
                            ...(branchId ? { branchId } : {}),
                            quantity: op.quantity,
                            ...(op.inputUnit ? { inputUnit: op.inputUnit } : {}),
                            ...(op.unitCost !== undefined ? { unitCost: op.unitCost } : {}),
                            ...(op.totalCost !== undefined ? { totalCost: op.totalCost } : {}),
                            ...(op.referenceId ? { referenceId: op.referenceId } : {}),
                            ...(op.note ? { note: op.note } : {}),
                        })
                        : await apiClient.inventory.stockOut(op.inventoryItemId, {
                            ...(branchId ? { branchId } : {}),
                            quantity: op.quantity,
                            ...(op.inputUnit ? { inputUnit: op.inputUnit } : {}),
                            ...(op.referenceId ? { referenceId: op.referenceId } : {}),
                            ...(op.note ? { note: op.note } : {}),
                        });

                    if (!stepRes.success) {
                        return {
                            success: false,
                            error: stepRes.error || `Đã xử lý ${processedCount}/${ordered.length} dòng trước khi gặp lỗi.`,
                        };
                    }
                    processedCount += 1;
                }

                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.TRANSACTIONS);
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.SUMMARY);
                return {
                    success: true,
                    data: {
                        branchId,
                        processedCount,
                        createdItemsCount,
                    },
                };
            }

            return response;
        },
    },
    menu: {
        async getMenu(active?: boolean, branchId?: string) {
            const base = active === undefined ? API_ENDPOINTS.MENU.LIST : `${API_ENDPOINTS.MENU.LIST}?active=${active}`;
            return fetchWithAuth<MenuItem[]>(withBranchQuery(base, branchId));
        },
        async getMenuItem(id: string) {
            return fetchWithAuth<MenuItem>(API_ENDPOINTS.MENU.ITEM_BY_ID(id));
        },
        async createMenuItem(data: Partial<MenuItem>) {
            const payload = withBranchBody(data as Record<string, unknown>);
            const response = await fetchWithAuth<MenuItem>(API_ENDPOINTS.MENU.CREATE, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.MENU.LIST);
            }
            return response;
        },
        async updateMenuItem(id: string, data: Partial<MenuItem>) {
            const response = await fetchWithAuth<MenuItem>(API_ENDPOINTS.MENU.UPDATE(id), {
                method: "PATCH",
                body: JSON.stringify(data),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.MENU.LIST);
            }
            return response;
        },
        async deleteMenuItem(id: string) {
            const response = await fetchWithAuth<MenuItem>(API_ENDPOINTS.MENU.DELETE(id), {
                method: "DELETE",
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.MENU.LIST);
            }
            return response;
        },
    },
    calendar: {
        async getCalendar(from?: string, to?: string, branchId?: string) {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return fetchWithAuth<CalendarEvent[]>(`${API_ENDPOINTS.CALENDAR.LIST}${query ? `?${query}` : ""}`);
        },
        async createCalendarEvent(data: Partial<CalendarEvent> & { title: string; start: string; calendar?: string }) {
            const payload = withBranchBody(data as Record<string, unknown>);
            const response = await fetchWithAuth<CalendarEvent>(API_ENDPOINTS.CALENDAR.CREATE, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.CALENDAR.LIST);
            }
            return response;
        },
        async updateCalendarEvent(id: string, data: Partial<CalendarEvent> & { title?: string; start?: string; calendar?: string }) {
            const response = await fetchWithAuth<CalendarEvent>(API_ENDPOINTS.CALENDAR.ITEM_BY_ID(id), {
                method: "PATCH",
                body: JSON.stringify(data),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.CALENDAR.LIST);
            }
            return response;
        },
        async deleteCalendarEvent(id: string) {
            const response = await fetchWithAuth<CalendarEvent>(API_ENDPOINTS.CALENDAR.ITEM_BY_ID(id), {
                method: "DELETE",
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.CALENDAR.LIST);
            }
            return response;
        },
    },
    employees: {
        async getEmployees(branchId?: string) {
            return fetchWithAuth<Employee[]>(withBranchQuery(API_ENDPOINTS.EMPLOYEES.LIST, branchId));
        },
        async getEmployee(id: string) {
            return fetchWithAuth<Employee>(API_ENDPOINTS.EMPLOYEES.ITEM_BY_ID(id));
        },
        async createEmployee(data: Partial<Employee> & { fullName: string }) {
            const payload = withBranchBody(data as Record<string, unknown>);
            const response = await fetchWithAuth<Employee>(API_ENDPOINTS.EMPLOYEES.CREATE, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.EMPLOYEES.LIST);
            }
            return response;
        },
        async updateEmployee(id: string, data: Partial<Employee>) {
            const response = await fetchWithAuth<Employee>(API_ENDPOINTS.EMPLOYEES.ITEM_BY_ID(id), {
                method: "PATCH",
                body: JSON.stringify(data),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.EMPLOYEES.LIST);
            }
            return response;
        },
        async deleteEmployee(id: string) {
            const response = await fetchWithAuth<Employee>(API_ENDPOINTS.EMPLOYEES.ITEM_BY_ID(id), {
                method: "DELETE",
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.EMPLOYEES.LIST);
            }
            return response;
        },
        async getAttendance(employeeId?: string, from?: string, to?: string) {
            const params = new URLSearchParams();
            if (employeeId) params.append("employeeId", employeeId);
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const query = params.toString();
            return fetchWithAuth<EmployeeAttendance[]>(`${API_ENDPOINTS.EMPLOYEES.ATTENDANCE.LIST}${query ? `?${query}` : ""}`);
        },
        async createAttendance(data: Partial<EmployeeAttendance> & { employeeId: string; workDate: string; status: AttendanceStatus }) {
            return fetchWithAuth<EmployeeAttendance>(API_ENDPOINTS.EMPLOYEES.ATTENDANCE.CREATE, {
                method: "POST",
                body: JSON.stringify(data),
            });
        },
    },
    attendance: {
        async getAttendance(
            filtersOrEmployeeId?:
                | string
                | {
                    employeeId?: string;
                    month?: string;
                    from?: string;
                    to?: string;
                    approvalStatus?: AttendanceApprovalStatus;
                    branchId?: string;
                },
            legacyBranchId?: string
        ) {
            const filters =
                typeof filtersOrEmployeeId === "string" || filtersOrEmployeeId === undefined
                    ? { employeeId: filtersOrEmployeeId, branchId: legacyBranchId }
                    : filtersOrEmployeeId;
            const params = new URLSearchParams();
            if (filters.employeeId) params.append("employeeId", filters.employeeId);
            if (filters.month) params.append("month", filters.month);
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            if (filters.approvalStatus) params.append("approvalStatus", filters.approvalStatus);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            const response = await fetchWithAuth<
                EmployeeAttendance[] | { records?: EmployeeAttendance[]; items?: EmployeeAttendance[]; attendance?: EmployeeAttendance[] }
            >(`${API_ENDPOINTS.ATTENDANCE.LIST}${query ? `?${query}` : ""}`);
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const raw = response.data;
            const list = Array.isArray(raw)
                ? raw
                : Array.isArray(raw?.records)
                    ? raw.records
                    : Array.isArray(raw?.items)
                        ? raw.items
                        : Array.isArray(raw?.attendance)
                            ? raw.attendance
                            : [];
            return {
                ...response,
                data: list,
            };
        },
        async getSummary(filters: {
            month?: string;
            from?: string;
            to?: string;
            employeeId?: string;
            branchId?: string;
        } = {}) {
            const params = new URLSearchParams();
            if (filters.month) params.append("month", filters.month);
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            if (filters.employeeId) params.append("employeeId", filters.employeeId);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            const response = await fetchWithAuth<AttendanceSummary | { summary?: AttendanceSummary }>(
                `${API_ENDPOINTS.ATTENDANCE.SUMMARY}${query ? `?${query}` : ""}`
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const summary = ("summary" in response.data && response.data.summary)
                ? response.data.summary
                : (response.data as AttendanceSummary);
            return {
                ...response,
                data: summary,
            };
        },
        async checkIn(data: Partial<EmployeeAttendance> & { employeeId?: string; checkIn?: string; note?: string }) {
            const response = await fetchWithAuth<EmployeeAttendance | { attendance?: EmployeeAttendance }>(
                API_ENDPOINTS.ATTENDANCE.CHECK_IN,
                {
                    method: "POST",
                    body: JSON.stringify(data),
                }
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.SUMMARY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const record = ("attendance" in response.data && response.data.attendance)
                ? response.data.attendance
                : (response.data as EmployeeAttendance);
            return { ...response, data: record };
        },
        async checkOut(data: Partial<EmployeeAttendance> & { employeeId?: string; checkOut?: string; note?: string }) {
            const response = await fetchWithAuth<EmployeeAttendance | { attendance?: EmployeeAttendance }>(
                API_ENDPOINTS.ATTENDANCE.CHECK_OUT,
                {
                    method: "POST",
                    body: JSON.stringify(data),
                }
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.SUMMARY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const record = ("attendance" in response.data && response.data.attendance)
                ? response.data.attendance
                : (response.data as EmployeeAttendance);
            return { ...response, data: record };
        },
        async updateAttendance(id: string, data: UpdateAttendanceInput) {
            const response = await fetchWithAuth<EmployeeAttendance | { attendance?: EmployeeAttendance }>(
                API_ENDPOINTS.ATTENDANCE.ITEM_BY_ID(id),
                {
                    method: "PATCH",
                    body: JSON.stringify(data),
                }
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.SUMMARY);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.MY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const record = ("attendance" in response.data && response.data.attendance)
                ? response.data.attendance
                : (response.data as EmployeeAttendance);
            return { ...response, data: record };
        },
        async approveAttendance(id: string, data: UpdateAttendanceInput = {}) {
            const response = await fetchWithAuth<EmployeeAttendance | { attendance?: EmployeeAttendance }>(
                API_ENDPOINTS.ATTENDANCE.APPROVE(id),
                {
                    method: "PATCH",
                    body: JSON.stringify(data),
                }
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.SUMMARY);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.MY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const record = ("attendance" in response.data && response.data.attendance)
                ? response.data.attendance
                : (response.data as EmployeeAttendance);
            return { ...response, data: record };
        },
    },
    payroll: {
        async getPayrolls(employeeId?: string, month?: string, branchId?: string) {
            const params = new URLSearchParams();
            if (employeeId) params.append("employeeId", employeeId);
            const targetMonth = month || new Date().toISOString().slice(0, 7);
            params.append("month", targetMonth);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            const response = await fetchWithAuth<
                EmployeePayroll[] | EmployeePayroll | { payrolls?: EmployeePayroll[]; payroll?: EmployeePayroll }
            >(`${API_ENDPOINTS.PAYROLL.LIST}?${query}`);
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }

            const raw = response.data;
            const list = Array.isArray(raw)
                ? raw
                : raw && typeof raw === "object" && "payrolls" in raw && Array.isArray(raw.payrolls)
                    ? raw.payrolls
                    : raw && typeof raw === "object" && "payroll" in raw && raw.payroll
                        ? [raw.payroll]
                        : raw
                            ? [raw as EmployeePayroll]
                            : [];

            return {
                ...response,
                data: list,
            };
        },
        async getMyPayrolls(month?: string, branchId?: string) {
            const params = new URLSearchParams();
            if (month) params.append("month", month);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            const response = await fetchWithAuth<
                EmployeePayroll[] | EmployeePayroll | { payrolls?: EmployeePayroll[]; payroll?: EmployeePayroll } | null
            >(`${API_ENDPOINTS.PAYROLL.MY}${query ? `?${query}` : ""}`);
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }

            const raw = response.data;
            const list = Array.isArray(raw)
                ? raw
                : raw && typeof raw === "object" && "payrolls" in raw && Array.isArray(raw.payrolls)
                    ? raw.payrolls
                    : raw && typeof raw === "object" && "payroll" in raw && raw.payroll
                        ? [raw.payroll]
                        : raw
                            ? [raw as EmployeePayroll]
                            : [];

            return {
                ...response,
                data: list,
            };
        },
        async calculate(data: CalculatePayrollInput) {
            const response = await fetchWithAuth<EmployeePayroll | { payroll?: EmployeePayroll }>(
                API_ENDPOINTS.PAYROLL.CALCULATE,
                {
                    method: "POST",
                    body: JSON.stringify(data),
                },
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.MY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const payroll = ("payroll" in response.data && response.data.payroll)
                ? response.data.payroll
                : (response.data as EmployeePayroll);
            return {
                ...response,
                data: payroll,
            };
        },
        async updatePayroll(id: string, data: UpdatePayrollInput) {
            const response = await fetchWithAuth<EmployeePayroll | { payroll?: EmployeePayroll }>(
                API_ENDPOINTS.PAYROLL.ITEM_BY_ID(id),
                {
                    method: "PATCH",
                    body: JSON.stringify(data),
                },
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.MY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const payroll = ("payroll" in response.data && response.data.payroll)
                ? response.data.payroll
                : (response.data as EmployeePayroll);
            return {
                ...response,
                data: payroll,
            };
        },
        async confirm(id: string, note?: string) {
            const response = await fetchWithAuth<EmployeePayroll | { payroll?: EmployeePayroll }>(
                API_ENDPOINTS.PAYROLL.CONFIRM(id),
                {
                    method: "PATCH",
                    body: JSON.stringify(note ? { note } : {}),
                },
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.MY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const payroll = ("payroll" in response.data && response.data.payroll)
                ? response.data.payroll
                : (response.data as EmployeePayroll);
            return {
                ...response,
                data: payroll,
            };
        },
        async pay(id: string, note?: string) {
            const response = await fetchWithAuth<EmployeePayroll | { payroll?: EmployeePayroll }>(
                API_ENDPOINTS.PAYROLL.PAY(id),
                {
                    method: "PATCH",
                    body: JSON.stringify(note ? { note } : {}),
                },
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.MY);
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const payroll = ("payroll" in response.data && response.data.payroll)
                ? response.data.payroll
                : (response.data as EmployeePayroll);
            return {
                ...response,
                data: payroll,
            };
        },
    },
    orders: {
        async getOrders(period: OrderPeriod = "today", branchId?: string, forceFresh: boolean = false) {
            const search = new URLSearchParams();
            search.append("period", period);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) search.append("branchId", activeBranch);
            const url = `${API_ENDPOINTS.ORDERS.LIST}?${search.toString()}`;
            if (forceFresh) {
                invalidateCacheByPrefix(API_ENDPOINTS.ORDERS.LIST);
            }
            return fetchWithAuth<Order[]>(url);
        },
        async getOrdersBetween(from: string, to: string, branchId?: string) {
            const params = new URLSearchParams({ from, to });
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            return fetchWithAuth<Order[]>(`${API_ENDPOINTS.ORDERS.LIST}?${params.toString()}`);
        },
        async createOrder(data: CreateOrderInput) {
            const payload = withBranchBody(data as CreateOrderInput & Record<string, unknown>);
            const response = await fetchWithAuth<Order>(API_ENDPOINTS.ORDERS.CREATE, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ORDERS.LIST);
            }
            return response;
        },
        async updateStatus(id: string, status: OrderStatus) {
            const response = await fetchWithAuth<Order>(API_ENDPOINTS.ORDERS.UPDATE_STATUS(id), {
                method: "PATCH",
                body: JSON.stringify({ status }),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ORDERS.LIST);
                if (status === "COMPLETED" || status === "CANCELLED") {
                    invalidateCacheByPrefix(API_ENDPOINTS.CASHBOOK.LIST);
                    invalidateCacheByPrefix("/api/reports");
                }
            }
            return response;
        },
        async getReceipt(id: string) {
            return fetchWithAuth<OrderReceipt>(API_ENDPOINTS.ORDERS.RECEIPT(id));
        },
    },
    grabfood: {
        getWebhookUrl(token?: string | null, platform: DeliveryPlatform = "GRABFOOD") {
            const base = API_BASE_URL || (typeof window !== "undefined" ? window.location.origin : "");
            if (platform === "SHOPEEFOOD") {
                return token
                    ? `${base}${API_ENDPOINTS.GRABFOOD.SHOPEE_WEBHOOK_BY_TOKEN(token)}`
                    : `${base}${API_ENDPOINTS.GRABFOOD.SHOPEE_WEBHOOK}`;
            }
            return token
                ? `${base}${API_ENDPOINTS.GRABFOOD.WEBHOOK_BY_TOKEN(token)}`
                : `${base}${API_ENDPOINTS.GRABFOOD.WEBHOOK}`;
        },
        async getConfig(branchId?: string): Promise<ApiResponse<GrabFoodConfig>> {
            invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.CONFIG);
            const res = await fetchWithAuth<GrabFoodConfig>(
                withBranchQuery(API_ENDPOINTS.GRABFOOD.CONFIG, branchId)
            );
            if (!res.success && res.status === 404) {
                const resolvedBranch = getActiveBranchId(branchId) || "default";
                let localCfg: Partial<GrabFoodConfig> = {};
                if (typeof window !== "undefined") {
                    try {
                        const raw = localStorage.getItem(`bunchubeo_grabfood_cfg_${resolvedBranch}`);
                        if (raw) localCfg = JSON.parse(raw);
                    } catch {}
                }
                return {
                    success: true,
                    data: {
                        branchId: resolvedBranch,
                        enabled: localCfg.enabled ?? true,
                        merchantId: localCfg.merchantId ?? null,
                        clientId: localCfg.clientId ?? null,
                        hasClientSecret: Boolean(localCfg.hasClientSecret),
                        webhookToken: localCfg.webhookToken || `gf_pending_${resolvedBranch.slice(0, 8)}`,
                        commissionRate: localCfg.commissionRate ?? 25,
                        taxRate: localCfg.taxRate ?? 2,
                        shopeeEnabled: localCfg.shopeeEnabled ?? true,
                        shopeeMerchantId: localCfg.shopeeMerchantId ?? null,
                        shopeeWebhookToken: localCfg.shopeeWebhookToken || `spf_pending_${resolvedBranch.slice(0, 8)}`,
                        shopeeCommissionRate: localCfg.shopeeCommissionRate ?? 25,
                        shopeeTaxRate: localCfg.shopeeTaxRate ?? 2,
                        defaultStatus: localCfg.defaultStatus || "CONFIRMED",
                        autoSyncMenu: false,
                        totalSyncedOrders: localCfg.totalSyncedOrders ?? 0,
                        grabSyncedOrders: localCfg.grabSyncedOrders ?? 0,
                        shopeeSyncedOrders: localCfg.shopeeSyncedOrders ?? 0,
                        lastOrderAt: localCfg.lastOrderAt ?? null,
                        updatedAt: new Date().toISOString(),
                    },
                };
            }
            if (res.success && res.data) {
                return {
                    ...res,
                    data: {
                        ...res.data,
                        commissionRate: res.data.commissionRate ?? 25,
                        taxRate: res.data.taxRate ?? 2,
                        shopeeEnabled: res.data.shopeeEnabled ?? true,
                        shopeeMerchantId: res.data.shopeeMerchantId ?? null,
                        shopeeWebhookToken: res.data.shopeeWebhookToken || res.data.webhookToken,
                        shopeeCommissionRate: res.data.shopeeCommissionRate ?? 25,
                        shopeeTaxRate: res.data.shopeeTaxRate ?? 2,
                        autoSyncMenu: false,
                    },
                };
            }
            return res;
        },
        async updateConfig(data: UpdateGrabFoodConfigInput, branchId?: string): Promise<ApiResponse<GrabFoodConfig>> {
            const res = await fetchWithAuth<GrabFoodConfig>(
                withBranchQuery(API_ENDPOINTS.GRABFOOD.CONFIG, branchId),
                {
                    method: "PUT",
                    body: JSON.stringify(data),
                }
            );
            if (res.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.CONFIG);
                return res;
            }
            if (res.status === 404 && typeof window !== "undefined") {
                const resolvedBranch = getActiveBranchId(branchId) || "default";
                const prev = await apiClient.grabfood.getConfig(branchId);
                const merged: GrabFoodConfig = {
                    ...(prev.data!),
                    ...(data.enabled !== undefined ? { enabled: data.enabled } : {}),
                    ...(data.merchantId !== undefined ? { merchantId: data.merchantId || null } : {}),
                    ...(data.clientId !== undefined ? { clientId: data.clientId || null } : {}),
                    ...(data.clientSecret !== undefined ? { hasClientSecret: Boolean(data.clientSecret) } : {}),
                    ...(data.commissionRate !== undefined ? { commissionRate: data.commissionRate } : {}),
                    ...(data.taxRate !== undefined ? { taxRate: data.taxRate } : {}),
                    ...(data.shopeeEnabled !== undefined ? { shopeeEnabled: data.shopeeEnabled } : {}),
                    ...(data.shopeeMerchantId !== undefined ? { shopeeMerchantId: data.shopeeMerchantId || null } : {}),
                    ...(data.shopeeCommissionRate !== undefined ? { shopeeCommissionRate: data.shopeeCommissionRate } : {}),
                    ...(data.shopeeTaxRate !== undefined ? { shopeeTaxRate: data.shopeeTaxRate } : {}),
                    ...(data.defaultStatus !== undefined ? { defaultStatus: data.defaultStatus } : {}),
                    autoSyncMenu: false,
                    updatedAt: new Date().toISOString(),
                };
                try {
                    localStorage.setItem(`bunchubeo_grabfood_cfg_${resolvedBranch}`, JSON.stringify(merged));
                } catch {}
                return { success: true, data: merged };
            }
            return res;
        },
        async regenerateToken(branchId?: string, platform: DeliveryPlatform = "GRABFOOD"): Promise<ApiResponse<GrabFoodConfig>> {
            const url = withBranchQuery(
                `${API_ENDPOINTS.GRABFOOD.REGENERATE_TOKEN}?platform=${platform}`,
                branchId
            );
            const res = await fetchWithAuth<GrabFoodConfig>(url, { method: "POST" });
            if (res.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.CONFIG);
            }
            return res;
        },
        async getLogs(branchId?: string, limit: number = 20): Promise<ApiResponse<GrabFoodWebhookLogItem[]>> {
            invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.LOGS);
            const res = await fetchWithAuth<GrabFoodWebhookLogItem[]>(
                withBranchQuery(`${API_ENDPOINTS.GRABFOOD.LOGS}?limit=${limit}`, branchId)
            );
            if (!res.success && res.status === 404) {
                return { success: true, data: [] };
            }
            return res;
        },
        async aiParseOrder(
            input: {
                platform?: DeliveryPlatform;
                imageBase64?: string;
                mimeType?: string;
                ocrText?: string;
                geminiApiKey?: string;
            },
            branchId?: string
        ): Promise<ApiResponse<AiParsedDeliveryOrderPreview>> {
            return fetchWithAuth<AiParsedDeliveryOrderPreview>(
                withBranchQuery(API_ENDPOINTS.GRABFOOD.AI_PARSE, branchId),
                {
                    method: "POST",
                    body: JSON.stringify(input),
                }
            );
        },
        async createFromPreview(
            input: CreatePreviewDeliveryOrderInput,
            branchId?: string
        ): Promise<ApiResponse<GrabFoodWebhookResponse>> {
            const res = await fetchWithAuth<GrabFoodWebhookResponse>(
                withBranchQuery(API_ENDPOINTS.GRABFOOD.CREATE_FROM_PREVIEW, branchId),
                {
                    method: "POST",
                    body: JSON.stringify(input),
                }
            );
            if (res.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ORDERS.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.LOGS);
                invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.CONFIG);
            }
            return res;
        },
        async simulateOrder(input: SimulateGrabOrderInput = {}, branchId?: string): Promise<ApiResponse<GrabFoodWebhookResponse>> {
            const res = await fetchWithAuth<GrabFoodWebhookResponse>(
                withBranchQuery(API_ENDPOINTS.GRABFOOD.SIMULATE, branchId),
                {
                    method: "POST",
                    body: JSON.stringify(input),
                }
            );
            if (res.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ORDERS.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.LOGS);
                invalidateCacheByPrefix(API_ENDPOINTS.GRABFOOD.CONFIG);
                return res;
            }
            return res;
        },
    },
    cashbook: {
        async getEntries(filters: { type?: CashbookType; from?: string; to?: string; branchId?: string } = {}) {
            const params = new URLSearchParams();
            if (filters.type) params.append("type", filters.type);
            if (filters.from) params.append("from", filters.from);
            if (filters.to) params.append("to", filters.to);
            const activeBranch = getActiveBranchId(filters.branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return fetchWithAuth<CashbookListResponse>(
                `${API_ENDPOINTS.CASHBOOK.LIST}${query ? `?${query}` : ""}`
            );
        },
        async createEntry(data: CreateCashbookEntryInput) {
            const payload = withBranchBody(data as CreateCashbookEntryInput & Record<string, unknown>);
            const response = await fetchWithAuth<CashbookEntry>(
                withBranchQuery(API_ENDPOINTS.CASHBOOK.CREATE, data.branchId),
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                }
            );
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.CASHBOOK.LIST);
                invalidateCacheByPrefix("/api/reports");
            }
            return response;
        },
        async aiParse(options: { file?: File; text?: string; geminiApiKey?: string; branchId?: string }) {
            const formData = new FormData();
            if (options.file) formData.append("file", options.file);
            if (options.text) formData.append("text", options.text);
            if (options.geminiApiKey) formData.append("geminiApiKey", options.geminiApiKey);
            return fetchWithAuth<AiParseCashbookResult>(
                withBranchQuery(API_ENDPOINTS.CASHBOOK.AI_PARSE, options.branchId),
                {
                    method: "POST",
                    body: formData,
                }
            );
        },
        async createBatchEntries(
            items: CreateCashbookEntryInput[],
            branchId?: string
        ): Promise<ApiResponse<{ createdCount: number; entries: CashbookEntry[] }>> {
            const response = await fetchWithAuth<{ createdCount: number; entries: CashbookEntry[] }>(
                withBranchQuery(API_ENDPOINTS.CASHBOOK.BATCH, branchId),
                {
                    method: "POST",
                    body: JSON.stringify({ items }),
                }
            );

            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.CASHBOOK.LIST);
                invalidateCacheByPrefix("/api/reports");
                return response;
            }

            // Fallback when remote backend hasn't deployed /api/cashbook/batch yet (404)
            if (response.status === 404) {
                const createdEntries: CashbookEntry[] = [];
                for (const item of items) {
                    const singleRes = await apiClient.cashbook.createEntry({
                        ...item,
                        ...(branchId ? { branchId } : {}),
                    });
                    if (!singleRes.success || !singleRes.data) {
                        return {
                            success: false,
                            error:
                                singleRes.error ||
                                `Đã lưu ${createdEntries.length}/${items.length} khoản trước khi gặp lỗi.`,
                        };
                    }
                    createdEntries.push(singleRes.data);
                }
                invalidateCacheByPrefix(API_ENDPOINTS.CASHBOOK.LIST);
                invalidateCacheByPrefix("/api/reports");
                return {
                    success: true,
                    data: {
                        createdCount: createdEntries.length,
                        entries: createdEntries,
                    },
                };
            }

            return response;
        },
    },
    reports: {
        async getRevenue(from?: string, to?: string, branchId?: string) {
            return fetchWithAuth<unknown>(API_ENDPOINTS.REPORTS.REVENUE(from, to, branchId));
        },
        async getBestSelling(from?: string, to?: string, branchId?: string, limit: number = 5) {
            const response = await fetchWithAuth<
                BestSellingItem[] | { items?: BestSellingItem[]; bestSelling?: BestSellingItem[]; topDishes?: BestSellingItem[] }
            >(API_ENDPOINTS.REPORTS.BEST_SELLING(from, to, branchId, limit));
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeTopDishesPayload(response.data).items,
            };
        },
        async getTopDishes(from?: string, to?: string, branchId?: string, limit: number = 5) {
            const response = await fetchWithAuth<unknown>(
                API_ENDPOINTS.REPORTS.TOP_DISHES(from, to, branchId, limit)
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeTopDishesPayload(response.data),
            };
        },
        async getOverview(filters: {
            period?: ReportOverviewPeriod;
            year?: number;
            month?: string;
            quarter?: number;
            from?: string;
            to?: string;
            branchId?: string;
        } = {}) {
            const response = await fetchWithAuth<unknown>(API_ENDPOINTS.REPORTS.OVERVIEW(filters));
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeOverviewPayload(response.data, filters.period),
            };
        },
        async getMonthlySales(year?: number, branchId?: string) {
            const targetYear = year ?? new Date().getFullYear();
            const response = await fetchWithAuth<unknown>(API_ENDPOINTS.REPORTS.MONTHLY_SALES(targetYear, branchId));
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeMonthlySalesPayload(response.data, targetYear),
            };
        },
        async getDashboard(filters: {
            period?: ReportOverviewPeriod;
            year?: number;
            from?: string;
            to?: string;
            branchId?: string;
        } = {}) {
            const targetYear = filters.year ?? new Date().getFullYear();
            const response = await fetchWithAuth<unknown>(
                API_ENDPOINTS.REPORTS.DASHBOARD({
                    period: filters.period ?? "year",
                    year: targetYear,
                    from: filters.from,
                    to: filters.to,
                    branchId: filters.branchId,
                })
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeReportDashboardPayload(response.data, targetYear, filters.period ?? "year"),
            };
        },
        async getFinancialSummary(filters: {
            month?: string;
            from?: string;
            to?: string;
            branchId?: string;
        } = {}) {
            const response = await fetchWithAuth<unknown>(API_ENDPOINTS.REPORTS.FINANCIAL_SUMMARY(filters));
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeFinancialSummaryPayload(response.data, filters.month),
            };
        },
        async getIndicators(month?: string, branchId?: string) {
            const response = await fetchWithAuth<unknown>(API_ENDPOINTS.REPORTS.INDICATORS(month, branchId));
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeIndicatorsPayload(response.data, month),
            };
        },
        async createIndicator(data: CreateReportIndicatorInput) {
            const payload = withBranchBody(data as CreateReportIndicatorInput & Record<string, unknown>);
            const response = await fetchWithAuth<ReportIndicator | { indicator?: ReportIndicator }>(
                API_ENDPOINTS.REPORTS.INDICATORS(),
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                }
            );
            if (response.success) {
                invalidateCacheByPrefix("/api/reports");
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const indicator = ("indicator" in response.data && response.data.indicator)
                ? response.data.indicator
                : (response.data as ReportIndicator);
            return { ...response, data: indicator };
        },
        async updateIndicator(id: string, data: UpdateReportIndicatorInput) {
            const response = await fetchWithAuth<ReportIndicator | { indicator?: ReportIndicator }>(
                API_ENDPOINTS.REPORTS.INDICATOR_BY_ID(id),
                {
                    method: "PATCH",
                    body: JSON.stringify(data),
                }
            );
            if (response.success) {
                invalidateCacheByPrefix("/api/reports");
            }
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const indicator = ("indicator" in response.data && response.data.indicator)
                ? response.data.indicator
                : (response.data as ReportIndicator);
            return { ...response, data: indicator };
        },
        async deleteIndicator(id: string) {
            const response = await fetchWithAuth<unknown>(API_ENDPOINTS.REPORTS.INDICATOR_BY_ID(id), {
                method: "DELETE",
            });
            if (response.success) {
                invalidateCacheByPrefix("/api/reports");
            }
            return response;
        },
        async saveTargets(targets: SystemReportTargets, month?: string, branchId?: string) {
            const url = API_ENDPOINTS.REPORTS.TARGETS(month, branchId);
            const cleaned: SystemReportTargets = {};
            for (const key of SYSTEM_TARGET_KEYS) {
                const v = targets[key];
                if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
                    cleaned[key] = v;
                }
            }

            let response = await fetchWithAuth<unknown>(url, {
                method: "PUT",
                body: JSON.stringify({
                    ...(month ? { month } : {}),
                    targets: cleaned,
                }),
            });

            if (!response.success && response.status === 400) {
                response = await fetchWithAuth<unknown>(url, {
                    method: "PUT",
                    body: JSON.stringify({
                        ...(month ? { month } : {}),
                        ...cleaned,
                    }),
                });
            }

            if (!response.success && (response.status === 404 || response.status === 405)) {
                response = await fetchWithAuth<unknown>(url, {
                    method: "PATCH",
                    body: JSON.stringify({
                        ...(month ? { month } : {}),
                        targets: cleaned,
                    }),
                });
            }

            if (response.success) {
                invalidateCacheByPrefix("/api/reports");
            }
            return response;
        },
    },
    branches: {
        async getBranches() {
            const response = await fetchWithAuth<Branch[] | { branches?: Branch[] }>(API_ENDPOINTS.BRANCHES.LIST);
            if (!response.success || response.data === undefined) {
                return {
                    ...response,
                    data: undefined,
                };
            }
            const list = Array.isArray(response.data)
                ? response.data
                : Array.isArray(response.data?.branches)
                    ? response.data.branches
                    : [];
            return {
                ...response,
                data: list,
            };
        },
        async getBranch(id: string) {
            const response = await fetchWithAuth<Branch | { branch?: Branch }>(API_ENDPOINTS.BRANCHES.ITEM_BY_ID(id));
            if (!response.success || response.data === undefined) {
                return {
                    ...response,
                    data: undefined,
                };
            }
            const branch = ("branch" in response.data && response.data.branch)
                ? response.data.branch
                : (response.data as Branch);
            return {
                ...response,
                data: branch,
            };
        },
        async getSummary(from?: string, to?: string): Promise<ApiResponse<BranchesSummaryOverview>> {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const query = params.toString();
            const response = await fetchWithAuth<unknown>(
                `${API_ENDPOINTS.BRANCHES.SUMMARY}${query ? `?${query}` : ""}`
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeBranchesSummaryPayload(response.data, from, to),
            };
        },
        async getBranchSummary(id: string, from?: string, to?: string): Promise<ApiResponse<BranchSummaryMetrics>> {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const query = params.toString();
            const response = await fetchWithAuth<unknown>(
                `${API_ENDPOINTS.BRANCHES.ITEM_SUMMARY(id)}${query ? `?${query}` : ""}`
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            return {
                ...response,
                data: normalizeBranchSummaryItem(response.data),
            };
        },
        async switchBranch(id: string) {
            let response = await fetchWithAuth<{ branchId?: string; branch?: Branch; user?: Partial<User> }>(
                API_ENDPOINTS.BRANCHES.SWITCH(id),
                { method: "POST" }
            );
            if (!response.success && response.status === 404) {
                response = await apiClient.auth.switchBranch(id);
            }
            if (response.success) {
                invalidateAllCache();
                if (typeof window !== "undefined") {
                    localStorage.setItem(SELECTED_BRANCH_KEY, id);
                }
            }
            return response;
        },
        async createBranch(data: CreateBranchInput) {
            const payload: CreateBranchInput = {
                code: data.code,
                name: data.name,
                ...(data.address !== undefined ? { address: data.address } : {}),
                ...(data.phone !== undefined ? { phone: data.phone } : {}),
                ...(data.managerName !== undefined ? { managerName: data.managerName } : {}),
                ...(data.status !== undefined ? { status: data.status } : {}),
                ...(data.tableCount !== undefined ? { tableCount: data.tableCount } : {}),
                ...(data.isHeadquarters !== undefined ? { isHeadquarters: data.isHeadquarters } : {}),
            };
            const response = await fetchWithAuth<Branch | { branch?: Branch }>(API_ENDPOINTS.BRANCHES.CREATE, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.SUMMARY);
            }
            if (!response.success || response.data === undefined) {
                return {
                    ...response,
                    data: undefined,
                };
            }
            const branch = ("branch" in response.data && response.data.branch)
                ? response.data.branch
                : (response.data as Branch);
            return {
                ...response,
                data: branch,
            };
        },
        async updateBranch(id: string, data: UpdateBranchInput) {
            const payload: UpdateBranchInput = {
                ...(data.code !== undefined ? { code: data.code } : {}),
                ...(data.name !== undefined ? { name: data.name } : {}),
                ...(data.address !== undefined ? { address: data.address } : {}),
                ...(data.phone !== undefined ? { phone: data.phone } : {}),
                ...(data.managerName !== undefined ? { managerName: data.managerName } : {}),
                ...(data.status !== undefined ? { status: data.status } : {}),
                ...(data.tableCount !== undefined ? { tableCount: data.tableCount } : {}),
                ...(data.isHeadquarters !== undefined ? { isHeadquarters: data.isHeadquarters } : {}),
            };
            const response = await fetchWithAuth<Branch | { branch?: Branch }>(API_ENDPOINTS.BRANCHES.ITEM_BY_ID(id), {
                method: "PATCH",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.SUMMARY);
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.ITEM_BY_ID(id));
            }
            if (!response.success || response.data === undefined) {
                return {
                    ...response,
                    data: undefined,
                };
            }
            const branch = ("branch" in response.data && response.data.branch)
                ? response.data.branch
                : (response.data as Branch);
            return {
                ...response,
                data: branch,
            };
        },
        async deleteBranch(id: string) {
            const response = await fetchWithAuth<unknown>(API_ENDPOINTS.BRANCHES.ITEM_BY_ID(id), {
                method: "DELETE",
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.SUMMARY);
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.ITEM_BY_ID(id));
            }
            return response;
        },
    },
};
