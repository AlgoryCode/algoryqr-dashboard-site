"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";

import { IntegrationsSectionHeader } from "@/components/dashboard/IntegrationsSectionHeader";
import { useDigitalMenuAccess } from "@/components/dashboard/menu/DigitalMenuPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useDashboardBanners } from "@/contexts/dashboard-banners";
import { ApiError } from "@/lib/api";
import { DASHBOARD_ROUTES } from "@/lib/dashboard-routes";
import {
  getUberEatsStore,
  setUberEatsDeliveryTime,
  setUberEatsStoreOpen,
  setUberEatsWorkingHours,
  type UberEatsDay,
  type UberEatsStore,
  type UberEatsWorkingHour,
} from "@/lib/ubereats-api";
import { UBER_EATS_SOFT_CARD_CLASS } from "@/lib/ubereats-ui";

const DAYS: Array<{ value: UberEatsDay; label: string }> = [
  { value: "MONDAY", label: "Pazartesi" },
  { value: "TUESDAY", label: "Salı" },
  { value: "WEDNESDAY", label: "Çarşamba" },
  { value: "THURSDAY", label: "Perşembe" },
  { value: "FRIDAY", label: "Cuma" },
  { value: "SATURDAY", label: "Cumartesi" },
  { value: "SUNDAY", label: "Pazar" },
];

const STORE_QUERY_KEY = ["ubereats-store"] as const;

type HourRow = { dayOfWeek: UberEatsDay; openingTime: string; closingTime: string };

/** "HH:mm:ss" from Uber Eats → "HH:mm" for a time input. */
function shortTime(value: string) {
  return value.slice(0, 5);
}

