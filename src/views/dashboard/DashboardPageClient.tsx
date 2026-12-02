"use client";

import { Suspense, useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import AnalyticsTab from "@/components/dashboard/AnalyticsTab";
import { PackageComparisonPageSkeleton } from "@/components/dashboard/PackageComparisonSkeleton";
import PackagePurchaseView from "@/components/dashboard/PackagePurchaseView";
import CartCheckoutView from "@/components/dashboard/CartCheckoutView";
import ProductPurchaseView from "@/components/dashboard/ProductPurchaseView";
import SettingsTab from "@/components/dashboard/SettingsTab";
import StockView from "@/views/dashboard/StockView";
import ConsoleRentalView from "@/views/dashboard/ConsoleRentalView";
import SubscriptionSection from "@/components/dashboard/SubscriptionSection";
import { useDashboardBanners } from "@/contexts/dashboard-banners";
import { prefetchActivePackages } from "@/hooks/use-subscription";
import {
  DASHBOARD_ROUTES,
  isOrderPanelSectionActive,
  parseBranchDetailId,
  parseBranchSettingsId,
  parseRestaurantLayoutBranchId,
} from "@/lib/dashboard-routes";
import type { StoredUser } from "@/lib/api";
import DashboardOverviewView from "@/views/dashboard/DashboardOverviewView";
import DashboardQrCodesView from "@/views/dashboard/DashboardQrCodesView";
import AccountSessionsView from "@/views/dashboard/AccountSessionsView";
import AccountSessionsDetailView from "@/views/dashboard/AccountSessionsDetailView";
import BillingAddressesView from "@/views/dashboard/BillingAddressesView";
import BranchCreateView from "@/views/dashboard/BranchCreateView";
import BranchDetailView from "@/views/dashboard/BranchDetailView";
import BranchSettingsView from "@/views/dashboard/BranchSettingsView";
import DigitalMenuView from "@/views/dashboard/DigitalMenuView";
import MyBranchesView from "@/views/dashboard/MyBranchesView";
import DigitalMenuMenusView from "@/views/dashboard/DigitalMenuMenusView";
import DigitalMenuCreateView from "@/views/dashboard/DigitalMenuCreateView";
import DigitalMenuEditorView from "@/views/dashboard/DigitalMenuEditorView";
import DigitalMenuSettingsView from "@/views/dashboard/DigitalMenuSettingsView";
import DigitalMenuProductCreateView from "@/views/dashboard/DigitalMenuProductCreateView";
import DigitalMenuProductDetailView from "@/views/dashboard/DigitalMenuProductDetailView";
import AiMenuImportView from "@/views/dashboard/AiMenuImportView";
import DigitalMenuCategoriesView from "@/views/dashboard/DigitalMenuCategoriesView";
import PackageComparisonView from "@/views/dashboard/PackageComparisonView";
import ModulesCatalogView from "@/views/dashboard/ModulesCatalogView";
import PaymentHistoryDetailView from "@/views/dashboard/PaymentHistoryDetailView";
import PaymentHistoryView from "@/views/dashboard/PaymentHistoryView";
import PaymentMethodsView from "@/views/dashboard/PaymentMethodsView";
import PlanChangeView from "@/views/dashboard/PlanChangeView";
import PurchaseDetailView from "@/views/dashboard/PurchaseDetailView";
import TrialStartRedirect from "@/views/dashboard/TrialStartRedirect";
import WelcomeOnboardingView from "@/views/dashboard/WelcomeOnboardingView";
import TrialExpiredGateView from "@/views/dashboard/TrialExpiredGateView";
import FeedbackView from "@/views/dashboard/FeedbackView";
import ReservationsView from "@/views/dashboard/ReservationsView";
import OnlineOrderCouriersView from "@/views/dashboard/OnlineOrderCouriersView";
import OnlineOrderDetailView from "@/views/dashboard/OnlineOrderDetailView";
import OnlineOrderHubView from "@/views/dashboard/OnlineOrderHubView";
import OnlineOrderOrdersView from "@/views/dashboard/OnlineOrderOrdersView";
import OnlineOrderProductsView from "@/views/dashboard/OnlineOrderProductsView";
import OnlineOrderSettingsView from "@/views/dashboard/OnlineOrderSettingsView";
import OnlineOrderSetupView from "@/views/dashboard/OnlineOrderSetupView";
import UberEatsHubView from "@/views/dashboard/UberEatsHubView";
import UberEatsOrdersView from "@/views/dashboard/UberEatsOrdersView";
import UberEatsProductsView from "@/views/dashboard/UberEatsProductsView";
import UberEatsMenuSyncView from "@/views/dashboard/UberEatsMenuSyncView";
import UberEatsPendingView from "@/views/dashboard/UberEatsPendingView";
import UberEatsStoreView from "@/views/dashboard/UberEatsStoreView";
import IntegrationsHubView from "@/views/dashboard/IntegrationsHubView";
import YemekSepetiHubView from "@/views/dashboard/YemekSepetiHubView";
import YemekSepetiOrdersView from "@/views/dashboard/YemekSepetiOrdersView";
import PrinterHubView from "@/views/dashboard/PrinterHubView";
import RestaurantLayoutView from "@/views/dashboard/RestaurantLayoutView";
import SmartReportDetailView from "@/views/dashboard/SmartReportDetailView";
import SmartReportHistoryView from "@/views/dashboard/SmartReportHistoryView";
import SmartReportNewView from "@/views/dashboard/SmartReportNewView";
import SmartReportsView from "@/views/dashboard/SmartReportsView";
import MenuCustomersView from "@/views/dashboard/MenuCustomersView";
import CampaignsView from "@/views/dashboard/CampaignsView";
import CampaignCreateView from "@/views/dashboard/CampaignCreateView";
import CampaignDetailView from "@/views/dashboard/CampaignDetailView";
import MenuUserDetailView from "@/views/dashboard/MenuUserDetailView";
import MenuUsersView from "@/views/dashboard/MenuUsersView";
import AccountingView from "@/views/dashboard/AccountingView";
import MyOrdersView from "@/views/dashboard/MyOrdersView";

interface DashboardPageClientProps {
  initialUser?: StoredUser | null;
}

function ProductsListRedirect() {
  const router = useRouter();
  useEffect(() => {
    const qr = Number(new URLSearchParams(window.location.search).get("qr"));
    router.replace(
      Number.isSafeInteger(qr) && qr > 0
        ? DASHBOARD_ROUTES.digitalMenuProductsForQr(qr)
        : DASHBOARD_ROUTES.digitalMenuCategories,
    );
  }, [router]);
  return null;
}

export default function DashboardPageClient({ initialUser = null }: DashboardPageClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useDashboardBanners();

  useEffect(() => {
    if (isOrderPanelSectionActive(pathname)) {
      router.replace(DASHBOARD_ROUTES.overview);
    }
  }, [pathname, router]);

  useEffect(() => {
    if (pathname.startsWith(`${DASHBOARD_ROUTES.account}/`)) {
      void prefetchActivePackages(queryClient);
    }
  }, [pathname, queryClient]);

  const qrRoute = useMemo(() => {
    if (!pathname.startsWith(DASHBOARD_ROUTES.qrCodes)) return null;
    if (pathname === DASHBOARD_ROUTES.qrCodesNew) {
      return { mode: "create" as const };
    }
    const prefix = `${DASHBOARD_ROUTES.qrCodes}/`;
    if (pathname.startsWith(prefix)) {
      const slug = pathname.slice(prefix.length).split("/")[0];
      const id = Number(slug);
      if (slug && Number.isFinite(id)) {
        return { mode: "detail" as const, qrId: id };
      }
    }
    return { mode: "list" as const };
  }, [pathname]);

  const accountRoute = useMemo(() => {
    if (!pathname.startsWith(DASHBOARD_ROUTES.account)) return null;
    if (pathname === DASHBOARD_ROUTES.accountPackages) {
      return { mode: "packages" as const };
    }
    if (pathname === `${DASHBOARD_ROUTES.accountSubscription}/paket-degistir`) {
      return { mode: "planChange" as const };
    }
    if (pathname === DASHBOARD_ROUTES.accountSubscription) {
      return { mode: "subscription" as const };
    }
    if (pathname === DASHBOARD_ROUTES.accountPaymentMethods) {
      return { mode: "paymentMethods" as const };
    }
    if (pathname === DASHBOARD_ROUTES.accountBillingAddresses) {
      return { mode: "billingAddresses" as const };
    }
    if (pathname === DASHBOARD_ROUTES.accountSessionsDetail) {
      return { mode: "sessionsDetail" as const };
    }
    if (pathname === DASHBOARD_ROUTES.accountSessions) {
      return { mode: "sessions" as const };
    }
    if (pathname === DASHBOARD_ROUTES.accountPaymentHistory) {
      return { mode: "paymentHistory" as const };
    }
    const paymentHistoryDetailPrefix = `${DASHBOARD_ROUTES.accountPaymentHistory}/`;
    if (pathname.startsWith(paymentHistoryDetailPrefix)) {
      const slug = pathname.slice(paymentHistoryDetailPrefix.length).split("/")[0];
      const purchaseId = Number(slug);
      if (slug && Number.isSafeInteger(purchaseId) && purchaseId > 0) {
        return { mode: "paymentHistoryDetail" as const, purchaseId };
      }
    }
    if (pathname === DASHBOARD_ROUTES.accountCartCheckout) {
      return { mode: "cartCheckout" as const };
    }
    const checkoutPrefix = `${DASHBOARD_ROUTES.accountSubscription}/satin-al/`;
    if (pathname.startsWith(checkoutPrefix)) {
      const slug = pathname.slice(checkoutPrefix.length).split("/")[0];
      const packageId = Number(slug);
      if (slug && Number.isFinite(packageId)) {
        return { mode: "checkout" as const, packageId };
      }
    }
    const purchaseDetailPrefix = `${DASHBOARD_ROUTES.accountSubscription}/satin-alma/`;
    if (pathname.startsWith(purchaseDetailPrefix)) {
      const slug = pathname.slice(purchaseDetailPrefix.length).split("/")[0];
      const purchaseId = Number(slug);
      if (slug && Number.isSafeInteger(purchaseId) && purchaseId > 0) {
        return { mode: "purchaseDetail" as const, purchaseId };
      }
    }
    if (pathname === DASHBOARD_ROUTES.accountSecurity) {
      return { mode: "security" as const };
    }
    if (pathname === DASHBOARD_ROUTES.account) {
      return { mode: "main" as const };
    }
    return null;
  }, [pathname]);

  const catalogProductCheckout = useMemo(() => {
    const prefix = `/urun-satin-al/`;
    if (!pathname.startsWith(prefix)) return null;
    const code = decodeURIComponent(pathname.slice(prefix.length).split("/")[0] ?? "");
    return code === "QR_BRANCH" || code === "QR_MENU" ? code : null;
  }, [pathname]);

  const branchDetailId = useMemo(() => parseBranchDetailId(pathname), [pathname]);  const branchSettingsId = useMemo(() => parseBranchSettingsId(pathname), [pathname]);
  const restaurantLayoutBranchId = useMemo(
    () => parseRestaurantLayoutBranchId(pathname),
    [pathname],
  );

  const digitalMenuCheckout = useMemo(() => {
    const prefix = `/satin-al/`;
    if (!pathname.startsWith(prefix)) return null;
    const packageId = Number(pathname.slice(prefix.length).split("/")[0]);
    return Number.isSafeInteger(packageId) && packageId > 0 ? packageId : null;
  }, [pathname]);

  const digitalMenuSettingsQrId = useMemo(() => {
    const prefix = `${DASHBOARD_ROUTES.digitalMenuMenus}/`;
    if (!pathname.startsWith(prefix)) return null;
    const rest = pathname.slice(prefix.length);
    const [qrSlug, settingsSlug] = rest.split("/");
    if (settingsSlug !== "ayarlar") return null;
    const qrId = Number(qrSlug);
    return Number.isSafeInteger(qrId) && qrId > 0 ? qrId : null;
  }, [pathname]);

  const digitalMenuEditQrId = useMemo(() => {
    const prefix = `${DASHBOARD_ROUTES.digitalMenuMenus}/`;
    if (!pathname.startsWith(prefix)) return null;
    const rest = pathname.slice(prefix.length);
    if (rest.includes("/")) return null;
    const qrId = Number(rest);
    return Number.isSafeInteger(qrId) && qrId > 0 ? qrId : null;
  }, [pathname]);

  const storeOrderId = useMemo(() => {
    const prefix = `${DASHBOARD_ROUTES.onlineOrderOrders}/`;
    if (!pathname.startsWith(prefix)) return null;
    const orderId = Number(pathname.slice(prefix.length).split("/")[0]);
    return Number.isSafeInteger(orderId) && orderId > 0 ? orderId : null;
  }, [pathname]);

  const digitalMenuProductId = useMemo(() => {
    const prefix = `${DASHBOARD_ROUTES.digitalMenuProducts}/`;
    if (!pathname.startsWith(prefix)) return null;
    const productId = Number(pathname.slice(prefix.length).split("/")[0]);
    return Number.isSafeInteger(productId) && productId > 0 ? productId : null;
  }, [pathname]);

  if (pathname === DASHBOARD_ROUTES.overview || pathname === DASHBOARD_ROUTES.root) {
    return <DashboardOverviewView />;
  }

  if (pathname === DASHBOARD_ROUTES.modules) {
    return <ModulesCatalogView />;
  }

  if (pathname === DASHBOARD_ROUTES.trialStart) {
    return <TrialStartRedirect />;
  }

  if (pathname === DASHBOARD_ROUTES.welcomeOnboarding) {
    return <WelcomeOnboardingView />;
  }

  if (pathname === DASHBOARD_ROUTES.trialExpired) {
    return <TrialExpiredGateView />;
  }

  if (pathname === DASHBOARD_ROUTES.reportsHub) {
    return (
      <Suspense fallback={null}>
        <AnalyticsTab />
      </Suspense>
    );
  }

  if (
    pathname === DASHBOARD_ROUTES.analyticsLegacy ||
    pathname === DASHBOARD_ROUTES.analyticsMenuLegacy
  ) {
    return (
      <Suspense fallback={null}>
        <AnalyticsTab />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.smartReports) {
    return <SmartReportsView />;
  }

  if (pathname === DASHBOARD_ROUTES.smartReportNew) {
    return <SmartReportNewView />;
  }

  if (pathname === DASHBOARD_ROUTES.smartReportHistory) {
    return <SmartReportHistoryView />;
  }

  if (pathname === DASHBOARD_ROUTES.feedback) {
    return (
      <Suspense fallback={null}>
        <FeedbackView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.orders) {
    return <MyOrdersView />;
  }

  if (pathname === DASHBOARD_ROUTES.reservations) {
    return (
      <Suspense fallback={null}>
        <ReservationsView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.integrations) {
    return <IntegrationsHubView backHref={DASHBOARD_ROUTES.account} />;
  }

  if (pathname === DASHBOARD_ROUTES.yemekSepeti) {
    return <YemekSepetiHubView />;
  }

  if (pathname === DASHBOARD_ROUTES.yemekSepetiOrders) {
    return <YemekSepetiOrdersView />;
  }

  if (pathname === DASHBOARD_ROUTES.printer) {
    return <PrinterHubView />;
  }

  if (pathname === DASHBOARD_ROUTES.onlineOrder) {
    return <OnlineOrderHubView />;
  }

  if (pathname === DASHBOARD_ROUTES.onlineOrderSetup) {
    return <OnlineOrderSetupView />;
  }

  if (pathname === DASHBOARD_ROUTES.onlineOrderOrders) {
    return <OnlineOrderOrdersView />;
  }

  if (storeOrderId != null) {
    return <OnlineOrderDetailView orderId={storeOrderId} />;
  }

  if (pathname === DASHBOARD_ROUTES.onlineOrderProducts) {
    return <OnlineOrderProductsView />;
  }

  if (pathname === DASHBOARD_ROUTES.onlineOrderCouriers) {
    return <OnlineOrderCouriersView />;
  }

  if (pathname === DASHBOARD_ROUTES.onlineOrderSettings) {
    return <OnlineOrderSettingsView />;
  }

  if (pathname === DASHBOARD_ROUTES.uberEats) {
    return <UberEatsHubView />;
  }

  if (pathname === DASHBOARD_ROUTES.uberEatsProducts) {
    return <UberEatsProductsView />;
  }

  if (pathname === DASHBOARD_ROUTES.uberEatsOrders) {
    return <UberEatsOrdersView />;
  }

  if (pathname === DASHBOARD_ROUTES.uberEatsMenuSync) {
    return <UberEatsMenuSyncView />;
  }

  if (pathname === DASHBOARD_ROUTES.uberEatsStore) {
    return <UberEatsStoreView />;
  }

  if (pathname === DASHBOARD_ROUTES.uberEatsPending) {
    return <UberEatsPendingView />;
  }

  if (restaurantLayoutBranchId != null || pathname === DASHBOARD_ROUTES.restaurantLayout) {
    return (
      <Suspense fallback={null}>
        <RestaurantLayoutView branchId={restaurantLayoutBranchId} />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.stock) {
    return (
      <Suspense fallback={null}>
        <StockView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.consoleRental) {
    return (
      <Suspense fallback={null}>
        <ConsoleRentalView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.muhasebe) {
    return (
      <Suspense fallback={null}>
        <AccountingView />
      </Suspense>
    );
  }

  if (isOrderPanelSectionActive(pathname)) {
    return null;
  }

  const menuUserDetailPrefix = `${DASHBOARD_ROUTES.menuUsers}/`;
  if (pathname.startsWith(menuUserDetailPrefix)) {
    const waiterId = Number(pathname.slice(menuUserDetailPrefix.length).split("/")[0]);
    if (Number.isSafeInteger(waiterId) && waiterId > 0) {
      return (
        <Suspense fallback={null}>
          <MenuUserDetailView waiterId={waiterId} />
        </Suspense>
      );
    }
  }

  if (pathname === DASHBOARD_ROUTES.menuUsers) {
    return (
      <Suspense fallback={null}>
        <MenuUsersView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.menuCustomers) {
    return (
      <Suspense fallback={null}>
        <MenuCustomersView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.campaigns) {
    return (
      <Suspense fallback={null}>
        <CampaignsView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.campaignsCreate) {
    return (
      <Suspense fallback={null}>
        <CampaignCreateView />
      </Suspense>
    );
  }

  const campaignDetailPrefix = `${DASHBOARD_ROUTES.campaigns}/`;
  if (pathname.startsWith(campaignDetailPrefix) && pathname !== DASHBOARD_ROUTES.campaignsCreate) {
    const slug = pathname.slice(campaignDetailPrefix.length).split("/")[0];
    const id = Number(slug);
    if (slug && Number.isFinite(id) && id > 0) {
      return (
        <Suspense fallback={null}>
          <CampaignDetailView campaignId={id} />
        </Suspense>
      );
    }
  }

  const smartReportDetailPrefix = `${DASHBOARD_ROUTES.smartReports}/`;
  if (pathname.startsWith(smartReportDetailPrefix)) {
    const jobId = pathname.slice(smartReportDetailPrefix.length).split("/")[0];
    if (jobId && /^[0-9a-fA-F-]{36}$/.test(jobId)) {
      return <SmartReportDetailView jobId={jobId} />;
    }
  }

  if (catalogProductCheckout) {
    return <ProductPurchaseView productCode={catalogProductCheckout} onNotify={notify} />;
  }

  if (digitalMenuCheckout) {
    return (
      <PackagePurchaseView
        packageId={digitalMenuCheckout}
        onNotify={notify}
        returnHref={DASHBOARD_ROUTES.digitalMenu}
      />
    );
  }

  if (pathname === DASHBOARD_ROUTES.branchCreate) {
    return <BranchCreateView />;
  }

  if (branchDetailId != null) {
    return <BranchDetailView branchId={branchDetailId} />;
  }

  if (branchSettingsId != null) {
    return <BranchSettingsView branchId={branchSettingsId} />;
  }

  if (pathname === DASHBOARD_ROUTES.digitalMenuCreate) {
    return (
      <Suspense fallback={null}>
        <DigitalMenuCreateView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.digitalMenuProductCreate) {
    return (
      <Suspense fallback={null}>
        <DigitalMenuProductCreateView />
      </Suspense>
    );
  }

  if (pathname === DASHBOARD_ROUTES.digitalMenuAiImport) {
    return (
      <Suspense fallback={null}>
        <AiMenuImportView />
      </Suspense>
    );
  }

  if (digitalMenuProductId != null) {
    return (
      <Suspense fallback={null}>
        <DigitalMenuProductDetailView productId={digitalMenuProductId} />
      </Suspense>
    );
  }

  // The all-products list is gone: old /urunler links open the Ürünler explorer (keeping ?qr=).
  if (pathname === DASHBOARD_ROUTES.digitalMenuProducts) {
    return <ProductsListRedirect />;
  }

  // One branch for both paths, so switching between them keeps the explorer mounted.
  if (pathname === DASHBOARD_ROUTES.digitalMenuCategories || pathname === DASHBOARD_ROUTES.digitalMenuOptions) {
    return (
      <Suspense fallback={null}>
        <DigitalMenuCategoriesView />
      </Suspense>
    );
  }

  if (digitalMenuSettingsQrId != null) {
    return <DigitalMenuSettingsView qrId={digitalMenuSettingsQrId} />;
  }

  if (digitalMenuEditQrId != null) {
    return <DigitalMenuEditorView qrId={digitalMenuEditQrId} />;
  }

  if (pathname === DASHBOARD_ROUTES.digitalMenuMenus) {
    return <DigitalMenuMenusView />;
  }

  if (pathname === DASHBOARD_ROUTES.myBranches) {
    return <MyBranchesView />;
  }
  if (pathname === DASHBOARD_ROUTES.digitalMenu) {
    return <DigitalMenuView />;
  }

  if (qrRoute) {
    return (
      <DashboardQrCodesView
        mode={qrRoute.mode}
        qrId={qrRoute.qrId}
        initialUser={initialUser}
      />
    );
  }

  if (accountRoute?.mode === "cartCheckout") {
    return <CartCheckoutView onNotify={notify} />;
  }

  if (accountRoute?.mode === "checkout") {
    return <PackagePurchaseView packageId={accountRoute.packageId} onNotify={notify} />;
  }

  if (accountRoute?.mode === "purchaseDetail") {
    return <PurchaseDetailView purchaseId={accountRoute.purchaseId} />;
  }

  if (accountRoute?.mode === "packages") {
    return (
      <Suspense fallback={<PackageComparisonPageSkeleton />}>
        <PackageComparisonView />
      </Suspense>
    );
  }

  if (accountRoute?.mode === "planChange") {
    return (
      <Suspense fallback={null}>
        <PlanChangeView onNotify={notify} />
      </Suspense>
    );
  }

  if (accountRoute?.mode === "subscription") {
    return (
      <Suspense fallback={null}>
        <SubscriptionSection onNotify={notify} />
      </Suspense>
    );
  }

  if (accountRoute?.mode === "paymentMethods") {
    return <PaymentMethodsView />;
  }

  if (accountRoute?.mode === "billingAddresses") {
    return <BillingAddressesView />;
  }

  if (accountRoute?.mode === "sessions") {
    return <AccountSessionsView />;
  }

  if (accountRoute?.mode === "sessionsDetail") {
    return <AccountSessionsDetailView />;
  }

  if (accountRoute?.mode === "paymentHistory") {
    return <PaymentHistoryView />;
  }

  if (accountRoute?.mode === "paymentHistoryDetail") {
    return <PaymentHistoryDetailView purchaseId={accountRoute.purchaseId} />;
  }

  if (accountRoute?.mode === "security" || pathname === DASHBOARD_ROUTES.account || accountRoute?.mode === "main") {
    return <SettingsTab onNotify={notify} />;
  }

  return <DashboardOverviewView />;
}
