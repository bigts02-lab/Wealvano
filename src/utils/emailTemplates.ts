import type { EmailBlock, EmailTemplate, OrderRecord, Product, SocialLink } from '../types/store';
import { formatGBP, getEffectivePrice } from './commerce';
import { formatMoney } from './currency';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailOrderSummaryData {
  orderNumber?: string;
  statusLabel?: string;
  paymentProvider?: string;
  paymentStatus?: string;
  shippingMethod?: 'standard' | 'express';
  trackingCarrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  shippingAddress?: string;
  shippingCity?: string;
  shippingPostalCode?: string;
  shippingCountry?: string;
  currency?: string;
  subtotal?: number;
  discountAmount?: number;
  discountCode?: string;
  shippingFee?: number;
  taxAmount?: number;
  taxLabel?: string;
  total?: number;
  refundReference?: string;
  items?: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
    size: string;
    colorName: string;
    image?: string;
  }>;
}

export function renderWealvanoEmailHtml(params: {
  subject: string;
  previewText?: string;
  eyebrow?: string;
  statusPill?: string;
  accentTone?: 'neutral' | 'indigo' | 'emerald' | 'amber' | 'rose';
  blocks: EmailBlock[];
  orderSummary?: EmailOrderSummaryData;
  footerText: string;
  products?: Product[];
  socialLinks?: SocialLink[];
  baseUrl?: string;
  storeName?: string;
  supportEmail?: string;
}): string {
  const brandName = (params.storeName || 'WEALVANO').trim() || 'WEALVANO';
  const brandInitial = brandName.charAt(0).toUpperCase() || 'W';
  const supportEmail = (params.supportEmail || 'support@wealvano.com').trim();
  const baseUrl = params.baseUrl || 'https://wealvano.com';
  const resolveUrl = (url?: string) => {
    if (!url) return baseUrl;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const toneStyles: Record<
    NonNullable<typeof params.accentTone>,
    { strip: string; badgeBg: string; badgeText: string; badgeBorder: string }
  > = {
    neutral: { strip: '#171717', badgeBg: '#f4f4f5', badgeText: '#18181b', badgeBorder: '#e4e4e7' },
    indigo: { strip: '#4338ca', badgeBg: '#eef2ff', badgeText: '#3730a3', badgeBorder: '#c7d2fe' },
    emerald: { strip: '#047857', badgeBg: '#ecfdf5', badgeText: '#065f46', badgeBorder: '#a7f3d0' },
    amber: { strip: '#b45309', badgeBg: '#fffbeb', badgeText: '#92400e', badgeBorder: '#fde68a' },
    rose: { strip: '#be123c', badgeBg: '#fff1f2', badgeText: '#9f1239', badgeBorder: '#fecdd3' },
  };
  const tone = toneStyles[params.accentTone || 'neutral'];

  const renderedBlocks = params.blocks
    .map((block) => {
      if (block.type === 'hero' && block.imageUrl) {
        return `
          <tr>
            <td style="padding:0 0 26px 0;">
              <img src="${escapeHtml(resolveUrl(block.imageUrl))}" alt="${escapeHtml(block.heading || brandName)}" style="width:100%;max-height:380px;object-fit:cover;display:block;border:0;" />
              ${
                block.heading
                  ? `<h2 style="font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:30px;line-height:1.2;color:#111111;margin:26px 36px 10px 36px;letter-spacing:-0.01em;">${escapeHtml(block.heading)}</h2>`
                  : ''
              }
              ${
                block.content
                  ? `<p style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:15px;line-height:1.7;color:#52525b;margin:0 36px;">${escapeHtml(block.content)}</p>`
                  : ''
              }
            </td>
          </tr>`;
      }
      if (block.type === 'headline') {
        return `
          <tr>
            <td style="padding:10px 36px 6px 36px;">
              <h1 style="font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:32px;line-height:1.18;color:#111111;margin:0;letter-spacing:-0.01em;">${escapeHtml(block.heading || block.content || '')}</h1>
            </td>
          </tr>`;
      }
      if (block.type === 'text') {
        return `
          <tr>
            <td style="padding:10px 36px;">
              <p style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:14.5px;line-height:1.75;color:#3f3f46;margin:0;">${escapeHtml(block.content || '').replace(/\n/g, '<br/>')}</p>
            </td>
          </tr>`;
      }
      if (block.type === 'product_grid') {
        const picked = (block.productIds || [])
          .map((id) => params.products?.find((p) => p.id === id))
          .filter((p): p is Product => Boolean(p))
          .slice(0, 4);
        if (picked.length === 0) return '';
        const cardsHtml = picked
          .map(
            (p) => `
              <td style="width:50%;padding:8px;vertical-align:top;">
                <a href="${escapeHtml(resolveUrl(`/product/${p.slug}`))}" style="text-decoration:none;color:#111111;display:block;border:1px solid #eceae4;border-radius:10px;overflow:hidden;background:#faf9f6;">
                  <img src="${escapeHtml(resolveUrl(p.images[0] || ''))}" alt="${escapeHtml(p.name)}" style="width:100%;height:220px;object-fit:cover;display:block;background:#f4f4f5;" />
                  <div style="padding:12px 14px;">
                    <p style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:13px;font-weight:600;margin:0 0 4px 0;color:#111111;">${escapeHtml(p.name)}</p>
                    <p style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:12px;margin:0;color:#52525b;">${formatGBP(getEffectivePrice(p))}</p>
                  </div>
                </a>
              </td>`
          )
          .join('');
        return `
          <tr>
            <td style="padding:16px 28px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cardsHtml}</tr></table>
            </td>
          </tr>`;
      }
      if (block.type === 'cta') {
        return `
          <tr>
            <td style="padding:22px 36px 28px 36px;text-align:center;">
              <a href="${escapeHtml(resolveUrl(block.buttonUrl || '/shop'))}" style="display:inline-block;background:#111111;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:0.2em;text-transform:uppercase;text-decoration:none;padding:15px 34px;border-radius:8px;">${escapeHtml(block.buttonText || 'EXPLORE COLLECTION')}</a>
            </td>
          </tr>`;
      }
      if (block.type === 'divider') {
        return `
          <tr>
            <td style="padding:14px 36px;">
              <hr style="border:0;border-top:1px solid #eceae4;margin:0;" />
            </td>
          </tr>`;
      }
      return '';
    })
    .join('');

  const ord = params.orderSummary;
  const ordCur = ord?.currency || 'GBP';
  const orderHtml = ord
    ? (() => {
        const itemsRows = (ord.items || [])
          .map(
            (item) => `
              <tr>
                <td style="padding:12px 0;border-bottom:1px solid #eceae4;vertical-align:middle;">
                  <table cellpadding="0" cellspacing="0" border="0" width="100%">
                    <tr>
                      ${
                        item.image
                          ? `<td width="54" style="vertical-align:top;padding-right:12px;"><img src="${escapeHtml(resolveUrl(item.image))}" alt="${escapeHtml(item.name)}" width="54" height="68" style="display:block;width:54px;height:68px;object-fit:cover;border-radius:6px;background:#f4f4f5;" /></td>`
                          : ''
                      }
                      <td style="vertical-align:middle;">
                        <p style="margin:0 0 3px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:13px;font-weight:600;color:#111111;">${escapeHtml(item.name)}</p>
                        <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:12px;color:#71717a;">Size ${escapeHtml(item.size)} &middot; ${escapeHtml(item.colorName)} &middot; Qty ${item.quantity}</p>
                      </td>
                      <td align="right" style="vertical-align:middle;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:13px;font-weight:600;color:#111111;white-space:nowrap;">
                        ${escapeHtml(formatMoney(item.price * item.quantity, ordCur))}
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>`
          )
          .join('');

        const trackingBox =
          ord.trackingNumber || ord.trackingCarrier
            ? `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;">
                <tr>
                  <td style="padding:14px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;">
                    <p style="margin:0 0 4px 0;font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:#3730a3;font-weight:700;">Dispatch Tracking Details</p>
                    <p style="margin:0;font-size:13px;color:#1e1b4b;">
                      ${ord.trackingCarrier ? `<strong>Carrier:</strong> ${escapeHtml(ord.trackingCarrier)}` : ''}
                      ${ord.trackingCarrier && ord.trackingNumber ? ' &nbsp;&middot;&nbsp; ' : ''}
                      ${ord.trackingNumber ? `<strong>Tracking #:</strong> <span style="font-family:ui-monospace,monospace;">${escapeHtml(ord.trackingNumber)}</span>` : ''}
                    </p>
                  </td>
                </tr>
              </table>`
            : '';

        const totalsSection =
          typeof ord.total === 'number'
            ? `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:12.5px;color:#52525b;">
                ${
                  typeof ord.subtotal === 'number'
                    ? `<tr><td style="padding:4px 0;">Subtotal</td><td align="right" style="padding:4px 0;">${escapeHtml(formatMoney(ord.subtotal, ordCur))}</td></tr>`
                    : ''
                }
                ${
                  typeof ord.discountAmount === 'number' && ord.discountAmount > 0
                    ? `<tr><td style="padding:4px 0;color:#047857;">Discount${ord.discountCode ? ` (${escapeHtml(ord.discountCode)})` : ''}</td><td align="right" style="padding:4px 0;color:#047857;">-${escapeHtml(formatMoney(ord.discountAmount, ordCur))}</td></tr>`
                    : ''
                }
                ${
                  typeof ord.shippingFee === 'number'
                    ? `<tr><td style="padding:4px 0;">Shipping${ord.shippingMethod ? ` (${escapeHtml(ord.shippingMethod)})` : ''}</td><td align="right" style="padding:4px 0;">${ord.shippingFee === 0 ? 'Complimentary' : escapeHtml(formatMoney(ord.shippingFee, ordCur))}</td></tr>`
                    : ''
                }
                ${
                  typeof ord.taxAmount === 'number' && ord.taxAmount > 0
                    ? `<tr><td style="padding:4px 0;">${escapeHtml(ord.taxLabel || 'Tax')}</td><td align="right" style="padding:4px 0;">${escapeHtml(formatMoney(ord.taxAmount, ordCur))}</td></tr>`
                    : ''
                }
                <tr>
                  <td style="padding:10px 0 2px 0;border-top:1px solid #d4d4d8;font-size:14px;font-weight:700;color:#111111;">Total (${escapeHtml(ordCur)})</td>
                  <td align="right" style="padding:10px 0 2px 0;border-top:1px solid #d4d4d8;font-size:14px;font-weight:700;color:#111111;">${escapeHtml(formatMoney(ord.total, ordCur))}</td>
                </tr>
              </table>`
            : '';

        const addressLine = [ord.shippingAddress, ord.shippingCity, ord.shippingPostalCode, ord.shippingCountry]
          .filter(Boolean)
          .join(', ');

        return `
          <tr>
            <td style="padding:12px 36px 8px 36px;">
              <div style="background:#faf9f6;border:1px solid #e7e5df;border-radius:12px;padding:18px 20px;">
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:${itemsRows ? '10px' : '0'};">
                  <tr>
                    <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;">
                      <p style="margin:0;font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:#71717a;">Order Reference</p>
                      <p style="margin:3px 0 0 0;font-size:14px;font-weight:700;font-family:ui-monospace,monospace;color:#111111;">${escapeHtml(ord.orderNumber || 'WLV-ORDER')}</p>
                    </td>
                    <td align="right" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;vertical-align:top;">
                      ${
                        ord.paymentProvider
                          ? `<p style="margin:0;font-size:11px;color:#52525b;text-transform:capitalize;">${escapeHtml(ord.paymentProvider.replace('_', ' '))}${ord.paymentStatus ? ` &middot; ${escapeHtml(ord.paymentStatus.replace('_', ' '))}` : ''}</p>`
                          : ''
                      }
                      ${
                        ord.refundReference
                          ? `<p style="margin:3px 0 0 0;font-size:11px;font-family:ui-monospace,monospace;color:#047857;">Ref: ${escapeHtml(ord.refundReference)}</p>`
                          : ''
                      }
                    </td>
                  </tr>
                </table>
                ${itemsRows ? `<table width="100%" cellpadding="0" cellspacing="0" border="0">${itemsRows}</table>` : ''}
                ${totalsSection}
                ${
                  addressLine
                    ? `<p style="margin:14px 0 0 0;padding-top:12px;border-top:1px solid #eceae4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:12px;color:#52525b;"><strong style="color:#18181b;">Delivery Destination:</strong> ${escapeHtml(addressLine)}</p>`
                    : ''
                }
                ${trackingBox}
              </div>
            </td>
          </tr>`;
      })()
    : '';

  const activeSocials = (params.socialLinks || []).filter((s) => s.enabled).slice(0, 6);
  const socialRowHtml =
    activeSocials.length > 0
      ? `<p style="margin:14px 0 0 0;">${activeSocials
          .map(
            (s) =>
              `<a href="${escapeHtml(s.url)}" style="color:#d4d4d8;text-decoration:none;margin:0 8px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;">${escapeHtml(s.label)}</a>`
          )
          .join('&middot;')}</p>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(params.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f2ee;color:#111111;-webkit-font-smoothing:antialiased;">
  ${
    params.previewText
      ? `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(params.previewText)}</div>`
      : ''
  }
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f2ee;padding:34px 14px;">
    <tr>
      <td align="center">
        <table width="620" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;width:100%;background:#ffffff;border:1px solid #e4e2dc;border-radius:14px;overflow:hidden;box-shadow:0 8px 28px rgba(17,17,17,0.06);">
          <tr>
            <td style="height:4px;background:${tone.strip};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:26px 36px 22px 36px;border-bottom:1px solid #eceae4;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="width:34px;height:34px;border:1px solid #171717;border-radius:6px;text-align:center;vertical-align:middle;font-family:Georgia,'Times New Roman',serif;font-size:17px;color:#111111;">
                          ${escapeHtml(brandInitial)}
                        </td>
                        <td style="padding-left:12px;">
                          <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;letter-spacing:0.24em;color:#111111;">${escapeHtml(brandName.toUpperCase())}</p>
                          ${
                            params.eyebrow
                              ? `<p style="margin:2px 0 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:#71717a;">${escapeHtml(params.eyebrow)}</p>`
                              : ''
                          }
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    ${
                      params.statusPill
                        ? `<span style="display:inline-block;padding:5px 11px;border-radius:999px;background:${tone.badgeBg};color:${tone.badgeText};border:1px solid ${tone.badgeBorder};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">${escapeHtml(params.statusPill)}</span>`
                        : ''
                    }
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${renderedBlocks}
          ${orderHtml}
          <tr>
            <td style="padding:30px 36px;background:#111111;color:#a1a1aa;text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:11.5px;line-height:1.75;">
              <p style="margin:0 0 6px 0;color:#ffffff;font-family:Georgia,'Times New Roman',serif;font-size:15px;letter-spacing:0.22em;text-transform:uppercase;">${escapeHtml(brandName)}</p>
              <p style="margin:0 0 12px 0;color:#a1a1aa;">${escapeHtml(params.footerText || `${brandName} — Contemporary Wardrobe for Women, Men, Girls & Boys.`)}</p>
              <p style="margin:0;">
                <a href="${escapeHtml(resolveUrl('/account'))}" style="color:#e4e4e7;text-decoration:underline;">My Account</a>
                &nbsp;&middot;&nbsp;
                <a href="${escapeHtml(resolveUrl('/shop'))}" style="color:#e4e4e7;text-decoration:underline;">Visit Store</a>
                &nbsp;&middot;&nbsp;
                <a href="mailto:${escapeHtml(supportEmail)}" style="color:#e4e4e7;text-decoration:underline;">Customer Care</a>
              </p>
              ${socialRowHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export type TransactionalEmailKind =
  | 'welcome'
  | 'order_confirmation'
  | 'payment_confirmation'
  | 'order_processing'
  | 'order_dispatched'
  | 'order_delivered'
  | 'order_cancelled'
  | 'return_requested'
  | 'refund_confirmation'
  | 'abandoned_basket';

export interface TransactionalEmailCatalogItem {
  kind: TransactionalEmailKind;
  name: string;
  trigger: string;
  audience: string;
  accentTone: 'neutral' | 'indigo' | 'emerald' | 'amber' | 'rose';
}

export const TRANSACTIONAL_EMAIL_CATALOG: TransactionalEmailCatalogItem[] = [
  {
    kind: 'welcome',
    name: 'Welcome to the Store',
    trigger: 'Sent automatically when a new shopper creates and verifies their account',
    audience: 'New Customers',
    accentTone: 'indigo',
  },
  {
    kind: 'order_confirmation',
    name: 'Order Confirmation & Receipt',
    trigger: 'Dispatched immediately upon checkout submission with itemized receipt',
    audience: 'Order Buyers',
    accentTone: 'emerald',
  },
  {
    kind: 'payment_confirmation',
    name: 'Payment Confirmed',
    trigger: 'Sent when admin or gateway verifies payment settlement',
    audience: 'Paid Orders',
    accentTone: 'emerald',
  },
  {
    kind: 'order_processing',
    name: 'Order Preparing / Ready for Dispatch',
    trigger: 'Triggered when order status changes to Processing or Ready for Dispatch',
    audience: 'Active Fulfillment',
    accentTone: 'indigo',
  },
  {
    kind: 'order_dispatched',
    name: 'Order Dispatched + Tracking',
    trigger: 'Triggered when order is marked Shipped with carrier & tracking details',
    audience: 'Shipped Orders',
    accentTone: 'indigo',
  },
  {
    kind: 'order_delivered',
    name: 'Order Delivered',
    trigger: 'Triggered when order delivery is confirmed',
    audience: 'Delivered Orders',
    accentTone: 'emerald',
  },
  {
    kind: 'order_cancelled',
    name: 'Order Cancelled',
    trigger: 'Sent if an order is cancelled by administration',
    audience: 'Cancelled Orders',
    accentTone: 'rose',
  },
  {
    kind: 'return_requested',
    name: 'Return Request Logged',
    trigger: 'Sent immediately when a shopper requests a return from their account',
    audience: 'Returns Desk',
    accentTone: 'amber',
  },
  {
    kind: 'refund_confirmation',
    name: 'Refund Processed Confirmation',
    trigger: 'Sent once refund execution is completed',
    audience: 'Refunded Customers',
    accentTone: 'emerald',
  },
  {
    kind: 'abandoned_basket',
    name: 'Abandoned Basket Reminder',
    trigger: 'Automated reminder for signed-in opted-in shoppers with saved items',
    audience: 'Opted-In Basket Savers',
    accentTone: 'amber',
  },
];

export function buildTransactionalEmailPayload(params: {
  kind: TransactionalEmailKind;
  customerName: string;
  order?: Partial<OrderRecord>;
  extraNote?: string;
  baseUrl?: string;
  storeName?: string;
  supportEmail?: string;
  taxLabel?: string;
  socialLinks?: SocialLink[];
}): { subject: string; html: string } {
  const { kind, customerName, order, extraNote, baseUrl, storeName, supportEmail, taxLabel, socialLinks } =
    params;
  const brand = (storeName || 'WEALVANO').trim() || 'WEALVANO';
  const ordNo = order?.orderNumber || 'WLV-104289';
  const ordCur = order?.currency || 'GBP';
  const totalStr = typeof order?.total === 'number' ? formatMoney(order.total, ordCur) : '';
  const taxNote =
    typeof order?.taxAmount === 'number' && order.taxAmount > 0
      ? ` Includes ${taxLabel || 'Tax'} (${formatMoney(order.taxAmount, ordCur)}).`
      : '';

  const configs: Record<
    TransactionalEmailKind,
    {
      subject: string;
      eyebrow: string;
      statusPill: string;
      accentTone: 'neutral' | 'indigo' | 'emerald' | 'amber' | 'rose';
      heading: string;
      body: string;
      ctaText: string;
      ctaUrl: string;
      includeOrderSummary: boolean;
    }
  > = {
    welcome: {
      subject: `Welcome to ${brand}`,
      eyebrow: 'Client Account',
      statusPill: 'Welcome',
      accentTone: 'indigo',
      heading: `Welcome, ${customerName}`,
      body: `Thank you for creating your ${brand} account. You can now save favourite garments, enjoy faster multi-currency checkout, and track orders directly from your profile.`,
      ctaText: 'EXPLORE COLLECTION',
      ctaUrl: '/shop',
      includeOrderSummary: false,
    },
    order_confirmation: {
      subject: `Order ${ordNo} Recorded — ${brand}`,
      eyebrow: 'Order Confirmation',
      statusPill: 'Order Received',
      accentTone: 'emerald',
      heading: `Thank you for your order, ${customerName}`,
      body: `We have received your order ${ordNo}${totalStr ? ` for ${totalStr}` : ''}.${taxNote} Your full itemized summary is below.`,
      ctaText: 'VIEW ORDER HISTORY',
      ctaUrl: '/account',
      includeOrderSummary: true,
    },
    payment_confirmation: {
      subject: `Payment Confirmed for ${ordNo} — ${brand}`,
      eyebrow: 'Payment Verification',
      statusPill: 'Paid',
      accentTone: 'emerald',
      heading: `Payment Verified (${ordNo})`,
      body: `Your payment of ${totalStr || 'your order total'} has been verified. Your garments are now moving into studio preparation.`,
      ctaText: 'TRACK YOUR ORDER',
      ctaUrl: '/account',
      includeOrderSummary: true,
    },
    order_processing: {
      subject: `Order ${ordNo} Is Being Prepared — ${brand}`,
      eyebrow: 'Fulfillment Update',
      statusPill: 'Preparing',
      accentTone: 'indigo',
      heading: `Preparing Order ${ordNo}`,
      body: 'Our team is carefully pressing, inspecting, and packaging your selected pieces for dispatch.',
      ctaText: 'VIEW ORDER',
      ctaUrl: '/account',
      includeOrderSummary: true,
    },
    order_dispatched: {
      subject: `Order ${ordNo} Has Dispatched — ${brand}`,
      eyebrow: 'Shipping Notification',
      statusPill: 'Dispatched',
      accentTone: 'indigo',
      heading: `On Its Way (${ordNo})`,
      body: `Your ${brand} parcel has left our studio.${order?.trackingCarrier ? ` Carrier: ${order.trackingCarrier}.` : ''}${order?.trackingNumber ? ` Tracking number: ${order.trackingNumber}.` : ''}`,
      ctaText: order?.trackingUrl ? 'TRACK SHIPMENT' : 'VIEW ORDER',
      ctaUrl: order?.trackingUrl || '/account',
      includeOrderSummary: true,
    },
    order_delivered: {
      subject: `Order ${ordNo} Delivered — ${brand}`,
      eyebrow: 'Delivery Complete',
      statusPill: 'Delivered',
      accentTone: 'emerald',
      heading: `Delivered (${ordNo})`,
      body: `Your ${brand} parcel has been marked as delivered. We hope every piece feels effortless in your wardrobe.`,
      ctaText: 'SHOP NEW ARRIVALS',
      ctaUrl: '/shop?category=new',
      includeOrderSummary: true,
    },
    order_cancelled: {
      subject: `Order ${ordNo} Cancelled — ${brand}`,
      eyebrow: 'Order Notice',
      statusPill: 'Cancelled',
      accentTone: 'rose',
      heading: `Order ${ordNo} Cancelled`,
      body: `Your order ${ordNo} has been cancelled.${extraNote ? ` Note: ${extraNote}` : ''}`,
      ctaText: 'VISIT STORE',
      ctaUrl: '/shop',
      includeOrderSummary: true,
    },
    return_requested: {
      subject: `Return Request Received for ${ordNo} — ${brand}`,
      eyebrow: 'Returns Desk',
      statusPill: 'Return Logged',
      accentTone: 'amber',
      heading: 'Return Request Received',
      body: `We have logged your return request for order ${ordNo}.${extraNote ? ` ${extraNote}` : ' Our customer care team will review it shortly and confirm next steps.'}`,
      ctaText: 'VIEW ACCOUNT',
      ctaUrl: '/account',
      includeOrderSummary: true,
    },
    refund_confirmation: {
      subject: `Refund Processed for ${ordNo} — ${brand}`,
      eyebrow: 'Refund Receipt',
      statusPill: 'Refunded',
      accentTone: 'emerald',
      heading: `Refund Confirmed (${ordNo})`,
      body: `A refund${totalStr ? ` of ${totalStr}` : ''} has been processed to your original payment method${order?.refundReference ? ` (Ref: ${order.refundReference})` : ''}.`,
      ctaText: 'VIEW ACCOUNT',
      ctaUrl: '/account',
      includeOrderSummary: true,
    },
    abandoned_basket: {
      subject: `Your Selected Pieces Are Waiting — ${brand}`,
      eyebrow: 'Bag Reminder',
      statusPill: 'Reserved Selection',
      accentTone: 'amber',
      heading: 'Still Thinking About These?',
      body: `Hello ${customerName}, the pieces in your ${brand} bag are waiting for you. Return anytime to complete your order with local currency checkout.`,
      ctaText: 'RETURN TO BAG',
      ctaUrl: '/checkout',
      includeOrderSummary: Boolean(order?.items?.length),
    },
  };

  const cfg = configs[kind];
  const orderSummary: EmailOrderSummaryData | undefined =
    cfg.includeOrderSummary && order
      ? {
          orderNumber: ordNo,
          paymentProvider: order.paymentProvider,
          paymentStatus: order.paymentStatus,
          shippingMethod: order.shippingMethod,
          trackingCarrier: order.trackingCarrier,
          trackingNumber: order.trackingNumber,
          trackingUrl: order.trackingUrl,
          shippingAddress: order.shippingAddress,
          shippingCity: order.shippingCity,
          shippingPostalCode: order.shippingPostalCode,
          shippingCountry: order.shippingCountry,
          currency: ordCur,
          subtotal: order.subtotal,
          discountAmount: order.discountAmount,
          discountCode: order.discountCode,
          shippingFee: order.shippingFee,
          taxAmount: order.taxAmount,
          taxLabel,
          total: order.total,
          refundReference: order.refundReference,
          items: order.items,
        }
      : undefined;

  const html = renderWealvanoEmailHtml({
    subject: cfg.subject,
    previewText: cfg.body,
    eyebrow: cfg.eyebrow,
    statusPill: cfg.statusPill,
    accentTone: cfg.accentTone,
    storeName: brand,
    supportEmail,
    socialLinks,
    orderSummary,
    blocks: [
      { id: 'h1', type: 'headline', heading: cfg.heading },
      { id: 't1', type: 'text', content: cfg.body },
      ...(extraNote && kind !== 'order_cancelled' && kind !== 'return_requested'
        ? [{ id: 't2', type: 'text' as const, content: extraNote }]
        : []),
      { id: 'c1', type: 'cta', buttonText: cfg.ctaText, buttonUrl: cfg.ctaUrl },
    ],
    footerText: `${brand} — Contemporary Wardrobe for Women, Men, Girls & Boys.`,
    baseUrl,
  });

  return { subject: cfg.subject, html };
}

export const DEFAULT_EMAIL_TEMPLATES: Array<Omit<EmailTemplate, 'updatedAt'>> = [
  {
    id: 'a-little-something-new',
    name: 'A Little Something New.',
    category: 'marketing',
    subject: 'A Little Something New. — WEALVANO Collection 01',
    previewText: 'Discover new arrivals across tailored monochrome essentials.',
    blocks: [
      {
        id: 'blk-1',
        type: 'hero',
        imageUrl: '/src/assets/images/wealvano_editorial_banner_1796976664753.jpg',
        heading: 'A Little Something New.',
        content: 'Quiet tailoring, clean monochrome proportions, and seasonal outerwear crafted for everyday expression.',
      },
      { id: 'blk-2', type: 'product_grid', productIds: ['wlv-w-001', 'wlv-m-001'] },
      { id: 'blk-3', type: 'cta', buttonText: 'EXPLORE NEW ARRIVALS', buttonUrl: '/shop?category=new' },
    ],
    footerText: 'You are receiving this editorial update because you opted in to WEALVANO news.',
  },
  {
    id: 'seasonal-collection-release',
    name: 'Collection Release Showcase',
    category: 'marketing',
    subject: 'Now Presenting: Collection 01 Form & Lineup',
    previewText: 'Women, Men, Girls, and Boys silhouettes available online.',
    blocks: [
      {
        id: 'blk-s1',
        type: 'hero',
        imageUrl: '/assets/aistudio/image_aa2537ad.jpeg',
        heading: 'Form & Lineup — Collection 01',
        content: 'Explore the complete family wardrobe in structured wool, crisp poplin, and fluid layers.',
      },
      { id: 'blk-s2', type: 'product_grid', productIds: ['wlv-w-002', 'wlv-g-001'] },
      { id: 'blk-s3', type: 'cta', buttonText: 'VIEW LOOKBOOK', buttonUrl: '/collections' },
    ],
    footerText: 'WEALVANO CLOTHING — International Contemporary Wardrobe.',
  },
  {
    id: 'abandoned-basket-editorial',
    name: 'Abandoned Basket Reminder',
    category: 'abandoned_cart',
    subject: 'Your WEALVANO Bag Is Waiting',
    previewText: 'Complete your selection before sizes sell through.',
    blocks: [
      { id: 'blk-a1', type: 'headline', heading: 'Still Thinking About These?' },
      {
        id: 'blk-a2',
        type: 'text',
        content: 'Your selected pieces remain saved in your bag. Complimentary standard shipping applies on qualifying orders.',
      },
      { id: 'blk-a3', type: 'cta', buttonText: 'COMPLETE ORDER', buttonUrl: '/checkout' },
    ],
    footerText: 'Manage marketing emails anytime in your WEALVANO account.',
  },
];
