import type { IncomingHttpHeaders } from "node:http";
import http from "node:http";
import https from "node:https";
import type PocketBase from "pocketbase";
import { createAuditLog } from "@/lib/audit-log";
import { escapePbFilterValue } from "@/lib/sms-auth-store";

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

export type GoldApiProviderType =
  "brsapi" | "tgju" | "navasan" | "generic_json";
export type GoldApiAuthType =
  "none" | "env_brs" | "query" | "bearer" | "header";

export interface GoldApiResponseMapping {
  dataPath?: string;
  unitScale?: number;
  symbols?: Partial<Record<string, string>>;
}

export interface GoldApiSourceConfig {
  id?: string;
  name: string;
  slug?: string;
  providerType: GoldApiProviderType;
  url: string;
  method?: "GET" | "POST";
  authType?: GoldApiAuthType;
  authParamName?: string;
  apiKey?: string;
  headersJson?: Record<string, string> | null;
  responseMapping?: GoldApiResponseMapping | null;
  isActive?: boolean;
  isEnabled?: boolean;
  isBuiltin?: boolean;
  priority?: number;
  lastTestedAt?: string;
  lastStatus?: "ok" | "error" | "untested";
  lastSample18k?: number;
  lastError?: string;
  notes?: string;
}

export interface GoldApiSourcePublic {
  id: string;
  name: string;
  slug: string;
  providerType: GoldApiProviderType;
  url: string;
  method: "GET" | "POST";
  authType: GoldApiAuthType;
  authParamName: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  headersJson: Record<string, string>;
  responseMapping: GoldApiResponseMapping;
  isActive: boolean;
  isEnabled: boolean;
  isBuiltin: boolean;
  priority: number;
  lastTestedAt: string;
  lastStatus: "ok" | "error" | "untested";
  lastSample18k: number;
  lastError: string;
  notes: string;
  updated?: string;
  created?: string;
}

export interface GoldRatePreviewItem {
  symbol: string;
  name: string;
  price: number;
  change_value: number;
  change_percent: number;
  unit: string;
  sign: string;
  market_date: string;
  market_time: string;
  time_unix: number;
}

export interface GoldApiTestResult {
  items: GoldRatePreviewItem[];
  rawKeys: Array<{ key: string; sample: string }>;
  latencyMs: number;
  statusCode: number;
  gold18kPrice: number;
}

export const GOLD_API_SOURCES_COLLECTION = "gold_api_sources";

const BRS_API_URL = "https://api.brsapi.ir/Market/Gold_Currency.php";
const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

export const SYMBOL_LABELS: Record<string, { name: string; unit: string }> = {
  IR_GOLD_18K: { name: "طلای ۱۸ عیار", unit: "تومان" },
  IR_GOLD_24K: { name: "طلای ۲۴ عیار", unit: "تومان" },
  IR_GOLD_MELTED: { name: "طلای آب‌شده نقدی", unit: "تومان" },
  IR_SILVER_925: { name: "نقره ۹۲۵ استرلینگ", unit: "تومان" },
  XAUUSD: { name: "انس جهانی طلا", unit: "دلار" },
};

const GOLD_SYMBOLS = new Set(Object.keys(SYMBOL_LABELS));

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

function toNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const normalized = normalizeDigits(value)
      .replace(/,/g, "")
      .replace(/٬/g, "")
      .replace(/٫/g, ".")
      .replace(/[^\d.-]/g, "")
      .trim();
    if (!normalized || normalized === "-" || normalized === ".") return 0;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function maskApiKey(secret: string | undefined | null): string {
  const clean = String(secret || "").trim();
  if (!clean) return "";
  if (clean.length <= 6) return "••••••";
  return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
}

export function validateExternalApiUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    throw new Error(
      "آدرس API معتبر نیست (باید با https:// یا http:// شروع شود).",
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("فقط پروتکل‌های http و https برای آدرس API مجاز هستند.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80:")
  ) {
    throw new Error(
      "استفاده از آدرس‌های داخلی یا شبکه لوکال برای API خارجی مجاز نیست.",
    );
  }

  return parsed;
}

