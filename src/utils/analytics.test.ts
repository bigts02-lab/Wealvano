import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOverviewKpis,
  computeFinancialBreakdown,
  computePercentageDelta,
  computeTrafficSummary,
  matchSegmentRecipients,
  resolveDateWindow,
} from './analytics';
import { buildCsvString, escapeCsvCell } from './csvExport';
import { buildTransactionalEmailPayload, renderWealvanoEmailHtml, TRANSACTIONAL_EMAIL_CATALOG } from './emailTemplates';
import type { OrderRecord, Product } from '../types/store';

const nowMs = Date.parse('2026-06-15T12:00:00Z');
const twoDaysAgo = nowMs - 2 * 86400000;
const fortyDaysAgo = nowMs - 40 * 86400000;

const sampleOrders: OrderRecord[] = [
  {
    id: 'o1',
    orderNumber: 'WLV-100001',
    userId: 'u1',
    customerEmail: 'alice@example.com',
    customerName: 'Alice',
    shippingAddress: '10 Regent St',
    shippingCity: 'London',
    shippingPostalCode: 'W1B 5TD',
    shippingCountry: 'UK',
    items: [
      { productId: 'p1', name: 'Blazer', price: 280, quantity: 1, size: 'M', colorName: 'Black', image: '/1.jpg' },
    ],
    subtotal: 280,
    shippingFee: 0,
    discountAmount: 20,
    total: 260,
    paymentProvider: 'stripe',
    paymentStatus: 'paid',
    status: 'delivered',
    createdAt: twoDaysAgo,
    updatedAt: twoDaysAgo,
  },
  {
    id: 'o2',
    orderNumber: 'WLV-100002',
    userId: 'u1',
    customerEmail: 'alice@example.com',
    customerName: 'Alice',
    shippingAddress: '10 Regent St',
    shippingCity: 'London',
    shippingPostalCode: 'W1B 5TD',
    shippingCountry: 'UK',
    items: [
      { productId: 'p1', name: 'Blazer', price: 200, quantity: 1, size: 'S', colorName: 'Black', image: '/1.jpg' },
    ],
    subtotal: 200,
    shippingFee: 0,
    discountAmount: 0,
    total: 200,
    paymentProvider: 'stripe',
    paymentStatus: 'paid',
    status: 'delivered',
    createdAt: fortyDaysAgo,
    updatedAt: fortyDaysAgo,
  },
];

const sampleProducts: Product[] = [
  {
    id: 'p1',
    sku: 'WLV-1',
    name: 'Blazer',
    slug: 'blazer',
    category: 'women',
    subcategory: 'Tailoring',
    description: 'Clean tailoring',
    price: 280,
    sizes: ['S', 'M'],
    colorNames: ['Black'],
    colorHexes: ['#000000'],
    images: ['/1.jpg'],
    stock: 3,
    featured: true,
    newArrival: true,
    popularity: 90,
  },
];

test('computePercentageDelta returns null without prior baseline rather than inventing growth', () => {
  assert.equal(computePercentageDelta(100, 0), null);
  assert.equal(computePercentageDelta(260, 200), 30);
  assert.equal(computePercentageDelta(150, 200), -25);
});

test('computeFinancialBreakdown calculates revenue, COGS, expenses, and estimated net profit', () => {
  const win = resolveDateWindow('30d', undefined, undefined, nowMs);
  const fin = computeFinancialBreakdown({
    orders: sampleOrders,
    returns: [],
    expenses: [
      { id: 'e1', category: 'shipping', description: 'Courier', amount: 15, date: '2026-06-13' },
    ],
    productMeta: {
      p1: { id: 'p1', productId: 'p1', costPrice: 95 },
    },
    startMs: win.startMs,
    endMs: win.endMs,
  });

  assert.equal(fin.totalRevenue, 260);
  assert.equal(fin.cogsAmount, 95);
  assert.equal(fin.recordedExpenses, 15);
  assert.equal(fin.estimatedGrossProfit, 165);
  assert.equal(fin.estimatedNetProfit, 150);
  assert.equal(fin.profitBasisComplete, true);
});

