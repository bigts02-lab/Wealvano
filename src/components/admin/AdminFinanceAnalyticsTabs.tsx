import { useState } from 'react';
import type { User } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Download, Plus, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import type {
  AbandonedCartRecord,
  AnalyticsEvent,
  CustomerPrivateRecord,
  CustomerRecord,
  DiscountCode,
  EmailCampaign,
  ExpenseRecord,
  InventoryMovement,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  ProductMetaRecord,
  ReturnRequest,
  VisitorSession,
  WholesaleEnquiry,
} from '../../types/store';
import {
  buildTimelineSeries,
  computeFinancialBreakdown,
  computeTrafficSummary,
  type DateRangePreset,
  type DateWindow,
  isWithinRange,
  toMillis,
} from '../../utils/analytics';
import { formatGBP } from '../../utils/commerce';
import { formatMoney } from '../../utils/currency';
import {
  downloadCsv,
  exportCampaignsReport,
  exportCustomersReport,
  exportDiscountsReport,
  exportOrdersReport,
  exportProductsInventoryReport,
  exportReturnsRefundsReport,
  exportSubscribersReport,
  exportWholesaleReport,
} from '../../utils/csvExport';
import {
  DateRangeControls,
  logAdminAction,
  SimpleSvgBarChart,
  SimpleSvgDualLineChart,
  SimpleSvgLineChart,
} from './AdminShared';

