"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ApexOptions } from "apexcharts";
import flatpickr from "flatpickr";
import ChartTab from "../common/ChartTab";
import { CalenderIcon } from "../../icons";
import { apiClient } from "@/lib/apiConfig";
import { useAuth } from "@/context/AuthContext";
import { useBranch } from "@/context/BranchContext";
import type { ReportOverviewPeriod, ReportOverviewResponse } from "@/type/interface";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

const DEFAULT_MONTH_LABELS = [
  "Thg 1", "Thg 2", "Thg 3", "Thg 4", "Thg 5", "Thg 6",
  "Thg 7", "Thg 8", "Thg 9", "Thg 10", "Thg 11", "Thg 12",
];

function formatDateYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatCurrency(value: number): string {
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value)}đ`;
}

function formatAxisCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}tr`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(Math.round(value));
}

type StatisticsChartProps = {
  initialOverview?: ReportOverviewResponse | null;
  isDashboardLoading?: boolean;
};

export default function StatisticsChart({
  initialOverview = null,
  isDashboardLoading = false,
}: StatisticsChartProps) {
  const { user } = useAuth();
  const { currentBranchId, currentBranch } = useBranch();
  const canViewReports = user?.role === "ADMIN" || user?.role === "MANAGER";

  const datePickerRef = useRef<HTMLInputElement>(null);
  const fpInstanceRef = useRef<flatpickr.Instance | null>(null);
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const currentQuarter = Math.floor(now.getMonth() / 3) + 1;

  const [period, setPeriod] = useState<ReportOverviewPeriod>("year");
  const [dateRange, setDateRange] = useState<{ from: string; to: string } | null>(null);
  const [fetchedState, setFetchedState] = useState<{
    key: string;
    data: ReportOverviewResponse | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!datePickerRef.current) return;
    const fp = flatpickr(datePickerRef.current, {
      mode: "range",
      static: true,
      monthSelectorType: "static",
      dateFormat: "d/m/Y",
      clickOpens: true,
      prevArrow:
        '<svg class="stroke-current" width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12.5 15L7.5 10L12.5 5" stroke="" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      nextArrow:
        '<svg class="stroke-current" width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7.5 15L12.5 10L7.5 5" stroke="" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      onChange: (selectedDates) => {
        if (selectedDates.length === 2) {
          setDateRange({
            from: formatDateYMD(selectedDates[0]),
            to: formatDateYMD(selectedDates[1]),
          });
        }
      },
    });
    fpInstanceRef.current = Array.isArray(fp) ? fp[0] : fp;
    return () => {
      if (!Array.isArray(fp)) {
        fp.destroy();
      }
      fpInstanceRef.current = null;
    };
  }, []);

  const requestKey = `${currentBranchId}-${period}-${dateRange?.from ?? ""}-${dateRange?.to ?? ""}`;
  const isDefaultView = period === "year" && !dateRange;
  const usesInitialOverview = Boolean(initialOverview && isDefaultView);
  const waitingForDashboard = Boolean(isDashboardLoading && isDefaultView && !initialOverview);

  useEffect(() => {
    if (!canViewReports || usesInitialOverview || waitingForDashboard) return;
    let isMounted = true;

    const loadOverview = async () => {
      const res = await apiClient.reports.getOverview({
        period,
        year: currentYear,
        ...(period === "month" ? { month: currentMonth } : {}),
        ...(period === "quarter" ? { quarter: currentQuarter } : {}),
        ...(dateRange ? { from: dateRange.from, to: dateRange.to } : {}),
        branchId: currentBranchId,
      });
      if (!isMounted) return;
      if (res.success && res.data) {
        setFetchedState({ key: requestKey, data: res.data, error: null });
      } else {
        setFetchedState({
          key: requestKey,
          data: null,
          error: res.error || "Không thể tải thống kê doanh thu & chi phí.",
        });
      }
    };

    void loadOverview();
    return () => {
      isMounted = false;
    };
  }, [
    canViewReports,
    usesInitialOverview,
    waitingForDashboard,
    requestKey,
    period,
    currentYear,
    currentMonth,
    currentQuarter,
    dateRange,
    currentBranchId,
  ]);

  const activeOverview = usesInitialOverview
    ? initialOverview
    : fetchedState?.key === requestKey
      ? fetchedState.data
      : null;
  const activeError = usesInitialOverview
    ? null
    : fetchedState?.key === requestKey
      ? fetchedState.error
      : null;
  const isLoading = canViewReports && !usesInitialOverview
    ? fetchedState?.key !== requestKey
    : isDashboardLoading && !initialOverview;

  const categories = activeOverview && activeOverview.labels.length > 0
    ? activeOverview.labels
    : DEFAULT_MONTH_LABELS;
  const revenueData = activeOverview && activeOverview.revenueSeries.length > 0
    ? activeOverview.revenueSeries
    : Array(categories.length).fill(0);
  const expenseData = activeOverview && activeOverview.expenseSeries.length > 0
    ? activeOverview.expenseSeries
    : Array(categories.length).fill(0);

  const options: ApexOptions = {
    legend: {
      show: true,
      position: "top",
      horizontalAlign: "left",
    },
    colors: ["#f59e0b", "#ef4444"],
    chart: {
      fontFamily: "Outfit, sans-serif",
      height: 310,
      type: "area",
      toolbar: {
        show: false,
      },
    },
    stroke: {
      curve: "smooth",
      width: [2, 2],
    },
    fill: {
      type: "gradient",
      gradient: {
        opacityFrom: 0.45,
        opacityTo: 0.02,
      },
    },
    markers: {
      size: 0,
      strokeColors: "#fff",
      strokeWidth: 2,
      hover: {
        size: 6,
      },
    },
    grid: {
      xaxis: {
        lines: {
          show: false,
        },
      },
      yaxis: {
        lines: {
          show: true,
        },
      },
    },
    dataLabels: {
      enabled: false,
    },
    tooltip: {
      enabled: true,
      y: {
        formatter: (val: number) => formatCurrency(val),
      },
    },
    xaxis: {
      type: "category",
      categories,
      axisBorder: {
        show: false,
      },
      axisTicks: {
        show: false,
      },
      tooltip: {
        enabled: false,
      },
    },
    yaxis: {
      labels: {
        formatter: (val: number) => formatAxisCompact(val),
        style: {
          fontSize: "12px",
          colors: ["#6B7280"],
        },
      },
      title: {
        text: "",
        style: {
          fontSize: "0px",
        },
      },
    },
  };

  const series = [
    {
      name: "Doanh thu",
      data: revenueData,
    },
    {
      name: "Chi phí",
      data: expenseData,
    },
  ];

  const clearDateRange = () => {
    setDateRange(null);
    fpInstanceRef.current?.clear();
  };

  if (!canViewReports) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-5 pb-5 pt-5 dark:border-gray-800 dark:bg-white/[0.03] sm:px-6 sm:pt-6">
      <div className="mb-6 flex flex-col gap-5 sm:flex-row sm:justify-between">
        <div className="w-full">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
            Thống kê tổng quan
          </h3>
          <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">
            {currentBranch ? `${currentBranch.name} · ` : ""}
            Doanh thu &amp; Chi phí{" "}
            {dateRange
              ? `từ ${dateRange.from} đến ${dateRange.to}`
              : period === "month"
                ? `tháng ${currentMonth}`
                : period === "quarter"
                  ? `Quý ${currentQuarter}/${currentYear}`
                  : `năm ${currentYear}`}
          </p>
          {activeOverview && (
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                Tổng doanh thu: {formatCurrency(activeOverview.totalRevenue)}
              </span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                Tổng chi phí: {formatCurrency(activeOverview.totalExpense)}
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <ChartTab value={period} onChange={(next) => setPeriod(next)} />
          <div className="relative inline-flex items-center">
            <CalenderIcon className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 lg:left-3 lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2" />
            <input
              ref={datePickerRef}
              readOnly
              className="h-10 w-10 cursor-pointer rounded-lg border border-gray-200 bg-white text-sm font-medium text-transparent outline-none dark:border-gray-700 dark:bg-gray-800 lg:h-auto lg:w-44 lg:py-2 lg:pl-10 lg:pr-3 lg:text-gray-700 dark:lg:text-gray-300"
              placeholder="Chọn khoảng ngày"
            />
          </div>
          {dateRange && (
            <button
              type="button"
              onClick={clearDateRange}
              className="rounded-lg border border-gray-200 px-2.5 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
            >
              Xóa ngày
            </button>
          )}
        </div>
      </div>

      {activeError ? (
        <p className="py-12 text-center text-sm text-red-500">{activeError}</p>
      ) : isLoading && !activeOverview ? (
        <div className="flex h-[310px] items-center justify-center text-sm text-gray-400">
          Đang tải biểu đồ doanh thu &amp; chi phí...
        </div>
      ) : (
        <div className="max-w-full overflow-x-auto custom-scrollbar">
          <div className="min-w-[1000px] xl:min-w-full">
            <Chart options={options} series={series} type="area" height={310} />
          </div>
        </div>
      )}
    </div>
  );
}