function toRows(hours: UberEatsWorkingHour[]): HourRow[] {
  return hours.map((hour) => ({
    dayOfWeek: hour.dayOfWeek,
    openingTime: shortTime(hour.openingTime),
    closingTime: shortTime(hour.closingTime),
  }));
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

export default function UberEatsStoreView() {
  const { notify } = useDashboardBanners();
  const queryClient = useQueryClient();
  const { accessLoading, canUseDigitalMenu } = useDigitalMenuAccess();

  const storeQuery = useQuery({
    queryKey: STORE_QUERY_KEY,
    queryFn: getUberEatsStore,
    enabled: canUseDigitalMenu && !accessLoading,
  });
  const store = storeQuery.data;

  const applyStore = (next: UberEatsStore) => queryClient.setQueryData(STORE_QUERY_KEY, next);

  const statusMutation = useMutation({
    mutationFn: setUberEatsStoreOpen,
    onSuccess: (next, open) => {
      applyStore(next);
      notify("info", open ? "Restoran siparişe açıldı." : "Restoran siparişe kapatıldı.");
    },
    onError: (error) => notify("danger", errorMessage(error, "Restoran durumu değiştirilemedi.")),
  });

  const open = store?.workingStatus?.toUpperCase() === "OPEN";
  const ownCourier = store?.deliveryType?.toUpperCase() === "STORE";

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
        pageTitle="Restoran ayarları"
        pageDescription="Uber Eats'teki restoranınızın açık/kapalı durumu, çalışma saatleri ve teslimat süresi"
      />

      {storeQuery.isLoading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Restoran bilgileri yükleniyor…
        </div>
      ) : storeQuery.isError || !store ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-destructive">
          {errorMessage(storeQuery.error, "Restoran bilgileri alınamadı. Önce restoran bağlayın.")}
        </div>
      ) : (
        <>
          <section className={`${UBER_EATS_SOFT_CARD_CLASS} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
            <div className="min-w-0">
              <p className="text-base font-semibold text-foreground">{store.name || "Restoran"}</p>
              <p className="text-sm text-muted-foreground">
                {open ? "Şu an sipariş alıyor" : "Şu an sipariş almıyor"} ·{" "}
                {ownCourier ? "Kendi kuryenizle teslimat" : "Uber Eats kuryesiyle teslimat"}
                {store.averagePreparationMinutes ? ` · Ort. hazırlık ${store.averagePreparationMinutes} dk` : ""}
              </p>
            </div>
            <label className="flex shrink-0 items-center gap-3 text-sm font-medium">
              {statusMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {open ? "Açık" : "Kapalı"}
              <Switch
                checked={open}
                disabled={statusMutation.isPending}
                onCheckedChange={(checked) => statusMutation.mutate(checked)}
                aria-label="Restoranı siparişe aç veya kapat"
              />
            </label>
          </section>

          <WorkingHoursCard
            key={JSON.stringify(store.workingHours)}
            hours={store.workingHours}
            onSaved={applyStore}
            onError={(error) => notify("danger", errorMessage(error, "Çalışma saatleri kaydedilemedi."))}
            onDone={() => notify("info", "Çalışma saatleri Uber Eats'e kaydedildi.")}
          />

          {ownCourier ? (
            <DeliveryTimeCard
              onSaved={applyStore}
              onError={(error) => notify("danger", errorMessage(error, "Teslimat süresi kaydedilemedi."))}
              onDone={() => notify("info", "Teslimat süresi Uber Eats'e kaydedildi.")}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

function WorkingHoursCard({
  hours,
  onSaved,
  onError,
  onDone,
}: {
  hours: UberEatsWorkingHour[];
  onSaved: (store: UberEatsStore) => void;
  onError: (error: unknown) => void;
  onDone: () => void;
}) {
  const [rows, setRows] = useState<HourRow[]>(() => toRows(hours));
  // The parent keys this card by the saved hours, so a fresh load remounts it with clean state.
  const [dirty, setDirty] = useState(false);

  const update = (next: HourRow[]) => {
    setRows(next);
    setDirty(true);
  };

  const invalid = rows.some((row) => !row.openingTime || !row.closingTime || row.openingTime >= row.closingTime);

  const saveMutation = useMutation({
    mutationFn: () => setUberEatsWorkingHours(rows),
    onSuccess: (next) => {
      onSaved(next);
      setDirty(false);
      onDone();
    },
    onError,
  });

  return (
    <section className={`${UBER_EATS_SOFT_CARD_CLASS} space-y-4 p-5 sm:p-6`}>
      <div>
        <h2 className="text-base font-semibold text-foreground">Çalışma saatleri</h2>
        <p className="text-xs text-muted-foreground">
          Gece yarısını geçen saatleri ertesi güne ayrı satır olarak girin (ör. Cumartesi 11:00–23:59 ve Pazar
          00:00–02:30). Satırı olmayan gün kapalıdır.
        </p>
      </div>

      <div className="space-y-4">
        {DAYS.map((day) => {
          const dayRows = rows
            .map((row, index) => ({ row, index }))
            .filter(({ row }) => row.dayOfWeek === day.value);
          return (
            <div key={day.value} className="grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-start">
              <p className="pt-2 text-sm font-medium text-foreground">{day.label}</p>
              <div className="space-y-2">
                {dayRows.length === 0 ? <p className="pt-2 text-sm text-muted-foreground">Kapalı</p> : null}
                {dayRows.map(({ row, index }) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      type="time"
                      className="h-9 w-32"
                      value={row.openingTime}
                      aria-label={`${day.label} açılış`}
                      onChange={(event) =>
                        update(rows.map((item, i) => (i === index ? { ...item, openingTime: event.target.value } : item)))
                      }
                    />
                    <span className="text-muted-foreground">–</span>
                    <Input
                      type="time"
                      className="h-9 w-32"
                      value={row.closingTime}
                      aria-label={`${day.label} kapanış`}
                      onChange={(event) =>
                        update(rows.map((item, i) => (i === index ? { ...item, closingTime: event.target.value } : item)))
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`${day.label} saat aralığını sil`}
                      onClick={() => update(rows.filter((_, i) => i !== index))}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => update([...rows, { dayOfWeek: day.value, openingTime: "11:00", closingTime: "23:00" }])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Saat aralığı ekle
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border/60 pt-4">
        {invalid ? <p className="text-xs text-destructive">Açılış saati kapanıştan önce olmalı.</p> : null}
        <Button
          variant="outline"
          disabled={!dirty || saveMutation.isPending}
          onClick={() => {
            setRows(toRows(hours));
            setDirty(false);
          }}
        >
          Geri al
        </Button>
        <Button disabled={!dirty || invalid || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
          {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Kaydet
        </Button>
      </div>
    </section>
  );
}

const DELIVERY_MIN_OPTIONS = Array.from({ length: 15 }, (_, i) => 15 + i * 5); // 15..85
const DELIVERY_MAX_OPTIONS = Array.from({ length: 15 }, (_, i) => 20 + i * 5); // 20..90

function DeliveryTimeCard({
  onSaved,
  onError,
  onDone,
}: {
  onSaved: (store: UberEatsStore) => void;
  onError: (error: unknown) => void;
  onDone: () => void;
}) {
  const [min, setMin] = useState(30);
  const [max, setMax] = useState(45);

  const saveMutation = useMutation({
    mutationFn: () => setUberEatsDeliveryTime(min, max),
    onSuccess: (next) => {
      onSaved(next);
      onDone();
    },
    onError,
  });

  const invalid = min >= max;
  const selectClass = "flex h-9 w-28 rounded-md border border-input bg-background px-3 text-sm";

  return (
    <section className={`${UBER_EATS_SOFT_CARD_CLASS} space-y-4 p-5 sm:p-6`}>
      <div>
        <h2 className="text-base font-semibold text-foreground">Teslimat süresi</h2>
        <p className="text-xs text-muted-foreground">
          Müşteriye gösterilen tahmini teslimat aralığı. Tüm teslimat bölgeleriniz için geçerli olur. Uber Eats mevcut
          değeri göstermediği için yeni aralığı seçip kaydedin.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <select className={selectClass} value={min} onChange={(event) => setMin(Number(event.target.value))} aria-label="En kısa süre">
          {DELIVERY_MIN_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value} dk
            </option>
          ))}
        </select>
        <span className="text-muted-foreground">–</span>
        <select className={selectClass} value={max} onChange={(event) => setMax(Number(event.target.value))} aria-label="En uzun süre">
          {DELIVERY_MAX_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value} dk
            </option>
          ))}
        </select>
        <Button disabled={invalid || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
          {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Kaydet
        </Button>
        {invalid ? <p className="text-xs text-destructive">En kısa süre en uzundan küçük olmalı.</p> : null}
      </div>
    </section>
  );
}
