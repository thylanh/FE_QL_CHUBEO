"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { Branch, BranchesSummaryOverview, BranchSummaryMetrics, CreateBranchInput, UpdateBranchInput } from "@/type/interface";
import { apiClient, API_ENDPOINTS, markAllCacheStale } from "@/lib/apiConfig";
import { useAuth } from "./AuthContext";

type BranchMutationResult = {
  success: boolean;
  data?: Branch;
  error?: string;
};

type BranchContextType = {
  branches: Branch[];
  currentBranchId: string;
  currentBranch: Branch | null;
  branchSwitchVersion: number;
  isAllBranches: boolean;
  isLoading: boolean;
  isSwitching: boolean;
  error: string | null;
  setCurrentBranchId: (id: string) => void;
  switchBranch: (id: string) => Promise<{ success: boolean; error?: string }>;
  refreshBranches: () => Promise<void>;
  getBranchDetail: (id: string) => Promise<BranchMutationResult>;
  getBranchesSummary: (from?: string, to?: string) => Promise<{ success: boolean; data?: BranchesSummaryOverview; error?: string }>;
  getBranchSummary: (id: string, from?: string, to?: string) => Promise<{ success: boolean; data?: BranchSummaryMetrics; error?: string }>;
  createBranch: (data: CreateBranchInput) => Promise<BranchMutationResult>;
  updateBranch: (id: string, data: UpdateBranchInput) => Promise<BranchMutationResult>;
  deleteBranch: (id: string) => Promise<{ success: boolean; error?: string }>;
};

const BranchContext = createContext<BranchContextType | undefined>(undefined);

const SELECTED_BRANCH_KEY = "bunchubeo_selected_branch";