test('buildOverviewKpis returns 20 KPI cards with accurate comparison deltas', () => {
  const win = resolveDateWindow('30d', undefined, undefined, nowMs);
  const { kpis } = buildOverviewKpis({
    window: win,
    orders: sampleOrders,
    customers: [{ id: 'u1', uid: 'u1', displayName: 'Alice', createdAt: fortyDaysAgo }],
    products: sampleProducts,
    returns: [],
    expenses: [],
    productMeta: { p1: { id: 'p1', productId: 'p1', costPrice: 95 } },
    events: [],
    sessions: [
      { id: 's1', sessionId: 's1', isReturning: false, deviceType: 'desktop', lastPath: '/', lastActiveAt: nowMs - 60000, createdAt: twoDaysAgo },
    ],
    lowStockThreshold: 5,
    nowMs,
  });

  assert.equal(kpis.length, 20);
  const revKpi = kpis.find((k) => k.id === 'revenue');
  assert.equal(revKpi?.numericValue, 260);
  assert.equal(revKpi?.deltaPercent, 30); // vs 200 in previous 30d window
  const lowStock = kpis.find((k) => k.id === 'stock_low');
  assert.equal(lowStock?.numericValue, 1);
});

test('computeTrafficSummary aggregates funnel and device ratios from real events', () => {
  const win = resolveDateWindow('7d', undefined, undefined, nowMs);
  const summary = computeTrafficSummary({
    sessions: [
      { id: 's1', sessionId: 's1', isReturning: false, deviceType: 'desktop', lastPath: '/shop', lastActiveAt: nowMs - 30000, createdAt: twoDaysAgo, referrer: 'instagram.com' },
      { id: 's2', sessionId: 's2', isReturning: true, deviceType: 'mobile', lastPath: '/', lastActiveAt: nowMs - 9000000, createdAt: twoDaysAgo },
    ],
    events: [
      { id: 'ev1', eventType: 'page_view', sessionId: 's1', path: '/shop', deviceType: 'desktop', createdAt: twoDaysAgo },
      { id: 'ev2', eventType: 'product_view', sessionId: 's1', path: '/product/blazer', productId: 'p1', productName: 'Blazer', deviceType: 'desktop', createdAt: twoDaysAgo },
      { id: 'ev3', eventType: 'add_to_cart', sessionId: 's1', path: '/product/blazer', productId: 'p1', productName: 'Blazer', deviceType: 'desktop', createdAt: twoDaysAgo },
    ],
    orders: sampleOrders,
    abandonedCarts: [],
    products: sampleProducts,
    startMs: win.startMs,
    endMs: win.endMs,
    nowMs,
  });

  assert.equal(summary.totalVisits, 2);
  assert.equal(summary.activeNow, 1);
  assert.equal(summary.desktopPercent, 50);
  assert.equal(summary.productViews, 1);
  assert.equal(summary.addToCartCount, 1);
});

test('matchSegmentRecipients matches real audience rules and respects unsubscribes', () => {
  const recipients = matchSegmentRecipients({
    rule: 'high_value_300',
    customers: [{ id: 'u1', uid: 'u1', displayName: 'Alice' }],
    privateProfiles: { u1: { uid: 'u1', email: 'alice@example.com', marketingOptIn: true } },
    orders: sampleOrders,
    subscribers: [{ id: 's1', email: 'other@example.com', status: 'subscribed' }],
    products: sampleProducts,
    nowMs,
  });
  assert.deepEqual(recipients.map((r) => r.email), ['alice@example.com']);
});

test('CSV export neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
  const csv = buildCsvString(['Name', 'Note'], [['Alice', 'Hello, "World"']]);
  assert.equal(csv, 'Name,Note\r\nAlice,"Hello, ""World"""');
});

test('WEALVANO email generator escapes HTML and builds transactional emails', () => {
  const html = renderWealvanoEmailHtml({
    subject: 'Collection 01',
    blocks: [{ id: '1', type: 'headline', heading: '<script>x</script>Tailoring' }],
    footerText: 'WEALVANO',
  });
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;Tailoring/);
  const tx = buildTransactionalEmailPayload({
    kind: 'order_dispatched',
    customerName: 'Alice',
    order: {
      orderNumber: 'WLV-100001',
      trackingCarrier: 'DHL',
      trackingNumber: 'DHL999',
      currency: 'GBP',
      subtotal: 290,
      shippingFee: 0,
      total: 290,
      items: [
        {
          productId: 'p1',
          name: 'Tailored Wool Blazer',
          price: 290,
          quantity: 1,
          size: 'M',
          colorName: 'Black',
          image: '/img1.jpg',
        },
      ],
    },
  });
  assert.match(tx.subject, /WLV-100001/);
  assert.match(tx.html, /DHL999/);
  assert.match(tx.html, /Tailored Wool Blazer/);
  assert.equal(TRANSACTIONAL_EMAIL_CATALOG.length, 10);
});