function requestUrlText(
  urlString: string,
  options: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<{
  statusCode: number;
  headers: IncomingHttpHeaders;
  body: string;
}> {
  const url = validateExternalApiUrl(urlString);
  const timeoutMs = options.timeoutMs ?? 15000;
  const method = options.method === "POST" ? "POST" : "GET";
  const transport = url.protocol === "http:" ? http : https;

  return new Promise((resolve, reject) => {
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port ? Number(url.port) : url.protocol === "http:" ? 80 : 443,
        path: `${url.pathname}${url.search}`,
        method,
        family: 4,
        timeout: timeoutMs,
        headers: {
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
          "User-Agent": DEFAULT_USER_AGENT,
          Connection: "close",
          ...(options.headers || {}),
        },
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        if (
          statusCode >= 300 &&
          statusCode < 400 &&
          typeof res.headers.location === "string"
        ) {
          res.resume();
          try {
            const redirectUrl = new URL(res.headers.location, url).toString();
            requestUrlText(redirectUrl, options).then(resolve).catch(reject);
          } catch (err) {
            reject(err);
          }
          return;
        }

        let body = "";
        let totalBytes = 0;
        const maxBytes = 8 * 1024 * 1024; // 8MB max JSON payload guard
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          totalBytes += Buffer.byteLength(chunk, "utf8");
          if (totalBytes > maxBytes) {
            req.destroy(
              new Error(
                "حجم پاسخ دریافتی از API بیش از حد مجاز (۸ مگابایت) است.",
              ),
            );
            return;
          }
          body += chunk;
        });
        res.on("end", () => {
          resolve({
            statusCode,
            headers: res.headers,
            body,
          });
        });
      },
    );

    req.on("timeout", () => {
      req.destroy(
        new Error(
          `پاسخگویی API بیش از ${Math.round(timeoutMs / 1000)} ثانیه طول کشید.`,
        ),
      );
    });
    req.on("error", reject);
    req.end();
  });
}

function normalizePriceScale(
  symbol: string,
  rawVal: number,
  unitScale: number,
): number {
  if (!Number.isFinite(rawVal) || rawVal <= 0) return 0;
  if (symbol === "XAUUSD") {
    return Number(rawVal.toFixed(2));
  }
  const scaled =
    rawVal * (Number.isFinite(unitScale) && unitScale > 0 ? unitScale : 1);
  return Math.round(scaled);
}

function getValueByPath(root: unknown, dotPath: string): unknown {
  if (!dotPath || !root || typeof root !== "object") return undefined;
  const parts = dotPath
    .split(".")
    .map((p) => p.trim())
    .filter(Boolean);
  let cur: unknown = root;
  for (const part of parts) {
    if (cur === null || typeof cur !== "object") return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(part);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length)
        return undefined;
      cur = cur[idx];
    } else {
      cur = (cur as Record<string, unknown>)[part];
    }
  }
  return cur;
}

function collectSampleKeys(
  obj: unknown,
  prefix = "",
  out: Array<{ key: string; sample: string }> = [],
  depth = 0,
): Array<{ key: string; sample: string }> {
  if (out.length >= 40 || obj === null || obj === undefined || depth > 3)
    return out;

  if (Array.isArray(obj)) {
    if (obj.length > 0 && typeof obj[0] === "object" && obj[0] !== null) {
      collectSampleKeys(obj[0], prefix ? `${prefix}.0` : "0", out, depth + 1);
    } else if (obj.length > 0) {
      out.push({ key: prefix || "root", sample: String(obj[0]).slice(0, 60) });
    }
    return out;
  }

  if (typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (out.length >= 40) break;
      const nextKey = prefix ? `${prefix}.${k}` : k;
      if (v !== null && typeof v === "object") {
        // Summary hint for TGJU/Navasan-like objects containing p or value/price
        const rec = v as Record<string, unknown>;
        if (
          !Array.isArray(v) &&
          (rec.p !== undefined ||
            rec.price !== undefined ||
            rec.value !== undefined)
        ) {
          const val = rec.p ?? rec.price ?? rec.value;
          const fieldSuffix =
            rec.p !== undefined
              ? "p"
              : rec.price !== undefined
                ? "price"
                : "value";
          out.push({
            key: `${nextKey}.${fieldSuffix}`,
            sample: String(val).slice(0, 60),
          });
        } else {
          collectSampleKeys(v, nextKey, out, depth + 1);
        }
      } else {
        out.push({ key: nextKey, sample: String(v).slice(0, 60) });
      }
    }
  }

  return out;
}

function buildPreviewItem(
  symbol: string,
  price: number,
  options: {
    name?: string;
    change_value?: number;
    change_percent?: number;
    unit?: string;
    sign?: string;
    market_date?: string;
    market_time?: string;
    time_unix?: number;
  } = {},
): GoldRatePreviewItem {
  const meta = SYMBOL_LABELS[symbol] || { name: symbol, unit: "تومان" };
  const changePercent = Number.isFinite(options.change_percent)
    ? Number(options.change_percent)
    : 0;
  const changeValue = Number.isFinite(options.change_value)
    ? Number(options.change_value)
    : 0;
  let sign = String(options.sign || "").trim();
  if (!sign) {
    sign = changePercent > 0 ? "+" : changePercent < 0 ? "-" : "";
  }

  return {
    symbol,
    name: String(options.name || meta.name),
    price,
    change_value: changeValue,
    change_percent: changePercent,
    unit: String(options.unit || meta.unit),
    sign,
    market_date: String(
      options.market_date || new Date().toLocaleDateString("fa-IR"),
    ),
    market_time: String(
      options.market_time || new Date().toLocaleTimeString("fa-IR"),
    ),
    time_unix:
      Number.isFinite(options.time_unix) && Number(options.time_unix) > 0
        ? Number(options.time_unix)
        : Math.floor(Date.now() / 1000),
  };
}

