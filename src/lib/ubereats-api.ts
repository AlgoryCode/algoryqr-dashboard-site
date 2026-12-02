import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { installUberEatsMock, UBER_EATS_MOCK_ENABLED } from "@/lib/ubereats-mock";

if (UBER_EATS_MOCK_ENABLED) installUberEatsMock(api);

export type UberEatsConnectionStatus =
  | "DISCONNECTED"
  | "PENDING_RESTAURANT"
  | "CONNECTED"
  | "ERROR";

export type UberEatsConnection = {
  id: number;
  sellerId: string;
  apiKeyMasked?: string | null;
  restaurantId?: string | null;
  restaurantName?: string | null;
  /** Siparişlerin düştüğü şube; boşsa tüm şubeler. */
  branchId?: number | null;
  status: UberEatsConnectionStatus;
  lastError?: string | null;
  lastSyncedAt?: string | null;
  updatedAt?: string | null;
};

export type UberEatsRestaurant = {
  id: string;
  name?: string | null;
  address?: string | null;
};

export type UberEatsModifierOptionPayload = {
  name: string;
  price: number;
};

export type UberEatsModifierGroupPayload = {
  name: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  options: UberEatsModifierOptionPayload[];
};

export type UberEatsProduct = {
  id: string;
  name?: string | null;
  description?: string | null;
  categoryName?: string | null;
  price?: number | null;
  currency?: string | null;
  imageUrl?: string | null;
  available: boolean;
  /** Uber Eats section (category) id. */
  sectionId?: string | null;
  modifierGroups?: UberEatsModifierGroupPayload[];
};

