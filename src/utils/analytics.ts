import type {
  AbandonedCartRecord,
  AnalyticsEvent,
  CustomerPrivateRecord,
  CustomerRecord,
  CustomerSegment,
  ExpenseRecord,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  ProductMetaRecord,
  ReturnRequest,
  VisitorSession,
} from '../types/store';
import { getEffectivePrice } from './commerce';

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | '90d'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

export interface DateWindow {
  preset: DateRangePreset;
  startMs: number;
  endMs: number;
  prevStartMs: number;
  prevEndMs: number;
  label: string;
}

export function toMillis(input: unknown): number | null {
  if (!input) return null;
  if (typeof input === 'number' && Number.isFinite(input)) return input;
  if (typeof input === 'string') {
    const parsed = Date.parse(input);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof input === 'object') {
    const obj = input as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return null;
}

export function resolveDateWindow(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  nowMs = Date.now()
): DateWindow {
  const now = new Date(nowMs);
  const startOfDay = (d: Date) =>
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) =>
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999);

  let startMs = startOfDay(now) - 29 * 86400000;
  let endMs = endOfDay(now);
  let label = 'Last 30 Days';

  switch (preset) {
    case 'today': {
      startMs = startOfDay(now);
      endMs = endOfDay(now);
      label = 'Today';
      break;
    }
    case 'yesterday': {
      const y = new Date(nowMs - 86400000);
      startMs = startOfDay(y);
      endMs = endOfDay(y);
      label = 'Yesterday';
      break;
    }
    case '7d': {
      startMs = startOfDay(now) - 6 * 86400000;
      endMs = endOfDay(now);
      label = 'Last 7 Days';
      break;
    }
    case '30d': {
      startMs = startOfDay(now) - 29 * 86400000;
      endMs = endOfDay(now);
      label = 'Last 30 Days';
      break;
    }
    case '90d': {
      startMs = startOfDay(now) - 89 * 86400000;
      endMs = endOfDay(now);
      label = 'Last 90 Days';
      break;
    }
    case 'this_month': {
      startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0);
      endMs = endOfDay(now);
      label = 'This Month';
      break;
    }
    case 'last_month': {
      const firstThis = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0);
      const lastPrev = new Date(firstThis - 1);
      startMs = Date.UTC(lastPrev.getUTCFullYear(), lastPrev.getUTCMonth(), 1, 0, 0, 0, 0);
      endMs = endOfDay(lastPrev);
      label = 'Last Month';
      break;
    }
    case 'this_year': {
      startMs = Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
      endMs = endOfDay(now);
      label = 'This Year';
      break;
    }
    case 'custom': {
      const parsedStart = customStart ? Date.parse(customStart) : NaN;
      const parsedEnd = customEnd ? Date.parse(`${customEnd}T23:59:59.999Z`) : NaN;
      startMs = Number.isNaN(parsedStart) ? startOfDay(now) - 29 * 86400000 : parsedStart;
      endMs = Number.isNaN(parsedEnd) ? endOfDay(now) : Math.max(startMs, parsedEnd);
      label = `${customStart || 'Start'} – ${customEnd || 'End'}`;
      break;
    }
  }

  const span = Math.max(86400000, endMs - startMs + 1);
  const prevEndMs = startMs - 1;
  const prevStartMs = prevEndMs - span + 1;

  return { preset, startMs, endMs, prevStartMs, prevEndMs, label };
}

export function isWithinRange(ts: unknown, startMs: number, endMs: number): boolean {
  const ms = toMillis(ts);
  if (ms === null) return false;
  return ms >= startMs && ms <= endMs;
}

export function computePercentageDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null; // Honest baseline: insufficient prior comparison data
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export interface KpiCardData {
  id: string;
  label: string;
  value: string;
  numericValue: number;
  previousValue: number;
  deltaPercent: number | null;
  trend: 'up' | 'down' | 'flat' | 'insufficient';
  note?: string;
  targetTab: string;
}

export interface FinancialBreakdown {
  totalRevenue: number;
  totalSalesCount: number;
  totalOrdersCount: number;
  pendingOrdersCount: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  aov: number;
  discountsGiven: number;
  refundsAmount: number;
  cogsAmount: number;
  costCoveragePercent: number;
  recordedExpenses: number;
  estimatedGrossProfit: number;
  estimatedNetProfit: number;
  profitBasisComplete: boolean;
}

