"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Loader2 } from "lucide-react";

import { SearchableMultiSelect } from "@/components/dashboard/menu/SearchableMultiSelect";
import { SearchableSelect } from "@/components/dashboard/menu/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SlidingTabSelect } from "@/components/ui/sliding-tab-select";
import { useDashboardBanners } from "@/contexts/dashboard-banners";
import { useMenuProducts, invalidateMenuProducts } from "@/hooks/use-menu-products";
import {
  applyBulkPriceRequest,
  previewBulkPriceRequest,
  type BulkPriceDirection,
  type BulkPriceMode,
  type BulkPriceRequestBody,
  type BulkPriceResponse,
  type BulkPriceRounding,
  type BulkPriceScope,
  type MainCategoryApiItem,
} from "@/lib/api";

type BulkPriceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  menuId: number;
  qrId?: number | null;
  categories: MainCategoryApiItem[];
};

const ROUNDING_OPTIONS: Array<{ value: BulkPriceRounding; label: string }> = [
  { value: "NONE", label: "Yuvarlama yok" },
  { value: "ONE", label: "En yakın 1 TL" },
  { value: "FIVE", label: "En yakın 5 TL" },
  { value: "NINETY", label: ",90 ile bitsin" },
];

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("tr-TR", { style: "currency", currency: currency || "TRY" }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function BulkPriceDialog({ open, onOpenChange, menuId, qrId, categories }: BulkPriceDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useDashboardBanners();
  const productsQuery = useMenuProducts(menuId, open);

  const [scope, setScope] = useState<BulkPriceScope>("ALL");
  const [categoryValues, setCategoryValues] = useState<string[]>([]);
  const [productValues, setProductValues] = useState<string[]>([]);
  const [direction, setDirection] = useState<BulkPriceDirection>("INCREASE");
  const [mode, setMode] = useState<BulkPriceMode>("PERCENT");
  const [valueText, setValueText] = useState("");
  const [rounding, setRounding] = useState<BulkPriceRounding>("NONE");
  const [includeOptions, setIncludeOptions] = useState(false);
  const [preview, setPreview] = useState<BulkPriceResponse | null>(null);
  const [busy, setBusy] = useState<"preview" | "apply" | null>(null);

  // Any change to the form invalidates the preview, so apply always matches what was shown.
  useEffect(() => {
    setPreview(null);
  }, [scope, categoryValues, productValues, direction, mode, valueText, rounding, includeOptions]);

  const categoryOptions = useMemo(
    () =>
      categories.flatMap((main) => [
        { value: `m:${main.id}`, label: `${main.name} (tümü)` },
        ...(main.subs ?? []).map((sub) => ({ value: `s:${sub.id}`, label: `${main.name} / ${sub.name}` })),
      ]),
    [categories],
  );
  const productOptions = useMemo(
    () => (productsQuery.data ?? []).map((p) => ({ value: String(p.productId), label: p.name })),
    [productsQuery.data],
  );

  const value = Number(valueText.replace(",", "."));
  const valueValid = Number.isFinite(value) && value > 0;
  const scopeValid =
    scope === "ALL" ||
    (scope === "CATEGORIES" && categoryValues.length > 0) ||
    (scope === "PRODUCTS" && productValues.length > 0);

  const buildPayload = (): BulkPriceRequestBody => ({
    scope,
    mainCategoryIds:
      scope === "CATEGORIES"
        ? categoryValues.filter((v) => v.startsWith("m:")).map((v) => Number(v.slice(2)))
        : undefined,
    subCategoryIds:
      scope === "CATEGORIES"
        ? categoryValues.filter((v) => v.startsWith("s:")).map((v) => Number(v.slice(2)))
        : undefined,
    productIds: scope === "PRODUCTS" ? productValues.map(Number) : undefined,
    direction,
    mode,
    value,
    rounding,
    includeOptions: mode === "PERCENT" && includeOptions,
  });

  const reset = () => {
    setScope("ALL");
    setCategoryValues([]);
    setProductValues([]);
    setDirection("INCREASE");
    setMode("PERCENT");
    setValueText("");
    setRounding("NONE");
    setIncludeOptions(false);
    setPreview(null);
  };

  const close = () => {
    if (busy) return;
    reset();
    onOpenChange(false);
  };

  const runPreview = async () => {
    setBusy("preview");
    try {
      setPreview(await previewBulkPriceRequest(menuId, buildPayload()));
    } catch (error) {
      notify("danger", error instanceof Error ? error.message : "Önizleme alınamadı.");
    } finally {
      setBusy(null);
    }
  };

  const runApply = async () => {
    setBusy("apply");
    try {
      const result = await applyBulkPriceRequest(menuId, buildPayload());
      const optionNote = result.optionCount > 0 ? `, ${result.optionCount} seçenek` : "";
      notify("info", `${result.productCount} ürünün fiyatı güncellendi${optionNote}.`);
      await invalidateMenuProducts(queryClient, menuId, qrId ?? undefined);
      setBusy(null);
      reset();
      onOpenChange(false);
    } catch (error) {
      notify("danger", error instanceof Error ? error.message : "Fiyatlar güncellenemedi.");
      setBusy(null);
    }
  };

  const changedItems = preview?.items.filter((item) => item.oldPrice !== item.newPrice) ?? [];

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Toplu fiyat güncelle</DialogTitle>
          <DialogDescription>
            Seçtiğiniz ürünlere zam veya indirim uygulayın. Kaydetmeden önce yeni fiyatları görürsünüz.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Kapsam</Label>
            <SlidingTabSelect
              size="sm"
              value={scope}
              onValueChange={(next) => setScope(next as BulkPriceScope)}
              items={[
                { value: "ALL", label: "Tüm menü" },
                { value: "CATEGORIES", label: "Kategoriler" },
                { value: "PRODUCTS", label: "Seçili ürünler" },
              ]}
            />
          </div>

          {scope === "CATEGORIES" ? (
            <SearchableMultiSelect
              values={categoryValues}
              onValuesChange={setCategoryValues}
              options={categoryOptions}
              placeholder="Kategori seçin"
              searchPlaceholder="Kategori ara..."
            />
          ) : null}
          {scope === "PRODUCTS" ? (
            <SearchableMultiSelect
              values={productValues}
              onValuesChange={setProductValues}
              options={productOptions}
              placeholder={productsQuery.isLoading ? "Ürünler yükleniyor..." : "Ürün seçin"}
              searchPlaceholder="Ürün ara..."
              disabled={productsQuery.isLoading}
            />
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">İşlem</Label>
              <SlidingTabSelect
                size="sm"
                value={direction}
                onValueChange={(next) => setDirection(next as BulkPriceDirection)}
                items={[
                  { value: "INCREASE", label: "Zam" },
                  { value: "DECREASE", label: "İndirim" },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Tür</Label>
              <SlidingTabSelect
                size="sm"
                value={mode}
                onValueChange={(next) => setMode(next as BulkPriceMode)}
                items={[
                  { value: "PERCENT", label: "Yüzde (%)" },
                  { value: "AMOUNT", label: "Tutar (TL)" },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                {mode === "PERCENT" ? "Oran (%)" : "Tutar (TL)"}
              </Label>
              <Input
                className="h-9"
                inputMode="decimal"
                value={valueText}
                onChange={(event) => setValueText(event.target.value)}
                placeholder={mode === "PERCENT" ? "Örn. 10" : "Örn. 5"}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Yuvarlama</Label>
              <SearchableSelect
                className="h-9 w-full"
                value={rounding}
                onValueChange={(next) => setRounding(next as BulkPriceRounding)}
                options={ROUNDING_OPTIONS}
              />
            </div>
          </div>

          {mode === "PERCENT" ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={includeOptions} onCheckedChange={(next) => setIncludeOptions(next === true)} />
              Seçenek fiyat farklarına da uygula
            </label>
          ) : null}

          {preview ? (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <p className="text-sm font-medium">
                {changedItems.length} ürünün fiyatı değişecek
                {preview.optionCount > 0 ? `, ${preview.optionCount} seçenek güncellenecek` : ""}.
              </p>
              {preview.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">Bu kapsamda fiyatı olan ürün yok.</p>
              ) : (
                <ul className="max-h-64 divide-y divide-border overflow-y-auto text-sm">
                  {preview.items.map((item) => (
                    <li key={item.productId} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="min-w-0 truncate">{item.name}</span>
                      <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                        <span className="text-muted-foreground">{formatMoney(item.oldPrice, item.currency)}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="font-medium">{formatMoney(item.newPrice, item.currency)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy != null}>
            Vazgeç
          </Button>
          {preview ? (
            <Button onClick={() => void runApply()} disabled={busy != null || changedItems.length === 0}>
              {busy === "apply" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Uygula
            </Button>
          ) : (
            <Button onClick={() => void runPreview()} disabled={busy != null || !valueValid || !scopeValid}>
              {busy === "preview" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Önizle
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
