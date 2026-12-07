"use client";

import { useSidebar } from "@/context/SidebarContext";
import { useAuth } from "@/context/AuthContext";
import { useBranch } from "@/context/BranchContext";
import { markAllCacheStale, subscribeColdStartStatus } from "@/lib/apiConfig";
import AppHeader from "@/layout/AppHeader";
import AppSidebar from "@/layout/AppSidebar";
import Backdrop from "@/layout/Backdrop";
import { useRouter, usePathname } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isExpanded, isHovered, isMobileOpen, refreshKey } = useSidebar();
  const { branchSwitchVersion } = useBranch();
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);
  const [isWakingServer, setIsWakingServer] = useState(false);

  useEffect(() => subscribeColdStartStatus(setIsWakingServer), []);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      markAllCacheStale();
    }
  }, [pathname]);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/signin");
    }
  }, [isLoading, user, router]);

  // Hiển thị trạng thái nạp dữ liệu mượt mà khi khôi phục phiên
  if (isLoading && !user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold text-2xl shadow-lg shadow-amber-500/25 animate-bounce">
            🥢
          </div>
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400 animate-pulse">
            {isWakingServer
              ? "Đang khởi động máy chủ dữ liệu (có thể mất 30–60 giây)..."
              : "Đang kiểm tra phiên làm việc..."}
          </p>
        </div>
      </div>
    );
  }

  // Không render shell quản trị khi chưa xác thực (chờ router.replace("/signin"))
  if (!user) {
    return null;
  }

  // Dynamic class for main content margin based on sidebar state
  const mainContentMargin = isMobileOpen
    ? "ml-0"
    : isExpanded || isHovered
    ? "lg:ml-[290px]"
    : "lg:ml-[90px]";

  return (
    <div className="min-h-screen xl:flex">
      {/* Sidebar and Backdrop */}
      <AppSidebar />
      <Backdrop />
      {/* Main Content Area */}
      <div
        className={`flex-1 transition-all duration-300 ease-in-out ${mainContentMargin}`}
      >
        {/* Header */}
        <AppHeader />
        {/* Page Content */}
        <div key={`${pathname}-${refreshKey}-${branchSwitchVersion}`} className="p-4 mx-auto max-w-(--breakpoint-2xl) md:p-6">
          {isWakingServer && (
            <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 animate-ping" />
              <span>
                Máy chủ đang khởi động lần đầu (có thể mất 30–60 giây). Dữ liệu gần nhất đang được hiển thị tạm và sẽ tự động làm mới ngay khi máy chủ sẵn sàng.
              </span>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
