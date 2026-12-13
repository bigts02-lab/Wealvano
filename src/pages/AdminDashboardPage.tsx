import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { LogOut, Menu, Moon, RefreshCw, Sun, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useStore } from '../context/StoreContext';
import { AuthCredentialPanel } from '../components/AuthCredentialPanel';
import { DEFAULT_PRODUCTS } from '../data/catalogSeed';
import type {
  AbandonedCartRecord,
  AdminAuditLog,
  AdminNotification,
  AnalyticsEvent,
  CustomerPrivateRecord,
  CustomerRecord,
  CustomerSegment,
  DiscountCode,
  EmailCampaign,
  EmailProviderPublicStatus,
  EmailTemplate,
  ExpenseRecord,
  InventoryMovement,
  NewsletterSubscriber,
  OrderRecord,
  ProductMetaRecord,
  ReturnRequest,
  VisitorSession,
  WholesaleEnquiry,
} from '../types/store';
import { type DateRangePreset, resolveDateWindow } from '../utils/analytics';
import {
  ADMIN_SIDEBAR_GROUPS,
  type AdminTabId,
  type MaskedPaymentConfig,
} from '../components/admin/AdminShared';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminCatalogTabs } from '../components/admin/AdminCatalogTabs';
import { AdminCustomersOrdersTabs } from '../components/admin/AdminCustomersOrdersTabs';
import { AdminFinanceAnalyticsTabs } from '../components/admin/AdminFinanceAnalyticsTabs';
import { AdminMarketingEmailTabs } from '../components/admin/AdminMarketingEmailTabs';
import { AdminSettingsNotificationsTabs } from '../components/admin/AdminSettingsNotificationsTabs';
import { AdminSocialsTab } from '../components/admin/AdminSocialsTab';

