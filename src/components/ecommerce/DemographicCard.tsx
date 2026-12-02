"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MoreDotIcon } from "@/icons";
import { Dropdown } from "../ui/dropdown/Dropdown";
import { DropdownItem } from "../ui/dropdown/DropdownItem";
import { apiClient, API_ENDPOINTS } from "@/lib/apiConfig";
import { useBranch } from "@/context/BranchContext";
import { BestSellingItem } from "@/type/interface";

function formatCurrency(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value)}đ`;
}

export default function DemographicCard() {
  const { currentBranchId, currentBranch } = useBranch();
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<BestSellingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const url = API_ENDPOINTS.REPORTS.BEST_SELLING(undefined, undefined, currentBranchId);
    const cached = apiClient.getCached<BestSellingItem[]>(url);

    const loadBestSelling = async () => {
      if (cached) {
        setItems(cached.slice(0, 5));
        setIsLoading(false);
      } else {
        setIsLoading(true);
      }

      try {
        const res = await apiClient.reports.getBestSelling(undefined, undefined, currentBranchId);
        if (!isMounted) return;
        if (res.success && Array.isArray(res.data)) {
          setItems(res.data.slice(0, 5));
          setError(null);
        } else if (!cached) {
          setItems([]);
          setError(res.error || "Không thể tải danh sách món bán chạy.");
        }
      } catch {
        if (!isMounted) return;
        if (!cached) {
          setError("Không thể tải danh sách món bán chạy.");
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void loadBestSelling();
    return () => {
      isMounted = false;
    };
  }, [currentBranchId]);

  function toggleDropdown() {
    setIsOpen(!isOpen);
  }

  function closeDropdown() {
    setIsOpen(false);
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:p-6">
      <div className="mb-6 flex justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
            Món Ăn Bán Chạy Nhất 🏆
          </h3>
          <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">
            {currentBranch
              ? `Thống kê tại ${currentBranch.name}`
              : "Thống kê tỉ lệ gọi món tại Bún Đậu Chú Béo"}
          </p>
        </div>

        <div className="relative inline-block">
          <button onClick={toggleDropdown} className="dropdown-toggle">
            <MoreDotIcon className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-300" />
          </button>
          <Dropdown
            isOpen={isOpen}
            onClose={closeDropdown}
            className="w-44 p-2"
          >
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
            return (
              <div key={item.menuItemId || item.id || `${item.name}-${idx}`} className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-sm font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    #{idx + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-theme-sm font-semibold text-gray-800 dark:text-white/90">
                      {item.name}
                    </p>
                    <span className="block text-theme-xs text-gray-500 dark:text-gray-400">
                      {unitPrice !== undefined ? `Giá: ${formatCurrency(unitPrice)} • ` : ""}
                      Đã bán {soldQty.toLocaleString("vi-VN")} phần
                    </span>
                  </div>
                </div>
                {revenue !== undefined && (
                  <span className="shrink-0 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(revenue)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
