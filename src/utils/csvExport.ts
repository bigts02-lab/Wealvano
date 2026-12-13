import type {
  CustomerPrivateRecord,
  CustomerRecord,
  DiscountCode,
  EmailCampaign,
  InventoryMovement,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  ProductMetaRecord,
  ReturnRequest,
  WholesaleEnquiry,
} from '../types/store';
import { getEffectivePrice } from './commerce';
import { toMillis } from './analytics';

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Prevent CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvString(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  rows.forEach((row) => {
    lines.push(row.map(escapeCsvCell).join(','));
  });
  return lines.join('\r\n');
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const csv = buildCsvString(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function fmtIso(ts: unknown): string {
  const ms = toMillis(ts);
  return ms ? new Date(ms).toISOString() : '';
}

export function exportOrdersReport(orders: OrderRecord[], filename = 'wealvano-orders-report.csv') {
  downloadCsv(
    filename,
    ['Order Number', 'Date', 'Customer Name', 'Email', 'Country', 'Items', 'Subtotal (GBP)', 'Discount (GBP)', 'Shipping (GBP)', 'Total (GBP)', 'Payment Provider', 'Payment Status', 'Order Status', 'Tracking Carrier', 'Tracking Number'],
    orders.map((o) => [
      o.orderNumber,
      fmtIso(o.createdAt),
      o.customerName,
      o.customerEmail,
      o.shippingCountry,
      o.items.map((i) => `${i.name} x${i.quantity}`).join('; '),
      o.subtotal,
      o.discountAmount,
      o.shippingFee,
      o.total,
      o.paymentProvider,
      o.paymentStatus,
      o.status,
      o.trackingCarrier || '',
      o.trackingNumber || '',
    ])
  );
}

export function exportProductsInventoryReport(
  products: Product[],
  productMeta: Record<string, ProductMetaRecord>,
  movements: InventoryMovement[],
  mode: 'products' | 'inventory'
) {
  if (mode === 'inventory') {
    downloadCsv(
      'wealvano-inventory-report.csv',
      ['SKU', 'Product Name', 'Category', 'Stock', 'Effective Price (GBP)', 'Cost Price (GBP)', 'Status', 'Recent Movements'],
      products.map((p) => {
        const movCount = movements.filter((m) => m.productId === p.id).length;
        return [
          p.sku,
          p.name,
          p.category,
          p.stock,
          getEffectivePrice(p),
          productMeta[p.id]?.costPrice ?? '',
          p.status || 'active',
          movCount,
        ];
      })
    );
    return;
  }
  downloadCsv(
    'wealvano-products-report.csv',
    ['ID', 'SKU', 'Name', 'Category', 'Subcategory', 'Price (GBP)', 'Sale Price (GBP)', 'Stock', 'Featured', 'New Arrival', 'Status'],
    products.map((p) => [
      p.id,
      p.sku,
      p.name,
      p.category,
      p.subcategory,
      p.price,
      p.discountPrice ?? '',
      p.stock,
      p.featured,
      p.newArrival,
      p.status || 'active',
    ])
  );
}

export function exportCustomersReport(
  customers: CustomerRecord[],
  privateProfiles: Record<string, CustomerPrivateRecord>,
  orders: OrderRecord[]
) {
  downloadCsv(
    'wealvano-customers-report.csv',
    ['UID', 'Name', 'Email', 'Phone', 'Country', 'Status', 'Marketing Opt-In', 'Orders', 'Total Spent (GBP)', 'Joined'],
    customers.map((c) => {
      const priv = privateProfiles[c.uid];
      const custOrders = orders.filter(
        (o) => o.userId === c.uid || (priv?.email && o.customerEmail.toLowerCase() === priv.email.toLowerCase())
      );
      const spent = custOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((s, o) => s + (o.total || 0), 0);
      return [
        c.uid,
        c.displayName,
        priv?.email || '',
        priv?.phone || '',
        priv?.country || '',
        priv?.accountStatus || 'active',
        priv?.marketingOptIn !== false ? 'Yes' : 'No',
        custOrders.length,
        spent.toFixed(2),
        fmtIso(c.createdAt),
      ];
    })
  );
}

export function exportReturnsRefundsReport(returns: ReturnRequest[]) {
  downloadCsv(
    'wealvano-returns-refunds-report.csv',
    ['Return ID', 'Order Number', 'Customer', 'Email', 'Reason', 'Requested Amount', 'Refund Amount', 'Refund Ref', 'Status', 'Created At'],
    returns.map((r) => [
      r.id,
      r.orderNumber,
      r.customerName,
      r.customerEmail,
      r.reason,
      r.requestedAmount,
      r.refundAmount ?? '',
      r.refundReference || '',
      r.status,
      fmtIso(r.createdAt),
    ])
  );
}

export function exportDiscountsReport(discounts: DiscountCode[]) {
  downloadCsv(
    'wealvano-discounts-report.csv',
    ['Code', 'Type', 'Value', 'Scope', 'Target', 'Min Order', 'Active', 'Usage Count', 'Attributed Revenue (GBP)', 'Starts At', 'Ends At'],
    discounts.map((d) => [
      d.code,
      d.type,
      d.value,
      d.scope || 'all',
      d.targetValue || '',
      d.minOrderAmount,
      d.active,
      d.usageCount ?? 0,
      d.attributedRevenue ?? 0,
      d.startsAt || '',
      d.endsAt || '',
    ])
  );
}

export function exportCampaignsReport(campaigns: EmailCampaign[]) {
  downloadCsv(
    'wealvano-email-campaigns-report.csv',
    ['Title', 'Subject', 'Segment', 'Status', 'Recipients', 'Delivered', 'Failed', 'Sent At'],
    campaigns.map((c) => [
      c.title,
      c.subject,
      c.segmentName,
      c.status,
      c.recipientCount,
      c.deliveredCount,
      c.failedCount,
      c.sentAt || '',
    ])
  );
}

export function exportSubscribersReport(subscribers: NewsletterSubscriber[]) {
  downloadCsv(
    'wealvano-subscribers-report.csv',
    ['Email', 'Status', 'Source', 'Subscribed At'],
    subscribers.map((s) => [s.email, s.status, s.source || 'storefront', fmtIso(s.createdAt)])
  );
}

export function exportWholesaleReport(enquiries: WholesaleEnquiry[]) {
  downloadCsv(
    'wealvano-wholesale-enquiries-report.csv',
    ['Full Name', 'Business Name', 'Email', 'Phone', 'Country', 'Type', 'Quantity', 'Status', 'Submitted At'],
    enquiries.map((e) => [
      e.fullName,
      e.businessName,
      e.email,
      e.phone,
      e.country,
      e.businessType,
      e.estimatedQuantity,
      e.status,
      fmtIso(e.createdAt),
    ])
  );
}
