"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  apiClient,
  API_ENDPOINTS,
  normalizeFinancialSummaryPayload,
  normalizeIndicatorsPayload,
} from "@/lib/apiConfig";
import { useBranch } from "@/context/BranchContext";
import ActiveBranchBanner from "@/components/branch/ActiveBranchBanner";
import type {
  FinancialSummaryResponse,
  FinancialSummaryRow,
  ReportIndicator,
  ReportIndicatorKind,
  SystemReportTargetKey,
  SystemReportTargets,
} from "@/type/interface";
import { useAuth } from "@/context/AuthContext";
import { PencilIcon, TrashBinIcon } from "@/icons";

const SYSTEM_TARGET_KEYS: ReadonlySet<string> = new Set<SystemReportTargetKey>([
  "REVENUE",
  "COGS",
  "GROSS_PROFIT",
  "PAYROLL",
  "CASHBOOK_EXPENSE",
  "NET_PROFIT",
]);

const DEFAULT_TARGETS: SystemReportTargets = {
  REVENUE: 100_000_000,
  COGS: 35_000_000,
  GROSS_PROFIT: 65_000_000,
  PAYROLL: 10_000_000,
  CASHBOOK_EXPENSE: 3_000_000,
  NET_PROFIT: 30_000_000,
};

const currency = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 0,
});

const formatCurrency = (amount: number) => `${currency.format(amount)} ₫`;
const formatSignedCurrency = (amount: number) =>
  amount < 0 ? `-${formatCurrency(Math.abs(amount))}` : formatCurrency(amount);
const formatEditableAmount = (amount?: number | null) =>
  typeof amount === "number" && Number.isFinite(amount)
    ? currency.format(Math.max(0, Math.round(amount)))
    : "0";
const parseDigitsAmount = (raw: string): number => {
  const digits = raw.replace(/\D/g, "");
  return digits === "" ? 0 : Number(digits);
};

const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const toMonthInput = (date: Date) => toDateInput(date).slice(0, 7);

function getMonthRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(year, monthNumber - 1, 1);
  const end = new Date(year, monthNumber, 0);
  return { from: toDateInput(start), to: toDateInput(end) };
}

function formatMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return month;
  return `Tháng ${monthNumber}/${year}`;
}

