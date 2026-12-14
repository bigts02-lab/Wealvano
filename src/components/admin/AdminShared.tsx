import { useId, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Lock,
  Mail,
  PackageCheck,
  Percent,
  Printer,
  Receipt,
  RefreshCcw,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { db } from '../../firebase';
import type {
  CustomPaymentMethod,
  EmailProviderPublicStatus,
  OrderRecord,
  Product,
} from '../../types/store';
import type { DateRangePreset, DateWindow, TimelineBucket } from '../../utils/analytics';
import { formatGBP } from '../../utils/commerce';
import { formatMoney } from '../../utils/currency';
import { ResilientImage } from '../ResilientImage';

export type AdminTabId =
  | 'overview'
  | 'analytics_summary'
  | 'products'
  | 'categories'
  | 'collections'
  | 'inventory'
  | 'homepage_content'
  | 'banners'
  | 'socials'
  | 'customers_users'
  | 'customers_profiles'
  | 'customers_activity'
  | 'newsletter'
  | 'orders_all'
  | 'orders_pending'
  | 'orders_processing'
  | 'orders_shipped'
  | 'orders_delivered'
  | 'orders_cancelled'
  | 'orders_returns'
  | 'revenue'
  | 'sales_reports'
  | 'profit_expenses'
  | 'transactions'
  | 'refund_reports'
  | 'email_campaigns'
  | 'email_templates'
  | 'abandoned_carts'
  | 'segments'
  | 'discounts'
  | 'traffic'
  | 'visitor_analytics'
  | 'funnel'
  | 'product_performance'
  | 'wholesale'
  | 'reports'
  | 'notifications'
  | 'store_settings'
  | 'payment_settings'
  | 'email_settings'
  | 'shipping_settings'
  | 'admin_users'
  | 'permissions'
  | 'audit_logs';

export interface MaskedPaymentConfig {
  stripe: {
    enabled: boolean;
    mode: 'test' | 'live';
    publishableKey: string;
    hasSecretKey: boolean;
    secretKeyMasked: string;
  };
  paystack: {
    enabled: boolean;
    mode: 'test' | 'live';
    publicKey: string;
    hasSecretKey: boolean;
    secretKeyMasked: string;
  };
  paypal: {
    enabled: boolean;
    mode: 'sandbox' | 'live';
    clientId: string;
    hasClientSecret: boolean;
    clientSecretMasked: string;
  };
  bankTransfer: {
    enabled: boolean;
    accountName: string;
    bankName: string;
    accountReference: string;
    instructions: string;
  };
  customMethods?: CustomPaymentMethod[];
}

export const DEFAULT_MASKED_PAYMENT_CONFIG: MaskedPaymentConfig = {
  stripe: {
    enabled: false,
    mode: 'test',
    publishableKey: '',
    hasSecretKey: false,
    secretKeyMasked: '',
  },
  paystack: {
    enabled: false,
    mode: 'test',
    publicKey: '',
    hasSecretKey: false,
    secretKeyMasked: '',
  },
  paypal: {
    enabled: false,
    mode: 'sandbox',
    clientId: '',
    hasClientSecret: false,
    clientSecretMasked: '',
  },
  bankTransfer: {
    enabled: true,
    accountName: 'WEALVANO CLOTHING LTD',
    bankName: 'International Clearing Bank',
    accountReference: 'Use your Order Number as payment reference',
    instructions: 'Transfer the exact order total within 48 hours.',
  },
  customMethods: [],
};

export const DEFAULT_EMAIL_CONFIG_STATUS: EmailProviderPublicStatus = {
  provider: 'none',
  enabled: false,
  fromName: 'WEALVANO CLOTHING',
  fromEmail: 'support@wealvano.com',
  replyToEmail: 'support@wealvano.com',
  sendingDomain: 'wealvano.com',
  webhookUrl: '',
  hasApiKey: false,
  apiKeyMasked: '',
  dnsChecklist: {
    spfRecord: 'v=spf1 include:_spf.wealvano-mail.com ~all',
    dkimRecord: 'wealvano._domainkey TXT "v=DKIM1; k=rsa; p=..."',
    dmarcRecord: '_dmarc TXT "v=DMARC1; p=quarantine; rua=mailto:support@wealvano.com"',
    domainVerified: false,
  },
  connectionStatus: 'awaiting_configuration',
};

export const ADMIN_SIDEBAR_GROUPS: Array<{
  group: string;
  items: Array<{ id: AdminTabId; label: string }>;
}> = [
  {
    group: 'OVERVIEW',
    items: [
      { id: 'overview', label: 'Dashboard' },
      { id: 'analytics_summary', label: 'Analytics Summary' },
    ],
  },
  {
    group: 'STORE MANAGEMENT',
    items: [
      { id: 'products', label: 'Products' },
      { id: 'categories', label: 'Categories' },
      { id: 'collections', label: 'Collections' },
      { id: 'inventory', label: 'Inventory' },
      { id: 'homepage_content', label: 'Homepage Content' },
      { id: 'banners', label: 'Banners' },
      { id: 'socials', label: 'Social Media' },
    ],
  },
  {
    group: 'CUSTOMERS',
    items: [
      { id: 'customers_users', label: 'Registered Users' },
      { id: 'customers_profiles', label: 'Customer Profiles' },
      { id: 'customers_activity', label: 'Customer Activity' },
      { id: 'newsletter', label: 'Newsletter Subscribers' },
    ],
  },
  {
    group: 'ORDERS',
    items: [
      { id: 'orders_all', label: 'All Orders' },
      { id: 'orders_pending', label: 'Pending' },
      { id: 'orders_processing', label: 'Processing' },
      { id: 'orders_shipped', label: 'Shipped' },
      { id: 'orders_delivered', label: 'Delivered' },
      { id: 'orders_cancelled', label: 'Cancelled' },
      { id: 'orders_returns', label: 'Returns & Refunds' },
    ],
  },
  {
    group: 'FINANCE',
    items: [
      { id: 'revenue', label: 'Revenue' },
      { id: 'sales_reports', label: 'Sales Reports' },
      { id: 'profit_expenses', label: 'Profit & Expenses' },
      { id: 'transactions', label: 'Payment Transactions' },
      { id: 'refund_reports', label: 'Refund Reports' },
    ],
  },
  {
    group: 'MARKETING',
    items: [
      { id: 'email_campaigns', label: 'Email Campaigns' },
      { id: 'email_templates', label: 'Email Templates' },
      { id: 'abandoned_carts', label: 'Abandoned Baskets' },
      { id: 'segments', label: 'Customer Segments' },
      { id: 'discounts', label: 'Discounts & Promotions' },
    ],
  },
  {
    group: 'WEBSITE PERFORMANCE',
    items: [
      { id: 'traffic', label: 'Website Traffic' },
      { id: 'visitor_analytics', label: 'Visitor Analytics' },
      { id: 'funnel', label: 'Conversion Funnel' },
      { id: 'product_performance', label: 'Product Performance' },
    ],
  },
  {
    group: 'BUSINESS',
    items: [
      { id: 'wholesale', label: 'Wholesale Enquiries' },
      { id: 'reports', label: 'Business Reports' },
    ],
  },
  {
    group: 'SETTINGS',
    items: [
      { id: 'notifications', label: 'Notifications' },
      { id: 'store_settings', label: 'Store Settings' },
      { id: 'payment_settings', label: 'Payment Settings' },
      { id: 'email_settings', label: 'Email Settings' },
      { id: 'shipping_settings', label: 'Shipping, Tax & Currencies' },
      { id: 'admin_users', label: 'Admin Users & Security' },
      { id: 'permissions', label: 'Permissions' },
      { id: 'audit_logs', label: 'Audit Logs' },
    ],
  },
];

export function renderAdminTabIcon(id: AdminTabId) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (id) {
    case 'overview':
      return <LayoutDashboard className={cls} />;
    case 'analytics_summary':
    case 'visitor_analytics':
      return <BarChart3 className={cls} />;
    case 'products':
      return <ShoppingBag className={cls} />;
    case 'categories':
      return <FolderKanban className={cls} />;
    case 'collections':
      return <Layers className={cls} />;
    case 'inventory':
      return <Boxes className={cls} />;
    case 'homepage_content':
      return <Sparkles className={cls} />;
    case 'banners':
      return <ImageIcon className={cls} />;
    case 'socials':
      return <Share2 className={cls} />;
    case 'customers_users':
    case 'customers_profiles':
      return <Users className={cls} />;
    case 'customers_activity':
    case 'traffic':
      return <Activity className={cls} />;
    case 'newsletter':
    case 'email_campaigns':
    case 'email_templates':
    case 'email_settings':
      return <Mail className={cls} />;
    case 'orders_all':
    case 'orders_pending':
    case 'orders_processing':
    case 'orders_shipped':
    case 'orders_delivered':
    case 'orders_cancelled':
      return <PackageCheck className={cls} />;
    case 'orders_returns':
    case 'refund_reports':
      return <RefreshCcw className={cls} />;
    case 'revenue':
    case 'sales_reports':
    case 'funnel':
    case 'product_performance':
      return <TrendingUp className={cls} />;
    case 'profit_expenses':
      return <Wallet className={cls} />;
    case 'transactions':
    case 'payment_settings':
      return <CreditCard className={cls} />;
    case 'abandoned_carts':
      return <Receipt className={cls} />;
    case 'segments':
      return <UserCheck className={cls} />;
    case 'discounts':
      return <Percent className={cls} />;
    case 'wholesale':
      return <Globe className={cls} />;
    case 'reports':
    case 'audit_logs':
      return <FileSpreadsheet className={cls} />;
    case 'notifications':
      return <Bell className={cls} />;
    case 'store_settings':
      return <Settings className={cls} />;
    case 'shipping_settings':
      return <Truck className={cls} />;
    case 'admin_users':
      return <ShieldCheck className={cls} />;
    case 'permissions':
      return <Lock className={cls} />;
    default:
      return <LayoutDashboard className={cls} />;
  }
}

