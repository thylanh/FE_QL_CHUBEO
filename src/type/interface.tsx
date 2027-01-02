//User and Role interfaces
export type Role = "ADMIN" | "MANAGER" | "STAFF";

export type BranchStatus = "ACTIVE" | "INACTIVE";

export interface Branch {
    id: string;
    code: string;
    name: string;
    address?: string | null;
    phone?: string | null;
    managerName?: string | null;
    status: BranchStatus;
    tableCount?: number;
    employeeCount?: number;
    isHeadquarters: boolean;
    createdAt?: string;
    updatedAt?: string;
}

export interface CreateBranchInput {
    code: string;
    name: string;
    address?: string;
    phone?: string;
    managerName?: string;
    status?: BranchStatus;
    tableCount?: number;
    isHeadquarters?: boolean;
}

export type UpdateBranchInput = Partial<CreateBranchInput>;

export interface BranchSummaryMetrics {
    branchId?: string;
    id?: string;
    code?: string;
    name?: string;
    status?: BranchStatus;
    isHeadquarters?: boolean;
    branch?: Pick<Branch, "id" | "code" | "name" | "status" | "isHeadquarters">;
    tableCount?: number;
    revenue?: number;
    totalRevenue?: number;
    todayRevenue?: number;
    monthRevenue?: number;
    orders?: number | { total?: number; count?: number; completed?: number; pending?: number; processing?: number; cancelled?: number };
    orderCount?: number;
    totalOrders?: number;
    inventory?: number | { itemCount?: number; totalValue?: number; lowStockCount?: number; outOfStockCount?: number };
    inventoryCount?: number;
    inventoryValue?: number;
    totalInventoryValue?: number;
    cashbook?: { income?: number; expense?: number; totalIncome?: number; totalExpense?: number; balance?: number };
    menuCount?: number;
    totalMenuCount?: number;
    employeeCount?: number;
    totalEmployees?: number;
}

export interface BranchesSummaryOverview {
    branches: BranchSummaryMetrics[];
    totals: BranchSummaryMetrics | null;
    from?: string;
    to?: string;
}

export interface BestSellingItem {
    menuItemId?: string;
    id?: string;
    name: string;
    price?: number;
    unitPrice?: number;
    quantity?: number;
    totalQuantity?: number;
    soldCount?: number;
    revenue?: number;
    totalAmount?: number;
    percentage?: number;
    image?: string | null;
    category?: string | null;
}

export type ReportOverviewPeriod = "month" | "quarter" | "year";

export interface ReportTopDishesResponse {
    items: BestSellingItem[];
    branch?: Pick<Branch, "id" | "code" | "name"> | null;
}

export interface ReportOverviewResponse {
    period?: string;
    labels: string[];
    revenueSeries: number[];
    expenseSeries: number[];
    totalRevenue: number;
    totalExpense: number;
}

export interface ReportMonthlySalesResponse {
    year: number;
    labels: string[];
    data: number[];
    totalRevenue: number;
}

export interface ReportDashboardResponse {
    branch?: Pick<Branch, "id" | "code" | "name"> | null;
    overview: ReportOverviewResponse;
    topDishes: BestSellingItem[];
    monthlySales: ReportMonthlySalesResponse;
}

export type SystemReportTargetKey =
    | "REVENUE"
    | "COGS"
    | "GROSS_PROFIT"
    | "PAYROLL"
    | "CASHBOOK_EXPENSE"
    | "NET_PROFIT";

export type ReportIndicatorKind = "EXPENSE" | "INCOME";

export type SystemReportTargets = Partial<Record<SystemReportTargetKey, number>>;

