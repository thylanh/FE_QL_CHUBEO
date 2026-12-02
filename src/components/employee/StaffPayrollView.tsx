"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiClient, API_ENDPOINTS } from "@/lib/apiConfig";
import { getLocalConfirmedPayrolls, saveLocalConfirmedPayroll } from "@/lib/apiConfig";
import { EmployeePayroll, Employee } from "@/type/interface";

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
  onConfirm: (payroll: EmployeePayroll) => void;
  confirming: boolean;
  localConfirmedIds: Set<string>;
}

function PayrollCard({ payroll, onConfirm, confirming, localConfirmedIds }: PayrollCardProps) {
  const isLocallyConfirmed = localConfirmedIds.has(payroll.id);
  const displayStatus =
    isLocallyConfirmed && payroll.status === "DRAFT" ? "CONFIRMED" : payroll.status;
  const canConfirm = displayStatus === "DRAFT" || displayStatus === "CONFIRMED";
  const isAlreadyConfirmed = displayStatus === "CONFIRMED" || displayStatus === "PAID";

  const totalMinutes = payroll.totalMinutes ?? 0;
  const totalHours = Math.floor(totalMinutes / 60);
  const hourlyEarnings =
    payroll.hourlyRate && totalHours > 0
      ? payroll.hourlyRate * totalHours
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
        {payroll.hourlyRate != null && (
          <Row
            label="Lương theo giờ"
            value={`${formatCurrency(payroll.hourlyRate)}/giờ`}
          />
        )}
        {hourlyEarnings != null && totalHours > 0 && (
          <Row label="Thu nhập theo giờ" value={formatCurrency(hourlyEarnings)} />
        )}
        {payroll.baseSalary != null && payroll.baseSalary > 0 && (
          <Row label="Lương cơ bản" value={formatCurrency(payroll.baseSalary)} />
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
            {formatCurrency(payroll.netSalary)}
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
          {isLocallyConfirmed && payroll.status === "DRAFT" && (
            <span className="ml-auto text-xs text-gray-400">(lưu cục bộ)</span>
          )}
        </div>
      ) : (
        canConfirm && (
          <button
            onClick={() => onConfirm(payroll)}
            disabled={confirming}
            className="mt-4 w-full rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 active:scale-95 disabled:opacity-60 dark:bg-orange-600 dark:hover:bg-orange-500"
          >
            {confirming ? "Đang xác nhận…" : "✓ Xác nhận đã nhận lương"}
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
          Xác nhận đã nhận lương?
        </h3>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          Bạn xác nhận đã nhận lương kỳ{" "}
          <strong className="text-gray-700 dark:text-gray-200">
            {formatPayrollMonth(payroll.month)}
          </strong>{" "}
          với số tiền{" "}
          <strong className="text-emerald-600 dark:text-emerald-400">
            {formatCurrency(payroll.netSalary)}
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

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [payrolls, setPayrolls] = useState<EmployeePayroll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noEmployee, setNoEmployee] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const monthOptions = getLast12Months();

  // Confirm dialog state
  const [confirmTarget, setConfirmTarget] = useState<EmployeePayroll | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Local confirmed set (from localStorage)
  const [localConfirmedIds, setLocalConfirmedIds] = useState<Set<string>>(new Set());

  // Load local confirmed on mount
  useEffect(() => {
    const local = getLocalConfirmedPayrolls();
    setLocalConfirmedIds(new Set(Object.keys(local)));
  }, []);

  // Step 1: find this user's employee record (dùng cache tức thì nếu đã có)
  useEffect(() => {
    if (!user?.id) return;
    let isMounted = true;
    const cachedEmployees = apiClient.getCached<Employee[]>(API_ENDPOINTS.EMPLOYEES.LIST);
    const cachedFound = cachedEmployees?.find((e) => e.userId === user.id);
    if (cachedFound) {
      setEmployee(cachedFound);
      setLoading(false);
    }

    async function findEmployee() {
      if (!cachedFound) setLoading(true);
      setError(null);
      setNoEmployee(false);
      try {
        const res = await apiClient.employees.getEmployees();
        if (!isMounted) return;
        if (!res.success || !res.data) {
          if (!cachedFound) setError("Không thể tải dữ liệu nhân viên.");
          return;
        }
        const employees: Employee[] = Array.isArray(res.data) ? res.data : [res.data];
        const found = employees.find((e) => e.userId === user!.id);
        if (!found) {
          setNoEmployee(true);
          return;
        }
        setEmployee(found);
      } catch {
        if (!isMounted) return;
        if (!cachedFound) setError("Lỗi kết nối máy chủ.");
      } finally {
        if (isMounted && !cachedFound) setLoading(false);
      }
    }
    findEmployee();
    return () => {
      isMounted = false;
    };
  }, [user]);

  // Step 2: load payrolls for this employee
  const loadPayrolls = useCallback(async () => {
    if (!employee) return;
    const params = new URLSearchParams();
    params.append("employeeId", employee.id);
    if (selectedMonth) params.append("month", selectedMonth);
    const cachedPayrolls = apiClient.getCached<EmployeePayroll[] | EmployeePayroll>(
      `${API_ENDPOINTS.PAYROLL.LIST}?${params.toString()}`
    );
    if (cachedPayrolls !== undefined) {
      const list: EmployeePayroll[] = Array.isArray(cachedPayrolls) ? [...cachedPayrolls] : [cachedPayrolls];
      list.sort((a, b) => b.month.localeCompare(a.month));
      setPayrolls(list);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await apiClient.payroll.getPayrolls(
        employee.id,
        selectedMonth || undefined
      );
      if (!res.success || res.data === undefined) {
        if (cachedPayrolls === undefined) setPayrolls([]);
        return;
      }
      const list: EmployeePayroll[] = Array.isArray(res.data) ? res.data : [res.data];
      // Sort newest first
      list.sort((a, b) => b.month.localeCompare(a.month));
      setPayrolls(list);
    } catch {
      if (cachedPayrolls === undefined) setError("Không thể tải bảng lương.");
    } finally {
      setLoading(false);
    }
  }, [employee, selectedMonth]);

  useEffect(() => {
    if (employee) loadPayrolls();
  }, [employee, loadPayrolls]);

  // Handle confirm action
  const handleConfirmRequest = useCallback((payroll: EmployeePayroll) => {
    setConfirmTarget(payroll);
  }, []);

  const handleConfirmCancel = useCallback(() => {
    setConfirmTarget(null);
  }, []);

  const handleConfirmExecute = useCallback(async () => {
    if (!confirmTarget || !user) return;
    setConfirming(true);
    setConfirmingId(confirmTarget.id);
    try {
      const res = await apiClient.payroll.confirm(confirmTarget.id);
      if (res.success && res.data) {
        // Update list with new data from server
        setPayrolls((prev) =>
          prev.map((p) => (p.id === confirmTarget.id ? (res.data as EmployeePayroll) : p))
        );
      } else {
        // Fallback: save locally
        saveLocalConfirmedPayroll(confirmTarget.id, {
          confirmedBy: user.name ?? user.email,
        });
        setLocalConfirmedIds((prev) => new Set([...prev, confirmTarget.id]));
      }
    } catch {
      // Fallback on network error
      saveLocalConfirmedPayroll(confirmTarget.id, {
        confirmedBy: user.name ?? user.email,
      });
      setLocalConfirmedIds((prev) => new Set([...prev, confirmTarget.id]));
    } finally {
      setConfirming(false);
      setConfirmingId(null);
      setConfirmTarget(null);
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

      {/* No employee record */}
      {!loading && !error && noEmployee && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="mb-3 text-4xl">📋</div>
          <p className="text-base font-semibold text-gray-700 dark:text-gray-200">
            Chưa có hồ sơ nhân viên
          </p>
          <p className="mt-1 text-sm text-gray-400">
            Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên. Vui lòng liên hệ quản lý.
          </p>
        </div>
      )}

      {/* Empty payrolls */}
      {!loading && !error && !noEmployee && employee && payrolls.length === 0 && (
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
              onConfirm={handleConfirmRequest}
              confirming={confirmingId === payroll.id && confirming}
              localConfirmedIds={localConfirmedIds}
            />
          ))}
        </div>
      )}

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
