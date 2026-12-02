import { AxiosError, type AxiosAdapter, type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";

import type {
  UberEatsConnection,
  UberEatsOrder,
  UberEatsProduct,
  UberEatsSection,
  UberEatsStore,
} from "@/lib/ubereats-api";

/**
 * Fake Uber Eats backend for local development, on when NEXT_PUBLIC_UBEREATS_MOCK=1.
 * Every /integrations/ubereats request is answered here from in-memory data; nothing reaches the API.
 */
export const UBER_EATS_MOCK_ENABLED = process.env.NEXT_PUBLIC_UBEREATS_MOCK === "1";

const PREFIX = "/integrations/ubereats";

const sections: UberEatsSection[] = [
  { id: "s-durum", name: "Dürümler", position: 1, active: true, productCount: 0 },
  { id: "s-tabak", name: "Tabaklar", position: 2, active: true, productCount: 0 },
  { id: "s-menu", name: "Menüler", position: 3, active: true, productCount: 0 },
  { id: "s-tatli", name: "Tatlılar", position: 4, active: true, productCount: 0 },
  { id: "s-icecek", name: "İçecekler", position: 5, active: false, productCount: 0 },
];

function product(
  id: string,
  sectionId: string,
  name: string,
  price: number,
  description: string,
  available = true,
): UberEatsProduct {
  const section = sections.find((s) => s.id === sectionId);
  return {
    id,
    sectionId,
    name,
    price,
    description,
    available,
    currency: "TRY",
    categoryName: section?.name ?? null,
    imageUrl: null,
  };
}

const products: UberEatsProduct[] = [
  product("p1", "s-durum", "Tavuk Dürüm", 180, "Lavaş, közlenmiş biber, sos"),
  product("p2", "s-durum", "Et Dürüm", 260, "Dana et, soğan, sumak", false),
  product("p3", "s-durum", "Mexican Dürüm", 240, "Jalapeño, cheddar, acı sos"),
  product("p4", "s-durum", "Falafel Dürüm", 170, "Humus, turşu, nane"),
  product("p5", "s-tabak", "Tavuk Döner Tabak", 230, "Pilav, patates, salata"),
  product("p6", "s-tabak", "Et Döner Tabak", 320, "Pilav, patates, közlenmiş domates"),
  product("p7", "s-tabak", "İskender", 340, "Tereyağı, yoğurt, domates sos"),
  product("p8", "s-menu", "Dürüm Menü", 250, "Tavuk dürüm + patates + ayran"),
  product("p9", "s-menu", "Öğrenci Menü", 199, "Yarım dürüm + patates + kola"),
  product("p10", "s-tatli", "Künefe", 150, "Antep fıstıklı"),
  product("p11", "s-tatli", "Sütlaç", 90, "Fırın sütlaç", false),
  product("p12", "s-icecek", "Ayran", 40, "300 ml"),
  product("p13", "s-icecek", "Kola", 60, "330 ml kutu"),
  product("p14", "s-icecek", "Şalgam", 45, "Acılı"),
];

const store: UberEatsStore = {
  id: "mock-restaurant",
  name: "Mexican Döner (sahte)",
  address: "Caferağa Mah. Moda Cad. No:1 Kadıköy",
  workingStatus: "OPEN",
  deliveryType: "STORE",
  averagePreparationMinutes: 15,
  phoneNumber: "0212 000 00 00",
  workingHours: (["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const).map(
    (dayOfWeek) => ({ dayOfWeek, openingTime: "11:00:00", closingTime: "23:00:00" }),
  ),
};

const connection: UberEatsConnection = {
  id: 1,
  sellerId: "000000",
  apiKeyMasked: "••••mock",
  restaurantId: store.id,
  restaurantName: store.name,
  branchId: null,
  status: "CONNECTED",
  lastError: null,
  lastSyncedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

const orders: UberEatsOrder[] = [
  {
    id: 1,
    externalOrderId: "MOCK0001",
    orderNumber: "4D5AC",
    deliveryType: "STORE",
    deliveryModel: "STORE",
    paymentMethod: "PAY_WITH_CARD",
    packageStatus: "Created",
    totalAmount: 440,
    currency: "TRY",
    customerName: "Ayşe K.",
    callCenterPhone: "0212 365 34 03",
    customerPinCode: "67398555",
    deliveryAddress: "Caferağa Mah. Moda Cad. No:12 D:3",
    note: "Acı olmasın",
    packageCreatedAt: minutesAgo(4),
    items: [
      { productId: "p1", productName: "Tavuk Dürüm", quantity: 2, unitPrice: 180, packageItemIds: ["i1", "i2"] },
      { productId: "p12", productName: "Ayran", quantity: 2, unitPrice: 40, packageItemIds: ["i3", "i4"] },
    ],
  },
  {
    id: 2,
    externalOrderId: "MOCK0002",
    orderNumber: "7KQ2",
    deliveryType: "STORE",
    deliveryModel: "STORE",
    paymentMethod: "PAY_WITH_CARD",
    packageStatus: "Picking",
    totalAmount: 260,
    currency: "TRY",
    customerName: "Mehmet T.",
    deliveryAddress: "Osmanağa Mah. Söğütlüçeşme Cad.",
    packageCreatedAt: minutesAgo(18),
    items: [{ productId: "p2", productName: "Et Dürüm", quantity: 1, unitPrice: 260, packageItemIds: ["i5"] }],
  },
  {
    id: 3,
    externalOrderId: "MOCK0003",
    orderNumber: "9XZ1",
    deliveryType: "GO",
    deliveryModel: "GO",
    paymentMethod: "PAY_WITH_CARD",
    packageStatus: "Invoiced",
    totalAmount: 230,
    currency: "TRY",
    customerName: "Elif S.",
    packageCreatedAt: minutesAgo(30),
    items: [{ productId: "p5", productName: "Tavuk Döner Tabak", quantity: 1, unitPrice: 230, packageItemIds: ["i6"] }],
  },
];

function withCounts(): UberEatsSection[] {
  return sections.map((section) => ({
    ...section,
    productCount: products.filter((p) => p.sectionId === section.id).length,
  }));
}

function page<T>(items: T[], pageIndex: number, size: number) {
  const start = pageIndex * size;
  return {
    content: items.slice(start, start + size),
    page: pageIndex,
    size,
    totalElements: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

function body(config: InternalAxiosRequestConfig): Record<string, unknown> {
  if (!config.data) return {};
  if (typeof config.data === "string") {
    try {
      return JSON.parse(config.data) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return config.data as Record<string, unknown>;
}

function setOrderStatus(id: number, status: string) {
  const order = orders.find((o) => o.id === id);
  if (order) order.packageStatus = status;
  return order ?? null;
}

let batchCounter = 0;

function route(method: string, path: string, config: InternalAxiosRequestConfig): [number, unknown] {
  const params = (config.params ?? {}) as Record<string, string | number | undefined>;
  const data = body(config);
  let match: RegExpMatchArray | null;

  if (method === "GET" && path === "/connections/me") return [200, connection];
  if (method === "GET" && path === "/connections") return [200, [connection]];
  if (method === "PUT" && path === "/connections/me/branch") {
    connection.branchId = (data.branchId as number | null) ?? null;
    return [200, connection];
  }
  if (method === "GET" && path === "/restaurants") return [200, [{ id: store.id, name: store.name, address: store.address }]];

  if (method === "GET" && path === "/products") {
    const q = String(params.q ?? "").toLocaleLowerCase("tr");
    const filtered = q ? products.filter((p) => p.name?.toLocaleLowerCase("tr").includes(q)) : products;
    return [200, page(filtered, Number(params.page ?? 0), Number(params.size ?? 20))];
  }
  if (method === "GET" && path === "/menu/sections") return [200, withCounts()];
  if (method === "PUT" && (match = path.match(/^\/menu\/sections\/([^/]+)\/status$/))) {
    const section = sections.find((s) => s.id === match![1]);
    if (section) section.active = Boolean(data.active);
    return [200, null];
  }
  if (method === "PUT" && (match = path.match(/^\/products\/([^/]+)\/status$/))) {
    const item = products.find((p) => p.id === match![1]);
    if (item) item.available = Boolean(data.active);
    return [200, null];
  }
  if (method === "POST" && path === "/products/prices") {
    const items = (data.items as Array<{ productId: string; price: number }>) ?? [];
    for (const change of items) {
      const item = products.find((p) => p.id === change.productId);
      if (item) item.price = change.price;
    }
    batchCounter += 1;
    return [202, { batchRequestId: `mock-${batchCounter}`, status: "COMPLETED", itemCount: items.length, failedItemCount: 0, failures: [] }];
  }
  if (method === "GET" && (match = path.match(/^\/products\/prices\/([^/]+)$/))) {
    return [200, { batchRequestId: match[1], status: "COMPLETED", itemCount: 1, failedItemCount: 0, failures: [] }];
  }

  if (method === "GET" && path === "/store") return [200, store];
  if (method === "PUT" && path === "/store/status") {
    store.workingStatus = data.open ? "OPEN" : "CLOSED";
    return [200, store];
  }
  if (method === "PUT" && path === "/store/working-hours") {
    store.workingHours = (data.workingHours as UberEatsStore["workingHours"]) ?? [];
    return [200, store];
  }
  if (method === "PUT" && path === "/store/delivery-time") return [200, store];

  if (method === "GET" && path === "/orders") {
    const status = params.status ? String(params.status).toLowerCase() : "";
    const filtered = status ? orders.filter((o) => o.packageStatus?.toLowerCase() === status) : orders;
    return [200, page(filtered, Number(params.page ?? 0), Number(params.size ?? 20))];
  }
  if (method === "POST" && path === "/orders/sync") return [200, { upserted: orders.length, lookbackHours: 24 }];
  if (method === "POST" && (match = path.match(/^\/orders\/(\d+)\/(accept|ready|shipped|delivered|reject|cancel)$/))) {
    const next: Record<string, string> = {
      accept: "Picking",
      ready: "Invoiced",
      shipped: "Shipped",
      delivered: "Delivered",
      reject: "Rejected",
      cancel: "Cancelled",
    };
    return [200, setOrderStatus(Number(match[1]), next[match[2]])];
  }

  return [404, { message: `Sahte Uber Eats: ${method} ${path} tanımlı değil` }];
}

const mockAdapter: AxiosAdapter = async (config) => {
  const method = (config.method ?? "get").toUpperCase();
  const path = (config.url ?? "").split("?")[0].slice(PREFIX.length) || "/";
  const [status, data] = route(method, path, config);
  await new Promise((resolve) => setTimeout(resolve, 250));
  const response: AxiosResponse = { data, status, statusText: String(status), headers: {}, config };
  if (status >= 400) {
    throw new AxiosError(String((data as { message?: string })?.message), String(status), config, null, response);
  }
  return response;
};

/** Routes the instance's Uber Eats calls to the in-memory fake. Call once. */
export function installUberEatsMock(instance: AxiosInstance) {
  instance.interceptors.request.use((config) => {
    if (config.url?.startsWith(PREFIX)) config.adapter = mockAdapter;
    return config;
  });
}
