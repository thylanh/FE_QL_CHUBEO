"use client";

import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "../ui/table";
import Badge from "../ui/badge/Badge";
import { Order } from "@/type/interface";

type RecentOrdersProps = {
  orders: Order[];
  isLoading?: boolean;
  error?: string | null;
};

export default function RecentOrders({ orders, isLoading = false, error = null }: RecentOrdersProps) {
  // Chỉ hiển thị các đơn hàng đang chờ xử lý, đang chế biến, đã xác nhận... (không hiển thị đơn đã hoàn thành hoặc đã hủy)
  const activeOrders = orders.filter(
    (order) => order.status !== "COMPLETED" && order.status !== "CANCELLED"
  );
  const visibleOrders = activeOrders.slice(0, 10);

  const processingCount = orders.filter((order) => order.status === "PROCESSING").length;
  const pendingCount = orders.filter((order) => order.status === "PENDING").length;

  const statusLabels: Record<Order["status"], string> = {
    PENDING: "Chờ xử lý",
    PROCESSING: "Đang chế biến",
    COMPLETED: "Đã hoàn tất",
    CANCELLED: "Đã hủy",
    CONFIRMED: "Đã xác nhận",
  };

  const statusColors: Record<Order["status"], "success" | "info" | "error" | "warning"> = {
    PENDING: "info",
    PROCESSING: "warning",
    COMPLETED: "success",
    CANCELLED: "error",
    CONFIRMED: "success"
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 pb-3 pt-4 dark:border-gray-800 dark:bg-white/[0.03] sm:px-6">
      <div className="flex flex-col gap-2 mb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90 flex items-center gap-2">
            <span>📋 Đơn Hàng Tại Quán</span>
            <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full dark:bg-amber-950/40 dark:text-amber-300 font-normal">
              {processingCount} đang chế biến{pendingCount > 0 ? ` • ${pendingCount} chờ xử lý` : ""}
            </span>
          </h3>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/form-elements"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-theme-sm font-bold text-white shadow-md shadow-amber-500/20 hover:from-amber-600 hover:to-orange-600 transition-all hover:scale-[1.02]"
          >
            <span>➕</span> Tạo Đơn Gọi Món
          </Link>
        </div>
      </div>
      <div className="max-w-full overflow-x-auto">
        <Table>
          <TableHeader className="border-gray-100 dark:border-gray-800 border-y bg-gray-50/50 dark:bg-gray-900/50">
            <TableRow>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Mã đơn / Vị trí
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Người tạo
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Chi tiết món gọi
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Tổng tiền
              </TableCell>
              <TableCell
                isHeader
                className="py-3 font-medium text-gray-500 text-start text-theme-xs dark:text-gray-400"
              >
                Trạng thái
              </TableCell>
            </TableRow>
          </TableHeader>

          {/* Table Body */}
          <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
            {isLoading && (
              <TableRow><TableCell colSpan={5} className="py-6 text-center text-gray-500">Đang tải dữ liệu...</TableCell></TableRow>
            )}
            {!isLoading && error && (
              <TableRow><TableCell colSpan={5} className="py-6 text-center text-red-500">{error}</TableCell></TableRow>
            )}
            {!isLoading && !error && visibleOrders.length === 0 && (
              <TableRow><TableCell colSpan={5} className="py-6 text-center text-gray-500">Không có đơn hàng nào đang chờ xử lý hoặc chế biến.</TableCell></TableRow>
            )}
            {!isLoading && !error && visibleOrders.map((order) => (
              <TableRow key={order.id} className="hover:bg-gray-50/50 dark:hover:bg-white/[0.01]">
                <TableCell className="py-3.5">
                  <div className="flex flex-col">
                    <span className="inline-flex flex-wrap items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400 text-theme-sm">
                      <span>#{order.code.toUpperCase()}</span>
                      {(order.code?.toUpperCase().startsWith("GF-") ||
                        order.createdBy?.toLowerCase() === "grabfood" ||
                        order.table?.toLowerCase().includes("grabfood")) && (
                        <span className="rounded-full bg-[#00B14F]/15 px-2 py-0.5 text-[10px] font-bold text-[#00B14F] dark:text-emerald-300">
                          🛵 GrabFood
                        </span>
                      )}
                      {(order.code?.toUpperCase().startsWith("SPF-") ||
                        order.createdBy?.toLowerCase() === "shopeefood" ||
                        order.table?.toLowerCase().includes("shopeefood")) && (
                        <span className="rounded-full bg-[#EE4D2D]/15 px-2 py-0.5 text-[10px] font-bold text-[#EE4D2D] dark:text-orange-300">
                          🧡 ShopeeFood
                        </span>
                      )}
                    </span>
                    <span className="text-gray-800 font-medium text-theme-xs dark:text-white/90">
                      {order.orderType === "Tại quán" ? order.table : order.orderType}
                    </span>
                    {(order.branchName || order.branchId) && (
                      <span className="text-[11px] text-gray-400">
                        📍 {order.branchName || order.branchId}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="py-3.5">
                  <div className="flex flex-col">
                    <span className="font-medium text-gray-800 text-theme-sm dark:text-white/90">
                      {order.createdBy || "Khách lẻ"}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="py-3.5">
                  <div className="flex flex-col max-w-[220px]">
                    <span className="font-medium text-gray-800 text-theme-sm dark:text-white/90">
                      {order.lines.map((item) => `${item.quantity} ${item.name}`).join(" + ")}
                    </span>
                    <span className="text-gray-400 text-[11px] italic">
                      {order.note ? `Ghi chú: ${order.note}` : ""}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="py-3.5 font-bold text-gray-800 dark:text-white/90 text-theme-sm">
                  {new Intl.NumberFormat("vi-VN").format(order.total)}đ
                </TableCell>
                <TableCell className="py-3.5">
                  <Badge
                    size="sm"
                    color={
                      statusColors[order.status]
                    }
                  >
                    {statusLabels[order.status]}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div >
  );
}
