"use client";

import { useEffect, useState } from "react";
import { EcommerceMetrics } from "@/components/ecommerce/EcommerceMetrics";
import MonthlyTarget from "@/components/ecommerce/MonthlyTarget";
import MonthlySalesChart from "@/components/ecommerce/MonthlySalesChart";
import StatisticsChart from "@/components/ecommerce/StatisticsChart";
import RecentOrders from "@/components/ecommerce/RecentOrders";
import DemographicCard from "@/components/ecommerce/DemographicCard";
import {
  apiClient,
  API_ENDPOINTS,
  normalizeReportDashboardPayload,
  withBranchQuery,
} from "@/lib/apiConfig";
import { useAuth } from "@/context/AuthContext";
import { useBranch } from "@/context/BranchContext";
import ActiveBranchBanner from "@/components/branch/ActiveBranchBanner";
import type { Order, ReportDashboardResponse } from "@/type/interface";

export default function Ecommerce() {
  const { user } = useAuth();
  const { currentBranchId } = useBranch();
  const canViewReports = user?.role === "ADMIN" || user?.role === "MANAGER";

  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dashboardReport, setDashboardReport] = useState<ReportDashboardResponse | null>(null);
  const [isDashboardLoading, setIsDashboardLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const currentYear = new Date().getFullYear();

    const cachedOrders = apiClient.getCached<Order[]>(
      withBranchQuery(`${API_ENDPOINTS.ORDERS.LIST}?period=today`, currentBranchId)
    );
    if (cachedOrders) {
      setOrders(cachedOrders);
      setIsLoading(false);
    }

    const dashboardUrl = API_ENDPOINTS.REPORTS.DASHBOARD({
      period: "year",
      year: currentYear,
      branchId: currentBranchId,
    });
    const cachedDashboardRaw = canViewReports
      ? apiClient.getCached<unknown>(dashboardUrl)
      : undefined;
    if (cachedDashboardRaw) {
      setDashboardReport(normalizeReportDashboardPayload(cachedDashboardRaw, currentYear, "year"));
      setIsDashboardLoading(false);
    } else if (canViewReports) {
      setIsDashboardLoading(true);
    }

    const loadDashboardData = async () => {
      try {
        const [ordersResponse, dashboardResponse] = await Promise.all([
          apiClient.orders.getOrders("today", currentBranchId),
          canViewReports
            ? apiClient.reports.getDashboard({
                period: "year",
                year: currentYear,
                branchId: currentBranchId,
              })
            : Promise.resolve(null),
        ]);
        if (!isMounted) return;

        if (ordersResponse.success && ordersResponse.data) {
          setOrders(ordersResponse.data);
          setError(null);
        } else if (!cachedOrders) {
          setError(ordersResponse.error || "Không thể tải số liệu doanh thu hôm nay.");
          setOrders([]);
        }

        if (dashboardResponse && dashboardResponse.success && dashboardResponse.data) {
          setDashboardReport(dashboardResponse.data);
        } else if (dashboardResponse && !dashboardResponse.success && !cachedDashboardRaw) {
          setDashboardReport(null);
        }
      } catch (loadError) {
        if (!isMounted) return;
        if (!cachedOrders) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Đã xảy ra lỗi khi tải số liệu doanh thu."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
          setIsDashboardLoading(false);
        }
      }
    };

    void loadDashboardData();
    return () => {
      isMounted = false;
    };
  }, [currentBranchId, canViewReports]);

  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12">
        <ActiveBranchBanner scopeLabel="Số liệu doanh thu & đơn hàng hôm nay" />
      </div>
      <div className="col-span-12 space-y-6 xl:col-span-7">
        <EcommerceMetrics orders={orders} isLoading={isLoading} error={error} />
        <RecentOrders orders={orders} isLoading={isLoading} error={error} />
      </div>
      <div className="col-span-12 xl:col-span-5">
        <MonthlyTarget orders={orders} isLoading={isLoading} error={error} />
      </div>
      {canViewReports && (
        <>
          <div className="col-span-12">
            <StatisticsChart
              initialOverview={dashboardReport?.overview ?? null}
              isDashboardLoading={isDashboardLoading}
            />
          </div>
          <div className="col-span-12 xl:col-span-4">
            <DemographicCard
              initialItems={dashboardReport?.topDishes ?? null}
              initialBranch={dashboardReport?.branch ?? null}
              isDashboardLoading={isDashboardLoading}
            />
          </div>
          <div className="col-span-12 xl:col-span-8">
            <MonthlySalesChart
              initialMonthlySales={dashboardReport?.monthlySales ?? null}
              isDashboardLoading={isDashboardLoading}
            />
          </div>
        </>
      )}
    </div>
  );
}
