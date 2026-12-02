import { Role, User, Branch, BranchSummaryMetrics, BestSellingItem, CreateBranchInput, UpdateBranchInput, MenuItem, InventoryItem, CreateInventoryItemInput, UpdateInventoryItemInput, CreateOrderInput, Order, OrderReceipt, CalendarEvent, Employee, EmployeeAttendance, EmployeePayroll, CalculatePayrollInput, AttendanceStatus, CashbookListResponse, CashbookType, CreateCashbookEntryInput, CashbookEntry, CreateInventoryStockInInput, CreateInventoryStockOutInput, InventoryTransactionSummaryResponse, InventoryTransactionsResponse } from "@/type/interface";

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
    INVENTORY: {
        LIST: "/api/inventory",
        CREATE: "/api/inventory",
        ITEM_BY_ID: (id: string) => `/api/inventory/${id}`,
        STOCK_IN: (id: string) => `/api/inventory/${id}/stock-in`,
        STOCK_OUT: (id: string) => `/api/inventory/${id}/stock-out`,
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
        CHECK_IN: "/api/attendance/check-in",
        CHECK_OUT: "/api/attendance/check-out",
    },
    PAYROLL: {
        LIST: "/api/payroll",
        CALCULATE: "/api/payroll/calculate",
        CONFIRM: (id: string) => `/api/payroll/${id}/confirm`,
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
        BEST_SELLING: (from?: string, to?: string, branchId?: string) => {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return `/api/reports/best-selling${query ? `?${query}` : ""}`;
        },
    },
    CASHBOOK: {
        LIST: "/api/cashbook",
        CREATE: "/api/cashbook",
    },
    BRANCHES: {
        LIST: "/api/branches",
        CREATE: "/api/branches",
        SUMMARY: "/api/branches/summary",
        ITEM_BY_ID: (id: string) => `/api/branches/${id}`,
        ITEM_SUMMARY: (id: string) => `/api/branches/${id}/summary`,
        SWITCH: (id: string) => `/api/branches/${id}/switch`,
    },
} as const;
const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
const API_TIMEOUT_MS = Math.max(15000, Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS || 20000));
const API_CACHE_TTL_MS = Number(process.env.NEXT_PUBLIC_API_CACHE_TTL_MS || 60000);
const API_STALE_MAX_AGE_MS = 10 * 60 * 1000; // 10 phút giữ dữ liệu cũ để hiển thị tức thì (SWR)
const API_CACHE_STORAGE_KEY = "bunchubeo_api_cache_v1";

// ==========================================
// Phân Quyền Nghiệp Vụ (RBAC)
// ==========================================
export type ActionPermission =
    | "MANAGE_USERS"          // ADMIN
    | "VIEW_ORDERS"           // ADMIN, MANAGER, STAFF
    | "CREATE_ORDER"          // ADMIN, MANAGER, STAFF
    | "UPDATE_ORDER_STATUS"   // ADMIN, MANAGER
    | "VIEW_INVENTORY"        // ADMIN, MANAGER, STAFF
    | "ADJUST_INVENTORY"      // ADMIN, MANAGER
    | "VIEW_REPORTS";         // ADMIN, MANAGER
export const ROLE_PERMISSIONS: Record<ActionPermission, Role[]> = {
    MANAGE_USERS: ["ADMIN"],
    VIEW_ORDERS: ["ADMIN", "MANAGER", "STAFF"],
    CREATE_ORDER: ["ADMIN", "MANAGER", "STAFF"],
    UPDATE_ORDER_STATUS: ["ADMIN", "MANAGER"],
    VIEW_INVENTORY: ["ADMIN", "MANAGER", "STAFF"],
    ADJUST_INVENTORY: ["ADMIN", "MANAGER"],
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
            sessionStorage.removeItem(API_CACHE_STORAGE_KEY);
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
    details?: null;
    status?: number;
};

const pendingRequests = new Map<string, Promise<ApiResponse<unknown>>>();
const responseCache = new Map<string, CacheEntry>();
let isCacheHydrated = false;
let lastWarmupAt = 0;

