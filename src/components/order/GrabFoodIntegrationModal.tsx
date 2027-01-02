"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { apiClient } from "@/lib/apiConfig";
import type {
  AiParsedDeliveryOrderPreview,
  DeliveryPlatform,
  GrabFoodConfig,
  GrabFoodDefaultStatus,
  GrabFoodWebhookLogItem,
  Order,
} from "@/type/interface";

type ActiveModalTab = "config" | "ai-image" | "simulate" | "logs";

const formatVnd = (amount: number) =>
  `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(Math.round(amount || 0))}đ`;

function clampPercent(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(Math.min(95, Math.max(0, val)) * 100) / 100;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh"));
    reader.readAsDataURL(file);
  });
}

function removeDiacriticsLocal(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function parseLocalOcrFallback(
  ocrText: string,
  platform: DeliveryPlatform,
  commissionRate: number,
  taxRate: number
): AiParsedDeliveryOrderPreview {
  const lines = ocrText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const codeMatch = ocrText.match(/\b((?:GF|SPF)[-\s]?\d{2,7})\b/i);
  const prefix = platform === "SHOPEEFOOD" ? "SPF" : "GF";
  const shortCode = codeMatch
    ? codeMatch[1]
        .replace(/\s+/g, "")
        .toUpperCase()
        .replace(/^(?:GF|SPF)[-_]?/, `${prefix}-`)
    : `${prefix}-${Math.floor(100 + Math.random() * 900)}`;

  const bookingMatch = ocrText.match(
    /(?:mã đặt hàng|ma dat hang|mã đơn hàng|ma don hang)\s*[:-]?\s*([A-Z0-9-]{6,28})\b/i
  );
  const externalOrderId = bookingMatch
    ? bookingMatch[1].trim()
    : `OCR-${platform}-${Date.now()}`;

  let reportedTotal = 0;
  let merchantDiscount = 0;
  const notes: string[] = [];
  const items: Array<{ name: string; quantity: number; price: number }> = [];
  let collectingNote = false;

  for (const line of lines) {
    const plain = removeDiacriticsLocal(line);
    if (plain.includes("khong can dung cu")) {
      notes.push("Không cần dụng cụ ăn uống");
      collectingNote = false;
      continue;
    }

    const totalM = line.match(
      /(?:tổng cộng|tong cong|tổng\s*\(tạm tính\)|tong\s*\(tam tinh\)|tạm tính|thanh toán)\s*[:-]?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})/i
    );
    if (totalM) {
      const v = Number(totalM[1].replace(/[.,]/g, ""));
      if (v > 0) reportedTotal = v;
      collectingNote = false;
      continue;
    }

    const discM = line.match(/-\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})\b/);
    if (
      discM &&
      (plain.includes("giam") ||
        plain.includes("tieu diem") ||
        plain.includes("khuyen mai") ||
        plain.includes("voucher"))
    ) {
      const v = Number(discM[1].replace(/[.,]/g, ""));
      if (v > 0) merchantDiscount += v;
      collectingNote = false;
      continue;
    }

    if (
      /^\d{1,2}:\d{2}\b/.test(plain) ||
      /^(?:ma dat hang|1 san pham|\d+\s+san pham cho|don hang nay|bao gom thue|ø|su co|\d+k\s*\(mon tu)/i.test(
        plain
      ) ||
      /\b(?:gf|spf)-\d+\b/i.test(line)
    ) {
      collectingNote = false;
      continue;
    }

    const itemM = line.match(
      /^(\d{1,2})\s*[xX×]\s+(.+?)(?:\s+(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:đ|d|₫)?)?$/i
    );
    if (itemM) {
      const qty = Math.max(1, Number(itemM[1]));
      const name = itemM[2].trim();
      const lineAmt = itemM[3] ? Number(itemM[3].replace(/[.,]/g, "")) : 0;
      items.push({
        name,
        quantity: qty,
        price: lineAmt > 0 ? Math.round(lineAmt / qty) : 0,
      });
      collectingNote = true;
      continue;
    }

    if (collectingNote && items.length > 0) {
      const cleaned = line.replace(/^[@©💬📝#]+\s*/u, "").trim();
      if (cleaned.length >= 3) {
        notes.push(cleaned);
      }
    }
  }

  const grossSubtotal =
    items.reduce((s, i) => s + i.price * i.quantity, 0) || reportedTotal;
  const grossAfterDiscount =
    reportedTotal > 0
      ? reportedTotal
      : Math.max(0, grossSubtotal - merchantDiscount);
  const finalDiscount =
    merchantDiscount > 0
      ? merchantDiscount
      : grossSubtotal > grossAfterDiscount
        ? grossSubtotal - grossAfterDiscount
        : 0;
  const totalDeductionPercent = clampPercent(commissionRate + taxRate);
  const netPayout = Math.round(
    grossAfterDiscount * ((100 - totalDeductionPercent) / 100)
  );

  return {
    engine: "ocr-parser",
    platform,
    shortCode,
    externalOrderId,
    grossSubtotal,
    merchantDiscount: finalDiscount,
    grossAfterDiscount,
    commissionRate,
    taxRate,
    totalDeductionPercent,
    netPayout,
    note: [...new Set(notes)].join(" • "),
    items,
  };
}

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

  // GrabFood Config states
  const [enabled, setEnabled] = useState(true);
  const [merchantId, setMerchantId] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [commissionRate, setCommissionRate] = useState<number>(25);
  const [taxRate, setTaxRate] = useState<number>(2);

  // ShopeeFood Config states
  const [shopeeEnabled, setShopeeEnabled] = useState(true);
  const [shopeeMerchantId, setShopeeMerchantId] = useState("");
  const [shopeeCommissionRate, setShopeeCommissionRate] = useState<number>(25);
  const [shopeeTaxRate, setShopeeTaxRate] = useState<number>(2);

  // Shared Config states
  const [defaultStatus, setDefaultStatus] =
    useState<GrabFoodDefaultStatus>("CONFIRMED");
  const [isSaving, setIsSaving] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // AI Screenshot OCR states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [aiPlatform, setAiPlatform] = useState<DeliveryPlatform>("GRABFOOD");
  const [aiImagePreviewUrl, setAiImagePreviewUrl] = useState<string | null>(
    null
  );
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [ocrStatusText, setOcrStatusText] = useState("");
  const [aiPreview, setAiPreview] =
    useState<AiParsedDeliveryOrderPreview | null>(null);
  const [isCreatingFromAi, setIsCreatingFromAi] = useState(false);

  // Simulator states
  const [simPlatform, setSimPlatform] = useState<DeliveryPlatform>("GRABFOOD");
  const [simMode, setSimMode] = useState<"quick" | "notification">("quick");
  const [simDishName, setSimDishName] = useState('Mẹt Đặc Biệt "Một" Người');
  const [simGrossPrice, setSimGrossPrice] = useState<number>(78000);
  const [simDiscount, setSimDiscount] = useState<number>(10000);
  const [simNote, setSimNote] = useState(
    "Không cần dụng cụ ăn uống • không cần dồi sụn với rau ăn kèm"
  );
  const [simNotificationText, setSimNotificationText] = useState(
    'GF-135\n1x Mẹt Đặc Biệt "Một" Người 78.000\n[Tiêu Điểm] Giảm giá món -10.000\nTổng cộng 68.000đ\nGhi chú: Không cần dụng cụ ăn uống'
  );
  const [isSimulating, setIsSimulating] = useState(false);

  const loadConfigAndLogs = useCallback(async () => {
    if (!isOpen) return;
    setIsLoading(true);
    setError(null);
    try {
      const [cfgRes, logsRes] = await Promise.all([
        apiClient.grabfood.getConfig(branchId),
        apiClient.grabfood.getLogs(branchId, 25),
      ]);
      if (cfgRes.success && cfgRes.data) {
        const c = cfgRes.data;
        setConfig(c);
        setEnabled(c.enabled);
        setMerchantId(c.merchantId || "");
        setClientId(c.clientId || "");
        setClientSecret("");
        setCommissionRate(c.commissionRate ?? 25);
        setTaxRate(c.taxRate ?? 2);
        setShopeeEnabled(c.shopeeEnabled ?? true);
        setShopeeMerchantId(c.shopeeMerchantId || "");
        setShopeeCommissionRate(c.shopeeCommissionRate ?? 25);
        setShopeeTaxRate(c.shopeeTaxRate ?? 2);
        setDefaultStatus(c.defaultStatus || "CONFIRMED");
      } else {
        setError(cfgRes.error || "Không thể tải cấu hình đồng bộ App.");
      }
      if (logsRes.success && logsRes.data) {
        setLogs(logsRes.data);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi tải cấu hình GrabFood / ShopeeFood."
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

  const grabWebhookUrl = apiClient.grabfood.getWebhookUrl(
    config?.webhookToken,
    "GRABFOOD"
  );
  const shopeeWebhookUrl = apiClient.grabfood.getWebhookUrl(
    config?.shopeeWebhookToken,
    "SHOPEEFOOD"
  );

  const bridgeJsonTemplate = `{not_app_name}\n{not_title}\n{not_text}\n{not_big_text}`;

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
          commissionRate: clampPercent(commissionRate),
          taxRate: clampPercent(taxRate),
          shopeeEnabled,
          shopeeMerchantId: shopeeMerchantId.trim() || null,
          shopeeCommissionRate: clampPercent(shopeeCommissionRate),
          shopeeTaxRate: clampPercent(shopeeTaxRate),
          defaultStatus,
        },
        branchId
      );
      if (!res.success || !res.data) {
        setError(res.error || "Không thể lưu cấu hình phí & Webhook.");
        return;
      }
      setConfig(res.data);
      setClientSecret("");
      setNotice(
        "Đã lưu cấu hình tính Tiền Nhận Về cho GrabFood & ShopeeFood!"
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi kết nối khi lưu cấu hình."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRegenerateToken = async (platform: DeliveryPlatform) => {
    const appName = platform === "SHOPEEFOOD" ? "ShopeeFood" : "GrabFood";
    if (
      !window.confirm(
        `Đổi mã Webhook ${appName} mới sẽ làm đường dẫn cũ ngừng hoạt động. Bạn chắc chắn muốn đổi?`
      )
    ) {
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const res = await apiClient.grabfood.regenerateToken(branchId, platform);
      if (res.success && res.data) {
        setConfig(res.data);
        setNotice(`Đã tạo đường dẫn Webhook ${appName} mới!`);
      } else {
        setError(res.error || "Không thể đổi token Webhook.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageFile = useCallback(
    async (file: File) => {
      setError(null);
      setNotice(null);
      setAiPreview(null);
      setIsAnalyzingImage(true);
      setOcrStatusText("Đang khởi tạo AI đọc ảnh đơn hàng...");

      const previewUrl = URL.createObjectURL(file);
      setAiImagePreviewUrl(previewUrl);

      try {
        const Tesseract = await import("tesseract.js");
        const ocrRes = await Tesseract.recognize(file, "vie+eng", {
          logger: (m) => {
            if (m.status === "recognizing text") {
              setOcrStatusText(
                `Đang đọc món & giá trên ảnh (${Math.round((m.progress || 0) * 100)}%)...`
              );
            }
          },
        });
        const ocrText = ocrRes.data.text || "";
        const base64 = await fileToBase64(file);
        const savedGeminiKey =
          typeof window !== "undefined"
            ? localStorage.getItem("bunchubeo_gemini_api_key") || undefined
            : undefined;

        const apiRes = await apiClient.grabfood.aiParseOrder(
          {
            platform: aiPlatform,
            imageBase64: base64,
            mimeType: file.type || "image/jpeg",
            ocrText,
            geminiApiKey: savedGeminiKey,
          },
          branchId
        );

        if (apiRes.success && apiRes.data && apiRes.data.items.length > 0) {
          setAiPreview(apiRes.data);
        } else {
          const comm =
            aiPlatform === "SHOPEEFOOD" ? shopeeCommissionRate : commissionRate;
          const tax = aiPlatform === "SHOPEEFOOD" ? shopeeTaxRate : taxRate;
          const localParsed = parseLocalOcrFallback(
            ocrText,
            aiPlatform,
            comm,
            tax
          );
          if (localParsed.items.length === 0) {
            setError(
              apiRes.error ||
                "Chưa nhận diện được dòng món ăn trên ảnh. Bạn hãy chọn ảnh chụp rõ chi tiết đơn hàng."
            );
          } else {
            setAiPreview(localParsed);
          }
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Lỗi khi phân tích ảnh đơn hàng."
        );
      } finally {
        setIsAnalyzingImage(false);
        setOcrStatusText("");
      }
    },
    [
      aiPlatform,
      branchId,
      commissionRate,
      shopeeCommissionRate,
      shopeeTaxRate,
      taxRate,
    ]
  );

  const recalculatePreview = (
    next: Partial<AiParsedDeliveryOrderPreview>
  ) => {
    if (!aiPreview) return;
    const updatedPlatform = next.platform ?? aiPreview.platform;
    const updatedComm =
      next.commissionRate !== undefined
        ? clampPercent(next.commissionRate)
        : next.platform && next.platform !== aiPreview.platform
          ? updatedPlatform === "SHOPEEFOOD"
            ? shopeeCommissionRate
            : commissionRate
          : aiPreview.commissionRate;
    const updatedTax =
      next.taxRate !== undefined
        ? clampPercent(next.taxRate)
        : next.platform && next.platform !== aiPreview.platform
          ? updatedPlatform === "SHOPEEFOOD"
            ? shopeeTaxRate
            : taxRate
          : aiPreview.taxRate;
    const updatedGrossAfter =
      next.grossAfterDiscount !== undefined
        ? Math.max(0, Math.round(next.grossAfterDiscount))
        : aiPreview.grossAfterDiscount;
    const totalDed = clampPercent(updatedComm + updatedTax);
    const netPayout = Math.round(
      updatedGrossAfter * ((100 - totalDed) / 100)
    );

    setAiPreview({
      ...aiPreview,
      ...next,
      platform: updatedPlatform,
      commissionRate: updatedComm,
      taxRate: updatedTax,
      grossAfterDiscount: updatedGrossAfter,
      totalDeductionPercent: totalDed,
      netPayout,
    });
  };

  const handleConfirmAiOrder = async () => {
    if (!aiPreview) return;
    setIsCreatingFromAi(true);
    setError(null);
    try {
      const res = await apiClient.grabfood.createFromPreview(
        {
          platform: aiPreview.platform,
          shortCode: aiPreview.shortCode,
          externalOrderId: aiPreview.externalOrderId,
          grossSubtotal: aiPreview.grossSubtotal,
          merchantDiscount: aiPreview.merchantDiscount,
          grossAfterDiscount: aiPreview.grossAfterDiscount,
          commissionRate: aiPreview.commissionRate,
          taxRate: aiPreview.taxRate,
          note: aiPreview.note,
          items: aiPreview.items,
        },
        branchId
      );
      if (!res.success || !res.data) {
        setError(res.error || "Không thể tạo đơn từ ảnh đã phân tích.");
        return;
      }
      const createdOrder = res.data.order;
      const appName =
        aiPreview.platform === "SHOPEEFOOD" ? "ShopeeFood" : "GrabFood";
      const msg = `Đã đồng bộ đơn ${appName} #${createdOrder?.code || aiPreview.shortCode} • Tiền nhận về: ${formatVnd(createdOrder?.total ?? aiPreview.netPayout)}!`;
      setNotice(msg);
      onOrderSimulated(createdOrder, msg);
      setAiPreview(null);
      void loadConfigAndLogs();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi kết nối khi tạo đơn."
      );
    } finally {
      setIsCreatingFromAi(false);
    }
  };

  const handleSimulateOrder = async () => {
    setIsSimulating(true);
    setError(null);
    setNotice(null);
    try {
      const grossAfter = Math.max(0, simGrossPrice - simDiscount);
      const res = await apiClient.grabfood.simulateOrder(
        simMode === "notification"
          ? {
              platform: simPlatform,
              rawNotificationText: simNotificationText,
            }
          : {
              platform: simPlatform,
              note: simNote,
              merchantDiscount: simDiscount,
              reportedTotal: grossAfter,
              items: [
                {
                  name: simDishName.trim() || 'Mẹt Đặc Biệt "Một" Người',
                  quantity: 1,
                  price: simGrossPrice,
                },
              ],
            },
        branchId
      );
      if (!res.success || !res.data) {
        setError(res.error || "Không thể bắn đơn thử nghiệm.");
        return;
      }
      const createdOrder = res.data.order;
      const appName =
        simPlatform === "SHOPEEFOOD" ? "ShopeeFood" : "GrabFood";
      const codeLabel = createdOrder?.code
        ? `#${createdOrder.code}`
        : appName;
      const msg = `Đơn ${appName} ${codeLabel} đã lên đơn • Tiền nhận về: ${formatVnd(createdOrder?.total ?? 0)}!`;
      setNotice(msg);
      onOrderSimulated(createdOrder, msg);
      void loadConfigAndLogs();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi bắn đơn thử nghiệm."
      );
    } finally {
      setIsSimulating(false);
    }
  };

  const grabTotalDed = clampPercent(commissionRate + taxRate);
  const grabSampleNet = Math.round(68000 * ((100 - grabTotalDed) / 100));
  const shopeeTotalDed = clampPercent(shopeeCommissionRate + shopeeTaxRate);
  const shopeeSampleNet = Math.round(68000 * ((100 - shopeeTotalDed) / 100));

  const activeSimDed =
    simPlatform === "SHOPEEFOOD" ? shopeeTotalDed : grabTotalDed;
  const simGrossAfter = Math.max(0, simGrossPrice - simDiscount);
  const simExpectedNet = Math.round(
    simGrossAfter * ((100 - activeSimDed) / 100)
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="mx-3 max-h-[92vh] max-w-4xl overflow-y-auto p-5 sm:mx-6 sm:p-7"
    >
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00B14F] to-[#EE4D2D] text-xl font-extrabold text-white shadow-sm">
              🛵
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Đồng bộ GrabFood &amp; ShopeeFood — Tính Tiền Nhận Về
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                  🔒 Không tự thêm/sửa Menu quán
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Tự động trừ <strong>% Phí chiết khấu + % Thuế/VAT</strong> trên
                tổng đơn sau giảm giá để ghi nhận đúng{" "}
                <strong>doanh thu thực nhận về quán</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-gray-100 pb-2 dark:border-gray-800">
          {[
            { id: "config" as const, label: "⚙️ Cấu hình % Phí & Webhook" },
            {
              id: "ai-image" as const,
              label: "📸 AI Đọc ảnh đơn Grab / Shopee",
            },
            { id: "simulate" as const, label: "🚀 Test đơn mẫu (VD GF-135)" },
            {
              id: "logs" as const,
              label: `📋 Nhật ký (${config?.totalSyncedOrders ?? logs.length})`,
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-gray-900 text-white shadow-xs dark:bg-white dark:text-gray-900"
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
            Đang tải cấu hình GrabFood &amp; ShopeeFood...
          </div>
        ) : tab === "config" ? (
          <div className="space-y-4">
            {/* Two Platform Fee & Webhook Cards */}
            <div className="grid gap-4 lg:grid-cols-2">
              {/* GRABFOOD CARD */}
              <div className="space-y-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/[0.05]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#00B14F] text-sm font-bold text-white">
                      🛵
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                        GrabFood
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        Mã đơn <code>#GF-...</code>
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200">
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={!canEditConfig}
                      onChange={(e) => setEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-[#00B14F]"
                    />
                    Đang bật
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    % Phí GrabFood
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="80"
                      disabled={!canEditConfig}
                      value={commissionRate}
                      onChange={(e) =>
                        setCommissionRate(Number(e.target.value))
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-gray-900 outline-none focus:border-[#00B14F] dark:border-emerald-500/30 dark:bg-gray-950 dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    % Thuế / VAT trên phí
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      disabled={!canEditConfig}
                      value={taxRate}
                      onChange={(e) => setTaxRate(Number(e.target.value))}
                      className="mt-1 h-9 w-full rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-gray-900 outline-none focus:border-[#00B14F] dark:border-emerald-500/30 dark:bg-gray-950 dark:text-white"
                    />
                  </label>
                </div>

                <div className="rounded-xl bg-white/90 px-3 py-2 text-[11px] text-emerald-900 ring-1 ring-emerald-200/70 dark:bg-gray-950/70 dark:text-emerald-200 dark:ring-emerald-500/20">
                  Tổng trừ: <strong>{grabTotalDed}%</strong> ({commissionRate}%
                  phí + {taxRate}% thuế) • VD đơn <strong>68.000đ</strong> →
                  Nhận về: <strong>{formatVnd(grabSampleNet)}</strong>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    <span>Webhook URL GrabFood</span>
                    {canEditConfig && (
                      <button
                        type="button"
                        onClick={() => void handleRegenerateToken("GRABFOOD")}
                        className="underline hover:text-emerald-950"
                      >
                        Đổi token
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      readOnly
                      value={grabWebhookUrl}
                      className="h-9 flex-1 rounded-xl border border-emerald-200 bg-white px-2.5 font-mono text-[11px] text-gray-800 outline-none dark:border-emerald-500/30 dark:bg-gray-950 dark:text-gray-200"
                    />
                    <button
                      type="button"
                      onClick={() => void copyText(grabWebhookUrl, "gf_url")}
                      className="h-9 shrink-0 rounded-xl bg-[#00B14F] px-3 text-[11px] font-bold text-white hover:bg-emerald-600"
                    >
                      {copiedField === "gf_url" ? "✓ Đã chép" : "Chép URL"}
                    </button>
                  </div>
                </div>

                <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400">
                  Grab Merchant ID (tùy chọn, dùng khi nối Partner API)
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={merchantId}
                    onChange={(e) => setMerchantId(e.target.value)}
                    placeholder="VD: 5-C3XUV..."
                    className="mt-1 h-8 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 outline-none dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />
                </label>
              </div>

              {/* SHOPEEFOOD CARD */}
              <div className="space-y-3.5 rounded-2xl border border-orange-200 bg-orange-50/40 p-4 dark:border-orange-500/25 dark:bg-orange-500/[0.05]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#EE4D2D] text-sm font-bold text-white">
                      🧡
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                        ShopeeFood
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        Mã đơn <code>#SPF-...</code>
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200">
                    <input
                      type="checkbox"
                      checked={shopeeEnabled}
                      disabled={!canEditConfig}
                      onChange={(e) => setShopeeEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-[#EE4D2D]"
                    />
                    Đang bật
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    % Phí ShopeeFood
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="80"
                      disabled={!canEditConfig}
                      value={shopeeCommissionRate}
                      onChange={(e) =>
                        setShopeeCommissionRate(Number(e.target.value))
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-orange-200 bg-white px-3 text-xs font-bold text-gray-900 outline-none focus:border-[#EE4D2D] dark:border-orange-500/30 dark:bg-gray-950 dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    % Thuế / VAT trên phí
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      disabled={!canEditConfig}
                      value={shopeeTaxRate}
                      onChange={(e) => setShopeeTaxRate(Number(e.target.value))}
                      className="mt-1 h-9 w-full rounded-xl border border-orange-200 bg-white px-3 text-xs font-bold text-gray-900 outline-none focus:border-[#EE4D2D] dark:border-orange-500/30 dark:bg-gray-950 dark:text-white"
                    />
                  </label>
                </div>

                <div className="rounded-xl bg-white/90 px-3 py-2 text-[11px] text-orange-900 ring-1 ring-orange-200/70 dark:bg-gray-950/70 dark:text-orange-200 dark:ring-orange-500/20">
                  Tổng trừ: <strong>{shopeeTotalDed}%</strong> (
                  {shopeeCommissionRate}% phí + {shopeeTaxRate}% thuế) • VD đơn{" "}
                  <strong>68.000đ</strong> → Nhận về:{" "}
                  <strong>{formatVnd(shopeeSampleNet)}</strong>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-orange-800 dark:text-orange-300">
                    <span>Webhook URL ShopeeFood</span>
                    {canEditConfig && (
                      <button
                        type="button"
                        onClick={() => void handleRegenerateToken("SHOPEEFOOD")}
                        className="underline hover:text-orange-950"
                      >
                        Đổi token
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      readOnly
                      value={shopeeWebhookUrl}
                      className="h-9 flex-1 rounded-xl border border-orange-200 bg-white px-2.5 font-mono text-[11px] text-gray-800 outline-none dark:border-orange-500/30 dark:bg-gray-950 dark:text-gray-200"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(shopeeWebhookUrl, "spf_url")
                      }
                      className="h-9 shrink-0 rounded-xl bg-[#EE4D2D] px-3 text-[11px] font-bold text-white hover:bg-orange-600"
                    >
                      {copiedField === "spf_url" ? "✓ Đã chép" : "Chép URL"}
                    </button>
                  </div>
                </div>

                <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400">
                  ShopeeFood Store ID (tùy chọn)
                  <input
                    type="text"
                    disabled={!canEditConfig}
                    value={shopeeMerchantId}
                    onChange={(e) => setShopeeMerchantId(e.target.value)}
                    placeholder="VD: SPF-STORE-..."
                    className="mt-1 h-8 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 outline-none dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  />
                </label>
              </div>
            </div>

            {/* Shared Status + MacroDroid Quick Box */}
            <div className="grid gap-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02] lg:grid-cols-2">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Trạng thái đơn khi đồng bộ về quán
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
                <p className="text-[11px] leading-5 text-gray-500 dark:text-gray-400">
                  • Hệ thống tự nhận diện tên món để thống kê món bán chạy nhưng{" "}
                  <strong>tuyệt đối không thêm hoặc sửa giá món</strong> trong
                  Menu tại quán.
                </p>
              </div>

              <div className="space-y-2 rounded-xl bg-gray-50 p-3 text-xs dark:bg-gray-900/70">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-800 dark:text-gray-200">
                    Nội dung Nội dung (Body) MacroDroid — Không sợ lỗi dấu ngoặc
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(bridgeJsonTemplate, "json")}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                  >
                    {copiedField === "json" ? "✓ Đã copy" : "Copy mẫu"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg bg-gray-900 p-2 font-mono text-[11px] text-emerald-300">
                  {bridgeJsonTemplate}
                </pre>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Chọn <strong>POST</strong> (hoặc GET đều nhận), Thời gian chờ{" "}
                  <strong>60 giây</strong>, Loại nội dung để mặc định{" "}
                  <code>text/plain</code> hay <code>application/json</code> đều
                  được.
                </p>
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
                  {isSaving
                    ? "Đang lưu..."
                    : "💾 Lưu cấu hình GrabFood & ShopeeFood"}
                </button>
              </div>
            )}
          </div>
        ) : tab === "ai-image" ? (
          <div
            className="space-y-4"
            onPaste={(e) => {
              const file = Array.from(e.clipboardData.files).find((f) =>
                f.type.startsWith("image/")
              );
              if (file) void handleImageFile(file);
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                {(
                  [
                    {
                      id: "GRABFOOD" as const,
                      label: `🛵 Đơn GrabFood (-${grabTotalDed}%)`,
                      activeCls: "bg-[#00B14F] text-white",
                    },
                    {
                      id: "SHOPEEFOOD" as const,
                      label: `🧡 Đơn ShopeeFood (-${shopeeTotalDed}%)`,
                      activeCls: "bg-[#EE4D2D] text-white",
                    },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setAiPlatform(p.id);
                      if (aiPreview) recalculatePreview({ platform: p.id });
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      aiPlatform === p.id
                        ? p.activeCls
                        : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-gray-500">
                Hỗ trợ chọn ảnh hoặc bấm <code>Ctrl + V</code> để dán ảnh chụp
                màn hình đơn App
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImageFile(f);
                e.target.value = "";
              }}
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50/70 p-6 text-center transition hover:border-emerald-400 hover:bg-emerald-50/30 dark:border-gray-700 dark:bg-white/[0.02]"
            >
              {isAnalyzingImage ? (
                <div className="space-y-2 py-3">
                  <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#00B14F] border-t-transparent" />
                  <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                    {ocrStatusText || "Đang phân tích ảnh đơn hàng..."}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-gray-800 dark:text-white">
                    📸 Tải lên hoặc dán (Ctrl+V) ảnh chụp chi tiết đơn
                    GrabMerchant / Shopee Partner
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    AI tự đọc mã đơn (VD <code>GF-135</code>), tên món, giảm giá
                    món (<code>-10.000đ</code>), tổng cộng (
                    <code>68.000đ</code>) và tính thẳng{" "}
                    <strong>Tiền nhận về</strong>.
                  </p>
                </div>
              )}
            </div>

            {aiPreview && (
              <div className="grid gap-4 rounded-2xl border border-emerald-200 bg-white p-4 dark:border-emerald-500/30 dark:bg-gray-900 lg:grid-cols-3">
                {aiImagePreviewUrl && (
                  <div className="flex items-center justify-center overflow-hidden rounded-xl border border-gray-100 bg-gray-50 p-2 dark:border-gray-800 dark:bg-gray-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={aiImagePreviewUrl}
                      alt="Ảnh đơn hàng"
                      className="max-h-64 w-auto rounded-lg object-contain"
                    />
                  </div>
                )}
                <div
                  className={`space-y-3 ${aiImagePreviewUrl ? "lg:col-span-2" : "lg:col-span-3"}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${
                          aiPreview.platform === "SHOPEEFOOD"
                            ? "bg-[#EE4D2D]"
                            : "bg-[#00B14F]"
                        }`}
                      >
                        {aiPreview.platform === "SHOPEEFOOD"
                          ? "🧡 ShopeeFood"
                          : "🛵 GrabFood"}
                      </span>
                      <input
                        type="text"
                        value={aiPreview.shortCode}
                        onChange={(e) =>
                          setAiPreview({
                            ...aiPreview,
                            shortCode: e.target.value,
                          })
                        }
                        className="h-8 w-28 rounded-lg border border-gray-200 px-2.5 text-xs font-bold text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                      />
                    </div>
                    <span className="text-xs text-gray-500">
                      {aiPreview.items.length} món nhận diện được
                    </span>
                  </div>

                  <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs dark:border-gray-800 dark:bg-gray-950">
                    {aiPreview.items.map((it, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between py-1 font-medium text-gray-800 dark:text-gray-200"
                      >
                        <span>
                          {it.quantity}x {it.name}
                        </span>
                        <span>{formatVnd(it.price * it.quantity)}</span>
                      </div>
                    ))}
                    {aiPreview.merchantDiscount > 0 && (
                      <div className="flex items-center justify-between border-t border-dashed border-gray-200 pt-1.5 text-amber-700 dark:border-gray-800 dark:text-amber-400">
                        <span>Khuyến mãi / Giảm giá món</span>
                        <span>-{formatVnd(aiPreview.merchantDiscount)}</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                      Tổng trên App (sau KM)
                      <input
                        type="number"
                        value={aiPreview.grossAfterDiscount}
                        onChange={(e) =>
                          recalculatePreview({
                            grossAfterDiscount: Number(e.target.value),
                          })
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-bold text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                      % Phí App
                      <input
                        type="number"
                        step="0.1"
                        value={aiPreview.commissionRate}
                        onChange={(e) =>
                          recalculatePreview({
                            commissionRate: Number(e.target.value),
                          })
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-bold text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                      % Thuế / VAT
                      <input
                        type="number"
                        step="0.1"
                        value={aiPreview.taxRate}
                        onChange={(e) =>
                          recalculatePreview({
                            taxRate: Number(e.target.value),
                          })
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-bold text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                      />
                    </label>
                  </div>

                  <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                    Ghi chú đơn hàng
                    <input
                      type="text"
                      value={aiPreview.note}
                      onChange={(e) =>
                        setAiPreview({ ...aiPreview, note: e.target.value })
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 dark:bg-emerald-500/10">
                    <div>
                      <span className="block text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                        Tiền nhận về sau trừ {aiPreview.totalDeductionPercent}%
                        ({aiPreview.commissionRate}% + {aiPreview.taxRate}%)
                      </span>
                      <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                        {formatVnd(aiPreview.netPayout)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleConfirmAiOrder()}
                      disabled={isCreatingFromAi}
                      className="h-10 rounded-xl bg-[#00B14F] px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
                    >
                      {isCreatingFromAi
                        ? "Đang lên đơn..."
                        : `✅ Lên đơn (${formatVnd(aiPreview.netPayout)})`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : tab === "simulate" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSimPlatform("GRABFOOD")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    simPlatform === "GRABFOOD"
                      ? "bg-[#00B14F] text-white"
                      : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                  }`}
                >
                  🛵 Test GrabFood (-{grabTotalDed}%)
                </button>
                <button
                  type="button"
                  onClick={() => setSimPlatform("SHOPEEFOOD")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    simPlatform === "SHOPEEFOOD"
                      ? "bg-[#EE4D2D] text-white"
                      : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                  }`}
                >
                  🧡 Test ShopeeFood (-{shopeeTotalDed}%)
                </button>
              </div>

              <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setSimMode("quick")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    simMode === "quick"
                      ? "bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-white"
                      : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  Theo giá đơn App
                </button>
                <button
                  type="button"
                  onClick={() => setSimMode("notification")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    simMode === "notification"
                      ? "bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-white"
                      : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  Theo nội dung thông báo
                </button>
              </div>
            </div>

            {simMode === "quick" ? (
              <div className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02] sm:grid-cols-3">
                <label className="text-xs font-medium text-gray-700 dark:text-gray-300 sm:col-span-3">
                  Tên món trên App (không tự thêm vào Menu quán)
                  <input
                    type="text"
                    value={simDishName}
                    onChange={(e) => setSimDishName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
                <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                  Giá món trên App (đ)
                  <input
                    type="number"
                    value={simGrossPrice}
                    onChange={(e) => setSimGrossPrice(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs font-bold text-gray-800 outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
                <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                  Giảm giá món / KM quán (đ)
                  <input
                    type="number"
                    value={simDiscount}
                    onChange={(e) => setSimDiscount(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs font-bold text-gray-800 outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
                <div className="flex flex-col justify-center rounded-xl bg-emerald-50 px-3 py-2 dark:bg-emerald-500/10">
                  <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    Tổng {formatVnd(simGrossAfter)} trừ {activeSimDed}%:
                  </span>
                  <strong className="text-base text-emerald-700 dark:text-emerald-300">
                    Nhận về: {formatVnd(simExpectedNet)}
                  </strong>
                </div>
                <label className="text-xs font-medium text-gray-700 dark:text-gray-300 sm:col-span-3">
                  Ghi chú khách hàng
                  <input
                    type="text"
                    value={simNote}
                    onChange={(e) => setSimNote(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  />
                </label>
              </div>
            ) : (
              <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.02]">
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Nội dung thông báo gửi về Webhook
                  <textarea
                    rows={5}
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
                className={`inline-flex h-11 items-center gap-2 rounded-xl px-5 text-xs font-bold text-white shadow-sm transition disabled:opacity-50 ${
                  simPlatform === "SHOPEEFOOD"
                    ? "bg-[#EE4D2D] hover:bg-orange-600"
                    : "bg-[#00B14F] hover:bg-emerald-600"
                }`}
              >
                {isSimulating
                  ? "Đang đồng bộ đơn..."
                  : `🚀 Bắn thử đơn ${simPlatform === "SHOPEEFOOD" ? "ShopeeFood" : "GrabFood"} (Nhận về ${formatVnd(simExpectedNet)})`}
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-full overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
            <table className="min-w-[640px] w-full text-left text-xs">
              <thead className="border-b border-gray-100 bg-gray-50 text-[11px] font-semibold uppercase text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-3 py-2.5">Nền tảng</th>
                  <th className="px-3 py-2.5">Mã đơn</th>
                  <th className="px-3 py-2.5">Giá App → Tiền nhận về</th>
                  <th className="px-4 py-2.5">Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {logs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center text-gray-500"
                    >
                      Chưa có đơn GrabFood / ShopeeFood nào được đồng bộ.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const isShopee =
                      log.platform === "SHOPEEFOOD" ||
                      log.orderCode?.startsWith("SPF-");
                    return (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap px-4 py-2.5 text-gray-600 dark:text-gray-300">
                          {new Date(log.createdAt).toLocaleString("vi-VN")}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isShopee
                                ? "bg-[#EE4D2D]/10 text-[#EE4D2D]"
                                : "bg-[#00B14F]/10 text-[#00B14F]"
                            }`}
                          >
                            {isShopee ? "🧡 ShopeeFood" : "🛵 GrabFood"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-bold text-gray-900 dark:text-white">
                          {log.orderCode
                            ? `#${log.orderCode}`
                            : log.externalOrderId}
                        </td>
                        <td className="px-3 py-2.5 text-gray-700 dark:text-gray-300">
                          {log.netTotal != null ? (
                            <span>
                              {log.grossTotal != null && (
                                <span className="text-gray-400 line-through mr-1.5">
                                  {formatVnd(log.grossTotal)}
                                </span>
                              )}
                              <strong className="text-emerald-700 dark:text-emerald-300">
                                {formatVnd(log.netTotal)}
                              </strong>
                            </span>
                          ) : (
                            "—"
                          )}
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
                              ? "Đã lên đơn nhận về"
                              : log.status === "DUPLICATE"
                                ? "Bỏ qua đơn trùng"
                                : log.status === "UPDATED"
                                  ? "Cập nhật trạng thái"
                                  : log.status === "IGNORED"
                                    ? log.errorMessage || "Thông báo phụ (đã bỏ qua)"
                                    : log.errorMessage || "Lỗi"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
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
