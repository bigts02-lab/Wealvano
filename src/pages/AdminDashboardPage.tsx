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
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
  Store,
  Sun,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { useStore } from '../context/StoreContext';
import { AuthCredentialPanel } from '../components/AuthCredentialPanel';
import { DEFAULT_PRODUCTS, DEFAULT_SITE_SETTINGS } from '../data/catalogSeed';
import type {
  AbandonedCartRecord,
  AdminAuditLog,
  AdminMenuGroupOrder,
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
  moveAdminGroup,
  moveAdminMenuItem,
  resolveOrderedAdminMenu,
  serializeAdminMenuOrder,
} from '../utils/adminMenu';
import { buildFirestoreSiteSettingsPayload } from '../utils/commerce';
import {
  ADMIN_SIDEBAR_GROUPS,
  type AdminTabId,
  type MaskedPaymentConfig,
  renderAdminTabIcon,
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
    categories,
    firestoreProductIds,
    catalogFromFirestore,
    refreshCatalog,
    navigate,
    showToast,
  } = useStore();

  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [arrangeMenuMode, setArrangeMenuMode] = useState(false);
  const [savingMenuOrder, setSavingMenuOrder] = useState(false);
  const [localMenuOrder, setLocalMenuOrder] = useState<AdminMenuGroupOrder[] | undefined>(() => {
    try {
      const raw = localStorage.getItem('wealvano_admin_menu_order_v1');
      if (raw) return JSON.parse(raw) as AdminMenuGroupOrder[];
    } catch {
      // ignore
    }
    return undefined;
  });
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
  const [paymentLoadError, setPaymentLoadError] = useState<string | null>(null);
  const [emailLoadError, setEmailLoadError] = useState<string | null>(null);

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

      setPaymentLoadError(null);
      setEmailLoadError(null);
      const token = await user.getIdToken();
      const [payRes, emailRes] = await Promise.all([
        fetch('/api/admin/payment-config', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
        fetch('/api/admin/email-config', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
      ]);
      if (payRes && payRes.ok) {
        setPaymentConfig((await payRes.json()) as MaskedPaymentConfig);
      } else {
        setPaymentLoadError('Could not load saved server payment settings. Showing editable defaults.');
      }
      if (emailRes && emailRes.ok) {
        setEmailConfig((await emailRes.json()) as EmailProviderPublicStatus);
      } else {
        setEmailLoadError('Could not load saved email configuration. Showing editable defaults.');
      }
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
      const payload = buildFirestoreSiteSettingsPayload(
        siteSettings,
        { catalogSeeded: true },
        DEFAULT_SITE_SETTINGS
      );
      batch2.set(doc(db, 'siteSettings', 'main'), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      await batch2.commit();

      await refreshCatalog();
      showToast('Starter catalog published to Firestore');
    } catch (err) {
      console.error('Seed catalog error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to publish starter catalog');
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

  const activeMenuOrderSource =
    siteSettings.adminMenuOrder && siteSettings.adminMenuOrder.length > 0
      ? siteSettings.adminMenuOrder
      : localMenuOrder;

  const orderedMenuGroups = useMemo(
    () => resolveOrderedAdminMenu(ADMIN_SIDEBAR_GROUPS, activeMenuOrderSource),
    [activeMenuOrderSource]
  );

  const persistAdminMenuGroups = async (
    nextGroups: ReturnType<typeof resolveOrderedAdminMenu<AdminTabId>>,
    successToast: string
  ) => {
    const serialized = serializeAdminMenuOrder(nextGroups);
    setLocalMenuOrder(serialized);
    try {
      localStorage.setItem('wealvano_admin_menu_order_v1', JSON.stringify(serialized));
    } catch {
      // ignore storage quota errors
    }
    setSavingMenuOrder(true);
    try {
      const payload = buildFirestoreSiteSettingsPayload(
        siteSettings,
        { adminMenuOrder: serialized },
        DEFAULT_SITE_SETTINGS
      );
      await setDoc(doc(db, 'siteSettings', 'main'), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      await refreshCatalog();
      showToast(successToast);
    } catch (err) {
      console.error('Save admin menu order error:', err);
      showToast('Menu layout updated locally (sync retry needed)');
    } finally {
      setSavingMenuOrder(false);
    }
  };

  const selectTab = (tab: AdminTabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const activeTabLabel =
    orderedMenuGroups.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label || 'Dashboard';

  const renderMenuNavigationContent = (isMobile: boolean) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800 gap-2">
        <div>
          <p className="text-[10px] tracking-[0.2em] uppercase text-indigo-600 dark:text-indigo-400 font-semibold">
            {siteSettings.storeName || 'WEALVANO'}
          </p>
          <p className="font-editorial text-lg leading-tight">Admin Menu</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={savingMenuOrder}
            onClick={() => setArrangeMenuMode((v) => !v)}
            title={arrangeMenuMode ? 'Finish arranging menu' : 'Arrange menu order'}
            aria-pressed={arrangeMenuMode}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] uppercase tracking-[0.1em] font-medium transition-colors ${
              arrangeMenuMode
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-indigo-500 hover:text-indigo-600'
            }`}
          >
            {arrangeMenuMode ? <Check className="w-3 h-3" /> : <ArrowUpDown className="w-3 h-3" />}
            <span>{arrangeMenuMode ? 'Done' : 'Arrange'}</span>
          </button>
          {arrangeMenuMode && (
            <button
              type="button"
              disabled={savingMenuOrder}
              onClick={() =>
                void persistAdminMenuGroups(
                  resolveOrderedAdminMenu(ADMIN_SIDEBAR_GROUPS, undefined),
                  'Admin menu restored to default layout'
                )
              }
              title="Reset menu order to default"
              aria-label="Reset admin menu order"
              className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-indigo-600 hover:border-indigo-500"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileMenuOpen(false);
              else setDesktopSidebarOpen(false);
            }}
            aria-label={isMobile ? 'Close mobile admin menu' : 'Close admin menu'}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-indigo-600 dark:hover:text-indigo-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {orderedMenuGroups.map((grp, grpIdx) => (
        <div key={grp.group} className="space-y-1">
          <div className="flex items-center justify-between px-2.5 pb-1">
            <p className="text-[10px] tracking-[0.18em] uppercase text-neutral-400 dark:text-neutral-500 font-semibold">
              {grp.group}
            </p>
            {arrangeMenuMode && (
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={savingMenuOrder || grpIdx === 0}
                  onClick={() =>
                    void persistAdminMenuGroups(
                      moveAdminGroup(orderedMenuGroups, grpIdx, -1),
                      `Moved "${grp.group}" group up`
                    )
                  }
                  aria-label={`Move ${grp.group} group up`}
                  className="p-0.5 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-indigo-600 disabled:opacity-25"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={savingMenuOrder || grpIdx === orderedMenuGroups.length - 1}
                  onClick={() =>
                    void persistAdminMenuGroups(
                      moveAdminGroup(orderedMenuGroups, grpIdx, 1),
                      `Moved "${grp.group}" group down`
                    )
                  }
                  aria-label={`Move ${grp.group} group down`}
                  className="p-0.5 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-indigo-600 disabled:opacity-25"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
          <div className="space-y-0.5">
            {grp.items.map((item, itemIdx) => {
              const active = activeTab === item.id;
              return (
                <div key={item.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectTab(item.id)}
                    className={`flex-1 min-w-0 flex items-center gap-2.5 text-left px-3 py-2 rounded-lg text-[11px] tracking-[0.08em] uppercase transition-all ${
                      active
                        ? 'bg-indigo-600 dark:bg-indigo-500 text-white font-medium shadow-xs shadow-indigo-600/20'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-indigo-50/90 hover:text-indigo-700 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-200'
                    }`}
                  >
                    {renderAdminTabIcon(item.id)}
                    <span className="truncate">{item.label}</span>
                  </button>
                  {arrangeMenuMode && (
                    <div className="inline-flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={savingMenuOrder || itemIdx === 0}
                        onClick={() =>
                          void persistAdminMenuGroups(
                            moveAdminMenuItem(orderedMenuGroups, grpIdx, itemIdx, -1),
                            `Moved "${item.label}" up`
                          )
                        }
                        aria-label={`Move ${item.label} up`}
                        className="p-1 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-indigo-600 disabled:opacity-25"
                      >
                        <ArrowUp className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={savingMenuOrder || itemIdx === grp.items.length - 1}
                        onClick={() =>
                          void persistAdminMenuGroups(
                            moveAdminMenuItem(orderedMenuGroups, grpIdx, itemIdx, 1),
                            `Moved "${item.label}" down`
                          )
                        }
                        aria-label={`Move ${item.label} down`}
                        className="p-1 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-indigo-600 disabled:opacity-25"
                      >
                        <ArrowDown className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="admin-shell min-h-screen bg-neutral-50 dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 pb-20 transition-colors">
      {/* Dedicated Top Admin Bar: Admin Menu + Switch to Store placed cleanly above left */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-neutral-950/95 backdrop-blur border-b border-neutral-200 dark:border-neutral-800 px-3 sm:px-8 py-2.5">
        <div className="max-w-[1520px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* Above-Left Cluster: Admin Menu Toggle + Switch to Store + Active Section */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                  setDesktopSidebarOpen((v) => !v);
                } else {
                  setMobileMenuOpen((v) => !v);
                }
              }}
              aria-label="Toggle admin menu"
              aria-expanded={desktopSidebarOpen || mobileMenuOpen}
              aria-pressed={desktopSidebarOpen || mobileMenuOpen}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg border text-[11px] font-medium tracking-[0.14em] uppercase transition-colors shrink-0 ${
                desktopSidebarOpen || mobileMenuOpen
                  ? 'bg-indigo-600 dark:bg-indigo-500 text-white border-indigo-600 dark:border-indigo-400 shadow-xs shadow-indigo-600/20'
                  : 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 border-neutral-300 dark:border-neutral-700 hover:bg-indigo-50 hover:text-indigo-700'
              }`}
            >
              {mobileMenuOpen ? <X className="w-4 h-4 shrink-0" /> : <Menu className="w-4 h-4 shrink-0" />}
              <span>Admin Menu</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Switch to store"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 dark:hover:bg-indigo-500 dark:hover:text-white text-[11px] font-medium tracking-[0.14em] uppercase transition-colors shrink-0"
            >
              <Store className="w-3.5 h-3.5 shrink-0" />
              <span>Switch to Store</span>
            </button>

            <div className="hidden md:flex items-center gap-2 pl-2 border-l border-neutral-200 dark:border-neutral-800 min-w-0">
              <span className="text-[10px] tracking-[0.18em] uppercase text-neutral-400 shrink-0">
                Section
              </span>
              <span className="text-xs font-medium tracking-[0.1em] uppercase text-indigo-600 dark:text-indigo-400 truncate">
                {activeTabLabel}
              </span>
            </div>
          </div>

          {/* Right Utility Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!catalogFromFirestore && (
              <button
                type="button"
                onClick={() => void handleSeedCatalog()}
                className="px-3 sm:px-4 py-2 rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white text-[11px] font-medium tracking-[0.14em] uppercase hover:bg-indigo-700 shadow-xs shadow-indigo-600/20"
              >
                <span className="hidden sm:inline">Publish Starter Catalog</span>
                <span className="sm:hidden">Publish</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAdminCollections()}
              aria-label="Refresh admin data"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-200 text-[11px] tracking-[0.14em] uppercase"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAdminData ? 'animate-spin text-indigo-600' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-pressed={darkMode}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border text-[11px] tracking-[0.14em] uppercase transition-colors ${
                darkMode
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'border-neutral-300 bg-white hover:bg-indigo-50 hover:text-indigo-700'
              }`}
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out of administrator dashboard"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 text-[11px] tracking-[0.14em] uppercase"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Admin Navigation Drawer (Left) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
          />
          <nav
            aria-label="Mobile admin navigation"
            className="fixed top-0 left-0 bottom-0 w-[86vw] max-w-xs bg-white dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-800 p-4 overflow-y-auto space-y-5 shadow-2xl flex flex-col justify-between"
          >
            {renderMenuNavigationContent(true)}

            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-600 hover:text-white text-xs font-medium tracking-[0.14em] uppercase"
              >
                <Store className="w-4 h-4" />
                <span>Switch to Store</span>
              </button>
            </div>
          </nav>
        </div>
      )}

      <div className="max-w-[1520px] mx-auto px-4 sm:px-8 pt-6">
        {/* Clean Suite Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-neutral-200 dark:border-neutral-800 mb-6">
          <div>
            <p className="text-[11px] tracking-[0.22em] uppercase text-indigo-600 dark:text-indigo-400 font-medium">
              {siteSettings.storeName || 'WEALVANO'} Store Administration
            </p>
            <h1 className="font-editorial text-2xl sm:text-4xl mt-1">Admin Command Suite</h1>
          </div>
          <p className="text-[11px] tracking-[0.16em] uppercase text-neutral-500 dark:text-neutral-400 lg:hidden">
            Active Section: <span className="text-indigo-600 dark:text-indigo-400 font-medium">{activeTabLabel}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Desktop Sticky Left Sidebar (directly under top-left Admin Menu button) */}
          <aside
            className={`hidden lg:col-span-3 xl:col-span-2 lg:sticky lg:top-[4.75rem] ${
              desktopSidebarOpen ? 'lg:block' : 'lg:hidden'
            }`}
          >
            <nav
              aria-label="Admin sections"
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 space-y-4 max-h-[calc(100vh-6rem)] overflow-y-auto shadow-xs"
            >
              {renderMenuNavigationContent(false)}

              <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white text-[11px] font-medium tracking-[0.12em] uppercase transition-colors"
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Switch to Store</span>
                </button>
              </div>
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
                categories={categories}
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
                categories={categories}
                firestoreProductIds={firestoreProductIds}
                productMeta={productMeta}
                movements={movements}
                promoBanners={promoBanners}
                siteSettings={siteSettings}
                catalogFromFirestore={catalogFromFirestore}
                onRefreshCatalog={refreshCatalog}
                onReloadAdmin={loadAdminCollections}
                onOpenRoute={navigate}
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
                socialLinks={siteSettings.socialLinks}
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
                onNavigateTab={selectTab}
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
                paymentLoadError={paymentLoadError}
                emailLoadError={emailLoadError}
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
