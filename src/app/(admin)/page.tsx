"use client";

import { useEffect, useState } from "react";
import { EcommerceMetrics } from "@/components/ecommerce/EcommerceMetrics";
import MonthlyTarget from "@/components/ecommerce/MonthlyTarget";
import MonthlySalesChart from "@/components/ecommerce/MonthlySalesChart";
import StatisticsChart from "@/components/ecommerce/StatisticsChart";
import RecentOrders from "@/components/ecommerce/RecentOrders";
import DemographicCard from "@/components/ecommerce/DemographicCard";
import { apiClient, API_ENDPOINTS, withBranchQuery } from "@/lib/apiConfig";
import { useBranch } from "@/context/BranchContext";
import ActiveBranchBanner from "@/components/branch/ActiveBranchBanner";
import { Order } from "@/type/interface";

export default function Ecommerce() {
  const { currentBranchId } = useBranch();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const cached = apiClient.getCached<Order[]>(
      withBranchQuery(`${API_ENDPOINTS.ORDERS.LIST}?period=today`, currentBranchId)
    );
    if (cached) {
      setOrders(cached);
      setIsLoading(false);
    }

    const loadOrders = async () => {
      try {
        const response = await apiClient.orders.getOrders("today", currentBranchId);
        if (!isMounted) return;

        if (response.success && response.data) {
          setOrders(response.data);
          setError(null);
        } else if (!cached) {
          setError(response.error || "Không thể tải số liệu doanh thu hôm nay.");
          setOrders([]);
        }
      } catch (loadError) {
        if (!isMounted) return;
        if (!cached) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Đã xảy ra lỗi khi tải số liệu doanh thu."
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    void loadOrders();
    return () => {
      isMounted = false;
    };
  }, [currentBranchId]);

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
      <div className="col-span-12">
        <StatisticsChart />
      </div>
      <div className="col-span-12 xl:col-span-4">
        <DemographicCard />
      </div>
      <div className="col-span-12 xl:col-span-8">
        <MonthlySalesChart />
      </div>
    </div>
  );
}