function parseBrsPayload(data: unknown, unitScale = 1): GoldRatePreviewItem[] {
  const resp = data as BrsResponse;
  if (resp?.successful === false) {
    throw new Error(
      resp.message_error || "BRS API درخواست را ناموفق اعلام کرد.",
    );
  }

  const rawList = Array.isArray(resp?.gold)
    ? resp.gold
    : Array.isArray(data)
      ? (data as BrsItem[])
      : [];

  const items: GoldRatePreviewItem[] = [];
  for (const raw of rawList) {
    const symbol = String(raw?.symbol || "").trim();
    if (!GOLD_SYMBOLS.has(symbol)) continue;
    const rawPrice = toNumber(raw.price);
    const price = normalizePriceScale(symbol, rawPrice, unitScale);
    if (price <= 0) continue;

    items.push(
      buildPreviewItem(symbol, price, {
        name: String(
          raw.name || raw.name_en || SYMBOL_LABELS[symbol]?.name || symbol,
        ),
        change_value: toNumber(raw.change_value),
        change_percent: toNumber(raw.change_percent),
        unit: String(raw.unit || SYMBOL_LABELS[symbol]?.unit || "تومان"),
        sign: String(raw.sign || ""),
        market_date: String(raw.date || new Date().toLocaleDateString("fa-IR")),
        market_time: String(raw.time || new Date().toLocaleTimeString("fa-IR")),
        time_unix: toNumber(raw.time_unix),
      }),
    );
  }

  return items;
}

const TGJU_KEY_MAP: Array<{ keys: string[]; symbol: string }> = [
  { keys: ["geram18", "tgju_gold_irg18"], symbol: "IR_GOLD_18K" },
  { keys: ["geram24"], symbol: "IR_GOLD_24K" },
  { keys: ["mesghal"], symbol: "IR_GOLD_MELTED" },
  { keys: ["silver_925", "silver925"], symbol: "IR_SILVER_925" },
  { keys: ["ons"], symbol: "XAUUSD" },
];

function parseTgjuPayload(
  data: unknown,
  unitScale = 0.1,
): GoldRatePreviewItem[] {
  const root = data as Record<string, unknown>;
  const current =
    root?.current && typeof root.current === "object"
      ? (root.current as Record<string, Record<string, unknown>>)
      : (root as Record<string, Record<string, unknown>>);

  if (!current || typeof current !== "object") {
    throw new Error("ساختار پاسخ TGJU قابل شناسایی نیست.");
  }

  const items: GoldRatePreviewItem[] = [];

  for (const mapping of TGJU_KEY_MAP) {
    let matched: Record<string, unknown> | null = null;
    for (const k of mapping.keys) {
      if (current[k] && typeof current[k] === "object") {
        matched = current[k];
        break;
      }
    }
    if (!matched) continue;

    const rawPrice = toNumber(matched.p ?? matched.price ?? matched.value);
    const scale = mapping.symbol === "XAUUSD" ? 1 : unitScale;
    const price = normalizePriceScale(mapping.symbol, rawPrice, scale);
    if (price <= 0) continue;

    const rawChange = toNumber(matched.d ?? matched.change);
    const dt = String(matched.dt || "").toLowerCase();
    const dp = toNumber(matched.dp ?? matched.change_percent);
    const signedPercent =
      dt === "low" ? -Math.abs(dp) : dt === "high" ? Math.abs(dp) : dp;
    const signedChange =
      dt === "low"
        ? -Math.abs(normalizePriceScale(mapping.symbol, rawChange, scale))
        : normalizePriceScale(mapping.symbol, rawChange, scale);

    const ts = String(matched.ts || "").trim();
    const marketDate = ts
      ? ts.split(" ")[0]
      : new Date().toLocaleDateString("fa-IR");
    const marketTime = String(
      matched.t_en ||
        matched.t ||
        (ts ? ts.split(" ")[1] : "") ||
        new Date().toLocaleTimeString("fa-IR"),
    );

    items.push(
      buildPreviewItem(mapping.symbol, price, {
        change_value: signedChange,
        change_percent: signedPercent,
        sign: dt === "low" ? "-" : dt === "high" ? "+" : "",
        market_date: marketDate,
        market_time: marketTime,
      }),
    );
  }

  return items;
}

