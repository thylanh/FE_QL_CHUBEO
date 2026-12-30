"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { apiClient } from "@/lib/apiConfig";
import type {
  GrabFoodConfig,
  GrabFoodDefaultStatus,
  GrabFoodWebhookLogItem,
  Order,
} from "@/type/interface";

type ActiveModalTab = "config" | "simulate" | "logs";

export default function GrabFoodIntegrationModal({
  isOpen,
  onClose,
  branchId,
  canEditConfig,
  onOrderSimulated,
}: {
  isOpen: boolean;
  onClose: () => void;
  branchId?: string;
  canEditConfig: boolean;
  onOrderSimulated: (order: Order | undefined, message: string) => void;
}) {
  const [tab, setTab] = useState<ActiveModalTab>("config");
  const [config, setConfig] = useState<GrabFoodConfig | null>(null);
  const [logs, setLogs] = useState<GrabFoodWebhookLogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Config form states
  const [enabled, setEnabled] = useState(true);
  const [merchantId, setMerchantId] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [defaultStatus, setDefaultStatus] =
    useState<GrabFoodDefaultStatus>("CONFIRMED");
  const [autoSyncMenu, setAutoSyncMenu] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Simulator states
  const [simMode, setSimMode] = useState<"quick" | "notification">("quick");
  const [simCustomer, setSimCustomer] = useState("Nguyễn Minh Anh");
  const [simNote, setSimNote] = useState(
    "Tài xế Grab đang tới — cho mắm tôm riêng, thêm ớt"
  );
  const [simNotificationText, setSimNotificationText] = useState(
    "Đơn #GF-689\n2x Bún đậu đặc biệt, 1x Trà tắc\nGhi chú: Không hành, mắm tôm để riêng"
  );
  const [isSimulating, setIsSimulating] = useState(false);

  const loadConfigAndLogs = useCallback(async () => {
    if (!isOpen) return;
    setIsLoading(true);
    setError(null);
    try {
      const [cfgRes, logsRes] = await Promise.all([
        apiClient.grabfood.getConfig(branchId),
        apiClient.grabfood.getLogs(branchId, 20),
      ]);
      if (cfgRes.success && cfgRes.data) {
        const c = cfgRes.data;
        setConfig(c);
        setEnabled(c.enabled);
        setMerchantId(c.merchantId || "");
        setClientId(c.clientId || "");
        setClientSecret("");
        setDefaultStatus(c.defaultStatus || "CONFIRMED");
        setAutoSyncMenu(c.autoSyncMenu);
      } else {
        setError(cfgRes.error || "Không thể tải cấu hình GrabFood.");
      }
      if (logsRes.success && logsRes.data) {
        setLogs(logsRes.data);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi tải tích hợp GrabFood."
      );
    } finally {
      setIsLoading(false);
    }
  }, [branchId, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setNotice(null);
      setError(null);
      void loadConfigAndLogs();
    }
  }, [isOpen, loadConfigAndLogs]);

  const webhookUrl = apiClient.grabfood.getWebhookUrl(config?.webhookToken);
  const bridgeJsonTemplate = JSON.stringify(
    {
      title: "{not_title}",
      text: "{not_text}",
    },
    null,
    2
  );

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {}
  };

  const handleSaveConfig = async () => {
    setIsSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.grabfood.updateConfig(
        {
          enabled,
          merchantId: merchantId.trim() || null,
          clientId: clientId.trim() || null,
          ...(clientSecret.trim()
            ? { clientSecret: clientSecret.trim() }
            : {}),
          defaultStatus,
          autoSyncMenu,
        },
        branchId
      );
      if (!res.success || !res.data) {
        setError(res.error || "Không thể lưu cấu hình GrabFood.");
        return;
      }
      setConfig(res.data);
      setClientSecret("");
      setNotice("Đã lưu cấu hình tự động nhận đơn GrabFood!");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi kết nối khi lưu cấu hình."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRegenerateToken = async () => {
    if (
      !window.confirm(
        "Đổi mã Webhook mới sẽ làm đường dẫn Webhook cũ ngừng hoạt động. Bạn chắc chắn muốn đổi?"
      )
    ) {
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const res = await apiClient.grabfood.regenerateToken(branchId);
      if (res.success && res.data) {
        setConfig(res.data);
        setNotice("Đã tạo đường dẫn Webhook GrabFood mới!");
      } else {
        setError(res.error || "Không thể đổi token Webhook.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSimulateOrder = async () => {
    setIsSimulating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.grabfood.simulateOrder(
        simMode === "notification"
          ? { rawNotificationText: simNotificationText }
          : {
              customerName: simCustomer,
              note: simNote,
            },
        branchId
      );
      if (!res.success || !res.data) {
        setError(res.error || "Không thể bắn đơn GrabFood thử nghiệm.");
        return;
      }
      const createdOrder = res.data.order;
      const codeLabel = createdOrder?.code
        ? `#${createdOrder.code}`
        : "GrabFood";
      const msg = `Đơn GrabFood ${codeLabel} đã tự động lên đơn (${
        createdOrder?.status === "CONFIRMED" ? "Đã xác nhận" : "Chờ xác nhận"
      })!`;
      setNotice(msg);
      onOrderSimulated(createdOrder, msg);
      void loadConfigAndLogs();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi bắn đơn GrabFood thử nghiệm."
      );
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="mx-3 max-h-[92vh] max-w-3xl overflow-y-auto p-5 sm:mx-6 sm:p-7"
    >
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#00B14F] text-xl font-extrabold text-white shadow-sm">
              🛵
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Kết nối GrabFood — Tự động lên đơn
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    enabled
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      enabled ? "animate-pulse bg-emerald-500" : "bg-gray-400"
                    }`}
                  />
                  {enabled ? "Đang bật nhận đơn tự động" : "Đang tạm tắt"}
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Khi có đơn mới từ GrabFood (qua Partner API hoặc thông báo máy
                GrabMerchant), hệ thống tự động tạo đơn &amp; chuyển cho bếp.
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-gray-100 pb-2 dark:border-gray-800">
          {[
            { id: "config" as const, label: "⚙️ Cấu hình & Webhook" },
            { id: "simulate" as const, label: "🚀 Giả lập / Test đơn đổ về" },
            {
              id: "logs" as const,
              label: `📋 Nhật ký đồng bộ (${config?.totalSyncedOrders ?? logs.length})`,
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-[#00B14F] text-white shadow-xs"
                  : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/[0.05]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
          >
            ✓ {notice}
          </div>
        )}

        {isLoading ? (
          <div className="py-12 text-center text-sm text-gray-500">
            Đang tải thông tin kết nối GrabFood...
          </div>
        ) : tab === "config" ? (
          <div className="space-y-4">
            {/* Webhook URL Box */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/[0.06]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                  Đường dẫn Webhook nhận đơn của chi nhánh này
                </span>
                {canEditConfig && (
                  <button
                    type="button"
                    onClick={() => void handleRegenerateToken()}
                    disabled={isSaving}
                    className="text-[11px] font-semibold text-emerald-700 underline hover:text-emerald-900 dark:text-emerald-300"
                  >
                    Đổi mã token mới
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={webhookUrl}
                  className="h-10 flex-1 rounded-xl border border-emerald-200 bg-white px-3 font-mono text-xs text-gray-800 outline-none dark:border-emerald-500/30 dark:bg-gray-950 dark:text-gray-200"
                />
                <button
                  type="button"
                  onClick={() => void copyText(webhookUrl, "webhook")}
                  className="h-10 shrink-0 rounded-xl bg-[#00B14F] px-4 text-xs font-bold text-white transition hover:bg-emerald-600"
                >
                  {copiedField === "webhook" ? "✓ Đã sao chép" : "Sao chép URL"}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
                Dán URL này vào <strong>GrabFood Partner Developer Portal</strong>{" "}
                hoặc ứng dụng chuyển tiếp thông báo trên máy{" "}
                <strong>GrabMerchant</strong> để đơn tự động đổ về chi nhánh.
              </p>
            </div>

            {/* Behavior Settings */}
            <div className="grid gap-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02] sm:grid-cols-2">
              <label className="flex items-start gap-2.5 text-xs font-medium text-gray-700 dark:text-gray-200 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={enabled}
                  disabled={!canEditConfig}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#00B14F] focus:ring-[#00B14F]"
                />
                <span>
                  <strong className="block text-sm text-gray-900 dark:text-white">
                    Bật tự động nhận &amp; lên đơn từ GrabFood
                  </strong>
                  <span className="text-gray-500 dark:text-gray-400">
                    Mọi đơn GrabFood gửi tới Webhook sẽ tự động tạo đơn Giao hàng
                    kèm mã <code>#GF-...</code>
                  </span>
                </span>
              </label>

              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Trạng thái đơn khi tự động tạo
                <select
                  value={defaultStatus}
                  disabled={!canEditConfig}
                  onChange={(e) =>
                    setDefaultStatus(e.target.value as GrabFoodDefaultStatus)
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                >
                  <option value="CONFIRMED">
                    Đã xác nhận (CONFIRMED) — Chuyển thẳng cho bếp
                  </option>
                  <option value="PENDING">
                    Chờ xác nhận (PENDING) — Nhân viên duyệt lại
                  </option>
                </select>
              </label>

              <label className="flex items-start gap-2.5 pt-2 text-xs text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={autoSyncMenu}
                  disabled={!canEditConfig}
                  onChange={(e) => setAutoSyncMenu(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#00B14F] focus:ring-[#00B14F]"
                />
                <span>
                  <strong className="block font-semibold text-gray-900 dark:text-white">
                    Không bỏ sót món mới trên Grab
                  </strong>
                  Tự khớp tên món với Menu; nếu món trên Grab chưa có trong Menu
                  thì tự lưu theo tên &amp; giá Grab.
                </span>
              </label>
            </div>

            {/* Two Connection Modes */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02]">
                <h3 className="text-xs font-bold uppercase tracking-wide text-gray-800 dark:text-gray-200">
                  Cách 1: GrabFood Partner Developer API
                </h3>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Grab Merchant ID (Store ID)
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={merchantId}
                    onChange={(e) => setMerchantId(e.target.value)}
                    placeholder="VD: 5-C3XUV..."
                    className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Client ID (tùy chọn)
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="Grab Partner Client ID"
                    className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Webhook / Client Secret{" "}
                  {config?.hasClientSecret && (
                    <span className="text-emerald-600">(đã lưu khóa)</span>
                  )}
                  <input
                    type="password"
                    disabled={!canEditConfig}
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder={
                      config?.hasClientSecret
                        ? "Nhập mới nếu muốn thay đổi..."
                        : "Dùng kiểm tra X-Grab-Signature (tùy chọn)"
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 text-xs dark:border-gray-800 dark:bg-white/[0.02]">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold uppercase tracking-wide text-gray-800 dark:text-gray-200">
                    Cách 2: Máy chạy App GrabMerchant
                  </h3>
                  <button
                    type="button"
                    onClick={() => void copyText(bridgeJsonTemplate, "json")}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                  >
                    {copiedField === "json" ? "✓ Đã copy JSON" : "Copy mẫu JSON"}
                  </button>
                </div>
                <p className="leading-5 text-gray-600 dark:text-gray-400">
                  Nếu chưa dùng API doanh nghiệp của Grab, cài ứng dụng{" "}
                  <strong>MacroDroid</strong> hoặc{" "}
                  <strong>Notification Forwarder</strong> trên máy Android nhận
                  đơn GrabMerchant:
                </p>
                <ol className="list-decimal space-y-1 pl-4 text-gray-600 dark:text-gray-400">
                  <li>
                    Chọn bắt thông báo từ ứng dụng <strong>GrabMerchant</strong>
                  </li>
                  <li>
                    Hành động: gửi <code>HTTP POST</code> tới{" "}
                    <strong>Webhook URL</strong> ở trên
                  </li>
                  <li>Body JSON:</li>
                </ol>
                <pre className="overflow-x-auto rounded-xl bg-gray-900 p-2.5 font-mono text-[11px] text-emerald-300">
                  {bridgeJsonTemplate}
                </pre>
              </div>
            </div>

            {canEditConfig && (
              <div className="flex justify-end border-t border-gray-100 pt-3 dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => void handleSaveConfig()}
                  disabled={isSaving}
                  className="h-10 rounded-xl bg-[#00B14F] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-50"
                >
                  {isSaving ? "Đang lưu..." : "💾 Lưu cấu hình GrabFood"}
                </button>
              </div>
            )}
          </div>
        ) : tab === "simulate" ? (
          <div className="space-y-4">
            <div className="flex gap-2 rounded-xl bg-gray-100 p-1 dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => setSimMode("quick")}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                  simMode === "quick"
                    ? "bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-white"
                    : "text-gray-600 dark:text-gray-400"
                }`}
              >
                Đơn chuẩn GrabFood Partner API
              </button>
              <button
                type="button"
                onClick={() => setSimMode("notification")}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                  simMode === "notification"
                    ? "bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-white"
                    : "text-gray-600 dark:text-gray-400"
                }`}
              >
                Tin thông báo từ máy GrabMerchant
              </button>
            </div>

            {simMode === "quick" ? (
              <div className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02] sm:grid-cols-2">
                <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                  Tên khách hàng trên GrabFood
                  <input
                    type="text"
                    value={simCustomer}
                    onChange={(e) => setSimCustomer(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
                <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                  Ghi chú đơn GrabFood
                  <input
                    type="text"
                    value={simNote}
                    onChange={(e) => setSimNote(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400 sm:col-span-2">
                  Hệ thống sẽ tự chọn ngẫu nhiên các món trong Menu hiện tại của
                  chi nhánh, gắn mã <code>#GF-xxx</code> và gửi thẳng vào luồng
                  Webhook tự động lên đơn.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02]">
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Nội dung thông báo GrabMerchant gửi về Webhook
                  <textarea
                    rows={4}
                    value={simNotificationText}
                    onChange={(e) => setSimNotificationText(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white p-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleSimulateOrder()}
                disabled={isSimulating}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#00B14F] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-50"
              >
                {isSimulating
                  ? "Đang gửi đơn GrabFood..."
                  : "🚀 Bắn thử đơn GrabFood tự động lên đơn"}
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-full overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
            <table className="min-w-[580px] w-full text-left text-xs">
              <thead className="border-b border-gray-100 bg-gray-50 text-[11px] font-semibold uppercase text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-3 py-2.5">Mã đơn Grab</th>
                  <th className="px-3 py-2.5">Nguồn</th>
                  <th className="px-4 py-2.5">Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {logs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-10 text-center text-gray-500"
                    >
                      Chưa có đơn GrabFood nào được đồng bộ. Bạn có thể qua tab
                      &quot;Giả lập / Test đơn đổ về&quot; để thử ngay!
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-gray-600 dark:text-gray-300">
                        {new Date(log.createdAt).toLocaleString("vi-VN")}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-gray-900 dark:text-white">
                        {log.orderCode ? `#${log.orderCode}` : log.externalOrderId}
                      </td>
                      <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400">
                        {log.source === "partner_api"
                          ? "Partner API"
                          : log.source === "simulator"
                            ? "Test giả lập"
                            : "GrabMerchant App"}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            log.status === "CREATED"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                              : log.status === "ERROR"
                                ? "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                          }`}
                        >
                          {log.status === "CREATED"
                            ? "Đã tự động lên đơn"
                            : log.status === "DUPLICATE"
                              ? "Bỏ qua đơn trùng"
                              : log.status === "UPDATED"
                                ? "Cập nhật trạng thái"
                                : log.errorMessage || "Lỗi"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex justify-end border-t border-gray-100 pt-3 dark:border-gray-800">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl border border-gray-200 px-4 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300"
          >
            Đóng
          </button>
        </div>
      </div>
    </Modal>
  );
}
