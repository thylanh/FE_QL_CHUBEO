"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Modal } from "@/components/ui/modal";
import { apiClient } from "@/lib/apiConfig";
import {
  AiMovementType,
  AiParsedInventoryRow,
  normalizeUnit,
  parseInventoryChatText,
  removeDiacritics,
  runVietnameseOcrOnImage,
} from "@/lib/inventoryAiParser";
import type {
  BatchInventoryMovementItemInput,
  InventoryItem,
} from "@/type/interface";

interface EditableAiRow {
  rowId: string;
  enabled: boolean;
  type: AiMovementType;
  rawName: string;
  rawUnit: string;
  selectedInventoryId: string; // "__CREATE_NEW__" or inventoryItem.id
  newItemName: string;
  newItemUnit: string;
  quantity: string;
  inputUnit: string;
  totalCost: string;
  convertedHint?: string;
}

const CREATE_NEW_OPTION = "__CREATE_NEW__";
const GEMINI_KEY_STORAGE = "bunchubeo_gemini_api_key";
const COMMON_UNITS = [
  "kg",
  "g",
  "bịch",
  "gói",
  "lít",
  "ml",
  "cái",
  "bó",
  "chai",
  "hộp",
  "thùng",
  "miếng",
  "quả",
  "khay",
];

const quantityFormat = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 3,
});

function toEditableRow(
  parsed: AiParsedInventoryRow,
  index: number
): EditableAiRow {
  return {
    rowId: `ai-row-${Date.now()}-${index}`,
    enabled: true,
    type: parsed.type,
    rawName: parsed.rawName,
    rawUnit: parsed.rawUnit,
    selectedInventoryId: parsed.matchedInventoryId ?? CREATE_NEW_OPTION,
    newItemName: parsed.rawName,
    newItemUnit: parsed.rawUnit || "kg",
    quantity: String(parsed.quantity),
    inputUnit: parsed.inputUnit || parsed.rawUnit || "kg",
    totalCost: parsed.totalCost !== undefined ? String(parsed.totalCost) : "",
    convertedHint: parsed.convertedHint,
  };
}