const NAVASAN_KEY_MAP: Array<{ keys: string[]; symbol: string }> = [
  {
    keys: ["18ayar", "geram18", "gold_18k", "gold18", "tala_18"],
    symbol: "IR_GOLD_18K",
  },
  { keys: ["24ayar", "geram24", "gold_24k", "gold24"], symbol: "IR_GOLD_24K" },
  { keys: ["abshodeh", "mesghal", "mithqal"], symbol: "IR_GOLD_MELTED" },
  {
    keys: ["silver_925", "silver925", "noghreh", "silver"],
    symbol: "IR_SILVER_925",
  },
  { keys: ["ons", "xau", "xauusd"], symbol: "XAUUSD" },
];

function extractScalarOrPriceObj(entry: unknown): {
  price: number;
  change: number;
  date?: string;
} {
  if (typeof entry === "number" || typeof entry === "string") {
    return { price: toNumber(entry), change: 0 };
  }
  if (entry && typeof entry === "object") {
    const rec = entry as Record<string, unknown>;
    return {
      price: toNumber(
        rec.value ?? rec.price ?? rec.p ?? rec.amount ?? rec.rate,
      ),
      change: toNumber(rec.change ?? rec.d ?? rec.diff),
      date: rec.date ? String(rec.date) : rec.ts ? String(rec.ts) : undefined,
    };
  }
  return { price: 0, change: 0 };
}

function parseNavasanPayload(
  data: unknown,
  unitScale = 1,
): GoldRatePreviewItem[] {
  const root = data as Record<string, unknown>;
  const target =
    root?.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  if (!target || typeof target !== "object") {
    throw new Error("پاسخ وب‌سرویس نوسان معتبر نیست.");
  }

  const items: GoldRatePreviewItem[] = [];
  for (const mapping of NAVASAN_KEY_MAP) {
    let found: unknown;
    for (const k of mapping.keys) {
      if (target[k] !== undefined) {
        found = target[k];
        break;
      }
    }
    if (found === undefined) continue;

    const extracted = extractScalarOrPriceObj(found);
    const scale = mapping.symbol === "XAUUSD" ? 1 : unitScale;
    const price = normalizePriceScale(mapping.symbol, extracted.price, scale);
    if (price <= 0) continue;

    items.push(
      buildPreviewItem(mapping.symbol, price, {
        change_value: normalizePriceScale(
          mapping.symbol,
          extracted.change,
          scale,
        ),
        change_percent:
          price > 0 && extracted.change !== 0
            ? Number(((extracted.change / extracted.price) * 100).toFixed(2))
            : 0,
        market_date: extracted.date || new Date().toLocaleDateString("fa-IR"),
      }),
    );
  }

  return items;
}

const GENERIC_ALIAS_MAP: Record<string, string[]> = {
  IR_GOLD_18K: [
    "IR_GOLD_18K",
    "ir_gold_18k",
    "gold18k",
    "gold_18k",
    "gold18",
    "geram18",
    "18ayar",
    "18k",
    "tala18",
    "price_18k",
    "price",
  ],
  IR_GOLD_24K: [
    "IR_GOLD_24K",
    "ir_gold_24k",
    "gold24k",
    "gold_24k",
    "gold24",
    "geram24",
    "24ayar",
    "24k",
  ],
  IR_GOLD_MELTED: [
    "IR_GOLD_MELTED",
    "ir_gold_melted",
    "melted",
    "abshodeh",
    "mesghal",
    "mithqal",
  ],
  IR_SILVER_925: [
    "IR_SILVER_925",
    "ir_silver_925",
    "silver925",
    "silver_925",
    "silver",
    "noghreh",
  ],
  XAUUSD: ["XAUUSD", "xauusd", "xau", "ons", "ounce", "gold_ounce"],
};