function hydrateCacheFromStorage(): void {
    if (isCacheHydrated || typeof window === "undefined") return;
    isCacheHydrated = true;
    try {
        const raw = sessionStorage.getItem(API_CACHE_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
        const now = Date.now();
        for (const [key, entry] of Object.entries(parsed)) {
            if (entry && typeof entry.expiresAt === "number" && now <= entry.expiresAt) {
                responseCache.set(key, {
                    ...entry,
                    stale: true, // Dữ liệu từ session trước hiển thị tức thì và tự động làm mới ngầm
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
        sessionStorage.setItem(API_CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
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
    if (typeof window !== "undefined") {
        try {
            sessionStorage.removeItem(API_CACHE_STORAGE_KEY);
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

export function warmupApiServer(): void {
    if (typeof window === "undefined" || !API_BASE_URL) return;
    const now = Date.now();
    if (now - lastWarmupAt < 4 * 60 * 1000) return;
    lastWarmupAt = now;
    try {
        void fetch(`${API_BASE_URL}/`, {
            method: "GET",
            mode: "no-cors",
            cache: "no-store",
        }).catch(() => { });
    } catch { }
}

async function fetchSingleAttempt<T>(
    requestUrl: string,
    options: RequestInit,
    headers: Record<string, string>
): Promise<{ response?: ApiResponse<T>; retryable: boolean }> {
    const controller = new AbortController();
    const timeoutId = typeof window !== "undefined"
        ? window.setTimeout(() => controller.abort(), API_TIMEOUT_MS)
        : undefined;

    try {
        const response = await fetch(requestUrl, {
            ...options,
            headers,
            credentials: "include",
            signal: controller.signal,
        });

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
            return {
                retryable,
                response: {
                    success: false,
                    status: response.status,
                    error: (typeof errorObj.error === "string" && errorObj.error) || `HTTP error ${response.status}`,
                    details: (errorObj.details as null | undefined) ?? undefined,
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
                retryable: true,
                response: {
                    success: false,
                    error: `Yêu cầu API quá chậm, vui lòng thử lại sau (${Math.round(API_TIMEOUT_MS / 1000)}s).`,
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
        if (typeof window !== "undefined" && timeoutId) {
            window.clearTimeout(timeoutId);
        }
    }
}

async function fetchWithAuth<T>(url: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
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
        const headers: Record<string, string> = {
            ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(options.headers as Record<string, string>),
        };
        if (token) {
            headers["Authorization"] = `Bearer ${token}`;
        }
        // ADMIN gửi thêm header x-branch-id cho các API nghiệp vụ (khi không phải auth/branches summary)
        if (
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
                tenantId?: string;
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
                tenantId?: string;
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
                tenantId?: string;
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
                    tenantId: backendUser.tenantId ?? payload?.tenantId ?? null,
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
            tenantId: string | null;
            branchId: string | null;
            branch: User["branch"];
        }>> {
            const res = await fetchWithAuth<{
                user?: Partial<User> & { username?: string; active?: boolean };
                tenantId?: string | null;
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
                tenantId: raw.tenantId ?? backendUser.tenantId ?? currentStored?.tenantId ?? null,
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
                    tenantId: mergedUser.tenantId ?? null,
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
                invalidateCacheByPrefix(API_ENDPOINTS.MENU.LIST);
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
                invalidateCacheByPrefix(API_ENDPOINTS.MENU.LIST);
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
        async getAttendance(employeeId?: string, branchId?: string) {
            const params = new URLSearchParams();
            if (employeeId) params.append("employeeId", employeeId);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            return fetchWithAuth<EmployeeAttendance[]>(`${API_ENDPOINTS.ATTENDANCE.LIST}${query ? `?${query}` : ""}`);
        },
        async checkIn(data: Partial<EmployeeAttendance> & { employeeId: string; checkIn?: string; note?: string }) {
            const response = await fetchWithAuth<EmployeeAttendance>(API_ENDPOINTS.ATTENDANCE.CHECK_IN, {
                method: "POST",
                body: JSON.stringify(data),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.LIST);
            }
            return response;
        },
        async checkOut(data: Partial<EmployeeAttendance> & { employeeId: string; checkOut?: string; note?: string }) {
            const response = await fetchWithAuth<EmployeeAttendance>(API_ENDPOINTS.ATTENDANCE.CHECK_OUT, {
                method: "POST",
                body: JSON.stringify(data),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ATTENDANCE.LIST);
            }
            return response;
        },
    },
    payroll: {
        async getPayrolls(employeeId?: string, month?: string, branchId?: string) {
            const params = new URLSearchParams();
            if (employeeId) params.append("employeeId", employeeId);
            if (month) params.append("month", month);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) params.append("branchId", activeBranch);
            const query = params.toString();
            const response = await fetchWithAuth<EmployeePayroll[] | EmployeePayroll>(
                `${API_ENDPOINTS.PAYROLL.LIST}${query ? `?${query}` : ""}`,
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }

            return {
                ...response,
                data: Array.isArray(response.data) ? response.data : [response.data],
            };
        },
        async calculate(data: CalculatePayrollInput) {
            const response = await fetchWithAuth<EmployeePayroll>(API_ENDPOINTS.PAYROLL.CALCULATE, {
                method: "POST",
                body: JSON.stringify(data),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
            }
            return response;
        },
        async confirm(id: string, note?: string) {
            const response = await fetchWithAuth<EmployeePayroll>(API_ENDPOINTS.PAYROLL.CONFIRM(id), {
                method: "PATCH",
                body: JSON.stringify({ note }),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.PAYROLL.LIST);
            }
            return response;
        },
    },
    orders: {
        async getOrders(period: OrderPeriod = "today", branchId?: string) {
            const search = new URLSearchParams();
            search.append("period", period);
            const activeBranch = getActiveBranchId(branchId);
            if (activeBranch) search.append("branchId", activeBranch);
            return fetchWithAuth<Order[]>(`${API_ENDPOINTS.ORDERS.LIST}?${search.toString()}`);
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
                invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                invalidateCacheByPrefix(API_ENDPOINTS.MENU.LIST);
            }
            return response;
        },
        async updateStatus(id: string, status: "PENDING" | "PROCESSING" | "COMPLETED" | "CANCELLED") {
            const response = await fetchWithAuth<Order>(API_ENDPOINTS.ORDERS.UPDATE_STATUS(id), {
                method: "PATCH",
                body: JSON.stringify({ status }),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.ORDERS.LIST);
                if (status === "COMPLETED" || status === "CANCELLED") {
                    invalidateCacheByPrefix(API_ENDPOINTS.INVENTORY.LIST);
                    invalidateCacheByPrefix(API_ENDPOINTS.MENU.LIST);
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
            const response = await fetchWithAuth<CashbookEntry>(API_ENDPOINTS.CASHBOOK.CREATE, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (response.success) {
                invalidateCacheByPrefix(API_ENDPOINTS.CASHBOOK.LIST);
            }
            return response;
        },
    },
    reports: {
        async getRevenue(from?: string, to?: string, branchId?: string) {
            return fetchWithAuth<unknown>(API_ENDPOINTS.REPORTS.REVENUE(from, to, branchId));
        },
        async getBestSelling(from?: string, to?: string, branchId?: string) {
            const response = await fetchWithAuth<BestSellingItem[] | { items?: BestSellingItem[]; bestSelling?: BestSellingItem[] }>(
                API_ENDPOINTS.REPORTS.BEST_SELLING(from, to, branchId)
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const list = Array.isArray(response.data)
                ? response.data
                : Array.isArray(response.data?.items)
                    ? response.data.items
                    : Array.isArray(response.data?.bestSelling)
                        ? response.data.bestSelling
                        : [];
            return {
                ...response,
                data: list,
            };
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
        async getSummary(from?: string, to?: string) {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const query = params.toString();
            const response = await fetchWithAuth<BranchSummaryMetrics[] | { branches?: BranchSummaryMetrics[]; summary?: BranchSummaryMetrics[] }>(
                `${API_ENDPOINTS.BRANCHES.SUMMARY}${query ? `?${query}` : ""}`
            );
            if (!response.success || response.data === undefined) {
                return { ...response, data: undefined };
            }
            const list = Array.isArray(response.data)
                ? response.data
                : Array.isArray(response.data?.branches)
                    ? response.data.branches
                    : Array.isArray(response.data?.summary)
                        ? response.data.summary
                        : [];
            return {
                ...response,
                data: list,
            };
        },
        async getBranchSummary(id: string, from?: string, to?: string) {
            const params = new URLSearchParams();
            if (from) params.append("from", from);
            if (to) params.append("to", to);
            const query = params.toString();
            return fetchWithAuth<BranchSummaryMetrics>(
                `${API_ENDPOINTS.BRANCHES.ITEM_SUMMARY(id)}${query ? `?${query}` : ""}`
            );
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
            // Không gửi tenantId trong request body; backend tự lấy tenant từ session đăng nhập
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
            // Chỉ gửi các trường được phép cập nhật một phần (không gửi tenantId)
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
                invalidateCacheByPrefix(API_ENDPOINTS.BRANCHES.ITEM_BY_ID(id));
            }
            return response;
        },
    },
};
