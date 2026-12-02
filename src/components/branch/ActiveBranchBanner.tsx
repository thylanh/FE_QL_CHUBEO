"use client";

import React from "react";
import Link from "next/link";
import { useBranch } from "@/context/BranchContext";
import { useAuth } from "@/context/AuthContext";

type ActiveBranchBannerProps = {
  scopeLabel: string;
};

export default function ActiveBranchBanner({ scopeLabel }: ActiveBranchBannerProps) {
  const { currentBranch } = useBranch();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const canViewBranches = isAdmin || user?.role === "MANAGER";

  const branchText = currentBranch
    ? `${currentBranch.name} (${currentBranch.code})`
    : user?.branchName || user?.branch?.name || "Chi nhánh hiện tại";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-amber-50/60 px-4 py-2.5 text-xs dark:border-amber-500/20 dark:bg-amber-500/[0.06]">
      <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
        <span className="text-sm">📍</span>
        <span>
          {scopeLabel}: <strong>{branchText}</strong>
        </span>
      </div>
      {canViewBranches && (
        <Link
          href="/branches"
          className="font-semibold text-amber-700 hover:underline dark:text-amber-300"
        >
          {isAdmin ? "So sánh & Chuyển chi nhánh →" : "Chi tiết chi nhánh →"}
        </Link>
      )}
    </div>
  );
}
