"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Info, Loader2 } from "lucide-react";

import { ProductListHead, ProductRow } from "@/components/dashboard/menu/ProductRow";
import { SearchableSelect } from "@/components/dashboard/menu/SearchableSelect";
import { IntegrationsSectionHeader } from "@/components/dashboard/IntegrationsSectionHeader";
import { useDigitalMenuAccess } from "@/components/dashboard/menu/DigitalMenuPicker";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { useDashboardBanners } from "@/contexts/dashboard-banners";
import { ApiError } from "@/lib/api";
import { DASHBOARD_ROUTES } from "@/lib/dashboard-routes";
import {
  getUberEatsPriceBatch,
  listUberEatsProducts,
  listUberEatsSections,
  setUberEatsProductActive,
  setUberEatsSectionActive,
  updateUberEatsPrices,
  type UberEatsPriceBatch,
  type UberEatsProduct,
} from "@/lib/ubereats-api";
import { formatUberEatsAmount, UNCATEGORIZED_LABEL, UBER_EATS_SOFT_CARD_CLASS } from "@/lib/ubereats-ui";

const FETCH_PAGE_SIZE = 100;
const ALL_CATEGORIES = "__all__";
const PRODUCTS_KEY = ["ubereats-products", "all"] as const;
const SECTIONS_KEY = ["ubereats-sections"] as const;
const BATCH_POLL_ATTEMPTS = 8;
const BATCH_POLL_MS = 1500;

/** The backend pages an in-memory copy of the Uber Eats menu, so we pull it whole and filter here. */
async function listAllUberEatsProducts(): Promise<UberEatsProduct[]> {
  const first = await listUberEatsProducts("", 0, FETCH_PAGE_SIZE);
  const all = [...first.content];
  for (let page = 1; page < first.totalPages; page += 1) {
    const next = await listUberEatsProducts("", page, FETCH_PAGE_SIZE);
    all.push(...next.content);
  }
  return all;
}

/** Price changes are queued by Uber Eats; wait briefly for the batch to finish so we can report failures. */
async function updatePriceAndWait(productId: string, price: number): Promise<UberEatsPriceBatch> {
  const queued = await updateUberEatsPrices([{ productId, price }]);
  if (!queued.batchRequestId) return queued;
  let latest = queued;
  for (let attempt = 0; attempt < BATCH_POLL_ATTEMPTS; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, BATCH_POLL_MS));
    latest = await getUberEatsPriceBatch(queued.batchRequestId);
    if (latest.status && latest.status.toUpperCase() !== "IN_PROGRESS" && latest.status.toUpperCase() !== "CREATED") {
      return latest;
    }
  }
  return latest;
}

function matchesSearch(product: UberEatsProduct, needle: string) {
  if (!needle) return true;
  return [product.name, product.description, product.categoryName].some((value) =>
    value?.toLocaleLowerCase("tr").includes(needle),
  );
}