export const BranchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token, setSessionBranch } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchOverride, setSelectedBranchOverride] = useState<{
    userId: string;
    branchId: string;
  } | null>(null);
  const [branchSwitchVersion, setBranchSwitchVersion] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSwitching, setIsSwitching] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const userId = user?.id;
  const userRole = user?.role;
  const canReadBranches = userRole === "ADMIN" || userRole === "MANAGER";

  const loadBranches = useCallback(async () => {
    if (!userId || !token || !canReadBranches) {
      setBranches([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const cached = apiClient.getCached<Branch[]>(API_ENDPOINTS.BRANCHES.LIST);
    if (cached) {
      setBranches(cached);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const res = await apiClient.branches.getBranches();
      if (res.success && Array.isArray(res.data)) {
        setBranches(res.data);
        setError(null);
      } else if (!cached) {
        setError(res.error || "Không thể tải danh sách chi nhánh.");
      }
    } catch {
      if (!cached) {
        setError("Lỗi kết nối khi tải danh sách chi nhánh.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [userId, token, canReadBranches]);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  // Tính đồng bộ chi nhánh đang làm việc ngay từ render đầu tiên có user (tránh waterfall "" -> branchId)
  const currentBranchId = useMemo(() => {
    if (!user || typeof window === "undefined") return "";
    if (user.role !== "ADMIN") {
      return user.branchId || "";
    }

    const overrideId =
      selectedBranchOverride && selectedBranchOverride.userId === user.id
        ? selectedBranchOverride.branchId
        : "";
    const sessionBranchId = user.branchId || "";
    const saved = localStorage.getItem(SELECTED_BRANCH_KEY) || "";
    const candidates = [overrideId, sessionBranchId, saved];

    for (const candidate of candidates) {
      if (
        candidate &&
        candidate !== "ALL" &&
        (branches.length === 0 || branches.some((b) => b.id === candidate))
      ) {
        return candidate;
      }
    }

    return branches.find((b) => b.isHeadquarters)?.id || branches[0]?.id || "";
  }, [user, branches, selectedBranchOverride]);

  useEffect(() => {
    if (typeof window === "undefined" || !currentBranchId) return;
    localStorage.setItem(SELECTED_BRANCH_KEY, currentBranchId);
  }, [currentBranchId]);

  const switchBranch = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      if (!id) return { success: false, error: "Thiếu mã chi nhánh." };

      if (user?.role === "ADMIN") {
        setIsSwitching(true);
        try {
          const res = await apiClient.branches.switchBranch(id);
          if (!res.success) {
            return { success: false, error: res.error || "Không thể chuyển chi nhánh làm việc." };
          }
          const matchedBranch =
            res.data?.branch || branches.find((b) => b.id === id);
          if (matchedBranch) {
            setSessionBranch(matchedBranch);
          }
        } catch {
          return { success: false, error: "Lỗi kết nối khi chuyển chi nhánh." };
        } finally {
          setIsSwitching(false);
        }
      }

      if (id !== currentBranchId) {
        setBranchSwitchVersion((v) => v + 1);
      }
      if (user?.id) {
        setSelectedBranchOverride({ userId: user.id, branchId: id });
      }
      if (typeof window !== "undefined") {
        localStorage.setItem(SELECTED_BRANCH_KEY, id);
      }
      markAllCacheStale();
      return { success: true };
    },
    [branches, currentBranchId, setSessionBranch, user?.id, user?.role]
  );

  const setCurrentBranchId = useCallback(
    (id: string) => {
      void switchBranch(id);
    },
    [switchBranch]
  );

  const currentBranch = useMemo(() => {
    if (!currentBranchId) return user?.branch ?? null;
    return branches.find((b) => b.id === currentBranchId) || user?.branch || null;
  }, [branches, currentBranchId, user?.branch]);

  const isAllBranches = false;

  const getBranchDetail = useCallback(async (id: string): Promise<BranchMutationResult> => {
    try {
      const res = await apiClient.branches.getBranch(id);
      if (res.success && res.data) {
        return { success: true, data: res.data };
      }
      return { success: false, error: res.error || "Không thể tải chi tiết chi nhánh." };
    } catch {
      return { success: false, error: "Lỗi kết nối máy chủ." };
    }
  }, []);

  const getBranchesSummary = useCallback(async (from?: string, to?: string) => {
    try {
      const res = await apiClient.branches.getSummary(from, to);
      if (res.success && res.data) {
        return { success: true, data: res.data };
      }
      return { success: false, error: res.error || "Không thể tải báo cáo tổng hợp chi nhánh." };
    } catch {
      return { success: false, error: "Lỗi kết nối khi tải tổng hợp chi nhánh." };
    }
  }, []);

  const getBranchSummary = useCallback(async (id: string, from?: string, to?: string) => {
    try {
      const res = await apiClient.branches.getBranchSummary(id, from, to);
      if (res.success && res.data) {
        return { success: true, data: res.data };
      }
      return { success: false, error: res.error || "Không thể tải thống kê chi nhánh." };
    } catch {
      return { success: false, error: "Lỗi kết nối khi tải thống kê chi nhánh." };
    }
  }, []);

  const createBranch = useCallback(async (data: CreateBranchInput): Promise<BranchMutationResult> => {
    try {
      const res = await apiClient.branches.createBranch(data);
      if (res.success && res.data) {
        setBranches((prev) => [...prev, res.data as Branch]);
        return { success: true, data: res.data };
      }
      return { success: false, error: res.error || "Không thể tạo chi nhánh mới." };
    } catch {
      return { success: false, error: "Lỗi kết nối máy chủ khi tạo chi nhánh." };
    }
  }, []);

  const updateBranch = useCallback(async (id: string, data: UpdateBranchInput): Promise<BranchMutationResult> => {
    try {
      const res = await apiClient.branches.updateBranch(id, data);
      if (res.success && res.data) {
        setBranches((prev) => prev.map((b) => (b.id === id ? (res.data as Branch) : b)));
        if (currentBranchId === id) {
          setSessionBranch(res.data);
        }
        return { success: true, data: res.data };
      }
      return { success: false, error: res.error || "Không thể cập nhật chi nhánh." };
    } catch {
      return { success: false, error: "Lỗi kết nối máy chủ khi cập nhật chi nhánh." };
    }
  }, [currentBranchId, setSessionBranch]);

  const deleteBranch = useCallback(async (id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await apiClient.branches.deleteBranch(id);
      if (res.success) {
        setBranches((prev) => prev.filter((b) => b.id !== id));
        return { success: true };
      }
      return { success: false, error: res.error || "Không thể xóa chi nhánh." };
    } catch {
      return { success: false, error: "Lỗi kết nối máy chủ khi xóa chi nhánh." };
    }
  }, []);

  return (
    <BranchContext.Provider
      value={{
        branches,
        currentBranchId,
        currentBranch,
        branchSwitchVersion,
        isAllBranches,
        isLoading,
        isSwitching,
        error,
        setCurrentBranchId,
        switchBranch,
        refreshBranches: loadBranches,
        getBranchDetail,
        getBranchesSummary,
        getBranchSummary,
        createBranch,
        updateBranch,
        deleteBranch,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
};

export const useBranch = () => {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error("useBranch must be used within a BranchProvider");
  }
  return context;
};