export async function logAdminAction(params: {
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'adminAuditLogs'), {
      actorEmail: (params.actorEmail || 'admin').slice(0, 160),
      action: params.action.slice(0, 100),
      entityType: params.entityType.slice(0, 80),
      entityId: params.entityId.slice(0, 128),
      summary: params.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

async function normalizeImageForUpload(file: File): Promise<string> {
  const supported = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  if (supported.includes(file.type.toLowerCase()) && file.size <= 1.8 * 1024 * 1024) {
    return rawDataUrl;
  }

  // Resize/normalize into crisp JPEG so oversized or mobile image formats upload reliably
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxEdge = 1800;
      const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round((img.width || 800) * scale));
      const height = Math.max(1, Math.round((img.height || 800) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function uploadAdminImage(
  file: File,
  user: User,
  showToast: (m: string) => void
): Promise<string | null> {
  try {
    const dataUrl = await normalizeImageForUpload(file);
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/upload-image', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ filename: file.name, dataUrl }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      showToast(data.error || 'Image upload failed');
      return null;
    }
    showToast('Image uploaded');
    return data.url;
  } catch {
    showToast('Image upload failed');
    return null;
  }
}

const PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Custom' },
];

export function DateRangeControls({
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  window,
}: {
  preset: DateRangePreset;
  onPresetChange: (p: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (v: string) => void;
  onCustomEndChange: (v: string) => void;
  window: DateWindow;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl px-3.5 py-2.5 shadow-xs">
      <span className="text-[11px] uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400 mr-1">
        Period:
      </span>
      {PRESETS.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={preset === item.id}
          onClick={() => onPresetChange(item.id)}
          className={`px-2.5 py-1 rounded-lg text-[11px] tracking-[0.1em] uppercase transition-colors ${
            preset === item.id
              ? 'bg-indigo-600 dark:bg-indigo-500 text-white font-medium shadow-xs shadow-indigo-600/20'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-200'
          }`}
        >
          {item.label}
        </button>
      ))}
      {preset === 'custom' && (
        <div className="flex items-center gap-2 ml-2">
          <input
            type="date"
            aria-label="Custom start date"
            value={customStart}
            onChange={(e) => onCustomStartChange(e.target.value)}
            className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2 py-1 text-xs"
          />
          <span className="text-xs text-neutral-400">to</span>
          <input
            type="date"
            aria-label="Custom end date"
            value={customEnd}
            onChange={(e) => onCustomEndChange(e.target.value)}
            className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2 py-1 text-xs"
          />
        </div>
      )}
      <span className="ml-auto text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
        {window.label}
      </span>
    </div>
  );
}

export function SimpleSvgLineChart({
  title,
  subtitle,
  buckets,
  metric,
  formatVal = (v) => formatGBP(v),
}: {
  title: string;
  subtitle?: string;
  buckets: TimelineBucket[];
  metric: 'revenue' | 'profit';
  formatVal?: (v: number) => string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId();
  const values = buckets.map((b) => b[metric]);
  const maxVal = Math.max(10, ...values, 0);
  const minVal = Math.min(0, ...values);
  const range = Math.max(1, maxVal - minVal);

  const w = 520;
  const h = 180;
  const padX = 22;
  const padY = 18;

  const points = buckets.map((b, idx) => {
    const x =
      buckets.length <= 1
        ? w / 2
        : padX + (idx / (buckets.length - 1)) * (w - padX * 2);
    const y = h - padY - ((b[metric] - minVal) / range) * (h - padY * 2);
    return { x, y, label: b.label, value: b[metric] };
  });

  const pathD =
    points.length > 0
      ? points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ')
      : '';

  const zeroY = h - padY - ((0 - minVal) / range) * (h - padY * 2);
  const areaD =
    points.length > 1
      ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${points[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
      : '';

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="font-editorial text-xl">{title}</h3>
          {subtitle && (
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>
          )}
        </div>
        {hoverIdx !== null && points[hoverIdx] && (
          <span className="text-xs font-mono rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 tabular-nums">
            {points[hoverIdx].label}: {formatVal(points[hoverIdx].value)}
          </span>
        )}
      </div>

      {buckets.length === 0 ? (
        <p className="text-xs text-neutral-500 py-10 text-center">No data recorded in period.</p>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <line
            x1={padX}
            y1={zeroY}
            x2={w - padX}
            y2={zeroY}
            stroke="currentColor"
            className="text-neutral-200 dark:text-neutral-800"
            strokeDasharray="3 3"
          />
          {areaD && <path d={areaD} fill={`url(#${gradId})`} />}
          {pathD && (
            <path
              d={pathD}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.25}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-indigo-600 dark:text-indigo-400"
            />
          )}
          {points.map((pt, idx) => (
            <g
              key={pt.label + idx}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoverIdx === idx ? 5.5 : 3.5}
                className="fill-indigo-600 dark:fill-indigo-400 stroke-white dark:stroke-neutral-900"
                strokeWidth={1.5}
              />
              <text
                x={pt.x}
                y={h - 2}
                textAnchor="middle"
                className="fill-neutral-500 dark:fill-neutral-400 text-[9px] font-mono"
              >
                {pt.label}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

export function SimpleSvgBarChart({
  title,
  subtitle,
  items,
  formatVal = (v) => String(v),
}: {
  title: string;
  subtitle?: string;
  items: Array<{ label: string; value: number }>;
  formatVal?: (v: number) => string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="font-editorial text-xl">{title}</h3>
        {subtitle && (
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-neutral-500 py-8 text-center">No entries in selected period.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const pct = Math.max(2, Math.round((item.value / max) * 100));
            return (
              <div key={`${item.label}-${idx}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-700 dark:text-neutral-300 truncate pr-2">
                    {item.label}
                  </span>
                  <span className="font-mono tabular-nums text-neutral-950 dark:text-white">
                    {formatVal(item.value)}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SimpleSvgDualLineChart({
  title,
  subtitle,
  buckets,
}: {
  title: string;
  subtitle?: string;
  buckets: TimelineBucket[];
}) {
  const maxVal = Math.max(4, ...buckets.map((b) => Math.max(b.inflow, b.outflow)));
  const w = 520;
  const h = 175;
  const padX = 22;
  const padY = 18;

  const toPoints = (key: 'inflow' | 'outflow') =>
    buckets.map((b, idx) => {
      const x =
        buckets.length <= 1
          ? w / 2
          : padX + (idx / (buckets.length - 1)) * (w - padX * 2);
      const y = h - padY - (b[key] / maxVal) * (h - padY * 2);
      return { x, y, label: b.label, value: b[key] };
    });

  const inPts = toPoints('inflow');
  const outPts = toPoints('outflow');
  const dIn = inPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const dOut = outPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="font-editorial text-xl">{title}</h3>
          {subtitle && (
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-4 text-[11px] uppercase tracking-[0.12em]">
          <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
            <span className="w-3 h-0.5 bg-indigo-600 dark:bg-indigo-400 inline-block" />
            Inflow
          </span>
          <span className="inline-flex items-center gap-1.5 text-neutral-500">
            <span className="w-3 h-0.5 border-t border-dashed border-neutral-500 inline-block" />
            Outflow
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
        <path
          d={dIn}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.25}
          className="text-indigo-600 dark:text-indigo-400"
        />
        <path
          d={dOut}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeDasharray="4 4"
          className="text-neutral-500 dark:text-neutral-400"
        />
        {inPts.map((p, i) => (
          <text
            key={p.label + i}
            x={p.x}
            y={h - 2}
            textAnchor="middle"
            className="fill-neutral-500 dark:fill-neutral-400 text-[9px] font-mono"
          >
            {p.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

export function PrintableInvoiceModal({
  order,
  products = [],
  storeName,
  supportEmail,
  taxLabel,
  onClose,
}: {
  order: OrderRecord | null;
  products?: Product[];
  storeName?: string;
  supportEmail?: string;
  taxLabel?: string;
  onClose: () => void;
}) {
  if (!order) return null;
  const currency = order.currency || 'GBP';
  return (
    <div
      role="dialog"
      aria-label={`Printable invoice ${order.orderNumber}`}
      className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:bg-white print:p-0 print:static"
    >
      <div className="bg-white text-neutral-950 w-full max-w-2xl border border-neutral-300 p-8 shadow-2xl space-y-6 print:border-0 print:shadow-none">
        <div className="flex items-start justify-between border-b border-neutral-200 pb-5">
          <div>
            <p className="font-editorial text-2xl tracking-[0.22em] uppercase">
              {storeName || 'WEALVANO CLOTHING'}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Order Invoice · {supportEmail || 'support@wealvano.com'}
            </p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-950 text-white text-xs tracking-[0.14em] uppercase"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="p-2 border border-neutral-300 hover:border-neutral-950"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 text-xs">
          <div className="space-y-1">
            <p className="uppercase tracking-[0.14em] text-neutral-500">Billed & Shipped To</p>
            <p className="font-medium text-sm">{order.customerName}</p>
            <p className="text-neutral-600">{order.customerEmail}</p>
            <p className="text-neutral-600">{order.shippingAddress}</p>
            <p className="text-neutral-600">
              {order.shippingCity}, {order.shippingPostalCode}
            </p>
            <p className="text-neutral-600">{order.shippingCountry}</p>
          </div>
          <div className="space-y-1 text-right">
            <p className="uppercase tracking-[0.14em] text-neutral-500">Order Reference</p>
            <p className="font-mono text-sm font-medium">{order.orderNumber}</p>
            <p className="text-neutral-600 capitalize">
              Status: {order.status.replace(/_/g, ' ')}
            </p>
            <p className="text-neutral-600 capitalize">
              Payment: {order.paymentProvider.replace('_', ' ')} ({order.paymentStatus.replace('_', ' ')})
            </p>
            {order.shippingMethod && (
              <p className="text-neutral-600 capitalize">Delivery: {order.shippingMethod}</p>
            )}
            {order.trackingNumber && (
              <p className="text-neutral-600 font-mono">
                Tracking: {order.trackingCarrier || 'Courier'} #{order.trackingNumber}
              </p>
            )}
          </div>
        </div>

        <table className="w-full text-left text-xs border-t border-b border-neutral-200 tabular-nums">
          <thead>
            <tr className="border-b border-neutral-200 uppercase text-neutral-500">
              <th className="py-2.5">Item</th>
              <th className="py-2.5">Spec</th>
              <th className="py-2.5 text-right">Qty</th>
              <th className="py-2.5 text-right">Unit</th>
              <th className="py-2.5 text-right">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {order.items.map((it, idx) => {
              const thumb = it.image || products.find((p) => p.id === it.productId)?.images[0] || '';
              return (
                <tr key={idx}>
                  <td className="py-2.5 font-medium">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 aspect-[3/4] bg-[#F4F4F4] overflow-hidden shrink-0">
                        <ResilientImage
                          src={thumb}
                          alt={it.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span>{it.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 text-neutral-600">
                    {it.size} · {it.colorName}
                  </td>
                  <td className="py-2.5 text-right">{it.quantity}</td>
                  <td className="py-2.5 text-right">{formatMoney(it.price, currency)}</td>
                  <td className="py-2.5 text-right">{formatMoney(it.price * it.quantity, currency)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="ml-auto max-w-xs space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between text-neutral-600">
            <span>Subtotal</span>
            <span>{formatMoney(order.subtotal, currency)}</span>
          </div>
          {order.discountAmount > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Discount {order.discountCode ? `(${order.discountCode})` : ''}</span>
              <span>-{formatMoney(order.discountAmount, currency)}</span>
            </div>
          )}
          <div className="flex justify-between text-neutral-600">
            <span>Shipping</span>
            <span>{order.shippingFee === 0 ? 'Free' : formatMoney(order.shippingFee, currency)}</span>
          </div>
          {(order.taxAmount ?? 0) > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>
                {taxLabel || 'Tax'} {order.taxRatePercent ? `(${order.taxRatePercent}%)` : ''}
              </span>
              <span>{formatMoney(order.taxAmount || 0, currency)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-neutral-900 pt-2 font-medium text-sm">
            <span>Total ({currency})</span>
            <span>{formatMoney(order.total, currency)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