export function computeFinancialBreakdown(params: {
  orders: OrderRecord[];
  returns: ReturnRequest[];
  expenses: ExpenseRecord[];
  productMeta: Record<string, ProductMetaRecord>;
  startMs: number;
  endMs: number;
}): FinancialBreakdown {
  const inOrders = params.orders.filter((o) => isWithinRange(o.createdAt, params.startMs, params.endMs));
  const inReturns = params.returns.filter((r) => isWithinRange(r.createdAt, params.startMs, params.endMs));
  const inExpenses = params.expenses.filter((e) => {
    const ms = toMillis(e.date) ?? toMillis(e.createdAt);
    return ms !== null && ms >= params.startMs && ms <= params.endMs;
  });

  const activeOrders = inOrders.filter((o) => o.status !== 'cancelled' && o.status !== 'refunded');
  const paidOrders = inOrders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      (o.paymentStatus === 'paid' || o.status === 'payment_confirmed' || o.status === 'delivered')
  );
  const revenueOrders = paidOrders.length > 0 ? paidOrders : activeOrders;

  const totalRevenue = Number(
    revenueOrders.reduce((s, o) => s + (Number(o.total) || 0), 0).toFixed(2)
  );
  const discountsGiven = Number(
    activeOrders.reduce((s, o) => s + (Number(o.discountAmount) || 0), 0).toFixed(2)
  );
  const pendingOrdersCount = inOrders.filter(
    (o) =>
      o.status === 'pending' ||
      o.status === 'payment_confirmed' ||
      o.status === 'processing' ||
      o.status === 'ready_for_dispatch'
  ).length;
  const completedOrdersCount = inOrders.filter((o) => o.status === 'delivered').length;
  const cancelledOrdersCount = inOrders.filter((o) => o.status === 'cancelled').length;
  const totalSalesCount = activeOrders.reduce(
    (sum, o) => sum + o.items.reduce((q, i) => q + (i.quantity || 0), 0),
    0
  );
  const aov =
    revenueOrders.length > 0
      ? Number((totalRevenue / revenueOrders.length).toFixed(2))
      : 0;

  const orderRefunds = inOrders.reduce((s, o) => {
    if (o.paymentStatus === 'refunded' || o.status === 'refunded') {
      return s + (Number(o.refundAmount ?? o.total) || 0);
    }
    return s;
  }, 0);
  const returnRefunds = inReturns.reduce((s, r) => {
    if (r.status === 'refunded' && !inOrders.some((o) => o.id === r.orderId && o.paymentStatus === 'refunded')) {
      return s + (Number(r.refundAmount ?? r.requestedAmount) || 0);
    }
    return s;
  }, 0);
  const refundsAmount = Number((orderRefunds + returnRefunds).toFixed(2));

  let totalUnitsWithCost = 0;
  let totalUnits = 0;
  let cogsAmount = 0;
  revenueOrders.forEach((o) => {
    o.items.forEach((item) => {
      const qty = Number(item.quantity) || 0;
      totalUnits += qty;
      const meta = params.productMeta[item.productId];
      if (meta && typeof meta.costPrice === 'number' && meta.costPrice >= 0) {
        totalUnitsWithCost += qty;
        cogsAmount += meta.costPrice * qty;
      }
    });
  });
  cogsAmount = Number(cogsAmount.toFixed(2));
  const costCoveragePercent =
    totalUnits > 0 ? Math.round((totalUnitsWithCost / totalUnits) * 100) : 0;

  const recordedExpenses = Number(
    inExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0).toFixed(2)
  );
  const estimatedGrossProfit = Number((totalRevenue - refundsAmount - cogsAmount).toFixed(2));
  const estimatedNetProfit = Number((estimatedGrossProfit - recordedExpenses).toFixed(2));
  const profitBasisComplete =
    revenueOrders.length === 0 ? true : costCoveragePercent === 100;

  return {
    totalRevenue,
    totalSalesCount,
    totalOrdersCount: inOrders.length,
    pendingOrdersCount,
    completedOrdersCount,
    cancelledOrdersCount,
    aov,
    discountsGiven,
    refundsAmount,
    cogsAmount,
    costCoveragePercent,
    recordedExpenses,
    estimatedGrossProfit,
    estimatedNetProfit,
    profitBasisComplete,
  };
}

