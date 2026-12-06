import https from "node:https";
import type { IncomingHttpHeaders } from "node:http";
import type PocketBase from "pocketbase";
import { createAuditLog } from "@/lib/audit-log";

export type BrsItem = {
  symbol?: string;
  name?: string;
  name_en?: string;
  price?: number | string;
  change_value?: number | string;
  change_percent?: number | string;
  unit?: string;
  sign?: string;
  date?: string;
  time?: string;
  time_unix?: number | string;
  [key: string]: unknown;
};

type BrsResponse = {
  successful?: boolean;
  code_http?: number;
  message_error?: string;
  gold?: BrsItem[];
  [key: string]: unknown;
};

export type GoldSyncResult = {
  action: "created" | "updated" | "skipped";
  symbol: string;
  id?: string;
  price?: number;
  change?: number;
  error?: string;
};

const BRS_API_URL = "https://api.brsapi.ir/Market/Gold_Currency.php";
const BRS_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const GOLD_SYMBOLS = new Set([
  "IR_GOLD_18K",
  "IR_GOLD_24K",
  "IR_GOLD_MELTED",
  "XAUUSD",
  "IR_COIN_EMAMI",
  "IR_COIN_BAHAR",
  "IR_COIN_HALF",
  "IR_COIN_QUARTER",
  "IR_COIN_1G",
]);

function toNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const normalized = value
      .replace(/,/g, "")
      .replace(/٬/g, "")
      .replace(/٫/g, ".")
      .trim();
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function escapePocketBaseFilterValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function httpsGetText(
  urlString: string,
  timeoutMs: number
): Promise<{
  statusCode: number;
  headers: IncomingHttpHeaders;
  body: string;
}> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const req = https.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port ? Number(url.port) : 443,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        family: 4,
        timeout: timeoutMs,
        headers: {
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
          "User-Agent": BRS_USER_AGENT,
          Connection: "close",
        },
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          body += chunk;
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            headers: res.headers,
            body,
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`درخواست BRS بعد از ${timeoutMs}ms متوقف شد.`));
    });
    req.on("error", reject);
    req.end();
  });
}

export async function fetchFromBrsApi(): Promise<BrsItem[]> {
  const apiKey = (process.env.BRS_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("BRS_API_KEY در فایل .env.local تنظیم نشده است.");
  }

  const apiUrl = new URL(BRS_API_URL);
  apiUrl.searchParams.set("key", apiKey);

  const apiResult = await httpsGetText(apiUrl.toString(), 15000);

  if (apiResult.statusCode !== 200) {
    let message = `BRS API با وضعیت ${apiResult.statusCode} پاسخ داد.`;
    try {
      const errorData = JSON.parse(apiResult.body) as BrsResponse;
      if (errorData.message_error) {
        message += ` ${errorData.message_error}`;
      }
    } catch {
      // Ignore parse error on non-JSON response
    }
    throw new Error(message);
  }

  let data: BrsResponse;
  try {
    data = JSON.parse(apiResult.body) as BrsResponse;
  } catch {
    throw new Error("پاسخ BRS API معتبر نیست و JSON قابل خواندن نیست.");
  }

  if (data.successful === false) {
    throw new Error(data.message_error || "BRS API درخواست را ناموفق اعلام کرد.");
  }

  const goldItems = Array.isArray(data.gold)
    ? data.gold.filter((item) => GOLD_SYMBOLS.has(String(item.symbol || "").trim()))
    : [];

  if (goldItems.length === 0) {
    throw new Error("در پاسخ BRS هیچ نرخ معتبر طلا پیدا نشد.");
  }

  return goldItems;
}

export async function syncGoldRatesWithPb(
  pb: PocketBase
): Promise<GoldSyncResult[]> {
  const items = await fetchFromBrsApi();
  const results: GoldSyncResult[] = [];

  for (const item of items) {
    const symbol = String(item.symbol || "").trim();
    if (!symbol) {
      results.push({ action: "skipped", symbol: "", error: "نماد نرخ خالی است." });
      continue;
    }

    const price = toNumber(item.price);
    if (price <= 0) {
      results.push({
        action: "skipped",
        symbol,
        error: "قیمت معتبر برای این نرخ دریافت نشد.",
      });
      continue;
    }

    const marketDate = String(item.date || new Date().toLocaleDateString("fa-IR"));
    const marketTime = String(item.time || new Date().toLocaleTimeString("fa-IR"));
    const timeUnix = toNumber(item.time_unix) || Math.floor(Date.now() / 1000);
    const changeValue = toNumber(item.change_value);
    const changePercent = toNumber(item.change_percent);
    let sign = String(item.sign || "").trim();
    if (!sign) {
      sign = changePercent > 0 ? "+" : changePercent < 0 ? "-" : "";
    }

    const recordData = {
      symbol,
      name: String(item.name || item.name_en || symbol),
      price,
      change_value: changeValue,
      change_percent: changePercent,
      unit: String(item.unit || "تومان"),
      sign,
      source: "brsapi",
      market_date: marketDate,
      market_time: marketTime,
      time_unix: timeUnix,
    };

    let existingRecord: { id: string } | null = null;
    try {
      const safeSymbol = escapePocketBaseFilterValue(symbol);
      existingRecord = await pb
        .collection("gold_rates")
        .getFirstListItem(`symbol="${safeSymbol}"`, { requestKey: null });
    } catch (error: unknown) {
      const pocketBaseError = error as { status?: number };
      if (pocketBaseError.status !== 404) {
        throw error;
      }
    }

    if (existingRecord) {
      const updated = await pb
        .collection("gold_rates")
        .update(existingRecord.id, recordData, { requestKey: null });
      results.push({
        action: "updated",
        symbol,
        id: updated.id,
        price,
        change: changePercent,
      });
    } else {
      const created = await pb
        .collection("gold_rates")
        .create(recordData, { requestKey: null });
      results.push({
        action: "created",
        symbol,
        id: created.id,
        price,
        change: changePercent,
      });
    }
  }

  const updatedCount = results.filter(
    (r) => r.action === "updated" || r.action === "created"
  ).length;

  if (updatedCount > 0) {
    void createAuditLog({
      category: "price",
      title: "همگام‌سازی خودکار نرخ‌های طلا و مسکوکات",
      description: `بروزرسانی موفق ${updatedCount} نرخ طلا از مرجع BRS API در سیستم ثبت شد.`,
      operator: "سرویس همگام‌ساز خودکار",
      level: "info",
      targetType: "gold_rates",
      metadata: { source: "brsapi", updatedCount, totalProcessed: results.length },
    });
  }

  return results;
}