export function AdminFinanceAnalyticsTabs({
  section,
  user,
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  window,
  orders,
  returns,
  expenses,
  products,
  productMeta,
  movements,
  customers,
  privateProfiles,
  discounts,
  campaigns,
  subscribers,
  events,
  sessions,
  abandonedCarts,
  enquiries,
  onReloadAdmin,
  showToast,
}: {
  section:
    | 'revenue'
    | 'sales_reports'
    | 'profit_expenses'
    | 'transactions'
    | 'refund_reports'
    | 'traffic'
    | 'visitor_analytics'
    | 'funnel'
    | 'product_performance'
    | 'wholesale'
    | 'reports';
  user: User;
  preset: DateRangePreset;
  onPresetChange: (p: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (v: string) => void;
  onCustomEndChange: (v: string) => void;
  window: DateWindow;
  orders: OrderRecord[];
  returns: ReturnRequest[];
  expenses: ExpenseRecord[];
  products: Product[];
  productMeta: Record<string, ProductMetaRecord>;
  movements: InventoryMovement[];
  customers: CustomerRecord[];
  privateProfiles: Record<string, CustomerPrivateRecord>;
  discounts: DiscountCode[];
  campaigns: EmailCampaign[];
  subscribers: NewsletterSubscriber[];
  events: AnalyticsEvent[];
  sessions: VisitorSession[];
  abandonedCarts: AbandonedCartRecord[];
  enquiries: WholesaleEnquiry[];
  onReloadAdmin: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const actorEmail = user.email || 'admin@wealvano.com';
  const [expenseForm, setExpenseForm] = useState({
    category: 'marketing' as ExpenseRecord['category'],
    description: '',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    orderNumber: '',
  });
  const [savingExpense, setSavingExpense] = useState(false);

  const finance = computeFinancialBreakdown({
    orders,
    returns,
    expenses,
    productMeta,
    startMs: window.startMs,
    endMs: window.endMs,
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

  const traffic = computeTrafficSummary({
    sessions,
    events,
    orders,
    abandonedCarts,
    products,
    startMs: window.startMs,
    endMs: window.endMs,
  });

  const inOrders = orders.filter((o) => isWithinRange(o.createdAt, window.startMs, window.endMs));

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expenseForm.amount);
    if (!expenseForm.description.trim() || Number.isNaN(amount) || amount < 0) {
      showToast('Enter a valid expense description and non-negative amount');
      return;
    }
    setSavingExpense(true);
    try {
      const ref = await addDoc(collection(db, 'expenses'), {
        category: expenseForm.category,
        description: expenseForm.description.trim(),
        amount,
        date: expenseForm.date || new Date().toISOString().slice(0, 10),
        orderNumber: expenseForm.orderNumber.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actorEmail,
        action: 'expense.created',
        entityType: 'expense',
        entityId: ref.id,
        summary: `${expenseForm.category}: ${expenseForm.description.trim()} (${formatGBP(amount)})`,
      });
      setExpenseForm({
        category: 'marketing',
        description: '',
        amount: '',
        date: new Date().toISOString().slice(0, 10),
        orderNumber: '',
      });
      await onReloadAdmin();
      showToast('Expense recorded');
    } catch (err) {
      console.error('Failed to record expense:', err);
      showToast('Could not record expense');
    } finally {
      setSavingExpense(false);
    }
  };

  // REVENUE OR SALES REPORTS
  if (section === 'revenue' || section === 'sales_reports') {
    const byCountryMap = new Map<string, number>();
    inOrders
      .filter((o) => o.status !== 'cancelled')
      .forEach((o) => {
        const c = o.shippingCountry || 'Unknown';
        byCountryMap.set(c, (byCountryMap.get(c) || 0) + o.total);
      });
    const byCountry = Array.from(byCountryMap.entries())
      .map(([label, value]) => ({ label, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    const byCat = ['women', 'men', 'girls', 'boys'].map((cat) => {
      const val = inOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => {
          return (
            sum +
            o.items.reduce((s, it) => {
              const p = products.find((x) => x.id === it.productId);
              return p?.category === cat ? s + it.price * it.quantity : s;
            }, 0)
          );
        }, 0);
      return { label: cat.toUpperCase(), value: Number(val.toFixed(2)) };
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">
              {section === 'revenue' ? 'Revenue Analytics' : 'Sales Reports'}
            </h2>
            <p className="text-xs text-neutral-500 mt-1">
              Period gross revenue, AOV, units sold, discounts, and regional breakdowns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportOrdersReport(inOrders, 'wealvano-sales-report.csv')}
            className="px-4 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase hover:border-neutral-950 dark:hover:border-white transition-colors"
          >
            Export CSV
          </button>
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Period Revenue</p>
            <p className="font-editorial text-3xl mt-1">{formatGBP(finance.totalRevenue)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Average Order Value</p>
            <p className="font-editorial text-3xl mt-1">{formatGBP(finance.aov)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Units Sold</p>
            <p className="font-editorial text-3xl mt-1">{finance.totalSalesCount}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Discounts Applied</p>
            <p className="font-editorial text-3xl mt-1">{formatGBP(finance.discountsGiven)}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SimpleSvgLineChart
            title="Revenue Timeline"
            buckets={series}
            metric="revenue"
          />
          <SimpleSvgBarChart
            title="Revenue by Collection"
            items={byCat}
            formatVal={(v) => formatGBP(v)}
          />
          <SimpleSvgBarChart
            title="Revenue by Country"
            items={byCountry}
            formatVal={(v) => formatGBP(v)}
          />
          <SimpleSvgBarChart
            title="Top Performing Styles"
            items={traffic.topViewedProducts.slice(0, 6).map((p) => ({
              label: p.name,
              value: Number(p.revenue.toFixed(2)),
            }))}
            formatVal={(v) => formatGBP(v)}
          />
        </div>
      </div>
    );
  }

  // PROFIT & EXPENSES
  if (section === 'profit_expenses') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Estimated Profit & Expenses</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Cost basis coverage: {finance.costCoveragePercent}% of sold units. Enter product costs in Products & log operating costs below.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'wealvano-profit-expenses-report.csv',
                ['Date', 'Category', 'Description', 'Order Ref', 'Amount (GBP)'],
                expenses.map((ex) => [ex.date, ex.category, ex.description, ex.orderNumber || '', ex.amount])
              )
            }
            className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
          >
            Export Ledger CSV
          </button>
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

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Revenue</p>
            <p className="font-editorial text-2xl mt-1">{formatGBP(finance.totalRevenue)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Tracked COGS</p>
            <p className="font-editorial text-2xl mt-1">{formatGBP(finance.cogsAmount)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Recorded Expenses</p>
            <p className="font-editorial text-2xl mt-1">{formatGBP(finance.recordedExpenses)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Estimated Gross</p>
            <p className="font-editorial text-2xl mt-1">{formatGBP(finance.estimatedGrossProfit)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Estimated Net</p>
            <p className="font-editorial text-2xl mt-1">{formatGBP(finance.estimatedNetProfit)}</p>
          </div>
        </div>

        <SimpleSvgLineChart
          title="Estimated Net Profit Trend"
          subtitle="Computed strictly from verified orders minus refunds, COGS, and recorded expenses"
          buckets={series}
          metric="profit"
        />

        <form
          onSubmit={handleAddExpense}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end shadow-xs"
        >
          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Category
            </label>
            <select
              value={expenseForm.category}
              onChange={(e) =>
                setExpenseForm({ ...expenseForm, category: e.target.value as ExpenseRecord['category'] })
              }
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
            >
              <option value="cogs">COGS / Studio</option>
              <option value="shipping">Shipping</option>
              <option value="payment_fees">Payment Fees</option>
              <option value="marketing">Marketing</option>
              <option value="operations">Operations</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Description
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Courier dispatch batch, Editorial shoot"
              value={expenseForm.description}
              onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Amount (£)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={expenseForm.amount}
              onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Date
            </label>
            <input
              type="date"
              required
              value={expenseForm.date}
              onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={savingExpense}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs tracking-[0.14em] uppercase font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Expense</span>
          </button>
        </form>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden shadow-xs">
          {expenses.length === 0 ? (
            <p className="p-6 text-sm text-neutral-500">No expenses logged yet.</p>
          ) : (
            expenses.map((ex) => (
              <div key={ex.id} className="p-4 flex items-center justify-between gap-4 text-xs sm:text-sm tabular-nums">
                <div>
                  <span className="uppercase font-mono text-[11px] text-neutral-500 mr-2">
                    {ex.date} · {ex.category.replace('_', ' ')}
                  </span>
                  <span className="font-medium">{ex.description}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-medium">{formatGBP(ex.amount)}</span>
                  <button
                    type="button"
                    aria-label={`Delete expense ${ex.description}`}
                    onClick={async () => {
                      await deleteDoc(doc(db, 'expenses', ex.id));
                      await onReloadAdmin();
                      showToast('Expense deleted');
                    }}
                    className="text-red-600 dark:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // PAYMENT TRANSACTIONS
  if (section === 'transactions') {
    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Payment Transactions</h2>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm tabular-nums">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase text-neutral-500">
                <th className="p-3.5">Order</th>
                <th className="p-3.5">Provider</th>
                <th className="p-3.5">Reference</th>
                <th className="p-3.5">Payment Status</th>
                <th className="p-3.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="p-3.5 font-mono">{o.orderNumber}</td>
                  <td className="p-3.5 uppercase">{o.paymentProvider.replace('_', ' ')}</td>
                  <td className="p-3.5 font-mono text-xs text-neutral-500">{o.paymentReference || '—'}</td>
                  <td className="p-3.5 capitalize">{o.paymentStatus.replace('_', ' ')}</td>
                  <td className="p-3.5 text-right font-medium">
                    {formatMoney(o.total, o.currency || 'GBP')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // REFUND REPORTS
  if (section === 'refund_reports') {
    const refunded = returns.filter((r) => r.status === 'refunded');
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-editorial text-2xl sm:text-3xl">Refund Reports</h2>
          <button
            type="button"
            onClick={() => exportReturnsRefundsReport(refunded)}
            className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
          >
            Export Refunds CSV
          </button>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6">
          {refunded.length === 0 ? (
            <p className="text-sm text-neutral-500">No completed refunds recorded yet.</p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs sm:text-sm tabular-nums">
              {refunded.map((r) => {
                const linkedOrd = orders.find((o) => o.id === r.orderId);
                return (
                  <div key={r.id} className="py-3 flex justify-between gap-4">
                    <div>
                      <span className="font-mono">{r.orderNumber}</span> · {r.customerName}
                      <p className="text-[11px] text-neutral-500">Ref: {r.refundReference || '—'}</p>
                    </div>
                    <p className="font-medium">
                      {formatMoney(r.refundAmount ?? r.requestedAmount, linkedOrd?.currency || 'GBP')}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // WEBSITE TRAFFIC & VISITOR ANALYTICS & CONVERSION FUNNEL
  if (section === 'traffic' || section === 'visitor_analytics' || section === 'funnel') {
    const visitBase = Math.max(1, traffic.totalVisits);
    const funnelStages = [
      { label: '1. Storefront Visits', count: traffic.totalVisits, pct: 100 },
      {
        label: '2. Product Views',
        count: traffic.productViews,
        pct: Math.min(100, Math.round((traffic.productViews / visitBase) * 100)),
      },
      {
        label: '3. Added to Bag',
        count: traffic.addToCartCount,
        pct: Math.min(100, Math.round((traffic.addToCartCount / visitBase) * 100)),
      },
      {
        label: '4. Checkout Started',
        count: traffic.checkoutStarts,
        pct: Math.min(100, Math.round((traffic.checkoutStarts / visitBase) * 100)),
      },
      {
        label: '5. Purchases Completed',
        count: traffic.purchases,
        pct: Math.min(100, Math.round((traffic.purchases / visitBase) * 100)),
      },
    ];

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl">
            {section === 'traffic'
              ? 'Website Traffic & Inflow / Outflow'
              : section === 'visitor_analytics'
              ? 'Visitor Behaviour Analytics'
              : '5-Stage Conversion Funnel'}
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Consent-first storefront telemetry — tracks only visitors who accept the storefront privacy prompt.
          </p>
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Total Visits</p>
            <p className="font-editorial text-3xl mt-1">{traffic.totalVisits}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Active Now (10m)</p>
            <p className="font-editorial text-3xl mt-1">{traffic.activeNow}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">New / Returning</p>
            <p className="font-editorial text-3xl mt-1">
              {traffic.newVisitors} / {traffic.returningVisitors}
            </p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Desktop vs Mobile</p>
            <p className="font-editorial text-3xl mt-1">
              {traffic.desktopPercent}% / {traffic.mobilePercent}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SimpleSvgDualLineChart
            title="Traffic Inflow vs Non-Converting Outflow"
            subtitle="Consented sessions arriving vs exiting without purchase"
            buckets={series}
          />

          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4 shadow-xs">
            <h3 className="font-editorial text-xl">Shopping Conversion Funnel</h3>
            <div className="space-y-3 tabular-nums">
              {funnelStages.map((st) => (
                <div key={st.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{st.label}</span>
                    <span className="font-mono">
                      {st.count} ({st.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${Math.max(2, st.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-neutral-500 pt-2">
              Removed from bag: {traffic.removeFromCartCount} · Open abandoned baskets:{' '}
              {traffic.abandonedBasketsCount}
            </p>
          </div>

          <SimpleSvgBarChart
            title="Traffic Sources"
            items={traffic.trafficSources.map((s) => ({ label: s.source, value: s.count }))}
          />
          <SimpleSvgBarChart
            title="Top Visited Pages"
            items={traffic.topPages.map((p) => ({ label: p.path, value: p.count }))}
          />
        </div>
      </div>
    );
  }

  // PRODUCT PERFORMANCE
  if (section === 'product_performance') {
    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Product Performance</h2>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs sm:text-sm tabular-nums">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase text-neutral-500">
                <th className="p-3.5">Style</th>
                <th className="p-3.5 text-right">Views</th>
                <th className="p-3.5 text-right">Added to Bag</th>
                <th className="p-3.5 text-right">Units Sold</th>
                <th className="p-3.5 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {traffic.topViewedProducts.map((row) => (
                <tr key={row.productId}>
                  <td className="p-3.5 font-medium">{row.name}</td>
                  <td className="p-3.5 text-right">{row.views}</td>
                  <td className="p-3.5 text-right">{row.adds}</td>
                  <td className="p-3.5 text-right">{row.purchases}</td>
                  <td className="p-3.5 text-right font-medium">{formatGBP(row.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // WHOLESALE ENQUIRIES
  if (section === 'wholesale') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-editorial text-2xl sm:text-3xl">Wholesale Enquiries</h2>
          <button
            type="button"
            onClick={() => exportWholesaleReport(enquiries)}
            className="px-4 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase hover:border-neutral-950 dark:hover:border-white transition-colors"
          >
            Export Wholesale CSV
          </button>
        </div>
        <div className="space-y-4">
          {enquiries.length === 0 ? (
            <p className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 text-sm text-neutral-500">
              No wholesale enquiries received yet.
            </p>
          ) : (
            enquiries.map((enq) => (
              <div
                key={enq.id}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="font-editorial text-xl">{enq.businessName}</h3>
                    <p className="text-xs text-neutral-500">
                      {enq.fullName} · {enq.email} · {enq.phone} · {enq.country}
                    </p>
                  </div>
                  <select
                    aria-label={`Wholesale enquiry status for ${enq.businessName}`}
                    value={enq.status}
                    onChange={async (e) => {
                      const next = e.target.value as WholesaleEnquiry['status'];
                      await updateDoc(doc(db, 'wholesaleEnquiries', enq.id), { status: next });
                      await onReloadAdmin();
                      showToast('Wholesale enquiry updated');
                    }}
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-1.5 text-xs uppercase"
                  >
                    <option value="new">New</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="responded">Responded</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {enq.businessType} · Est. Qty: {enq.estimatedQuantity} · Interest: {enq.productsOfInterest}
                </p>
                <p className="text-xs text-neutral-500">{enq.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // BUSINESS REPORTS CENTER (14 CSV DOWNLOADS)
  const reportCards: Array<{ title: string; subtitle: string; onDownload: () => void }> = [
    {
      title: 'Sales Report',
      subtitle: 'Period order sales, AOV, discounts, and totals',
      onDownload: () => exportOrdersReport(inOrders, 'wealvano-sales-report.csv'),
    },
    {
      title: 'Revenue Report',
      subtitle: 'Complete order revenue lines across all channels',
      onDownload: () => exportOrdersReport(orders, 'wealvano-revenue-report.csv'),
    },
    {
      title: 'Profit & Expenses Report',
      subtitle: 'Operating expense ledger & order allocations',
      onDownload: () =>
        downloadCsv(
          'wealvano-profit-expenses-report.csv',
          ['Date', 'Category', 'Description', 'Order Ref', 'Amount'],
          expenses.map((ex) => [ex.date, ex.category, ex.description, ex.orderNumber || '', ex.amount])
        ),
    },
    {
      title: 'Orders Report',
      subtitle: 'All orders, fulfillment state, and tracking numbers',
      onDownload: () => exportOrdersReport(orders),
    },
    {
      title: 'Product Performance Report',
      subtitle: 'Views, bag adds, conversions, and revenue per style',
      onDownload: () =>
        downloadCsv(
          'wealvano-product-performance.csv',
          ['Product ID', 'Style', 'Views', 'Add To Bag', 'Units Sold', 'Revenue (GBP)'],
          traffic.topViewedProducts.map((p) => [p.productId, p.name, p.views, p.adds, p.purchases, p.revenue])
        ),
    },
    {
      title: 'Inventory Valuation Report',
      subtitle: 'Stock counts, private cost basis, and recent movements',
      onDownload: () => exportProductsInventoryReport(products, productMeta, movements, 'inventory'),
    },
    {
      title: 'Products Catalogue Report',
      subtitle: 'Complete SKU directory, pricing, and publish flags',
      onDownload: () => exportProductsInventoryReport(products, productMeta, movements, 'products'),
    },
    {
      title: 'Customers Report',
      subtitle: 'Customer list, countries, lifetime spend, and opt-ins',
      onDownload: () => exportCustomersReport(customers, privateProfiles, orders),
    },
    {
      title: 'Returns & Refunds Report',
      subtitle: 'Customer return requests, reasons, and refund amounts',
      onDownload: () => exportReturnsRefundsReport(returns),
    },
    {
      title: 'Refund Transactions Report',
      subtitle: 'Settled refunds and gateway/manual references',
      onDownload: () => exportReturnsRefundsReport(returns.filter((r) => r.status === 'refunded')),
    },
    {
      title: 'Discounts & Promo Report',
      subtitle: 'Active codes, scope rules, usage counts, and attributed revenue',
      onDownload: () => exportDiscountsReport(discounts),
    },
    {
      title: 'Email Campaigns Report',
      subtitle: 'Sent campaign delivery counts and audience segments',
      onDownload: () => exportCampaignsReport(campaigns),
    },
    {
      title: 'Subscribers Report',
      subtitle: 'Newsletter subscribers and marketing consent log',
      onDownload: () => exportSubscribersReport(subscribers),
    },
    {
      title: 'Traffic & Wholesale Report',
      subtitle: 'Consented session logs & B2B wholesale enquiries',
      onDownload: () => {
        downloadCsv(
          'wealvano-traffic-sessions.csv',
          ['Session ID', 'Device', 'Returning', 'Source', 'Last Path', 'Locale', 'Started'],
          sessions.map((s) => [
            s.sessionId,
            s.deviceType,
            s.isReturning,
            s.utmSource || s.referrer || 'Direct',
            s.lastPath,
            s.locale || '',
            toMillis(s.createdAt) ? new Date(toMillis(s.createdAt)!).toISOString() : '',
          ])
        );
        exportWholesaleReport(enquiries);
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-2xl sm:text-3xl">Business Reports Center</h2>
        <p className="text-xs text-neutral-500 mt-1">
          Download structured, spreadsheet-safe CSV exports across sales, finance, customers, marketing, and inventory.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {reportCards.map((card) => (
          <div
            key={card.title}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 flex flex-col justify-between gap-4 shadow-xs"
          >
            <div>
              <h3 className="font-editorial text-xl">{card.title}</h3>
              <p className="text-xs text-neutral-500 mt-1">{card.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={card.onDownload}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-neutral-950 dark:border-white text-xs tracking-[0.14em] uppercase hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
