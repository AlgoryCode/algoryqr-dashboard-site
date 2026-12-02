"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, Loader2 } from "lucide-react";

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
import { DateRangeFilter, type DateRangeValue } from "@/components/ui/date-range-filter";
import { IntegrationsSectionHeader } from "@/components/dashboard/IntegrationsSectionHeader";
import { PrintOrderButton } from "@/components/dashboard/PrintOrderButton";
import { useDigitalMenuAccess } from "@/components/dashboard/menu/DigitalMenuPicker";
import { useDashboardBanners } from "@/contexts/dashboard-banners";
import { ApiError } from "@/lib/api";
import { DASHBOARD_ROUTES } from "@/lib/dashboard-routes";
import {
  acceptUberEatsOrder,
  cancelUberEatsOrder,
  deliveredUberEatsOrder,
  listUberEatsOrders,
  readyUberEatsOrder,
  rejectUberEatsOrder,
  shippedUberEatsOrder,
  syncUberEatsOrders,
  UBER_EATS_CANCEL_REASONS,
  type UberEatsCancelPayload,
  type UberEatsOrder,
} from "@/lib/ubereats-api";
import {
  deliveryTypeLabel,
  displayValue,
  formatOrderReference,
  formatUberEatsAmount,
  formatUberEatsDateTime,
  orderStage,
  packageStatusClass,
  packageStatusLabel,
  paymentMethodLabel,
  UBER_EATS_SOFT_CARD_CLASS,
  UBER_EATS_SOFT_FIELD_CLASS,
} from "@/lib/ubereats-ui";

const STATUS_FILTERS = [
  { value: "", label: "Tüm durumlar" },
  { value: "Created", label: "Yeni sipariş" },
  { value: "Accepted", label: "Kabul edildi" },
  { value: "Prepared", label: "Hazır" },
  { value: "Shipped", label: "Yolda" },
  { value: "Delivered", label: "Teslim edildi" },
  { value: "Rejected", label: "Reddedildi" },
  { value: "Cancelled", label: "İptal edildi" },
] as const;

const PREPARATION_MINUTES = [10, 15, 20, 25, 30, 40, 45, 60, 90] as const;

type OrderAction =
  | { kind: "accept"; preparationMinutes: number }
  | { kind: "reject" | "cancel"; payload: UberEatsCancelPayload }
  | { kind: "ready" | "shipped" | "delivered" };

const ACTION_DONE_MESSAGE: Record<OrderAction["kind"], string> = {
  accept: "Sipariş kabul edildi.",
  reject: "Sipariş reddedildi.",
  cancel: "İptal Uber Eats'e iletildi.",
  ready: "Sipariş hazır olarak işaretlendi.",
  shipped: "Sipariş yola çıktı olarak işaretlendi.",
  delivered: "Sipariş teslim edildi olarak işaretlendi.",
};

/** The restaurant carries the order itself (own courier or customer pickup), so it moves it to the end. */
function isOwnCourier(order: UberEatsOrder) {
  return order.deliveryModel?.toUpperCase() === "STORE";
}

function createDefaultDateRange(): DateRangeValue {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 29);
  const pad = (value: number) => String(value).padStart(2, "0");
  const format = (date: Date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return { from: format(from), to: format(today) };
}

function formatDateRangeLabel(from: string, to: string): string {
  if (!from && !to) return "seçili dönem";
  if (from && to) return `${from} – ${to}`;
  return from || to;
}

type UberEatsOrdersViewProps = {
  backHref?: string;
};

