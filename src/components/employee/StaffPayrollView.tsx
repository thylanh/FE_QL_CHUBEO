"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { useBranch } from "@/context/BranchContext";
import { apiClient, API_ENDPOINTS, withBranchQuery } from "@/lib/apiConfig";
import {
  AttendanceApprovalStatus,
  AttendanceSummary,
  Employee,
  EmployeeAttendance,
  EmployeePayroll,
} from "@/type/interface";

// ─── Helpers ───────────────────────────────────────────────────────────────

function formatCurrency(value?: number | null): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("vi-VN") + "đ";
}

function formatWorkedTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (minutes === 0) return `${hours} giờ`;
  return `${hours} giờ ${minutes} phút`;
}

function formatPayrollMonth(month: string): string {
  // month is "YYYY-MM"
  const [year, m] = month.split("-");
  return `Tháng ${parseInt(m)}/${year}`;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

// Generate list of last 12 months for filter
function getLast12Months(): { value: string; label: string }[] {
  const result: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const value = `${y}-${m}`;
    result.push({ value, label: `Tháng ${parseInt(m)}/${y}` });
  }
  return result;
}

// ─── Status Badge ──────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  if (status === "PAID") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">
        ✓ Đã thanh toán
      </span>
    );
  }
  if (status === "CONFIRMED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-400">
        ✓ Đã xác nhận
      </span>
    );
  }
  // DRAFT
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-400">
      ● Chờ xác nhận
    </span>
  );
}

// ─── Payroll Card ──────────────────────────────────────────────────────────

interface PayrollCardProps {
  payroll: EmployeePayroll;
  employeeBaseSalary?: number | null;
  onConfirm: (payroll: EmployeePayroll) => void;
  confirming: boolean;
}

function PayrollCard({ payroll, employeeBaseSalary, onConfirm, confirming }: PayrollCardProps) {
  const displayStatus = payroll.status;
  const canConfirm = displayStatus === "DRAFT";
  const isAlreadyConfirmed = displayStatus === "CONFIRMED" || displayStatus === "PAID";

  const totalMinutes = payroll.totalMinutes ?? 0;
  const effectiveHourlyRate =
    payroll.hourlyRate > 0
      ? payroll.hourlyRate
      : (employeeBaseSalary ?? payroll.baseSalary ?? 0);
  const hourlyEarnings =
    effectiveHourlyRate > 0 && totalMinutes > 0
      ? Math.round((totalMinutes / 60) * effectiveHourlyRate)
      : null;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-base font-bold text-gray-800 dark:text-white/90">
            {formatPayrollMonth(payroll.month)}
          </p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Kỳ lương #{payroll.id.slice(-6).toUpperCase()}
          </p>
        </div>
        <StatusBadge status={displayStatus} />
      </div>

      {/* Detail rows */}
      <div className="mt-4 space-y-2">
        {totalMinutes > 0 && (
          <Row
            label="Thời gian làm việc"
            value={formatWorkedTime(totalMinutes)}
          />
        )}
        {effectiveHourlyRate > 0 && (
          <Row
            label="Lương theo giờ"
            value={`${formatCurrency(effectiveHourlyRate)}/giờ`}
          />
        )}
        {hourlyEarnings != null && totalMinutes > 0 && (
          <Row label="Thu nhập theo giờ" value={formatCurrency(hourlyEarnings)} />
        )}
        {payroll.bonus != null && payroll.bonus > 0 && (
          <Row label="Thưởng" value={formatCurrency(payroll.bonus)} accent="green" />
        )}
        {payroll.deduction != null && payroll.deduction > 0 && (
          <Row
            label="Khấu trừ"
            value={`-${formatCurrency(payroll.deduction)}`}
            accent="red"
          />
        )}
        {payroll.note && (
          <Row label="Ghi chú" value={payroll.note} />
        )}
      </div>

      {/* Net salary */}
      <div className="mt-5 overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/[0.07]">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Thực nhận
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tổng lương sau điều chỉnh
            </p>
          </div>
          <p className="text-xl font-extrabold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatCurrency(Math.round(Number(payroll.netSalary) || 0))}
          </p>
        </div>
      </div>

      {/* Confirm button */}
      {isAlreadyConfirmed ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 dark:bg-blue-500/10">
          <span className="text-sm text-blue-600 dark:text-blue-400">
            {displayStatus === "PAID"
              ? "✓ Lương đã được thanh toán."
              : "✓ Bạn đã xác nhận bảng lương này."}
          </span>
        </div>
      ) : (
        canConfirm && (
          <button
            onClick={() => onConfirm(payroll)}
            disabled={confirming}
            className="mt-4 w-full rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 active:scale-95 disabled:opacity-60 dark:bg-orange-600 dark:hover:bg-orange-500"
          >
            {confirming ? "Đang xác nhận…" : "✓ Xác nhận bảng lương"}
          </button>
        )
      )}
    </div>
  );
}

