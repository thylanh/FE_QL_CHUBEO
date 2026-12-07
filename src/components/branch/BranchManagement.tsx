"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useBranch } from "@/context/BranchContext";
import { useAuth } from "@/context/AuthContext";
import { apiClient, API_ENDPOINTS } from "@/lib/apiConfig";
import {
  Branch,
  BranchStatus,
  BranchSummaryMetrics,
  CreateBranchInput,
  UpdateBranchInput,
  User,
} from "@/type/interface";
import { Modal } from "@/components/ui/modal";
import { PencilIcon, TrashBinIcon } from "@/icons";

type StatusFilter = "ALL" | BranchStatus;

function toDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateTime(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("vi-VN");
}

function formatCurrency(value: number): string {
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value)} đ`;
}

function extractDisplayRevenue(
  item: BranchSummaryMetrics,
  mode: "day" | "month" | "custom"
): number {
  if (mode === "day") {
    return Number(item.todayRevenue ?? item.revenue ?? item.totalRevenue ?? 0) || 0;
  }
  if (mode === "month") {
    return Number(item.monthRevenue ?? item.revenue ?? item.totalRevenue ?? 0) || 0;
  }
  return Number(item.revenue ?? item.totalRevenue ?? 0) || 0;
}

function extractOrderCount(item: BranchSummaryMetrics): number {
  if (typeof item.orderCount === "number") return item.orderCount;
  if (typeof item.totalOrders === "number") return item.totalOrders;
  if (typeof item.orders === "number") return item.orders;
  if (item.orders && typeof item.orders === "object") {
    return Number(item.orders.total ?? item.orders.count ?? item.orders.completed ?? 0) || 0;
  }
  return 0;
}

function extractInventoryValue(item: BranchSummaryMetrics): number {
  if (typeof item.inventoryValue === "number") return item.inventoryValue;
  if (typeof item.totalInventoryValue === "number") return item.totalInventoryValue;
  if (typeof item.inventory === "number") return item.inventory;
  if (item.inventory && typeof item.inventory === "object") {
    return Number(item.inventory.totalValue ?? 0) || 0;
  }
  return 0;
}

function extractInventoryItemCount(item: BranchSummaryMetrics): number {
  if (typeof item.inventoryCount === "number") return item.inventoryCount;
  if (item.inventory && typeof item.inventory === "object") {
    return Number(item.inventory.itemCount ?? 0) || 0;
  }
  return 0;
}

function extractMenuCount(item: BranchSummaryMetrics): number {
  return Number(item.menuCount ?? item.totalMenuCount ?? 0) || 0;
}

function extractEmployeeCount(item: BranchSummaryMetrics): number {
  return Number(item.employeeCount ?? item.totalEmployees ?? 0) || 0;
}

function extractCashbook(item: BranchSummaryMetrics) {
  const cb = item.cashbook;
  const income = Number(cb?.income ?? cb?.totalIncome ?? 0) || 0;
  const expense = Number(cb?.expense ?? cb?.totalExpense ?? 0) || 0;
  const balance = typeof cb?.balance === "number" ? cb.balance : income - expense;
  return { income, expense, balance };
}

export default function BranchManagement() {
  const {
    branches,
    currentBranchId,
    switchBranch,
    refreshBranches,
    getBranchDetail,
    getBranchesSummary,
    getBranchSummary,
    createBranch,
    updateBranch,
    deleteBranch,
    isLoading,
    isSwitching,
    error,
  } = useBranch();
  const { user } = useAuth();
  const canViewBranches = user?.role === "ADMIN" || user?.role === "MANAGER";
  const canManageBranches = user?.role === "ADMIN";

  const now = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toDateInput(now), [now]);
  const monthStartStr = useMemo(
    () => toDateInput(new Date(now.getFullYear(), now.getMonth(), 1)),
    [now]
  );
  const [summaryFrom, setSummaryFrom] = useState(todayStr);
  const [summaryTo, setSummaryTo] = useState(todayStr);
  const revenueMode: "day" | "month" | "custom" =
    summaryFrom === todayStr && summaryTo === todayStr
      ? "day"
      : summaryFrom === monthStartStr && summaryTo === todayStr
        ? "month"
        : "custom";
  const revenueLabel =
    revenueMode === "day"
      ? "Doanh thu hôm nay"
      : revenueMode === "month"
        ? "Doanh thu tháng này"
        : "Doanh thu theo kỳ";
  const [branchSummaries, setBranchSummaries] = useState<BranchSummaryMetrics[]>([]);
  const [systemSummaryTotals, setSystemSummaryTotals] = useState<BranchSummaryMetrics | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [deletingBranchId, setDeletingBranchId] = useState<string | null>(null);

  // Detail Modal State (GET /api/branches/:id & GET /api/branches/:id/summary)
  const [detailBranch, setDetailBranch] = useState<Branch | null>(null);
  const [detailSummary, setDetailSummary] = useState<BranchSummaryMetrics | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Create / Edit Modal State (POST / PATCH)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [managerAccounts, setManagerAccounts] = useState<User[]>([]);
  const [isLoadingManagers, setIsLoadingManagers] = useState(false);
  const [selectedManagerId, setSelectedManagerId] = useState<string>("");
  const [syncManagerBranch, setSyncManagerBranch] = useState<boolean>(true);

  const [formData, setFormData] = useState({
    code: "",
    name: "",
    address: "",
    phone: "",
    managerName: "",
    tableCount: "15",
    status: "ACTIVE" as BranchStatus,
    isHeadquarters: false,
  });

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 4000);
  };

  const loadSummaries = useCallback(async () => {
    if (!canViewBranches) return;
    if (summaryFrom && summaryTo && summaryFrom > summaryTo) {
      setSummaryError("Ngày bắt đầu không được sau ngày kết thúc.");
      return;
    }

    setIsLoadingSummary(true);
    setSummaryError(null);
    if (canManageBranches) {
      const res = await getBranchesSummary(summaryFrom, summaryTo);
      if (res.success && res.data) {
        setBranchSummaries(res.data.branches);
        setSystemSummaryTotals(res.data.totals);
      } else {
        setSummaryError(res.error || "Không thể tải báo cáo tổng hợp chi nhánh.");
      }
    } else if (currentBranchId) {
      const res = await getBranchSummary(currentBranchId, summaryFrom, summaryTo);
      if (res.success && res.data) {
        setBranchSummaries([res.data]);
        setSystemSummaryTotals(res.data);
      } else {
        setSummaryError(res.error || "Không thể tải thống kê chi nhánh.");
      }
    }
    setIsLoadingSummary(false);
  }, [canViewBranches, canManageBranches, currentBranchId, getBranchesSummary, getBranchSummary, summaryFrom, summaryTo]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSummaries();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSummaries]);

  const loadManagers = useCallback(async () => {
    if (!canManageBranches) {
      setManagerAccounts([]);
      return;
    }

    const cachedUsers = apiClient.getCached<User[]>(API_ENDPOINTS.AUTH.USERS);
    if (Array.isArray(cachedUsers)) {
      const cachedManagers = cachedUsers
        .filter((u) => u.role === "MANAGER")
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === "ACTIVE" ? -1 : 1;
          return a.name.localeCompare(b.name, "vi");
        });
      setManagerAccounts(cachedManagers);
    } else {
      setIsLoadingManagers(true);
    }

    try {
      const res = await apiClient.auth.getUsers("ALL");
      if (res.success && Array.isArray(res.data)) {
        const managers = res.data
          .filter((u) => u.role === "MANAGER")
          .sort((a, b) => {
            if (a.status !== b.status) return a.status === "ACTIVE" ? -1 : 1;
            return a.name.localeCompare(b.name, "vi");
          });
        setManagerAccounts(managers);
      }
    } finally {
      setIsLoadingManagers(false);
    }
  }, [canManageBranches]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadManagers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadManagers]);

  const summaryByBranchId = useMemo(() => {
    const map = new Map<string, BranchSummaryMetrics>();
    for (const item of branchSummaries) {
      const id = item.branchId || item.id || item.branch?.id;
      if (id) map.set(id, item);
    }
    return map;
  }, [branchSummaries]);

  const summary = useMemo(() => {
    const active = branches.filter((b) => b.status === "ACTIVE").length;
    const totalTables =
      systemSummaryTotals?.tableCount ??
      branches.reduce((sum, b) => sum + (Number(b.tableCount) || 0), 0);
    const branchEmployeeSum = branches.reduce((sum, b) => {
      const id = b.id;
      const empFromSummary = summaryByBranchId.get(id)?.employeeCount ?? summaryByBranchId.get(id)?.totalEmployees;
      return sum + (Number(b.employeeCount ?? empFromSummary ?? 0) || 0);
    }, 0);
    const totalEmployees = systemSummaryTotals
      ? extractEmployeeCount(systemSummaryTotals) || branchEmployeeSum
      : branchEmployeeSum;
    const displayRevenue = systemSummaryTotals
      ? extractDisplayRevenue(systemSummaryTotals, revenueMode)
      : branchSummaries.reduce((sum, s) => sum + extractDisplayRevenue(s, revenueMode), 0);
    const totalOrders = systemSummaryTotals
      ? extractOrderCount(systemSummaryTotals)
      : branchSummaries.reduce((sum, s) => sum + extractOrderCount(s), 0);
    const inventoryValue = systemSummaryTotals
      ? extractInventoryValue(systemSummaryTotals)
      : branchSummaries.reduce((sum, s) => sum + extractInventoryValue(s), 0);
    const inventoryItemCount = systemSummaryTotals
      ? extractInventoryItemCount(systemSummaryTotals)
      : branchSummaries.reduce((sum, s) => sum + extractInventoryItemCount(s), 0);
    const cashbook = systemSummaryTotals
      ? extractCashbook(systemSummaryTotals)
      : branchSummaries.reduce(
        (acc, s) => {
          const cb = extractCashbook(s);
          return {
            income: acc.income + cb.income,
            expense: acc.expense + cb.expense,
            balance: acc.balance + cb.balance,
          };
        },
        { income: 0, expense: 0, balance: 0 }
      );
    const menuCount = systemSummaryTotals
      ? extractMenuCount(systemSummaryTotals)
      : branchSummaries.reduce((sum, s) => sum + extractMenuCount(s), 0);
    return {
      total: branches.length,
      active,
      inactive: branches.length - active,
      totalTables,
      totalEmployees,
      displayRevenue,
      totalOrders,
      inventoryValue,
      inventoryItemCount,
      cashbook,
      menuCount,
    };
  }, [branches, branchSummaries, revenueMode, summaryByBranchId, systemSummaryTotals]);

  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("vi");
    return branches.filter((b) => {
      const matchSearch =
        !q ||
        b.name.toLocaleLowerCase("vi").includes(q) ||
        b.code.toLocaleLowerCase("vi").includes(q) ||
        (b.address && b.address.toLocaleLowerCase("vi").includes(q)) ||
        (b.phone && b.phone.toLocaleLowerCase("vi").includes(q)) ||
        (b.managerName && b.managerName.toLocaleLowerCase("vi").includes(q));

      const matchStatus =
        statusFilter === "ALL" ? true : b.status === statusFilter;

      return matchSearch && matchStatus;
    });
  }, [branches, searchQuery, statusFilter]);

  const existingHeadquarters = useMemo(
    () => branches.find((b) => b.isHeadquarters && b.id !== editingBranch?.id) || null,
    [branches, editingBranch]
  );

  if (!canViewBranches) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
        Bạn không có quyền truy cập trang Quản lý chi nhánh. Chức năng này chỉ dành cho Quản trị viên (ADMIN) và Quản lý (MANAGER).
      </div>
    );
  }

  const handleSwitchActiveBranch = async (branch: Branch) => {
    if (branch.status !== "ACTIVE") {
      showToast(`Không thể chuyển sang chi nhánh "${branch.name}" vì đang tạm dừng.`, "error");
      return;
    }
    const res = await switchBranch(branch.id);
    if (res.success) {
      showToast(`Đã chuyển phiên làm việc sang "${branch.name}".`, "success");
    } else {
      showToast(res.error || "Không thể chuyển chi nhánh.", "error");
    }
  };

  const handleOpenDetailModal = async (branch: Branch) => {
    setDetailBranch(branch);
    setDetailSummary(summaryByBranchId.get(branch.id) || null);
    setDetailError(null);
    setIsDetailOpen(true);
    setIsLoadingDetail(true);

    const [detailRes, branchSummaryRes] = await Promise.all([
      getBranchDetail(branch.id),
      getBranchSummary(branch.id, summaryFrom, summaryTo),
    ]);
    setIsLoadingDetail(false);
    if (detailRes.success && detailRes.data) {
      setDetailBranch(detailRes.data);
    } else if (detailRes.error) {
      setDetailError(detailRes.error);
    }
    if (branchSummaryRes.success && branchSummaryRes.data) {
      setDetailSummary(branchSummaryRes.data);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingBranch(null);
    const nextNumber = String(branches.length + 1).padStart(2, "0");
    setFormData({
      code: `CN-${nextNumber}`,
      name: "",
      address: "",
      phone: "",
      managerName: "",
      tableCount: "15",
      status: "ACTIVE",
      isHeadquarters: branches.length === 0,
    });
    setSelectedManagerId("");
    setSyncManagerBranch(true);
    setFormError(null);
    setIsModalOpen(true);
    if (managerAccounts.length === 0) {
      void loadManagers();
    }
  };

  const handleOpenEditModal = (b: Branch) => {
    setEditingBranch(b);
    const currentManagerName = (b.managerName || "").trim();
    const normalizedName = currentManagerName.toLowerCase();
    const matchedManager =
      managerAccounts.find(
        (m) => m.branchId === b.id && normalizedName && m.name.trim().toLowerCase() === normalizedName
      ) ||
      managerAccounts.find(
        (m) => normalizedName && m.name.trim().toLowerCase() === normalizedName
      ) ||
      (!normalizedName ? managerAccounts.find((m) => m.branchId === b.id) : undefined);

    setFormData({
      code: b.code,
      name: b.name,
      address: b.address || "",
      phone: b.phone || "",
      managerName: matchedManager ? matchedManager.name : b.managerName || "",
      tableCount: String(b.tableCount ?? 0),
      status: b.status,
      isHeadquarters: !!b.isHeadquarters,
    });
    setSelectedManagerId(matchedManager ? matchedManager.id : currentManagerName ? "__CUSTOM__" : "");
    setSyncManagerBranch(true);
    setFormError(null);
    setIsModalOpen(true);
    if (managerAccounts.length === 0) {
      void loadManagers();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = formData.code.trim().toUpperCase();
    const trimmedName = formData.name.trim();
    const parsedTableCount = Number(formData.tableCount);

    if (!trimmedCode || !trimmedName) {
      setFormError("Vui lòng nhập mã chi nhánh và tên chi nhánh.");
      return;
    }
    if (!Number.isFinite(parsedTableCount) || parsedTableCount < 0) {
      setFormError("Số bàn phục vụ phải là số không âm.");
      return;
    }

    const duplicateCode = branches.some(
      (b) => b.code.trim().toUpperCase() === trimmedCode && b.id !== editingBranch?.id
    );
    if (duplicateCode) {
      setFormError(`Mã chi nhánh "${trimmedCode}" đã tồn tại trong hệ thống.`);
      return;
    }

    if (formData.isHeadquarters && existingHeadquarters) {
      setFormError(
        `Hệ thống chỉ có tối đa một trụ sở chính (hiện tại là "${existingHeadquarters.name}"). Vui lòng bỏ chọn trụ sở chính ở chi nhánh kia trước.`
      );
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    const selectedManager =
      selectedManagerId && selectedManagerId !== "__CUSTOM__"
        ? managerAccounts.find((m) => m.id === selectedManagerId)
        : undefined;
    const resolvedManagerName = selectedManager ? selectedManager.name : formData.managerName.trim();

    if (editingBranch) {
      const patchPayload: UpdateBranchInput = {
        code: trimmedCode,
        name: trimmedName,
        address: formData.address.trim(),
        phone: formData.phone.trim(),
        managerName: resolvedManagerName,
        tableCount: Math.round(parsedTableCount),
        status: formData.status,
        isHeadquarters: formData.isHeadquarters,
      };
      const res = await updateBranch(editingBranch.id, patchPayload);
      let managerSyncError: string | null = null;
      if (res.success && selectedManager && syncManagerBranch && selectedManager.branchId !== editingBranch.id) {
        const userRes = await apiClient.auth.updateUser(selectedManager.id, { branchId: editingBranch.id });
        if (!userRes.success) {
          managerSyncError = userRes.error || "Không thể gán chi nhánh cho tài khoản quản lý.";
        } else {
          void loadManagers();
        }
      }
      setIsSubmitting(false);
      if (res.success) {
        setIsModalOpen(false);
        if (managerSyncError) {
          showToast(`Đã cập nhật "${trimmedName}", nhưng chưa đồng bộ tài khoản quản lý: ${managerSyncError}`, "error");
        } else {
          showToast(`Đã cập nhật chi nhánh "${trimmedName}".`, "success");
        }
        void loadSummaries();
      } else {
        setFormError(res.error || "Không thể cập nhật chi nhánh. Vui lòng thử lại.");
      }
    } else {
      const createPayload: CreateBranchInput = {
        code: trimmedCode,
        name: trimmedName,
        address: formData.address.trim(),
        phone: formData.phone.trim(),
        managerName: resolvedManagerName,
        tableCount: Math.round(parsedTableCount),
        status: formData.status,
        isHeadquarters: formData.isHeadquarters,
      };
      const res = await createBranch(createPayload);
      let managerSyncError: string | null = null;
      const createdBranchId = res.data?.id;
      if (
        res.success &&
        createdBranchId &&
        selectedManager &&
        syncManagerBranch &&
        selectedManager.branchId !== createdBranchId
      ) {
        const userRes = await apiClient.auth.updateUser(selectedManager.id, { branchId: createdBranchId });
        if (!userRes.success) {
          managerSyncError = userRes.error || "Không thể gán chi nhánh cho tài khoản quản lý.";
        } else {
          void loadManagers();
        }
      }
      setIsSubmitting(false);
      if (res.success) {
        setIsModalOpen(false);
        if (managerSyncError) {
          showToast(`Đã thêm "${trimmedName}", nhưng chưa đồng bộ tài khoản quản lý: ${managerSyncError}`, "error");
        } else {
          showToast(`Đã thêm mới chi nhánh "${trimmedName}".`, "success");
        }
        void loadSummaries();
      } else {
        setFormError(res.error || "Không thể tạo chi nhánh mới. Vui lòng thử lại.");
      }
    }
  };

  const handleDelete = async (b: Branch) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa chi nhánh "${b.name}" (${b.code})?`)) {
      return;
    }
    setDeletingBranchId(b.id);
    const res = await deleteBranch(b.id);
    setDeletingBranchId(null);

    if (res.success) {
      if (detailBranch?.id === b.id) {
        setIsDetailOpen(false);
      }
      showToast(`Đã xóa chi nhánh "${b.name}".`, "success");
      void loadSummaries();
    } else {
      showToast(
        res.error ||
        "Không thể xóa chi nhánh vì vẫn còn dữ liệu liên kết (user, session, đơn hàng, kho, thực đơn, nhân viên, thu chi hoặc lịch).",
        "error"
      );
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="alert"
          className={`fixed bottom-6 right-6 z-50 max-w-md rounded-xl px-4 py-3 text-sm font-medium text-white shadow-2xl ${toast.type === "error"
            ? "bg-red-600"
            : "bg-gray-900 dark:bg-emerald-600"
            }`}
        >
          {toast.type === "error" ? `⚠ ${toast.message}` : `✓ ${toast.message}`}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs dark:border-white/[0.05] dark:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Tổng Chi Nhánh</p>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-xl text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
              🏢
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">
            {isLoading ? "—" : summary.total}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {summary.active} hoạt động · {summary.inactive} tạm dừng
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs dark:border-white/[0.05] dark:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Tổng Bàn Phục Vụ</p>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-xl text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
              🍽️
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">
            {isLoading ? "—" : summary.totalTables}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {isLoadingSummary ? "Đang tải đơn..." : `${summary.totalOrders.toLocaleString("vi-VN")} đơn trong kỳ`}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs dark:border-white/[0.05] dark:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Tổng Nhân Sự</p>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-xl text-purple-600 dark:bg-purple-500/10 dark:text-purple-400">
              👥
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">
            {isLoading ? "—" : summary.totalEmployees}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {summary.menuCount > 0 ? `${summary.menuCount} món đang bán` : "Đếm thực tế theo từng chi nhánh"}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs dark:border-white/[0.05] dark:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
              {canManageBranches ? `${revenueLabel} (Toàn chuỗi)` : revenueLabel}
            </p>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-xl text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              💰
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {isLoadingSummary ? "—" : formatCurrency(summary.displayRevenue)}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {revenueMode === "day" ? `Ngày ${summaryFrom}` : `Từ ${summaryFrom} đến ${summaryTo}`}
          </p>
        </div>
      </div>

      {/* Bảng tổng hợp số liệu chi nhánh (ADMIN từ GET /api/branches/summary, MANAGER từ GET /api/branches/:id/summary) */}
      {canViewBranches && (
        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-white/[0.05] dark:bg-white/[0.02]">
          <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 dark:border-white/[0.05] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                {canManageBranches ? "📊 So sánh số liệu từng chi nhánh" : "📊 Tổng hợp số liệu chi nhánh"}
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Tổng hợp {revenueLabel.toLowerCase()}, đơn hàng, tồn kho, thu chi, thực đơn và nhân sự
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSummaryFrom(todayStr);
                  setSummaryTo(todayStr);
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${revenueMode === "day"
                    ? "border-amber-500 bg-amber-500 text-white"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/10 dark:text-gray-300"
                  }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => {
                  setSummaryFrom(monthStartStr);
                  setSummaryTo(todayStr);
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${revenueMode === "month"
                    ? "border-amber-500 bg-amber-500 text-white"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/10 dark:text-gray-300"
                  }`}
              >
                Tháng này
              </button>
              <input
                type="date"
                value={summaryFrom}
                onChange={(e) => setSummaryFrom(e.target.value)}
                aria-label="Từ ngày"
                className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-gray-900"
              />
              <span className="text-xs text-gray-400">→</span>
              <input
                type="date"
                value={summaryTo}
                onChange={(e) => setSummaryTo(e.target.value)}
                aria-label="Đến ngày"
                className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-gray-900"
              />
            </div>
          </div>

          {summaryError && (
            <div className="mx-5 my-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
              {summaryError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-[820px] w-full text-left text-xs">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-white/[0.02] dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3">Chi nhánh</th>
                  <th className="px-4 py-3 text-right">{revenueLabel}</th>
                  <th className="px-4 py-3 text-right">Đơn hàng</th>
                  <th className="px-4 py-3 text-right">Giá trị kho</th>
                  <th className="px-4 py-3 text-right">Thu / Chi (Quỹ)</th>
                  <th className="px-4 py-3 text-center">Món ăn</th>
                  <th className="px-4 py-3 text-center">Nhân sự</th>
                  <th className="px-5 py-3 text-right">Phiên làm việc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/[0.05]">
                {isLoadingSummary && branchSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-gray-400">
                      Đang tải số liệu so sánh các chi nhánh...
                    </td>
                  </tr>
                ) : branchSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-gray-400">
                      Chưa có số liệu tổng hợp trong khoảng thời gian đã chọn.
                    </td>
                  </tr>
                ) : (
                  branchSummaries.map((item, index) => {
                    const bId = item.branchId || item.id || item.branch?.id || "";
                    const matched = branches.find((b) => b.id === bId);
                    const bName =
                      item.name ||
                      item.branch?.name ||
                      matched?.name ||
                      bId ||
                      `Chi nhánh ${index + 1}`;
                    const bCode = item.code || item.branch?.code || matched?.code || "";
                    const cashbook = extractCashbook(item);
                    const isActiveSession = Boolean(bId) && bId === currentBranchId;
                    const displayRev = extractDisplayRevenue(item, revenueMode);

                    return (
                      <tr
                        key={`${bId || bCode || "summary"}-${index}`}
                        className="hover:bg-amber-50/30 dark:hover:bg-white/[0.02]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-gray-900 dark:text-white">{bName}</div>
                          {bCode && <span className="text-[11px] text-gray-400">{bCode}</span>}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(displayRev)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-gray-800 dark:text-gray-200">
                          {extractOrderCount(item).toLocaleString("vi-VN")} đơn
                        </td>
                        <td className="px-4 py-3.5 text-right text-gray-700 dark:text-gray-300">
                          <div>{formatCurrency(extractInventoryValue(item))}</div>
                          {extractInventoryItemCount(item) > 0 && (
                            <span className="text-[11px] text-gray-400">
                              {extractInventoryItemCount(item)} mặt hàng
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="font-semibold text-gray-800 dark:text-gray-200">
                            {formatCurrency(cashbook.balance)}
                          </div>
                          <div className="text-[11px] text-gray-400">
                            +{formatCurrency(cashbook.income)} / -{formatCurrency(cashbook.expense)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center font-medium text-gray-700 dark:text-gray-300">
                          {extractMenuCount(item)}
                        </td>
                        <td className="px-4 py-3.5 text-center font-medium text-gray-700 dark:text-gray-300">
                          {extractEmployeeCount(item) || matched?.employeeCount || 0}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {canManageBranches && matched ? (
                            <button
                              type="button"
                              disabled={isActiveSession || isSwitching || matched.status !== "ACTIVE"}
                              onClick={() => void handleSwitchActiveBranch(matched)}
                              className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${isActiveSession
                                ? "bg-amber-500 text-white"
                                : "border border-gray-200 text-gray-700 hover:border-amber-400 hover:text-amber-600 disabled:opacity-50 dark:border-white/10 dark:text-gray-300"
                                }`}
                            >
                              {isActiveSession ? "✓ Đang làm việc" : "Chuyển tới"}
                            </button>
                          ) : matched ? (
                            <button
                              type="button"
                              onClick={() => void handleOpenDetailModal(matched)}
                              className="rounded-lg border border-gray-200 px-3 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/5"
                            >
                              Xem chi tiết
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void refreshBranches()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Control bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-gray-100 p-1 dark:bg-white/[0.04]">
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === "ALL"
              ? "bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-white"
              : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              }`}
          >
            Tất cả ({branches.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("ACTIVE")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === "ACTIVE"
              ? "bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-white"
              : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              }`}
          >
            Đang hoạt động ({summary.active})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("INACTIVE")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${statusFilter === "INACTIVE"
              ? "bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-white"
              : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              }`}
          >
            Tạm dừng ({summary.inactive})
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-64">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">⌕</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã, tên, địa chỉ, SĐT..."
              className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-xs text-gray-800 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-500/10 dark:border-white/[0.08] dark:bg-gray-900 dark:text-white/90"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              void refreshBranches();
              void loadSummaries();
            }}
            disabled={isLoading || isLoadingSummary}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-gray-200"
          >
            {isLoading || isLoadingSummary ? "Đang tải..." : "Làm mới"}
          </button>

          {canManageBranches && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-xs font-bold text-white shadow-sm transition hover:from-amber-600 hover:to-orange-600 active:scale-95"
            >
              <span>➕</span> Thêm Chi Nhánh
            </button>
          )}
        </div>
      </div>

      {/* Branch Cards */}
      {isLoading && branches.length === 0 ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
          <span className="ml-3 text-sm text-gray-500 dark:text-gray-400">
            Đang tải danh sách chi nhánh...
          </span>
        </div>
      ) : filteredBranches.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 py-16 text-center dark:border-gray-800">
          <span className="mb-3 text-4xl">🏢</span>
          <p className="text-base font-semibold text-gray-700 dark:text-gray-300">
            {branches.length === 0 ? "Chưa có chi nhánh nào" : "Không tìm thấy chi nhánh phù hợp"}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {branches.length === 0
              ? "Hãy bấm \"Thêm Chi Nhánh\" để khởi tạo chi nhánh đầu tiên."
              : "Vui lòng thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái."}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredBranches.map((branch, index) => {
            const isCurrentlySelected = currentBranchId === branch.id;
            const isDeleting = deletingBranchId === branch.id;
            const bSummary = summaryByBranchId.get(branch.id);

            return (
              <div
                key={branch.id || `${branch.code || "branch"}-${index}`}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 shadow-xs transition hover:shadow-md dark:bg-white/[0.02] ${isCurrentlySelected
                  ? "border-amber-500 ring-2 ring-amber-500/20 dark:border-amber-500"
                  : "border-gray-200 dark:border-white/[0.06]"
                  }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-700 dark:bg-white/10 dark:text-gray-300">
                        {branch.code}
                      </span>
                      {branch.isHeadquarters && (
                        <span className="rounded-lg bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                          ★ Trụ sở chính
                        </span>
                      )}
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${branch.status === "ACTIVE"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                        : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                        }`}
                    >
                      {branch.status === "ACTIVE" ? "🟢 Hoạt động" : "⚪ Tạm dừng"}
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-bold text-gray-900 dark:text-white">
                    {branch.name}
                  </h3>

                  <div className="mt-3 space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 text-gray-400">🏠</span>
                      <span className="line-clamp-2">{branch.address || "Chưa cập nhật địa chỉ"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 text-gray-400">📞</span>
                      <span>{branch.phone || "Chưa cập nhật SĐT"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 text-gray-400">👤</span>
                      <span>
                        Quản lý: <strong>{branch.managerName || "Chưa phân công"}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 dark:border-white/[0.05]">
                    <div className="rounded-xl bg-gray-50 p-2 dark:bg-white/[0.02]">
                      <p className="text-[10px] text-gray-400">Số bàn</p>
                      <p className="mt-0.5 text-xs font-bold text-gray-800 dark:text-gray-200">
                        {branch.tableCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-gray-50 p-2 dark:bg-white/[0.02]">
                      <p className="text-[10px] text-gray-400">Nhân viên</p>
                      <p className="mt-0.5 text-xs font-bold text-gray-800 dark:text-gray-200">
                        {branch.employeeCount ?? (bSummary ? extractEmployeeCount(bSummary) : 0)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 p-2 dark:bg-emerald-500/10">
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-300">
                        {revenueMode === "day" ? "Doanh thu ngày" : revenueMode === "month" ? "Doanh thu tháng" : "Doanh thu"}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {bSummary ? formatCurrency(extractDisplayRevenue(bSummary, revenueMode)) : "—"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-white/[0.05]">
                  {canManageBranches ? (
                    <button
                      type="button"
                      disabled={isCurrentlySelected || isSwitching || branch.status !== "ACTIVE"}
                      onClick={() => void handleSwitchActiveBranch(branch)}
                      className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${isCurrentlySelected
                        ? "bg-amber-500 text-white shadow-xs"
                        : "border border-gray-200 bg-white text-gray-700 hover:border-amber-400 hover:text-amber-600 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-300"
                        }`}
                    >
                      {isCurrentlySelected ? "✓ Đang làm việc" : "Chuyển làm việc"}
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-gray-400">
                      {isCurrentlySelected ? "✓ Chi nhánh của bạn" : ""}
                    </span>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleOpenDetailModal(branch)}
                      className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/5"
                    >
                      Chi tiết
                    </button>

                    {canManageBranches && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(branch)}
                          title="Chỉnh sửa chi nhánh"
                          aria-label={`Chỉnh sửa chi nhánh ${branch.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-blue-50 hover:text-blue-600 dark:text-gray-400 dark:hover:bg-blue-500/10"
                        >
                          <PencilIcon />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(branch)}
                          disabled={isDeleting}
                          title="Xóa chi nhánh"
                          aria-label={`Xóa chi nhánh ${branch.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-red-500/10"
                        >
                          <TrashBinIcon />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Chi Tiết & Thống Kê Chi Nhánh */}
      <Modal isOpen={isDetailOpen} onClose={() => setIsDetailOpen(false)} className="max-w-[560px] p-5 sm:p-7">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Chi Tiết &amp; Số Liệu Chi Nhánh
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Kỳ thống kê: {summaryFrom} → {summaryTo}
              </p>
            </div>
            {detailBranch && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${detailBranch.status === "ACTIVE"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                  : "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300"
                  }`}
              >
                {detailBranch.status === "ACTIVE" ? "Đang hoạt động" : "Tạm dừng"}
              </span>
            )}
          </div>

          {isLoadingDetail && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Đang đồng bộ thông tin và số liệu chi tiết từ API...
            </p>
          )}
          {detailError && (
            <p className="rounded-lg bg-red-50 p-3 text-xs text-red-600 dark:bg-red-500/10 dark:text-red-400">
              {detailError}
            </p>
          )}

          {detailSummary && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">{revenueLabel}</p>
                <p className="mt-1 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(extractDisplayRevenue(detailSummary, revenueMode))}
                </p>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-white/[0.06] dark:bg-white/[0.03]">
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Đơn hàng</p>
                <p className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                  {extractOrderCount(detailSummary).toLocaleString("vi-VN")} đơn
                </p>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-white/[0.06] dark:bg-white/[0.03]">
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Giá trị kho</p>
                <p className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                  {formatCurrency(extractInventoryValue(detailSummary))}
                </p>
                {extractInventoryItemCount(detailSummary) > 0 && (
                  <p className="mt-0.5 text-[10px] text-gray-400">
                    {extractInventoryItemCount(detailSummary)} mặt hàng
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-white/[0.06] dark:bg-white/[0.03]">
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Quỹ thu chi</p>
                <p className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                  {formatCurrency(extractCashbook(detailSummary).balance)}
                </p>
                <p className="mt-0.5 text-[10px] text-gray-400">
                  +{formatCurrency(extractCashbook(detailSummary).income)} / -{formatCurrency(extractCashbook(detailSummary).expense)}
                </p>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-white/[0.06] dark:bg-white/[0.03]">
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Số món thực đơn</p>
                <p className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                  {extractMenuCount(detailSummary)} món
                </p>
              </div>
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-white/[0.06] dark:bg-white/[0.03]">
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Nhân sự</p>
                <p className="mt-1 text-sm font-bold text-gray-900 dark:text-white">
                  {extractEmployeeCount(detailSummary) || detailBranch?.employeeCount || 0} người
                </p>
              </div>
            </div>
          )}

          {detailBranch && (
            <div className="space-y-2.5 rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-xs dark:border-white/[0.06] dark:bg-white/[0.02]">
              <DetailRow label="Mã chi nhánh" value={detailBranch.code} strong />
              <DetailRow label="Tên chi nhánh" value={detailBranch.name} strong />
              <DetailRow
                label="Loại cơ sở"
                value={detailBranch.isHeadquarters ? "★ Trụ sở chính" : "Chi nhánh"}
              />
              <DetailRow label="Số bàn phục vụ" value={`${detailBranch.tableCount ?? 0} bàn`} />
              <DetailRow label="Số nhân viên" value={`${detailBranch.employeeCount ?? 0} người`} />
              <DetailRow label="Địa chỉ" value={detailBranch.address || "—"} />
              <DetailRow label="Số điện thoại" value={detailBranch.phone || "—"} />
              <DetailRow label="Quản lý trưởng" value={detailBranch.managerName || "—"} />
              <DetailRow label="Ngày tạo" value={formatDateTime(detailBranch.createdAt)} />
              <DetailRow label="Cập nhật lần cuối" value={formatDateTime(detailBranch.updatedAt)} />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            {canManageBranches && detailBranch && (
              <button
                type="button"
                onClick={() => {
                  setIsDetailOpen(false);
                  handleOpenEditModal(detailBranch);
                }}
                className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              >
                Chỉnh sửa
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsDetailOpen(false)}
              className="rounded-xl border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"
            >
              Đóng
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Thêm / Sửa Chi Nhánh */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} className="max-w-[560px] p-5 sm:p-7">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              {editingBranch ? "Chỉnh Sửa Chi Nhánh" : "Thêm Chi Nhánh Mới"}
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Mã chi nhánh không được trùng trong hệ thống; tối đa một trụ sở chính.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
              Mã chi nhánh *
              <input
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="VD: CN-02"
                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs uppercase dark:border-white/10 dark:bg-gray-900"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
              Trạng thái
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as BranchStatus })}
                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs dark:border-white/10 dark:bg-gray-900"
              >
                <option value="ACTIVE">Hoạt động (ACTIVE)</option>
                <option value="INACTIVE">Tạm dừng (INACTIVE)</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-gray-300 sm:col-span-2">
              Tên chi nhánh *
              <input
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="VD: Chi nhánh 2 - Cầu Giấy"
                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs dark:border-white/10 dark:bg-gray-900"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-gray-300 sm:col-span-2">
              Địa chỉ
              <input
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Số nhà, tên đường, phường/xã, quận/huyện..."
                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs dark:border-white/10 dark:bg-gray-900"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
              Số điện thoại
              <input
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="VD: 0901234567"
                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs dark:border-white/10 dark:bg-gray-900"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
              Số bàn phục vụ
              <input
                type="number"
                min="0"
                step="1"
                value={formData.tableCount}
                onChange={(e) => setFormData({ ...formData, tableCount: e.target.value })}
                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs dark:border-white/10 dark:bg-gray-900"
              />
            </label>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="block space-y-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
                <span>Quản lý trưởng (Tài khoản Manager)</span>
                <select
                  value={selectedManagerId}
                  disabled={isLoadingManagers}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedManagerId(nextId);
                    if (!nextId) {
                      setFormData({ ...formData, managerName: "" });
                      return;
                    }
                    if (nextId === "__CUSTOM__") {
                      setFormData({ ...formData, managerName: editingBranch?.managerName || formData.managerName });
                      return;
                    }
                    const picked = managerAccounts.find((m) => m.id === nextId);
                    setFormData({ ...formData, managerName: picked?.name || "" });
                  }}
                  className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs font-medium dark:border-white/10 dark:bg-gray-900"
                >
                  <option value="">
                    {isLoadingManagers ? "Đang tải danh sách tài khoản Manager..." : "-- Chưa phân công quản lý --"}
                  </option>
                  {selectedManagerId === "__CUSTOM__" && formData.managerName && (
                    <option value="__CUSTOM__">
                      Hiện tại: {formData.managerName} (chưa liên kết tài khoản Manager)
                    </option>
                  )}
                  {managerAccounts.map((manager) => {
                    const currentAssignedBranch =
                      branches.find((b) => b.id === manager.branchId)?.name || manager.branchName;
                    return (
                      <option key={manager.id} value={manager.id}>
                        {manager.name}
                        {manager.email ? ` (${manager.email})` : ""}
                        {currentAssignedBranch ? ` — ${currentAssignedBranch}` : " — Chưa gán chi nhánh"}
                        {manager.status === "INACTIVE" ? " [Tạm dừng]" : ""}
                      </option>
                    );
                  })}
                </select>
              </label>

              {selectedManagerId && selectedManagerId !== "__CUSTOM__" && (
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-gray-600 dark:text-gray-400">
                  <input
                    type="checkbox"
                    checked={syncManagerBranch}
                    onChange={(e) => setSyncManagerBranch(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-gray-300 text-amber-500 focus:ring-amber-400"
                  />
                  <span>Tự động gán tài khoản Manager này làm việc tại chi nhánh này</span>
                </label>
              )}

              {!isLoadingManagers && managerAccounts.length === 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Chưa có tài khoản vai trò Manager.{" "}
                  <Link href="/employees/account" className="font-semibold underline hover:text-amber-700">
                    Tạo tài khoản Manager →
                  </Link>
                </p>
              )}
            </div>

            <div className="sm:col-span-2 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={formData.isHeadquarters}
                  onChange={(e) => setFormData({ ...formData, isHeadquarters: e.target.checked })}
                  className="h-4 w-4 rounded border-gray-300 text-amber-500 focus:ring-amber-400"
                />
                <span>
                  Đánh dấu là <strong>Trụ sở chính</strong>
                </span>
              </label>
              {existingHeadquarters && !formData.isHeadquarters && (
                <p className="mt-1 text-[11px] text-gray-400">
                  Trụ sở chính hiện tại: {existingHeadquarters.name} ({existingHeadquarters.code})
                </p>
              )}
            </div>
          </div>

          {formError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:from-amber-600 hover:to-orange-600 disabled:opacity-60"
            >
              {isSubmitting ? "Đang lưu..." : editingBranch ? "Cập Nhật" : "Tạo Chi Nhánh"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function DetailRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-gray-500 dark:text-gray-400">{label}</span>
      <span
        className={`text-right ${strong ? "font-bold text-gray-900 dark:text-white" : "text-gray-700 dark:text-gray-200"
          }`}
      >
        {value}
      </span>
    </div>
  );
}