export function buildOverviewKpis(params: {
  window: DateWindow;
  orders: OrderRecord[];
  customers: CustomerRecord[];
  products: Product[];
  returns: ReturnRequest[];
  expenses: ExpenseRecord[];
  productMeta: Record<string, ProductMetaRecord>;
  events: AnalyticsEvent[];
  sessions: VisitorSession[];
  lowStockThreshold?: number;
  nowMs?: number;
}): {
  kpis: KpiCardData[];
  currentFinance: FinancialBreakdown;
  previousFinance: FinancialBreakdown;
} {
  const nowMs = params.nowMs ?? Date.now();
  const threshold = params.lowStockThreshold ?? 5;

  const currentFinance = computeFinancialBreakdown({
    orders: params.orders,
    returns: params.returns,
    expenses: params.expenses,
    productMeta: params.productMeta,
    startMs: params.window.startMs,
    endMs: params.window.endMs,
  });
  const previousFinance = computeFinancialBreakdown({
    orders: params.orders,
    returns: params.returns,
    expenses: params.expenses,
    productMeta: params.productMeta,
    startMs: params.window.prevStartMs,
    endMs: params.window.prevEndMs,
  });

  // Customer metrics
  const newCustomersCur = params.customers.filter((c) =>
    isWithinRange(c.createdAt, params.window.startMs, params.window.endMs)
  ).length;
  const newCustomersPrev = params.customers.filter((c) =>
    isWithinRange(c.createdAt, params.window.prevStartMs, params.window.prevEndMs)
  ).length;

  const ordersByEmail = new Map<string, number>();
  params.orders.forEach((o) => {
    const em = o.customerEmail.toLowerCase();
    ordersByEmail.set(em, (ordersByEmail.get(em) || 0) + 1);
  });
  const returningCustomersCur = new Set(
    params.orders
      .filter(
        (o) =>
          isWithinRange(o.createdAt, params.window.startMs, params.window.endMs) &&
          (ordersByEmail.get(o.customerEmail.toLowerCase()) || 0) > 1
      )
      .map((o) => o.customerEmail.toLowerCase())
  ).size;
  const returningCustomersPrev = new Set(
    params.orders
      .filter(
        (o) =>
          isWithinRange(o.createdAt, params.window.prevStartMs, params.window.prevEndMs) &&
          (ordersByEmail.get(o.customerEmail.toLowerCase()) || 0) > 1
      )
      .map((o) => o.customerEmail.toLowerCase())
  ).size;

  // Visitor metrics
  const curSessions = params.sessions.filter((s) =>
    isWithinRange(s.createdAt, params.window.startMs, params.window.endMs)
  );
  const prevSessions = params.sessions.filter((s) =>
    isWithinRange(s.createdAt, params.window.prevStartMs, params.window.prevEndMs)
  );
  const onlineNow = params.sessions.filter((s) => {
    const ms = toMillis(s.lastActiveAt);
    return ms !== null && nowMs - ms <= 10 * 60 * 1000;
  }).length;

  const curConv =
    curSessions.length > 0
      ? Number(((currentFinance.totalOrdersCount / curSessions.length) * 100).toFixed(2))
      : 0;
  const prevConv =
    prevSessions.length > 0
      ? Number(((previousFinance.totalOrdersCount / prevSessions.length) * 100).toFixed(2))
      : 0;

  const curReturns = params.returns.filter((r) =>
    isWithinRange(r.createdAt, params.window.startMs, params.window.endMs)
  ).length;
  const prevReturns = params.returns.filter((r) =>
    isWithinRange(r.createdAt, params.window.prevStartMs, params.window.prevEndMs)
  ).length;

  const inStockCount = params.products.filter((p) => p.stock > 0).length;
  const lowStockCount = params.products.filter((p) => p.stock > 0 && p.stock <= threshold).length;
  const outOfStockCount = params.products.filter((p) => p.stock <= 0).length;

  const fmtMoney = (v: number) => `£${v.toFixed(2).replace(/\.00$/, '')}`;
  const card = (
    id: string,
    label: string,
    cur: number,
    prev: number,
    formatted: string,
    targetTab: string,
    note?: string
  ): KpiCardData => {
    const delta = computePercentageDelta(cur, prev);
    const trend: KpiCardData['trend'] =
      delta === null ? 'insufficient' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
    return {
      id,
      label,
      value: formatted,
      numericValue: cur,
      previousValue: prev,
      deltaPercent: delta,
      trend,
      note,
      targetTab,
    };
  };

  const kpis: KpiCardData[] = [
    card('revenue', 'Total Revenue', currentFinance.totalRevenue, previousFinance.totalRevenue, fmtMoney(currentFinance.totalRevenue), 'revenue'),
    card('sales', 'Units Sold', currentFinance.totalSalesCount, previousFinance.totalSalesCount, String(currentFinance.totalSalesCount), 'sales_reports'),
    card('orders', 'Total Orders', currentFinance.totalOrdersCount, previousFinance.totalOrdersCount, String(currentFinance.totalOrdersCount), 'orders_all'),
    card('customers_total', 'Registered Customers', params.customers.length, params.customers.length, String(params.customers.length), 'customers_users'),
    card('customers_new', 'New Customers', newCustomersCur, newCustomersPrev, String(newCustomersCur), 'customers_users'),
    card('customers_returning', 'Returning Customers', returningCustomersCur, returningCustomersPrev, String(returningCustomersCur), 'customers_profiles'),
    card('visitors_total', 'Website Visitors', curSessions.length, prevSessions.length, String(curSessions.length), 'traffic'),
    card('visitors_online', 'Active Visitors Now', onlineNow, onlineNow, String(onlineNow), 'visitor_analytics', 'Last 10m'),
    card('conversion', 'Conversion Rate', curConv, prevConv, `${curConv}%`, 'funnel'),
    card('aov', 'Average Order Value', currentFinance.aov, previousFinance.aov, fmtMoney(currentFinance.aov), 'sales_reports'),
    card('orders_pending', 'Pending Orders', currentFinance.pendingOrdersCount, previousFinance.pendingOrdersCount, String(currentFinance.pendingOrdersCount), 'orders_pending'),
    card('orders_completed', 'Completed Orders', currentFinance.completedOrdersCount, previousFinance.completedOrdersCount, String(currentFinance.completedOrdersCount), 'orders_delivered'),
    card('orders_cancelled', 'Cancelled Orders', currentFinance.cancelledOrdersCount, previousFinance.cancelledOrdersCount, String(currentFinance.cancelledOrdersCount), 'orders_cancelled'),
    card('returns', 'Return Requests', curReturns, prevReturns, String(curReturns), 'orders_returns'),
    card('refunds', 'Refund Amount', currentFinance.refundsAmount, previousFinance.refundsAmount, fmtMoney(currentFinance.refundsAmount), 'refund_reports'),
    card('stock_in', 'Products in Stock', inStockCount, inStockCount, String(inStockCount), 'inventory'),
    card('stock_low', 'Low Stock Products', lowStockCount, lowStockCount, String(lowStockCount), 'inventory'),
    card('stock_out', 'Out of Stock Products', outOfStockCount, outOfStockCount, String(outOfStockCount), 'inventory'),
    card(
      'gross_profit',
      'Estimated Gross Profit',
      currentFinance.estimatedGrossProfit,
      previousFinance.estimatedGrossProfit,
      fmtMoney(currentFinance.estimatedGrossProfit),
      'profit_expenses',
      currentFinance.profitBasisComplete ? 'Costed' : `Cost ${currentFinance.costCoveragePercent}%`
    ),
    card(
      'net_profit',
      'Estimated Net Profit',
      currentFinance.estimatedNetProfit,
      previousFinance.estimatedNetProfit,
      fmtMoney(currentFinance.estimatedNetProfit),
      'profit_expenses',
      'Estimated'
    ),
  ];

  return { kpis, currentFinance, previousFinance };
}