function Row({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "green" | "red";
}) {
  const valueClass =
    accent === "green"
      ? "text-emerald-600 dark:text-emerald-400"
      : accent === "red"
      ? "text-red-500 dark:text-red-400"
      : "text-gray-700 dark:text-gray-200";

  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-gray-500 dark:text-gray-400">{label}</span>
      <span className={`font-medium tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}

// ─── Confirm Dialog ────────────────────────────────────────────────────────

interface ConfirmDialogProps {
  payroll: EmployeePayroll;
  onCancel: () => void;
  onConfirm: () => void;
  loading: boolean;
}

function ConfirmDialog({ payroll, onCancel, onConfirm, loading }: ConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-gray-900">
        <h3 className="text-base font-bold text-gray-900 dark:text-white">
          Xác nhận bảng lương?
        </h3>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          Bạn xác nhận thông tin bảng lương kỳ{" "}
          <strong className="text-gray-700 dark:text-gray-200">
            {formatPayrollMonth(payroll.month)}
          </strong>{" "}
          với số tiền{" "}
          <strong className="text-emerald-600 dark:text-emerald-400">
            {formatCurrency(Math.round(Number(payroll.netSalary) || 0))}
          </strong>
          . Hành động này sẽ được ghi lại.
        </p>
        <div className="mt-5 flex gap-3">
          <button
            onClick={onCancel}
            disabled={loading}
            className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
          >
            Hủy
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-600 disabled:opacity-60"
          >
            {loading ? "Đang xử lý…" : "Xác nhận"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────

export default function StaffPayrollView() {
  const { user } = useAuth();
  const { currentBranchId } = useBranch();

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [payrolls, setPayrolls] = useState<EmployeePayroll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentYearMonth);
  const monthOptions = getLast12Months();

  // Confirm dialog state
  const [confirmTarget, setConfirmTarget] = useState<EmployeePayroll | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Self-attendance state
  const [attendanceList, setAttendanceList] = useState<EmployeeAttendance[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null);
  const [attendanceApprovalFilter, setAttendanceApprovalFilter] = useState<"" | AttendanceApprovalStatus>("");
  const [attendanceBusy, setAttendanceBusy] = useState(false);
  const [attendanceMessage, setAttendanceMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Tải ngầm thông tin nhân viên (để hiển thị tên / fallback lương cơ bản)
  useEffect(() => {
    if (!user?.id) return;
    let isMounted = true;
    const cachedEmployees = apiClient.getCached<Employee[]>(
      withBranchQuery(API_ENDPOINTS.EMPLOYEES.LIST, currentBranchId)
    );
    const cachedFound = cachedEmployees?.find((e) => e.userId === user.id);
    if (cachedFound) {
      setEmployee(cachedFound);
    }

    async function findEmployee() {
      try {
        const res = await apiClient.employees.getEmployees(currentBranchId);
        if (!isMounted || !res.success || !res.data) return;
        const employees: Employee[] = Array.isArray(res.data) ? res.data : [res.data];
        const found = employees.find((e) => e.userId === user!.id);
        if (found) setEmployee(found);
      } catch {
        // Không chặn xem bảng lương cá nhân từ /api/payroll/my nếu danh sách nhân viên lỗi
      }
    }
    void findEmployee();
    return () => {
      isMounted = false;
    };
  }, [user, currentBranchId]);

  // Tải bảng lương cá nhân qua GET /api/payroll/my?month=YYYY-MM
  const loadPayrolls = useCallback(async () => {
    if (!user?.id) return;
    const params = new URLSearchParams();
    if (selectedMonth) params.append("month", selectedMonth);
    const query = params.toString();
    const cacheUrl = withBranchQuery(
      `${API_ENDPOINTS.PAYROLL.MY}${query ? `?${query}` : ""}`,
      currentBranchId
    );
    const cachedPayrolls = apiClient.getCached<
      EmployeePayroll[] | EmployeePayroll | { payrolls?: EmployeePayroll[]; payroll?: EmployeePayroll }
    >(cacheUrl);
    if (cachedPayrolls !== undefined) {
      const list: EmployeePayroll[] = Array.isArray(cachedPayrolls)
        ? [...cachedPayrolls]
        : cachedPayrolls && typeof cachedPayrolls === "object" && "payrolls" in cachedPayrolls && Array.isArray(cachedPayrolls.payrolls)
          ? [...cachedPayrolls.payrolls]
          : cachedPayrolls && typeof cachedPayrolls === "object" && "payroll" in cachedPayrolls && cachedPayrolls.payroll
            ? [cachedPayrolls.payroll]
            : cachedPayrolls
              ? [cachedPayrolls as EmployeePayroll]
              : [];
      list.sort((a, b) => b.month.localeCompare(a.month));
      setPayrolls(list);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await apiClient.payroll.getMyPayrolls(
        selectedMonth || undefined,
        currentBranchId
      );
      if (!res.success || res.data === undefined) {
        if (cachedPayrolls === undefined) {
          setPayrolls([]);
          if (res.error) setError(res.error);
        }
        return;
      }
      const list: EmployeePayroll[] = Array.isArray(res.data) ? res.data : [res.data];
      list.sort((a, b) => b.month.localeCompare(a.month));
      setPayrolls(list);
    } catch {
      if (cachedPayrolls === undefined) setError("Không thể tải bảng lương.");
    } finally {
      setLoading(false);
    }
  }, [user?.id, selectedMonth, currentBranchId]);

  useEffect(() => {
    void loadPayrolls();
  }, [loadPayrolls]);

  const loadMyAttendance = useCallback(async () => {
    if (!user?.id) return;
    const targetMonth = selectedMonth || getCurrentYearMonth();
    const [listRes, summaryRes] = await Promise.all([
      apiClient.attendance.getAttendance({
        employeeId: employee?.id,
        month: targetMonth,
        approvalStatus: attendanceApprovalFilter || undefined,
        branchId: currentBranchId,
      }),
      apiClient.attendance.getSummary({
        employeeId: employee?.id,
        month: targetMonth,
        branchId: currentBranchId,
      }),
    ]);
    if (listRes.success && listRes.data) {
      setAttendanceList(listRes.data);
    }
    if (summaryRes.success && summaryRes.data) {
      setAttendanceSummary(summaryRes.data);
    }
  }, [user?.id, employee?.id, selectedMonth, attendanceApprovalFilter, currentBranchId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMyAttendance();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadMyAttendance]);

  const handleSelfCheckIn = async () => {
    if (!employee?.id && !user?.id) return;
    setAttendanceBusy(true);
    setAttendanceMessage(null);
    try {
      const res = await apiClient.attendance.checkIn({
        ...(employee?.id ? { employeeId: employee.id } : {}),
        checkIn: new Date().toISOString(),
        note: "Nhân viên tự check-in",
      });
      if (!res.success) {
        setAttendanceMessage({ type: "error", text: res.error || "Không thể ghi nhận vào ca." });
        return;
      }
      setAttendanceMessage({ type: "success", text: "Đã ghi nhận giờ vào ca." });
      await loadMyAttendance();
    } catch {
      setAttendanceMessage({ type: "error", text: "Lỗi kết nối khi chấm công vào ca." });
    } finally {
      setAttendanceBusy(false);
    }
  };

  const handleSelfCheckOut = async () => {
    if (!employee?.id && !user?.id) return;
    setAttendanceBusy(true);
    setAttendanceMessage(null);
    try {
      const res = await apiClient.attendance.checkOut({
        ...(employee?.id ? { employeeId: employee.id } : {}),
        checkOut: new Date().toISOString(),
        note: "Nhân viên tự check-out",
      });
      if (!res.success) {
        setAttendanceMessage({ type: "error", text: res.error || "Không thể ghi nhận ra ca." });
        return;
      }
      setAttendanceMessage({ type: "success", text: "Đã ghi nhận giờ ra ca và tính giờ công." });
      await loadMyAttendance();
    } catch {
      setAttendanceMessage({ type: "error", text: "Lỗi kết nối khi chấm công ra ca." });
    } finally {
      setAttendanceBusy(false);
    }
  };

  // Handle confirm action
  const handleConfirmRequest = useCallback((payroll: EmployeePayroll) => {
    setConfirmError(null);
    setConfirmTarget(payroll);
  }, []);

  const handleConfirmCancel = useCallback(() => {
    setConfirmTarget(null);
  }, []);

  const handleConfirmExecute = useCallback(async () => {
    if (!confirmTarget || !user) return;
    setConfirming(true);
    setConfirmingId(confirmTarget.id);
    setConfirmError(null);
    try {
      const res = await apiClient.payroll.confirm(confirmTarget.id);
      if (res.success) {
        const updatedPayroll = res.data?.id
          ? res.data
          : { ...confirmTarget, status: "CONFIRMED" as const };
        setPayrolls((prev) =>
          prev.map((p) => (p.id === confirmTarget.id ? updatedPayroll : p))
        );
        setConfirmTarget(null);
      } else {
        setConfirmError(res.error || "Không thể xác nhận bảng lương.");
      }
    } catch {
      setConfirmError("Lỗi kết nối máy chủ khi xác nhận bảng lương.");
    } finally {
      setConfirming(false);
      setConfirmingId(null);
    }
  }, [confirmTarget, user]);

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-gray-500 dark:text-gray-400">
            Lọc theo tháng
          </label>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-white/5 dark:text-gray-200"
          >
            <option value="">Tất cả tháng</option>
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        {employee && (
          <div className="ml-auto rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 dark:border-white/[0.06] dark:bg-white/[0.03]">
            <p className="text-xs text-gray-400">Nhân viên</p>
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              {employee.fullName}
            </p>
          </div>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-400 border-t-transparent" />
          <span className="ml-3 text-sm text-gray-500 dark:text-gray-400">
            Đang tải bảng lương…
          </span>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400">
          {error}
        </div>
      )}

      {confirmError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400">
          {confirmError}
        </div>
      )}

      {/* Empty payrolls */}
      {!loading && !error && payrolls.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="mb-3 text-4xl">💰</div>
          <p className="text-base font-semibold text-gray-700 dark:text-gray-200">
            Chưa có bảng lương
          </p>
          <p className="mt-1 text-sm text-gray-400">
            {selectedMonth
              ? `Không có bảng lương cho ${formatPayrollMonth(selectedMonth)}.`
              : "Chưa có bảng lương nào được tạo cho bạn."}
          </p>
        </div>
      )}

      {/* Payroll list */}
      {!loading && !error && payrolls.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {payrolls.map((payroll) => (
            <PayrollCard
              key={payroll.id}
              payroll={payroll}
              employeeBaseSalary={employee?.baseSalary}
              onConfirm={handleConfirmRequest}
              confirming={confirmingId === payroll.id && confirming}
            />
          ))}
        </div>
      )}

      {/* Self Attendance Summary & History */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Chấm công &amp; Giờ làm của tôi ({formatPayrollMonth(selectedMonth || getCurrentYearMonth())})
            </h3>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Vào sau 08:30 tính đi muộn · Trên 8 giờ tính tăng ca
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc trạng thái duyệt công"
              value={attendanceApprovalFilter}
              onChange={(e) => setAttendanceApprovalFilter(e.target.value as "" | AttendanceApprovalStatus)}
              className="h-9 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 dark:border-white/10 dark:bg-gray-900 dark:text-gray-200"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="PENDING">Chờ duyệt</option>
              <option value="APPROVED">Đã duyệt</option>
              <option value="REJECTED">Từ chối</option>
            </select>
            <button
              type="button"
              disabled={attendanceBusy}
              onClick={() => void handleSelfCheckIn()}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
            >
              Vào ca
            </button>
            <button
              type="button"
              disabled={attendanceBusy}
              onClick={() => void handleSelfCheckOut()}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              Ra ca
            </button>
          </div>
        </div>

        {attendanceMessage && (
          <div
            className={`mb-4 rounded-xl border px-3.5 py-2 text-xs font-medium ${
              attendanceMessage.type === "error"
                ? "border-red-200 bg-red-50 text-red-700 dark:border-red-800/50 dark:bg-red-950/30 dark:text-red-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-300"
            }`}
          >
            {attendanceMessage.text}
          </div>
        )}

        {attendanceSummary && (
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Số ngày làm</p>
              <p className="mt-1 text-base font-bold text-gray-900 dark:text-white">
                {attendanceSummary.totalDays ?? attendanceSummary.workDays ?? attendanceSummary.workingDays ?? 0} ngày
              </p>
            </div>
            <div className="rounded-xl bg-sky-50/70 p-3 dark:bg-sky-500/10">
              <p className="text-[11px] text-sky-700 dark:text-sky-300">Tổng giờ làm</p>
              <p className="mt-1 text-base font-bold text-sky-800 dark:text-sky-200">
                {(attendanceSummary.totalHours ?? attendanceSummary.hoursWorked) != null
                  ? `${Number(attendanceSummary.totalHours ?? attendanceSummary.hoursWorked).toFixed(1)} giờ`
                  : `${((attendanceSummary.totalMinutes ?? 0) / 60).toFixed(1)} giờ`}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3 dark:bg-emerald-500/10">
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Tăng ca</p>
              <p className="mt-1 text-base font-bold text-emerald-800 dark:text-emerald-200">
                {attendanceSummary.overtimeHours != null
                  ? `${Number(attendanceSummary.overtimeHours).toFixed(1)} giờ`
                  : `${((attendanceSummary.overtimeMinutes ?? 0) / 60).toFixed(1)} giờ`}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50/80 p-3 dark:bg-amber-500/10">
              <p className="text-[11px] text-amber-700 dark:text-amber-300">Đi muộn</p>
              <p className="mt-1 text-base font-bold text-amber-800 dark:text-amber-200">
                {attendanceSummary.lateCount ?? attendanceSummary.lateDays ?? 0} lần
              </p>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-gray-50 text-[11px] uppercase tracking-wider text-gray-500 dark:bg-gray-900/60 dark:text-gray-400">
              <tr>
                <th className="px-3 py-2.5">Ngày</th>
                <th className="px-3 py-2.5">Vào / Ra</th>
                <th className="px-3 py-2.5">Giờ công</th>
                <th className="px-3 py-2.5">Trạng thái duyệt</th>
                <th className="px-3 py-2.5">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {attendanceList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-gray-400">
                    Chưa có dữ liệu chấm công trong kỳ này.
                  </td>
                </tr>
              ) : (
                attendanceList.slice(0, 15).map((record, index) => {
                  const approval = record.approvalStatus || "PENDING";
                  const approvalLabel =
                    approval === "APPROVED"
                      ? "Đã duyệt"
                      : approval === "REJECTED"
                        ? "Từ chối"
                        : "Chờ duyệt";
                  const approvalCls =
                    approval === "APPROVED"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                      : approval === "REJECTED"
                        ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300";
                  const checkInText = record.checkIn
                    ? new Date(record.checkIn).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
                    : "—";
                  const checkOutText = record.checkOut
                    ? new Date(record.checkOut).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
                    : "—";
                  const workedText =
                    record.totalMinutes != null
                      ? formatWorkedTime(record.totalMinutes)
                      : record.hoursWorked != null
                        ? `${Number(record.hoursWorked).toFixed(1)} giờ`
                        : "—";
                  return (
                    <tr key={`${record.id || record.workDate}-${index}`}>
                      <td className="px-3 py-2.5 font-medium text-gray-800 dark:text-gray-200">
                        {record.workDate}
                      </td>
                      <td className="px-3 py-2.5 text-gray-600 dark:text-gray-300">
                        {checkInText} – {checkOutText}
                        {(record.isLate || record.status === "LATE") && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                            Muộn
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-gray-700 dark:text-gray-200">
                        <span className="font-semibold">{workedText}</span>
                        {typeof record.overtimeMinutes === "number" && record.overtimeMinutes > 0 && (
                          <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            (+{record.overtimeMinutes}p OT)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${approvalCls}`}>
                          {approvalLabel}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-gray-500 dark:text-gray-400">
                        {record.reason || record.note || "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Confirm Dialog */}
      {confirmTarget && (
        <ConfirmDialog
          payroll={confirmTarget}
          onCancel={handleConfirmCancel}
          onConfirm={handleConfirmExecute}
          loading={confirming}
        />
      )}
    </div>
  );
}
