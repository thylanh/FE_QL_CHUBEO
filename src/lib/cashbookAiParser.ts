import type { CashbookCategory, CashbookType } from "@/type/interface";

export interface AiParsedCashbookRow {
  type: CashbookType;
  category: CashbookCategory;
  amount: number;
  description: string;
  occurredAt: string | null;
  note: string;
  confidence: "high" | "medium";
}

export interface AiParseCashbookResult {
  engine: "gemini" | "ocr-parser";
  rawText: string;
  cleanText: string;
  items: AiParsedCashbookRow[];
}

function removeDiacritics(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

const BANK_TYPO_FIXES: Array<[RegExp, string]> = [
  [/vietcombonk/gi, "Vietcombank"],
  [/techcombonk/gi, "Techcombank"],
  [/vietinbonk/gi, "VietinBank"],
  [/agribonk/gi, "Agribank"],
  [/sacombonk/gi, "Sacombank"],
  [/mbb[ơo]o?nk/gi, "MBBank"],
  [/tpbonk/gi, "TPBank"],
  [/vpbonk/gi, "VPBank"],
  [/hdbonk/gi, "HDBank"],
  [/lpbonk/gi, "LPBank"],
  [/seabonk/gi, "SeABank"],
  [/eximbonk/gi, "Eximbank"],
];

const BANK_PATTERN =
  /\b(Vietcombank|VCB|MBBank|Techcombank|TCB|BIDV|VietinBank|CTG|ACB|TPBank|VPBank|Agribank|Sacombank|STB|VIB|MSB|OCB|SHB|HDBank|LPBank|LienVietPostBank|SeABank|Eximbank|NamABank|BacABank|PVcomBank|VietBank|VietABank|KienlongBank|ABBANK|BaoVietBank|TIMO|CAKE|Ubank|MoMo|ZaloPay|Viettel\s*Money|VNPay|ShopeePay|Napas)\b/i;

function normalizeBankTypos(text: string): string {
  let out = text;
  for (const [pattern, replacement] of BANK_TYPO_FIXES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function inferCashbookCategory(
  type: CashbookType,
  description: string
): CashbookCategory {
  const plain = removeDiacritics(description);
  if (type === "INCOME") {
    if (
      /\b(ve chai|phe lieu|carton|bia cung|vo lon|chai nhua|dau thua|ban vo|ban thung)\b/.test(
        plain
      )
    ) {
      return "SCRAP_SALE";
    }
    return "OTHER";
  }

  if (
    /\b(mat bang|thue nha|tien nha|tien dien|tien nuoc|internet|wifi|luong|tam ung|thuong|thue|phat)\b/.test(
      plain
    )
  ) {
    return "OTHER";
  }
  return "MISC_PURCHASE";
}

function parseFlexibleAmount(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  const kMatch = trimmed.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(?:k|nghin|ngan)$/);
  if (kMatch) {
    const val = Number(kMatch[1].replace(",", "."));
    return Number.isFinite(val) && Math.abs(val) > 0
      ? Math.round(Math.abs(val) * 1000)
      : null;
  }

  const trMatch = trimmed.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(?:tr|trieu)$/);
  if (trMatch) {
    const val = Number(trMatch[1].replace(",", "."));
    return Number.isFinite(val) && Math.abs(val) > 0
      ? Math.round(Math.abs(val) * 1_000_000)
      : null;
  }

  const digits = trimmed.replace(/^[+-]\s*/, "").replace(/[.,]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  const num = Number(digits);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function buildIsoDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number
): string | null {
  if (
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const candidate = new Date(
    `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}+07:00`
  );
  if (Number.isNaN(candidate.getTime())) return null;
  return candidate.toISOString();
}

function extractDateTimeIso(text: string): {
  iso: string | null;
  matchedLine: string | null;
} {
  const lines = text.split("\n");
  for (const line of lines) {
    const timeFirst = line.match(
      /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*[-–—,·|]?\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/
    );
    if (timeFirst) {
      const [, hh, mm, ss, dd, mo, yyyy] = timeFirst;
      const iso = buildIsoDateTime(
        Number(yyyy),
        Number(mo),
        Number(dd),
        Number(hh),
        Number(mm),
        Number(ss ?? 0)
      );
      if (iso) return { iso, matchedLine: line.trim() };
    }

    const dateFirst = line.match(
      /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*[-–—,·|]?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\b/
    );
    if (dateFirst) {
      const [, dd, mo, yyyy, hh, mm, ss] = dateFirst;
      const iso = buildIsoDateTime(
        Number(yyyy),
        Number(mo),
        Number(dd),
        Number(hh),
        Number(mm),
        Number(ss ?? 0)
      );
      if (iso) return { iso, matchedLine: line.trim() };
    }
  }

  for (const line of lines) {
    const dateOnly = line.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
    if (dateOnly) {
      const [, dd, mo, yyyy] = dateOnly;
      const iso = buildIsoDateTime(
        Number(yyyy),
        Number(mo),
        Number(dd),
        12,
        0,
        0
      );
      if (iso) return { iso, matchedLine: line.trim() };
    }
  }

  return { iso: null, matchedLine: null };
}

function isBankReceiptText(normalizedText: string): boolean {
  const plain = removeDiacritics(normalizedText);
  if (
    /\b(chuyen tien thanh cong|chuyen khoan thanh cong|giao dich thanh cong|thanh toan thanh cong|nhan tien thanh cong|ket qua giao dich|bien lai chuyen tien)\b/.test(
      plain
    )
  ) {
    return true;
  }
  const hasCurrency = /\b\d{1,3}(?:[.,]\d{3})+\s*(?:vnd|vnđ|đ|d)\b/i.test(
    normalizedText
  );
  const hasBank = BANK_PATTERN.test(normalizedText);
  return hasCurrency && hasBank;
}

function isFooterStopLine(plainLine: string): boolean {
  return (
    plainLine.includes("cam on ban da su dung dich vu") ||
    plainLine.includes("thuc hien giao dich") ||
    plainLine.includes("chia se") ||
    plainLine.includes("chias") ||
    plainLine.includes("luu anh") ||
    plainLine.includes("luu mau") ||
    plainLine === "trang chu" ||
    plainLine === "dong" ||
    plainLine === "hoan thanh"
  );
}

function isHeaderOrNoiseReceiptLine(
  rawLine: string,
  plainLine: string,
  index: number
): boolean {
  if (!plainLine) return true;

  if (index <= 1 && /^\d{1,2}:?\d{2}\b/.test(rawLine) && rawLine.length > 8) {
    if (/[%@©^]|vo\s*lte|4g|5g|wifi/i.test(rawLine)) return true;
  }

  if (
    /^(chuyen tien thanh cong|chuyen khoan thanh cong|giao dich thanh cong|thanh toan thanh cong|nhan tien thanh cong|chi tiet giao dich|ket qua giao dich)$/.test(
      plainLine
    )
  ) {
    return true;
  }

  if (/^x[-\s]?mb$/i.test(plainLine) || plainLine === "mb") return true;

  const alnumMatches = plainLine.match(/[a-z0-9]/g) ?? [];
  if (alnumMatches.length <= 2) return true;

  const symbolCount = rawLine.replace(/[\p{L}\p{N}\s(),./:-]/gu, "").length;
  if (symbolCount >= 3 && symbolCount >= alnumMatches.length * 0.4) return true;

  const words = plainLine.split(/\s+/).filter(Boolean);
  if (
    words.length >= 2 &&
    words.every((w) => w.length <= 2) &&
    !/^\d+$/.test(plainLine)
  ) {
    return true;
  }

  return false;
}

function parseSingleBankReceipt(normalizedText: string): AiParseCashbookResult {
  const rawLines = normalizedText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const fullPlain = removeDiacritics(normalizedText);

  let type: CashbookType = "EXPENSE";
  if (
    /\b(nhan tien thanh cong|ban vua nhan duoc|tien vao|cong tien)\b/.test(
      fullPlain
    )
  ) {
    type = "INCOME";
  }

  let amount = 0;
  let amountLineIndex = -1;
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const linePlain = removeDiacritics(line);
    if (/\b(phi giao dich|phi chuyen|mien phi)\b/.test(linePlain)) continue;

    const currencyMatches = [
      ...line.matchAll(
        /(?:^|[^\d.,])([+-]?\s*(?:\d{1,3}(?:[.,]\d{3})+|\d{4,}))\s*(?:VND|VNĐ|₫|đ)\b/gi
      ),
    ];
    if (currencyMatches.length > 0) {
      const candidateRaw = currencyMatches[0][1].trim();
      if (candidateRaw.startsWith("+")) type = "INCOME";
      if (candidateRaw.startsWith("-")) type = "EXPENSE";
      const parsed = parseFlexibleAmount(candidateRaw);
      if (parsed && parsed > 0) {
        amount = parsed;
        amountLineIndex = i;
        break;
      }
    }
  }

  if (amount <= 0) {
    for (let i = 0; i < rawLines.length; i += 1) {
      const linePlain = removeDiacritics(rawLines[i]);
      const match = linePlain.match(
        /so tien\s*[:\-]?\s*([+-]?\d{1,3}(?:[.,]\d{3})+|[+-]?\d{4,})/
      );
      if (match) {
        const parsed = parseFlexibleAmount(match[1]);
        if (parsed && parsed > 0) {
          amount = parsed;
          amountLineIndex = i;
          break;
        }
      }
    }
  }

  const { iso: occurredAt, matchedLine: dateLine } =
    extractDateTimeIso(normalizedText);

  let recipient = "";
  let bankName = "";
  let accountNumber = "";
  let transactionCode = "";
  let explicitDescription = "";
  const candidateContentLines: Array<{
    text: string;
    afterAccountOrBank: boolean;
  }> = [];

  let seenBankOrAccount = false;
  let pendingLabel: "description" | "recipient" | "bank" | "account" | null =
    null;

  for (let i = 0; i < rawLines.length; i += 1) {
    if (i === amountLineIndex) continue;
    const line = rawLines[i];
    if (dateLine && line === dateLine) continue;

    const plain = removeDiacritics(line);
    if (isFooterStopLine(plain)) break;
    if (isHeaderOrNoiseReceiptLine(line, plain, i)) continue;

    if (pendingLabel) {
      const cleanedVal = line
        .replace(/^[~•·\-:>\s]+|[~•·\-:\s]+$/g, "")
        .trim();
      if (cleanedVal) {
        if (pendingLabel === "description" && !explicitDescription)
          explicitDescription = cleanedVal;
        else if (pendingLabel === "recipient" && !recipient)
          recipient = cleanedVal;
        else if (pendingLabel === "bank" && !bankName) bankName = cleanedVal;
        else if (pendingLabel === "account" && !accountNumber)
          accountNumber = cleanedVal;
      }
      pendingLabel = null;
      continue;
    }

    const descLabel = plain.match(
      /^(?:noi dung(?:\s*chuyen(?:\s*tien|\s*khoan)?)?|loi nhan|dien giai|mo ta)\s*[:\-]?\s*(.*)$/
    );
    if (descLabel) {
      const colonPos = line.search(/[:\-]/);
      const val =
        colonPos >= 0
          ? line.slice(colonPos + 1).trim()
          : line.slice(line.length - descLabel[1].length).trim();
      if (val) explicitDescription = val;
      else pendingLabel = "description";
      continue;
    }

    const recvLabel = plain.match(
      /^(?:nguoi nhan|ten nguoi nhan|nguoi thu huong|tai khoan huong|den)\s*[:\-]?\s*(.*)$/
    );
    if (recvLabel) {
      const colonPos = line.search(/[:\-]/);
      const val =
        colonPos >= 0
          ? line.slice(colonPos + 1).trim()
          : line.slice(line.length - recvLabel[1].length).trim();
      if (val) recipient = val;
      else pendingLabel = "recipient";
      continue;
    }

    const bankLabel = plain.match(
      /^(?:ngan hang(?:\s*nhan|\s*thu huong)?)\s*[:\-]?\s*(.*)$/
    );
    if (bankLabel) {
      const colonPos = line.search(/[:\-]/);
      const val =
        colonPos >= 0
          ? line.slice(colonPos + 1).trim()
          : line.slice(line.length - bankLabel[1].length).trim();
      if (val) {
        bankName = val;
        seenBankOrAccount = true;
      } else {
        pendingLabel = "bank";
      }
      continue;
    }

    const accLabel = plain.match(
      /^(?:so tai khoan|tai khoan(?:\s*nhan)?|stk)\s*[:\-]?\s*(.*)$/
    );
    if (accLabel) {
      const digitsMatch = line.match(/(\d[\d\s]{5,20}\d)/);
      if (digitsMatch) {
        accountNumber = digitsMatch[1].replace(/\s+/g, "");
        seenBankOrAccount = true;
      } else {
        pendingLabel = "account";
      }
      continue;
    }

    const txCodeLabel = plain.match(
      /^(?:ma giao dich|so tham chieu|ma gd|so gd|ma thanh toan)\s*[:\-]?\s*([a-z0-9\-]+)$/
    );
    if (txCodeLabel) {
      const parts = line.split(/[:\-]/);
      transactionCode = (parts[1] ?? txCodeLabel[1]).trim();
      continue;
    }

    if (
      /^(?:hinh thuc|loai giao dich|phi giao dich|nguon tien|tai khoan nguon|thoi gian)\b/.test(
        plain
      )
    ) {
      continue;
    }

    const bankMatch = line.match(BANK_PATTERN);
    if (bankMatch && !bankName) {
      const startIdx = bankMatch.index ?? 0;
      bankName = line
        .slice(startIdx)
        .replace(/[~•·:\s]+$/g, "")
        .trim();
      seenBankOrAccount = true;
      continue;
    }

    const cleanCandidate = line
      .replace(/^[~•·\-:>°\s]+|[~•·\-:°\s]+$/g, "")
      .trim();
    if (!cleanCandidate) continue;

    if (
      /^\d{6,20}$/.test(cleanCandidate.replace(/\s+/g, "")) &&
      !accountNumber
    ) {
      accountNumber = cleanCandidate.replace(/\s+/g, "");
      seenBankOrAccount = true;
      continue;
    }

    if (
      !recipient &&
      !seenBankOrAccount &&
      /^[A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]+(?:\s+[A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]+){1,5}$/.test(
        cleanCandidate
      )
    ) {
      recipient = cleanCandidate;
      continue;
    }

    candidateContentLines.push({
      text: cleanCandidate,
      afterAccountOrBank: seenBankOrAccount,
    });
  }

  let description = explicitDescription;
  if (!description) {
    const afterCardLine = candidateContentLines.find(
      (c) => c.afterAccountOrBank
    );
    description =
      afterCardLine?.text ||
      candidateContentLines[candidateContentLines.length - 1]?.text ||
      (recipient
        ? `${type === "EXPENSE" ? "Chuyển khoản" : "Nhận tiền"}: ${recipient}`
        : type === "EXPENSE"
          ? "Chi chuyển khoản"
          : "Thu chuyển khoản");
  }

  description = description.replace(/\s+/g, " ").trim();

  const noteParts = [
    recipient ? `Người nhận: ${recipient}` : "",
    bankName,
    accountNumber ? `STK ${accountNumber}` : "",
    transactionCode ? `Mã GD ${transactionCode}` : "",
  ].filter(Boolean);
  const note = noteParts.join(" · ");

  const category = inferCashbookCategory(type, description);

  const cleanLines = [
    `${type === "EXPENSE" ? "Khoản chi" : "Khoản thu"}: ${amount.toLocaleString("vi-VN")} VND`,
    `Nội dung: ${description}`,
    ...(note ? [`Thông tin CK: ${note}`] : []),
    ...(dateLine ? [`Thời gian: ${dateLine}`] : []),
  ];

  const items: AiParsedCashbookRow[] =
    amount > 0
      ? [
          {
            type,
            category,
            amount,
            description,
            occurredAt,
            note,
            confidence:
              explicitDescription || seenBankOrAccount ? "high" : "medium",
          },
        ]
      : [];

  return {
    engine: "ocr-parser",
    rawText: normalizedText,
    cleanText: cleanLines.join("\n"),
    items,
  };
}

function parseMultiLineCashbookNotes(
  normalizedText: string
): AiParseCashbookResult {
  const lines = normalizedText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const { iso: defaultOccurredAt } = extractDateTimeIso(normalizedText);
  let activeType: CashbookType = "EXPENSE";
  const items: AiParsedCashbookRow[] = [];
  const cleanLines: string[] = [];

  for (const line of lines) {
    const plain = removeDiacritics(line);
    if (/^(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{1,2}:\d{2})$/.test(plain)) {
      continue;
    }

    let workingText = line.replace(/^[-•*+]\s*/, "").trim();
    const headerMatch = removeDiacritics(workingText).match(
      /^(khoan\s*chi|chi\s*phi|chi|mua|tra|khoan\s*thu|thu)\s*[:\-–—]\s*(.*)$/
    );
    if (headerMatch) {
      const kw = headerMatch[1];
      activeType = kw.includes("thu") ? "INCOME" : "EXPENSE";
      const colonIdx = workingText.search(/[:\-–—]/);
      workingText = colonIdx >= 0 ? workingText.slice(colonIdx + 1).trim() : "";
      if (kw === "mua" && workingText) {
        workingText = `Mua ${workingText}`;
      }
    }

    if (!workingText) continue;

    const clauses = workingText
      .split(/[;]+|,\s*(?=[^\d])/)
      .map((c) => c.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      const clausePlain = removeDiacritics(clause);
      let rowType = activeType;
      if (/^(thu|ban\s+ve\s+chai|ban\s+phe\s+lieu|nhan)\b/.test(clausePlain)) {
        rowType = "INCOME";
      } else if (/^(chi|mua|tra|thanh\s+toan)\b/.test(clausePlain)) {
        rowType = "EXPENSE";
      }

      const trailingAmt = clause.match(
        /^(.+?)\s*[:=\-]?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?\s*(?:k|K|tr|nghìn|ngàn|triệu)|\d{4,})\s*(?:VND|VNĐ|₫|đ|d)?$/
      );
      const leadingAmt = !trailingAmt
        ? clause.match(
            /^(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?\s*(?:k|K|tr)|\d{4,})\s*(?:VND|VNĐ|₫|đ|d)?\s*[:=\-]?\s+(.+)$/
          )
        : null;

      const rawDesc = trailingAmt
        ? trailingAmt[1].trim()
        : leadingAmt
          ? leadingAmt[2].trim()
          : "";
      const rawMoney = trailingAmt
        ? trailingAmt[2].trim()
        : leadingAmt
          ? leadingAmt[1].trim()
          : "";

      const parsedAmount = parseFlexibleAmount(rawMoney);
      if (rawDesc && parsedAmount && parsedAmount > 0) {
        const category = inferCashbookCategory(rowType, rawDesc);
        items.push({
          type: rowType,
          category,
          amount: parsedAmount,
          description: rawDesc,
          occurredAt: defaultOccurredAt,
          note: "",
          confidence: "medium",
        });
        cleanLines.push(
          `${rowType === "EXPENSE" ? "Chi" : "Thu"}: ${rawDesc} — ${parsedAmount.toLocaleString("vi-VN")}đ`
        );
      }
    }
  }

  return {
    engine: "ocr-parser",
    rawText: normalizedText,
    cleanText:
      cleanLines.length > 0 ? cleanLines.join("\n") : normalizedText.trim(),
    items,
  };
}

export function parseCashbookText(rawText: string): AiParseCashbookResult {
  const normalized = normalizeBankTypos(rawText);
  if (isBankReceiptText(normalized)) {
    const bankParsed = parseSingleBankReceipt(normalized);
    if (bankParsed.items.length > 0) return bankParsed;
  }
  return parseMultiLineCashbookNotes(normalized);
}

export async function runCashbookOcrOnImage(
  image: File | Blob,
  onProgress?: (progressPercent: number, statusText: string) => void
): Promise<string> {
  const Tesseract = await import("tesseract.js");
  // "vie+eng" accurately reads both Vietnamese titles ("Chuyển tiền thành công") and unaccented bank transfer notes ("mua banh trang", "MAI VAN BO")
  const result = await Tesseract.recognize(image, "vie+eng", {
    logger: (message) => {
      if (!onProgress) return;
      if (message.status === "recognizing text") {
        onProgress(
          Math.round((message.progress || 0) * 100),
          "Đang phân tích biên lai / nội dung thu chi..."
        );
      } else if (message.status?.includes("loading")) {
        onProgress(15, "Đang khởi tạo mô hình AI đọc biên lai...");
      }
    },
  });
  return result.data.text || "";
}