export function AdminDashboardPage() {
  const {
    user,
    authReady,
    isAdmin,
    signOut,
    products,
    promoBanners,
    siteSettings,
    catalogFromFirestore,
    refreshCatalog,
    navigate,
    showToast,
  } = useStore();

  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [productFormRequestKey, setProductFormRequestKey] = useState(0);

  // Shared Date Filter Window across Overview, Finance, and Analytics tabs
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(Date.now() - 29 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const dateWindow = useMemo(
    () => resolveDateWindow(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  // Admin datasets
  const [loadingAdminData, setLoadingAdminData] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [privateProfiles, setPrivateProfiles] = useState<Record<string, CustomerPrivateRecord>>({});
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [productMeta, setProductMeta] = useState<Record<string, ProductMetaRecord>>({});
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [enquiries, setEnquiries] = useState<WholesaleEnquiry[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [sessions, setSessions] = useState<VisitorSession[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartRecord[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [segments, setSegments] = useState<CustomerSegment[]>([]);
  const [storedNotifications, setStoredNotifications] = useState<AdminNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [adminUids, setAdminUids] = useState<string[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<MaskedPaymentConfig | null>(null);
  const [emailConfig, setEmailConfig] = useState<EmailProviderPublicStatus | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    return () => {
      root.classList.remove('dark');
    };
  }, [darkMode]);

  const loadAdminCollections = useCallback(async () => {
    if (!isAdmin || !user) return;
    setLoadingAdminData(true);
    try {
      const [
        ordersSnap,
        usersSnap,
        returnsSnap,
        expensesSnap,
        metaSnap,
        movSnap,
        enqSnap,
        subSnap,
        discSnap,
        evtSnap,
        sessSnap,
        abandonedSnap,
        tplSnap,
        cmpSnap,
        segSnap,
        notifSnap,
        auditSnap,
        adminsSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))).catch(() =>
          getDocs(query(collection(db, 'orders'), limit(100)))
        ),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'returns'), limit(100))),
        getDocs(query(collection(db, 'expenses'), limit(100))),
        getDocs(query(collection(db, 'productMeta'), limit(100))),
        getDocs(query(collection(db, 'inventoryMovements'), limit(100))),
        getDocs(query(collection(db, 'wholesaleEnquiries'), limit(100))),
        getDocs(query(collection(db, 'newsletterSubscribers'), limit(150))),
        getDocs(query(collection(db, 'discountCodes'), limit(100))),
        getDocs(query(collection(db, 'analyticsEvents'), limit(150))),
        getDocs(query(collection(db, 'visitorSessions'), limit(150))),
        getDocs(query(collection(db, 'abandonedCarts'), limit(100))),
        getDocs(query(collection(db, 'emailTemplates'), limit(50))),
        getDocs(query(collection(db, 'emailCampaigns'), limit(50))),
        getDocs(query(collection(db, 'customerSegments'), limit(50))),
        getDocs(query(collection(db, 'adminNotifications'), limit(50))),
        getDocs(query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(100))).catch(
          () => getDocs(query(collection(db, 'adminAuditLogs'), limit(100)))
        ),
        getDocs(query(collection(db, 'admins'), limit(50))),
      ]);

      const loadedCustomers = usersSnap.docs.map((d) => ({
        ...(d.data() as Omit<CustomerRecord, 'id'>),
        id: d.id,
      }));
      setCustomers(loadedCustomers);

      // Load private profiles respecting strict owner/admin subcollection rules
      const privEntries = await Promise.all(
        loadedCustomers.slice(0, 60).map(async (c) => {
          try {
            const pDoc = await getDoc(doc(db, 'users', c.uid, 'private', 'profile'));
            if (pDoc.exists()) {
              return [c.uid, pDoc.data() as CustomerPrivateRecord] as const;
            }
          } catch {
            // skip
          }
          return null;
        })
      );
      const privMap: Record<string, CustomerPrivateRecord> = {};
      privEntries.forEach((pair) => {
        if (pair) privMap[pair[0]] = pair[1];
      });
      setPrivateProfiles(privMap);

      const metaMap: Record<string, ProductMetaRecord> = {};
      metaSnap.docs.forEach((d) => {
        metaMap[d.id] = { ...(d.data() as Omit<ProductMetaRecord, 'id'>), id: d.id };
      });
      setProductMeta(metaMap);

      setOrders(ordersSnap.docs.map((d) => ({ ...(d.data() as Omit<OrderRecord, 'id'>), id: d.id })));
      setReturns(returnsSnap.docs.map((d) => ({ ...(d.data() as Omit<ReturnRequest, 'id'>), id: d.id })));
      setExpenses(expensesSnap.docs.map((d) => ({ ...(d.data() as Omit<ExpenseRecord, 'id'>), id: d.id })));
      setMovements(movSnap.docs.map((d) => ({ ...(d.data() as Omit<InventoryMovement, 'id'>), id: d.id })));
      setEnquiries(enqSnap.docs.map((d) => ({ ...(d.data() as Omit<WholesaleEnquiry, 'id'>), id: d.id })));
      setSubscribers(subSnap.docs.map((d) => ({ ...(d.data() as Omit<NewsletterSubscriber, 'id'>), id: d.id })));
      setDiscounts(discSnap.docs.map((d) => ({ ...(d.data() as Omit<DiscountCode, 'id'>), id: d.id })));
      setEvents(evtSnap.docs.map((d) => ({ ...(d.data() as Omit<AnalyticsEvent, 'id'>), id: d.id })));
      setSessions(sessSnap.docs.map((d) => ({ ...(d.data() as Omit<VisitorSession, 'id'>), id: d.id })));
      setAbandonedCarts(
        abandonedSnap.docs.map((d) => ({ ...(d.data() as Omit<AbandonedCartRecord, 'id'>), id: d.id }))
      );
      setTemplates(tplSnap.docs.map((d) => ({ ...(d.data() as Omit<EmailTemplate, 'id'>), id: d.id })));
      setCampaigns(cmpSnap.docs.map((d) => ({ ...(d.data() as Omit<EmailCampaign, 'id'>), id: d.id })));
      setSegments(segSnap.docs.map((d) => ({ ...(d.data() as Omit<CustomerSegment, 'id'>), id: d.id })));
      setStoredNotifications(
        notifSnap.docs.map((d) => ({ ...(d.data() as Omit<AdminNotification, 'id'>), id: d.id }))
      );
      setAuditLogs(auditSnap.docs.map((d) => ({ ...(d.data() as Omit<AdminAuditLog, 'id'>), id: d.id })));
      setAdminUids(adminsSnap.docs.map((d) => d.id));

      const token = await user.getIdToken();
      const [payRes, emailRes] = await Promise.all([
        fetch('/api/admin/payment-config', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/email-config', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (payRes.ok) setPaymentConfig((await payRes.json()) as MaskedPaymentConfig);
      if (emailRes.ok) setEmailConfig((await emailRes.json()) as EmailProviderPublicStatus);
    } catch (err) {
      console.error('Admin load error:', err);
    } finally {
      setLoadingAdminData(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAdminCollections();
    }
  }, [authReady, isAdmin, loadAdminCollections]);

  const handleSeedCatalog = async () => {
    try {
      const batch = writeBatch(db);
      DEFAULT_PRODUCTS.slice(0, 10).forEach((p) => {
        batch.set(doc(db, 'products', p.id), {
          sku: p.sku,
          name: p.name,
          slug: p.slug,
          category: p.category,
          subcategory: p.subcategory,
          description: p.description,
          price: p.price,
          discountPrice: p.discountPrice ?? null,
          priceNgn: p.priceNgn ?? null,
          discountPriceNgn: p.discountPriceNgn ?? null,
          status: 'active',
          sizes: p.sizes,
          colorNames: p.colorNames,
          colorHexes: p.colorHexes,
          images: p.images,
          stock: p.stock,
          featured: p.featured,
          newArrival: p.newArrival,
          popularity: p.popularity,
          collectionTag: p.collectionTag || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();

      const batch2 = writeBatch(db);
      DEFAULT_PRODUCTS.slice(10).forEach((p) => {
        batch2.set(doc(db, 'products', p.id), {
          sku: p.sku,
          name: p.name,
          slug: p.slug,
          category: p.category,
          subcategory: p.subcategory,
          description: p.description,
          price: p.price,
          discountPrice: p.discountPrice ?? null,
          priceNgn: p.priceNgn ?? null,
          discountPriceNgn: p.discountPriceNgn ?? null,
          status: 'active',
          sizes: p.sizes,
          colorNames: p.colorNames,
          colorHexes: p.colorHexes,
          images: p.images,
          stock: p.stock,
          featured: p.featured,
          newArrival: p.newArrival,
          popularity: p.popularity,
          collectionTag: p.collectionTag || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch2.set(doc(db, 'siteSettings', 'main'), {
        ...siteSettings,
        catalogSeeded: true,
        updatedAt: serverTimestamp(),
      });
      await batch2.commit();

      await refreshCatalog();
      showToast('Starter catalog published to Firestore');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  };

  // Merge live operational notifications with persisted Firestore notifications
  const liveNotifications = useMemo<AdminNotification[]>(() => {
    const alerts: AdminNotification[] = [];
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5);
    const outStock = products.filter((p) => p.stock <= 0);
    const pendingOrd = orders.filter((o) => o.status === 'pending');
    const openReturns = returns.filter((r) => r.status === 'requested' || r.status === 'under_review');
    const newWh = enquiries.filter((e) => e.status === 'new');

    if (outStock.length > 0) {
      alerts.push({
        id: 'live-out-stock',
        type: 'stock',
        title: `${outStock.length} Out-of-Stock Styles`,
        detail: outStock.slice(0, 3).map((p) => p.name).join(', '),
        read: false,
        targetTab: 'inventory',
      });
    }
    if (lowStock.length > 0) {
      alerts.push({
        id: 'live-low-stock',
        type: 'stock',
        title: `${lowStock.length} Low-Stock Styles (≤5 units)`,
        detail: lowStock.slice(0, 3).map((p) => p.name).join(', '),
        read: false,
        targetTab: 'inventory',
      });
    }
    if (pendingOrd.length > 0) {
      alerts.push({
        id: 'live-pending-orders',
        type: 'order',
        title: `${pendingOrd.length} Pending Orders Awaiting Processing`,
        detail: pendingOrd.slice(0, 3).map((o) => o.orderNumber).join(', '),
        read: false,
        targetTab: 'orders_pending',
      });
    }
    if (openReturns.length > 0) {
      alerts.push({
        id: 'live-returns',
        type: 'return',
        title: `${openReturns.length} Open Return Requests`,
        detail: openReturns.slice(0, 3).map((r) => r.orderNumber).join(', '),
        read: false,
        targetTab: 'orders_returns',
      });
    }
    if (newWh.length > 0) {
      alerts.push({
        id: 'live-wholesale',
        type: 'wholesale',
        title: `${newWh.length} New Wholesale Enquiries`,
        detail: newWh.slice(0, 3).map((w) => w.businessName).join(', '),
        read: false,
        targetTab: 'wholesale',
      });
    }
    return [...alerts, ...storedNotifications];
  }, [products, orders, returns, enquiries, storedNotifications]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-white text-neutral-950 pt-32 px-6 text-center">
        <p className="text-sm text-neutral-500">Verifying administrator session...</p>
      </div>
    );
  }

  if (!user || !user.emailVerified || !isAdmin) {
    return (
      <div className="min-h-screen bg-white text-neutral-950 pt-28 pb-24 px-6 flex items-center justify-center">
        <div className="max-w-md w-full space-y-5">
          {user && user.emailVerified && !isAdmin && (
            <div className="border border-neutral-300 bg-neutral-50 p-5 text-center space-y-3">
              <p className="text-xs tracking-[0.18em] uppercase text-neutral-500">
                Current Session: {user.email}
              </p>
              <p className="text-sm text-neutral-700">
                This account does not have store administrator permissions. Sign out or sign in below
                with an authorized administrator account.
              </p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-5 py-2 border border-neutral-950 text-xs tracking-[0.16em] uppercase hover:bg-neutral-950 hover:text-white transition-colors"
              >
                Sign Out Current Account
              </button>
            </div>
          )}

          <AuthCredentialPanel modeLabel="admin" />

          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full py-3 border border-neutral-300 text-xs tracking-[0.18em] uppercase hover:border-neutral-950"
          >
            Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  const selectTab = (tab: AdminTabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 pt-20 pb-20 transition-colors">
      <div className="max-w-[1520px] mx-auto px-4 sm:px-8">
        {/* Top Admin Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 border-b border-neutral-200 dark:border-neutral-800 mb-8">
          <div>
            <p className="text-[11px] tracking-[0.22em] uppercase text-neutral-500 dark:text-neutral-400">
              WEALVANO Store Administration
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl mt-1">Admin Command Suite</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!catalogFromFirestore && (
              <button
                type="button"
                onClick={() => void handleSeedCatalog()}
                className="px-4 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.14em] uppercase hover:opacity-90"
              >
                Publish Starter Catalog
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAdminCollections()}
              aria-label="Refresh admin data"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAdminData ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out of administrator dashboard"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen((v) => !v);
                setDesktopSidebarOpen((v) => !v);
              }}
              aria-expanded={mobileMenuOpen || desktopSidebarOpen}
              aria-label="Toggle admin sidebar sections"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-neutral-950 dark:border-white text-xs tracking-[0.14em] uppercase"
            >
              <Menu className="w-4 h-4" />
              <span>Sections</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Grouped Sticky Responsive Sidebar */}
          <aside
            className={`lg:col-span-3 xl:col-span-2 lg:sticky lg:top-24 ${
              mobileMenuOpen ? 'block' : 'hidden'
            } ${desktopSidebarOpen ? 'lg:block' : 'lg:hidden'}`}
          >
            <nav
              aria-label="Admin sections"
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-3 space-y-5 max-h-[82vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between px-3 pb-2 border-b border-neutral-100 dark:border-neutral-800">
                <span className="text-[10px] tracking-[0.2em] uppercase text-neutral-500 font-semibold">
                  Navigation
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setDesktopSidebarOpen(false);
                  }}
                  aria-label="Close admin menu"
                  className="p-1 text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {ADMIN_SIDEBAR_GROUPS.map((grp) => (
                <div key={grp.group}>
                  <p className="px-3 pb-1.5 text-[10px] tracking-[0.2em] uppercase text-neutral-400 dark:text-neutral-500 font-semibold">
                    {grp.group}
                  </p>
                  <div className="space-y-0.5">
                    {grp.items.map((item) => {
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectTab(item.id)}
                          className={`w-full text-left px-3 py-2 text-[11px] tracking-[0.12em] uppercase transition-colors ${
                            active
                              ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-medium'
                              : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          {/* Main Admin Workspace */}
          <main className={`${desktopSidebarOpen ? 'lg:col-span-9 xl:col-span-10' : 'lg:col-span-12'} min-w-0`}>
            {(activeTab === 'overview' || activeTab === 'analytics_summary') && (
              <AdminOverviewTab
                mode={activeTab}
                preset={preset}
                onPresetChange={setPreset}
                customStart={customStart}
                customEnd={customEnd}
                onCustomStartChange={setCustomStart}
                onCustomEndChange={setCustomEnd}
                window={dateWindow}
                orders={orders}
                customers={customers}
                products={products}
                returns={returns}
                expenses={expenses}
                productMeta={productMeta}
                events={events}
                sessions={sessions}
                notifications={liveNotifications}
                onNavigateTab={selectTab}
                onQuickAddProduct={() => {
                  setProductFormRequestKey((k) => k + 1);
                  selectTab('products');
                }}
              />
            )}

            {(activeTab === 'products' ||
              activeTab === 'categories' ||
              activeTab === 'collections' ||
              activeTab === 'inventory' ||
              activeTab === 'homepage_content' ||
              activeTab === 'banners') && (
              <AdminCatalogTabs
                section={activeTab}
                user={user}
                products={products}
                productMeta={productMeta}
                movements={movements}
                promoBanners={promoBanners}
                siteSettings={siteSettings}
                catalogFromFirestore={catalogFromFirestore}
                onRefreshCatalog={refreshCatalog}
                onReloadAdmin={loadAdminCollections}
                showToast={showToast}
                productFormRequestKey={productFormRequestKey}
              />
            )}

            {activeTab === 'socials' && (
              <AdminSocialsTab
                user={user}
                siteSettings={siteSettings}
                onRefreshCatalog={refreshCatalog}
                showToast={showToast}
              />
            )}

            {(activeTab === 'customers_users' ||
              activeTab === 'customers_profiles' ||
              activeTab === 'customers_activity' ||
              activeTab === 'newsletter' ||
              activeTab === 'orders_all' ||
              activeTab === 'orders_pending' ||
              activeTab === 'orders_processing' ||
              activeTab === 'orders_shipped' ||
              activeTab === 'orders_delivered' ||
              activeTab === 'orders_cancelled' ||
              activeTab === 'orders_returns') && (
              <AdminCustomersOrdersTabs
                section={activeTab}
                user={user}
                products={products}
                customers={customers}
                privateProfiles={privateProfiles}
                orders={orders}
                returns={returns}
                events={events}
                abandonedCarts={abandonedCarts}
                subscribers={subscribers}
                storeName={siteSettings.storeName}
                supportEmail={siteSettings.storeSupportEmail}
                taxLabel={siteSettings.taxLabel}
                onReloadAdmin={loadAdminCollections}
                showToast={showToast}
              />
            )}

            {(activeTab === 'revenue' ||
              activeTab === 'sales_reports' ||
              activeTab === 'profit_expenses' ||
              activeTab === 'transactions' ||
              activeTab === 'refund_reports' ||
              activeTab === 'traffic' ||
              activeTab === 'visitor_analytics' ||
              activeTab === 'funnel' ||
              activeTab === 'product_performance' ||
              activeTab === 'wholesale' ||
              activeTab === 'reports') && (
              <AdminFinanceAnalyticsTabs
                section={activeTab}
                user={user}
                preset={preset}
                onPresetChange={setPreset}
                customStart={customStart}
                customEnd={customEnd}
                onCustomStartChange={setCustomStart}
                onCustomEndChange={setCustomEnd}
                window={dateWindow}
                orders={orders}
                returns={returns}
                expenses={expenses}
                products={products}
                productMeta={productMeta}
                movements={movements}
                customers={customers}
                privateProfiles={privateProfiles}
                discounts={discounts}
                campaigns={campaigns}
                subscribers={subscribers}
                events={events}
                sessions={sessions}
                abandonedCarts={abandonedCarts}
                enquiries={enquiries}
                onReloadAdmin={loadAdminCollections}
                showToast={showToast}
              />
            )}

            {(activeTab === 'email_campaigns' ||
              activeTab === 'email_templates' ||
              activeTab === 'abandoned_carts' ||
              activeTab === 'segments' ||
              activeTab === 'discounts') && (
              <AdminMarketingEmailTabs
                section={activeTab}
                user={user}
                products={products}
                customers={customers}
                privateProfiles={privateProfiles}
                orders={orders}
                subscribers={subscribers}
                templates={templates}
                campaigns={campaigns}
                segments={segments}
                abandonedCarts={abandonedCarts}
                discounts={discounts}
                siteSettings={siteSettings}
                emailConfig={emailConfig}
                onReloadAdmin={loadAdminCollections}
                onRefreshCatalog={refreshCatalog}
                showToast={showToast}
              />
            )}

            {(activeTab === 'notifications' ||
              activeTab === 'store_settings' ||
              activeTab === 'payment_settings' ||
              activeTab === 'email_settings' ||
              activeTab === 'shipping_settings' ||
              activeTab === 'admin_users' ||
              activeTab === 'permissions' ||
              activeTab === 'audit_logs') && (
              <AdminSettingsNotificationsTabs
                section={activeTab}
                user={user}
                siteSettings={siteSettings}
                paymentConfig={paymentConfig}
                emailConfig={emailConfig}
                notifications={liveNotifications}
                auditLogs={auditLogs}
                products={products}
                orders={orders}
                returns={returns}
                enquiries={enquiries}
                adminUids={adminUids}
                onNavigateTab={selectTab}
                onRefreshCatalog={refreshCatalog}
                onReloadAdmin={loadAdminCollections}
                showToast={showToast}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
