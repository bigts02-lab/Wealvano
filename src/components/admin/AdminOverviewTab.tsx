import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from 'lucide-react';
import type {
  AdminNotification,
  AnalyticsEvent,
  CustomerRecord,
  ExpenseRecord,
  OrderRecord,
  Product,
  ProductMetaRecord,
  ReturnRequest,
  StoreCategoryConfig,
  VisitorSession,
} from '../../types/store';
import {
  buildOverviewKpis,
  buildTimelineSeries,
  type DateRangePreset,
  type DateWindow,
} from '../../utils/analytics';
import { formatGBP } from '../../utils/commerce';
import { formatMoney } from '../../utils/currency';
import {
  type AdminTabId,
  DateRangeControls,
  SimpleSvgBarChart,
  SimpleSvgLineChart,
} from './AdminShared';

export function AdminOverviewTab({
  mode,
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  window,
  orders,
  customers,
  products,
  categories = [],
  returns,
  expenses,
  productMeta,
  events,
  sessions,
  notifications,
  onNavigateTab,
  onQuickAddProduct,
}: {
  mode: 'overview' | 'analytics_summary';
  preset: DateRangePreset;
  onPresetChange: (p: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (v: string) => void;
  onCustomEndChange: (v: string) => void;
  window: DateWindow;
  orders: OrderRecord[];
  customers: CustomerRecord[];
  products: Product[];
  categories?: StoreCategoryConfig[];
  returns: ReturnRequest[];
  expenses: ExpenseRecord[];
  productMeta: Record<string, ProductMetaRecord>;
  events: AnalyticsEvent[];
  sessions: VisitorSession[];
  notifications: AdminNotification[];
  onNavigateTab: (tab: AdminTabId) => void;
  onQuickAddProduct: () => void;
}) {
  const { kpis, currentFinance } = buildOverviewKpis({
    window,
    orders,
    customers,
    products,
    returns,
    expenses,
    productMeta,
    events,
    sessions,
  });

  const series = buildTimelineSeries({
    orders,
    expenses,
    sessions,
    events,
    productMeta,
    startMs: window.startMs,
    endMs: window.endMs,
  });

  const activeCategoryEntries =
    categories.length > 0
      ? categories.map((c) => ({ key: c.key, label: c.label }))
      : [
          { key: 'women', label: 'Women' },
          { key: 'men', label: 'Men' },
          { key: 'girls', label: 'Girls' },
          { key: 'boys', label: 'Boys' },
        ];

  const categorySales = activeCategoryEntries.map((cat) => {
    const rev = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => {
        const catTotal = o.items.reduce((s, it) => {
          const prod = products.find((p) => p.id === it.productId);
          return prod?.category === cat.key ? s + it.price * it.quantity : s;
        }, 0);
        return sum + catTotal;
      }, 0);
    return { label: cat.label, value: Number(rev.toFixed(2)) };
  });

  const paymentMethodCounts = ['stripe', 'paystack', 'paypal', 'bank_transfer'].map((prov) => ({
    label: prov.replace('_', ' ').toUpperCase(),
    value: orders.filter((o) => o.paymentProvider === prov).length,
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl">
            {mode === 'analytics_summary' ? 'Analytics & Profit Summary' : 'Executive Overview'}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            {currentFinance.profitBasisComplete
              ? 'Full product cost basis applied for profit metrics.'
              : `Cost price coverage: ${currentFinance.costCoveragePercent}% of ordered units. Profit figures marked as estimated until all SKUs include wholesale cost.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onQuickAddProduct}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-[11px] font-medium tracking-[0.14em] uppercase transition-colors shadow-xs shadow-indigo-600/20"
          >
            + Add Product
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('banners')}
            className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-400 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-200 text-[11px] tracking-[0.14em] uppercase transition-colors"
          >
            + Add Banner
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('email_campaigns')}
            className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-400 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-200 text-[11px] tracking-[0.14em] uppercase transition-colors"
          >
            New Email Campaign
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('reports')}
            className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-400 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-200 text-[11px] tracking-[0.14em] uppercase transition-colors"
          >
            Export Reports
          </button>
        </div>
      </div>

      <DateRangeControls
        preset={preset}
        onPresetChange={onPresetChange}
        customStart={customStart}
        customEnd={customEnd}
        onCustomStartChange={onCustomStartChange}
        onCustomEndChange={onCustomEndChange}
        window={window}
      />

      {/* 20 Interactive KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-3.5">
        {kpis.map((kpi) => (
          <button
            key={kpi.id}
            type="button"
            onClick={() => onNavigateTab(kpi.targetTab as AdminTabId)}
            className="text-left bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl hover:border-indigo-500 dark:hover:border-indigo-400 p-4 transition-all shadow-xs hover:shadow-sm group"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[10px] tracking-[0.15em] uppercase text-neutral-500 dark:text-neutral-400">
                {kpi.label}
              </p>
              <ArrowRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0 transition-colors" />
            </div>
            <p className="font-editorial text-2xl sm:text-3xl mt-2 tabular-nums">{kpi.value}</p>
            <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] tabular-nums">
              {kpi.trend === 'insufficient' ? (
                <span className="text-neutral-400 dark:text-neutral-500">N/A · Baseline needed</span>
              ) : (
                <span
                  className={`inline-flex items-center gap-0.5 font-mono ${
                    kpi.trend === 'up'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : kpi.trend === 'down'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-neutral-500'
                  }`}
                >
                  {kpi.trend === 'up' && <ArrowUpRight className="w-3 h-3" />}
                  {kpi.trend === 'down' && <ArrowDownRight className="w-3 h-3" />}
                  {kpi.trend === 'flat' && <Minus className="w-3 h-3" />}
                  {kpi.deltaPercent !== null
                    ? `${kpi.deltaPercent > 0 ? '+' : ''}${kpi.deltaPercent}%`
                    : '0%'}
                </span>
              )}
              {kpi.note && (
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                  {kpi.note}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>

      {/* Interactive SVG Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SimpleSvgLineChart
          title="Revenue Over Time"
          subtitle="Gross order volume across selected date window"
          buckets={series}
          metric="revenue"
        />
        <SimpleSvgLineChart
          title="Estimated Profit Trend"
          subtitle="Revenue minus tracked cost prices and recorded expenses"
          buckets={series}
          metric="profit"
        />
        <SimpleSvgBarChart
          title="Revenue by Collection"
          subtitle="Women, Men, Girls, and Boys breakdown"
          items={categorySales}
          formatVal={(v) => formatGBP(v)}
        />
        <SimpleSvgBarChart
          title="Orders by Payment Method"
          subtitle="Checkout provider distribution"
          items={paymentMethodCounts}
        />
      </div>

      {/* Recent Orders & Notifications Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-editorial text-2xl">Recent Orders</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('orders_all')}
              className="text-xs tracking-[0.14em] uppercase text-indigo-600 dark:text-indigo-400 hover:underline underline-offset-4"
            >
              Manage Orders
            </button>
          </div>
          {orders.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              No customer orders recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase text-neutral-500 dark:text-neutral-400">
                    <th className="py-2">Order</th>
                    <th className="py-2">Customer</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {orders.slice(0, 6).map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 font-mono text-xs">{o.orderNumber}</td>
                      <td className="py-2.5">{o.customerName}</td>
                      <td className="py-2.5 capitalize">{o.status.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 text-right font-medium">
                        {formatMoney(o.total, o.currency || 'GBP')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-editorial text-2xl">Store Alerts</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('notifications')}
              className="text-xs tracking-[0.14em] uppercase text-indigo-600 dark:text-indigo-400 hover:underline underline-offset-4"
            >
              All Alerts
            </button>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              No urgent operational alerts right now.
            </p>
          ) : (
            <div className="space-y-3">
              {notifications.slice(0, 5).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onNavigateTab((n.targetTab || 'notifications') as AdminTabId)}
                  className="w-full text-left border border-neutral-200 dark:border-neutral-800 rounded-xl hover:border-indigo-500 dark:hover:border-indigo-400 p-3.5 transition-colors"
                >
                  <p className="text-[10px] uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400 font-medium">
                    {n.type} · {n.read ? 'Read' : 'Action Required'}
                  </p>
                  <p className="text-xs font-medium mt-0.5">{n.title}</p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                    {n.detail}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
