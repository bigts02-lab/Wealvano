import type { EmailBlock, EmailTemplate, OrderRecord, Product } from '../types/store';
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

export function renderWealvanoEmailHtml(params: {
  subject: string;
  previewText?: string;
  blocks: EmailBlock[];
  footerText: string;
  products?: Product[];
  baseUrl?: string;
  storeName?: string;
}): string {
  const brandName = (params.storeName || 'WEALVANO').trim() || 'WEALVANO';
  const baseUrl = params.baseUrl || 'https://wealvano.com';
  const resolveUrl = (url?: string) => {
    if (!url) return baseUrl;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const renderedBlocks = params.blocks
    .map((block) => {
      if (block.type === 'hero' && block.imageUrl) {
        return `
          <tr>
            <td style="padding:0 0 24px 0;">
              <img src="${escapeHtml(resolveUrl(block.imageUrl))}" alt="${escapeHtml(block.heading || 'WEALVANO')}" style="width:100%;max-height:420px;object-fit:cover;display:block;border:0;" />
              ${
                block.heading
                  ? `<h2 style="font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:28px;line-height:1.2;color:#0a0a0a;margin:20px 32px 8px 32px;">${escapeHtml(block.heading)}</h2>`
                  : ''
              }
              ${
                block.content
                  ? `<p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#525252;margin:0 32px;">${escapeHtml(block.content)}</p>`
                  : ''
              }
            </td>
          </tr>`;
      }
      if (block.type === 'headline') {
        return `
          <tr>
            <td style="padding:12px 32px;">
              <h1 style="font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:32px;line-height:1.15;color:#0a0a0a;margin:0;">${escapeHtml(block.heading || block.content || '')}</h1>
            </td>
          </tr>`;
      }
      if (block.type === 'text') {
        return `
          <tr>
            <td style="padding:8px 32px;">
              <p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7;color:#3f3f46;margin:0;">${escapeHtml(block.content || '').replace(/\n/g, '<br/>')}</p>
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
                <a href="${escapeHtml(resolveUrl(`/product/${p.slug}`))}" style="text-decoration:none;color:#0a0a0a;display:block;">
                  <img src="${escapeHtml(resolveUrl(p.images[0] || ''))}" alt="${escapeHtml(p.name)}" style="width:100%;aspect-ratio:3/4;object-fit:cover;display:block;background:#f4f4f4;" />
                  <p style="font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:600;margin:10px 0 3px 0;color:#0a0a0a;">${escapeHtml(p.name)}</p>
                  <p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;margin:0;color:#525252;">${formatGBP(getEffectivePrice(p))}</p>
                </a>
              </td>`
          )
          .join('');
        return `
          <tr>
            <td style="padding:16px 24px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cardsHtml}</tr></table>
            </td>
          </tr>`;
      }
      if (block.type === 'cta') {
        return `
          <tr>
            <td style="padding:20px 32px;text-align:center;">
              <a href="${escapeHtml(resolveUrl(block.buttonUrl || '/shop'))}" style="display:inline-block;background:#0a0a0a;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;text-decoration:none;padding:14px 32px;">${escapeHtml(block.buttonText || 'EXPLORE COLLECTION')}</a>
            </td>
          </tr>`;
      }
      if (block.type === 'divider') {
        return `
          <tr>
            <td style="padding:16px 32px;">
              <hr style="border:0;border-top:1px solid #e5e5e5;margin:0;" />
            </td>
          </tr>`;
      }
      return '';
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(params.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f4;color:#0a0a0a;">
  ${
    params.previewText
      ? `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(params.previewText)}</div>`
      : ''
  }
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f5f4;padding:32px 12px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e5e5e5;">
          <tr>
            <td style="padding:28px 32px;text-align:center;border-bottom:1px solid #e5e5e5;">
              <span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:0.28em;color:#0a0a0a;">${escapeHtml(brandName.toUpperCase())}</span>
            </td>
          </tr>
          ${renderedBlocks}
          <tr>
            <td style="padding:28px 32px;background:#0a0a0a;color:#a3a3a3;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.7;">
              <p style="margin:0 0 8px 0;color:#ffffff;letter-spacing:0.18em;text-transform:uppercase;">${escapeHtml(brandName)}</p>
              <p style="margin:0 0 10px 0;">${escapeHtml(params.footerText || 'Style for Every Expression. Women · Men · Girls · Boys')}</p>
              <p style="margin:0;"><a href="${escapeHtml(resolveUrl('/account'))}" style="color:#d4d4d4;text-decoration:underline;">Manage Preferences</a> · <a href="${escapeHtml(resolveUrl('/shop'))}" style="color:#d4d4d4;text-decoration:underline;">Visit Store</a></p>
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

export function buildTransactionalEmailPayload(params: {
  kind: TransactionalEmailKind;
  customerName: string;
  order?: Partial<OrderRecord>;
  extraNote?: string;
  baseUrl?: string;
  storeName?: string;
  taxLabel?: string;
}): { subject: string; html: string } {
  const { kind, customerName, order, extraNote, baseUrl, storeName, taxLabel } = params;
  const brand = (storeName || 'WEALVANO').trim() || 'WEALVANO';
  const ordNo = order?.orderNumber || 'WLV-ORDER';
  const ordCur = order?.currency || 'GBP';
  const totalStr =
    typeof order?.total === 'number' ? formatMoney(order.total, ordCur) : '';
  const taxNote =
    typeof order?.taxAmount === 'number' && order.taxAmount > 0
      ? ` Includes ${taxLabel || 'Tax'}: ${formatMoney(order.taxAmount, ordCur)}.`
      : '';

  const configs: Record<
    TransactionalEmailKind,
    { subject: string; heading: string; body: string; ctaText: string; ctaUrl: string }
  > = {
    welcome: {
      subject: `Welcome to ${brand}`,
      heading: `Welcome, ${customerName}`,
      body: `Thank you for creating your ${brand} account. Discover clothing across Women, Men, Girls, and Boys collections.`,
      ctaText: 'EXPLORE COLLECTION',
      ctaUrl: '/shop',
    },
    order_confirmation: {
      subject: `Order ${ordNo} Recorded — ${brand}`,
      heading: `Thank you for your order, ${customerName}`,
      body: `We have recorded your order ${ordNo}${totalStr ? ` (${totalStr})` : ''}.${taxNote} Payment status: ${(order?.paymentStatus || 'awaiting_payment').replace('_', ' ')}.`,
      ctaText: 'VIEW ORDER HISTORY',
      ctaUrl: '/account',
    },
    payment_confirmation: {
      subject: `Payment Confirmed for ${ordNo} — ${brand}`,
      heading: `Payment Received (${ordNo})`,
      body: `Your payment of ${totalStr || 'your order total'} has been verified. Your garments are now moving into preparation.`,
      ctaText: 'TRACK YOUR ORDER',
      ctaUrl: '/account',
    },
    order_processing: {
      subject: `Order ${ordNo} Is Being Prepared — ${brand}`,
      heading: `Preparing Order ${ordNo}`,
      body: 'Our studio team is inspecting and packaging your selected pieces for dispatch.',
      ctaText: 'VIEW ORDER',
      ctaUrl: '/account',
    },
    order_dispatched: {
      subject: `Order ${ordNo} Has Dispatched — ${brand}`,
      heading: `On Its Way (${ordNo})`,
      body: `Your ${brand} parcel has left our studio.${order?.trackingCarrier ? ` Carrier: ${order.trackingCarrier}.` : ''}${order?.trackingNumber ? ` Tracking number: ${order.trackingNumber}.` : ''}`,
      ctaText: order?.trackingUrl ? 'TRACK SHIPMENT' : 'VIEW ORDER',
      ctaUrl: order?.trackingUrl || '/account',
    },
    order_delivered: {
      subject: `Order ${ordNo} Delivered — ${brand}`,
      heading: `Delivered (${ordNo})`,
      body: `Your ${brand} order has been marked as delivered. We hope every piece becomes part of your wardrobe.`,
      ctaText: 'SHOP NEW ARRIVALS',
      ctaUrl: '/shop?category=new',
    },
    order_cancelled: {
      subject: `Order ${ordNo} Cancelled — ${brand}`,
      heading: `Order ${ordNo} Cancelled`,
      body: `Your order ${ordNo} has been cancelled.${extraNote ? ` Note: ${extraNote}` : ''}`,
      ctaText: 'VISIT STORE',
      ctaUrl: '/shop',
    },
    return_requested: {
      subject: `Return Request Received for ${ordNo} — ${brand}`,
      heading: 'Return Request Logged',
      body: `We have received your return request for order ${ordNo}.${extraNote ? ` ${extraNote}` : ' Our team will review it shortly.'}`,
      ctaText: 'VIEW ACCOUNT',
      ctaUrl: '/account',
    },
    refund_confirmation: {
      subject: `Refund Processed for ${ordNo} — ${brand}`,
      heading: `Refund Confirmed (${ordNo})`,
      body: `A refund${totalStr ? ` of ${totalStr}` : ''} has been processed${order?.refundReference ? ` (Ref: ${order.refundReference})` : ''}.`,
      ctaText: 'VIEW ACCOUNT',
      ctaUrl: '/account',
    },
    abandoned_basket: {
      subject: `Your Selected Pieces Are Waiting — ${brand}`,
      heading: 'A Little Something Left Behind',
      body: `Hello ${customerName}, your selected ${brand} pieces are still reserved in your shopping bag. Return whenever you are ready.`,
      ctaText: 'RETURN TO BAG',
      ctaUrl: '/checkout',
    },
  };

  const cfg = configs[kind];
  const html = renderWealvanoEmailHtml({
    subject: cfg.subject,
    previewText: cfg.body,
    storeName: brand,
    blocks: [
      { id: 'h1', type: 'headline', heading: cfg.heading },
      { id: 't1', type: 'text', content: cfg.body },
      ...(extraNote && kind !== 'order_cancelled' && kind !== 'return_requested'
        ? [{ id: 't2', type: 'text' as const, content: extraNote }]
        : []),
      { id: 'c1', type: 'cta', buttonText: cfg.ctaText, buttonUrl: cfg.ctaUrl },
    ],
    footerText: `${brand} — Contemporary Apparel for Women, Men, Girls & Boys.`,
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
