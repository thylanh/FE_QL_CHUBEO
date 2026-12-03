"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { apiClient, API_ENDPOINTS, withBranchQuery } from "@/lib/apiConfig";
import { useAuth } from "@/context/AuthContext";
import { useBranch } from "@/context/BranchContext";
import type {
  AttendanceApprovalStatus,
  AttendanceStatus,
  AttendanceSummary,
  Employee,
  EmployeeAttendance,
  EmployeePayroll,
  EmployeeStatus,
  UpdateAttendanceInput,
} from "@/type/interface";

const statusClasses: Record<EmployeeStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20",
  INACTIVE: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20",
  RESIGNED: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/20",
};

const statusLabels: Record<EmployeeStatus, string> = {
  ACTIVE: "Đang làm",
  INACTIVE: "Tạm nghỉ",
  RESIGNED: "Đã nghỉ",
};

const attendanceStatusLabels: Record<AttendanceStatus, string> = {
  PRESENT: "Có mặt",
  LATE: "Đi muộn",
  ABSENT: "Vắng mặt",
  LEAVE: "Nghỉ phép",
  OFF: "Nghỉ",
  HOLIDAY: "Ngày lễ",
};

const approvalStatusLabels: Record<AttendanceApprovalStatus, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
};

const approvalStatusClasses: Record<AttendanceApprovalStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20",
  REJECTED: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/20",
};

function toDateTimeLocalValue(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

function formatMinutesAsHours(minutes?: number): string {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) return "0 giờ";
  const hours = minutes / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} giờ`;
}

function formatCurrency(value?: number | null) {
  if (typeof value !== "number" || Number.isNaN(value)) return "0đ";
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value)}đ`;
}

function formatPayrollMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return month;
  return new Intl.DateTimeFormat("vi-VN", { month: "2-digit", year: "numeric" }).format(
    new Date(year, monthNumber - 1, 1),
  );
}

