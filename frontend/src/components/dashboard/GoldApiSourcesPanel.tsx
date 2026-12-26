"use client";

import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Globe,
  KeyRound,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import pb from "@/lib/pocketbase";
import { cn } from "@/lib/utils";

export type GoldApiProviderType =
  "brsapi" | "tgju" | "navasan" | "generic_json";
export type GoldApiAuthType =
  "none" | "env_brs" | "query" | "bearer" | "header";

export interface GoldApiResponseMapping {
  dataPath?: string;
  unitScale?: number;
  symbols?: Partial<Record<string, string>>;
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
}

interface PreviewRateItem {
  symbol: string;
  name: string;
  price: number;
  change_value: number;
  change_percent: number;
  unit: string;
  market_time: string;
}

interface TestPreviewState {
  sourceId?: string;
  sourceName: string;
  items: PreviewRateItem[];
  rawKeys: Array<{ key: string; sample: string }>;
  latencyMs: number;
  gold18kPrice: number;
}

interface GoldApiSourcesPanelProps {
  currentGold18kPrice?: number;
  onSourceChanged?: (activeSource: GoldApiSourcePublic | null) => void;
  onRatesSynced?: (info?: {
    sourceName?: string;
    count?: number;
  }) => Promise<void> | void;
}

const PROVIDER_LABELS: Record<GoldApiProviderType, string> = {
  brsapi: "BRS API",
  tgju: "TGJU شبکه اطلاع‌رسانی",
  navasan: "نوسان (Navasan)",
  generic_json: "JSON عمومی / سفارشی",
};

const MAPPING_FIELDS: Array<{
  symbol: string;
  label: string;
  placeholder: string;
}> = [
  {
    symbol: "IR_GOLD_18K",
    label: "طلای ۱۸ عیار",
    placeholder: "مثلاً: gold18.price یا geram18.p",
  },
  {
    symbol: "IR_GOLD_24K",
    label: "طلای ۲۴ عیار",
    placeholder: "مثلاً: gold24.price یا geram24.p",
  },
  {
    symbol: "IR_GOLD_MELTED",
    label: "طلای آب‌شده",
    placeholder: "مثلاً: melted.price یا mesghal.p",
  },
  {
    symbol: "IR_SILVER_925",
    label: "نقره ۹۲۵",
    placeholder: "مثلاً: silver925.price",
  },
  {
    symbol: "XAUUSD",
    label: "انس جهانی طلا",
    placeholder: "مثلاً: xauusd.price یا ons.p",
  },
];

function formatPrice(value: number) {
  return new Intl.NumberFormat("fa-IR").format(Math.round(value));
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (pb.authStore.token) {
    headers.Authorization = `Bearer ${pb.authStore.token}`;
  }
  return headers;
}