function ReportDonut({
  values,
}: {
  values: { label: string; value: number; color: string }[];
}) {
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const total = values.reduce((sum, item) => sum + item.value, 0);
  const activeLabel = hoveredSegment ?? selectedSegment;
  const activeSegment = values.find((item) => item.label === activeLabel && item.value > 0);
  const segments = values
    .filter((item) => item.value > 0)
    .reduce<{
      accumulated: number;
      items: { label: string; value: number; color: string; percentage: number; offset: number }[];
    }>(
      (result, item) => {
        const percentage = (item.value / total) * 100;
        return {
          accumulated: result.accumulated + percentage,
          items: [
            ...result.items,
            {
              ...item,
              percentage,
              offset: 100 - result.accumulated,
            },
          ],
        };
      },
      { accumulated: 0, items: [] }
    ).items;

  const toggleSegment = (label: string) => {
    setSelectedSegment((current) => (current === label ? null : label));
  };

  if (total <= 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex h-48 w-48 items-center justify-center rounded-full bg-gray-100 dark:bg-white/[0.06]">
          <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-white text-center dark:bg-gray-900">
            <span className="text-xs text-gray-500 dark:text-gray-400">Chưa có chi phí</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-2">
      <div className="relative mx-auto h-52 w-52">
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90" aria-label="Biểu đồ cơ cấu chi phí">
          <circle
            cx="21"
            cy="21"
            r="15.915"
            fill="transparent"
            stroke="currentColor"
            strokeWidth="8"
            className="text-gray-100 dark:text-white/[0.06]"
          />
          {segments.map((segment, index) => {
            const isActive = activeLabel === segment.label;
            const isDimmed = activeLabel !== null && !isActive;
            return (
              <circle
                key={segment.label}
                cx="21"
                cy="21"
                r="15.915"
                fill="transparent"
                stroke={segment.color}
                strokeWidth={isActive ? "10" : "8"}
                strokeDasharray={`${segment.percentage} ${100 - segment.percentage}`}
                strokeDashoffset={segment.offset}
                strokeLinecap="butt"
                role="button"
                tabIndex={0}
                aria-label={`${segment.label}: ${formatCurrency(segment.value)}, ${segment.percentage.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`}
                aria-pressed={selectedSegment === segment.label}
                onMouseEnter={() => setHoveredSegment(segment.label)}
                onMouseLeave={() => setHoveredSegment(null)}
                onFocus={() => setHoveredSegment(segment.label)}
                onBlur={() => setHoveredSegment(null)}
                onClick={() => toggleSegment(segment.label)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleSegment(segment.label);
                  }
                }}
                className="report-donut-segment cursor-pointer outline-none focus-visible:drop-shadow-[0_0_3px_rgba(15,23,42,0.65)]"
                style={{
                  opacity: isDimmed ? 0.32 : 1,
                  filter: isActive ? `drop-shadow(0 1px 3px ${segment.color}88)` : "none",
                  animationDelay: `${index * 100}ms`,
                }}
              />
            );
          })}
        </svg>
        <div aria-live="polite" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {activeSegment?.label ?? "Tổng chi phí"}
          </span>
          <span className="mt-1 max-w-full text-sm font-bold text-gray-900 dark:text-white">
            {formatCurrency(activeSegment?.value ?? total)}
          </span>
          {activeSegment && (
            <span className="mt-0.5 text-xs font-medium text-gray-400">
              {((activeSegment.value / total) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%
            </span>
          )}
        </div>
      </div>
      <div className="space-y-3">
        {values
          .filter((item) => item.value > 0)
          .map((item) => (
            <button
              key={item.label}
              type="button"
              aria-pressed={selectedSegment === item.label}
              onMouseEnter={() => setHoveredSegment(item.label)}
              onMouseLeave={() => setHoveredSegment(null)}
              onFocus={() => setHoveredSegment(item.label)}
              onBlur={() => setHoveredSegment(null)}
              onClick={() => toggleSegment(item.label)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                activeLabel === item.label
                  ? "bg-gray-50 dark:bg-white/[0.06]"
                  : activeLabel
                    ? "opacity-45 hover:opacity-80"
                    : "hover:bg-gray-50 dark:hover:bg-white/[0.04]"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-4 ring-black/[0.03] dark:ring-white/[0.04]"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate text-sm text-gray-600 dark:text-gray-300">{item.label}</span>
              </div>
              <div className="text-right">
                <p className="whitespace-nowrap text-sm font-semibold text-gray-800 dark:text-white/90">
                  {formatCurrency(item.value)}
                </p>
                <p className="text-xs text-gray-400">
                  {((item.value / total) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%
                </p>
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}

export default function MonthlyReport() {
  const { user } = useAuth();
  const { currentBranchId } = useBranch();
  const canViewReport = user?.role === "ADMIN" || user?.role === "MANAGER";

  const [month, setMonth] = useState(toMonthInput(new Date()));
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [summaryData, setSummaryData] = useState<FinancialSummaryResponse | null>(null);
  const [indicatorsList, setIndicatorsList] = useState<ReportIndicator[]>([]);
  const [savedTargets, setSavedTargets] = useState<SystemReportTargets>(DEFAULT_TARGETS);
  const [targets, setTargets] = useState<SystemReportTargets>(DEFAULT_TARGETS);
  const [targetsDirty, setTargetsDirty] = useState(false);
  const [isEditingTargets, setIsEditingTargets] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [targetError, setTargetError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSavingTargets, setIsSavingTargets] = useState(false);

  // Form thêm/sửa chỉ tiêu mới
  const [isIndicatorFormOpen, setIsIndicatorFormOpen] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState<ReportIndicator | null>(null);
  const [indName, setIndName] = useState("");
  const [indKind, setIndKind] = useState<ReportIndicatorKind>("EXPENSE");
  const [indActual, setIndActual] = useState("");
  const [indTarget, setIndTarget] = useState("");
  const [indError, setIndError] = useState<string | null>(null);
  const [isSubmittingIndicator, setIsSubmittingIndicator] = useState(false);
  const [deletingIndicatorId, setDeletingIndicatorId] = useState<string | null>(null);

  const effectiveRange = useMemo(() => {
    const defaultRange = getMonthRange(month);
    return {
      from: customFrom || defaultRange.from,
      to: customTo || defaultRange.to,
    };
  }, [month, customFrom, customTo]);

  const loadReportData = useCallback(async () => {
    if (!canViewReport) {
      setIsLoading(false);
      return;
    }
    if (effectiveRange.from > effectiveRange.to) {
      setError("Ngày bắt đầu không được sau ngày kết thúc.");
      setIsLoading(false);
      return;
    }

    const summaryUrl = API_ENDPOINTS.REPORTS.FINANCIAL_SUMMARY({
      month,
      from: effectiveRange.from,
      to: effectiveRange.to,
      branchId: currentBranchId,
    });
    const indicatorsUrl = API_ENDPOINTS.REPORTS.INDICATORS(month, currentBranchId);
    const cachedSummaryRaw = apiClient.getCached<unknown>(summaryUrl);
    const cachedIndicatorsRaw = apiClient.getCached<unknown>(indicatorsUrl);

    if (cachedSummaryRaw !== undefined) {
      const parsedSummary = normalizeFinancialSummaryPayload(cachedSummaryRaw, month);
      const parsedIndicators = cachedIndicatorsRaw
        ? normalizeIndicatorsPayload(cachedIndicatorsRaw, month)
        : null;
      const mergedTargets: SystemReportTargets = {
        ...DEFAULT_TARGETS,
        ...parsedIndicators?.targets,
        ...parsedSummary.targets,
      };
      setSummaryData(parsedSummary);
      setIndicatorsList(parsedIndicators?.indicators ?? parsedSummary.customIndicators);
      setSavedTargets(mergedTargets);
      setTargets(mergedTargets);
      setTargetsDirty(false);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }

    setError(null);
    try {
      const [summaryRes, indicatorsRes] = await Promise.all([
        apiClient.reports.getFinancialSummary({
          month,
          from: effectiveRange.from,
          to: effectiveRange.to,
          branchId: currentBranchId,
        }),
        apiClient.reports.getIndicators(month, currentBranchId),
      ]);

      if (!summaryRes.success && !indicatorsRes.success) {
        if (cachedSummaryRaw === undefined) {
          setError(summaryRes.error || indicatorsRes.error || "Không thể tải báo cáo tài chính.");
        }
        return;
      }

      const nextSummary = summaryRes.success && summaryRes.data ? summaryRes.data : null;
      const nextIndicators = indicatorsRes.success && indicatorsRes.data ? indicatorsRes.data : null;

      if (nextSummary) {
        setSummaryData(nextSummary);
      }
      const mergedTargets: SystemReportTargets = {
        ...DEFAULT_TARGETS,
        ...nextIndicators?.targets,
        ...nextSummary?.targets,
      };
      setIndicatorsList(nextIndicators?.indicators ?? nextSummary?.customIndicators ?? []);
      setSavedTargets(mergedTargets);
      setTargets(mergedTargets);
      setTargetsDirty(false);
    } catch (loadError) {
      if (cachedSummaryRaw === undefined) {
        setError(loadError instanceof Error ? loadError.message : "Đã xảy ra lỗi khi tải báo cáo.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [canViewReport, month, effectiveRange.from, effectiveRange.to, currentBranchId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadReportData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadReportData, reloadKey]);

  const indicatorById = useMemo(() => {
    const map = new Map<string, ReportIndicator>();
    for (const ind of indicatorsList) {
      if (ind.id) map.set(ind.id, ind);
    }
    return map;
  }, [indicatorsList]);

  const displayRows: FinancialSummaryRow[] = useMemo(() => {
    const baseRows = summaryData?.rows ? [...summaryData.rows] : [];
    const existingIds = new Set(
      baseRows.map((r) => r.id || r.key).filter((id): id is string => Boolean(id))
    );

    const extraCustomRows: FinancialSummaryRow[] = indicatorsList
      .filter((ind) => ind.id && !existingIds.has(ind.id))
      .map((ind) => {
        const targetVal = Number.isFinite(Number(ind.target)) ? Number(ind.target) : null;
        const actualVal = Number(ind.actual) || 0;
        const pct =
          ind.completionPercent ??
          (targetVal && targetVal > 0 ? (actualVal / targetVal) * 100 : null);
        const diff =
          ind.difference ?? (targetVal !== null ? actualVal - targetVal : null);
        return {
          id: ind.id,
          key: ind.id,
          name: ind.name,
          kind: ind.kind,
          isSystem: false,
          isCustom: true,
          actual: actualVal,
          target: targetVal,
          completionPercent: pct,
          difference: diff,
        };
      });

    if (extraCustomRows.length === 0) return baseRows;

    const profitIdx = baseRows.findIndex((r) => r.key === "NET_PROFIT");
    if (profitIdx >= 0) {
      return [
        ...baseRows.slice(0, profitIdx),
        ...extraCustomRows,
        ...baseRows.slice(profitIdx),
      ];
    }
    return [...baseRows, ...extraCustomRows];
  }, [summaryData?.rows, indicatorsList]);

  const expenseChartValues = useMemo(() => {
    if (summaryData?.expenseBreakdown && summaryData.expenseBreakdown.length > 0) {
      return summaryData.expenseBreakdown;
    }
    return [];
  }, [summaryData?.expenseBreakdown]);

  const updateTarget = (key: SystemReportTargetKey, rawValue: string) => {
    const parsed = parseDigitsAmount(rawValue);
    setTargets((prev) => ({ ...prev, [key]: parsed }));
    setTargetsDirty(true);
    setTargetError(null);
    setNotice(null);
  };

  const handleCancelEditTargets = () => {
    setTargets(savedTargets);
    setTargetsDirty(false);
    setIsEditingTargets(false);
    setTargetError(null);
  };

  const handleSaveTargets = async () => {
    setIsSavingTargets(true);
    setTargetError(null);
    setNotice(null);
    try {
      const res = await apiClient.reports.saveTargets(targets, month, currentBranchId);
      if (!res.success) {
        setTargetError(res.error || "Không thể lưu mục tiêu lên máy chủ.");
        return;
      }
      setSavedTargets(targets);
      setTargetsDirty(false);
      setIsEditingTargets(false);
      setNotice(`Đã lưu mục tiêu chỉ tiêu hệ thống cho ${formatMonth(month)}.`);
      setReloadKey((k) => k + 1);
    } catch {
      setTargetError("Lỗi kết nối máy chủ khi lưu mục tiêu.");
    } finally {
      setIsSavingTargets(false);
    }
  };

  const openCreateIndicatorForm = () => {
    setEditingIndicator(null);
    setIndName("");
    setIndKind("EXPENSE");
    setIndActual("");
    setIndTarget("");
    setIndError(null);
    setNotice(null);
    setIsIndicatorFormOpen(true);
  };

  const openEditIndicatorForm = (indicator: ReportIndicator) => {
    setEditingIndicator(indicator);
    setIndName(indicator.name);
    setIndKind(indicator.kind === "INCOME" ? "INCOME" : "EXPENSE");
    setIndActual(formatEditableAmount(indicator.actual));
    setIndTarget(formatEditableAmount(indicator.target));
    setIndError(null);
    setNotice(null);
    setIsIndicatorFormOpen(true);
  };

  const handleSubmitIndicator = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = indName.trim();
    const parsedActual = indActual.trim() === "" ? 0 : parseDigitsAmount(indActual);
    const parsedTarget = indTarget.trim() === "" ? 0 : parseDigitsAmount(indTarget);

    if (!trimmedName) {
      setIndError("Vui lòng nhập tên chỉ tiêu (VD: Mặt bằng, Điện nước...).");
      return;
    }
    if (!Number.isFinite(parsedActual) || parsedActual < 0 || !Number.isFinite(parsedTarget) || parsedTarget < 0) {
      setIndError("Số tiền thực tế và mục tiêu phải là số không âm.");
      return;
    }

    setIsSubmittingIndicator(true);
    setIndError(null);
    setNotice(null);

    try {
      const res = editingIndicator
        ? await apiClient.reports.updateIndicator(editingIndicator.id, {
            name: trimmedName,
            kind: indKind,
            month,
            actual: parsedActual,
            target: parsedTarget,
          })
        : await apiClient.reports.createIndicator({
            name: trimmedName,
            kind: indKind,
            month,
            actual: parsedActual,
            target: parsedTarget,
            ...(currentBranchId ? { branchId: currentBranchId } : {}),
          });

      if (!res.success) {
        setIndError(res.error || "Không thể lưu chỉ tiêu.");
        return;
      }

      setIsIndicatorFormOpen(false);
      setEditingIndicator(null);
      setNotice(
        editingIndicator
          ? `Đã cập nhật chỉ tiêu "${trimmedName}".`
          : `Đã thêm chỉ tiêu "${trimmedName}".`
      );
      setReloadKey((k) => k + 1);
    } catch {
      setIndError("Lỗi kết nối máy chủ khi lưu chỉ tiêu.");
    } finally {
      setIsSubmittingIndicator(false);
    }
  };

  const handleDeleteIndicator = async (id: string, name: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa chỉ tiêu "${name}"?`)) {
      return;
    }
    setDeletingIndicatorId(id);
    setTargetError(null);
    setNotice(null);
    try {
      const res = await apiClient.reports.deleteIndicator(id);
      if (!res.success) {
        setTargetError(res.error || "Không thể xóa chỉ tiêu.");
        return;
      }
      if (editingIndicator?.id === id) {
        setIsIndicatorFormOpen(false);
        setEditingIndicator(null);
      }
      setNotice(`Đã xóa chỉ tiêu "${name}".`);
      setReloadKey((k) => k + 1);
    } catch {
      setTargetError("Lỗi kết nối khi xóa chỉ tiêu.");
    } finally {
      setDeletingIndicatorId(null);
    }
  };

  if (!canViewReport) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
      >
        Bạn không có quyền truy cập báo cáo.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ActiveBranchBanner scopeLabel="Dữ liệu báo cáo tháng" />
      <section
        className="relative isolate overflow-hidden rounded-3xl px-6 py-7 text-white shadow-xl sm:px-8"
        style={{
          background: "linear-gradient(120deg, #047857 0%, #0f766e 45%, #3730a3 100%)",
          color: "#ffffff",
        }}
      >
        <div
          className="pointer-events-none absolute -right-16 -top-24 h-80 w-80 rounded-full blur-3xl"
          style={{ background: "rgba(45, 212, 191, 0.25)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full blur-3xl"
          style={{ background: "rgba(129, 140, 248, 0.25)" }}
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: "rgba(255,255,255,0.16)",
                borderColor: "rgba(255,255,255,0.25)",
                color: "#ecfdf5",
              }}
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-lime-300" />
              Báo cáo vận hành
            </span>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Báo cáo &amp; thống kê
            </h1>

            <p className="mt-2 text-sm" style={{ color: "#d1fae5" }}>
              Tổng hợp doanh thu, giá vốn, lương, thu chi, các chỉ tiêu phát sinh và tồn kho từ máy chủ.
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white">
                📊 Doanh thu
              </span>
              <span className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white">
                💰 Chi phí &amp; Chỉ tiêu
              </span>
              <span className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white">
                📦 Tồn kho
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-semibold" style={{ color: "#ffffff" }}>
              <span className="mb-1.5 block">📅 Tháng báo cáo</span>
              <input
                type="month"
                value={month}
                onChange={(event) => {
                  const nextMonth = event.target.value || toMonthInput(new Date());
                  setMonth(nextMonth);
                  setCustomFrom("");
                  setCustomTo("");
                }}
                className="block h-11 w-full rounded-xl border px-3 text-sm font-semibold outline-none transition focus:ring-4"
                style={{
                  backgroundColor: "#ffffff",
                  color: "#134e4a",
                  borderColor: "#ccfbf1",
                  colorScheme: "light",
                }}
              />
            </label>
            <label className="block text-xs font-semibold" style={{ color: "#ffffff" }}>
              <span className="mb-1.5 block">Từ ngày (tùy chọn)</span>
              <input
                type="date"
                value={customFrom || effectiveRange.from}
                onChange={(event) => setCustomFrom(event.target.value)}
                className="block h-11 w-full rounded-xl border px-3 text-sm font-semibold outline-none transition focus:ring-4"
                style={{
                  backgroundColor: "#ffffff",
                  color: "#134e4a",
                  borderColor: "#ccfbf1",
                  colorScheme: "light",
                }}
              />
            </label>
            <label className="block text-xs font-semibold" style={{ color: "#ffffff" }}>
              <span className="mb-1.5 block">Đến ngày (tùy chọn)</span>
              <input
                type="date"
                value={customTo || effectiveRange.to}
                onChange={(event) => setCustomTo(event.target.value)}
                className="block h-11 w-full rounded-xl border px-3 text-sm font-semibold outline-none transition focus:ring-4"
                style={{
                  backgroundColor: "#ffffff",
                  color: "#134e4a",
                  borderColor: "#ccfbf1",
                  colorScheme: "light",
                }}
              />
            </label>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="shrink-0 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold transition hover:bg-red-100 dark:border-red-400/30 dark:hover:bg-red-500/10"
          >
            Thử tải lại
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          ✓ {notice}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white/90">Chỉ tiêu tháng</h2>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                {formatMonth(month)}
              </span>
              {(customFrom || customTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomFrom("");
                    setCustomTo("");
                  }}
                  className="rounded-lg border border-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"
                >
                  Đặt lại cả tháng
                </button>
              )}
            </div>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Dữ liệu tổng hợp từ máy chủ. Bạn có thể thêm chỉ tiêu phát sinh (Mặt bằng, Điện nước...) hoặc cập nhật mục tiêu hệ thống.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (isIndicatorFormOpen ? setIsIndicatorFormOpen(false) : openCreateIndicatorForm())}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              {isIndicatorFormOpen ? "Đóng form" : "+ Thêm chỉ tiêu"}
            </button>
            {isEditingTargets ? (
              <>
                <button
                  type="button"
                  disabled={isSavingTargets}
                  onClick={handleCancelEditTargets}
                  className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isSavingTargets || !targetsDirty}
                  onClick={() => void handleSaveTargets()}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSavingTargets ? "Đang lưu..." : "💾 Lưu mục tiêu"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTargetError(null);
                  setNotice(null);
                  setIsEditingTargets(true);
                }}
                className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              >
                ✏️ Chỉnh sửa mục tiêu
              </button>
            )}
          </div>
        </div>

        {isIndicatorFormOpen && (
          <form
            onSubmit={handleSubmitIndicator}
            className="border-b border-gray-100 bg-emerald-50/40 p-5 dark:border-gray-800 dark:bg-emerald-950/15 sm:px-6"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                {editingIndicator ? `Chỉnh sửa chỉ tiêu: ${editingIndicator.name}` : `Thêm chỉ tiêu mới (${formatMonth(month)})`}
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Tên chỉ tiêu *
                <input
                  required
                  value={indName}
                  onChange={(e) => setIndName(e.target.value)}
                  placeholder="VD: Mặt bằng, Điện nước..."
                  className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-gray-900"
                />
              </label>
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Loại chỉ tiêu
                <select
                  value={indKind}
                  onChange={(e) => setIndKind(e.target.value as ReportIndicatorKind)}
                  className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-gray-900"
                >
                  <option value="EXPENSE">Chi phí (EXPENSE)</option>
                  <option value="INCOME">Khoản thu (INCOME)</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Thực tế (₫)
                <input
                  type="text"
                  inputMode="numeric"
                  value={indActual}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    setIndActual(digits === "" ? "" : currency.format(Number(digits)));
                  }}
                  placeholder="5.000.000"
                  className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-right text-sm tabular-nums dark:border-white/10 dark:bg-gray-900"
                />
              </label>
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Mục tiêu (₫)
                <input
                  type="text"
                  inputMode="numeric"
                  value={indTarget}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    setIndTarget(digits === "" ? "" : currency.format(Number(digits)));
                  }}
                  placeholder="5.000.000"
                  className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-right text-sm tabular-nums dark:border-white/10 dark:bg-gray-900"
                />
              </label>
            </div>
            {indError && (
              <p role="alert" className="mt-2.5 text-xs font-medium text-red-600 dark:text-red-400">
                {indError}
              </p>
            )}
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsIndicatorFormOpen(false);
                  setEditingIndicator(null);
                }}
                className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmittingIndicator}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {isSubmittingIndicator ? "Đang lưu..." : editingIndicator ? "Cập nhật chỉ tiêu" : "Thêm chỉ tiêu"}
              </button>
            </div>
          </form>
        )}

        {targetError && (
          <p
            role="alert"
            className="border-b border-red-100 bg-red-50 px-5 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            {targetError}
          </p>
        )}

        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-sm">
            <thead>
              <tr className="bg-emerald-900 text-left text-xs font-semibold uppercase tracking-wide text-white">
                <th className="px-5 py-3.5">Chỉ tiêu</th>
                <th className="px-5 py-3.5 text-right">Thực tế</th>
                <th className="px-5 py-3.5 text-right">Mục tiêu</th>
                <th className="px-5 py-3.5 text-right">% hoàn thành</th>
                <th className="px-5 py-3.5 text-right">Chênh lệch</th>
                <th className="px-5 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/[0.06]">
              {isLoading && displayRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-gray-400">
                    Đang tải bảng tổng hợp chỉ tiêu...
                  </td>
                </tr>
              ) : displayRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-gray-400">
                    Chưa có dữ liệu chỉ tiêu trong kỳ báo cáo này.
                  </td>
                </tr>
              ) : (
                displayRows.map((row) => {
                  const isSystemTarget = row.isSystem && SYSTEM_TARGET_KEYS.has(row.key);
                  const sysKey = row.key as SystemReportTargetKey;
                  const target = isSystemTarget
                    ? (targets[sysKey] ?? row.target)
                    : row.target;
                  const actual = row.actual;
                  const progress =
                    isSystemTarget && targetsDirty
                      ? target && target > 0
                        ? (actual / target) * 100
                        : null
                      : row.completionPercent ?? (target && target > 0 ? (actual / target) * 100 : null);
                  const difference =
                    isSystemTarget && targetsDirty
                      ? target !== null
                        ? actual - target
                        : null
                      : row.difference ?? (target !== null ? actual - target : null);
                  const isProfit = row.key === "NET_PROFIT";
                  const isRevenueOrGross = row.key === "REVENUE" || row.key === "GROSS_PROFIT" || isProfit;
                  const customInd = row.isCustom ? indicatorById.get(row.id || row.key) : undefined;

                  return (
                    <tr
                      key={row.id || row.key}
                      className={`${
                        isProfit
                          ? "bg-amber-50/70 font-semibold dark:bg-amber-500/[0.06]"
                          : "hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                      } transition-colors`}
                    >
                      <td className="px-5 py-3.5 font-medium text-gray-800 dark:text-gray-200">
                        <span className="flex flex-wrap items-center gap-2">
                          {isProfit && <span className="h-2 w-2 rounded-full bg-amber-500" />}
                          <span>{row.name}</span>
                          {row.isCustom && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                row.kind === "INCOME"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                                  : "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300"
                              }`}
                            >
                              {row.kind === "INCOME" ? "Thu thêm" : "Chi phí thêm"}
                            </span>
                          )}
                        </span>
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right tabular-nums ${
                          isLoading
                            ? "text-gray-400"
                            : isRevenueOrGross && actual >= 0
                              ? "text-emerald-700 dark:text-emerald-300"
                              : isProfit && actual < 0
                                ? "text-red-600 dark:text-red-400"
                                : "text-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {row.key === "CASHBOOK_EXPENSE" ? formatSignedCurrency(actual) : formatCurrency(actual)}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        {row.key === "INVENTORY" ? (
                          <span className="text-gray-400">—</span>
                        ) : isSystemTarget ? (
                          isEditingTargets ? (
                            <div className="inline-flex flex-col items-end">
                              <label className="inline-flex items-center justify-end gap-1.5">
                                <span className="sr-only">Mục tiêu {row.name}</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={formatEditableAmount(target ?? 0)}
                                  onChange={(event) => updateTarget(sysKey, event.target.value)}
                                  className="h-9 w-40 rounded-lg border border-amber-300 bg-white px-2.5 text-right text-sm font-semibold tabular-nums text-gray-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-amber-500/40 dark:bg-gray-900 dark:text-gray-100"
                                />
                                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">₫</span>
                              </label>
                              {savedTargets[sysKey] !== undefined && savedTargets[sysKey] !== target && (
                                <span className="mt-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                                  Trước: {formatCurrency(savedTargets[sysKey]!)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-2">
                              <span className="font-semibold tabular-nums text-gray-800 dark:text-gray-200">
                                {target !== null ? formatCurrency(target) : "—"}
                              </span>
                              <button
                                type="button"
                                title={`Chỉnh sửa mục tiêu ${row.name}`}
                                aria-label={`Chỉnh sửa mục tiêu ${row.name}`}
                                onClick={() => setIsEditingTargets(true)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/10 dark:hover:text-amber-300"
                              >
                                <PencilIcon />
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="font-semibold tabular-nums text-gray-800 dark:text-gray-200">
                            {target !== null ? formatCurrency(target) : "—"}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-gray-600 dark:text-gray-400">
                        {progress === null ? "—" : `${progress.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right tabular-nums ${
                          difference === null
                            ? "text-gray-400"
                            : difference > 0
                              ? "text-amber-700 dark:text-amber-300"
                              : difference < 0
                                ? "text-gray-600 dark:text-gray-400"
                                : "text-gray-500"
                        }`}
                      >
                        {difference === null ? "—" : `${difference > 0 ? "+" : ""}${formatCurrency(difference)}`}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {row.isCustom && (row.id || customInd?.id) ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Chỉnh sửa chỉ tiêu"
                              aria-label={`Chỉnh sửa ${row.name}`}
                              onClick={() =>
                                openEditIndicatorForm(
                                  customInd || {
                                    id: row.id || row.key,
                                    name: row.name,
                                    kind: row.kind || "EXPENSE",
                                    month,
                                    actual: row.actual,
                                    target: row.target ?? 0,
                                  }
                                )
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-blue-50 hover:text-blue-600 dark:text-gray-400 dark:hover:bg-blue-500/10"
                            >
                              <PencilIcon />
                            </button>
                            <button
                              type="button"
                              disabled={deletingIndicatorId === (row.id || customInd?.id)}
                              title="Xóa chỉ tiêu"
                              aria-label={`Xóa ${row.name}`}
                              onClick={() =>
                                void handleDeleteIndicator(row.id || customInd!.id, row.name)
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-red-500/10"
                            >
                              <TrashBinIcon />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Hệ thống</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
          <span>
            {targetsDirty
              ? "Bạn vừa thay đổi mục tiêu — bấm \"Lưu mục tiêu\" để đồng bộ lên máy chủ."
              : "Mục tiêu và các chỉ tiêu được đồng bộ trực tiếp với máy chủ."}
          </span>
          <span>Các chỉ tiêu thêm mới được tự động cộng/trừ vào Lợi nhuận.</span>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white/90">Cơ cấu chi phí</h2>
          </div>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Tỷ trọng giá vốn, lương, khoản chi sổ thu chi và các chỉ tiêu chi phí thêm mới trong tháng.
          </p>
        </div>
        <div className="p-5 sm:p-6">
          {isLoading ? (
            <div className="flex h-64 items-center justify-center text-sm text-gray-500 dark:text-gray-400">
              Đang tổng hợp chi phí...
            </div>
          ) : error && !summaryData ? (
            <div className="flex h-64 items-center justify-center text-sm text-gray-500 dark:text-gray-400">
              Không thể hiển thị biểu đồ khi API chưa trả đủ dữ liệu.
            </div>
          ) : (
            <ReportDonut values={expenseChartValues} />
          )}
          {!isLoading && !error && (
            <p className="mt-5 border-t border-gray-100 pt-4 text-xs leading-5 text-gray-500 dark:border-gray-800 dark:text-gray-400">
              Số liệu chi phí được tổng hợp từ máy chủ theo chi nhánh đang chọn.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