export default function UberEatsOrdersView({ backHref }: UberEatsOrdersViewProps) {
  const { notify } = useDashboardBanners();
  const queryClient = useQueryClient();
  const { accessLoading, canUseDigitalMenu } = useDigitalMenuAccess();
  const [status, setStatus] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>(createDefaultDateRange);
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [acceptTarget, setAcceptTarget] = useState<UberEatsOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ order: UberEatsOrder; kind: "reject" | "cancel" } | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["ubereats-orders", status, dateRange.from, dateRange.to, page],
    queryFn: () =>
      listUberEatsOrders(status, page, {
        from: dateRange.from || undefined,
        to: dateRange.to || undefined,
      }),
    enabled: canUseDigitalMenu && !accessLoading,
  });

  const syncMutation = useMutation({
    mutationFn: () =>
      syncUberEatsOrders({
        from: dateRange.from || undefined,
        to: dateRange.to || undefined,
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["ubereats-orders"] });
      const rangeLabel =
        result.from && result.to
          ? `${result.from} – ${result.to}`
          : formatDateRangeLabel(dateRange.from, dateRange.to);
      notify("info", `Senkron tamamlandı. ${result.upserted} sipariş güncellendi (${rangeLabel}).`);
    },
    onError: (error) => {
      notify("danger", error instanceof ApiError ? error.message : "Siparişler senkronize edilemedi.");
    },
  });

  const actionMutation = useMutation({
    mutationFn: async ({ orderId, action }: { orderId: number; action: OrderAction }) => {
      switch (action.kind) {
        case "accept":
          return acceptUberEatsOrder(orderId, action.preparationMinutes);
        case "reject":
          return rejectUberEatsOrder(orderId, action.payload);
        case "cancel":
          return cancelUberEatsOrder(orderId, action.payload);
        case "ready":
          return readyUberEatsOrder(orderId);
        case "shipped":
          return shippedUberEatsOrder(orderId);
        case "delivered":
          return deliveredUberEatsOrder(orderId);
      }
    },
    onSuccess: async (_order, variables) => {
      setAcceptTarget(null);
      setCancelTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["ubereats-orders"] });
      notify("info", ACTION_DONE_MESSAGE[variables.action.kind]);
    },
    onError: (error) => {
      notify("danger", error instanceof ApiError ? error.message : "Sipariş güncellenemedi.");
    },
  });

  const orders = ordersQuery.data?.content ?? [];
  const totalPages = ordersQuery.data?.totalPages ?? 0;
  const totalElements = ordersQuery.data?.totalElements ?? 0;

  const statusCounts = useMemo(() => {
    const counts = { new: 0, active: 0, done: 0 };
    for (const order of orders) {
      const normalized = order.packageStatus?.trim().toLowerCase().replace(/[\s_-]+/g, "") ?? "";
      const stage = orderStage(normalized);
      if (stage === "new") counts.new += 1;
      else if (stage === "done") counts.done += 1;
      else counts.active += 1;
    }
    return counts;
  }, [orders]);

  return (
    <div className="space-y-6 animate-fade-in">
      <Link
        href={backHref ?? DASHBOARD_ROUTES.integrations}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {backHref ? "Sipariş yönetimi" : "Entegrasyonlar"}
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <IntegrationsSectionHeader
          pageTitle="Siparişler"
          pageDescription="Uber Eats sipariş takibi"
        />
        <div className="flex shrink-0 flex-wrap gap-2 lg:pt-8">
          <Button
            variant="secondary"
            disabled={!canUseDigitalMenu || syncMutation.isPending}
            onClick={() => syncMutation.mutate()}
          >
            {syncMutation.isPending ? "Senkronize ediliyor..." : "Uber Eats'ten senkronize et"}
          </Button>
          <Button asChild variant="outline">
            <Link href={DASHBOARD_ROUTES.uberEats}>Bağlantı</Link>
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Liste yerel veritabanındaki senkronize siparişleri gösterir. Tarih aralığını seçin, ardından
        &quot;Uber Eats&apos;ten senkronize et&quot; ile o dönemin siparişlerini çekin.
      </p>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className={`${UBER_EATS_SOFT_CARD_CLASS} p-6`}>
          <p className="text-xs text-muted-foreground">Bu sayfada yeni</p>
          <p className="mt-1 text-xl font-semibold">{statusCounts.new}</p>
        </div>
        <div className={`${UBER_EATS_SOFT_CARD_CLASS} p-6`}>
          <p className="text-xs text-muted-foreground">İşlemde</p>
          <p className="mt-1 text-xl font-semibold">{statusCounts.active}</p>
        </div>
        <div className={`${UBER_EATS_SOFT_CARD_CLASS} p-6`}>
          <p className="text-xs text-muted-foreground">Seçili dönemde toplam</p>
          <p className="mt-1 text-xl font-semibold">{totalElements}</p>
        </div>
      </div>

      <div className={`${UBER_EATS_SOFT_CARD_CLASS} p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
          <DateRangeFilter
            className="min-w-0 flex-1"
            value={dateRange}
            onChange={(next) => {
              setDateRange(next);
              setPage(0);
            }}
          />
          <div className="flex min-w-[180px] flex-1 flex-col gap-2">
            <label className="text-xs leading-4 text-muted-foreground">Durum</label>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(0);
              }}
            >
              {STATUS_FILTERS.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {ordersQuery.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Siparişler yükleniyor…
          </div>
        ) : ordersQuery.isError ? (
          <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-destructive">
            Siparişler alınamadı. Önce restoran bağlayın.
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            Bu filtrelerle sipariş yok.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                open={openId === order.id}
                onToggle={() => setOpenId((current) => (current === order.id ? null : order.id))}
                busy={actionMutation.isPending}
                onAccept={() => setAcceptTarget(order)}
                onCancel={(kind) => setCancelTarget({ order, kind })}
                onStep={(kind) => actionMutation.mutate({ orderId: order.id, action: { kind } })}
              />
            ))}
          </div>
        )}

        {totalPages > 1 ? (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/60 pt-4">
            <p className="text-xs text-muted-foreground">
              Sayfa {page + 1} / {totalPages}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((prev) => prev - 1)}>
                Önceki
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((prev) => prev + 1)}
              >
                Sonraki
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <AcceptDialog
        order={acceptTarget}
        busy={actionMutation.isPending}
        onClose={() => setAcceptTarget(null)}
        onConfirm={(preparationMinutes) =>
          acceptTarget &&
          actionMutation.mutate({ orderId: acceptTarget.id, action: { kind: "accept", preparationMinutes } })
        }
      />
      <CancelDialog
        target={cancelTarget}
        busy={actionMutation.isPending}
        onClose={() => setCancelTarget(null)}
        onConfirm={(payload) =>
          cancelTarget &&
          actionMutation.mutate({ orderId: cancelTarget.order.id, action: { kind: cancelTarget.kind, payload } })
        }
      />
    </div>
  );
}

function AcceptDialog({
  order,
  busy,
  onClose,
  onConfirm,
}: {
  order: UberEatsOrder | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (preparationMinutes: number) => void;
}) {
  const [minutes, setMinutes] = useState(20);
  return (
    <Dialog open={order != null} onOpenChange={(next) => (!next && !busy ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Siparişi kabul et</DialogTitle>
          <DialogDescription>
            {order ? orderDisplayReference(order) : ""} · Hazırlık süresi müşteriye ve kuryeye bildirilir.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Hazırlık süresi</p>
          <div className="flex flex-wrap gap-2">
            {PREPARATION_MINUTES.map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={minutes === value ? "default" : "outline"}
                onClick={() => setMinutes(value)}
              >
                {value} dk
              </Button>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Vazgeç
          </Button>
          <Button onClick={() => onConfirm(minutes)} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Kabul et
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({
  target,
  busy,
  onClose,
  onConfirm,
}: {
  target: { order: UberEatsOrder; kind: "reject" | "cancel" } | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (payload: UberEatsCancelPayload) => void;
}) {
  const order = target?.order ?? null;
  const [reasonId, setReasonId] = useState<number | null>(null);
  const [selectedLines, setSelectedLines] = useState<number[]>([]);
  const reasons = UBER_EATS_CANCEL_REASONS.filter((reason) => !reason.ownCourierOnly || (order && isOwnCourier(order)));
  const cancellableLines = (order?.items ?? [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => (item.packageItemIds?.length ?? 0) > 0);
  const isReject = target?.kind === "reject";

  const close = () => {
    if (busy) return;
    setReasonId(null);
    setSelectedLines([]);
    onClose();
  };

  const submit = () => {
    if (reasonId == null || !order) return;
    const packageItemIds = selectedLines.flatMap((index) => order.items[index]?.packageItemIds ?? []);
    onConfirm({ reasonId, packageItemIds });
    setReasonId(null);
    setSelectedLines([]);
  };

  return (
    <Dialog open={target != null} onOpenChange={(next) => (!next ? close() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isReject ? "Siparişi reddet" : "Siparişi iptal et"}</DialogTitle>
          <DialogDescription>
            {order ? orderDisplayReference(order) : ""} · Neden Uber Eats&apos;e iletilir, müşteriye bildirim gider.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Neden</p>
            <div className="grid gap-2">
              {reasons.map((reason) => (
                <label
                  key={reason.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                    reasonId === reason.id ? "border-foreground" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="ubereats-cancel-reason"
                    className="accent-foreground"
                    checked={reasonId === reason.id}
                    onChange={() => setReasonId(reason.id)}
                  />
                  {reason.label}
                </label>
              ))}
            </div>
          </div>

          {!isReject && cancellableLines.length > 1 ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Sadece bazı ürünleri iptal etmek için seçin. Hiçbirini seçmezseniz siparişin tamamı iptal edilir.
              </p>
              <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                {cancellableLines.map(({ item, index }) => (
                  <label key={index} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
                    <Checkbox
                      checked={selectedLines.includes(index)}
                      onCheckedChange={(checked) =>
                        setSelectedLines((current) =>
                          checked === true ? [...current, index] : current.filter((value) => value !== index),
                        )
                      }
                    />
                    {item.packageItemIds?.length ?? item.quantity}× {item.productName || "Ürün"}
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>
            Vazgeç
          </Button>
          <Button variant="destructive" onClick={submit} disabled={busy || reasonId == null}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isReject ? "Reddet" : selectedLines.length > 0 ? "Seçilenleri iptal et" : "Siparişi iptal et"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function orderDisplayReference(order: UberEatsOrder): string {
  if (order.orderNumber?.trim()) {
    return order.orderNumber.trim();
  }
  return formatOrderReference(order.externalOrderId);
}

function OrderCard({
  order,
  open,
  onToggle,
  busy,
  onAccept,
  onCancel,
  onStep,
}: {
  order: UberEatsOrder;
  open: boolean;
  onToggle: () => void;
  busy: boolean;
  onAccept: () => void;
  onCancel: (kind: "reject" | "cancel") => void;
  onStep: (kind: "ready" | "shipped" | "delivered") => void;
}) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const stage = orderStage(order.packageStatus);
  const ownCourier = isOwnCourier(order);
  const pickup = order.storePickup === true;

  return (
    <article className={`${UBER_EATS_SOFT_CARD_CLASS} overflow-hidden`}>
      <button
        type="button"
        className="flex w-full items-start gap-4 p-4 text-left sm:p-5"
        onClick={onToggle}
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-foreground">{orderDisplayReference(order)}</p>
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-medium uppercase tracking-wide ${packageStatusClass(order.packageStatus)}`}
            >
              {packageStatusLabel(order.packageStatus)}
            </span>
          </div>
          <p className="text-sm text-foreground">{order.customerName || "Müşteri bilgisi yok"}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>{formatUberEatsDateTime(order.packageCreatedAt)}</span>
            <span>{itemCount} ürün</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <p className="text-base font-semibold text-foreground">
            {formatUberEatsAmount(order.totalAmount, order.currency ?? "TRY")}
          </p>
          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {open ? (
        <div className="space-y-4 border-t border-border px-4 pb-5 pt-4 sm:px-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <DetailField label="Sipariş no" value={displayValue(order.orderNumber ?? order.externalOrderId)} />
            <DetailField label="Paket no" value={displayValue(order.externalOrderId)} />
            <DetailField label="Teslimat tipi" value={deliveryTypeLabel(order.deliveryType)} />
            <DetailField label="Ödeme yöntemi" value={paymentMethodLabel(order.paymentMethod)} />
            <DetailField
              label="Müşteriyi ara"
              value={
                order.callCenterPhone && order.customerPinCode
                  ? `${order.callCenterPhone} → kod ${order.customerPinCode}`
                  : displayValue(order.callCenterPhone ?? order.customerPhone)
              }
            />
            <DetailField label="Adres" value={displayValue(order.deliveryAddress)} className="sm:col-span-2" />
          </div>

          {order.note ? (
            <div className={UBER_EATS_SOFT_FIELD_CLASS}>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Sipariş notu</p>
              <p className="mt-0.5 text-sm text-foreground">{order.note}</p>
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Detay ürünler</p>
            {order.items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                Ürün detayı bulunamadı.
              </div>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {order.items.map((item, index) => {
                  const detail = item.detail || item.options;
                  return (
                    <li
                      key={`${item.productId ?? index}`}
                      className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">
                          {item.quantity}× {item.productName || "Ürün"}
                        </p>
                        {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
                      </div>
                      {item.unitPrice != null ? (
                        <p className="shrink-0 text-muted-foreground">
                          {formatUberEatsAmount(item.unitPrice, order.currency ?? "TRY")}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <PrintOrderButton kind="marketplace" source="UBER_EATS" order={order} />
            {stage === "new" ? (
              <>
                <Button size="sm" disabled={busy} onClick={onAccept}>
                  Kabul et
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => onCancel("reject")}>
                  Reddet
                </Button>
              </>
            ) : null}
            {stage === "preparing" ? (
              <Button size="sm" disabled={busy} onClick={() => onStep("ready")}>
                Hazır
              </Button>
            ) : null}
            {stage === "ready" && ownCourier && !pickup ? (
              <Button size="sm" disabled={busy} onClick={() => onStep("shipped")}>
                Yola çıktı
              </Button>
            ) : null}
            {(stage === "onTheWay" || (stage === "ready" && pickup)) && ownCourier ? (
              <Button size="sm" disabled={busy} onClick={() => onStep("delivered")}>
                Teslim edildi
              </Button>
            ) : null}
            {stage === "preparing" || stage === "ready" ? (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onCancel("cancel")}>
                İptal et
              </Button>
            ) : null}
          </div>
          {stage === "ready" && !ownCourier ? (
            <p className="text-xs text-muted-foreground">
              Bu siparişi Uber Eats kuryesi alacak; yola çıkma ve teslim adımlarını kurye ilerletir.
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function DetailField({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={`${UBER_EATS_SOFT_FIELD_CLASS} ${className ?? ""}`}>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}
