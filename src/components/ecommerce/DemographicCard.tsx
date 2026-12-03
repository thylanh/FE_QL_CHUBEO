"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { MoreDotIcon } from "@/icons";
import { Dropdown } from "../ui/dropdown/Dropdown";
import { DropdownItem } from "../ui/dropdown/DropdownItem";
import { apiClient, API_ENDPOINTS, normalizeTopDishesPayload } from "@/lib/apiConfig";
import { useAuth } from "@/context/AuthContext";
import { useBranch } from "@/context/BranchContext";
import type { BestSellingItem, Branch } from "@/type/interface";

function formatCurrency(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value)}đ`;
}

type DemographicCardProps = {
  initialItems?: BestSellingItem[] | null;
  initialBranch?: Pick<Branch, "id" | "code" | "name"> | null;
  isDashboardLoading?: boolean;
};

export default function DemographicCard({
  initialItems = null,
  initialBranch = null,
  isDashboardLoading = false,
}: DemographicCardProps) {
  const { user } = useAuth();
  const { currentBranchId, currentBranch } = useBranch();
  const canViewReports = user?.role === "ADMIN" || user?.role === "MANAGER";

  const [isOpen, setIsOpen] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [fetchedState, setFetchedState] = useState<{
    key: string;
    items: BestSellingItem[];
    branch: Pick<Branch, "id" | "code" | "name"> | null;
    error: string | null;
  } | null>(null);

  const requestKey = `${currentBranchId}-${refreshNonce}`;
  const usesInitial = Boolean(initialItems !== null && refreshNonce === 0);
  const waitingForDashboard = Boolean(isDashboardLoading && refreshNonce === 0 && initialItems === null);

  useEffect(() => {
    if (!canViewReports || usesInitial || waitingForDashboard) return;
    let isMounted = true;
    const url = API_ENDPOINTS.REPORTS.TOP_DISHES(undefined, undefined, currentBranchId, 5);
    const cachedRaw = apiClient.getCached<unknown>(url);
    const cachedParsed = cachedRaw ? normalizeTopDishesPayload(cachedRaw) : null;

    const loadTopDishes = async () => {
      if (cachedParsed && cachedParsed.items.length > 0 && isMounted) {
        setFetchedState({
          key: requestKey,
          items: cachedParsed.items.slice(0, 5),
          branch: cachedParsed.branch ?? null,
          error: null,
        });
      }

      try {
        let res = await apiClient.reports.getTopDishes(undefined, undefined, currentBranchId, 5);
        if (!res.success && res.status === 404) {
          const fallbackRes = await apiClient.reports.getBestSelling(undefined, undefined, currentBranchId, 5);
          if (fallbackRes.success && fallbackRes.data) {
            res = {
              ...fallbackRes,
              data: { items: fallbackRes.data, branch: null },
            };
          }
        }
        if (!isMounted) return;
        if (res.success && res.data) {
          setFetchedState({
            key: requestKey,
            items: res.data.items.slice(0, 5),
            branch: res.data.branch ?? null,
            error: null,
          });
        } else if (!cachedParsed) {
          setFetchedState({
            key: requestKey,
            items: [],
            branch: null,
            error: res.error || "Không thể tải danh sách món bán chạy.",
          });
        }
      } catch {
        if (!isMounted) return;
        if (!cachedParsed) {
          setFetchedState({
            key: requestKey,
            items: [],
            branch: null,
            error: "Không thể tải danh sách món bán chạy.",
          });
        }
      }
    };

    void loadTopDishes();
    return () => {
      isMounted = false;
    };
  }, [canViewReports, usesInitial, waitingForDashboard, requestKey, currentBranchId]);

  const items = usesInitial
    ? (initialItems ?? []).slice(0, 5)
    : fetchedState?.key === requestKey
      ? fetchedState.items
      : [];
  const resolvedBranch = usesInitial
    ? initialBranch
    : fetchedState?.key === requestKey
      ? fetchedState.branch
      : null;
  const error = usesInitial
    ? null
    : fetchedState?.key === requestKey
      ? fetchedState.error
      : null;
  const isLoading = canViewReports && !usesInitial
    ? fetchedState?.key !== requestKey
    : isDashboardLoading && initialItems === null;

  function toggleDropdown() {
    setIsOpen(!isOpen);
  }

  function closeDropdown() {
    setIsOpen(false);
  }

  if (!canViewReports) {
    return null;
  }

  const branchLabel = resolvedBranch?.name || currentBranch?.name;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:p-6">
      <div className="mb-6 flex justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
            Món Ăn Bán Chạy Nhất 🏆
          </h3>
          <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">
            {branchLabel
              ? `Thống kê tại ${branchLabel}`
              : "Thống kê tỉ lệ gọi món tại Bún Đậu Chú Béo"}
          </p>
        </div>

        <div className="relative inline-block">
          <button onClick={toggleDropdown} className="dropdown-toggle" aria-label="Tùy chọn">
            <MoreDotIcon className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-300" />
          </button>
          <Dropdown
            isOpen={isOpen}
            onClose={closeDropdown}
            className="w-44 p-2"
          >
            <DropdownItem
              onItemClick={() => {
                closeDropdown();
                setRefreshNonce((n) => n + 1);
              }}
              className="flex w-full rounded-lg text-left font-normal text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-300"
            >
              Làm mới dữ liệu
            </DropdownItem>
            <DropdownItem
              onItemClick={closeDropdown}
              className="flex w-full rounded-lg text-left font-normal text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-300"
            >
              <Link href="/reports" className="w-full">
                Xem báo cáo tháng
              </Link>
            </DropdownItem>
          </Dropdown>
        </div>
      </div>

      {isLoading && items.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">Đang tải dữ liệu món bán chạy...</p>
      ) : error && items.length === 0 ? (
        <p className="py-8 text-center text-sm text-red-500">{error}</p>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">Chưa có dữ liệu món bán chạy cho chi nhánh này.</p>
      ) : (
        <div className="space-y-4">
          {items.map((item, idx) => {
            const soldQty = item.quantity ?? item.totalQuantity ?? item.soldCount ?? 0;
            const unitPrice = item.price ?? item.unitPrice;
            const revenue = item.revenue ?? item.totalAmount;
            const pct =
              typeof item.percentage === "number" && Number.isFinite(item.percentage)
                ? Math.min(100, Math.max(0, Math.round(item.percentage)))
                : null;
            return (
              <div key={item.menuItemId || item.id || `${item.name}-${idx}`} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {item.image ? (
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-amber-50 dark:bg-amber-950/40">
                        <Image
                          src={item.image}
                          alt={item.name}
                          width={40}
                          height={40}
                          className="h-full w-full object-cover"
                          unoptimized
                        />
                      </div>
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-sm font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                        #{idx + 1}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-theme-sm font-semibold text-gray-800 dark:text-white/90">
                          {item.name}
                        </p>
                        {item.category && (
                          <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 dark:bg-white/10 dark:text-gray-400">
                            {item.category}
                          </span>
                        )}
                      </div>
                      <span className="block text-theme-xs text-gray-500 dark:text-gray-400">
                        {unitPrice !== undefined ? `Giá: ${formatCurrency(unitPrice)} • ` : ""}
                        Đã bán {soldQty.toLocaleString("vi-VN")} phần
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {revenue !== undefined && (
                      <span className="block text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(revenue)}
                      </span>
                    )}
                    {pct !== null && (
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        {pct}%
                      </span>
                    )}
                  </div>
                </div>
                {pct !== null && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