type Group = {
  key: string;
  name: string;
  sectionId: string | null;
  active: boolean;
  products: UberEatsProduct[];
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function UberEatsProductsView() {
  const { notify } = useDashboardBanners();
  const queryClient = useQueryClient();
  const { accessLoading, canUseDigitalMenu } = useDigitalMenuAccess();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const [editing, setEditing] = useState<UberEatsProduct | null>(null);

  const enabled = canUseDigitalMenu && !accessLoading;
  const productsQuery = useQuery({ queryKey: PRODUCTS_KEY, queryFn: listAllUberEatsProducts, enabled });
  const sectionsQuery = useQuery({ queryKey: SECTIONS_KEY, queryFn: listUberEatsSections, enabled });

  const allProducts = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const availableCount = allProducts.filter((product) => product.available).length;

  const allGroups = useMemo<Group[]>(() => {
    const sections = sectionsQuery.data ?? [];
    const sectionById = new Map(sections.map((section) => [section.id, section]));
    const groups = new Map<string, Group>();
    for (const product of allProducts) {
      const section = product.sectionId ? sectionById.get(product.sectionId) : undefined;
      const name = section?.name?.trim() || product.categoryName?.trim() || UNCATEGORIZED_LABEL;
      const key = product.sectionId ?? `name:${name}`;
      const group = groups.get(key);
      if (group) group.products.push(product);
      else
        groups.set(key, {
          key,
          name,
          sectionId: product.sectionId ?? null,
          active: section ? section.active : true,
          products: [product],
        });
    }
    const position = (group: Group) =>
      (group.sectionId ? sectionById.get(group.sectionId)?.position : null) ?? Number.MAX_SAFE_INTEGER;
    return [...groups.values()].sort((a, b) => position(a) - position(b));
  }, [allProducts, sectionsQuery.data]);

  const filterOptions = useMemo(
    () => [
      { value: ALL_CATEGORIES, label: `Tümü (${allProducts.length})` },
      ...allGroups.map((group) => ({ value: group.key, label: `${group.name} (${group.products.length})` })),
    ],
    [allGroups, allProducts.length],
  );

  const needle = q.trim().toLocaleLowerCase("tr");
  const visibleGroups = useMemo(
    () =>
      allGroups
        .filter((group) => category === ALL_CATEGORIES || group.key === category)
        .map((group) => ({ ...group, products: group.products.filter((product) => matchesSearch(product, needle)) }))
        .filter((group) => group.products.length > 0),
    [allGroups, category, needle],
  );
  const visibleCount = visibleGroups.reduce((sum, group) => sum + group.products.length, 0);

  const setProductCache = (productId: string, patch: Partial<UberEatsProduct>) =>
    queryClient.setQueryData<UberEatsProduct[]>(PRODUCTS_KEY, (current) =>
      current?.map((product) => (product.id === productId ? { ...product, ...patch } : product)),
    );

  const productStatusMutation = useMutation({
    mutationFn: ({ productId, active }: { productId: string; active: boolean }) =>
      setUberEatsProductActive(productId, active),
    onSuccess: (_data, { productId, active }) => {
      setProductCache(productId, { available: active });
      notify("info", active ? "Ürün satışa açıldı." : "Ürün satıştan kaldırıldı.");
    },
    onError: (error) => notify("danger", errorMessage(error, "Ürünün satış durumu değiştirilemedi.")),
  });

  const sectionStatusMutation = useMutation({
    mutationFn: ({ sectionId, active }: { sectionId: string; active: boolean }) =>
      setUberEatsSectionActive(sectionId, active),
    onSuccess: async (_data, { active }) => {
      await queryClient.invalidateQueries({ queryKey: SECTIONS_KEY });
      notify("info", active ? "Kategori satışa açıldı." : "Kategori satıştan kaldırıldı.");
    },
    onError: (error) => notify("danger", errorMessage(error, "Kategorinin satış durumu değiştirilemedi.")),
  });

  const priceMutation = useMutation({
    mutationFn: ({ productId, price }: { productId: string; price: number }) => updatePriceAndWait(productId, price),
    onSuccess: (batch, { productId, price }) => {
      setEditing(null);
      if (batch.failedItemCount > 0 || batch.failures.length > 0) {
        notify("danger", `Uber Eats fiyatı kabul etmedi: ${batch.failures.join(", ") || "bilinmeyen hata"}`);
        void queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY });
        return;
      }
      setProductCache(productId, { price });
      notify(
        "info",
        batch.status?.toUpperCase() === "COMPLETED"
          ? "Fiyat Uber Eats'te güncellendi."
          : "Fiyat güncellemesi Uber Eats'e iletildi; birkaç dakika içinde yansır.",
      );
    },
    onError: (error) => notify("danger", errorMessage(error, "Fiyat güncellenemedi.")),
  });

  return (
    <div className="space-y-6 animate-fade-in">
      <Link
        href={DASHBOARD_ROUTES.uberEats}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Uber Eats
      </Link>

      <IntegrationsSectionHeader
        pageTitle="Ürünler"
        pageDescription="Uber Eats menünüzdeki ürünler; satış durumu ve fiyatları buradan yönetin"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className={`${UBER_EATS_SOFT_CARD_CLASS} p-6`}>
          <p className="text-xs text-muted-foreground">Toplam ürün</p>
          <p className="mt-1 text-xl font-semibold">{allProducts.length}</p>
        </div>
        <div className={`${UBER_EATS_SOFT_CARD_CLASS} p-6`}>
          <p className="text-xs text-muted-foreground">Satışta</p>
          <p className="mt-1 text-xl font-semibold">{availableCount}</p>
        </div>
        <div className={`${UBER_EATS_SOFT_CARD_CLASS} p-6`}>
          <p className="text-xs text-muted-foreground">Kategori</p>
          <p className="mt-1 text-xl font-semibold">{allGroups.length}</p>
        </div>
      </div>

      <div className="flex gap-2 rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Uber Eats, entegrasyonlara ürün veya kategori ekleme, silme ve ad, açıklama, görsel değiştirme izni vermiyor.
          Buradan ürünleri ve kategorileri satışa açıp kapatabilir, fiyatları güncelleyebilirsiniz.
        </p>
      </div>

      <div className={`${UBER_EATS_SOFT_CARD_CLASS} space-y-4 p-4 sm:p-5`}>
        <div className="grid w-full gap-3 sm:flex sm:flex-wrap sm:items-end sm:gap-2">
          <div className="flex w-full flex-col gap-1.5 sm:min-w-[180px] sm:max-w-xs sm:flex-1 sm:flex-row sm:items-center sm:gap-2">
            <Label className="shrink-0 text-xs text-muted-foreground sm:whitespace-nowrap">Ürün ara</Label>
            <Input
              className="h-9 w-full"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Ürün adına göre ara..."
            />
          </div>
          <div className="flex w-full flex-col gap-1.5 sm:min-w-[220px] sm:max-w-sm sm:flex-1 sm:flex-row sm:items-center sm:gap-2">
            <Label className="shrink-0 text-xs text-muted-foreground sm:whitespace-nowrap">Kategori filtresi</Label>
            <SearchableSelect
              className="h-9 w-full"
              value={category}
              onValueChange={setCategory}
              options={filterOptions}
              placeholder="Kategori seçin"
              searchPlaceholder="Kategori ara..."
            />
          </div>
        </div>

        {productsQuery.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Ürünler yükleniyor…
          </div>
        ) : productsQuery.isError ? (
          <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-destructive">
            {errorMessage(productsQuery.error, "Ürünler alınamadı. Önce restoran bağlayın.")}
          </div>
        ) : visibleCount === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Bu filtrede ürün yok.</p>
        ) : (
          <div className="-mx-4 border-y border-border sm:-mx-5">
            <ProductListHead showPlacement={false} />
            {visibleGroups.map((group) => (
              <section key={group.key} aria-label={group.name}>
                <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-3 py-2 lg:px-4">
                  <h2 className="min-w-0 truncate text-sm font-semibold text-foreground">
                    {group.name}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">{group.products.length} ürün</span>
                    {!group.active ? (
                      <span className="ml-2 text-xs font-normal text-destructive">Satışta değil</span>
                    ) : null}
                  </h2>
                  {group.sectionId ? (
                    <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      Kategori satışta
                      <Switch
                        checked={group.active}
                        disabled={sectionStatusMutation.isPending}
                        onCheckedChange={(checked) =>
                          sectionStatusMutation.mutate({ sectionId: group.sectionId as string, active: checked })
                        }
                        aria-label={`${group.name} kategorisini satışa aç veya kapat`}
                      />
                    </label>
                  ) : null}
                </div>
                <ul className="divide-y divide-border border-b border-border last:border-b-0">
                  {group.products.map((product) => (
                    <ProductRow
                      key={product.id}
                      name={product.name || "İsimsiz ürün"}
                      imageUrl={product.imageUrl}
                      onEdit={() => setEditing(product)}
                      category={group.name}
                      price={
                        product.price != null ? formatUberEatsAmount(product.price, product.currency ?? "TRY") : null
                      }
                      available={product.available}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        {!productsQuery.isLoading && allProducts.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            {visibleCount === allProducts.length
              ? `Toplam ${allProducts.length} ürün`
              : `${allProducts.length} üründen ${visibleCount} tanesi gösteriliyor`}
          </p>
        ) : null}
      </div>

      <ProductSaleDialog
        product={editing}
        statusBusy={productStatusMutation.isPending}
        priceBusy={priceMutation.isPending}
        onClose={() => setEditing(null)}
        onToggle={(active) => {
          if (!editing) return;
          productStatusMutation.mutate({ productId: editing.id, active });
          setEditing({ ...editing, available: active });
        }}
        onSavePrice={(price) => editing && priceMutation.mutate({ productId: editing.id, price })}
      />
    </div>
  );
}

function ProductSaleDialog({
  product,
  statusBusy,
  priceBusy,
  onClose,
  onToggle,
  onSavePrice,
}: {
  product: UberEatsProduct | null;
  statusBusy: boolean;
  priceBusy: boolean;
  onClose: () => void;
  onToggle: (active: boolean) => void;
  onSavePrice: (price: number) => void;
}) {
  return (
    <Dialog open={product != null} onOpenChange={(next) => (!next && !priceBusy ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        {product ? (
          <ProductSaleForm
            key={product.id}
            product={product}
            statusBusy={statusBusy}
            priceBusy={priceBusy}
            onClose={onClose}
            onToggle={onToggle}
            onSavePrice={onSavePrice}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ProductSaleForm({
  product,
  statusBusy,
  priceBusy,
  onClose,
  onToggle,
  onSavePrice,
}: {
  product: UberEatsProduct;
  statusBusy: boolean;
  priceBusy: boolean;
  onClose: () => void;
  onToggle: (active: boolean) => void;
  onSavePrice: (price: number) => void;
}) {
  const [priceText, setPriceText] = useState(product.price != null ? String(product.price) : "");
  const price = Number(priceText.replace(",", "."));
  const priceValid = priceText.trim() !== "" && Number.isFinite(price) && price >= 0;
  const priceChanged = priceValid && price !== product.price;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{product.name || "İsimsiz ürün"}</DialogTitle>
        <DialogDescription>{product.description || product.categoryName || "Uber Eats ürünü"}</DialogDescription>
      </DialogHeader>

      <div className="space-y-5">
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-sm">
          <span>
            <span className="font-medium text-foreground">Satışta</span>
            <span className="block text-xs text-muted-foreground">Kapalıyken müşteriler bu ürünü sipariş edemez.</span>
          </span>
          <span className="flex items-center gap-2">
            {statusBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <Switch checked={product.available} disabled={statusBusy} onCheckedChange={onToggle} />
          </span>
        </label>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Fiyat (TL)</Label>
          <Input
            inputMode="decimal"
            value={priceText}
            onChange={(event) => setPriceText(event.target.value)}
            placeholder="Örn. 149,90"
          />
          <p className="text-xs text-muted-foreground">Uber Eats fiyat değişikliklerini sıraya alır; birkaç saniye sürebilir.</p>
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={priceBusy}>
          Kapat
        </Button>
        <Button onClick={() => onSavePrice(price)} disabled={!priceChanged || priceBusy}>
          {priceBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Fiyatı kaydet
        </Button>
      </DialogFooter>
    </>
  );
}