function formatWorkedTime(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} giờ ${minutes} phút`;
}

function formatDayMonth(value?: string | Date | null) {
  if (!value) return "-";
  const date = typeof value === "string" ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value.toString();
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatTimeWithDate(value?: string | Date | null) {
  if (!value) return "-";
  const date = typeof value === "string" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return (
    <div className="flex flex-col items-start">
      <span>{date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
      <span className="text-[10px] text-gray-500 dark:text-gray-400">{formatDayMonth(date)}</span>
    </div>
  );
}

function getInitials(name?: string | null) {
  if (!name) return "NV";
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function dedupeEmployeesById(list: Employee[]): Employee[] {
  const seen = new Set<string>();
  const result: Employee[] = [];
  for (const emp of list) {
    if (!emp?.id) {
      if (emp) result.push(emp);
      continue;
    }
    if (!seen.has(emp.id)) {
      seen.add(emp.id);
      result.push(emp);
    }
  }
  return result;
}

export default function EmployeeManagement() {
  const { user } = useAuth();
  const { currentBranchId } = useBranch();
  const canManageEmployees = user?.role === "ADMIN" || user?.role === "MANAGER";
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | EmployeeStatus>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attendanceRecords, setAttendanceRecords] = useState<EmployeeAttendance[]>([]);
  const [selectedAttendanceList, setSelectedAttendanceList] = useState<EmployeeAttendance[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null);
  const [attendanceMonth, setAttendanceMonth] = useState(new Date().toISOString().slice(0, 7));
  const [approvalFilter, setApprovalFilter] = useState<"" | AttendanceApprovalStatus>("");
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [attendanceNotice, setAttendanceNotice] = useState<string | null>(null);
  const [editingAttendance, setEditingAttendance] = useState<EmployeeAttendance | null>(null);
  const [editCheckIn, setEditCheckIn] = useState("");
  const [editCheckOut, setEditCheckOut] = useState("");
  const [editTotalMinutes, setEditTotalMinutes] = useState("");
  const [editOvertimeMinutes, setEditOvertimeMinutes] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editApprovalStatus, setEditApprovalStatus] = useState<AttendanceApprovalStatus>("PENDING");
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);
  const [approvingAttendanceId, setApprovingAttendanceId] = useState<string | null>(null);

  const [payrollRecords, setPayrollRecords] = useState<EmployeePayroll[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [isPayrollFormOpen, setIsPayrollFormOpen] = useState(false);
  const [payrollMonth, setPayrollMonth] = useState(new Date().toISOString().slice(0, 7));
  const [bonus, setBonus] = useState("");
  const [deduction, setDeduction] = useState("");
  const [payrollError, setPayrollError] = useState<string | null>(null);
  const [payrollNotice, setPayrollNotice] = useState<string | null>(null);
  const [isCreatingPayroll, setIsCreatingPayroll] = useState(false);
  const [isPayingPayroll, setIsPayingPayroll] = useState(false);

  const loadSelectedEmployeeAttendance = useCallback(
    async (empId: string) => {
      const [listRes, summaryRes] = await Promise.all([
        apiClient.attendance.getAttendance({
          employeeId: empId,
          month: attendanceMonth || undefined,
          approvalStatus: approvalFilter || undefined,
          branchId: currentBranchId,
        }),
        apiClient.attendance.getSummary({
          employeeId: empId,
          month: attendanceMonth || undefined,
          branchId: currentBranchId,
        }),
      ]);
      if (listRes.success && listRes.data) {
        setSelectedAttendanceList(listRes.data);
      }
      if (summaryRes.success && summaryRes.data) {
        setAttendanceSummary(summaryRes.data);
      }
    },
    [attendanceMonth, approvalFilter, currentBranchId]
  );

  const loadAttendanceData = async () => {
    const response = await apiClient.attendance.getAttendance(undefined, currentBranchId);
    if (response.success && response.data) {
      const list = Array.isArray(response.data) ? response.data : [response.data];
      setAttendanceRecords(list as EmployeeAttendance[]);
    }
    if (selectedEmployeeId) {
      await loadSelectedEmployeeAttendance(selectedEmployeeId);
    }
  };

  useEffect(() => {
    if (!canManageEmployees) {
      setLoading(false);
      return;
    }

    const fetchAll = async () => {
      const cachedEmployees = apiClient.getCached<Employee[]>(
        withBranchQuery(API_ENDPOINTS.EMPLOYEES.LIST, currentBranchId)
      );
      const cachedAttendance = apiClient.getCached<EmployeeAttendance[]>(
        withBranchQuery(API_ENDPOINTS.ATTENDANCE.LIST, currentBranchId)
      );
      if (cachedEmployees) {
        const list = Array.isArray(cachedEmployees) ? cachedEmployees : [cachedEmployees];
        setEmployees(dedupeEmployeesById(list));
        setLoading(false);
      } else {
        setLoading(true);
      }
      if (cachedAttendance) {
        setAttendanceRecords(Array.isArray(cachedAttendance) ? cachedAttendance : [cachedAttendance]);
      }
      setError(null);

      const [employeeResponse, attendanceResponse] = await Promise.all([
        apiClient.employees.getEmployees(currentBranchId),
        apiClient.attendance.getAttendance(undefined, currentBranchId),
      ]);

      if (employeeResponse.success && employeeResponse.data) {
        const list = Array.isArray(employeeResponse.data) ? employeeResponse.data : [employeeResponse.data];
        setEmployees(dedupeEmployeesById(list as Employee[]));
      } else if (!cachedEmployees) {
        setError(employeeResponse.error || "Không thể tải danh sách nhân viên.");
      }

      if (attendanceResponse.success && attendanceResponse.data) {
        const list = Array.isArray(attendanceResponse.data) ? attendanceResponse.data : [attendanceResponse.data];
        setAttendanceRecords(list as EmployeeAttendance[]);
      }

      setLoading(false);
    };

    void fetchAll();
  }, [canManageEmployees, currentBranchId]);

  useEffect(() => {
    let isMounted = true;
    if (!selectedEmployeeId) {
      return () => {
        isMounted = false;
      };
    }

    const fetchAttendanceDetail = async () => {
      const [listRes, summaryRes] = await Promise.all([
        apiClient.attendance.getAttendance({
          employeeId: selectedEmployeeId,
          month: attendanceMonth || undefined,
          approvalStatus: approvalFilter || undefined,
          branchId: currentBranchId,
        }),
        apiClient.attendance.getSummary({
          employeeId: selectedEmployeeId,
          month: attendanceMonth || undefined,
          branchId: currentBranchId,
        }),
      ]);
      if (!isMounted) return;
      if (listRes.success && listRes.data) {
        setSelectedAttendanceList(listRes.data);
        setAttendanceError(null);
      } else {
        setAttendanceError(listRes.error || "Không thể tải lịch sử chấm công.");
      }
      if (summaryRes.success && summaryRes.data) {
        setAttendanceSummary(summaryRes.data);
      } else {
        setAttendanceSummary(null);
      }
    };

    void fetchAttendanceDetail();
    return () => {
      isMounted = false;
    };
  }, [selectedEmployeeId, attendanceMonth, approvalFilter, currentBranchId]);

  useEffect(() => {
    let isMounted = true;

    if (!selectedEmployeeId) {
      return () => {
        isMounted = false;
      };
    }

    const loadPayroll = async () => {
      const response = await apiClient.payroll.getPayrolls(
        selectedEmployeeId,
        payrollMonth || undefined,
        currentBranchId,
      );
      if (!isMounted) return;

      if (!response.success) {
        setError(response.error || "Không thể tải bảng lương.");
        return;
      }

      const records = response.data;
      if (!Array.isArray(records)) {
        setError("Dữ liệu bảng lương không đúng định dạng API trả về.");
        return;
      }

      setPayrollRecords(records);
    };

    void loadPayroll();

    return () => {
      isMounted = false;
    };
  }, [selectedEmployeeId, payrollMonth, currentBranchId]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      const term = search.toLowerCase();
      const matchesSearch =
        !term ||
        employee.fullName?.toLowerCase().includes(term) ||
        employee.code?.toLowerCase().includes(term) ||
        employee.phone?.toLowerCase().includes(term) ||
        employee.email?.toLowerCase().includes(term);
      const matchesStatus = selectedStatus === "ALL" || employee.status === selectedStatus;
      return matchesSearch && matchesStatus;
    });
  }, [employees, search, selectedStatus]);

  const totalActive = employees.filter((employee) => employee.status === "ACTIVE").length;
  const totalInactive = employees.filter((employee) => employee.status === "INACTIVE").length;
  const totalResigned = employees.filter((employee) => employee.status === "RESIGNED").length;
  const selectedEmployee = employees.find((employee) => employee.id === selectedEmployeeId) ?? null;
  const selectedAttendance =
    selectedAttendanceList.length > 0 || attendanceMonth || approvalFilter
      ? selectedAttendanceList
      : attendanceRecords.filter((record) => record.employeeId === selectedEmployeeId);
  const selectedPayroll = payrollRecords.filter((record) => record.employeeId === selectedEmployeeId);
  const targetMonthPayroll = selectedPayroll.find((record) => record.month === payrollMonth.trim()) ?? null;
  const isTargetMonthLocked = Boolean(
    targetMonthPayroll && (targetMonthPayroll.status === "CONFIRMED" || targetMonthPayroll.status === "PAID")
  );

  const openPayrollForm = (existingPayroll?: EmployeePayroll | null) => {
    if (existingPayroll && (existingPayroll.status === "CONFIRMED" || existingPayroll.status === "PAID")) {
      setPayrollError("Bảng lương đã được nhân viên xác nhận hoặc thanh toán nên không thể chỉnh sửa.");
      return;
    }
    setPayrollError(null);
    setPayrollNotice(null);
    if (existingPayroll) {
      setPayrollMonth(existingPayroll.month);
      setBonus(String(existingPayroll.bonus ?? 0));
      setDeduction(String(existingPayroll.deduction ?? 0));
    } else {
      setBonus("");
      setDeduction("");
    }
    setIsPayrollFormOpen(true);
  };

  const handleCreatePayroll = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEmployeeId) {
      setPayrollError("Vui lòng chọn nhân viên cần tạo lương.");
      return;
    }

    const normalizedMonth = payrollMonth.trim();
    if (!/^\d{4}-\d{2}$/.test(normalizedMonth)) {
      setPayrollError("Vui lòng chọn tháng tính lương hợp lệ (YYYY-MM).");
      return;
    }

    const existingForMonth = selectedPayroll.find((record) => record.month === normalizedMonth);
    if (existingForMonth && (existingForMonth.status === "CONFIRMED" || existingForMonth.status === "PAID")) {
      setPayrollError("Bảng lương tháng này đã được nhân viên xác nhận hoặc thanh toán, không thể chỉnh sửa.");
      return;
    }

    const parsedBonus = bonus.trim() === "" ? 0 : Number(bonus);
    const parsedDeduction = deduction.trim() === "" ? 0 : Number(deduction);
    if (
      !Number.isFinite(parsedBonus) ||
      parsedBonus < 0 ||
      !Number.isFinite(parsedDeduction) ||
      parsedDeduction < 0
    ) {
      setPayrollError("Tiền thưởng và tiền khấu trừ phải là số không âm.");
      return;
    }

    setIsCreatingPayroll(true);
    setPayrollError(null);
    setPayrollNotice(null);
    const hourlyRateFromBaseSalary =
      selectedEmployee?.baseSalary != null && Number.isFinite(Number(selectedEmployee.baseSalary))
        ? Math.max(0, Number(selectedEmployee.baseSalary))
        : undefined;
    try {
      const response =
        existingForMonth && existingForMonth.id
          ? await apiClient.payroll.updatePayroll(existingForMonth.id, {
            ...(hourlyRateFromBaseSalary !== undefined ? { hourlyRate: hourlyRateFromBaseSalary } : {}),
            bonus: parsedBonus,
            deduction: parsedDeduction,
          })
          : await apiClient.payroll.calculate({
            employeeId: selectedEmployeeId,
            month: normalizedMonth,
            ...(hourlyRateFromBaseSalary !== undefined ? { hourlyRate: hourlyRateFromBaseSalary } : {}),
            bonus: parsedBonus,
            deduction: parsedDeduction,
          });

      if (!response.success) {
        setPayrollError(response.error || "Không thể tạo bảng lương.");
        return;
      }

      const createdPayroll = response.data;
      if (createdPayroll && createdPayroll.id) {
        setPayrollRecords((current) => {
          const withoutDuplicate = current.filter(
            (item) => item.id !== createdPayroll.id && !(item.employeeId === createdPayroll.employeeId && item.month === createdPayroll.month)
          );
          return [createdPayroll, ...withoutDuplicate];
        });
      }

      const payrollResponse = await apiClient.payroll.getPayrolls(
        selectedEmployeeId,
        normalizedMonth,
        currentBranchId,
      );
      if (payrollResponse.success && Array.isArray(payrollResponse.data) && payrollResponse.data.length > 0) {
        setPayrollRecords(payrollResponse.data);
      }

      setIsPayrollFormOpen(false);
      setBonus("");
      setDeduction("");
      setPayrollNotice(
        existingForMonth
          ? `Đã cập nhật bảng lương ${formatPayrollMonth(normalizedMonth)}.`
          : `Đã tạo bảng lương ${formatPayrollMonth(normalizedMonth)}.`
      );
    } catch (createError) {
      setPayrollError(createError instanceof Error ? createError.message : "Đã xảy ra lỗi khi tạo lương.");
    } finally {
      setIsCreatingPayroll(false);
    }
  };

  const handlePayPayroll = async (payroll: EmployeePayroll) => {
    if (payroll.status === "PAID") return;
    setIsPayingPayroll(true);
    setPayrollError(null);
    setPayrollNotice(null);
    try {
      const response = await apiClient.payroll.pay(payroll.id);
      if (!response.success) {
        setPayrollError(response.error || "Không thể đánh dấu đã thanh toán.");
        return;
      }
      const updated = response.data?.id ? response.data : { ...payroll, status: "PAID" as const };
      setPayrollRecords((current) =>
        current.map((item) => (item.id === payroll.id ? updated : item))
      );
      setPayrollNotice(`Đã thanh toán bảng lương ${formatPayrollMonth(payroll.month)}.`);
    } catch (payError) {
      setPayrollError(payError instanceof Error ? payError.message : "Đã xảy ra lỗi khi thanh toán lương.");
    } finally {
      setIsPayingPayroll(false);
    }
  };

  const openEditAttendanceModal = (record: EmployeeAttendance) => {
    setEditingAttendance(record);
    setEditCheckIn(toDateTimeLocalValue(record.checkIn));
    setEditCheckOut(toDateTimeLocalValue(record.checkOut));
    setEditTotalMinutes(record.totalMinutes != null ? String(record.totalMinutes) : "");
    setEditOvertimeMinutes(record.overtimeMinutes != null ? String(record.overtimeMinutes) : "");
    setEditReason(record.reason || record.note || "");
    setEditApprovalStatus(record.approvalStatus || "PENDING");
    setAttendanceError(null);
    setAttendanceNotice(null);
  };

  const buildAttendanceUpdatePayload = (): UpdateAttendanceInput | null => {
    const payload: UpdateAttendanceInput = {};
    if (editCheckIn) {
      const d = new Date(editCheckIn);
      if (Number.isNaN(d.getTime())) {
        setAttendanceError("Thời gian Check-in không hợp lệ.");
        return null;
      }
      payload.checkIn = d.toISOString();
    }
    if (editCheckOut) {
      const d = new Date(editCheckOut);
      if (Number.isNaN(d.getTime())) {
        setAttendanceError("Thời gian Check-out không hợp lệ.");
        return null;
      }
      payload.checkOut = d.toISOString();
    }
    if (editTotalMinutes.trim() !== "") {
      const mins = Number(editTotalMinutes);
      if (!Number.isFinite(mins) || mins < 0) {
        setAttendanceError("Tổng phút làm phải là số không âm.");
        return null;
      }
      payload.totalMinutes = Math.round(mins);
    }
    if (editOvertimeMinutes.trim() !== "") {
      const ot = Number(editOvertimeMinutes);
      if (!Number.isFinite(ot) || ot < 0) {
        setAttendanceError("Số phút tăng ca phải là số không âm.");
        return null;
      }
      payload.overtimeMinutes = Math.round(ot);
    }
    const trimmedReason = editReason.trim();
    if (trimmedReason) {
      payload.reason = trimmedReason;
      payload.note = trimmedReason;
    }
    payload.approvalStatus = editApprovalStatus;
    return payload;
  };

  const handleSaveAttendance = async (approveImmediately: boolean) => {
    if (!editingAttendance?.id) {
      setAttendanceError("Không tìm thấy mã bản ghi chấm công để cập nhật.");
      return;
    }
    const payload = buildAttendanceUpdatePayload();
    if (!payload) return;

    setIsSavingAttendance(true);
    setAttendanceError(null);
    setAttendanceNotice(null);
    try {
      const response = approveImmediately
        ? await apiClient.attendance.approveAttendance(editingAttendance.id, {
          ...payload,
          approvalStatus: "APPROVED",
        })
        : await apiClient.attendance.updateAttendance(editingAttendance.id, payload);

      if (!response.success) {
        setAttendanceError(response.error || "Không thể cập nhật chấm công.");
        return;
      }
      setEditingAttendance(null);
      setAttendanceNotice(
        approveImmediately ? "Đã chỉnh sửa và duyệt công thành công." : "Đã cập nhật dữ liệu chấm công."
      );
      if (selectedEmployeeId) {
        await loadSelectedEmployeeAttendance(selectedEmployeeId);
      }
    } catch {
      setAttendanceError("Lỗi kết nối khi cập nhật chấm công.");
    } finally {
      setIsSavingAttendance(false);
    }
  };

  const handleQuickApproveAttendance = async (record: EmployeeAttendance) => {
    if (!record.id) return;
    setApprovingAttendanceId(record.id);
    setAttendanceError(null);
    setAttendanceNotice(null);
    try {
      const response = await apiClient.attendance.approveAttendance(record.id, {
        approvalStatus: "APPROVED",
      });
      if (!response.success) {
        setAttendanceError(response.error || "Không thể duyệt bản ghi chấm công.");
        return;
      }
      setAttendanceNotice("Đã duyệt chấm công.");
      if (selectedEmployeeId) {
        await loadSelectedEmployeeAttendance(selectedEmployeeId);
      }
    } catch {
      setAttendanceError("Lỗi kết nối khi duyệt chấm công.");
    } finally {
      setApprovingAttendanceId(null);
    }
  };

  const handleQuickAttendance = async (employee: Employee) => {
    const response = await apiClient.attendance.checkIn({
      employeeId: employee.id,
      checkIn: new Date().toISOString(),
      note: "Chấm công từ dashboard",
    });

    if (response.success) {
      const today = new Date().toISOString().slice(0, 10);
      const payload = response.data as EmployeeAttendance | undefined;
      const localStamp = new Date().toISOString().replace(/[-:T.]/g, "");
      const incoming = payload ?? {
        id: `local-${employee.id}-${today}-${localStamp}`,
        employeeId: employee.id,
        workDate: today,
        checkIn: new Date().toISOString(),
        checkOut: null,
        status: "PRESENT",
        note: "Chấm công từ dashboard",
      };

      setAttendanceRecords((current) => {
        const existingIndex = current.findIndex((record) => record.employeeId === employee.id && record.workDate === today);
        const nextRecord: EmployeeAttendance = {
          ...incoming,
          employeeId: employee.id,
          workDate: today,
          checkIn: incoming.checkIn ?? new Date().toISOString(),
          status: incoming.status ?? "PRESENT",
          note: incoming.note ?? "Chấm công từ dashboard",
        };

        if (existingIndex >= 0) {
          const cloned = [...current];
          cloned[existingIndex] = nextRecord;
          return cloned;
        }

        return [nextRecord, ...current];
      });

      setError(null);
      alert("Đã ghi nhận chấm công thành công.");
      await loadAttendanceData();
    } else {
      setError(response.error || "Không thể ghi nhận chấm công.");
    }
  };

  const handleCheckout = async (employee: Employee) => {
    const response = await apiClient.attendance.checkOut({
      employeeId: employee.id,
      checkOut: new Date().toISOString(),
      note: "Check-out từ dashboard",
    });

    if (response.success) {
      const today = new Date().toISOString().slice(0, 10);
      const payload = response.data as EmployeeAttendance | undefined;
      const localStamp = new Date().toISOString().replace(/[-:T.]/g, "");
      const incoming = payload ?? {
        id: `local-${employee.id}-${today}-${localStamp}`,
        employeeId: employee.id,
        workDate: today,
        checkIn: null,
        checkOut: new Date().toISOString(),
        status: "PRESENT",
        note: "Check-out từ dashboard",
      };

      setAttendanceRecords((current) => {
        const existingIndex = current.findIndex((record) => record.employeeId === employee.id && record.workDate === today);
        const nextRecord: EmployeeAttendance = {
          ...incoming,
          employeeId: employee.id,
          workDate: today,
          checkOut: incoming.checkOut ?? new Date().toISOString(),
          status: incoming.status ?? "PRESENT",
          note: incoming.note ?? "Check-out từ dashboard",
        };

        if (existingIndex >= 0) {
          const cloned = [...current];
          cloned[existingIndex] = nextRecord;
          return cloned;
        }

        return [nextRecord, ...current];
      });

      setError(null);
      alert("Đã ghi nhận check-out thành công.");
      await loadAttendanceData();
    } else {
      setError(response.error || "Không thể ghi nhận check-out.");
    }
  };

  if (!canManageEmployees) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
      >
        Bạn không có quyền truy cập trang quản lý nhân sự.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Tổng nhân viên" value={String(employees.length)} detail="Toàn bộ đội ngũ" tone="amber" icon="users" />
        <MetricCard label="Đang làm" value={String(totalActive)} detail="Đang hoạt động" tone="green" icon="active" />
        <MetricCard label="Tạm nghỉ" value={String(totalInactive)} detail="Chưa làm việc" tone="orange" icon="leave" />
        <MetricCard label="Đã nghỉ" value={String(totalResigned)} detail="Không còn làm" tone="blue" icon="calendar" />
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Danh sách nhân viên</h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Quản lý hồ sơ, chấm công và lương nhân viên
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm theo tên, mã, email"
                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 pr-10 text-sm text-gray-700 outline-none transition focus:border-amber-400 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200 sm:w-72"
              />
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" stroke="currentColor" strokeWidth="1.8">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" strokeLinecap="round" />
              </svg>
            </div>

            <select
              value={selectedStatus}
              onChange={(event) => setSelectedStatus(event.target.value as "ALL" | EmployeeStatus)}
              className="h-11 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-amber-400 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
            >
              <option value="ALL">Tất cả</option>
              <option value="ACTIVE">Đang làm</option>
              <option value="INACTIVE">Tạm nghỉ</option>
              <option value="RESIGNED">Đã nghỉ</option>
            </select>

          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="bg-gray-50 dark:bg-gray-900/60">
              <tr className="text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="px-4 py-3">Nhân viên</th>
                <th className="px-4 py-3">Phòng ban</th>
                <th className="px-4 py-3">Liên hệ</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Lương cơ bản</th>
                <th className="px-4 py-3 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center text-sm text-gray-500 dark:text-gray-400">
                    Đang tải dữ liệu nhân viên...
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center text-sm text-gray-500 dark:text-gray-400">
                    Không tìm thấy nhân viên phù hợp.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((employee, index) => (
                  <tr
                    key={`${employee.id || "employee"}-${index}`}
                    className={`cursor-pointer transition hover:bg-amber-50/30 dark:hover:bg-white/[0.02] ${selectedEmployeeId === employee.id ? "bg-amber-50/40 dark:bg-amber-500/10" : ""}`}
                    onClick={() => setSelectedEmployeeId((current) => (current === employee.id ? null : employee.id))}
                  >
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-sm font-bold text-white">
                          {getInitials(employee.fullName)}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 dark:text-white">{employee.fullName}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">{employee.code || employee.id} · {employee.position || "Nhân viên"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-700 dark:text-gray-200">{employee.department || "Chưa cập nhật"}</td>
                    <td className="px-4 py-4 text-sm text-gray-700 dark:text-gray-200">
                      <span className="block">{employee.phone || "-"}</span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400">{employee.email || "-"}</span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusClasses[employee.status || "ACTIVE"]}`}>
                        {statusLabels[employee.status || "ACTIVE"]}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-sm font-semibold text-gray-800 dark:text-gray-200">{formatCurrency(employee.baseSalary)}</td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex flex-col items-end gap-2">
                        <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          Ngày chấm công: {new Date().toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}
                        </span>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleQuickAttendance(employee);
                            }}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/15"
                          >
                            Vào ca
                          </button>

                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleCheckout(employee);
                            }}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                          >
                            Ra ca
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedEmployee && (
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Chấm công - {selectedEmployee.fullName}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Vào sau 08:30 tính đi muộn · Làm trên 8 giờ tính tăng ca
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="month"
                  aria-label="Lọc chấm công theo tháng"
                  value={attendanceMonth}
                  onChange={(event) => setAttendanceMonth(event.target.value)}
                  className="h-9 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 outline-none focus:border-amber-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                />
                <select
                  aria-label="Lọc trạng thái duyệt công"
                  value={approvalFilter}
                  onChange={(event) => setApprovalFilter(event.target.value as "" | AttendanceApprovalStatus)}
                  className="h-9 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 outline-none focus:border-amber-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="PENDING">Chờ duyệt</option>
                  <option value="APPROVED">Đã duyệt</option>
                  <option value="REJECTED">Từ chối</option>
                </select>
              </div>
            </div>

            {attendanceSummary && (
              <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl bg-gray-50 p-2.5 dark:bg-white/[0.03]">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Ngày làm</p>
                  <p className="mt-0.5 text-sm font-bold text-gray-900 dark:text-white">
                    {attendanceSummary.totalDays ?? attendanceSummary.workDays ?? attendanceSummary.workingDays ?? 0} ngày
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50/70 p-2.5 dark:bg-sky-500/10">
                  <p className="text-[11px] text-sky-700 dark:text-sky-300">Tổng giờ làm</p>
                  <p className="mt-0.5 text-sm font-bold text-sky-800 dark:text-sky-200">
                    {(attendanceSummary.totalHours ?? attendanceSummary.hoursWorked) != null
                      ? `${Number(attendanceSummary.totalHours ?? attendanceSummary.hoursWorked).toFixed(1)} giờ`
                      : formatMinutesAsHours(attendanceSummary.totalMinutes)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-2.5 dark:bg-emerald-500/10">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Tăng ca (&gt;8h)</p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                    {attendanceSummary.overtimeHours != null
                      ? `${Number(attendanceSummary.overtimeHours).toFixed(1)} giờ`
                      : formatMinutesAsHours(attendanceSummary.overtimeMinutes)}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/80 p-2.5 dark:bg-amber-500/10">
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">Đi muộn (&gt;08:30)</p>
                  <p className="mt-0.5 text-sm font-bold text-amber-800 dark:text-amber-200">
                    {attendanceSummary.lateCount ?? attendanceSummary.lateDays ?? 0} lần
                  </p>
                </div>
              </div>
            )}

            {attendanceNotice && (
              <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                ✓ {attendanceNotice}
              </div>
            )}
            {attendanceError && (
              <div role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300">
                {attendanceError}
              </div>
            )}

            {editingAttendance && (
              <div className="mb-4 space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-500/20 dark:bg-amber-500/5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Chỉnh sửa &amp; Duyệt công ({formatDayMonth(editingAttendance.workDate)})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setEditingAttendance(null)}
                    className="text-xs font-semibold text-gray-500 hover:text-gray-800 dark:text-gray-400"
                  >
                    Đóng
                  </button>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Check-in
                    <input
                      type="datetime-local"
                      value={editCheckIn}
                      onChange={(event) => setEditCheckIn(event.target.value)}
                      className="mt-1 block h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                    />
                  </label>
                  <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Check-out
                    <input
                      type="datetime-local"
                      value={editCheckOut}
                      onChange={(event) => setEditCheckOut(event.target.value)}
                      className="mt-1 block h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                    />
                  </label>
                  <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Tổng phút làm (tuỳ chọn)
                    <input
                      type="number"
                      min="0"
                      value={editTotalMinutes}
                      onChange={(event) => setEditTotalMinutes(event.target.value)}
                      placeholder="Tự động theo giờ vào/ra"
                      className="mt-1 block h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                    />
                  </label>
                  <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Phút tăng ca (tuỳ chọn)
                    <input
                      type="number"
                      min="0"
                      value={editOvertimeMinutes}
                      onChange={(event) => setEditOvertimeMinutes(event.target.value)}
                      placeholder="Tự động > 8 giờ"
                      className="mt-1 block h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                    />
                  </label>
                  <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Trạng thái duyệt
                    <select
                      value={editApprovalStatus}
                      onChange={(event) => setEditApprovalStatus(event.target.value as AttendanceApprovalStatus)}
                      className="mt-1 block h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                    >
                      <option value="PENDING">Chờ duyệt</option>
                      <option value="APPROVED">Đã duyệt</option>
                      <option value="REJECTED">Từ chối</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Lý do / Ghi chú
                    <input
                      type="text"
                      value={editReason}
                      onChange={(event) => setEditReason(event.target.value)}
                      placeholder="VD: Quên bấm ra ca, điều chỉnh giờ..."
                      className="mt-1 block h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSavingAttendance}
                    onClick={() => void handleSaveAttendance(false)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                  >
                    {isSavingAttendance ? "Đang lưu..." : "Lưu chỉnh sửa"}
                  </button>
                  <button
                    type="button"
                    disabled={isSavingAttendance}
                    onClick={() => void handleSaveAttendance(true)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {isSavingAttendance ? "Đang duyệt..." : "✓ Lưu & Duyệt công"}
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="min-w-full text-left">
                <thead className="bg-gray-50 dark:bg-gray-900/60">
                  <tr className="text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <th className="px-3 py-3">Check-in</th>
                    <th className="px-3 py-3">Check-out</th>
                    <th className="px-3 py-3">Giờ công</th>
                    <th className="px-3 py-3">Trạng thái</th>
                    <th className="px-3 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">Chưa có dữ liệu chấm công.</td>
                    </tr>
                  ) : (
                    selectedAttendance.slice(0, 15).map((record, index) => {
                      const approval = record.approvalStatus || "PENDING";
                      const workedLabel =
                        record.totalMinutes != null
                          ? formatWorkedTime(record.totalMinutes)
                          : record.hoursWorked != null
                            ? `${Number(record.hoursWorked).toFixed(1)} giờ`
                            : "—";
                      return (
                        <tr key={`${record.id || `${record.employeeId}-${record.workDate}`}-${index}`} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="px-3 py-3 text-sm text-gray-700 dark:text-gray-200">{formatTimeWithDate(record.checkIn)}</td>
                          <td className="px-3 py-3 text-sm text-gray-700 dark:text-gray-200">{formatTimeWithDate(record.checkOut)}</td>
                          <td className="px-3 py-3 text-xs text-gray-700 dark:text-gray-200">
                            <span className="font-semibold">{workedLabel}</span>
                            {typeof record.overtimeMinutes === "number" && record.overtimeMinutes > 0 && (
                              <span className="mt-0.5 block text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                +{record.overtimeMinutes}p tăng ca
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20">
                                {record.isLate ? "Đi muộn" : (attendanceStatusLabels[record.status] ?? record.status)}
                              </span>
                              <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${approvalStatusClasses[approval]}`}>
                                {approvalStatusLabels[approval]}
                              </span>
                              {(record.reason || record.note) && (
                                <span className="max-w-[140px] truncate text-[10px] text-gray-500 dark:text-gray-400" title={record.reason || record.note || undefined}>
                                  {record.reason || record.note}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            {record.id && (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditAttendanceModal(record)}
                                  className="rounded-lg border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5"
                                >
                                  Sửa
                                </button>
                                {approval !== "APPROVED" && (
                                  <button
                                    type="button"
                                    disabled={approvingAttendanceId === record.id}
                                    onClick={() => void handleQuickApproveAttendance(record)}
                                    className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                  >
                                    {approvingAttendanceId === record.id ? "..." : "Duyệt"}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-orange-200/80 bg-gradient-to-br from-[#fffaf3] via-[#fff7ef] to-[#f4f7ff] p-5 shadow-[0_20px_45px_rgba(251,146,60,0.18)] dark:border-orange-500/20 dark:from-[#1f120a] dark:via-[#17120d] dark:to-[#0f172a]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Bảng lương</h3>
              <div className="flex items-center gap-2">
                <input
                  type="month"
                  aria-label="Chọn tháng xem bảng lương"
                  value={payrollMonth}
                  onChange={(event) => {
                    if (event.target.value) {
                      setPayrollMonth(event.target.value);
                    }
                  }}
                  className="h-9 rounded-xl border border-orange-200 bg-white/90 px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-orange-400 dark:border-orange-500/30 dark:bg-gray-900 dark:text-gray-200"
                />
                {isPayrollFormOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPayrollError(null);
                      setIsPayrollFormOpen(false);
                    }}
                    className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
                  >
                    Đóng
                  </button>
                ) : isTargetMonthLocked ? (
                  <span
                    title="Bảng lương đã được nhân viên xác nhận hoặc đã thanh toán nên không thể sửa"
                    className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                  >
                    🔒 Đã khóa chỉnh sửa
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => openPayrollForm(targetMonthPayroll)}
                    className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
                  >
                    {targetMonthPayroll ? "Chỉnh sửa lương" : "Tạo lương"}
                  </button>
                )}
              </div>
            </div>

            {payrollNotice && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                ✓ {payrollNotice}
              </div>
            )}

            {isPayrollFormOpen && (
              <form onSubmit={handleCreatePayroll} className="mb-5 space-y-4 rounded-2xl border border-orange-200 bg-white/80 p-4 dark:border-orange-500/20 dark:bg-gray-900/50">
                <p className="text-sm text-slate-600 dark:text-gray-300">
                  {targetMonthPayroll && !isTargetMonthLocked ? "Chỉnh sửa bảng lương" : "Tạo bảng lương"} cho{" "}
                  <strong>{selectedEmployee.fullName}</strong>.
                </p>
                {isTargetMonthLocked && (
                  <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300">
                    🔒 Bảng lương tháng này đã được nhân viên xác nhận hoặc thanh toán, không thể chỉnh sửa.
                  </p>
                )}
                <div className="flex items-center justify-between rounded-xl border border-violet-200/80 bg-violet-50/70 px-3.5 py-2.5 text-sm dark:border-violet-500/20 dark:bg-violet-500/10">
                  <span className="font-medium text-violet-800 dark:text-violet-300">
                    Lương theo giờ (lấy từ lương cơ bản)
                  </span>
                  <span className="font-bold text-violet-900 dark:text-violet-200">
                    {selectedEmployee.baseSalary != null
                      ? `${formatCurrency(selectedEmployee.baseSalary)}/giờ`
                      : "Chưa thiết lập"}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium text-slate-700 dark:text-gray-300 sm:col-span-2">
                    Tháng
                    <input
                      required
                      type="month"
                      value={payrollMonth}
                      onChange={(event) => setPayrollMonth(event.target.value)}
                      className="mt-1 block h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                    />
                  </label>
                  {([
                    ["bonus", "Tiền thưởng", bonus, setBonus],
                    ["deduction", "Tiền khấu trừ", deduction, setDeduction],
                  ] as const).map(([field, label, value, setValue]) => (
                    <label key={field} className="text-sm font-medium text-slate-700 dark:text-gray-300">
                      {label} <span className="font-normal text-gray-400">(không bắt buộc)</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        disabled={isTargetMonthLocked}
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        placeholder="0"
                        className="mt-1 block h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm disabled:cursor-not-allowed disabled:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:disabled:bg-gray-800"
                      />
                    </label>
                  ))}
                </div>
                {payrollError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{payrollError}</p>}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isCreatingPayroll || isTargetMonthLocked}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isCreatingPayroll
                      ? "Đang lưu..."
                      : targetMonthPayroll && !isTargetMonthLocked
                        ? "Lưu chỉnh sửa"
                        : "Xác nhận tạo lương"}
                  </button>
                </div>
              </form>
            )}

            {selectedPayroll.length === 0 ? (
              <div className="px-3 py-8 text-center text-sm text-slate-500 dark:text-gray-400">Chưa có dữ liệu lương.</div>
            ) : (() => {
              const latestPayroll = [...selectedPayroll].sort((a, b) => b.month.localeCompare(a.month))[0];
              const statusLabel =
                latestPayroll.status === "PAID"
                  ? "Đã thanh toán"
                  : latestPayroll.status === "CONFIRMED"
                    ? "Nhân viên đã xác nhận"
                    : "Chờ xác nhận";
              const statusClassName =
                latestPayroll.status === "PAID"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : latestPayroll.status === "CONFIRMED"
                    ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                    : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300";

              return (
                <div>
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-500 dark:text-orange-300">Nhân viên</p>
                      <h3 className="mt-2 text-[1.9rem] font-black leading-tight text-slate-900 dark:text-white">{selectedEmployee.fullName}</h3>
                    </div>
                    <span
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-sm font-bold text-sky-700 shadow-sm dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                    >
                      {formatPayrollMonth(latestPayroll.month)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {[
                      { label: "Thời gian làm", value: formatWorkedTime(latestPayroll.totalMinutes), tone: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" },
                      {
                        label: "Lương theo giờ",
                        value: `${formatCurrency(
                          latestPayroll.hourlyRate > 0
                            ? latestPayroll.hourlyRate
                            : (selectedEmployee.baseSalary ?? latestPayroll.baseSalary ?? 0)
                        )}/giờ`,
                        tone: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300",
                      },
                      { label: "Tiền thưởng", value: formatCurrency(latestPayroll.bonus), tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" },
                      { label: "Khấu trừ", value: formatCurrency(latestPayroll.deduction), tone: "bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-200" },
                    ].map((item) => (
                      <div key={item.label} className={`flex items-center justify-between rounded-xl px-3 py-3 ${item.tone}`}>
                        <span className="text-sm font-medium">{item.label}</span>
                        <span className="text-sm font-bold">{item.value}</span>
                      </div>
                    ))}
                  </div>
                  <div className="
                    mt-5 overflow-hidden rounded-2xl
                    border border-emerald-200
                    bg-emerald-50/70 p-4
                    dark:border-emerald-500/20
                    dark:bg-emerald-500/[0.07]
                  ">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="
                          flex h-11 w-11 items-center justify-center
                          rounded-xl bg-emerald-100
                          text-lg text-emerald-600
                          dark:bg-emerald-500/20
                          dark:text-emerald-400
                        ">
                          💰
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                            Thực nhận
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Tổng lương sau điều chỉnh
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-xl font-extrabold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(Math.round(Number(latestPayroll.netSalary) || 0))}
                        </p>
                      </div>
                    </div>
                  </div>
                  {!isPayrollFormOpen && payrollError && (
                    <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{payrollError}</p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold shadow-sm ${statusClassName}`}
                    >
                      {statusLabel}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {latestPayroll.status !== "PAID" && (
                        <button
                          type="button"
                          disabled={isPayingPayroll}
                          onClick={() => void handlePayPayroll(latestPayroll)}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isPayingPayroll ? "Đang xử lý..." : "✓ Đánh dấu đã thanh toán"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      )}

    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  tone,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  tone: "amber" | "green" | "orange" | "blue";
  icon: "users" | "active" | "leave" | "calendar";
}) {
  const tones = {
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    orange: "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300",
    blue: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
  };

  const paths = {
    users: <><path d="M16 18a4 4 0 0 0-8 0M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8 7a4 4 0 0 0-2.7-3.7M20 11a2 2 0 1 0 0-4M4 18a4 4 0 0 1 2.7-3.7" /></>,
    active: <><circle cx="12" cy="12" r="8" /><path d="m9.5 12 1.7 1.7 3.3-3.7" /></>,
    leave: <><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M8 9h8M8 13h5" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M8 3.5v3M16 3.5v3M3.5 9.5h17" /></>,
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{value}</p>
        </div>
        <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tones[tone]}`}>
          <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {paths[icon]}
          </svg>
        </span>
      </div>
      <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">{detail}</p>
    </div>
  );
}
