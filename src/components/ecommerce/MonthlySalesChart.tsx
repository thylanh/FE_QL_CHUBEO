"use client";
import { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MoreDotIcon } from "@/icons";
import { DropdownItem } from "../ui/dropdown/DropdownItem";
import { useEffect, useState } from "react";
import { Dropdown } from "../ui/dropdown/Dropdown";
import { apiClient } from "@/lib/apiConfig";
import { useAuth } from "@/context/AuthContext";
import { useBranch } from "@/context/BranchContext";
import type { ReportMonthlySalesResponse } from "@/type/interface";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

const DEFAULT_MONTH_LABELS = [
  "Thg 1", "Thg 2", "Thg 3", "Thg 4", "Thg 5", "Thg 6",
  "Thg 7", "Thg 8", "Thg 9", "Thg 10", "Thg 11", "Thg 12",
];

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

type MonthlySalesChartProps = {
  initialMonthlySales?: ReportMonthlySalesResponse | null;
  isDashboardLoading?: boolean;
};

export default function MonthlySalesChart({
  initialMonthlySales = null,
  isDashboardLoading = false,
}: MonthlySalesChartProps) {
  const { user } = useAuth();
  const { currentBranchId } = useBranch();
  const canViewReports = user?.role === "ADMIN" || user?.role === "MANAGER";

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2];

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [fetchedState, setFetchedState] = useState<{
    key: string;
    data: ReportMonthlySalesResponse | null;
    error: string | null;
  } | null>(null);

  const requestKey = `${currentBranchId}-${selectedYear}-${refreshNonce}`;
  const isDefaultView = selectedYear === currentYear && refreshNonce === 0;
  const usesInitial = Boolean(initialMonthlySales && isDefaultView);
  const waitingForDashboard = Boolean(isDashboardLoading && isDefaultView && !initialMonthlySales);

  useEffect(() => {
    if (!canViewReports || usesInitial || waitingForDashboard) return;
    let isMounted = true;

    const loadMonthlySales = async () => {
      const res = await apiClient.reports.getMonthlySales(selectedYear, currentBranchId);
      if (!isMounted) return;
      if (res.success && res.data) {
        setFetchedState({ key: requestKey, data: res.data, error: null });
      } else {
        setFetchedState({
          key: requestKey,
          data: null,
          error: res.error || "Không thể tải doanh số hàng tháng.",
        });
      }
    };

    void loadMonthlySales();
    return () => {
      isMounted = false;
    };
  }, [canViewReports, usesInitial, waitingForDashboard, requestKey, selectedYear, currentBranchId]);

  const activeSales = usesInitial
    ? initialMonthlySales
    : fetchedState?.key === requestKey
      ? fetchedState.data
      : null;
  const activeError = usesInitial
    ? null
    : fetchedState?.key === requestKey
      ? fetchedState.error
      : null;
  const isLoading = canViewReports && !usesInitial
    ? fetchedState?.key !== requestKey
    : isDashboardLoading && !initialMonthlySales;

  const categories = activeSales && activeSales.labels.length > 0
    ? activeSales.labels
    : DEFAULT_MONTH_LABELS;
  const monthlyData = activeSales && activeSales.data.length > 0
    ? activeSales.data
    : Array(12).fill(0);

  const options: ApexOptions = {
    colors: ["#f59e0b"],
    chart: {
      fontFamily: "Outfit, sans-serif",
      type: "bar",
      height: 180,
      toolbar: {
        show: false,
      },
    },
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: "39%",
        borderRadius: 5,
        borderRadiusApplication: "end",
      },
    },
    dataLabels: {
      enabled: false,
    },
    stroke: {
      show: true,
      width: 4,
      colors: ["transparent"],
    },
    xaxis: {
      categories,
      axisBorder: {
        show: false,
      },
      axisTicks: {
        show: false,
      },
    },
    legend: {
      show: true,
      position: "top",
      horizontalAlign: "left",
      fontFamily: "Outfit",
    },
    yaxis: {
      labels: {
        formatter: (val: number) => formatAxisCompact(val),
      },
      title: {
        text: undefined,
      },
    },
    grid: {
      yaxis: {
        lines: {
          show: true,
        },
      },
    },
    fill: {
      opacity: 1,
    },
    tooltip: {
      x: {
        show: false,
      },
      y: {
        formatter: (val: number) => formatCurrency(val),
      },
    },
  };

  const series = [
    {
      name: `Doanh số năm ${selectedYear}`,
      data: monthlyData,
    },
  ];

  function toggleDropdown() {
    setIsOpen(!isOpen);
  }

  function closeDropdown() {
    setIsOpen(false);
  }

  if (!canViewReports) {
    return null;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white px-5 pt-5 dark:border-gray-800 dark:bg-white/[0.03] sm:px-6 sm:pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
            Doanh số hàng tháng
          </h3>
          {activeSales && (
            <p className="mt-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
              Tổng năm {selectedYear}: {formatCurrency(activeSales.totalRevenue)}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Chọn năm doanh số hàng tháng"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-gray-700 outline-none focus:border-amber-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>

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
                Làm mới số liệu
              </DropdownItem>
              <DropdownItem
                onItemClick={closeDropdown}
                className="flex w-full rounded-lg text-left font-normal text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-300"
              >
                <Link href="/reports" className="w-full">
                  Xem báo cáo chi tiết
                </Link>
              </DropdownItem>
            </Dropdown>
          </div>
        </div>
      </div>

      {activeError ? (
        <p className="py-12 text-center text-sm text-red-500">{activeError}</p>
      ) : isLoading && !activeSales ? (
        <div className="flex h-[180px] items-center justify-center text-sm text-gray-400">
          Đang tải doanh số 12 tháng...
        </div>
      ) : (
        <div className="max-w-full overflow-x-auto custom-scrollbar">
          <div className="-ml-5 min-w-[650px] pl-2 xl:min-w-full">
            <ReactApexChart
              options={options}
              series={series}
              type="bar"
              height={180}
            />
          </div>
        </div>
      )}
    </div>
  );
}