function parseGenericJsonPayload(
  data: unknown,
  mapping?: GoldApiResponseMapping | null,
): GoldRatePreviewItem[] {
  const unitScale =
    mapping?.unitScale &&
    Number.isFinite(Number(mapping.unitScale)) &&
    Number(mapping.unitScale) > 0
      ? Number(mapping.unitScale)
      : 1;

  const baseData = mapping?.dataPath
    ? getValueByPath(data, mapping.dataPath)
    : data;
  const itemsBySymbol = new Map<string, GoldRatePreviewItem>();

  // ۱. بررسی نگاشت دستی کاربر (Dot-path برای هر نماد روی کل پاسخ یا dataPath)
  const symbolPaths = mapping?.symbols || {};
  for (const [symbol, pathExpr] of Object.entries(symbolPaths)) {
    const cleanPath = String(pathExpr || "").trim();
    if (!cleanPath || !GOLD_SYMBOLS.has(symbol)) continue;

    const rawNode =
      getValueByPath(baseData, cleanPath) ?? getValueByPath(data, cleanPath);
    const extracted = extractScalarOrPriceObj(rawNode);
    const scale = symbol === "XAUUSD" ? 1 : unitScale;
    const price = normalizePriceScale(symbol, extracted.price, scale);
    if (price > 0) {
      itemsBySymbol.set(
        symbol,
        buildPreviewItem(symbol, price, {
          change_value: extracted.change,
          market_date: extracted.date,
        }),
      );
    }
  }

  if (itemsBySymbol.size > 0) {
    return Array.from(itemsBySymbol.values());
  }

  // ۲. تشخیص خودکار ساختار آرایه‌ای (شبیه BRS یا لیست استاندارد)
  const arrayCandidate = Array.isArray(baseData)
    ? baseData
    : baseData && typeof baseData === "object"
      ? (["gold", "items", "data", "rates", "results", "list"]
          .map((k) => (baseData as Record<string, unknown>)[k])
          .find((v) => Array.isArray(v)) as unknown[] | undefined)
      : undefined;

  if (Array.isArray(arrayCandidate)) {
    for (const row of arrayCandidate) {
      if (!row || typeof row !== "object") continue;
      const rec = row as Record<string, unknown>;
      const rawSym = String(
        rec.symbol || rec.code || rec.key || rec.slug || "",
      ).trim();
      if (!rawSym) continue;

      let matchedSymbol: string | undefined = GOLD_SYMBOLS.has(rawSym)
        ? rawSym
        : undefined;
      if (!matchedSymbol) {
        const lower = rawSym.toLowerCase();
        for (const [stdSym, aliases] of Object.entries(GENERIC_ALIAS_MAP)) {
          if (aliases.some((a) => a.toLowerCase() === lower)) {
            matchedSymbol = stdSym;
            break;
          }
        }
      }
      if (!matchedSymbol) continue;

      const extracted = extractScalarOrPriceObj(rec);
      const scale = matchedSymbol === "XAUUSD" ? 1 : unitScale;
      const price = normalizePriceScale(matchedSymbol, extracted.price, scale);
      if (price > 0) {
        itemsBySymbol.set(
          matchedSymbol,
          buildPreviewItem(matchedSymbol, price, {
            name: String(
              rec.name ||
                rec.title ||
                SYMBOL_LABELS[matchedSymbol]?.name ||
                matchedSymbol,
            ),
            change_value: toNumber(rec.change_value ?? rec.change),
            change_percent: toNumber(rec.change_percent ?? rec.dp),
            unit: String(
              rec.unit || SYMBOL_LABELS[matchedSymbol]?.unit || "تومان",
            ),
            market_date: rec.date ? String(rec.date) : undefined,
            market_time: rec.time ? String(rec.time) : undefined,
          }),
        );
      }
    }
    if (itemsBySymbol.size > 0) {
      return Array.from(itemsBySymbol.values());
    }
  }

  // ۳. تشخیص خودکار ساختار TGJU / Navasan / Flat JSON Object
  if (baseData && typeof baseData === "object" && !Array.isArray(baseData)) {
    const obj = baseData as Record<string, unknown>;
    if (obj.current && typeof obj.current === "object") {
      const tgjuItems = parseTgjuPayload(
        obj,
        unitScale === 1 ? 0.1 : unitScale,
      );
      if (tgjuItems.length > 0) return tgjuItems;
    }

    const navasanItems = parseNavasanPayload(obj, unitScale);
    if (navasanItems.length > 0) return navasanItems;

    for (const [stdSym, aliases] of Object.entries(GENERIC_ALIAS_MAP)) {
      for (const alias of aliases) {
        if (obj[alias] === undefined) continue;
        const extracted = extractScalarOrPriceObj(obj[alias]);
        const scale = stdSym === "XAUUSD" ? 1 : unitScale;
        const price = normalizePriceScale(stdSym, extracted.price, scale);
        if (price > 0) {
          itemsBySymbol.set(
            stdSym,
            buildPreviewItem(stdSym, price, {
              change_value: extracted.change,
              market_date: extracted.date,
            }),
          );
          break;
        }
      }
    }
  }

  return Array.from(itemsBySymbol.values());
}

