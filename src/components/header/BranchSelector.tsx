"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useBranch } from "@/context/BranchContext";
import { useAuth } from "@/context/AuthContext";
import { ChevronDownIcon } from "@/icons";

export default function BranchSelector() {
  const { branches, currentBranchId, currentBranch, isLoading, isSwitching, switchBranch } = useBranch();
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const canSwitchBranch = user?.role === "ADMIN";
  const canViewBranchLink = user?.role === "ADMIN" || user?.role === "MANAGER";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = async (id: string) => {
    if (id === currentBranchId) {
      setIsOpen(false);
      return;
    }
    setSwitchError(null);
    const res = await switchBranch(id);
    if (res.success) {
      setIsOpen(false);
    } else {
      setSwitchError(res.error || "Không thể chuyển chi nhánh.");
    }
  };

  if (!canSwitchBranch) {
    const label = currentBranch?.name || user?.branchName || user?.branch?.name || "Chi nhánh của bạn";
    const badgeContent = (
      <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-xs dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
        <span className="text-sm">📍</span>
        <span className="max-w-[160px] truncate">{label}</span>
      </div>
    );

    return canViewBranchLink ? (
      <Link href="/branches" title="Xem thông tin chi nhánh">
        {badgeContent}
      </Link>
    ) : (
      badgeContent
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          setSwitchError(null);
          setIsOpen((prev) => !prev);
        }}
        disabled={isSwitching}
        className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-xs transition hover:border-amber-400 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200 dark:hover:border-amber-500/40 dark:hover:bg-gray-800"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <span className="text-sm">📍</span>
        <span className="max-w-[150px] truncate font-bold text-gray-900 dark:text-white sm:max-w-[200px]">
          {isSwitching
            ? "Đang chuyển..."
            : currentBranch?.name || user?.branchName || (isLoading ? "Đang tải..." : "Chọn chi nhánh")}
        </span>
        <ChevronDownIcon
          className={`h-4 w-4 text-gray-400 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-amber-500" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-gray-200 bg-white p-2 shadow-xl ring-1 ring-black/5 dark:border-gray-800 dark:bg-gray-900 sm:left-0 sm:right-auto">
          <div className="border-b border-gray-100 px-3 py-2 dark:border-gray-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Chuyển chi nhánh làm việc
            </p>
          </div>

          {switchError && (
            <p className="mx-2 mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
              {switchError}
            </p>
          )}

          <div className="mt-1 max-h-64 space-y-1 overflow-y-auto">
            {branches.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-gray-400">
                {isLoading ? "Đang tải danh sách chi nhánh..." : "Chưa có chi nhánh nào."}
              </p>
            ) : (
              branches.map((b, index) => {
                const isSelected = currentBranchId === b.id;
                const isInactive = b.status !== "ACTIVE";
                return (
                  <button
                    key={b.id || `${b.code || "branch"}-${index}`}
                    type="button"
                    disabled={isInactive || isSwitching}
                    onClick={() => void handleSelect(b.id)}
                    className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-start text-xs transition ${
                      isSelected
                        ? "bg-amber-50 font-bold text-amber-900 dark:bg-amber-500/15 dark:text-amber-300"
                        : isInactive
                          ? "cursor-not-allowed opacity-50 text-gray-400"
                          : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <span className="text-base">📍</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-gray-900 dark:text-white">
                          {b.name}
                        </span>
                        {b.isHeadquarters && (
                          <span className="shrink-0 rounded-sm bg-orange-100 px-1 py-0.2 text-[9px] font-bold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                            Trụ sở
                          </span>
                        )}
                        {isInactive && (
                          <span className="shrink-0 rounded-sm bg-gray-100 px-1 py-0.2 text-[9px] font-medium text-gray-500 dark:bg-white/10">
                            Tạm dừng
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-gray-400">
                        {b.address || b.code}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="text-xs text-amber-600 dark:text-amber-400">✓</span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-2 border-t border-gray-100 pt-2 dark:border-gray-800">
            <Link
              href="/branches"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-amber-600 transition hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
            >
              <span>📊</span> Tổng hợp chuỗi &amp; Quản lý chi nhánh
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