export type UberEatsProductPage = {
  content: UberEatsProduct[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type UberEatsOrderItem = {
  productId?: string | null;
  productName?: string | null;
  quantity: number;
  unitPrice?: number | null;
  options?: string | null;
  detail?: string | null;
  /** One id per unit still on the order; sent back to cancel some or all of them. */
  packageItemIds?: string[];
};

export type UberEatsOrder = {
  id: number;
  externalOrderId: string;
  orderNumber?: string | null;
  deliveryType?: string | null;
  /** STORE = restaurant's own courier (Model 1), GO = Uber Eats courier (Model 2). */
  deliveryModel?: string | null;
  /** Customer collects at the restaurant. */
  storePickup?: boolean | null;
  paymentMethod?: string | null;
  packageStatus?: string | null;
  totalAmount?: number | null;
  currency?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  /** Number to dial for the customer; then key in customerPinCode. */
  callCenterPhone?: string | null;
  customerPinCode?: string | null;
  deliveryAddress?: string | null;
  note?: string | null;
  packageCreatedAt?: string | null;
  updatedAt?: string | null;
  items: UberEatsOrderItem[];
};

export type UberEatsOrderPage = {
  content: UberEatsOrder[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type UpsertUberEatsConnectionPayload = {
  sellerId: string;
  apiKey?: string;
  apiSecret?: string;
  restaurantId?: string;
};

export async function listUberEatsConnections() {
  const { data } = await api.get<UberEatsConnection[]>("/integrations/ubereats/connections");
  return data;
}

export async function getUberEatsConnection() {
  try {
    const { data } = await api.get<UberEatsConnection>("/integrations/ubereats/connections/me");
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function upsertUberEatsConnection(payload: UpsertUberEatsConnectionPayload) {
  const { data } = await api.put<UberEatsConnection>("/integrations/ubereats/connections", payload);
  return data;
}

export async function assignUberEatsBranch(branchId: number | null) {
  const { data } = await api.put<UberEatsConnection>("/integrations/ubereats/connections/me/branch", { branchId });
  return data;
}

export async function disconnectUberEats() {
  const { data } = await api.delete<UberEatsConnection>("/integrations/ubereats/connections/me");
  return data;
}

export async function listUberEatsRestaurants() {
  const { data } = await api.get<UberEatsRestaurant[]>("/integrations/ubereats/restaurants");
  return data;
}

export async function listUberEatsProducts(q: string, page: number, size = 20) {
  const { data } = await api.get<UberEatsProductPage>("/integrations/ubereats/products", {
    params: { q: q || undefined, page, size },
    timeout: 25_000,
  });
  return data;
}

export async function listUberEatsOrders(
  status: string,
  page: number,
  params?: { from?: string; to?: string; size?: number },
) {
  const { data } = await api.get<UberEatsOrderPage>("/integrations/ubereats/orders", {
    params: {
      status: status || undefined,
      from: params?.from || undefined,
      to: params?.to || undefined,
      page,
      size: params?.size ?? 20,
    },
  });
  return data;
}

export async function syncUberEatsOrders(params?: { from?: string; to?: string }) {
  const { data } = await api.post<{ upserted: number; lookbackHours: number; from?: string; to?: string }>(
    "/integrations/ubereats/orders/sync",
    {},
    {
      params: {
        from: params?.from || undefined,
        to: params?.to || undefined,
      },
      timeout: 60_000,
    },
  );
  return data;
}

export async function acceptUberEatsOrder(orderId: number, preparationMinutes?: number) {
  const { data } = await api.post<UberEatsOrder>(`/integrations/ubereats/orders/${orderId}/accept`, {
    preparationMinutes,
  });
  return data;
}

export type UberEatsCancelPayload = {
  reasonId: number;
  /** Leave empty to cancel the whole order. */
  packageItemIds?: string[];
};

export async function rejectUberEatsOrder(orderId: number, payload: UberEatsCancelPayload) {
  const { data } = await api.post<UberEatsOrder>(`/integrations/ubereats/orders/${orderId}/reject`, payload);
  return data;
}

export async function cancelUberEatsOrder(orderId: number, payload: UberEatsCancelPayload) {
  const { data } = await api.post<UberEatsOrder>(`/integrations/ubereats/orders/${orderId}/cancel`, payload);
  return data;
}

export async function readyUberEatsOrder(orderId: number) {
  const { data } = await api.post<UberEatsOrder>(`/integrations/ubereats/orders/${orderId}/ready`, {});
  return data;
}

export async function shippedUberEatsOrder(orderId: number) {
  const { data } = await api.post<UberEatsOrder>(`/integrations/ubereats/orders/${orderId}/shipped`, {});
  return data;
}

export async function deliveredUberEatsOrder(orderId: number) {
  const { data } = await api.post<UberEatsOrder>(`/integrations/ubereats/orders/${orderId}/delivered`, {});
  return data;
}

/** Restaurant-side cancel reasons Uber Eats accepts. `ownCourierOnly` ones need a store that delivers itself. */
export const UBER_EATS_CANCEL_REASONS: Array<{ id: number; label: string; ownCourierOnly?: boolean }> = [
  { id: 621, label: "Tedarik problemi" },
  { id: 622, label: "Mağaza kapalı" },
  { id: 623, label: "Mağaza siparişi hazırlayamıyor" },
  { id: 627, label: "Sipariş karışıklığı" },
  { id: 624, label: "Yüksek yoğunluk / kurye yok", ownCourierOnly: true },
  { id: 626, label: "Teslimat alanı dışında", ownCourierOnly: true },
];

export type UberEatsDay =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export type UberEatsWorkingHour = {
  dayOfWeek: UberEatsDay;
  /** "HH:mm:ss" */
  openingTime: string;
  closingTime: string;
};

export type UberEatsStore = {
  id: string;
  name?: string | null;
  address?: string | null;
  /** OPEN or CLOSED. */
  workingStatus?: string | null;
  /** STORE = own courier, GO = Uber Eats courier. */
  deliveryType?: string | null;
  averagePreparationMinutes?: number | null;
  phoneNumber?: string | null;
  workingHours: UberEatsWorkingHour[];
};

export async function getUberEatsStore() {
  const { data } = await api.get<UberEatsStore>("/integrations/ubereats/store", { timeout: 25_000 });
  return data;
}

export async function setUberEatsStoreOpen(open: boolean) {
  const { data } = await api.put<UberEatsStore>("/integrations/ubereats/store/status", { open });
  return data;
}

export async function setUberEatsWorkingHours(workingHours: UberEatsWorkingHour[]) {
  const { data } = await api.put<UberEatsStore>("/integrations/ubereats/store/working-hours", { workingHours });
  return data;
}

export async function setUberEatsDeliveryTime(min: number, max: number) {
  const { data } = await api.put<UberEatsStore>("/integrations/ubereats/store/delivery-time", { min, max });
  return data;
}

export type UberEatsSection = {
  id: string;
  name?: string | null;
  position?: number | null;
  active: boolean;
  productCount: number;
};

export async function listUberEatsSections() {
  const { data } = await api.get<UberEatsSection[]>("/integrations/ubereats/menu/sections", { timeout: 25_000 });
  return data;
}

export async function setUberEatsSectionActive(sectionId: string, active: boolean) {
  await api.put(`/integrations/ubereats/menu/sections/${sectionId}/status`, { active });
}

export async function setUberEatsProductActive(productId: string, active: boolean) {
  await api.put(`/integrations/ubereats/products/${productId}/status`, { active });
}

export type UberEatsPriceBatch = {
  batchRequestId?: string | null;
  /** e.g. COMPLETED; null until Uber Eats has looked at it. */
  status?: string | null;
  itemCount: number;
  failedItemCount: number;
  failures: string[];
};

export async function updateUberEatsPrices(items: Array<{ productId: string; price: number }>) {
  const { data } = await api.post<UberEatsPriceBatch>("/integrations/ubereats/products/prices", { items });
  return data;
}

export async function getUberEatsPriceBatch(batchRequestId: string) {
  const { data } = await api.get<UberEatsPriceBatch>(`/integrations/ubereats/products/prices/${batchRequestId}`);
  return data;
}
