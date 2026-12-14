import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Eye, EyeOff, KeyRound, Plus, Trash2, Upload } from 'lucide-react';
import { ADMIN_EMAIL, ADMIN_EMAILS, db } from '../../firebase';
import { DEFAULT_SITE_SETTINGS } from '../../data/catalogSeed';
import { useStore } from '../../context/StoreContext';
import type {
  AdminAuditLog,
  AdminNotification,
  BrandDisplayMode,
  CustomPaymentMethod,
  EmailProviderPublicStatus,
  EmailProviderType,
  OrderRecord,
  Product,
  ReturnRequest,
  SiteSettings,
  StoreRegionKey,
  WholesaleEnquiry,
} from '../../types/store';
import { DEFAULT_FX_RATES, STORE_REGION_LIST } from '../../utils/currency';
import { toMillis } from '../../utils/analytics';
import { buildFirestoreSiteSettingsPayload, slugify } from '../../utils/commerce';
import { BrandMark } from '../BrandMark';
import {
  type AdminTabId,
  DEFAULT_EMAIL_CONFIG_STATUS,
  DEFAULT_MASKED_PAYMENT_CONFIG,
  logAdminAction,
  type MaskedPaymentConfig,
  uploadAdminImage,
} from './AdminShared';

export function AdminSettingsNotificationsTabs({
  section,
  user,
  siteSettings,
  paymentConfig,
  emailConfig,
  paymentLoadError,
  emailLoadError,
  notifications,
  auditLogs,
  products,
  orders,
  returns,
  enquiries,
  adminUids,
  onNavigateTab,
  onRefreshCatalog,
  onReloadAdmin,
  showToast,
}: {
  section:
    | 'notifications'
    | 'store_settings'
    | 'payment_settings'
    | 'email_settings'
    | 'shipping_settings'
    | 'admin_users'
    | 'permissions'
    | 'audit_logs';
  user: User;
  siteSettings: SiteSettings;
  paymentConfig: MaskedPaymentConfig | null;
  emailConfig: EmailProviderPublicStatus | null;
  paymentLoadError?: string | null;
  emailLoadError?: string | null;
  notifications: AdminNotification[];
  auditLogs: AdminAuditLog[];
  products: Product[];
  orders: OrderRecord[];
  returns: ReturnRequest[];
  enquiries: WholesaleEnquiry[];
  adminUids: string[];
  onNavigateTab: (tab: AdminTabId) => void;
  onRefreshCatalog: () => Promise<void>;
  onReloadAdmin: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const actorEmail = user.email || ADMIN_EMAIL;

  // Store, Tax, Currency & Shipping settings
  const [storeForm, setStoreForm] = useState({
    storeName: siteSettings.storeName || 'WEALVANO',
    applyStoreNameToHeader: siteSettings.applyStoreNameToHeader !== false,
    storeSupportEmail: siteSettings.storeSupportEmail || 'support@wealvano.com',
    brandDisplayMode: (siteSettings.brandDisplayMode || 'both') as BrandDisplayMode,
    brandLogoUrl: siteSettings.brandLogoUrl || '',
    standardShippingRate: String(siteSettings.standardShippingRate),
    expressShippingRate: String(siteSettings.expressShippingRate),
    freeShippingThreshold: String(siteSettings.freeShippingThreshold),
    taxLabel: siteSettings.taxLabel || 'VAT',
    taxRatePercent: String(siteSettings.taxRatePercent ?? 7.5),
    defaultStoreRegion: (siteSettings.defaultStoreRegion || 'GB') as StoreRegionKey,
    ngnPerGbp: String(siteSettings.ngnPerGbp ?? DEFAULT_FX_RATES.ngnPerGbp),
    usdPerGbp: String(siteSettings.usdPerGbp ?? DEFAULT_FX_RATES.usdPerGbp),
    eurPerGbp: String(siteSettings.eurPerGbp ?? DEFAULT_FX_RATES.eurPerGbp),
    cadPerGbp: String(siteSettings.cadPerGbp ?? DEFAULT_FX_RATES.cadPerGbp),
  });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setStoreForm({
      storeName: siteSettings.storeName || 'WEALVANO',
      applyStoreNameToHeader: siteSettings.applyStoreNameToHeader !== false,
      storeSupportEmail: siteSettings.storeSupportEmail || 'support@wealvano.com',
      brandDisplayMode: (siteSettings.brandDisplayMode || 'both') as BrandDisplayMode,
      brandLogoUrl: siteSettings.brandLogoUrl || '',
      standardShippingRate: String(siteSettings.standardShippingRate),
      expressShippingRate: String(siteSettings.expressShippingRate),
      freeShippingThreshold: String(siteSettings.freeShippingThreshold),
      taxLabel: siteSettings.taxLabel || 'VAT',
      taxRatePercent: String(siteSettings.taxRatePercent ?? 7.5),
      defaultStoreRegion: (siteSettings.defaultStoreRegion || 'GB') as StoreRegionKey,
      ngnPerGbp: String(siteSettings.ngnPerGbp ?? DEFAULT_FX_RATES.ngnPerGbp),
      usdPerGbp: String(siteSettings.usdPerGbp ?? DEFAULT_FX_RATES.usdPerGbp),
      eurPerGbp: String(siteSettings.eurPerGbp ?? DEFAULT_FX_RATES.eurPerGbp),
      cadPerGbp: String(siteSettings.cadPerGbp ?? DEFAULT_FX_RATES.cadPerGbp),
    });
  }, [siteSettings]);

  // Payment config state
  const [payDraft, setPayDraft] = useState<MaskedPaymentConfig>(
    () => paymentConfig || DEFAULT_MASKED_PAYMENT_CONFIG
  );
  const [secretInputs, setSecretInputs] = useState({
    stripeSecret: '',
    paystackSecret: '',
    paypalSecret: '',
  });
  const [savingPayments, setSavingPayments] = useState(false);
  const [customMethodFormOpen, setCustomMethodFormOpen] = useState(false);
  const [editingCustomMethodId, setEditingCustomMethodId] = useState<string | null>(null);
  const [customMethodForm, setCustomMethodForm] = useState({
    name: '',
    description: '',
    accountDetails: '',
    instructions: '',
    enabled: true,
  });

  useEffect(() => {
    if (paymentConfig) {
      setPayDraft({
        ...DEFAULT_MASKED_PAYMENT_CONFIG,
        ...paymentConfig,
        customMethods: paymentConfig.customMethods || [],
      });
    }
  }, [paymentConfig]);

  // Email provider state
  const [emailDraft, setEmailDraft] = useState<EmailProviderPublicStatus>(
    () => emailConfig || DEFAULT_EMAIL_CONFIG_STATUS
  );
  const [emailApiKeyInput, setEmailApiKeyInput] = useState('');
  const [testEmailTo, setTestEmailTo] = useState(actorEmail);
  const [savingEmail, setSavingEmail] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);

  useEffect(() => {
    if (emailConfig) {
      setEmailDraft(emailConfig);
    }
  }, [emailConfig]);

  // Admin UIDs & Password Change
  const { changePassword } = useStore();
  const [newAdminUid, setNewAdminUid] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // NOTIFICATIONS
  if (section === 'notifications') {
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5);
    const outStock = products.filter((p) => p.stock <= 0);
    const pendingOrders = orders.filter((o) => o.status === 'pending');
    const openReturns = returns.filter((r) => r.status === 'requested' || r.status === 'under_review');
    const newWholesale = enquiries.filter((e) => e.status === 'new');

    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Notification Centre</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('orders_pending')}
            className="text-left bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 hover:border-indigo-500 transition-colors shadow-xs"
          >
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Pending Orders</p>
            <p className="font-editorial text-3xl mt-1">{pendingOrders.length}</p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('orders_returns')}
            className="text-left bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 hover:border-indigo-500 transition-colors shadow-xs"
          >
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Open Returns</p>
            <p className="font-editorial text-3xl mt-1">{openReturns.length}</p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="text-left bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 hover:border-indigo-500 transition-colors shadow-xs"
          >
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Low / Out Stock</p>
            <p className="font-editorial text-3xl mt-1">
              {lowStock.length} / {outStock.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('wholesale')}
            className="text-left bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 hover:border-indigo-500 transition-colors shadow-xs"
          >
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">New Wholesale</p>
            <p className="font-editorial text-3xl mt-1">{newWholesale.length}</p>
          </button>
        </div>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden shadow-xs">
          {notifications.length === 0 ? (
            <p className="p-6 text-sm text-neutral-500">No persisted alert entries yet.</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 flex items-center justify-between gap-4 text-xs sm:text-sm">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">
                    {n.type} · {n.read ? 'Read' : 'Unread'}
                  </p>
                  <p className="font-medium mt-0.5">{n.title}</p>
                  <p className="text-xs text-neutral-500 mt-0.5">{n.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (!n.id.startsWith('live-')) {
                        await updateDoc(doc(db, 'adminNotifications', n.id), { read: !n.read });
                        await onReloadAdmin();
                      } else if (n.targetTab) {
                        onNavigateTab(n.targetTab as AdminTabId);
                      }
                    } catch (err) {
                      console.error('Failed to update notification:', err);
                      showToast('Could not update alert status');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs uppercase tracking-[0.12em] hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0 transition-colors"
                >
                  {n.id.startsWith('live-') ? 'Inspect' : n.read ? 'Mark Unread' : 'Mark Read'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // STORE SETTINGS OR SHIPPING SETTINGS
  if (section === 'store_settings' || section === 'shipping_settings') {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSavingSettings(true);
          try {
            const payload = buildFirestoreSiteSettingsPayload(
              siteSettings,
              {
                storeName: storeForm.storeName.trim() || 'WEALVANO',
                applyStoreNameToHeader: storeForm.applyStoreNameToHeader,
                storeSupportEmail: storeForm.storeSupportEmail.trim() || 'support@wealvano.com',
                brandDisplayMode: storeForm.brandDisplayMode,
                brandLogoUrl: storeForm.brandLogoUrl.trim(),
                standardShippingRate: Math.max(0, Number(storeForm.standardShippingRate) || 0),
                expressShippingRate: Math.max(0, Number(storeForm.expressShippingRate) || 0),
                freeShippingThreshold: Math.max(0, Number(storeForm.freeShippingThreshold) || 0),
                taxLabel: storeForm.taxLabel.trim() || 'VAT',
                taxRatePercent: Math.min(50, Math.max(0, Number(storeForm.taxRatePercent) || 0)),
                defaultStoreRegion: storeForm.defaultStoreRegion,
                ngnPerGbp: Math.max(1, Number(storeForm.ngnPerGbp) || DEFAULT_FX_RATES.ngnPerGbp),
                usdPerGbp: Math.max(0.01, Number(storeForm.usdPerGbp) || DEFAULT_FX_RATES.usdPerGbp),
                eurPerGbp: Math.max(0.01, Number(storeForm.eurPerGbp) || DEFAULT_FX_RATES.eurPerGbp),
                cadPerGbp: Math.max(0.01, Number(storeForm.cadPerGbp) || DEFAULT_FX_RATES.cadPerGbp),
              },
              DEFAULT_SITE_SETTINGS
            );
            await setDoc(doc(db, 'siteSettings', 'main'), {
              ...payload,
              updatedAt: serverTimestamp(),
            });
            await logAdminAction({
              actorEmail,
              action: `settings.${section}_updated`,
              entityType: 'siteSettings',
              entityId: 'main',
              summary: `Saved ${section.replace('_', ' ')} (${storeForm.storeName}, Tax ${storeForm.taxRatePercent}%)`,
            });
            await onRefreshCatalog();
            showToast('Store settings saved');
          } catch (err) {
            console.error('Failed to save siteSettings:', err);
            showToast('Could not save store settings — check permissions or input values');
          } finally {
            setSavingSettings(false);
          }
        }}
        className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-6 max-w-3xl shadow-xs"
      >
        <h2 className="font-editorial text-2xl sm:text-3xl">
          {section === 'shipping_settings'
            ? 'Shipping, Tax & Regional Currencies'
            : 'Store Identity, Tax & Brand Display'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="store-name-input" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Brand / Store Name
            </label>
            <input
              id="store-name-input"
              type="text"
              value={storeForm.storeName}
              onChange={(e) => setStoreForm({ ...storeForm, storeName: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="store-email-input" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Support Email
            </label>
            <input
              id="store-email-input"
              type="email"
              value={storeForm.storeSupportEmail}
              onChange={(e) => setStoreForm({ ...storeForm, storeSupportEmail: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Header Store Name Scope Toggle */}
        <div className="border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-500">
              Store Name Header Option
            </p>
            <p className="text-xs text-neutral-500 mt-0.5">
              Changing Store Name updates footer, checkout, invoices, and browser titles. Choose whether the top site header updates too or stays as WEALVANO.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setStoreForm({ ...storeForm, applyStoreNameToHeader: true })}
              className={`text-left p-3 border transition-colors ${
                storeForm.applyStoreNameToHeader
                  ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-500'
              }`}
            >
              <p className="text-xs font-medium uppercase tracking-[0.12em]">Include Top Header</p>
              <p className="text-[11px] opacity-75 mt-0.5">
                Show "{storeForm.storeName || 'WEALVANO'}" across header, footer & entire site
              </p>
            </button>
            <button
              type="button"
              onClick={() => setStoreForm({ ...storeForm, applyStoreNameToHeader: false })}
              className={`text-left p-3 border transition-colors ${
                !storeForm.applyStoreNameToHeader
                  ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-500'
              }`}
            >
              <p className="text-xs font-medium uppercase tracking-[0.12em]">Exclude Top Header</p>
              <p className="text-[11px] opacity-75 mt-0.5">
                Keep "WEALVANO" in top header while footer & store use "{storeForm.storeName || 'WEALVANO'}"
              </p>
            </button>
          </div>
        </div>

        {section === 'store_settings' && (
          <div className="border border-neutral-200 dark:border-neutral-800 p-5 space-y-5">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-neutral-500 mb-1">
                Header & Footer Brand Presentation
              </p>
              <p className="text-xs text-neutral-500">
                Choose whether visitors see your Brand Name, your Emblem / Custom Logo, or both together.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'both' as const, title: 'Name & Logo', desc: 'Emblem + Wordmark' },
                { id: 'name' as const, title: 'Brand Name Only', desc: 'Minimal editorial text' },
                { id: 'logo' as const, title: 'Logo Only', desc: 'Emblem or uploaded mark' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStoreForm({ ...storeForm, brandDisplayMode: opt.id })}
                  className={`text-left p-3.5 border transition-colors ${
                    storeForm.brandDisplayMode === opt.id
                      ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                      : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-500'
                  }`}
                >
                  <p className="text-xs font-medium uppercase tracking-[0.14em]">{opt.title}</p>
                  <p className="text-[11px] opacity-75 mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <label htmlFor="brand-logo-url" className="block text-xs uppercase tracking-[0.12em] text-neutral-500">
                Custom Logo Image URL (Optional — uses WEALVANO square monogram when empty)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="brand-logo-url"
                  type="text"
                  value={storeForm.brandLogoUrl}
                  onChange={(e) => setStoreForm({ ...storeForm, brandLogoUrl: e.target.value })}
                  placeholder="https://... or upload logo image"
                  className="flex-1 min-w-[220px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
                />
                <label className="inline-flex items-center gap-1.5 px-4 py-2 border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-[0.12em] cursor-pointer hover:border-neutral-950">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Logo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const url = await uploadAdminImage(file, user, showToast);
                      if (url) setStoreForm((f) => ({ ...f, brandLogoUrl: url }));
                    }}
                  />
                </label>
                {storeForm.brandLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setStoreForm({ ...storeForm, brandLogoUrl: '' })}
                    className="px-3 py-2 border border-neutral-300 dark:border-neutral-700 text-xs uppercase"
                  >
                    Reset Emblem
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="bg-white border border-neutral-200 p-4 text-center">
                <p className="text-[10px] uppercase tracking-[0.16em] text-neutral-400 mb-3">
                  Light Header Preview
                </p>
                <div className="flex justify-center">
                  <BrandMark
                    mode={storeForm.brandDisplayMode}
                    logoUrl={storeForm.brandLogoUrl}
                    brandName={storeForm.storeName}
                  />
                </div>
              </div>
              <div className="bg-neutral-950 border border-neutral-800 p-4 text-center">
                <p className="text-[10px] uppercase tracking-[0.16em] text-neutral-400 mb-3">
                  Dark / Hero Preview
                </p>
                <div className="flex justify-center">
                  <BrandMark
                    inverted
                    mode={storeForm.brandDisplayMode}
                    logoUrl={storeForm.brandLogoUrl}
                    brandName={storeForm.storeName}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tax Fee & Regional Currency Configuration */}
        <div className="border border-neutral-200 dark:border-neutral-800 p-5 space-y-4 tabular-nums">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-500">
              Tax Fee &amp; Regional Store Pricing
            </p>
            <p className="text-xs text-neutral-500 mt-0.5">
              Set the checkout tax percentage and currency conversion rates relative to £1 GBP. Visitors are matched to Nigeria (₦), UK (£), US ($), Europe (€), or Canada (CA$) stores automatically.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="tax-label-input" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Tax Label
              </label>
              <input
                id="tax-label-input"
                type="text"
                value={storeForm.taxLabel}
                onChange={(e) => setStoreForm({ ...storeForm, taxLabel: e.target.value })}
                placeholder="VAT"
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="tax-rate-input" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Tax Fee (%)
              </label>
              <input
                id="tax-rate-input"
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={storeForm.taxRatePercent}
                onChange={(e) => setStoreForm({ ...storeForm, taxRatePercent: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="default-region-select" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Fallback Store Region
              </label>
              <select
                id="default-region-select"
                value={storeForm.defaultStoreRegion}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, defaultStoreRegion: e.target.value as StoreRegionKey })
                }
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
              >
                {STORE_REGION_LIST.map((r) => (
                  <option key={r.region} value={r.region}>
                    {r.label} ({r.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div>
              <label htmlFor="fx-ngn" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                ₦ NGN per £1
              </label>
              <input
                id="fx-ngn"
                type="number"
                min="1"
                step="1"
                value={storeForm.ngnPerGbp}
                onChange={(e) => setStoreForm({ ...storeForm, ngnPerGbp: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="fx-usd" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                $ USD per £1
              </label>
              <input
                id="fx-usd"
                type="number"
                min="0.01"
                step="0.01"
                value={storeForm.usdPerGbp}
                onChange={(e) => setStoreForm({ ...storeForm, usdPerGbp: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="fx-eur" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                € EUR per £1
              </label>
              <input
                id="fx-eur"
                type="number"
                min="0.01"
                step="0.01"
                value={storeForm.eurPerGbp}
                onChange={(e) => setStoreForm({ ...storeForm, eurPerGbp: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="fx-cad" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                CA$ CAD per £1
              </label>
              <input
                id="fx-cad"
                type="number"
                min="0.01"
                step="0.01"
                value={storeForm.cadPerGbp}
                onChange={(e) => setStoreForm({ ...storeForm, cadPerGbp: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Standard Shipping (£)
            </label>
            <input
              type="number"
              min="0"
              value={storeForm.standardShippingRate}
              onChange={(e) => setStoreForm({ ...storeForm, standardShippingRate: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Express Shipping (£)
            </label>
            <input
              type="number"
              min="0"
              value={storeForm.expressShippingRate}
              onChange={(e) => setStoreForm({ ...storeForm, expressShippingRate: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Free Shipping Over (£)
            </label>
            <input
              type="number"
              min="0"
              value={storeForm.freeShippingThreshold}
              onChange={(e) => setStoreForm({ ...storeForm, freeShippingThreshold: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingSettings}
          className="px-7 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs tracking-[0.18em] uppercase font-medium transition-colors disabled:opacity-50"
        >
          {savingSettings ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    );
  }

  // PAYMENT SETTINGS
  if (section === 'payment_settings') {
    const activePay = payDraft || DEFAULT_MASKED_PAYMENT_CONFIG;
    const customMethods = activePay.customMethods || [];

    const persistPaymentConfig = async (
      nextConfig: MaskedPaymentConfig,
      toastText = 'Payment settings saved securely on server'
    ) => {
      setSavingPayments(true);
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/payment-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            stripe: {
              enabled: nextConfig.stripe.enabled,
              mode: nextConfig.stripe.mode,
              publishableKey: nextConfig.stripe.publishableKey,
              ...(secretInputs.stripeSecret ? { secretKey: secretInputs.stripeSecret } : {}),
            },
            paystack: {
              enabled: nextConfig.paystack.enabled,
              mode: nextConfig.paystack.mode,
              publicKey: nextConfig.paystack.publicKey,
              ...(secretInputs.paystackSecret ? { secretKey: secretInputs.paystackSecret } : {}),
            },
            paypal: {
              enabled: nextConfig.paypal.enabled,
              mode: nextConfig.paypal.mode,
              clientId: nextConfig.paypal.clientId,
              ...(secretInputs.paypalSecret ? { clientSecret: secretInputs.paypalSecret } : {}),
            },
            bankTransfer: nextConfig.bankTransfer,
            customMethods: nextConfig.customMethods || [],
          }),
        });
        const resJson = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          showToast(resJson.error || 'Failed to update payment configuration');
          return false;
        }
        setSecretInputs({ stripeSecret: '', paystackSecret: '', paypalSecret: '' });
        await logAdminAction({
          actorEmail,
          action: 'payments.updated',
          entityType: 'paymentConfig',
          entityId: 'server',
          summary: 'Updated server-side payment gateways & custom methods',
        });
        await onReloadAdmin();
        showToast(toastText);
        return true;
      } catch {
        showToast('Network error saving payment settings');
        return false;
      } finally {
        setSavingPayments(false);
      }
    };

    const handleSaveCustomMethod = async () => {
      const name = customMethodForm.name.trim();
      if (!name) {
        showToast('Enter a name for the payment method');
        return;
      }
      const id =
        editingCustomMethodId ||
        slugify(name) ||
        `method-${Date.now().toString(36)}`;
      const entry: CustomPaymentMethod = {
        id,
        name,
        description: customMethodForm.description.trim() || `Pay using ${name}`,
        accountDetails: customMethodForm.accountDetails.trim(),
        instructions: customMethodForm.instructions.trim(),
        enabled: customMethodForm.enabled,
      };
      const nextMethods = editingCustomMethodId
        ? customMethods.map((m) => (m.id === editingCustomMethodId ? entry : m))
        : [...customMethods.filter((m) => m.id !== id), entry];
      const nextPay: MaskedPaymentConfig = { ...activePay, customMethods: nextMethods };
      setPayDraft(nextPay);
      const saved = await persistPaymentConfig(
        nextPay,
        editingCustomMethodId ? `Updated ${name}` : `Added ${name} payment method`
      );
      if (saved) {
        setCustomMethodFormOpen(false);
        setEditingCustomMethodId(null);
        setCustomMethodForm({
          name: '',
          description: '',
          accountDetails: '',
          instructions: '',
          enabled: true,
        });
      }
    };

    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await persistPaymentConfig(activePay);
        }}
        className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Payment Provider Settings</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Enable or disable gateways, configure API credentials, or add custom checkout payment methods.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingCustomMethodId(null);
              setCustomMethodForm({
                name: '',
                description: '',
                accountDetails: '',
                instructions: '',
                enabled: true,
              });
              setCustomMethodFormOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs tracking-[0.14em] uppercase font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Payment Method</span>
          </button>
        </div>

        {(paymentLoadError || !paymentConfig) && (
          <div className="border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>
              {paymentLoadError || 'Syncing live gateway status from server — you can edit and save below.'}
            </span>
            <button
              type="button"
              onClick={() => void onReloadAdmin()}
              className="px-3 py-1.5 border border-neutral-950 dark:border-white uppercase tracking-[0.12em]"
            >
              Retry Sync
            </button>
          </div>
        )}

        {customMethodFormOpen && (
          <div className="border border-neutral-950 dark:border-neutral-400 bg-neutral-50 dark:bg-neutral-950/60 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl">
                {editingCustomMethodId ? 'Edit Custom Payment Method' : 'New Custom Payment Method'}
              </h3>
              <button
                type="button"
                onClick={() => setCustomMethodFormOpen(false)}
                className="text-xs uppercase tracking-[0.12em] text-neutral-500"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Method Name (e.g. Cash on Delivery, OPay, Moniepoint)
                </label>
                <input
                  type="text"
                  value={customMethodForm.name}
                  onChange={(e) => setCustomMethodForm({ ...customMethodForm, name: e.target.value })}
                  placeholder="e.g. Pay on Delivery"
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Checkout Subtitle
                </label>
                <input
                  type="text"
                  value={customMethodForm.description}
                  onChange={(e) =>
                    setCustomMethodForm({ ...customMethodForm, description: e.target.value })
                  }
                  placeholder="Short message shown at checkout"
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Account / Wallet Details (Optional)
              </label>
              <input
                type="text"
                value={customMethodForm.accountDetails}
                onChange={(e) =>
                  setCustomMethodForm({ ...customMethodForm, accountDetails: e.target.value })
                }
                placeholder="e.g. Bank name, Account number, Wallet handle"
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Payment Instructions for Customer
              </label>
              <textarea
                rows={2}
                value={customMethodForm.instructions}
                onChange={(e) =>
                  setCustomMethodForm({ ...customMethodForm, instructions: e.target.value })
                }
                placeholder="Explain how the customer completes payment after placing the order"
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em]">
                <input
                  type="checkbox"
                  checked={customMethodForm.enabled}
                  onChange={(e) =>
                    setCustomMethodForm({ ...customMethodForm, enabled: e.target.checked })
                  }
                />
                <span>Enabled at Checkout</span>
              </label>
              <button
                type="button"
                disabled={savingPayments}
                onClick={() => void handleSaveCustomMethod()}
                className="px-5 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.16em] uppercase"
              >
                {savingPayments ? 'Saving...' : editingCustomMethodId ? 'Update Method' : 'Save Method'}
              </button>
            </div>
          </div>
        )}

        {/* Stripe */}
        <div className="border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-sm">Stripe</h3>
            <label className="inline-flex items-center gap-2 text-xs uppercase">
              <input
                type="checkbox"
                checked={activePay.stripe.enabled}
                onChange={(e) =>
                  setPayDraft({ ...activePay, stripe: { ...activePay.stripe, enabled: e.target.checked } })
                }
              />
              <span>Enabled</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={activePay.stripe.mode}
              onChange={(e) =>
                setPayDraft({
                  ...activePay,
                  stripe: { ...activePay.stripe, mode: e.target.value as 'test' | 'live' },
                })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
            >
              <option value="test">Test Mode</option>
              <option value="live">Live Mode</option>
            </select>
            <input
              type="text"
              placeholder="Publishable Key"
              value={activePay.stripe.publishableKey}
              onChange={(e) =>
                setPayDraft({ ...activePay, stripe: { ...activePay.stripe, publishableKey: e.target.value } })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
            <input
              type="password"
              placeholder={
                activePay.stripe.hasSecretKey ? `Saved (${activePay.stripe.secretKeyMasked})` : 'Secret Key'
              }
              value={secretInputs.stripeSecret}
              onChange={(e) => setSecretInputs({ ...secretInputs, stripeSecret: e.target.value })}
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        {/* Paystack */}
        <div className="border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-sm">Paystack</h3>
            <label className="inline-flex items-center gap-2 text-xs uppercase">
              <input
                type="checkbox"
                checked={activePay.paystack.enabled}
                onChange={(e) =>
                  setPayDraft({
                    ...activePay,
                    paystack: { ...activePay.paystack, enabled: e.target.checked },
                  })
                }
              />
              <span>Enabled</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={activePay.paystack.mode}
              onChange={(e) =>
                setPayDraft({
                  ...activePay,
                  paystack: { ...activePay.paystack, mode: e.target.value as 'test' | 'live' },
                })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
            >
              <option value="test">Test Mode</option>
              <option value="live">Live Mode</option>
            </select>
            <input
              type="text"
              placeholder="Public Key"
              value={activePay.paystack.publicKey}
              onChange={(e) =>
                setPayDraft({ ...activePay, paystack: { ...activePay.paystack, publicKey: e.target.value } })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
            <input
              type="password"
              placeholder={
                activePay.paystack.hasSecretKey ? `Saved (${activePay.paystack.secretKeyMasked})` : 'Secret Key'
              }
              value={secretInputs.paystackSecret}
              onChange={(e) => setSecretInputs({ ...secretInputs, paystackSecret: e.target.value })}
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        {/* PayPal */}
        <div className="border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-sm">PayPal</h3>
            <label className="inline-flex items-center gap-2 text-xs uppercase">
              <input
                type="checkbox"
                checked={activePay.paypal.enabled}
                onChange={(e) =>
                  setPayDraft({ ...activePay, paypal: { ...activePay.paypal, enabled: e.target.checked } })
                }
              />
              <span>Enabled</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={activePay.paypal.mode}
              onChange={(e) =>
                setPayDraft({
                  ...activePay,
                  paypal: { ...activePay.paypal, mode: e.target.value as 'sandbox' | 'live' },
                })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
            >
              <option value="sandbox">Sandbox</option>
              <option value="live">Live</option>
            </select>
            <input
              type="text"
              placeholder="Client ID"
              value={activePay.paypal.clientId}
              onChange={(e) =>
                setPayDraft({ ...activePay, paypal: { ...activePay.paypal, clientId: e.target.value } })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
            <input
              type="password"
              placeholder={
                activePay.paypal.hasClientSecret ? `Saved (${activePay.paypal.clientSecretMasked})` : 'Client Secret'
              }
              value={secretInputs.paypalSecret}
              onChange={(e) => setSecretInputs({ ...secretInputs, paypalSecret: e.target.value })}
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        {/* Bank Transfer */}
        <div className="border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-sm">Bank Transfer / Direct Invoice</h3>
            <label className="inline-flex items-center gap-2 text-xs uppercase">
              <input
                type="checkbox"
                checked={activePay.bankTransfer.enabled}
                onChange={(e) =>
                  setPayDraft({
                    ...activePay,
                    bankTransfer: { ...activePay.bankTransfer, enabled: e.target.checked },
                  })
                }
              />
              <span>Enabled</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={activePay.bankTransfer.accountName}
              onChange={(e) =>
                setPayDraft({
                  ...activePay,
                  bankTransfer: { ...activePay.bankTransfer, accountName: e.target.value },
                })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={activePay.bankTransfer.bankName}
              onChange={(e) =>
                setPayDraft({
                  ...activePay,
                  bankTransfer: { ...activePay.bankTransfer, bankName: e.target.value },
                })
              }
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={2}
            value={activePay.bankTransfer.instructions}
            onChange={(e) =>
              setPayDraft({
                ...activePay,
                bankTransfer: { ...activePay.bankTransfer, instructions: e.target.value },
              })
            }
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
          />
        </div>

        {customMethods.length > 0 && (
          <div className="border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-500">
              Custom Payment Methods ({customMethods.length})
            </p>
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {customMethods.map((m) => (
                <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-sm">{m.name}</p>
                      <span
                        className={`text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 border ${
                          m.enabled
                            ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                            : 'border-neutral-300 text-neutral-500'
                        }`}
                      >
                        {m.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    {m.description && <p className="text-xs text-neutral-500 mt-0.5">{m.description}</p>}
                    {m.accountDetails && (
                      <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300 mt-0.5">
                        {m.accountDetails}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        const nextPay = {
                          ...activePay,
                          customMethods: customMethods.map((cm) =>
                            cm.id === m.id ? { ...cm, enabled: !cm.enabled } : cm
                          ),
                        };
                        setPayDraft(nextPay);
                        await persistPaymentConfig(
                          nextPay,
                          `${m.name} ${!m.enabled ? 'enabled' : 'disabled'}`
                        );
                      }}
                      className="uppercase tracking-[0.12em] underline underline-offset-4"
                    >
                      {m.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCustomMethodId(m.id);
                        setCustomMethodForm({
                          name: m.name,
                          description: m.description,
                          accountDetails: m.accountDetails,
                          instructions: m.instructions,
                          enabled: m.enabled,
                        });
                        setCustomMethodFormOpen(true);
                      }}
                      className="uppercase tracking-[0.12em] underline underline-offset-4"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextPay = {
                          ...activePay,
                          customMethods: customMethods.filter((cm) => cm.id !== m.id),
                        };
                        setPayDraft(nextPay);
                        await persistPaymentConfig(nextPay, `Removed ${m.name}`);
                      }}
                      aria-label={`Delete ${m.name}`}
                      className="text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={savingPayments}
          className="px-7 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs tracking-[0.18em] uppercase font-medium transition-colors disabled:opacity-50"
        >
          {savingPayments ? 'Saving...' : 'Save Payment Settings'}
        </button>
      </form>
    );
  }

  // EMAIL PROVIDER SETTINGS
  if (section === 'email_settings') {
    const activeEmail = emailDraft || DEFAULT_EMAIL_CONFIG_STATUS;

    const handleSaveEmailConfig = async (e: React.FormEvent) => {
      e.preventDefault();
      setSavingEmail(true);
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/email-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            provider: activeEmail.provider,
            enabled: activeEmail.enabled,
            fromName: activeEmail.fromName,
            fromEmail: activeEmail.fromEmail,
            replyToEmail: activeEmail.replyToEmail,
            sendingDomain: activeEmail.sendingDomain,
            webhookUrl: activeEmail.webhookUrl,
            ...(emailApiKeyInput ? { apiKey: emailApiKeyInput } : {}),
            dnsChecklist: activeEmail.dnsChecklist,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          showToast(data.error || 'Failed to update email settings');
          return;
        }
        setEmailApiKeyInput('');
        await logAdminAction({
          actorEmail,
          action: 'email_provider.updated',
          entityType: 'emailConfig',
          entityId: 'server',
          summary: `Configured ${activeEmail.provider} (${activeEmail.fromEmail})`,
        });
        await onReloadAdmin();
        showToast('Email provider settings saved on server');
      } finally {
        setSavingEmail(false);
      }
    };

    return (
      <div className="space-y-6">
        <form
          onSubmit={handleSaveEmailConfig}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div>
              <h2 className="font-editorial text-2xl sm:text-3xl">Mail Delivery &amp; Domain Configuration</h2>
              <p className="text-xs text-neutral-500 mt-1">
                API keys are stored securely on the Express server. Run a live verification test below after saving.
              </p>
            </div>
            <span className="font-mono text-xs uppercase px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700">
              {activeEmail.connectionStatus.replace(/_/g, ' ')}
            </span>
          </div>

          {emailLoadError && (
            <div className="border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs flex items-center justify-between gap-3">
              <span>{emailLoadError}</span>
              <button
                type="button"
                onClick={() => void onReloadAdmin()}
                className="px-3 py-1 border border-neutral-950 dark:border-white uppercase"
              >
                Retry Sync
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Email Provider
              </label>
              <select
                value={activeEmail.provider}
                onChange={(e) =>
                  setEmailDraft({ ...activeEmail, provider: e.target.value as EmailProviderType })
                }
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
              >
                <option value="none">None (Awaiting Configuration)</option>
                <option value="resend">Resend API</option>
                <option value="sendgrid">SendGrid v3</option>
                <option value="postmark">Postmark API</option>
                <option value="custom_webhook">Custom HTTPS Webhook</option>
              </select>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                API Key / Server Token
              </label>
              <input
                type="password"
                placeholder={activeEmail.hasApiKey ? `Saved (${activeEmail.apiKeyMasked})` : 're_... / SG...'}
                value={emailApiKeyInput}
                onChange={(e) => setEmailApiKeyInput(e.target.value)}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] pt-5">
              <input
                type="checkbox"
                checked={activeEmail.enabled}
                onChange={(e) => setEmailDraft({ ...activeEmail, enabled: e.target.checked })}
              />
              <span>Enable Live Mail Dispatch</span>
            </label>
          </div>

          {activeEmail.provider === 'custom_webhook' && (
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Custom Public HTTPS Webhook URL
              </label>
              <input
                type="url"
                placeholder="https://mailer.yourdomain.com/send"
                value={activeEmail.webhookUrl}
                onChange={(e) => setEmailDraft({ ...activeEmail, webhookUrl: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Sender Name
              </label>
              <input
                type="text"
                value={activeEmail.fromName}
                onChange={(e) => setEmailDraft({ ...activeEmail, fromName: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                From Address
              </label>
              <input
                type="email"
                value={activeEmail.fromEmail}
                onChange={(e) => setEmailDraft({ ...activeEmail, fromEmail: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Reply-To Email
              </label>
              <input
                type="email"
                value={activeEmail.replyToEmail}
                onChange={(e) => setEmailDraft({ ...activeEmail, replyToEmail: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Sending Domain
              </label>
              <input
                type="text"
                placeholder="mail.wealvano.com"
                value={activeEmail.sendingDomain}
                onChange={(e) => setEmailDraft({ ...activeEmail, sendingDomain: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-500">
              Domain Authentication DNS Checklist (SPF · DKIM · DMARC)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <input
                type="text"
                value={activeEmail.dnsChecklist.spfRecord}
                onChange={(e) =>
                  setEmailDraft({
                    ...activeEmail,
                    dnsChecklist: { ...activeEmail.dnsChecklist, spfRecord: e.target.value },
                  })
                }
                className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5"
              />
              <input
                type="text"
                value={activeEmail.dnsChecklist.dkimRecord}
                onChange={(e) =>
                  setEmailDraft({
                    ...activeEmail,
                    dnsChecklist: { ...activeEmail.dnsChecklist, dkimRecord: e.target.value },
                  })
                }
                className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5"
              />
              <input
                type="text"
                value={activeEmail.dnsChecklist.dmarcRecord}
                onChange={(e) =>
                  setEmailDraft({
                    ...activeEmail,
                    dnsChecklist: { ...activeEmail.dnsChecklist, dmarcRecord: e.target.value },
                  })
                }
                className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={activeEmail.dnsChecklist.domainVerified}
                onChange={(e) =>
                  setEmailDraft({
                    ...activeEmail,
                    dnsChecklist: { ...activeEmail.dnsChecklist, domainVerified: e.target.checked },
                  })
                }
              />
              <span>Confirm SPF/DKIM/DMARC DNS records verified with domain registrar</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingEmail}
            className="px-7 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs tracking-[0.18em] uppercase font-medium transition-colors disabled:opacity-50"
          >
            {savingEmail ? 'Saving...' : 'Save Mail Configuration'}
          </button>
        </form>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-3 shadow-xs">
          <h3 className="font-editorial text-xl">Verify Connection with Real Test Email</h3>
          {activeEmail.lastError && (
            <p className="text-xs text-red-600 dark:text-red-400">Last error: {activeEmail.lastError}</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="recipient@domain.com"
              className="flex-1 min-w-[220px] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={testingEmail}
              onClick={async () => {
                setTestingEmail(true);
                try {
                  const token = await user.getIdToken();
                  const res = await fetch('/api/emails/test', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ to: testEmailTo.trim() }),
                  });
                  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                  if (!res.ok || !data.ok) {
                    showToast(data.error || 'Verification email failed');
                    await onReloadAdmin();
                    return;
                  }
                  showToast('Test email verified & delivered');
                  await onReloadAdmin();
                } catch {
                  showToast('Network error verifying mail configuration');
                } finally {
                  setTestingEmail(false);
                }
              }}
              className="px-5 py-2.5 rounded-lg border border-neutral-950 dark:border-white text-xs tracking-[0.14em] uppercase hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors"
            >
              {testingEmail ? 'Sending...' : 'Send Verification Email'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ADMIN USERS
  if (section === 'admin_users') {
    const usesPasswordAuth = user.providerData.some((p) => p.providerId === 'password');

    const handleChangeAdminPassword = async (e: React.FormEvent) => {
      e.preventDefault();
      setPasswordFeedback(null);
      if (newPassword !== confirmPassword) {
        setPasswordFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
        return;
      }
      setChangingPassword(true);
      const res = await changePassword(currentPassword, newPassword);
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordFeedback({
          type: 'success',
          text: 'Your administrator password has been updated. Use your new password on future sign-ins.',
        });
        await logAdminAction({
          actorEmail,
          action: 'admin.password_changed',
          entityType: 'admin',
          entityId: user.uid,
          summary: `Updated account password for ${actorEmail}`,
        });
      } else {
        setPasswordFeedback({ type: 'error', text: res.error || 'Could not update password.' });
      }
      setChangingPassword(false);
    };

    return (
      <div className="space-y-6 max-w-2xl">
        <h2 className="font-editorial text-2xl sm:text-3xl">Administrator Access &amp; Security</h2>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 space-y-2 text-sm">
          <p className="text-xs uppercase tracking-[0.14em] text-neutral-500">Authorized Super Admins</p>
          {ADMIN_EMAILS.map((addr) => (
            <p key={addr} className="font-mono">
              {addr}
            </p>
          ))}
          <p className="text-xs text-neutral-500 pt-1">
            Current session: {user.email} ({usesPasswordAuth ? 'Email & Password' : 'Google Sign-In'})
          </p>
        </div>

        {/* Account Password Update */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-neutral-500" />
              <h3 className="font-editorial text-xl">Change Account Password</h3>
            </div>
            {usesPasswordAuth && (
              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
              >
                {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPasswords ? 'Hide' : 'Show'}</span>
              </button>
            )}
          </div>

          {!usesPasswordAuth ? (
            <p className="text-xs text-neutral-500 leading-relaxed">
              You are currently signed in via Google Sign-In. Passwords for Google accounts are managed
              in your Google Account settings. If you sign in with an email &amp; password administrator
              account, you can update its password directly here after entering your current password.
            </p>
          ) : (
            <form onSubmit={handleChangeAdminPassword} className="space-y-3">
              <div>
                <label
                  htmlFor="admin-current-pw"
                  className="block text-[11px] uppercase tracking-[0.14em] text-neutral-500 mb-1"
                >
                  Current Password
                </label>
                <input
                  id="admin-current-pw"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="admin-new-pw"
                    className="block text-[11px] uppercase tracking-[0.14em] text-neutral-500 mb-1"
                  >
                    New Password
                  </label>
                  <input
                    id="admin-new-pw"
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-confirm-pw"
                    className="block text-[11px] uppercase tracking-[0.14em] text-neutral-500 mb-1"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="admin-confirm-pw"
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {passwordFeedback && (
                <div
                  role="alert"
                  className={`p-3 border text-xs ${
                    passwordFeedback.type === 'error'
                      ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                      : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  {passwordFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={changingPassword}
                className="px-6 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-[0.16em] disabled:opacity-50"
              >
                {changingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const uid = newAdminUid.trim();
            if (!uid || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
              showToast('Enter a valid Firebase User UID');
              return;
            }
            try {
              await setDoc(doc(db, 'admins', uid), { uid, createdAt: serverTimestamp() });
              await logAdminAction({
                actorEmail,
                action: 'admin.added',
                entityType: 'admin',
                entityId: uid,
                summary: `Granted Firestore admin role to UID ${uid}`,
              });
              setNewAdminUid('');
              await onReloadAdmin();
              showToast('Admin UID granted');
            } catch (err) {
              console.error('Failed to grant admin UID:', err);
              showToast('Could not grant admin role');
            }
          }}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 flex gap-3 shadow-xs"
        >
          <input
            type="text"
            value={newAdminUid}
            onChange={(e) => setNewAdminUid(e.target.value)}
            placeholder="Grant additional admin by Firebase UID..."
            className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
          />
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs uppercase tracking-[0.14em] font-medium transition-colors"
          >
            Grant Admin
          </button>
        </form>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden shadow-xs">
          {adminUids.length === 0 ? (
            <p className="p-5 text-xs text-neutral-500">No additional delegate admin UIDs stored.</p>
          ) : (
            adminUids.map((uid) => (
              <div key={uid} className="p-4 flex items-center justify-between text-xs font-mono">
                <span>{uid}</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteDoc(doc(db, 'admins', uid));
                      await onReloadAdmin();
                      showToast('Admin access revoked');
                    } catch (err) {
                      console.error('Failed to revoke admin:', err);
                      showToast('Could not revoke admin access');
                    }
                  }}
                  aria-label={`Revoke admin ${uid}`}
                  className="text-red-600 dark:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // PERMISSIONS MATRIX
  if (section === 'permissions') {
    const matrix = [
      { resource: 'Products & Private Cost Price', customer: 'Public catalog only', admin: 'Full CRUD + costPrice' },
      { resource: 'Orders & Invoices', customer: 'Create & view own orders', admin: 'Fulfillment, tracking & status updates' },
      { resource: 'Returns & Gateway Refunds', customer: 'Request return on delivered/paid orders', admin: 'Approve, reject & trigger Stripe/Paystack/PayPal refunds' },
      { resource: 'Customer Profiles & Notes', customer: 'Own profile & marketing opt-in', admin: 'Suspend/reactivate & internal support notes' },
      { resource: 'Email Provider & Payment Keys', customer: 'No access', admin: 'Server-only encrypted/0600 storage via verified token' },
      { resource: 'Audit Logs', customer: 'No access', admin: 'Read-only immutable audit trail' },
    ];
    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Security &amp; Role Permissions</h2>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase text-neutral-500">
                <th className="p-4">Resource Scope</th>
                <th className="p-4">Verified Shopper</th>
                <th className="p-4">Store Administrator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {matrix.map((row) => (
                <tr key={row.resource}>
                  <td className="p-4 font-medium">{row.resource}</td>
                  <td className="p-4 text-neutral-500">{row.customer}</td>
                  <td className="p-4">{row.admin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // AUDIT LOGS
  return (
    <div className="space-y-6">
      <h2 className="font-editorial text-2xl sm:text-3xl">Immutable Admin Audit Logs</h2>
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden shadow-xs">
        {auditLogs.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">
            No administrative actions recorded yet. Product edits, refunds, order updates, and settings changes appear here automatically.
          </p>
        ) : (
          auditLogs.map((log) => {
            const ms = toMillis(log.createdAt);
            return (
              <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-mono uppercase font-medium mr-2">{log.action}</span>
                  <span>{log.summary}</span>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Actor: {log.actorEmail} · Entity: {log.entityType}/{log.entityId}
                  </p>
                </div>
                <span className="font-mono text-neutral-500">
                  {ms ? new Date(ms).toLocaleString() : ''}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