export async function testGoldApiSource(
  source: GoldApiSourceConfig,
): Promise<GoldApiTestResult> {
  const startedAt = Date.now();
  const parsedUrl = validateExternalApiUrl(source.url);
  const authType = source.authType || "none";
  const headers: Record<string, string> = {};

  if (source.headersJson && typeof source.headersJson === "object") {
    for (const [k, v] of Object.entries(source.headersJson)) {
      const cleanKey = String(k || "").trim();
      const cleanVal = String(v || "").trim();
      if (
        cleanKey &&
        cleanVal &&
        !/[\r\n]/.test(cleanKey) &&
        !/[\r\n]/.test(cleanVal)
      ) {
        headers[cleanKey] = cleanVal;
      }
    }
  }

  let effectiveKey = String(source.apiKey || "").trim();
  if (authType === "env_brs") {
    effectiveKey = effectiveKey || (process.env.BRS_API_KEY || "").trim();
    if (!effectiveKey) {
      throw new Error(
        "کلید BRS_API_KEY در سرور تنظیم نشده و کلید اختصاصی هم وارد نشده است.",
      );
    }
    parsedUrl.searchParams.set(
      source.authParamName?.trim() || "key",
      effectiveKey,
    );
  } else if (authType === "query" && effectiveKey) {
    parsedUrl.searchParams.set(
      source.authParamName?.trim() || "api_key",
      effectiveKey,
    );
  } else if (authType === "bearer" && effectiveKey) {
    headers.Authorization = `Bearer ${effectiveKey}`;
  } else if (authType === "header" && effectiveKey) {
    headers[source.authParamName?.trim() || "X-API-Key"] = effectiveKey;
  }

  const response = await requestUrlText(parsedUrl.toString(), {
    method: source.method === "POST" ? "POST" : "GET",
    headers,
    timeoutMs: 15000,
  });
  const latencyMs = Date.now() - startedAt;

  if (response.statusCode < 200 || response.statusCode >= 300) {
    let details = "";
    try {
      const errObj = JSON.parse(response.body) as Record<string, unknown>;
      details = String(
        errObj.message_error || errObj.message || errObj.error || "",
      );
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(
      `API با وضعیت HTTP ${response.statusCode} پاسخ داد${details ? `: ${details}` : "."}`,
    );
  }

  let jsonData: unknown;
  try {
    jsonData = JSON.parse(response.body);
  } catch {
    throw new Error("پاسخ دریافت‌شده از این آدرس JSON معتبر نیست.");
  }

  const unitScale = source.responseMapping?.unitScale;
  let items: GoldRatePreviewItem[] = [];

  switch (source.providerType) {
    case "brsapi":
      items = parseBrsPayload(jsonData, unitScale ?? 1);
      break;
    case "tgju":
      items = parseTgjuPayload(jsonData, unitScale ?? 0.1);
      break;
    case "navasan":
      items = parseNavasanPayload(jsonData, unitScale ?? 1);
      break;
    default:
      items = parseGenericJsonPayload(jsonData, source.responseMapping);
      break;
  }

  if (items.length === 0) {
    throw new Error(
      "پاسخ از API دریافت شد اما هیچ نرخ معتبر طلایی (بزرگ‌تر از صفر) در آن پیدا نشد. در صورت سفارشی بودن ساختار، نگاشت فیلدها را بررسی کنید.",
    );
  }

  const gold18 = items.find((i) => i.symbol === "IR_GOLD_18K");
  return {
    items,
    rawKeys: collectSampleKeys(jsonData),
    latencyMs,
    statusCode: response.statusCode,
    gold18kPrice: gold18?.price || 0,
  };
}

export function serializeGoldSource(
  record: Record<string, unknown>,
): GoldApiSourcePublic {
  const apiKey = String(record.apiKey || "").trim();
  const headersRaw = record.headersJson;
  const mappingRaw = record.responseMapping;

  return {
    id: String(record.id || ""),
    name: String(record.name || ""),
    slug: String(record.slug || ""),
    providerType: String(
      record.providerType || "generic_json",
    ) as GoldApiProviderType,
    url: String(record.url || ""),
    method: record.method === "POST" ? "POST" : "GET",
    authType: String(record.authType || "none") as GoldApiAuthType,
    authParamName: String(record.authParamName || ""),
    hasApiKey: Boolean(apiKey),
    apiKeyMasked: maskApiKey(apiKey),
    headersJson:
      headersRaw && typeof headersRaw === "object" && !Array.isArray(headersRaw)
        ? (headersRaw as Record<string, string>)
        : {},
    responseMapping:
      mappingRaw && typeof mappingRaw === "object" && !Array.isArray(mappingRaw)
        ? (mappingRaw as GoldApiResponseMapping)
        : { unitScale: 1 },
    isActive: Boolean(record.isActive),
    isEnabled: record.isEnabled !== false,
    isBuiltin: Boolean(record.isBuiltin),
    priority: Number(record.priority || 10),
    lastTestedAt: String(record.lastTestedAt || ""),
    lastStatus:
      record.lastStatus === "ok" || record.lastStatus === "error"
        ? record.lastStatus
        : "untested",
    lastSample18k: Number(record.lastSample18k || 0),
    lastError: String(record.lastError || ""),
    notes: String(record.notes || ""),
    updated: record.updated ? String(record.updated) : undefined,
    created: record.created ? String(record.created) : undefined,
  };
}

const DEFAULT_BUILTIN_SOURCES: GoldApiSourceConfig[] = [
  {
    name: "مرجع مرکزی BRS API",
    slug: "brsapi",
    providerType: "brsapi",
    url: BRS_API_URL,
    method: "GET",
    authType: "env_brs",
    authParamName: "key",
    responseMapping: { unitScale: 1 },
    isActive: true,
    isEnabled: true,
    isBuiltin: true,
    priority: 1,
    lastStatus: "untested",
    notes: "منبع پیش‌فرض فعلی سیستم (متصل به BRS_API_KEY در تنظیمات سرور).",
  },
  {
    name: "شبکه اطلاع‌رسانی طلا و ارز (TGJU)",
    slug: "tgju",
    providerType: "tgju",
    url: "https://call.tgju.org/ajax.json",
    method: "GET",
    authType: "none",
    responseMapping: { unitScale: 0.1 },
    isActive: false,
    isEnabled: true,
    isBuiltin: true,
    priority: 2,
    lastStatus: "untested",
    notes:
      "دریافت مستقیم مظنه ۱۸ و ۲۴ عیار، آب‌شده، نقره ۹۲۵ و انس جهانی از تابلوی TGJU (تبدیل خودکار ریال به تومان).",
  },
  {
    name: "وب‌سرویس نوسان (Navasan)",
    slug: "navasan",
    providerType: "navasan",
    url: "https://api.navasan.tech/latest/",
    method: "GET",
    authType: "query",
    authParamName: "api_key",
    responseMapping: { unitScale: 1 },
    isActive: false,
    isEnabled: true,
    isBuiltin: true,
    priority: 3,
    lastStatus: "untested",
    notes:
      "منبع جایگزین نوسان؛ پیش از انتخاب به عنوان منبع فعال، کلید API خود را وارد و تست کنید.",
  },
];

let collectionEnsurePromise: Promise<void> | null = null;

export async function ensureGoldApiSourcesCollection(
  pb: PocketBase,
): Promise<void> {
  if (collectionEnsurePromise) {
    return collectionEnsurePromise;
  }

  collectionEnsurePromise = (async () => {
    let exists = true;
    try {
      await pb.collections.getOne(GOLD_API_SOURCES_COLLECTION, {
        requestKey: null,
      });
    } catch {
      exists = false;
    }

    if (!exists) {
      await pb.collections.create(
        {
          name: GOLD_API_SOURCES_COLLECTION,
          type: "base",
          listRule: null,
          viewRule: null,
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: [
            { name: "name", type: "text", required: true },
            { name: "slug", type: "text" },
            { name: "providerType", type: "text", required: true },
            { name: "url", type: "text", required: true },
            { name: "method", type: "text" },
            { name: "authType", type: "text" },
            { name: "authParamName", type: "text" },
            { name: "apiKey", type: "text" },
            { name: "headersJson", type: "json" },
            { name: "responseMapping", type: "json" },
            { name: "isActive", type: "bool" },
            { name: "isEnabled", type: "bool" },
            { name: "isBuiltin", type: "bool" },
            { name: "priority", type: "number" },
            { name: "lastTestedAt", type: "text" },
            { name: "lastStatus", type: "text" },
            { name: "lastSample18k", type: "number" },
            { name: "lastError", type: "text" },
            { name: "notes", type: "text" },
            {
              name: "created",
              type: "autodate",
              onCreate: true,
              onUpdate: false,
            },
            {
              name: "updated",
              type: "autodate",
              onCreate: true,
              onUpdate: true,
            },
          ],
        },
        { requestKey: null },
      );
    }

    const existing = await pb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .getList(1, 5, { requestKey: null });

    if (existing.totalItems === 0) {
      for (const preset of DEFAULT_BUILTIN_SOURCES) {
        await pb.collection(GOLD_API_SOURCES_COLLECTION).create(
          {
            ...preset,
            apiKey: "",
            headersJson: {},
            lastTestedAt: "",
            lastSample18k: 0,
            lastError: "",
          },
          { requestKey: null },
        );
      }
    }
  })().finally(() => {
    collectionEnsurePromise = null;
  });

  return collectionEnsurePromise;
}

export async function listGoldApiSources(
  pb: PocketBase,
): Promise<GoldApiSourcePublic[]> {
  await ensureGoldApiSourcesCollection(pb);
  const records = await pb.collection(GOLD_API_SOURCES_COLLECTION).getFullList({
    sort: "priority",
    requestKey: null,
  });
  return records.map((r) =>
    serializeGoldSource(r as unknown as Record<string, unknown>),
  );
}

export async function getActiveGoldApiSourceRecord(
  pb: PocketBase,
): Promise<Record<string, unknown> | null> {
  await ensureGoldApiSourcesCollection(pb);
  const records = await pb.collection(GOLD_API_SOURCES_COLLECTION).getFullList({
    sort: "-isActive,priority",
    requestKey: null,
  });
  if (records.length === 0) return null;
  const active = records.find((r) => Boolean(r.isActive)) || records[0];
  return active as unknown as Record<string, unknown>;
}

export async function fetchFromBrsApi(): Promise<BrsItem[]> {
  const test = await testGoldApiSource({
    name: "BRS API",
    providerType: "brsapi",
    url: BRS_API_URL,
    method: "GET",
    authType: "env_brs",
    authParamName: "key",
  });
  return test.items.map((item) => ({
    symbol: item.symbol,
    name: item.name,
    price: item.price,
    change_value: item.change_value,
    change_percent: item.change_percent,
    unit: item.unit,
    sign: item.sign,
    date: item.market_date,
    time: item.market_time,
    time_unix: item.time_unix,
  }));
}

export async function syncGoldRatesWithPb(
  pb: PocketBase,
  options?: { sourceId?: string; operatorName?: string },
): Promise<{
  results: GoldSyncResult[];
  sourceName: string;
  sourceSlug: string;
  providerType: GoldApiProviderType;
}> {
  await ensureGoldApiSourcesCollection(pb);

  let sourceRec: Record<string, unknown> | null = null;
  if (options?.sourceId) {
    sourceRec = (await pb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .getOne(options.sourceId, { requestKey: null })
      .catch(() => null)) as unknown as Record<string, unknown> | null;
  } else {
    sourceRec = await getActiveGoldApiSourceRecord(pb);
  }

  const effectiveSource: GoldApiSourceConfig = sourceRec
    ? {
        id: String(sourceRec.id),
        name: String(sourceRec.name || "API فعال"),
        slug: String(sourceRec.slug || "custom"),
        providerType: String(
          sourceRec.providerType || "generic_json",
        ) as GoldApiProviderType,
        url: String(sourceRec.url || BRS_API_URL),
        method: sourceRec.method === "POST" ? "POST" : "GET",
        authType: String(sourceRec.authType || "none") as GoldApiAuthType,
        authParamName: String(sourceRec.authParamName || ""),
        apiKey: String(sourceRec.apiKey || ""),
        headersJson: (sourceRec.headersJson as Record<string, string>) || {},
        responseMapping:
          (sourceRec.responseMapping as GoldApiResponseMapping) || {
            unitScale: 1,
          },
      }
    : {
        name: "مرجع مرکزی BRS API",
        slug: "brsapi",
        providerType: "brsapi",
        url: BRS_API_URL,
        method: "GET",
        authType: "env_brs",
        authParamName: "key",
        responseMapping: { unitScale: 1 },
      };

  const sourceSlug = String(
    effectiveSource.slug || effectiveSource.providerType || "custom",
  );
  let testResult: GoldApiTestResult;

  try {
    testResult = await testGoldApiSource(effectiveSource);
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : "خطا در خواندن قیمت از API انتخاب‌شده";
    if (effectiveSource.id) {
      await pb
        .collection(GOLD_API_SOURCES_COLLECTION)
        .update(
          effectiveSource.id,
          {
            lastTestedAt: new Date().toISOString(),
            lastStatus: "error",
            lastError: msg.slice(0, 500),
          },
          { requestKey: null },
        )
        .catch(() => {});
    }
    throw err;
  }

  const results: GoldSyncResult[] = [];

  for (const item of testResult.items) {
    const symbol = String(item.symbol || "").trim();
    if (!symbol) {
      results.push({
        action: "skipped",
        symbol: "",
        error: "نماد نرخ خالی است.",
      });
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

    const recordData = {
      symbol,
      name: item.name,
      price,
      change_value: item.change_value,
      change_percent: item.change_percent,
      unit: item.unit,
      sign: item.sign,
      source: sourceSlug,
      market_date: item.market_date,
      market_time: item.market_time,
      time_unix: item.time_unix,
    };

    let existingRecord: { id: string } | null = null;
    try {
      const safeSymbol = escapePbFilterValue(symbol);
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
        change: item.change_percent,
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
        change: item.change_percent,
      });
    }
  }

  if (effectiveSource.id) {
    await pb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .update(
        effectiveSource.id,
        {
          lastTestedAt: new Date().toISOString(),
          lastStatus: "ok",
          lastSample18k: testResult.gold18kPrice || 0,
          lastError: "",
        },
        { requestKey: null },
      )
      .catch(() => {});
  }

  const updatedCount = results.filter(
    (r) => r.action === "updated" || r.action === "created",
  ).length;

  if (updatedCount > 0) {
    void createAuditLog({
      category: "price",
      title: `همگام‌سازی نرخ‌های طلا از ${effectiveSource.name}`,
      description: `بروزرسانی موفق ${updatedCount} نرخ طلا از منبع «${effectiveSource.name}» (${sourceSlug}) در سیستم ثبت شد.`,
      operator: options?.operatorName || "سرویس همگام‌ساز خودکار",
      level: "info",
      targetId: effectiveSource.id,
      targetType: "gold_rates",
      metadata: {
        source: sourceSlug,
        sourceName: effectiveSource.name,
        providerType: effectiveSource.providerType,
        updatedCount,
        totalProcessed: results.length,
        gold18kPrice: testResult.gold18kPrice,
      },
    });
  }

  return {
    results,
    sourceName: effectiveSource.name,
    sourceSlug,
    providerType: effectiveSource.providerType,
  };
}