export interface ReportIndicator {
    id: string;
    key?: string;
    code?: string;
    name: string;
    kind: ReportIndicatorKind | string;
    month: string;
    actual: number;
    target: number;
    completionPercent?: number | null;
    difference?: number | null;
    isSystem?: boolean;
    branchId?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface CreateReportIndicatorInput {
    name: string;
    kind: ReportIndicatorKind;
    month: string;
    actual: number;
    target: number;
    branchId?: string;
}

export type UpdateReportIndicatorInput = Partial<CreateReportIndicatorInput>;

export interface ReportIndicatorsResponse {
    indicators: ReportIndicator[];
    targets: SystemReportTargets;
}

export interface FinancialSummaryRow {
    id?: string;
    key: string;
    name: string;
    kind?: ReportIndicatorKind | string;
    isSystem: boolean;
    isCustom: boolean;
    actual: number;
    target: number | null;
    completionPercent: number | null;
    difference: number | null;
}

export interface FinancialSummaryResponse {
    month?: string;
    from?: string;
    to?: string;
    rows: FinancialSummaryRow[];
    targets: SystemReportTargets;
    customIndicators: ReportIndicator[];
    expenseBreakdown: { label: string; value: number; color: string }[];
}

export interface User {
    id: string;
    name: string;
    email: string;
    role: Role;
    status: "ACTIVE" | "INACTIVE";
    phone?: string;
    branchId?: string | null;
    branchName?: string | null;
    branch?: Pick<Branch, "id" | "code" | "name" | "status" | "isHeadquarters" | "tableCount"> | null;
    createdAt: string;
}

export type EmployeeStatus = "ACTIVE" | "INACTIVE" | "RESIGNED";
export type AttendanceStatus = "PRESENT" | "LATE" | "ABSENT" | "LEAVE" | "OFF" | "HOLIDAY";
export type AttendanceApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type PayrollStatus = "DRAFT" | "CONFIRMED" | "PAID";

export interface Employee {
    id: string;
    userId?: string | null;
    code?: string | null;
    fullName: string;
    email?: string | null;
    phone?: string | null;
    department?: string | null;
    position?: string | null;
    branchId?: string | null;
    branchName?: string | null;
    hireDate?: string | null;
    status?: EmployeeStatus;
    baseSalary?: number | null;
    note?: string | null;
    createdAt?: string;
    updatedAt?: string;
}

export interface EmployeeAttendance {
    id?: string;
    employeeId: string;
    employee?: { id?: string; fullName?: string; code?: string };
    branchId?: string;
    branchName?: string;
    workDate: string;
    checkIn?: string | null;
    checkOut?: string | null;
    status: AttendanceStatus;
    approvalStatus?: AttendanceApprovalStatus;
    totalMinutes?: number;
    hoursWorked?: number;
    overtimeMinutes?: number;
    isLate?: boolean;
    reason?: string | null;
    note?: string | null;
    approvedAt?: string | null;
    approvedBy?: string | null;
    createdAt?: string;
    updatedAt?: string;
}

export interface AttendanceSummary {
    employeeId?: string;
    month?: string;
    totalDays?: number;
    workDays?: number;
    workingDays?: number;
    totalMinutes?: number;
    totalHours?: number;
    hoursWorked?: number;
    overtimeMinutes?: number;
    overtimeHours?: number;
    lateCount?: number;
    lateDays?: number;
    pendingCount?: number;
    approvedCount?: number;
    rejectedCount?: number;
}

export interface UpdateAttendanceInput {
    checkIn?: string | null;
    checkOut?: string | null;
    totalMinutes?: number;
    hoursWorked?: number;
    overtimeMinutes?: number;
    reason?: string;
    note?: string;
    approvalStatus?: AttendanceApprovalStatus;
    status?: AttendanceStatus;
}

export interface EmployeePayroll {
    id: string;
    employeeId: string;
    branchId?: string;
    branchName?: string;
    month: string;
    totalMinutes: number;
    hourlyRate: number;
    baseSalary: number;
    bonus: number;
    deduction: number;
    netSalary: number;
    status: PayrollStatus;
    confirmedAt?: string | null;
    confirmedBy?: string | null;
    note?: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface CalculatePayrollInput {
    employeeId: string;
    month?: string;
    hourlyRate?: number;
    bonus?: number;
    deduction?: number;
}

export interface UpdatePayrollInput {
    month?: string;
    hourlyRate?: number;
    bonus?: number;
    deduction?: number;
    note?: string;
}

// Menu interfaces
export interface MenuItem {
    id: string;
    name: string;
    price: number;
    created_at: string;
    category: string | null;
    description: string | null;
    image: string | null;
    active: boolean;
}

// Inventory interfaces
export interface InventoryItem {
    id: string;
    branchId?: string;
    branchName?: string;
    name: string;
    unit: string;
    purchaseUnit?: string;
    conversionRate?: number;
    quantity: number;
    minQuantity: number;
    costPrice: number;
    isLowStock?: boolean;
    updatedAt: string;
}
export interface CreateInventoryItemInput {
    branchId?: string;
    name: string;
    unit: string;
    purchaseUnit?: string;
    conversionRate?: number;
    quantity: number;
    minQuantity: number;
    costPrice: number;
}

export type UpdateInventoryItemInput = Partial<CreateInventoryItemInput>;

export type InventoryTransactionType = "IN" | "OUT" | "ADJUSTMENT";

export interface InventoryTransaction {
    id: string;
    branchId?: string;
    branchName?: string;
    inventoryItemId?: string;
    itemId?: string;
    inventoryItem?: Pick<InventoryItem, "id" | "name" | "unit">;
    itemName?: string;
    type: InventoryTransactionType;
    quantity: number;
    unit?: string;
    inputUnit?: string;
    unitCost?: number | null;
    totalCost?: number | null;
    referenceId?: string | null;
    note?: string | null;
    occurredAt?: string;
    createdAt?: string;
}

export interface InventoryTransactionItemSummary {
    inventoryItemId?: string;
    id?: string;
    itemId?: string;
    inventoryItem?: Pick<InventoryItem, "id" | "name" | "unit">;
    itemName?: string;
    name?: string;
    unit?: string;
    stockInQuantity?: number;
    stockOutQuantity?: number;
    totalIn?: number;
    totalOut?: number;
    importCost?: number;
    totalImportCost?: number;
    totalCost?: number;
}

export interface InventoryTransactionTotals {
    stockInQuantity?: number;
    stockOutQuantity?: number;
    totalIn?: number;
    totalOut?: number;
    importCost?: number;
    totalImportCost?: number;
    totalCost?: number;
}

export interface InventoryTransactionsResponse {
    transactions: InventoryTransaction[];
    totals?: InventoryTransactionTotals;
    summary?: InventoryTransactionTotals;
    totalInQuantity?: number;
    totalOutQuantity?: number;
    importCost?: number;
    totalImportCost?: number;
}

export interface InventoryTransactionSummaryResponse extends InventoryTransactionTotals {
    byItem?: InventoryTransactionItemSummary[];
    items?: InventoryTransactionItemSummary[];
}

export interface CreateInventoryStockInInput {
    branchId?: string;
    quantity: number;
    inputUnit?: string;
    unitCost?: number;
    totalCost?: number;
    referenceId?: string;
    note?: string;
}

export interface CreateInventoryStockOutInput {
    branchId?: string;
    quantity: number;
    inputUnit?: string;
    referenceId?: string;
    note?: string;
}

export interface BatchInventoryMovementItemInput {
    inventoryItemId?: string;
    createIfMissing?: {
        name: string;
        unit: string;
        minQuantity?: number;
        costPrice?: number;
    };
    type: "IN" | "OUT";
    quantity: number;
    inputUnit?: string;
    unitCost?: number;
    totalCost?: number;
    referenceId?: string;
    note?: string;
}

export interface BatchInventoryMovementInput {
    branchId?: string;
    referenceId?: string;
    note?: string;
    items: BatchInventoryMovementItemInput[];
}

export interface BatchInventoryMovementResponse {
    branchId?: string;
    processedCount: number;
    createdItemsCount: number;
}

// Order interfaces
export type OrderStatus =
  'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  total: number;
}
export interface OrderReceipt {
  paperWidthMm: 80;
  title: string;
  branch?: {
    id?: string;
    code?: string;
    name?: string;
    address?: string | null;
    phone?: string | null;
  } | null;
  order: {
    id: string;
    code: string;
    createdAt: string;
    orderType: Order['orderType'];
    table: string;
    customerCount: number;
    note?: string;
    branch?: {
      id?: string;
      code?: string;
      name?: string;
      address?: string | null;
      phone?: string | null;
    } | null;
    items: Array<{
      name: string;
      quantity: number;
      unitPrice: number;
      amount: number;
    }>;
    subtotal: number;
    serviceFee: number;
    total: number;
  };
}
export interface Order {
  id: string;
  table: string;
  code: string;
  branchId?: string;
  branchName?: string;
  orderType: 'Tại quán' | 'Mang đi' | 'Giao hàng';
  lines: OrderItem[];
  customerCount: number;
  note?: string;
  subtotal: number;
  serviceFee: number;
  total: number;
  status: OrderStatus;
  createdBy: string;
  createdAt: string;
  completedAt?: string;
  cancelledAt?: string;
}
export interface CreateOrderInput {
  table: string;
  branchId?: string;
  orderType: Order['orderType'];
  lines: Array<{
    menuItemId: string;
    quantity: number;
  }>;
  customerCount: number;
  note?: string;
  serviceFee: number;
}

export type GrabFoodDefaultStatus = "CONFIRMED" | "PENDING";
export type DeliveryPlatform = "GRABFOOD" | "SHOPEEFOOD";

export interface GrabFoodConfig {
  branchId: string;
  enabled: boolean;
  merchantId: string | null;
  clientId: string | null;
  hasClientSecret: boolean;
  webhookToken: string;
  commissionRate: number;
  taxRate: number;
  shopeeEnabled: boolean;
  shopeeMerchantId: string | null;
  shopeeWebhookToken: string;
  shopeeCommissionRate: number;
  shopeeTaxRate: number;
  defaultStatus: GrabFoodDefaultStatus;
  autoSyncMenu: boolean;
  totalSyncedOrders: number;
  grabSyncedOrders?: number;
  shopeeSyncedOrders?: number;
  lastOrderAt: string | null;
  updatedAt: string;
}

export interface UpdateGrabFoodConfigInput {
  enabled?: boolean;
  merchantId?: string | null;
  clientId?: string | null;
  clientSecret?: string | null;
  commissionRate?: number;
  taxRate?: number;
  shopeeEnabled?: boolean;
  shopeeMerchantId?: string | null;
  shopeeCommissionRate?: number;
  shopeeTaxRate?: number;
  defaultStatus?: GrabFoodDefaultStatus;
}

export interface GrabFoodWebhookLogItem {
  id: string;
  branchId: string;
  platform?: DeliveryPlatform;
  externalOrderId: string;
  orderId: string | null;
  orderCode: string | null;
  source: string;
  status: string;
  grossTotal?: number | null;
  netTotal?: number | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface SimulateGrabOrderInput {
  platform?: DeliveryPlatform;
  customerName?: string;
  note?: string;
  rawNotificationText?: string;
  merchantDiscount?: number;
  reportedTotal?: number;
  items?: Array<{
    name: string;
    quantity: number;
    price?: number;
  }>;
}

export interface AiParsedDeliveryOrderPreview {
  engine: "gemini" | "ocr-parser";
  platform: DeliveryPlatform;
  shortCode: string;
  externalOrderId: string;
  grossSubtotal: number;
  merchantDiscount: number;
  grossAfterDiscount: number;
  commissionRate: number;
  taxRate: number;
  totalDeductionPercent: number;
  netPayout: number;
  note: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
}

export interface CreatePreviewDeliveryOrderInput {
  platform: DeliveryPlatform;
  shortCode?: string;
  externalOrderId?: string;
  grossSubtotal?: number;
  merchantDiscount?: number;
  grossAfterDiscount: number;
  commissionRate?: number;
  taxRate?: number;
  note?: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
}

export interface GrabFoodWebhookResponse {
  status: "CREATED" | "UPDATED" | "DUPLICATE" | "IGNORED";
  duplicate: boolean;
  platform?: DeliveryPlatform;
  grossTotal?: number;
  netTotal?: number;
  commissionRate?: number;
  taxRate?: number;
  totalDeductionPercent?: number;
  order?: Order;
  message?: string;
}

export type CashbookType = "INCOME" | "EXPENSE";
export type CashbookCategory = "MISC_PURCHASE" | "SCRAP_SALE" | "OTHER";

export interface CashbookEntry {
  id: string;
  branchId?: string;
  branchName?: string;
  type: CashbookType;
  category: CashbookCategory;
  amount: number;
  description: string;
  occurredAt: string;
  note?: string | null;
  createdAt?: string | null;
}

export interface CashbookListResponse {
  entries: CashbookEntry[];
  totalIncome: number;
  totalExpense: number;
  balance: number;
}

export interface CreateCashbookEntryInput {
  branchId?: string;
  type: CashbookType;
  category: CashbookCategory;
  amount: number;
  description: string;
  occurredAt?: string;
  note?: string;
}

export interface CalendarEvent {
  id: string;
  branchId?: string;
  branchName?: string;
  title: string;
  start: string;
  end?: string | null;
  allDay?: boolean;
  calendar?: string;
  extendedProps?: {
    calendar?: string;
  };
}