export interface TimelineBucket {
  label: string;
  revenue: number;
  orders: number;
  profit: number;
  inflow: number;
  outflow: number;
}

export function buildTimelineSeries(params: {
  orders: OrderRecord[];
  expenses: ExpenseRecord[];
  sessions: VisitorSession[];
  events: AnalyticsEvent[];
  productMeta: Record<string, ProductMetaRecord>;
  startMs: number;
  endMs: number;
}): TimelineBucket[] {
  const spanDays = Math.max(1, Math.ceil((params.endMs - params.startMs + 1) / 86400000));
  const bucketCount = Math.min(12, Math.max(4, spanDays <= 7 ? spanDays : spanDays <= 35 ? 7 : 12));
  const bucketSize = Math.max(1, (params.endMs - params.startMs + 1) / bucketCount);

  const buckets: TimelineBucket[] = Array.from({ length: bucketCount }, (_, idx) => {
    const bStart = new Date(params.startMs + idx * bucketSize);
    const label = `${bStart.getUTCDate()}/${bStart.getUTCMonth() + 1}`;
    return { label, revenue: 0, orders: 0, profit: 0, inflow: 0, outflow: 0 };
  });

  const idxFor = (ms: number | null) => {
    if (ms === null || ms < params.startMs || ms > params.endMs) return -1;
    return Math.min(bucketCount - 1, Math.floor((ms - params.startMs) / bucketSize));
  };

  params.orders.forEach((o) => {
    const idx = idxFor(toMillis(o.createdAt));
    if (idx < 0) return;
    buckets[idx].orders += 1;
    if (o.status !== 'cancelled' && o.status !== 'refunded') {
      const rev = Number(o.total) || 0;
      const cogs = o.items.reduce((s, it) => {
        const meta = params.productMeta[it.productId];
        return s + (meta ? meta.costPrice * (it.quantity || 0) : 0);
      }, 0);
      buckets[idx].revenue += rev;
      buckets[idx].profit += rev - cogs;
    }
  });

  params.expenses.forEach((e) => {
    const idx = idxFor(toMillis(e.date) ?? toMillis(e.createdAt));
    if (idx >= 0) {
      buckets[idx].profit -= Number(e.amount) || 0;
    }
  });

  params.sessions.forEach((s) => {
    const idx = idxFor(toMillis(s.createdAt));
    if (idx >= 0) buckets[idx].inflow += 1;
  });

  const sessionOrders = new Set<string>();
  params.events.forEach((ev) => {
    if (ev.eventType === 'purchase') sessionOrders.add(ev.sessionId);
  });
  params.sessions.forEach((s) => {
    const idx = idxFor(toMillis(s.lastActiveAt));
    if (idx >= 0 && !sessionOrders.has(s.sessionId)) {
      buckets[idx].outflow += 1;
    }
  });

  return buckets.map((b) => ({
    ...b,
    revenue: Number(b.revenue.toFixed(2)),
    profit: Number(b.profit.toFixed(2)),
  }));
}