export default function GoldApiSourcesPanel({
  currentGold18kPrice = 0,
  onSourceChanged,
  onRatesSynced,
}: GoldApiSourcesPanelProps) {
  const [sources, setSources] = useState<GoldApiSourcePublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [expanded, setExpanded] = useState(true);

  const [selectedDropdownId, setSelectedDropdownId] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);

  /* Preview Confirmation Modal (for testing an existing source before confirming) */
  const [previewData, setPreviewData] = useState<TestPreviewState | null>(null);
  const [confirmingPreview, setConfirmingPreview] = useState(false);

  /* Add / Edit API Modal */
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSource, setEditingSource] =
    useState<GoldApiSourcePublic | null>(null);
  const [formName, setFormName] = useState("");
  const [formProvider, setFormProvider] =
    useState<GoldApiProviderType>("generic_json");
  const [formUrl, setFormUrl] = useState("");
  const [formMethod, setFormMethod] = useState<"GET" | "POST">("GET");
  const [formAuthType, setFormAuthType] = useState<GoldApiAuthType>("none");
  const [formAuthParamName, setFormAuthParamName] = useState("");
  const [formApiKey, setFormApiKey] = useState("");
  const [formUnitScale, setFormUnitScale] = useState<"1" | "0.1">("1");
  const [formDataPath, setFormDataPath] = useState("");
  const [formSymbolMappings, setFormSymbolMappings] = useState<
    Record<string, string>
  >({});
  const [formNotes, setFormNotes] = useState("");
  const [showAdvancedMapping, setShowAdvancedMapping] = useState(false);

  const [editorTesting, setEditorTesting] = useState(false);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState("");
  const [editorPreview, setEditorPreview] = useState<TestPreviewState | null>(
    null,
  );

  const activeSource = useMemo(
    () => sources.find((s) => s.isActive) || sources[0] || null,
    [sources],
  );

  const fetchSources = useCallback(async () => {
    try {
      setListError("");
      const res = await fetch("/api/admin/gold-sources", {
        method: "GET",
        cache: "no-store",
        headers: pb.authStore.token
          ? { Authorization: `Bearer ${pb.authStore.token}` }
          : undefined,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(
          data?.message || "دریافت لیست APIهای نرخ طلا ناموفق بود.",
        );
      }

      const loaded: GoldApiSourcePublic[] = Array.isArray(data.sources)
        ? data.sources
        : [];
      setSources(loaded);

      const active = loaded.find((s) => s.isActive) || loaded[0] || null;
      if (active) {
        setSelectedDropdownId((prev) =>
          prev && loaded.some((s) => s.id === prev) ? prev : active.id,
        );
      }
      onSourceChanged?.(active);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "خطا در بارگذاری لیست منابع API.";
      setListError(msg);
    } finally {
      setLoading(false);
    }
  }, [onSourceChanged]);

  useEffect(() => {
    void fetchSources();
  }, [fetchSources]);

  const openCreateModal = () => {
    setEditingSource(null);
    setFormName("");
    setFormProvider("generic_json");
    setFormUrl("");
    setFormMethod("GET");
    setFormAuthType("none");
    setFormAuthParamName("api_key");
    setFormApiKey("");
    setFormUnitScale("1");
    setFormDataPath("");
    setFormSymbolMappings({});
    setFormNotes("");
    setShowAdvancedMapping(false);
    setEditorError("");
    setEditorPreview(null);
    setEditorOpen(true);
  };

  const openEditModal = (src: GoldApiSourcePublic) => {
    setEditingSource(src);
    setFormName(src.name);
    setFormProvider(src.providerType);
    setFormUrl(src.url);
    setFormMethod(src.method);
    setFormAuthType(src.authType);
    setFormAuthParamName(
      src.authParamName ||
        (src.authType === "header"
          ? "X-API-Key"
          : src.authType === "env_brs"
            ? "key"
            : "api_key"),
    );
    setFormApiKey("");
    setFormUnitScale(
      Number(src.responseMapping?.unitScale) === 0.1 ? "0.1" : "1",
    );
    setFormDataPath(String(src.responseMapping?.dataPath || ""));
    const initialSymbols: Record<string, string> = {};
    if (src.responseMapping?.symbols) {
      for (const [k, v] of Object.entries(src.responseMapping.symbols)) {
        if (typeof v === "string") initialSymbols[k] = v;
      }
    }
    setFormSymbolMappings(initialSymbols);
    setFormNotes(src.notes || "");
    setShowAdvancedMapping(
      Boolean(
        src.responseMapping?.dataPath ||
          (src.responseMapping?.symbols &&
            Object.values(src.responseMapping.symbols).some(Boolean)),
      ),
    );
    setEditorError("");
    setEditorPreview(null);
    setEditorOpen(true);
  };

  const handleTestExistingSource = async (src: GoldApiSourcePublic) => {
    try {
      setBusyId(src.id);
      setListError("");
      const res = await fetch("/api/admin/gold-sources/test", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ sourceId: src.id }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.success) {
        await fetchSources();
        throw new Error(
          data?.message || "تست خواندن قیمت از این API ناموفق بود.",
        );
      }

      setPreviewData({
        sourceId: src.id,
        sourceName: src.name,
        items: data.items || [],
        rawKeys: data.rawKeys || [],
        latencyMs: Number(data.latencyMs || 0),
        gold18kPrice: Number(data.gold18kPrice || 0),
      });
      await fetchSources();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در تست API.";
      setListError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleActivateSource = async (sourceId: string, syncNow = true) => {
    if (!sourceId) return;
    try {
      setBusyId(sourceId);
      setListError("");

      const res = await fetch(`/api/admin/gold-sources/${sourceId}`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ isActive: true, syncNow }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "تغییر منبع فعال API ناموفق بود.");
      }

      toast.success(
        data.message || "منبع API با موفقیت تغییر یافت و قیمت‌ها همگام شدند.",
      );
      setSelectedDropdownId(sourceId);
      setPreviewData(null);
      await fetchSources();
      if (syncNow) {
        await onRatesSynced?.({
          sourceName: data?.source?.name,
          count: data?.syncResult?.results?.length,
        });
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "خطا در انتخاب و فعال‌سازی API.";
      setListError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
      setConfirmingPreview(false);
    }
  };

  const handleDeleteSource = async (src: GoldApiSourcePublic) => {
    try {
      setBusyId(src.id);
      setListError("");
      const res = await fetch(`/api/admin/gold-sources/${src.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "حذف منبع API انجام نشد.");
      }
      toast.success(data.message || "منبع API حذف شد.");
      await fetchSources();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در حذف منبع.";
      setListError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const buildDraftPayload = () => {
    const cleanedSymbols: Record<string, string> = {};
    for (const [k, v] of Object.entries(formSymbolMappings)) {
      const trimmed = String(v || "").trim();
      if (trimmed) cleanedSymbols[k] = trimmed;
    }

    return {
      sourceId: editingSource?.id,
      name: formName.trim(),
      providerType: formProvider,
      url: formUrl.trim(),
      method: formMethod,
      authType: formAuthType,
      authParamName: formAuthParamName.trim(),
      apiKey: formApiKey.trim(),
      responseMapping: {
        unitScale: formUnitScale === "0.1" ? 0.1 : 1,
        dataPath: formDataPath.trim() || undefined,
        symbols:
          Object.keys(cleanedSymbols).length > 0 ? cleanedSymbols : undefined,
      },
      notes: formNotes.trim(),
    };
  };

  const handleTestEditorDraft = async () => {
    try {
      setEditorTesting(true);
      setEditorError("");
      setEditorPreview(null);

      const payload = buildDraftPayload();
      if (!payload.url) {
        throw new Error("لطفاً ابتدا آدرس API را وارد کنید.");
      }

      const res = await fetch("/api/admin/gold-sources/test", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "دریافت قیمت از این آدرس موفق نبود.");
      }

      setEditorPreview({
        sourceId: editingSource?.id,
        sourceName: payload.name || "منبع جدید",
        items: data.items || [],
        rawKeys: data.rawKeys || [],
        latencyMs: Number(data.latencyMs || 0),
        gold18kPrice: Number(data.gold18kPrice || 0),
      });
      toast.success(
        "اتصال برقرار شد! قیمت‌های خوانده‌شده را در پیش‌نمایش بررسی و تایید کنید.",
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در تست API.";
      setEditorError(msg);
    } finally {
      setEditorTesting(false);
    }
  };

  const handleSaveEditor = async (activateAndSync: boolean) => {
    try {
      setEditorSaving(true);
      setEditorError("");

      const payload = buildDraftPayload();
      if (!payload.name || payload.name.length < 2) {
        throw new Error("نام نمایشی منبع API الزامی است.");
      }
      if (!payload.url) {
        throw new Error("آدرس API الزامی است.");
      }

      if (editingSource) {
        const res = await fetch(`/api/admin/gold-sources/${editingSource.id}`, {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            ...payload,
            isActive: activateAndSync ? true : undefined,
            syncNow: activateAndSync,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          throw new Error(
            data?.message || "ذخیره تغییرات منبع API ناموفق بود.",
          );
        }
        toast.success(data.message || "تغییرات منبع ذخیره شد.");
      } else {
        const res = await fetch("/api/admin/gold-sources", {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            ...payload,
            lastSample18k: editorPreview?.gold18kPrice || 0,
            isActive: activateAndSync,
            syncNow: activateAndSync,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          throw new Error(data?.message || "ثبت منبع جدید API ناموفق بود.");
        }
        toast.success(data.message || "منبع جدید با موفقیت ثبت شد.");
      }

      setEditorOpen(false);
      await fetchSources();
      if (activateAndSync) {
        await onRatesSynced?.({ sourceName: payload.name });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در ذخیره منبع API.";
      setEditorError(msg);
    } finally {
      setEditorSaving(false);
    }
  };

  return (
    <Card className="border-[#3B0B14]/12 bg-white/85 p-5 shadow-xs backdrop-blur-sm dark:border-white/10 dark:bg-[#1C080E]/85 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#3B0B14]/10 pb-4 lg:flex-row lg:items-center dark:border-white/10">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#3B0B14] text-[#DFB76C] shadow-xs dark:bg-[#DFB76C] dark:text-[#140508]">
            <Server size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
                مدیریت و انتخاب API دریافت مظنه طلا
              </h2>
              {activeSource && (
                <Badge variant="gold" className="gap-1 text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>منبع فعال: {activeSource.name}</span>
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-[#6E3A44] dark:text-zinc-400">
              لیست APIهای موجود را مشاهده و انتخاب کنید، از منبع دلخواه قیمت را
              بخوانید، پیش‌نمایش را بررسی و سپس برای کل سایت تایید کنید.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchSources()}
            disabled={loading}
            className="gap-1.5 text-xs"
          >
            <RefreshCw size={14} className={cn(loading && "animate-spin")} />
            <span>بروزرسانی لیست</span>
          </Button>

          <Button
            variant="default"
            size="sm"
            onClick={openCreateModal}
            className="gap-1.5 text-xs"
          >
            <Plus size={14} />
            <span>افزودن / خواندن از API جدید</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            className="gap-1 text-xs"
          >
            <span>{expanded ? "بستن لیست" : "نمایش لیست APIها"}</span>
            {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </Button>
        </div>
      </div>

      {/* Quick Select Bar */}
      <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#C5A059]/25 bg-[#FDF8F9]/90 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#DFB76C]/20 dark:bg-zinc-900/60">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <span className="text-xs font-black text-[#3B0B14] shrink-0 dark:text-zinc-200">
            انتخاب سریع API از لیست موجود:
          </span>
          <select
            value={selectedDropdownId}
            onChange={(e) => setSelectedDropdownId(e.target.value)}
            disabled={loading || sources.length === 0}
            className="h-9 w-full min-w-[220px] sm:max-w-sm rounded-xl border border-[#3B0B14]/15 bg-white px-3 text-xs font-bold text-[#3B0B14] outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#1C080E] dark:text-zinc-100"
          >
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name} ({PROVIDER_LABELS[src.providerType]})
                {src.isActive ? " — [فعال فعلی]" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full sm:w-auto shrink-0">
          <Button
            variant="outline"
            size="sm"
            disabled={!selectedDropdownId || busyId !== null}
            onClick={() => {
              const target = sources.find((s) => s.id === selectedDropdownId);
              if (target) void handleTestExistingSource(target);
            }}
            className="w-full gap-1.5 text-xs whitespace-nowrap"
          >
            {busyId === selectedDropdownId ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <Play size={14} className="shrink-0" />
            )}
            <span>خواندن و پیش‌نمایش قیمت</span>
          </Button>

          <Button
            variant="default"
            size="sm"
            disabled={!selectedDropdownId || busyId !== null}
            onClick={() => void handleActivateSource(selectedDropdownId, true)}
            className="w-full gap-1.5 text-xs whitespace-nowrap bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {busyId === selectedDropdownId ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <Check size={14} className="shrink-0" />
            )}
            <span>تایید و استعلام از این API</span>
          </Button>
        </div>
      </div>

      {listError && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
          <div className="flex-1">{listError}</div>
        </div>
      )}

      {/* Detailed Available APIs Grid */}
      {expanded && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {loading ? (
            <div className="col-span-full flex items-center justify-center py-8 text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
              <Loader2 size={18} className="ml-2 animate-spin" />
              در حال دریافت لیست APIهای موجود...
            </div>
          ) : (
            sources.map((src) => {
              const isBusy = busyId === src.id;
              return (
                <div
                  key={src.id}
                  className={cn(
                    "flex flex-col justify-between rounded-2xl border p-4 transition-all",
                    src.isActive
                      ? "border-emerald-500/50 bg-emerald-50/40 shadow-xs dark:border-emerald-500/40 dark:bg-emerald-950/20"
                      : "border-[#3B0B14]/12 bg-white/90 hover:border-[#C5A059]/60 dark:border-white/10 dark:bg-zinc-900/60",
                  )}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-black text-[#3B0B14] dark:text-zinc-100 truncate">
                            {src.name}
                          </h3>
                          {src.isActive && (
                            <Badge
                              variant="success"
                              className="text-[10px] py-0"
                            >
                              فعال
                            </Badge>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-bold"
                          >
                            {PROVIDER_LABELS[src.providerType]}
                          </Badge>
                          {src.lastStatus === "ok" && (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-emerald-700 border-emerald-300 dark:text-emerald-300"
                            >
                              متصل
                            </Badge>
                          )}
                          {src.lastStatus === "error" && (
                            <Badge
                              variant="destructive"
                              className="text-[10px]"
                            >
                              خطا در آخرین تست
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="ویرایش آدرس و تنظیمات API"
                          onClick={() => openEditModal(src)}
                          disabled={isBusy}
                        >
                          <Edit3 size={14} />
                        </Button>
                        {!src.isActive && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="حذف از لیست APIها"
                            onClick={() => void handleDeleteSource(src)}
                            disabled={isBusy}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div
                      dir="ltr"
                      className="flex items-center gap-1.5 rounded-xl bg-[#FDF8F9] px-2.5 py-1.5 font-mono text-[11px] text-[#6E3A44] border border-[#3B0B14]/8 truncate dark:bg-zinc-950/60 dark:border-white/10 dark:text-zinc-300"
                      title={src.url}
                    >
                      <Globe
                        size={12}
                        className="shrink-0 text-[#8B142D] dark:text-[#DFB76C]"
                      />
                      <span className="truncate">{src.url}</span>
                    </div>

                    {src.lastSample18k > 0 && (
                      <div className="flex items-center justify-between rounded-xl bg-white/80 px-2.5 py-1.5 text-[11px] border border-[#3B0B14]/8 dark:bg-zinc-950/40 dark:border-white/5">
                        <span className="text-[#6E3A44] dark:text-zinc-400">
                          آخرین ۱۸ عیار خوانده‌شده:
                        </span>
                        <span className="font-mono font-black text-[#3B0B14] dark:text-[#DFB76C]">
                          {formatPrice(src.lastSample18k)} تومان
                        </span>
                      </div>
                    )}

                    {src.lastError && src.lastStatus === "error" && (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 line-clamp-2">
                        {src.lastError}
                      </p>
                    )}

                    {src.notes && !src.lastError && (
                      <p className="text-[11px] leading-5 text-[#6E3A44]/90 dark:text-zinc-400 line-clamp-2">
                        {src.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-[#3B0B14]/8 pt-3 dark:border-white/8">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId !== null}
                      onClick={() => void handleTestExistingSource(src)}
                      className="w-full min-w-0 gap-1.5 text-[11px]"
                    >
                      {isBusy ? (
                        <Loader2 size={13} className="animate-spin shrink-0" />
                      ) : (
                        <Activity size={13} className="shrink-0" />
                      )}
                      <span className="truncate">خواندن و پیش‌نمایش</span>
                    </Button>

                    {!src.isActive ? (
                      <Button
                        variant="default"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() => void handleActivateSource(src.id, true)}
                        className="w-full min-w-0 gap-1.5 text-[11px]"
                      >
                        {isBusy ? (
                          <Loader2 size={13} className="animate-spin shrink-0" />
                        ) : (
                          <ShieldCheck size={13} className="shrink-0" />
                        )}
                        <span className="truncate">انتخاب و تایید</span>
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() => void handleActivateSource(src.id, true)}
                        className="w-full min-w-0 gap-1.5 text-[11px]"
                      >
                        <CheckCircle2
                          size={13}
                          className="text-emerald-600 shrink-0"
                        />
                        <span className="truncate">همگام‌سازی مجدد</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Preview & Confirm Dialog (for an existing source) */}
      <Dialog
        open={Boolean(previewData)}
        onOpenChange={(open) => {
          if (!open) setPreviewData(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto dark:border-white/10 dark:bg-[#1C080E]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-black text-[#3B0B14] dark:text-zinc-100">
              <CheckCircle2 size={18} className="text-emerald-600" />
              <span>
                پیش‌نمایش قیمت‌های خوانده‌شده از «{previewData?.sourceName}»
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[#6E3A44] dark:text-zinc-400">
              زمان پاسخ: {previewData?.latencyMs} میلی‌ثانیه • در صورت تایید این
              نرخ‌ها، به عنوان قیمت رسمی سایت ذخیره و جایگزین می‌شوند.
            </DialogDescription>
          </DialogHeader>

          {previewData && (
            <div className="space-y-4">
              {previewData.gold18kPrice > 0 && (
                <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#C5A059]/30 bg-[#FDF8F9] p-3.5 sm:grid-cols-2 dark:border-[#DFB76C]/30 dark:bg-zinc-900/60">
                  <div>
                    <span className="text-[11px] text-[#6E3A44] dark:text-zinc-400">
                      نرخ فعلی طلای ۱۸ عیار در سایت:
                    </span>
                    <p className="mt-0.5 font-mono text-sm font-black text-[#3B0B14] dark:text-zinc-200">
                      {currentGold18kPrice > 0
                        ? `${formatPrice(currentGold18kPrice)} تومان`
                        : "ثبت‌نشده"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#6E3A44] dark:text-zinc-400">
                      نرخ جدید خوانده‌شده از این API:
                    </span>
                    <p className="mt-0.5 font-mono text-base font-black text-emerald-700 dark:text-emerald-400">
                      {formatPrice(previewData.gold18kPrice)} تومان
                    </p>
                  </div>
                </div>
              )}

              <div className="max-h-72 overflow-y-auto rounded-2xl border border-[#3B0B14]/10 dark:border-white/10">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#FDF8F9] text-[#6E3A44] dark:bg-zinc-900 dark:text-zinc-400">
                    <tr>
                      <th className="p-2.5 font-bold">شاخص</th>
                      <th className="p-2.5 font-bold">نماد</th>
                      <th className="p-2.5 font-bold">قیمت خوانده‌شده</th>
                      <th className="p-2.5 font-bold">ساعت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3B0B14]/8 dark:divide-white/8">
                    {previewData.items.map((item) => (
                      <tr key={item.symbol}>
                        <td className="p-2.5 font-bold text-[#3B0B14] dark:text-zinc-100">
                          {item.name}
                        </td>
                        <td className="p-2.5 font-mono text-[11px] text-[#6E3A44] dark:text-zinc-400">
                          {item.symbol}
                        </td>
                        <td className="p-2.5 font-mono font-black text-emerald-700 dark:text-emerald-400">
                          {formatPrice(item.price)} {item.unit}
                        </td>
                        <td className="p-2.5 font-mono text-[11px] text-[#6E3A44] dark:text-zinc-400">
                          {item.market_time || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <DialogFooter className="mt-2 gap-2">
            <Button
              variant="outline"
              onClick={() => setPreviewData(null)}
              disabled={confirmingPreview}
            >
              بستن بدون تغییر
            </Button>
            {previewData?.sourceId && (
              <Button
                variant="default"
                disabled={confirmingPreview}
                onClick={() => {
                  if (!previewData.sourceId) return;
                  setConfirmingPreview(true);
                  void handleActivateSource(previewData.sourceId, true);
                }}
                className="gap-2 bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                {confirmingPreview ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={14} />
                )}
                <span>تایید، انتخاب این API و اعمال روی سایت</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit + Custom Test & Confirm Dialog */}
      <Dialog
        open={editorOpen}
        onOpenChange={(open) => {
          if (!open) setEditorOpen(false);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto dark:border-white/10 dark:bg-[#1C080E]">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
              {editingSource
                ? `ویرایش منبع API: ${editingSource.name}`
                : "افزودن API جدید و خواندن قیمت"}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#6E3A44] dark:text-zinc-400">
              آدرس API دلخواه را وارد کنید، ابتدا دکمه «تست و خواندن قیمت» را
              بزنید تا نرخ‌های خوانده‌شده را ببینید، سپس تایید و فعال‌سازی کنید.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                  نام نمایشی منبع:
                </label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثلاً: API اختصاصی اتحادیه / TGJU"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                  ساختار پاسخ (مفسر):
                </label>
                <select
                  value={formProvider}
                  onChange={(e) => {
                    const next = e.target.value as GoldApiProviderType;
                    setFormProvider(next);
                    if (next === "tgju") setFormUnitScale("0.1");
                    else if (!editingSource) setFormUnitScale("1");
                  }}
                  className="h-9 w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3 text-xs font-bold text-[#3B0B14] outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="generic_json">
                    تشخیص خودکار / JSON سفارشی
                  </option>
                  <option value="tgju">TGJU (ساختار call.tgju.org)</option>
                  <option value="brsapi">BRS API (ساختار آرایه gold)</option>
                  <option value="navasan">نوسان (ساختار Navasan)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1.5 sm:col-span-3">
                <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                  آدرس کامل Endpoint (URL):
                </label>
                <Input
                  dir="ltr"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://example.com/api/gold-rates"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                  متد:
                </label>
                <select
                  value={formMethod}
                  onChange={(e) =>
                    setFormMethod(e.target.value === "POST" ? "POST" : "GET")
                  }
                  className="h-9 w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3 text-xs font-mono font-bold text-[#3B0B14] outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                  احراز هویت API:
                </label>
                <select
                  value={formAuthType}
                  onChange={(e) => {
                    const next = e.target.value as GoldApiAuthType;
                    setFormAuthType(next);
                    if (next === "query" && !formAuthParamName)
                      setFormAuthParamName("api_key");
                    if (next === "header" && !formAuthParamName)
                      setFormAuthParamName("X-API-Key");
                    if (next === "env_brs") setFormAuthParamName("key");
                  }}
                  className="h-9 w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3 text-xs font-bold text-[#3B0B14] outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="none">بدون کلید (عمومی)</option>
                  <option value="query">Query Param (?key=...)</option>
                  <option value="bearer">Bearer Token (Header)</option>
                  <option value="header">Header اختصاصی</option>
                  <option value="env_brs">کلید محیطی سرور (BRS_API_KEY)</option>
                </select>
              </div>

              {(formAuthType === "query" ||
                formAuthType === "header" ||
                formAuthType === "env_brs") && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                    {formAuthType === "header"
                      ? "نام هدر:"
                      : "نام پارامتر Query:"}
                  </label>
                  <Input
                    dir="ltr"
                    value={formAuthParamName}
                    onChange={(e) => setFormAuthParamName(e.target.value)}
                    placeholder={
                      formAuthType === "header" ? "X-API-Key" : "api_key"
                    }
                    className="font-mono text-xs"
                  />
                </div>
              )}

              {formAuthType !== "none" && (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1 text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                    <KeyRound size={12} />
                    <span>
                      کلید API
                      {editingSource?.hasApiKey
                        ? ` (فعلی: ${editingSource.apiKeyMasked})`
                        : ""}
                      :
                    </span>
                  </label>
                  <Input
                    dir="ltr"
                    type="password"
                    value={formApiKey}
                    onChange={(e) => setFormApiKey(e.target.value)}
                    placeholder={
                      editingSource?.hasApiKey
                        ? "برای حفظ کلید قبلی خالی بگذارید"
                        : "کلید یا توکن API را وارد کنید"
                    }
                    className="font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                  واحد قیمت خروجی API:
                </label>
                <select
                  value={formUnitScale}
                  onChange={(e) =>
                    setFormUnitScale(e.target.value === "0.1" ? "0.1" : "1")
                  }
                  className="h-9 w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3 text-xs font-bold text-[#3B0B14] outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="1">تومان (بدون تبدیل)</option>
                  <option value="0.1">
                    ریال ← تبدیل به تومان (تقسیم بر ۱۰)
                  </option>
                </select>
              </div>
            </div>

            {/* Advanced JSON Mapping Toggle */}
            <div className="rounded-2xl border border-[#3B0B14]/10 p-3 dark:border-white/10">
              <button
                type="button"
                onClick={() => setShowAdvancedMapping((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-bold text-[#3B0B14] dark:text-zinc-200"
              >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal
                    size={14}
                    className="text-[#8B142D] dark:text-[#DFB76C]"
                  />
                  <span>
                    تنظیم پیشرفته مسیر فیلدهای JSON (اختیاری برای APIهای سفارشی)
                  </span>
                </span>
                {showAdvancedMapping ? (
                  <ChevronUp size={15} />
                ) : (
                  <ChevronDown size={15} />
                )}
              </button>

              {showAdvancedMapping && (
                <div className="mt-3 space-y-3 border-t border-[#3B0B14]/10 pt-3 dark:border-white/10">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-400">
                      مسیر آرایه یا آبجکت پایه (dataPath - اختیاری):
                    </label>
                    <Input
                      dir="ltr"
                      value={formDataPath}
                      onChange={(e) => setFormDataPath(e.target.value)}
                      placeholder="مثلاً: data یا current یا results"
                      className="font-mono text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {MAPPING_FIELDS.map((mf) => (
                      <div key={mf.symbol} className="space-y-1">
                        <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-400">
                          {mf.label} ({mf.symbol}):
                        </label>
                        <Input
                          dir="ltr"
                          value={formSymbolMappings[mf.symbol] || ""}
                          onChange={(e) =>
                            setFormSymbolMappings((prev) => ({
                              ...prev,
                              [mf.symbol]: e.target.value,
                            }))
                          }
                          placeholder={mf.placeholder}
                          className="font-mono text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[#6E3A44] dark:text-zinc-300">
                توضیحات (اختیاری):
              </label>
              <Input
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="یادداشت کوتاه درباره این منبع نرخ..."
              />
            </div>

            {editorError && (
              <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertCircle
                  size={15}
                  className="mt-0.5 shrink-0 text-rose-600"
                />
                <span>{editorError}</span>
              </div>
            )}

            {/* Live Test Preview Result inside Editor */}
            {editorPreview && (
              <div className="space-y-2.5 rounded-2xl border border-emerald-300/70 bg-emerald-50/50 p-3.5 dark:border-emerald-800/50 dark:bg-emerald-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 size={16} />
                    <span>
                      خواندن قیمت از API موفقیت‌آمیز بود (
                      {editorPreview.latencyMs}ms)
                    </span>
                  </div>
                  {editorPreview.gold18kPrice > 0 && (
                    <Badge variant="success" className="font-mono text-xs">
                      ۱۸ عیار: {formatPrice(editorPreview.gold18kPrice)} تومان
                    </Badge>
                  )}
                </div>

                <div className="max-h-48 overflow-y-auto rounded-xl border border-emerald-200/80 bg-white dark:border-emerald-900/50 dark:bg-zinc-950/70">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-emerald-50/80 text-[#6E3A44] dark:bg-zinc-900 dark:text-zinc-400">
                      <tr>
                        <th className="p-2 font-bold">شاخص</th>
                        <th className="p-2 font-bold">نماد</th>
                        <th className="p-2 font-bold">قیمت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100 dark:divide-white/5">
                      {editorPreview.items.map((item) => (
                        <tr key={item.symbol}>
                          <td className="p-2 font-bold text-[#3B0B14] dark:text-zinc-100">
                            {item.name}
                          </td>
                          <td className="p-2 font-mono text-[11px] text-[#6E3A44] dark:text-zinc-400">
                            {item.symbol}
                          </td>
                          <td className="p-2 font-mono font-black text-emerald-700 dark:text-emerald-400">
                            {formatPrice(item.price)} {item.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {editorPreview.rawKeys.length > 0 && (
                  <details className="text-[11px] text-[#6E3A44] dark:text-zinc-400">
                    <summary className="cursor-pointer font-bold hover:underline">
                      مشاهده نمونه کلیدهای خام دریافتی از JSON (
                      {editorPreview.rawKeys.length} کلید)
                    </summary>
                    <div
                      dir="ltr"
                      className="mt-2 max-h-32 overflow-y-auto rounded-xl bg-white/90 p-2 font-mono text-[10px] border border-emerald-200/70 dark:bg-zinc-950 dark:border-white/10"
                    >
                      {editorPreview.rawKeys.map((rk) => (
                        <div key={rk.key} className="truncate">
                          <span className="font-bold text-[#8B142D] dark:text-[#DFB76C]">
                            {rk.key}
                          </span>
                          : {rk.sample}
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="mt-4 flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleTestEditorDraft()}
              disabled={editorTesting || editorSaving}
              className="gap-1.5"
            >
              {editorTesting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Play size={14} />
              )}
              <span>تست و خواندن قیمت (پیش‌نمایش)</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => void handleSaveEditor(false)}
              disabled={editorTesting || editorSaving}
            >
              {editorSaving ? (
                <Loader2 size={14} className="animate-spin ml-1" />
              ) : null}
              ذخیره در لیست
            </Button>

            <Button
              type="button"
              variant="default"
              onClick={() => void handleSaveEditor(true)}
              disabled={editorTesting || editorSaving}
              className="gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600"
            >
              {editorSaving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              <span>تایید، انتخاب و اعمال روی سایت</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
