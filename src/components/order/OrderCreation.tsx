"use client";
import { apiClient, API_ENDPOINTS, withBranchQuery } from "@/lib/apiConfig";
import { useBranch } from "@/context/BranchContext";
import { useAuth } from "@/context/AuthContext";
import ActiveBranchBanner from "@/components/branch/ActiveBranchBanner";
import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { CreateOrderInput, MenuItem } from "@/type/interface";

type Category = "Món chính" | "Món thêm" | "Đồ uống" | "Combo";
type CartItem = MenuItem & { quantity: number };
const DEFAULT_FALLBACK_TABLE_COUNT = 15;
const MAX_GENERATED_TABLES = 200;

function buildTableList(count: number): string[] {
  const safeCount = Math.min(MAX_GENERATED_TABLES, Math.max(0, Math.round(count)));
  return Array.from({ length: safeCount }, (_, index) => {
    const num = index + 1;
    return `Bàn ${String(num).padStart(2, "0")}`;
  });
}
const formatCurrency = (value: number) => `${value.toLocaleString("vi-VN")}đ`;
function SearchIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" strokeLinecap="round" /></svg>;
}
function PlusIcon() {
  return <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" strokeLinecap="round" /></svg>;
}

function OrderCreation() {
  const { branches, currentBranchId, currentBranch, isAllBranches } = useBranch();
  const { user } = useAuth();
  const [orderBranchId, setOrderBranchId] = useState<string>("");
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [isMenuLoading, setIsMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<Category>("Món chính");
  const [search, setSearch] = useState("");
  const [orderType, setOrderType] = useState<CreateOrderInput["orderType"]>("Tại quán");
  const [selectedTable, setSelectedTable] = useState("");
  const [guestCount, setGuestCount] = useState(1);
  const [orderNote, setOrderNote] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const effectiveOrderBranchId = !isAllBranches
    ? currentBranchId
    : orderBranchId || (branches.find((b) => b.isHeadquarters)?.id ?? branches[0]?.id ?? "");

  const activeBranch = useMemo(() => {
    if (effectiveOrderBranchId) {
      return branches.find((b) => b.id === effectiveOrderBranchId) || currentBranch || user?.branch || null;
    }
    return currentBranch || user?.branch || null;
  }, [branches, currentBranch, effectiveOrderBranchId, user?.branch]);

  const branchTableCount = useMemo(() => {
    const rawCount = activeBranch?.tableCount;
    if (typeof rawCount === "number" && Number.isFinite(rawCount) && rawCount >= 0) {
      return Math.round(rawCount);
    }
    return null;
  }, [activeBranch?.tableCount]);

  const tables = useMemo(() => {
    if (branchTableCount !== null) {
      return buildTableList(branchTableCount);
    }
    return buildTableList(DEFAULT_FALLBACK_TABLE_COUNT);
  }, [branchTableCount]);

  const effectiveSelectedTable = tables.includes(selectedTable)
    ? selectedTable
    : (tables[0] ?? "");

  useEffect(() => {
    let isMounted = true;
    const mapDishes = (dishes: MenuItem[]) =>
      dishes.map((dish, idx) => ({
        id: String(dish.id ?? idx + 1),
        name: dish.name,
        category: (dish.category as Category) || "Món chính",
        price: dish.price,
        created_at: dish.created_at || new Date().toISOString(),
        description: dish.description || "",
        image: dish.image,
        active: dish.active !== false,
      }));

    const cachedMenu = apiClient.getCached<MenuItem[]>(
      withBranchQuery(API_ENDPOINTS.MENU.LIST, effectiveOrderBranchId || undefined)
    );
    if (cachedMenu) {
      setMenuItems(mapDishes(cachedMenu));
      setIsMenuLoading(false);
    }

    const loadMenu = async () => {
      try {
        const res = await apiClient.menu.getMenu(undefined, effectiveOrderBranchId || undefined);
        if (!isMounted) return;
        if (!res.success) {
          if (!cachedMenu) setMenuError(res.error || "Không thể tải thực đơn.");
          return;
        }
        setMenuError(null);
        setMenuItems(mapDishes(res.data || []));
      } catch (error) {
        if (isMounted && !cachedMenu) {
          setMenuError(
            error instanceof Error ? error.message : "Đã xảy ra lỗi khi tải thực đơn."
          );
        }
      } finally {
        if (isMounted) setIsMenuLoading(false);
      }
    };

    void loadMenu();
    return () => {
      isMounted = false;
    };
  }, [effectiveOrderBranchId]);

  const visibleItems = useMemo(() => menuItems.filter((item) => {
    const matchesCategory = item.category === activeCategory;
    const query = search.trim().toLowerCase();
    return matchesCategory && (!query || item.name.toLowerCase().includes(query));
  }), [activeCategory, menuItems, search]);

  const subtotal = cart.reduce((total, item) => total + item.price * item.quantity, 0);
  const serviceFee = orderType === "Giao hàng" ? 15000 : 0;
  const total = subtotal + serviceFee;

  const addToCart = (item: MenuItem) => {
    if (!item.active) {
      setFeedback({
        type: "error",
        message: `Món "${item.name}" hiện đang tạm hết món.`,
      });
      return;
    }
    setFeedback(null);
    setCart((current) => {
      const found = current.find((cartItem) => cartItem.id === item.id);
      return found
        ? current.map((cartItem) => cartItem.id === item.id
          ? { ...cartItem, quantity: cartItem.quantity + 1 }
          : cartItem)
        : [...current, {
          ...item,
          quantity: 1,
        }];
    });
  };

  const changeQuantity = (id: string, amount: number) => {
    setFeedback(null);
    setCart((current) => current.flatMap((item) => {
      if (item.id !== id) return [item];
      const quantity = item.quantity + amount;
      return quantity > 0 ? [{ ...item, quantity }] : [];
    }));
  };

  const handleConfirmOrder = async () => {
    if (cart.length === 0) return;
    setFeedback(null);
    if (orderType === "Tại quán" && !effectiveSelectedTable) {
      setFeedback({
        type: "error",
        message: "Chi nhánh hiện tại chưa có bàn phục vụ. Vui lòng cấu hình số bàn hoặc chọn Mang đi / Giao hàng.",
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiClient.orders.createOrder({
        table: orderType === "Tại quán" ? effectiveSelectedTable : orderType,
        ...(effectiveOrderBranchId ? { branchId: effectiveOrderBranchId } : {}),
        orderType,
        lines: cart.map((item) => ({
          menuItemId: item.id,
          quantity: item.quantity,
        })),
        customerCount: guestCount,
        note: orderNote.trim() || undefined,
        serviceFee,
      });

      if (res.success) {
        setFeedback({ type: "success", message: "Đã tạo đơn hàng thành công!" });
        setCart([]);
        setOrderNote("");
      } else {
        setFeedback({ type: "error", message: res.error || "Không thể tạo đơn hàng." });
      }
    } catch {
      setFeedback({ type: "error", message: "Đã xảy ra lỗi khi tạo đơn hàng." });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ActiveBranchBanner scopeLabel="Tạo đơn hàng tại" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-sm dark:border-gray-800 dark:bg-white/[0.03] sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white/90">Thực đơn hôm nay</h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{visibleItems.length} món trong thực đơn</p>
            </div>
            <label className="relative block sm:w-64">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><SearchIcon /></span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm món ăn..." className="h-11 w-full rounded-lg border border-gray-200 bg-gray-50 pl-10 pr-3 text-sm text-gray-800 outline-none transition focus:border-amber-400 focus:ring-3 focus:ring-amber-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90" />
            </label>
          </div>

          <div className="mt-6 flex gap-2 overflow-x-auto border-b border-gray-100 pb-3 dark:border-gray-800">
            {(["Combo", "Món chính", "Món thêm", "Đồ uống"] as Category[]).map((category) => (
              <button key={category} onClick={() => setActiveCategory(category)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${activeCategory === category ? "bg-gray-900 text-white dark:bg-amber-500" : "text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/[0.06]"}`}>{category}</button>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
            {isMenuLoading ? (
              Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex animate-pulse items-center gap-3 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                  <div className="h-16 w-16 shrink-0 rounded-xl bg-gray-200 dark:bg-gray-700" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 rounded bg-gray-200 dark:bg-gray-700" />
                    <div className="h-3 w-full rounded bg-gray-200 dark:bg-gray-700" />
                    <div className="h-4 w-1/3 rounded bg-gray-200 dark:bg-gray-700" />
                  </div>
                </div>
              ))
            ) : menuError ? (
              <p className="col-span-full py-8 text-center text-sm text-red-500">{menuError}</p>
            ) : visibleItems.length === 0 ? (
              <p className="col-span-full py-8 text-center text-sm text-gray-500 dark:text-gray-400">Không tìm thấy món ăn phù hợp.</p>
            ) : (
              visibleItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.active}
                  onClick={() => addToCart(item)}
                  className="group flex items-center gap-3 rounded-xl border border-gray-200 p-3 text-left transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-theme-sm disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:border-gray-200 disabled:hover:shadow-none dark:border-gray-800 dark:hover:border-amber-500/60 dark:disabled:hover:border-gray-800"
                >
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-100 shadow-inner dark:bg-gray-800">
                    <Image
                      src={item.image || "/images/product/product-01.jpg"}
                      alt={item.name}
                      width={64}
                      height={64}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      unoptimized
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-gray-800 dark:text-white/90">{item.name}</h3>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.active ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"}`}>
                        {item.active ? "Còn món" : "Hết món"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">{item.description}</p>
                    <p className="mt-2 text-sm font-bold text-amber-600 dark:text-amber-400">{formatCurrency(item.price)}</p>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600 transition group-hover:bg-amber-500 group-hover:text-white group-disabled:group-hover:bg-amber-50 group-disabled:group-hover:text-amber-600 dark:bg-amber-500/10"><PlusIcon /></span>
                </button>
              ))
            )}
          </div>
        </section>

        <aside className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-theme-sm dark:border-gray-800 dark:bg-white/[0.03]">
          <div className="border-b border-gray-100 p-5 dark:border-gray-800 sm:p-6">
            <div className="flex items-center justify-between">
              <div><h2 className="text-lg font-semibold text-gray-900 dark:text-white/90">Đơn hàng mới</h2><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">#kiểm tra kỹ đơn hàng</p></div>
              <button onClick={() => { setCart([]); setFeedback(null); }} className="text-xs font-medium text-red-500 hover:text-red-600">Xóa tất cả</button>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-lg bg-gray-50 p-1 dark:bg-gray-600">
              {(["Tại quán", "Mang đi", "Giao hàng"] as CreateOrderInput["orderType"][]).map((type) => <button key={type} onClick={() => setOrderType(type)} className={`rounded-md px-2 py-2 text-xs font-medium transition ${orderType === type ? "bg-white text-gray-900 shadow-theme-xs dark:bg-gray-800 dark:text-white" : "text-gray-500"}`}>{type}</button>)}
            </div>
            {isAllBranches && branches.length > 0 && (
              <label className="mt-4 block">
                <span className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">Chi nhánh lên đơn</span>
                <select
                  value={effectiveOrderBranchId}
                  onChange={(event) => setOrderBranchId(event.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-800 outline-none focus:border-amber-400 focus:ring-3 focus:ring-amber-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name} ({branch.code})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">Ghi chú đơn hàng</span>
              <textarea
                value={orderNote}
                onChange={(event) => setOrderNote(event.target.value)}
                rows={2}
                placeholder="Nhập ghi chú cho đơn hàng..."
                className="w-full resize-y rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-amber-400 focus:ring-3 focus:ring-amber-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              />
            </label>
            {orderType === "Tại quán" && (
              <div className="mt-4 grid grid-cols-[minmax(0,1fr)_96px] gap-3">
                <label className="block">
                  <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-gray-600 dark:text-gray-400">
                    <span>Chọn bàn</span>
                    {branchTableCount !== null && (
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        {branchTableCount} bàn
                      </span>
                    )}
                  </span>
                  <select
                    value={effectiveSelectedTable}
                    disabled={tables.length === 0}
                    onChange={(event) => setSelectedTable(event.target.value)}
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-800 outline-none focus:border-amber-400 focus:ring-3 focus:ring-amber-500/10 disabled:cursor-not-allowed disabled:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:disabled:bg-gray-800"
                  >
                    {tables.length === 0 ? (
                      <option value="">Chi nhánh chưa có bàn</option>
                    ) : (
                      tables.map((table) => <option key={table} value={table}>{table}</option>)
                    )}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-400">Số khách</span>
                  <input type="number" min="0" max="50" step="1" value={guestCount} onChange={(event) => { const value = Number(event.target.value); if (Number.isFinite(value)) setGuestCount(Math.min(50, Math.max(0, Math.round(value)))); }} className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-800 outline-none focus:border-amber-400 focus:ring-3 focus:ring-amber-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90" />
                </label>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-4 p-5 sm:p-6">
            {cart.length === 0 ? (
              <div className="py-12 text-center text-sm text-gray-500">Chưa có món nào trong đơn.</div>
            ) : cart.map((item) => (
              <div key={item.id} className="border-b border-gray-100 pb-4 last:border-0 dark:border-gray-800">
                <div className="flex gap-3">
                  <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-amber-50 dark:bg-amber-500/10">
                    <Image src={item.image || "/images/product/product-01.jpg"} alt={item.name} fill sizes="44px" className="object-cover" unoptimized />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-800 dark:text-white/90">{item.name}</p>
                    <p className="mt-1 text-xs text-amber-600">{formatCurrency(item.price)}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <button type="button" aria-label={`Giảm số lượng ${item.name}`} onClick={() => changeQuantity(item.id, -1)} className="h-6 w-6 rounded border border-gray-200 text-gray-500 dark:border-gray-700">−</button>
                      <span className="w-4 text-center text-xs font-semibold text-gray-800 dark:text-white/90">{item.quantity}</span>
                      <button type="button" aria-label={`Tăng số lượng ${item.name}`} onClick={() => changeQuantity(item.id, 1)} className="h-6 w-6 rounded border border-gray-200 text-gray-500 dark:border-gray-700">+</button>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-gray-800 dark:text-white/90">{formatCurrency(item.price * item.quantity)}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-gray-100 p-5 dark:border-gray-800 sm:p-6">
            <div className="space-y-3 text-sm"><div className="flex justify-between text-gray-500"><span>Tạm tính</span><span className="font-medium text-gray-800 dark:text-white/90">{formatCurrency(subtotal)}</span></div><div className="flex justify-between text-gray-500"><span>Phí giao hàng</span><span className="font-medium text-gray-800 dark:text-white/90">{serviceFee ? formatCurrency(serviceFee) : "Miễn phí"}</span></div><div className="flex justify-between border-t border-dashed border-gray-200 pt-3 text-base font-bold text-gray-900 dark:border-gray-700 dark:text-white"><span>Tổng cộng</span><span className="text-amber-600 dark:text-amber-400">{formatCurrency(total)}</span></div></div>
            {feedback && (
              <div
                role={feedback.type === "error" ? "alert" : "status"}
                className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                    : "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                }`}
              >
                {feedback.message}
              </div>
            )}
            <button
              onClick={handleConfirmOrder}
              disabled={cart.length === 0 || isSubmitting}
              className="mt-5 flex w-full items-center justify-center rounded-lg bg-gray-900 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-amber-500 dark:text-white dark:hover:bg-amber-600"
            >
              {isSubmitting ? "Đang xử lý..." : "Xác nhận đơn hàng"} <span className="ml-2">→</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default OrderCreation;