export interface TrafficSummary {
  totalVisits: number;
  uniqueVisitors: number;
  returningVisitors: number;
  newVisitors: number;
  activeNow: number;
  pageViews: number;
  productViews: number;
  addToCartCount: number;
  removeFromCartCount: number;
  checkoutStarts: number;
  purchases: number;
  abandonedBasketsCount: number;
  desktopPercent: number;
  mobilePercent: number;
  topPages: Array<{ path: string; count: number }>;
  trafficSources: Array<{ source: string; count: number }>;
  locales: Array<{ locale: string; count: number }>;
  topViewedProducts: Array<{ productId: string; name: string; views: number; adds: number; purchases: number; revenue: number }>;
}

export function computeTrafficSummary(params: {
  sessions: VisitorSession[];
  events: AnalyticsEvent[];
  orders: OrderRecord[];
  abandonedCarts: AbandonedCartRecord[];
  products: Product[];
  startMs: number;
  endMs: number;
  nowMs?: number;
}): TrafficSummary {
  const nowMs = params.nowMs ?? Date.now();
  const inSessions = params.sessions.filter((s) =>
    isWithinRange(s.createdAt, params.startMs, params.endMs)
  );
  const inEvents = params.events.filter((e) =>
    isWithinRange(e.createdAt, params.startMs, params.endMs)
  );
  const inOrders = params.orders.filter(
    (o) => isWithinRange(o.createdAt, params.startMs, params.endMs) && o.status !== 'cancelled'
  );

  const uniqueSet = new Set(inSessions.map((s) => s.sessionId));
  const returningCount = inSessions.filter((s) => s.isReturning).length;
  const activeNow = params.sessions.filter((s) => {
    const ms = toMillis(s.lastActiveAt);
    return ms !== null && nowMs - ms <= 10 * 60 * 1000;
  }).length;

  const desktopCount = inSessions.filter((s) => s.deviceType === 'desktop').length;
  const totalSess = inSessions.length;
  const desktopPercent = totalSess > 0 ? Math.round((desktopCount / totalSess) * 100) : 0;
  const mobilePercent = totalSess > 0 ? 100 - desktopPercent : 0;

  const pageMap = new Map<string, number>();
  const prodStats = new Map<
    string,
    { productId: string; name: string; views: number; adds: number; purchases: number; revenue: number }
  >();
  params.products.forEach((p) => {
    prodStats.set(p.id, {
      productId: p.id,
      name: p.name,
      views: 0,
      adds: 0,
      purchases: 0,
      revenue: 0,
    });
  });

  let pageViews = 0;
  let productViews = 0;
  let addToCartCount = 0;
  let removeFromCartCount = 0;
  let checkoutStarts = 0;
  let eventPurchases = 0;

  inEvents.forEach((ev) => {
    if (ev.eventType === 'page_view') {
      pageViews += 1;
      pageMap.set(ev.path, (pageMap.get(ev.path) || 0) + 1);
    } else if (ev.eventType === 'product_view') {
      productViews += 1;
      if (ev.productId) {
        const cur = prodStats.get(ev.productId) || {
          productId: ev.productId,
          name: ev.productName || ev.productId,
          views: 0,
          adds: 0,
          purchases: 0,
          revenue: 0,
        };
        cur.views += 1;
        prodStats.set(ev.productId, cur);
      }
    } else if (ev.eventType === 'add_to_cart') {
      addToCartCount += 1;
      if (ev.productId) {
        const cur = prodStats.get(ev.productId) || {
          productId: ev.productId,
          name: ev.productName || ev.productId,
          views: 0,
          adds: 0,
          purchases: 0,
          revenue: 0,
        };
        cur.adds += 1;
        prodStats.set(ev.productId, cur);
      }
    } else if (ev.eventType === 'remove_from_cart') {
      removeFromCartCount += 1;
    } else if (ev.eventType === 'checkout_start') {
      checkoutStarts += 1;
    } else if (ev.eventType === 'purchase') {
      eventPurchases += 1;
    }
  });

  inOrders.forEach((o) => {
    o.items.forEach((it) => {
      const cur = prodStats.get(it.productId) || {
        productId: it.productId,
        name: it.name,
        views: 0,
        adds: 0,
        purchases: 0,
        revenue: 0,
      };
      cur.purchases += Number(it.quantity) || 0;
      cur.revenue += (Number(it.price) || 0) * (Number(it.quantity) || 0);
      prodStats.set(it.productId, cur);
    });
  });

  const sourceMap = new Map<string, number>();
  const localeMap = new Map<string, number>();
  inSessions.forEach((s) => {
    const src = s.utmSource?.trim()
      ? `UTM: ${s.utmSource.trim()}`
      : s.referrer?.trim()
      ? s.referrer.trim()
      : 'Direct';
    sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
    const loc = s.locale?.trim() || 'Unknown';
    localeMap.set(loc, (localeMap.get(loc) || 0) + 1);
  });

  const abandonedBasketsCount = params.abandonedCarts.filter(
    (c) => c.status === 'active' || c.status === 'reminded'
  ).length;

  return {
    totalVisits: totalSess,
    uniqueVisitors: uniqueSet.size,
    returningVisitors: returningCount,
    newVisitors: Math.max(0, totalSess - returningCount),
    activeNow,
    pageViews,
    productViews,
    addToCartCount,
    removeFromCartCount,
    checkoutStarts,
    purchases: Math.max(eventPurchases, inOrders.length),
    abandonedBasketsCount,
    desktopPercent,
    mobilePercent,
    topPages: Array.from(pageMap.entries())
      .map(([path, count]) => ({ path, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    trafficSources: Array.from(sourceMap.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    locales: Array.from(localeMap.entries())
      .map(([locale, count]) => ({ locale, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    topViewedProducts: Array.from(prodStats.values())
      .sort((a, b) => b.revenue - a.revenue || b.views - a.views)
      .slice(0, 12),
  };
}

export function matchSegmentRecipients(params: {
  rule: CustomerSegment['rule'];
  customers: CustomerRecord[];
  privateProfiles: Record<string, CustomerPrivateRecord>;
  orders: OrderRecord[];
  subscribers: NewsletterSubscriber[];
  products: Product[];
  nowMs?: number;
}): Array<{ email: string; name: string }> {
  const nowMs = params.nowMs ?? Date.now();
  const unsubEmails = new Set(
    params.subscribers.filter((s) => s.status === 'unsubscribed').map((s) => s.email.toLowerCase())
  );

  const optedIn = new Map<string, string>();
  params.subscribers
    .filter((s) => s.status === 'subscribed')
    .forEach((s) => optedIn.set(s.email.toLowerCase(), s.email.split('@')[0]));

  params.customers.forEach((c) => {
    const priv = params.privateProfiles[c.uid];
    if (priv?.email) {
      const em = priv.email.toLowerCase();
      if (priv.marketingOptIn !== false && !unsubEmails.has(em)) {
        optedIn.set(em, c.displayName || priv.email);
      } else if (priv.marketingOptIn === false) {
        optedIn.delete(em);
      }
    }
  });

  const orderMap = new Map<string, OrderRecord[]>();
  params.orders.forEach((o) => {
    const em = o.customerEmail.toLowerCase();
    const list = orderMap.get(em) || [];
    list.push(o);
    orderMap.set(em, list);
  });

  const prodCatMap = new Map(params.products.map((p) => [p.id, p.category]));
  const result: Array<{ email: string; name: string }> = [];

  optedIn.forEach((name, email) => {
    const custOrders = orderMap.get(email) || [];
    const totalSpent = custOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((s, o) => s + (o.total || 0), 0);
    const latestOrderMs = custOrders.reduce((max, o) => {
      const ms = toMillis(o.createdAt) || 0;
      return ms > max ? ms : max;
    }, 0);

    let matches = false;
    switch (params.rule) {
      case 'all_subscribed':
        matches = true;
        break;
      case 'new_customers':
        matches = custOrders.length === 0;
        break;
      case 'returning_customers':
        matches = custOrders.length >= 2;
        break;
      case 'recent_30d_buyers':
        matches = latestOrderMs > 0 && nowMs - latestOrderMs <= 30 * 86400000;
        break;
      case 'lapsed_90d_buyers':
        matches = latestOrderMs > 0 && nowMs - latestOrderMs >= 90 * 86400000;
        break;
      case 'high_value_300':
        matches = totalSpent >= 300;
        break;
      case 'women_interest':
      case 'men_interest':
      case 'girls_interest':
      case 'boys_interest': {
        const targetCat = params.rule.replace('_interest', '');
        matches = custOrders.some((o) =>
          o.items.some((it) => prodCatMap.get(it.productId) === targetCat)
        );
        break;
      }
    }

    if (matches) result.push({ email, name });
  });

  return result;
}

export function getEstimatedInventoryValue(
  products: Product[],
  productMeta: Record<string, ProductMetaRecord>
): { retailValue: number; costValue: number } {
  let retailValue = 0;
  let costValue = 0;
  products.forEach((p) => {
    retailValue += getEffectivePrice(p) * p.stock;
    const cost = productMeta[p.id]?.costPrice;
    if (typeof cost === 'number' && cost >= 0) {
      costValue += cost * p.stock;
    }
  });
  return {
    retailValue: Number(retailValue.toFixed(2)),
    costValue: Number(costValue.toFixed(2)),
  };
}