export default function InventoryAiImportModal({
  isOpen,
  onClose,
  inventory,
  branchId,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  inventory: InventoryItem[];
  branchId?: string;
  onSuccess: (message: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [messageText, setMessageText] = useState("");
  const [dateLabel, setDateLabel] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<"gemini" | "ocr-parser" | null>(
    null
  );
  const [rows, setRows] = useState<EditableAiRow[]>([]);
  const [batchNote, setBatchNote] = useState("");
  const [batchRef, setBatchRef] = useState("");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState("");
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setGeminiApiKey(localStorage.getItem(GEMINI_KEY_STORAGE) || "");
    } catch {}
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  const applyParsedResult = useCallback(
    (
      items: AiParsedInventoryRow[],
      detectedDate: string | null,
      cleanText: string,
      engine: "gemini" | "ocr-parser"
    ) => {
      setEngineUsed(engine);
      setDateLabel(detectedDate);
      setMessageText(cleanText);
      setRows(items.map((item, idx) => toEditableRow(item, idx)));
      setBatchNote(
        detectedDate
          ? `AI đọc từ tin nhắn kho ngày ${detectedDate}`
          : "AI đọc từ ảnh tin nhắn kho"
      );
      if (items.length === 0) {
        setAnalyzeError(
          'Chưa tìm thấy dòng "Lấy ra / Xuất kho" hoặc "Nhập vào / Nhập kho" trong nội dung. Bạn có thể sửa văn bản bên dưới rồi bấm Phân tích văn bản.'
        );
      } else {
        setAnalyzeError(null);
      }
    },
    []
  );

  const analyzeImageFile = useCallback(
    async (file: File) => {
      setIsAnalyzing(true);
      setAnalyzeError(null);
      setSubmitError(null);
      setOcrProgress(10);
      setOcrStatus("Đang phân tích hình ảnh bằng AI...");

      try {
        const savedKey = geminiApiKey.trim();
        // 1. Try Backend Gemini Vision first if user configured key or backend has GEMINI_API_KEY
        const beParseRes = await apiClient.inventory.aiParse({
          file,
          ...(savedKey ? { geminiApiKey: savedKey } : {}),
          branchId,
        });

        if (beParseRes.success && beParseRes.data) {
          setOcrProgress(100);
          applyParsedResult(
            beParseRes.data.items,
            beParseRes.data.dateLabel,
            beParseRes.data.cleanText || beParseRes.data.rawText,
            beParseRes.data.engine
          );
          return;
        }

        // 2. Built-in Vietnamese AI OCR (Tesseract.js 'vie') + Smart NLP Parser (zero key required)
        const extractedText = await runVietnameseOcrOnImage(
          file,
          (pct, statusText) => {
            setOcrProgress(Math.max(15, pct));
            setOcrStatus(statusText);
          }
        );

        const localParsed = parseInventoryChatText(extractedText, inventory);
        setOcrProgress(100);
        applyParsedResult(
          localParsed.items,
          localParsed.dateLabel,
          localParsed.cleanText,
          "ocr-parser"
        );
      } catch (err) {
        setAnalyzeError(
          err instanceof Error
            ? err.message
            : "Không thể đọc dữ liệu từ hình ảnh. Vui lòng thử lại hoặc dán trực tiếp văn bản."
        );
      } finally {
        setIsAnalyzing(false);
        setOcrStatus("");
      }
    },
    [applyParsedResult, branchId, geminiApiKey, inventory]
  );

  const handleSelectFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        setAnalyzeError("Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP).");
        return;
      }
      setImageFile(file);
      setImagePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      void analyzeImageFile(file);
    },
    [analyzeImageFile]
  );

  // Allow Ctrl+V pasting screenshots directly when modal is open
  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (event: ClipboardEvent) => {
      const clipboardItems = event.clipboardData?.items;
      if (!clipboardItems) return;
      for (const item of Array.from(clipboardItems)) {
        if (item.type.startsWith("image/")) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            handleSelectFile(pastedFile);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [handleSelectFile, isOpen]);

  const handleParseTextOnly = () => {
    if (!messageText.trim()) {
      setAnalyzeError("Vui lòng nhập hoặc dán nội dung tin nhắn xuất nhập kho.");
      return;
    }
    setSubmitError(null);
    const parsed = parseInventoryChatText(messageText, inventory);
    applyParsedResult(
      parsed.items,
      parsed.dateLabel,
      parsed.cleanText,
      "ocr-parser"
    );
  };

  const handleReset = () => {
    setImageFile(null);
    setImagePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMessageText("");
    setDateLabel(null);
    setEngineUsed(null);
    setRows([]);
    setBatchNote("");
    setBatchRef("");
    setAnalyzeError(null);
    setSubmitError(null);
  };

  const updateRow = (rowId: string, patch: Partial<EditableAiRow>) => {
    setSubmitError(null);
    setRows((current) =>
      current.map((row) => {
        if (row.rowId !== rowId) return row;
        const next = { ...row, ...patch };
        if (
          patch.selectedInventoryId &&
          patch.selectedInventoryId !== CREATE_NEW_OPTION
        ) {
          const invItem = inventory.find(
            (i) => i.id === patch.selectedInventoryId
          );
          if (invItem) {
            const pUnit = invItem.purchaseUnit || invItem.unit;
            const normRaw = normalizeUnit(next.rawUnit);
            if (normRaw === normalizeUnit(pUnit)) {
              next.inputUnit = pUnit;
            } else if (normRaw === normalizeUnit(invItem.unit)) {
              next.inputUnit = invItem.unit;
            } else {
              next.inputUnit = pUnit;
            }
          }
        } else if (patch.selectedInventoryId === CREATE_NEW_OPTION) {
          next.inputUnit = next.newItemUnit || next.rawUnit || "kg";
        }
        return next;
      })
    );
  };

  const addEmptyRow = (defaultType: AiMovementType = "OUT") => {
    const firstInv = inventory[0];
    setRows((current) => [
      ...current,
      {
        rowId: `ai-row-${Date.now()}-${current.length}`,
        enabled: true,
        type: defaultType,
        rawName: firstInv?.name || "",
        rawUnit: firstInv?.unit || "kg",
        selectedInventoryId: firstInv ? firstInv.id : CREATE_NEW_OPTION,
        newItemName: "",
        newItemUnit: "kg",
        quantity: "1",
        inputUnit: firstInv ? firstInv.purchaseUnit || firstInv.unit : "kg",
        totalCost: "",
      },
    ]);
  };

  // Compute projected stock delta per item/new-item key to warn before submitting
  const projectedBalanceWarnings = useMemo(() => {
    const warnings = new Map<string, string>();
    const balanceByKey = new Map<
      string,
      { name: string; unit: string; available: number; out: number }
    >();

    for (const item of inventory) {
      balanceByKey.set(`id:${item.id}`, {
        name: item.name,
        unit: item.purchaseUnit || item.unit,
        available: item.quantity,
        out: 0,
      });
    }

    for (const row of rows) {
      if (!row.enabled) continue;
      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty <= 0) continue;

      if (row.selectedInventoryId !== CREATE_NEW_OPTION) {
        const invItem = inventory.find((i) => i.id === row.selectedInventoryId);
        if (!invItem) continue;
        const pUnit = invItem.purchaseUnit || invItem.unit;
        let multiplier = 1;
        if (row.inputUnit === pUnit) {
          multiplier = 1;
        } else if (
          row.inputUnit === invItem.unit &&
          invItem.unit !== pUnit &&
          Number(invItem.conversionRate ?? 1) > 0
        ) {
          multiplier = 1 / Number(invItem.conversionRate ?? 1);
        } else if (
          row.inputUnit.toLowerCase() === "g" &&
          pUnit.toLowerCase() === "kg"
        ) {
          multiplier = 0.001;
        } else if (
          row.inputUnit.toLowerCase() === "kg" &&
          pUnit.toLowerCase() === "g"
        ) {
          multiplier = 1000;
        }
        const entry = balanceByKey.get(`id:${invItem.id}`)!;
        if (row.type === "IN") {
          entry.available += qty * multiplier;
        } else {
          entry.out += qty * multiplier;
        }
      } else {
        const newKey = `new:${removeDiacritics(row.newItemName || row.rawName)}`;
        const unit = row.newItemUnit || row.rawUnit || "kg";
        const entry = balanceByKey.get(newKey) ?? {
          name: row.newItemName || row.rawName,
          unit,
          available: 0,
          out: 0,
        };
        if (row.type === "IN") {
          entry.available += qty;
        } else {
          entry.out += qty;
        }
        balanceByKey.set(newKey, entry);
      }
    }

    for (const row of rows) {
      if (!row.enabled || row.type !== "OUT") continue;
      const key =
        row.selectedInventoryId !== CREATE_NEW_OPTION
          ? `id:${row.selectedInventoryId}`
          : `new:${removeDiacritics(row.newItemName || row.rawName)}`;
      const entry = balanceByKey.get(key);
      if (entry && entry.out > entry.available + 1e-6) {
        const deficit = Number((entry.out - entry.available).toFixed(3));
        warnings.set(
          row.rowId,
          row.selectedInventoryId === CREATE_NEW_OPTION && entry.available === 0
            ? `Nguyên liệu "${entry.name}" chưa có trong kho (tồn = 0) nên chưa đủ ${quantityFormat.format(deficit)} ${entry.unit} để xuất. Hãy chọn nguyên liệu có sẵn hoặc bỏ chọn dòng này.`
            : `Thiếu ${quantityFormat.format(deficit)} ${entry.unit} tồn kho để xuất (sau khi cộng lượng nhập cùng đợt).`
        );
      }
    }

    return warnings;
  }, [inventory, rows]);

  const enabledRows = rows.filter((r) => r.enabled);
  const enabledInCount = enabledRows.filter((r) => r.type === "IN").length;
  const enabledOutCount = enabledRows.filter((r) => r.type === "OUT").length;

  const handleConfirmExecute = async () => {
    if (enabledRows.length === 0) {
      setSubmitError("Vui lòng chọn ít nhất một dòng giao dịch để thực hiện.");
      return;
    }

    const batchItems: BatchInventoryMovementItemInput[] = [];
    for (let i = 0; i < enabledRows.length; i += 1) {
      const row = enabledRows[i];
      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        setSubmitError(
          `Dòng "${row.rawName || i + 1}": số lượng phải lớn hơn 0.`
        );
        return;
      }

      const parsedCost =
        row.type === "IN" && row.totalCost.trim() !== ""
          ? Number(row.totalCost)
          : undefined;
      if (
        parsedCost !== undefined &&
        (!Number.isFinite(parsedCost) || parsedCost < 0)
      ) {
        setSubmitError(
          `Dòng "${row.rawName || i + 1}": tổng tiền nhập phải là số không âm.`
        );
        return;
      }

      if (row.selectedInventoryId === CREATE_NEW_OPTION) {
        const cleanName = row.newItemName.trim();
        const cleanUnit = row.newItemUnit.trim() || "kg";
        if (!cleanName) {
          setSubmitError(
            `Dòng ${i + 1}: vui lòng nhập tên cho nguyên liệu tạo mới.`
          );
          return;
        }
        batchItems.push({
          createIfMissing: {
            name: cleanName,
            unit: cleanUnit,
          },
          type: row.type,
          quantity: qty,
          inputUnit: cleanUnit,
          ...(parsedCost !== undefined ? { totalCost: parsedCost } : {}),
        });
      } else {
        batchItems.push({
          inventoryItemId: row.selectedInventoryId,
          type: row.type,
          quantity: qty,
          inputUnit: row.inputUnit.trim(),
          ...(parsedCost !== undefined ? { totalCost: parsedCost } : {}),
        });
      }
    }

    const firstBlockingWarning = enabledRows
      .map((r) => projectedBalanceWarnings.get(r.rowId))
      .find(Boolean);
    if (firstBlockingWarning) {
      setSubmitError(firstBlockingWarning);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await apiClient.inventory.batchTransactions(
        {
          ...(batchRef.trim() ? { referenceId: batchRef.trim() } : {}),
          ...(batchNote.trim() ? { note: batchNote.trim() } : {}),
          items: batchItems,
        },
        branchId
      );

      if (!res.success || !res.data) {
        setSubmitError(
          res.error || "Không thể thực hiện giao dịch xuất nhập kho hàng loạt."
        );
        return;
      }

      const createdNote =
        res.data.createdItemsCount > 0
          ? ` (đã tự tạo ${res.data.createdItemsCount} nguyên liệu mới)`
          : "";
      onSuccess(
        `Đã thực hiện thành công ${res.data.processedCount} giao dịch xuất/nhập kho từ AI${createdNote}!`
      );
      handleReset();
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi lưu giao dịch kho."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      className="mx-3 max-h-[92vh] max-w-4xl overflow-y-auto p-5 sm:mx-6 sm:p-7"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-base text-white shadow-sm">
                ✨
              </span>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                AI đọc ảnh tin nhắn &amp; Xuất nhập kho tự động
              </h2>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Tải ảnh chụp màn hình Zalo/Messenger, bấm{" "}
              <kbd className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[11px] dark:border-gray-700 dark:bg-gray-800">
                Ctrl + V
              </kbd>{" "}
              để dán ảnh, hoặc dán trực tiếp đoạn tin nhắn (ví dụ:{" "}
              <em>Lấy ra: 5kg Nem, 3kg tắc... Nhập vào: 30kg nem...</em>).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowKeyConfig((v) => !v)}
            className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/[0.04]"
          >
            ⚙️ {geminiApiKey.trim() ? "Đã bật Gemini AI" : "Cấu hình AI"}
          </button>
        </div>

        {showKeyConfig && (
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-xs dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <label className="block font-semibold text-gray-800 dark:text-gray-200">
              Khóa Google Gemini Vision API (tùy chọn — để trống vẫn đọc tiếng Việt tự động miễn phí)
              <input
                type="password"
                value={geminiApiKey}
                onChange={(event) => {
                  const val = event.target.value;
                  setGeminiApiKey(val);
                  try {
                    if (val.trim()) {
                      localStorage.setItem(GEMINI_KEY_STORAGE, val.trim());
                    } else {
                      localStorage.removeItem(GEMINI_KEY_STORAGE);
                    }
                  } catch {}
                }}
                placeholder="AIzaSy... (không bắt buộc)"
                className="mt-1.5 h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              />
            </label>
          </div>
        )}

        {/* Upload / Paste Area + Text Area */}
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                handleSelectFile(file);
                event.target.value = "";
              }}
            />
            <div
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const dropped = event.dataTransfer.files?.[0];
                handleSelectFile(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="group relative flex min-h-[180px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-4 text-center transition hover:border-emerald-500 hover:bg-emerald-50/80 dark:border-emerald-500/30 dark:bg-emerald-500/[0.04] dark:hover:border-emerald-400"
            >
              {imagePreviewUrl ? (
                <div className="space-y-2">
                  <div className="relative mx-auto h-32 w-44 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xs dark:border-gray-700">
                    <Image
                      src={imagePreviewUrl}
                      alt="Ảnh tin nhắn kho"
                      fill
                      className="object-contain"
                      unoptimized
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Bấm để chọn ảnh khác
                  </p>
                </div>
              ) : (
                <>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-xl text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    📷
                  </span>
                  <p className="mt-2.5 text-xs font-semibold text-gray-800 dark:text-gray-200">
                    Tải ảnh chụp đoạn chat lên
                  </p>
                  <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                    Kéo thả, bấm chọn file hoặc{" "}
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      Ctrl+V
                    </span>
                  </p>
                </>
              )}
            </div>
            {imageFile && !isAnalyzing && (
              <button
                type="button"
                onClick={() => void analyzeImageFile(imageFile)}
                className="mt-2 w-full rounded-xl border border-emerald-200 bg-white py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-gray-900 dark:text-emerald-300"
              >
                🔄 Đọc lại ảnh này
              </button>
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-inventory-text"
                className="text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                Nội dung tin nhắn AI trích xuất (có thể sửa hoặc dán trực tiếp)
              </label>
              {engineUsed && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  {engineUsed === "gemini"
                    ? "Gemini Vision AI"
                    : "AI OCR Tiếng Việt"}
                </span>
              )}
            </div>
            <textarea
              id="ai-inventory-text"
              rows={5}
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              placeholder={`Ví dụ:\n27/12\nLấy ra: 5kg Nem, 3kg tắc, 1 bịch trà, 3kg cốm\nNhập vào: 30kg nem, 10kg tắc`}
              className="mt-1.5 w-full flex-1 rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-800 outline-none transition focus:border-emerald-500 focus:ring-3 focus:ring-emerald-500/10 dark:border-white/10 dark:bg-gray-900 dark:text-white/90"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                Hỗ trợ các từ khóa: <strong>Lấy ra, Xuất kho, Xuất, Dùng</strong>{" "}
                &amp; <strong>Nhập vào, Nhập kho, Mua thêm</strong>
              </span>
              <div className="flex items-center gap-2">
                {(rows.length > 0 || messageText || imageFile) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/[0.05]"
                  >
                    Xóa trắng
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleParseTextOnly}
                  disabled={isAnalyzing || !messageText.trim()}
                  className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  🔍 Phân tích văn bản
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Loading Progress Bar */}
        {isAnalyzing && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <span>{ocrStatus || "AI đang đọc dữ liệu từ ảnh..."}</span>
              <span>{ocrProgress}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-emerald-200/70 dark:bg-emerald-950">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${ocrProgress}%` }}
              />
            </div>
          </div>
        )}

        {analyzeError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
          >
            {analyzeError}
          </div>
        )}

        {/* Parsed Items Preview & Editor */}
        {rows.length > 0 && (
          <div className="space-y-3 rounded-2xl border border-gray-200 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-white/[0.02]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                  Danh sách giao dịch AI nhận diện ({enabledRows.length}/
                  {rows.length})
                </h3>
                {dateLabel && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                    📅 Ngày trong ảnh: {dateLabel}
                  </span>
                )}
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  ↓ Nhập: {enabledInCount}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                  ↑ Xuất: {enabledOutCount}
                </span>
              </div>
              <button
                type="button"
                onClick={() => addEmptyRow("IN")}
                className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                + Thêm dòng
              </button>
            </div>

            <div className="max-w-full overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
              <table className="min-w-[740px] w-full text-left text-xs">
                <thead className="border-b border-gray-100 bg-gray-50 text-[11px] font-semibold uppercase text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">Chọn</th>
                    <th className="w-28 px-2.5 py-2.5">Loại</th>
                    <th className="px-2.5 py-2.5">Nguyên liệu khớp trong kho</th>
                    <th className="w-28 px-2.5 py-2.5">Số lượng</th>
                    <th className="w-28 px-2.5 py-2.5">Đơn vị</th>
                    <th className="w-36 px-2.5 py-2.5">Tổng tiền nhập</th>
                    <th className="w-10 px-2.5 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {rows.map((row) => {
                    const matchedItem =
                      row.selectedInventoryId !== CREATE_NEW_OPTION
                        ? inventory.find(
                            (i) => i.id === row.selectedInventoryId
                          )
                        : undefined;
                    const rowWarning = projectedBalanceWarnings.get(row.rowId);
                    const unitChoices = matchedItem
                      ? Array.from(
                          new Set(
                            [
                              matchedItem.purchaseUnit || matchedItem.unit,
                              matchedItem.unit,
                              ...((matchedItem.purchaseUnit || matchedItem.unit).toLowerCase() === "g"
                                ? ["kg"]
                                : []),
                              ...((matchedItem.purchaseUnit || matchedItem.unit).toLowerCase() === "kg"
                                ? ["g"]
                                : []),
                            ].filter((u): u is string => Boolean(u))
                          )
                        )
                      : Array.from(
                          new Set(
                            [row.newItemUnit, row.rawUnit, ...COMMON_UNITS].filter(
                              Boolean
                            )
                          )
                        );

                    return (
                      <tr
                        key={row.rowId}
                        className={
                          row.enabled
                            ? "hover:bg-gray-50/60 dark:hover:bg-white/[0.02]"
                            : "opacity-45"
                        }
                      >
                        <td className="px-3 py-2.5 text-center align-top">
                          <input
                            type="checkbox"
                            checked={row.enabled}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                enabled: e.target.checked,
                              })
                            }
                            className="mt-2 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                          />
                        </td>
                        <td className="px-2.5 py-2.5 align-top">
                          <select
                            value={row.type}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                type: e.target.value as AiMovementType,
                              })
                            }
                            className={`h-9 w-full rounded-lg border px-2 text-xs font-semibold outline-none ${
                              row.type === "IN"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                            }`}
                          >
                            <option value="IN">↓ Nhập kho</option>
                            <option value="OUT">↑ Xuất kho</option>
                          </select>
                        </td>
                        <td className="px-2.5 py-2.5 align-top">
                          <select
                            value={row.selectedInventoryId}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                selectedInventoryId: e.target.value,
                              })
                            }
                            className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                          >
                            <option value={CREATE_NEW_OPTION}>
                              ➕ Tự tạo nguyên liệu mới: &quot;
                              {row.newItemName || row.rawName || "Mới"}&quot;
                            </option>
                            {inventory.map((inv) => (
                              <option key={inv.id} value={inv.id}>
                                {inv.name} (tồn {quantityFormat.format(inv.quantity)}{" "}
                                {inv.purchaseUnit || inv.unit})
                              </option>
                            ))}
                          </select>
                          {row.selectedInventoryId === CREATE_NEW_OPTION && (
                            <input
                              type="text"
                              value={row.newItemName}
                              onChange={(e) =>
                                updateRow(row.rowId, {
                                  newItemName: e.target.value,
                                })
                              }
                              placeholder="Nhập tên nguyên liệu mới..."
                              className="mt-1.5 h-8 w-full rounded-lg border border-dashed border-emerald-300 bg-emerald-50/40 px-2.5 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-white"
                            />
                          )}
                          {row.convertedHint && matchedItem && (
                            <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                              Quy đổi: {row.convertedHint}
                            </p>
                          )}
                          {rowWarning && (
                            <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                              ⚠️ {rowWarning}
                            </p>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 align-top">
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(row.rowId, { quantity: e.target.value })
                            }
                            className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-right text-xs font-semibold text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                          />
                        </td>
                        <td className="px-2.5 py-2.5 align-top">
                          <select
                            value={
                              row.selectedInventoryId === CREATE_NEW_OPTION
                                ? row.newItemUnit
                                : row.inputUnit
                            }
                            onChange={(e) =>
                              row.selectedInventoryId === CREATE_NEW_OPTION
                                ? updateRow(row.rowId, {
                                    newItemUnit: e.target.value,
                                    inputUnit: e.target.value,
                                  })
                                : updateRow(row.rowId, {
                                    inputUnit: e.target.value,
                                  })
                            }
                            className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                          >
                            {unitChoices.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2.5 py-2.5 align-top">
                          {row.type === "IN" ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.totalCost}
                              onChange={(e) =>
                                updateRow(row.rowId, {
                                  totalCost: e.target.value,
                                })
                              }
                              placeholder="Tùy chọn (VNĐ)"
                              className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-right text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                            />
                          ) : (
                            <span className="mt-2 block text-center text-gray-400">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-center align-top">
                          <button
                            type="button"
                            onClick={() =>
                              setRows((cur) =>
                                cur.filter((r) => r.rowId !== row.rowId)
                              )
                            }
                            aria-label="Xóa dòng"
                            className="mt-1.5 rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                Ghi chú chung cho đợt xuất nhập
                <input
                  type="text"
                  value={batchNote}
                  onChange={(e) => setBatchNote(e.target.value)}
                  placeholder="Ví dụ: AI đọc từ tin nhắn Zalo 27/12"
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                />
              </label>
              <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                Mã tham chiếu (không bắt buộc)
                <input
                  type="text"
                  value={batchRef}
                  onChange={(e) => setBatchRef(e.target.value)}
                  placeholder="Ví dụ: ZALO-2712"
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                />
              </label>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              💡 Các dòng <strong>Nhập kho</strong> sẽ tự động được thực hiện
              trước các dòng <strong>Xuất kho</strong> để đảm bảo tồn kho luôn
              chính xác.
            </p>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          >
            {submitError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-gray-800">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-10 rounded-xl border border-gray-200 px-4 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={isSubmitting || isAnalyzing || enabledRows.length === 0}
            onClick={() => void handleConfirmExecute()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting
              ? "Đang cập nhật tồn kho..."
              : `✓ Xác nhận thực hiện (${enabledRows.length} giao dịch)`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
