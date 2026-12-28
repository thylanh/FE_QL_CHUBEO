"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Modal } from "@/components/ui/modal";
import { apiClient } from "@/lib/apiConfig";
import {
  AiParsedCashbookRow,
  inferCashbookCategory,
  parseCashbookText,
  runCashbookOcrOnImage,
} from "@/lib/cashbookAiParser";
import type {
  CashbookCategory,
  CashbookType,
  CreateCashbookEntryInput,
} from "@/type/interface";

interface EditableCashbookAiRow {
  rowId: string;
  enabled: boolean;
  type: CashbookType;
  category: CashbookCategory;
  amount: string;
  description: string;
  occurredAtLocal: string; // YYYY-MM-DDTHH:mm for datetime-local input
  note: string;
}

const GEMINI_KEY_STORAGE = "bunchubeo_gemini_api_key";

function isoToLocalDateTimeInput(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toEditableRow(
  item: AiParsedCashbookRow,
  index: number
): EditableCashbookAiRow {
  return {
    rowId: `cb-ai-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    enabled: true,
    type: item.type,
    category: item.category,
    amount: String(item.amount),
    description: item.description,
    occurredAtLocal: isoToLocalDateTimeInput(item.occurredAt),
    note: item.note || "",
  };
}

const formatMoneyPreview = (raw: string) => {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return "";
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(num)} ₫`;
};

export default function CashbookAiModal({
  isOpen,
  onClose,
  branchId,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  branchId?: string;
  onSuccess: (info: { message: string; occurredDates: string[] }) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [lastFiles, setLastFiles] = useState<File[]>([]);
  const [extractedText, setExtractedText] = useState("");
  const [engineUsed, setEngineUsed] = useState<"gemini" | "ocr-parser" | null>(
    null
  );
  const [rows, setRows] = useState<EditableCashbookAiRow[]>([]);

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
      for (const url of previewUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [previewUrls]);

  const analyzeFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      setIsAnalyzing(true);
      setAnalyzeError(null);
      setSubmitError(null);
      setOcrProgress(10);
      setOcrStatus("Đang đọc thông tin biên lai bằng AI...");

      try {
        const savedKey = geminiApiKey.trim();
        const collectedRows: AiParsedCashbookRow[] = [];
        const cleanTexts: string[] = [];
        let usedEngine: "gemini" | "ocr-parser" = "ocr-parser";

        for (let idx = 0; idx < files.length; idx += 1) {
          const file = files[idx];
          const fileLabel =
            files.length > 1 ? ` (Ảnh ${idx + 1}/${files.length})` : "";

          // 1. Try Backend Gemini Vision if configured
          const beRes = await apiClient.cashbook.aiParse({
            file,
            ...(savedKey ? { geminiApiKey: savedKey } : {}),
            branchId,
          });

          if (beRes.success && beRes.data && beRes.data.items.length > 0) {
            usedEngine = beRes.data.engine;
            collectedRows.push(...beRes.data.items);
            if (beRes.data.cleanText) cleanTexts.push(beRes.data.cleanText);
            setOcrProgress(Math.round(((idx + 1) / files.length) * 100));
            continue;
          }

          // 2. Built-in Vietnamese + English OCR for bank transfer slips & chat notes
          const rawOcr = await runCashbookOcrOnImage(
            file,
            (pct, statusText) => {
              const overall = Math.round(
                ((idx + pct / 100) / files.length) * 100
              );
              setOcrProgress(Math.max(15, overall));
              setOcrStatus(`${statusText}${fileLabel}`);
            }
          );

          const parsed = parseCashbookText(rawOcr);
          collectedRows.push(...parsed.items);
          if (parsed.cleanText) cleanTexts.push(parsed.cleanText);
        }

        setOcrProgress(100);
        setEngineUsed(usedEngine);
        setExtractedText(cleanTexts.join("\n---\n"));
        setRows(collectedRows.map((item, i) => toEditableRow(item, i)));

        if (collectedRows.length === 0) {
          setAnalyzeError(
            "Chưa nhận diện được số tiền giao dịch trong ảnh. Bạn có thể chọn ảnh rõ hơn hoặc nhập nhanh vào ô văn bản bên phải rồi bấm Phân tích văn bản."
          );
        }
      } catch (err) {
        setAnalyzeError(
          err instanceof Error
            ? err.message
            : "Không thể phân tích hình ảnh biên lai. Vui lòng thử lại."
        );
      } finally {
        setIsAnalyzing(false);
        setOcrStatus("");
      }
    },
    [branchId, geminiApiKey]
  );

  const handleSelectFiles = useCallback(
    (fileList: FileList | File[] | null | undefined) => {
      if (!fileList) return;
      const validFiles = Array.from(fileList).filter((f) =>
        f.type.startsWith("image/")
      );
      if (validFiles.length === 0) {
        setAnalyzeError("Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).");
        return;
      }
      setLastFiles(validFiles);
      setPreviewUrls((prev) => {
        for (const u of prev) URL.revokeObjectURL(u);
        return validFiles.map((f) => URL.createObjectURL(f));
      });
      void analyzeFiles(validFiles);
    },
    [analyzeFiles]
  );

  // Support Ctrl+V pasting screenshots directly
  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      const pastedImages: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) pastedImages.push(file);
        }
      }
      if (pastedImages.length > 0) {
        event.preventDefault();
        handleSelectFiles(pastedImages);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [handleSelectFiles, isOpen]);

  const handleParseTextOnly = () => {
    if (!extractedText.trim()) {
      setAnalyzeError("Vui lòng nhập nội dung thu chi cần phân tích.");
      return;
    }
    setSubmitError(null);
    const parsed = parseCashbookText(extractedText);
    setEngineUsed("ocr-parser");
    setRows(parsed.items.map((item, i) => toEditableRow(item, i)));
    if (parsed.items.length === 0) {
      setAnalyzeError(
        'Chưa nhận diện được số tiền. Ví dụ định dạng: "Chi: mua bánh tráng 35k" hoặc "Thu: bán ve chai 50.000đ".'
      );
    } else {
      setAnalyzeError(null);
    }
  };

  const handleReset = () => {
    setLastFiles([]);
    setPreviewUrls((prev) => {
      for (const u of prev) URL.revokeObjectURL(u);
      return [];
    });
    setExtractedText("");
    setEngineUsed(null);
    setRows([]);
    setAnalyzeError(null);
    setSubmitError(null);
  };

  const updateRow = (
    rowId: string,
    patch: Partial<EditableCashbookAiRow>
  ) => {
    setSubmitError(null);
    setRows((current) =>
      current.map((row) => {
        if (row.rowId !== rowId) return row;
        const next = { ...row, ...patch };
        if (patch.type && patch.type !== row.type) {
          next.category = inferCashbookCategory(patch.type, next.description);
        }
        return next;
      })
    );
  };

  const addEmptyRow = () => {
    setRows((current) => [
      ...current,
      {
        rowId: `cb-ai-${Date.now()}-${current.length}`,
        enabled: true,
        type: "EXPENSE",
        category: "MISC_PURCHASE",
        amount: "",
        description: "",
        occurredAtLocal: isoToLocalDateTimeInput(null),
        note: "",
      },
    ]);
  };

  const enabledRows = rows.filter((r) => r.enabled);
  const totalExpensePreview = enabledRows
    .filter((r) => r.type === "EXPENSE")
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const totalIncomePreview = enabledRows
    .filter((r) => r.type === "INCOME")
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

  const handleConfirmSave = async () => {
    if (enabledRows.length === 0) {
      setSubmitError("Vui lòng chọn ít nhất một khoản thu/chi để lưu vào sổ.");
      return;
    }

    const payloadItems: CreateCashbookEntryInput[] = [];
    const occurredDates: string[] = [];

    for (let i = 0; i < enabledRows.length; i += 1) {
      const row = enabledRows[i];
      const parsedAmount = Number(row.amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        setSubmitError(`Dòng ${i + 1}: số tiền phải lớn hơn 0 VNĐ.`);
        return;
      }
      if (!row.description.trim()) {
        setSubmitError(`Dòng ${i + 1}: vui lòng nhập nội dung khoản thu chi.`);
        return;
      }

      let occurredAtIso: string | undefined;
      if (row.occurredAtLocal) {
        const parsedDate = new Date(row.occurredAtLocal);
        if (Number.isNaN(parsedDate.getTime())) {
          setSubmitError(`Dòng ${i + 1}: thời điểm giao dịch không hợp lệ.`);
          return;
        }
        occurredAtIso = parsedDate.toISOString();
        occurredDates.push(row.occurredAtLocal.slice(0, 10));
      }

      payloadItems.push({
        type: row.type,
        category: row.category,
        amount: Math.round(parsedAmount),
        description: row.description.trim(),
        ...(occurredAtIso ? { occurredAt: occurredAtIso } : {}),
        ...(row.note.trim() ? { note: row.note.trim() } : {}),
      });
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await apiClient.cashbook.createBatchEntries(
        payloadItems,
        branchId
      );
      if (!res.success || !res.data) {
        setSubmitError(res.error || "Không thể lưu khoản thu chi vào sổ.");
        return;
      }

      onSuccess({
        message: `Đã thêm thành công ${res.data.createdCount} khoản thu/chi từ AI vào sổ!`,
        occurredDates,
      });
      handleReset();
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi lưu vào sổ thu chi."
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
      className="mx-3 max-h-[92vh] max-w-5xl overflow-y-auto p-5 sm:mx-6 sm:p-7"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-base text-white shadow-sm">
                ✨
              </span>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                AI đọc biên lai chuyển khoản &amp; Ghi sổ thu chi
              </h2>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Tải lên 1 hoặc nhiều ảnh biên lai chuyển khoản (MBBank, Vietcombank,
              Techcombank, BIDV, MoMo...), bấm{" "}
              <kbd className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[11px] dark:border-gray-700 dark:bg-gray-800">
                Ctrl + V
              </kbd>{" "}
              để dán ảnh, hoặc nhập ghi chú thu chi để AI tự động điền sổ.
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
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5 text-xs dark:border-amber-500/20 dark:bg-amber-500/10">
            <label className="block font-semibold text-gray-800 dark:text-gray-200">
              Khóa Google Gemini Vision API (tùy chọn — để trống vẫn đọc biên lai tự động miễn phí)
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
                className="mt-1.5 h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-xs text-gray-800 outline-none focus:border-amber-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              />
            </label>
          </div>
        )}

        {/* Upload / Paste Area + Summary Text */}
        <div className="grid gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                handleSelectFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <div
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                handleSelectFiles(event.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="group relative flex min-h-[180px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 p-4 text-center transition hover:border-amber-500 hover:bg-amber-50/80 dark:border-amber-500/30 dark:bg-amber-500/[0.04] dark:hover:border-amber-400"
            >
              {previewUrls.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap justify-center gap-2">
                    {previewUrls.slice(0, 3).map((url, idx) => (
                      <div
                        key={url}
                        className="relative h-32 w-24 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xs dark:border-gray-700"
                      >
                        <Image
                          src={url}
                          alt={`Biên lai ${idx + 1}`}
                          fill
                          className="object-contain"
                          unoptimized
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    Đã chọn {previewUrls.length} ảnh · Bấm để chọn ảnh khác
                  </p>
                </div>
              ) : (
                <>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-xl text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                    🧾
                  </span>
                  <p className="mt-2.5 text-xs font-semibold text-gray-800 dark:text-gray-200">
                    Tải ảnh biên lai chuyển khoản lên
                  </p>
                  <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                    Hỗ trợ chọn nhiều ảnh, kéo thả hoặc{" "}
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      Ctrl+V
                    </span>
                  </p>
                </>
              )}
            </div>
            {lastFiles.length > 0 && !isAnalyzing && (
              <button
                type="button"
                onClick={() => void analyzeFiles(lastFiles)}
                className="mt-2 w-full rounded-xl border border-amber-200 bg-white py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 dark:border-amber-500/30 dark:bg-gray-900 dark:text-amber-300"
              >
                🔄 Phân tích lại ảnh
              </button>
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-cashbook-text"
                className="text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                Thông tin AI đọc được / Nhập nhanh bằng văn bản
              </label>
              {engineUsed && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                  {engineUsed === "gemini"
                    ? "Gemini Vision AI"
                    : "AI OCR Biên Lai"}
                </span>
              )}
            </div>
            <textarea
              id="ai-cashbook-text"
              rows={5}
              value={extractedText}
              onChange={(event) => setExtractedText(event.target.value)}
              placeholder={`Tải ảnh biên lai ở bên trái, hoặc nhập nhanh văn bản như:\nChi: mua bánh tráng 35k, mua đá 20k\nThu: bán ve chai 50k`}
              className="mt-1.5 w-full flex-1 rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-800 outline-none transition focus:border-amber-500 focus:ring-3 focus:ring-amber-500/10 dark:border-white/10 dark:bg-gray-900 dark:text-white/90"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                Tự động nhận diện số tiền, nội dung chuyển khoản, thời gian &amp;
                người nhận
              </span>
              <div className="flex items-center gap-2">
                {(rows.length > 0 || extractedText || lastFiles.length > 0) && (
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
                  disabled={isAnalyzing || !extractedText.trim()}
                  className="rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  🔍 Phân tích văn bản
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* OCR Progress Bar */}
        {isAnalyzing && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-200">
              <span>{ocrStatus || "AI đang phân tích biên lai..."}</span>
              <span>{ocrProgress}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-950">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-300"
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

        {/* Extracted Cashbook Entries Table */}
        {rows.length > 0 && (
          <div className="space-y-3 rounded-2xl border border-gray-200 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-white/[0.02]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                  Khoản thu chi AI đề xuất ({enabledRows.length}/{rows.length})
                </h3>
                {totalExpensePreview > 0 && (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                    ↘ Tổng chi: {formatMoneyPreview(String(totalExpensePreview))}
                  </span>
                )}
                {totalIncomePreview > 0 && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    ↗ Tổng thu: {formatMoneyPreview(String(totalIncomePreview))}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={addEmptyRow}
                className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                + Thêm dòng
              </button>
            </div>

            <div className="max-w-full overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
              <table className="min-w-[860px] w-full text-left text-xs">
                <thead className="border-b border-gray-100 bg-gray-50 text-[11px] font-semibold uppercase text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
                  <tr>
                    <th className="w-10 px-2.5 py-2.5 text-center">Chọn</th>
                    <th className="w-28 px-2 py-2.5">Loại khoản</th>
                    <th className="w-36 px-2 py-2.5">Danh mục</th>
                    <th className="w-36 px-2 py-2.5">Số tiền (VNĐ)</th>
                    <th className="px-2 py-2.5">Nội dung thu chi</th>
                    <th className="w-44 px-2 py-2.5">Thời điểm</th>
                    <th className="w-48 px-2 py-2.5">Ghi chú / Ngân hàng</th>
                    <th className="w-9 px-2 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {rows.map((row) => (
                    <tr
                      key={row.rowId}
                      className={
                        row.enabled
                          ? "hover:bg-gray-50/60 dark:hover:bg-white/[0.02]"
                          : "opacity-45"
                      }
                    >
                      <td className="px-2.5 py-2.5 text-center align-top">
                        <input
                          type="checkbox"
                          checked={row.enabled}
                          onChange={(e) =>
                            updateRow(row.rowId, { enabled: e.target.checked })
                          }
                          className="mt-2 h-4 w-4 rounded border-gray-300 text-amber-500 focus:ring-amber-500"
                        />
                      </td>
                      <td className="px-2 py-2.5 align-top">
                        <select
                          value={row.type}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              type: e.target.value as CashbookType,
                            })
                          }
                          className={`h-9 w-full rounded-lg border px-2 text-xs font-semibold outline-none ${
                            row.type === "INCOME"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                          }`}
                        >
                          <option value="EXPENSE">↘ Khoản chi</option>
                          <option value="INCOME">↗ Khoản thu</option>
                        </select>
                      </td>
                      <td className="px-2 py-2.5 align-top">
                        <select
                          value={row.category}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              category: e.target.value as CashbookCategory,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-xs text-gray-800 outline-none focus:border-amber-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                        >
                          {row.type === "EXPENSE" && (
                            <option value="MISC_PURCHASE">
                              Mua đồ lặt vặt
                            </option>
                          )}
                          {row.type === "INCOME" && (
                            <option value="SCRAP_SALE">Bán ve chai</option>
                          )}
                          <option value="OTHER">Khác</option>
                        </select>
                      </td>
                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          value={row.amount}
                          onChange={(e) =>
                            updateRow(row.rowId, { amount: e.target.value })
                          }
                          placeholder="35000"
                          className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-right text-xs font-bold text-gray-800 outline-none focus:border-amber-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                        />
                        {formatMoneyPreview(row.amount) && (
                          <span className="mt-0.5 block text-right text-[10px] text-gray-400">
                            {formatMoneyPreview(row.amount)}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              description: e.target.value,
                            })
                          }
                          placeholder="Ví dụ: mua bánh tráng"
                          className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-800 outline-none focus:border-amber-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                        />
                      </td>
                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="datetime-local"
                          value={row.occurredAtLocal}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              occurredAtLocal: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-xs text-gray-800 outline-none focus:border-amber-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                        />
                      </td>
                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            updateRow(row.rowId, { note: e.target.value })
                          }
                          placeholder="Người nhận / Ngân hàng..."
                          className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-600 outline-none focus:border-amber-500 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300"
                        />
                      </td>
                      <td className="px-2 py-2.5 text-center align-top">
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
                  ))}
                </tbody>
              </table>
            </div>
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
            onClick={() => void handleConfirmSave()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-amber-500 px-5 text-xs font-bold text-white shadow-sm transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting
              ? "Đang lưu vào sổ thu chi..."
              : `✓ Xác nhận thêm vào sổ (${enabledRows.length} khoản)`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
