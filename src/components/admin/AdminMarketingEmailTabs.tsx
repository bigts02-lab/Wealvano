import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  Mail,
  Monitor,
  Pencil,
  Plus,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db } from '../../firebase';
import { DEFAULT_SITE_SETTINGS } from '../../data/catalogSeed';
import type {
  AbandonedCartRecord,
  CustomerPrivateRecord,
  CustomerRecord,
  CustomerSegment,
  DiscountCode,
  DiscountScope,
  EmailBlock,
  EmailBlockType,
  EmailCampaign,
  EmailProviderPublicStatus,
  EmailTemplate,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  SiteSettings,
} from '../../types/store';
import { matchSegmentRecipients } from '../../utils/analytics';
import {
  buildFirestoreSiteSettingsPayload,
  formatGBP,
  getEffectivePrice,
} from '../../utils/commerce';
import { exportCampaignsReport, exportDiscountsReport } from '../../utils/csvExport';
import {
  buildTransactionalEmailPayload,
  DEFAULT_EMAIL_TEMPLATES,
  renderWealvanoEmailHtml,
  TRANSACTIONAL_EMAIL_CATALOG,
  type TransactionalEmailKind,
} from '../../utils/emailTemplates';
import { type AdminTabId, logAdminAction } from './AdminShared';

export function AdminMarketingEmailTabs({
  section,
  user,
  products,
  customers,
  privateProfiles,
  orders,
  subscribers,
  templates,
  campaigns,
  segments,
  abandonedCarts,
  discounts,
  siteSettings,
  emailConfig,
  onReloadAdmin,
  onRefreshCatalog,
  onNavigateTab,
  showToast,
}: {
  section: 'email_campaigns' | 'email_templates' | 'abandoned_carts' | 'segments' | 'discounts';
  user: User;
  products: Product[];
  customers: CustomerRecord[];
  privateProfiles: Record<string, CustomerPrivateRecord>;
  orders: OrderRecord[];
  subscribers: NewsletterSubscriber[];
  templates: EmailTemplate[];
  campaigns: EmailCampaign[];
  segments: CustomerSegment[];
  abandonedCarts: AbandonedCartRecord[];
  discounts: DiscountCode[];
  siteSettings: SiteSettings;
  emailConfig: EmailProviderPublicStatus | null;
  onReloadAdmin: () => Promise<void>;
  onRefreshCatalog: () => Promise<void>;
  onNavigateTab?: (tab: AdminTabId) => void;
  showToast: (msg: string) => void;
}) {
  const actorEmail = user.email || 'admin@wealvano.com';
  const brandName = (siteSettings.storeName || 'WEALVANO').trim() || 'WEALVANO';
  const supportEmail = (siteSettings.storeSupportEmail || 'support@wealvano.com').trim();
  const socialLinks = siteSettings.socialLinks;
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://wealvano.com';

  // Campaign Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [testRecipient, setTestRecipient] = useState(actorEmail);
  const [sendingCampaign, setSendingCampaign] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const [campaignDraft, setCampaignDraft] = useState<{
    id: string | null;
    title: string;
    subject: string;
    previewText: string;
    segmentRule: CustomerSegment['rule'];
    segmentName: string;
    blocks: EmailBlock[];
    footerText: string;
    scheduledFor: string;
  }>({
    id: null,
    title: 'A Little Something New.',
    subject: 'A Little Something New. — WEALVANO Collection 01',
    previewText: 'Discover new monochrome arrivals across tailoring and outerwear.',
    segmentRule: 'all_subscribed',
    segmentName: 'All Subscribed Contacts',
    blocks: DEFAULT_EMAIL_TEMPLATES[0].blocks,
    footerText: DEFAULT_EMAIL_TEMPLATES[0].footerText,
    scheduledFor: '',
  });

  // Template / Segment / Discount drafts
  const [segForm, setSegForm] = useState({
    name: '',
    description: '',
    rule: 'recent_30d_buyers' as CustomerSegment['rule'],
  });

  const [abandonedDelays, setAbandonedDelays] = useState({
    enabled: siteSettings.abandonedCartEnabled !== false,
    d1: String(siteSettings.abandonedCartDelay1Hours ?? 1),
    d2: String(siteSettings.abandonedCartDelay2Hours ?? 24),
    d3: String(siteSettings.abandonedCartDelay3Hours ?? 48),
  });

  const [discountForm, setDiscountForm] = useState({
    code: '',
    type: 'percentage' as 'percentage' | 'fixed',
    value: '10',
    minOrderAmount: '100',
    scope: 'all' as DiscountScope,
    targetValue: '',
    startsAt: '',
    endsAt: '',
  });

  // Email template gallery & inspection state
  const [tplGalleryTab, setTplGalleryTab] = useState<'customer_emails' | 'marketing_templates'>(
    'customer_emails'
  );
  const [selectedTransactionalKind, setSelectedTransactionalKind] =
    useState<TransactionalEmailKind>('order_confirmation');
  const [selectedMarketingId, setSelectedMarketingId] = useState<string>('a-little-something-new');
  const [tplSearch, setTplSearch] = useState('');
  const [tplPreviewDevice, setTplPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [tplTestTo, setTplTestTo] = useState(actorEmail);
  const [sendingTplTest, setSendingTplTest] = useState(false);
  const [tplEditorOpen, setTplEditorOpen] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [tplForm, setTplForm] = useState({
    id: '' as string,
    name: '',
    category: 'marketing' as EmailTemplate['category'],
    subject: '',
    previewText: '',
    heading: '',
    body: '',
    ctaText: 'EXPLORE COLLECTION',
    ctaUrl: '/shop',
    footerText: `${brandName} — Contemporary Wardrobe for Women, Men, Girls & Boys.`,
  });

  const mergedTemplates = useMemo(() => {
    const byId = new Map<string, Omit<EmailTemplate, 'updatedAt'>>();
    DEFAULT_EMAIL_TEMPLATES.forEach((t) => byId.set(t.id, t));
    templates.forEach((t) => byId.set(t.id, t));
    return Array.from(byId.values());
  }, [templates]);

  const sampleOrder = useMemo<Partial<OrderRecord>>(() => {
    if (orders[0]) return orders[0];
    const picked = [products[0], products[1] || products[0]].filter(Boolean);
    const items = picked.map((p, idx) => ({
      productId: p.id,
      name: p.name,
      price: getEffectivePrice(p),
      quantity: 1,
      size: p.sizes[1] || p.sizes[0] || 'M',
      colorName: p.colorNames[0] || 'Black',
      image: p.images[0] || '',
      sku: p.sku || `WLV-00${idx + 1}`,
    }));
    const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0) || 295;
    const taxRate = siteSettings.taxRatePercent ?? 7.5;
    const taxAmount = Number(((subtotal * taxRate) / 100).toFixed(2));
    const shippingFee = siteSettings.expressShippingRate || 18;
    return {
      orderNumber: 'WLV-842910',
      customerName: 'Amara Okafor',
      customerEmail: 'customer@example.com',
      shippingAddress: '14 Savile Row, Mayfair',
      shippingCity: 'London',
      shippingPostalCode: 'W1S 3JN',
      shippingCountry: 'United Kingdom',
      shippingMethod: 'express',
      trackingCarrier: 'DHL Express',
      trackingNumber: 'DHL-948271042GB',
      paymentProvider: 'stripe',
      paymentStatus: 'paid',
      currency: 'GBP',
      subtotal,
      discountAmount: 0,
      shippingFee,
      taxAmount,
      total: Number((subtotal + shippingFee + taxAmount).toFixed(2)),
      refundReference: 'RE-2026-88412',
      items,
    };
  }, [orders, products, siteSettings.expressShippingRate, siteSettings.taxRatePercent]);

  const previewHtml = useMemo(
    () =>
      renderWealvanoEmailHtml({
        subject: campaignDraft.subject,
        previewText: campaignDraft.previewText,
        eyebrow: 'Editorial Dispatch',
        blocks: campaignDraft.blocks,
        footerText: campaignDraft.footerText,
        products,
        storeName: brandName,
        supportEmail,
        socialLinks,
        baseUrl,
      }),
    [baseUrl, brandName, campaignDraft, products, socialLinks, supportEmail]
  );

  const matchedRecipients = useMemo(
    () =>
      matchSegmentRecipients({
        rule: campaignDraft.segmentRule,
        customers,
        privateProfiles,
        orders,
        subscribers,
        products,
      }),
    [campaignDraft.segmentRule, customers, privateProfiles, orders, subscribers, products]
  );

  const addBlock = (type: EmailBlockType) => {
    const id = `blk-${Date.now().toString(36)}`;
    const newBlock: EmailBlock =
      type === 'hero'
        ? {
            id,
            type,
            imageUrl: '/src/assets/images/wealvano_editorial_banner_1796976664753.jpg',
            heading: 'New Editorial Release',
            content: 'Clean silhouettes crafted for contemporary living.',
          }
        : type === 'headline'
        ? { id, type, heading: 'Monochrome Tailoring' }
        : type === 'text'
        ? { id, type, content: 'Discover the newest seasonal pieces from WEALVANO.' }
        : type === 'product_grid'
        ? { id, type, productIds: products.slice(0, 2).map((p) => p.id) }
        : type === 'cta'
        ? { id, type, buttonText: 'EXPLORE COLLECTION', buttonUrl: '/shop' }
        : { id, type };

    setCampaignDraft((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    setCampaignDraft((prev) => {
      const next = [...prev.blocks];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, blocks: next };
    });
  };

  const handleSaveCampaignDraft = async (statusOverride?: 'draft' | 'scheduled') => {
    if (!campaignDraft.title.trim() || !campaignDraft.subject.trim()) {
      showToast('Campaign title and subject are required');
      return;
    }
    const status = statusOverride || (campaignDraft.scheduledFor ? 'scheduled' : 'draft');
    const id = campaignDraft.id || `cmp-${Date.now().toString(36)}`;
    try {
      await setDoc(doc(db, 'emailCampaigns', id), {
        title: campaignDraft.title.trim(),
        subject: campaignDraft.subject.trim(),
        previewText: campaignDraft.previewText.trim(),
        segmentId: campaignDraft.segmentRule,
        segmentName: campaignDraft.segmentName,
        blocks: campaignDraft.blocks,
        footerText: campaignDraft.footerText.trim(),
        status,
        scheduledFor: campaignDraft.scheduledFor,
        recipientCount: matchedRecipients.length,
        deliveredCount: 0,
        failedCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actorEmail,
        action: 'campaign.saved',
        entityType: 'emailCampaign',
        entityId: id,
        summary: `Saved "${campaignDraft.title}" (${status})`,
      });
      await onReloadAdmin();
      showToast(`Campaign saved as ${status}`);
    } catch (err) {
      console.error('Save campaign error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to save campaign draft');
    }
  };

  const handleSendTestEmail = async () => {
    if (!testRecipient.includes('@')) {
      showToast('Enter a valid test recipient email address');
      return;
    }
    setSendingTest(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/emails/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          to: testRecipient.trim(),
          subject: `[TEST] ${campaignDraft.subject}`,
          html: previewHtml,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Test send failed — configure Mail Provider in Settings > Email Settings');
        return;
      }
      showToast(`Test email sent to ${testRecipient}`);
      await onReloadAdmin();
    } catch {
      showToast('Failed to reach server email endpoint');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendRealCampaign = async () => {
    if (matchedRecipients.length === 0) {
      showToast('No subscribed recipients match this segment yet');
      return;
    }
    setSendingCampaign(true);
    const id = campaignDraft.id || `cmp-${Date.now().toString(36)}`;
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/emails/campaign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipients: matchedRecipients.map((r) => r.email),
          subject: campaignDraft.subject,
          html: previewHtml,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        recipientCount?: number;
        deliveredCount?: number;
        failedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        showToast(data.error || 'Campaign dispatch failed');
        return;
      }

      await setDoc(doc(db, 'emailCampaigns', id), {
        title: campaignDraft.title.trim(),
        subject: campaignDraft.subject.trim(),
        previewText: campaignDraft.previewText.trim(),
        segmentId: campaignDraft.segmentRule,
        segmentName: campaignDraft.segmentName,
        blocks: campaignDraft.blocks,
        footerText: campaignDraft.footerText.trim(),
        status: (data.deliveredCount || 0) > 0 ? 'sent' : 'failed',
        sentAt: new Date().toISOString(),
        recipientCount: data.recipientCount || matchedRecipients.length,
        deliveredCount: data.deliveredCount || 0,
        failedCount: data.failedCount || 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actorEmail,
        action: 'campaign.sent',
        entityType: 'emailCampaign',
        entityId: id,
        summary: `Dispatched "${campaignDraft.title}" to ${data.deliveredCount}/${data.recipientCount} recipients`,
      });
      setComposerOpen(false);
      await onReloadAdmin();
      showToast(`Campaign sent: ${data.deliveredCount} delivered`);
    } catch {
      showToast('Campaign request failed');
    } finally {
      setSendingCampaign(false);
    }
  };

  // EMAIL CAMPAIGNS
  if (section === 'email_campaigns') {
    const sentCampaigns = campaigns.filter((c) => c.status === 'sent');
    const totalDelivered = sentCampaigns.reduce((s, c) => s + (c.deliveredCount || 0), 0);
    const providerReady = emailConfig?.connectionStatus === 'connected';

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Branded Email Campaigns</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Build visual WEALVANO editorial emails, preview desktop & mobile layouts, and dispatch via your configured server mail provider.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportCampaignsReport(campaigns)}
              className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.16em] uppercase"
            >
              <Plus className="w-4 h-4" />
              <span>{composerOpen ? 'Close Composer' : 'Compose Campaign'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Provider Status</p>
            <p className="font-editorial text-2xl mt-1">
              {providerReady ? 'Connected' : 'Awaiting Setup'}
            </p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Subscribers</p>
            <p className="font-editorial text-3xl mt-1">
              {subscribers.filter((s) => s.status === 'subscribed').length}
            </p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Campaigns Sent</p>
            <p className="font-editorial text-3xl mt-1">{sentCampaigns.length}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Emails Delivered</p>
            <p className="font-editorial text-3xl mt-1">{totalDelivered}</p>
          </div>
        </div>

        {composerOpen && (
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Visual Block Composer */}
              <div className="lg:col-span-6 space-y-4">
                <h3 className="font-editorial text-2xl">Visual Email Composer</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                      Internal Title
                    </label>
                    <input
                      type="text"
                      value={campaignDraft.title}
                      onChange={(e) => setCampaignDraft({ ...campaignDraft, title: e.target.value })}
                      className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                      Audience Segment ({matchedRecipients.length} opted-in)
                    </label>
                    <select
                      value={campaignDraft.segmentRule}
                      onChange={(e) => {
                        const rule = e.target.value as CustomerSegment['rule'];
                        setCampaignDraft({
                          ...campaignDraft,
                          segmentRule: rule,
                          segmentName: e.target.options[e.target.selectedIndex].text,
                        });
                      }}
                      className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                    >
                      <option value="all_subscribed">All Subscribed Contacts</option>
                      <option value="new_customers">New Customers (No Orders)</option>
                      <option value="returning_customers">Returning Customers (2+ Orders)</option>
                      <option value="recent_30d_buyers">Recent Buyers (30 Days)</option>
                      <option value="high_value_300">High Value (£300+)</option>
                      <option value="women_interest">Women Collection Buyers</option>
                      <option value="men_interest">Men Collection Buyers</option>
                      <option value="girls_interest">Girls Collection Buyers</option>
                      <option value="boys_interest">Boys Collection Buyers</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                    Email Subject Line
                  </label>
                  <input
                    type="text"
                    value={campaignDraft.subject}
                    onChange={(e) => setCampaignDraft({ ...campaignDraft, subject: e.target.value })}
                    className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {(['hero', 'headline', 'text', 'product_grid', 'cta', 'divider'] as EmailBlockType[]).map(
                    (bt) => (
                      <button
                        key={bt}
                        type="button"
                        onClick={() => addBlock(bt)}
                        className="px-2.5 py-1.5 border border-neutral-300 dark:border-neutral-700 text-[11px] uppercase tracking-[0.1em] hover:border-neutral-950 dark:hover:border-white"
                      >
                        + {bt.replace('_', ' ')}
                      </button>
                    )
                  )}
                </div>

                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {campaignDraft.blocks.map((blk, idx) => (
                    <div
                      key={blk.id}
                      className="border border-neutral-200 dark:border-neutral-800 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                        <span>
                          {idx + 1}. {blk.type.replace('_', ' ')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => moveBlock(idx, -1)} aria-label="Move block up">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => moveBlock(idx, 1)} aria-label="Move block down">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remove email block"
                            onClick={() =>
                              setCampaignDraft({
                                ...campaignDraft,
                                blocks: campaignDraft.blocks.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-red-600 dark:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {blk.type === 'hero' && (
                        <>
                          <input
                            type="text"
                            placeholder="Hero image URL"
                            value={blk.imageUrl || ''}
                            onChange={(e) => {
                              const next = [...campaignDraft.blocks];
                              next[idx] = { ...blk, imageUrl: e.target.value };
                              setCampaignDraft({ ...campaignDraft, blocks: next });
                            }}
                            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs font-mono"
                          />
                          <input
                            type="text"
                            placeholder="Hero heading"
                            value={blk.heading || ''}
                            onChange={(e) => {
                              const next = [...campaignDraft.blocks];
                              next[idx] = { ...blk, heading: e.target.value };
                              setCampaignDraft({ ...campaignDraft, blocks: next });
                            }}
                            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs"
                          />
                          <textarea
                            rows={2}
                            placeholder="Hero text"
                            value={blk.content || ''}
                            onChange={(e) => {
                              const next = [...campaignDraft.blocks];
                              next[idx] = { ...blk, content: e.target.value };
                              setCampaignDraft({ ...campaignDraft, blocks: next });
                            }}
                            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs"
                          />
                        </>
                      )}

                      {blk.type === 'headline' && (
                        <input
                          type="text"
                          value={blk.heading || ''}
                          onChange={(e) => {
                            const next = [...campaignDraft.blocks];
                            next[idx] = { ...blk, heading: e.target.value };
                            setCampaignDraft({ ...campaignDraft, blocks: next });
                          }}
                          className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs"
                        />
                      )}

                      {blk.type === 'text' && (
                        <textarea
                          rows={2}
                          value={blk.content || ''}
                          onChange={(e) => {
                            const next = [...campaignDraft.blocks];
                            next[idx] = { ...blk, content: e.target.value };
                            setCampaignDraft({ ...campaignDraft, blocks: next });
                          }}
                          className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs"
                        />
                      )}

                      {blk.type === 'cta' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Button Label"
                            value={blk.buttonText || ''}
                            onChange={(e) => {
                              const next = [...campaignDraft.blocks];
                              next[idx] = { ...blk, buttonText: e.target.value };
                              setCampaignDraft({ ...campaignDraft, blocks: next });
                            }}
                            className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Destination URL (/shop)"
                            value={blk.buttonUrl || ''}
                            onChange={(e) => {
                              const next = [...campaignDraft.blocks];
                              next[idx] = { ...blk, buttonUrl: e.target.value };
                              setCampaignDraft({ ...campaignDraft, blocks: next });
                            }}
                            className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                      )}

                      {blk.type === 'product_grid' && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-neutral-500">Pick up to 4 products:</p>
                          <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto text-[11px]">
                            {products.slice(0, 14).map((p) => {
                              const selected = (blk.productIds || []).includes(p.id);
                              return (
                                <label key={p.id} className="inline-flex items-center gap-1.5 truncate">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={(e) => {
                                      const cur = blk.productIds || [];
                                      const updatedIds = e.target.checked
                                        ? [...cur, p.id].slice(0, 4)
                                        : cur.filter((id) => id !== p.id);
                                      const next = [...campaignDraft.blocks];
                                      next[idx] = { ...blk, productIds: updatedIds };
                                      setCampaignDraft({ ...campaignDraft, blocks: next });
                                    }}
                                  />
                                  <span className="truncate">{p.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <input
                    type="email"
                    aria-label="Test email recipient"
                    value={testRecipient}
                    onChange={(e) => setTestRecipient(e.target.value)}
                    placeholder="test@email.com"
                    className="flex-1 min-w-[180px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={sendingTest}
                    onClick={() => void handleSendTestEmail()}
                    className="px-4 py-2 border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-[0.12em]"
                  >
                    {sendingTest ? 'Sending...' : 'Send Test'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => void handleSaveCampaignDraft('draft')}
                    className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-[0.14em]"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={sendingCampaign}
                    onClick={() => void handleSendRealCampaign()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-[0.16em]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {sendingCampaign
                        ? 'Dispatching...'
                        : `Send to ${matchedRecipients.length} Recipients`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Right: Live Sandboxed HTML Preview */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-[0.14em] text-neutral-500">
                    Live Responsive Email Preview
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('desktop')}
                      aria-label="Desktop email preview"
                      className={`p-1.5 border ${
                        previewDevice === 'desktop'
                          ? 'border-neutral-950 dark:border-white'
                          : 'border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      <Monitor className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('mobile')}
                      aria-label="Mobile email preview"
                      className={`p-1.5 border ${
                        previewDevice === 'mobile'
                          ? 'border-neutral-950 dark:border-white'
                          : 'border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      <Smartphone className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950 p-3 flex justify-center">
                  <iframe
                    title="WEALVANO Email Preview"
                    sandbox=""
                    srcDoc={previewHtml}
                    className={`bg-white border border-neutral-200 transition-all h-[520px] ${
                      previewDevice === 'mobile' ? 'w-[375px]' : 'w-full'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
          {campaigns.length === 0 ? (
            <p className="p-6 text-sm text-neutral-500">
              No email campaigns saved yet. Click Compose Campaign or load a template from Email Templates.
            </p>
          ) : (
            campaigns.map((c) => (
              <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-medium">{c.title}</p>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {c.subject} · Segment: {c.segmentName} · {c.status.toUpperCase()}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs tabular-nums">
                  <span>
                    {c.deliveredCount}/{c.recipientCount} delivered
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCampaignDraft({
                        id: c.id,
                        title: c.title,
                        subject: c.subject,
                        previewText: c.previewText || '',
                        segmentRule: (c.segmentId as CustomerSegment['rule']) || 'all_subscribed',
                        segmentName: c.segmentName,
                        blocks: c.blocks,
                        footerText: c.footerText,
                        scheduledFor: c.scheduledFor || '',
                      });
                      setComposerOpen(true);
                    }}
                    className="underline underline-offset-4 uppercase tracking-[0.12em]"
                  >
                    Open
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // EMAIL TEMPLATES & LIVE CUSTOMER NOTIFICATIONS PREVIEW
  if (section === 'email_templates') {
    const queryLower = tplSearch.trim().toLowerCase();
    const filteredCustomerEmails = TRANSACTIONAL_EMAIL_CATALOG.filter(
      (item) =>
        !queryLower ||
        `${item.name} ${item.trigger} ${item.audience} ${item.kind}`.toLowerCase().includes(queryLower)
    );
    const filteredMarketingTemplates = mergedTemplates.filter(
      (tpl) =>
        !queryLower ||
        `${tpl.name} ${tpl.subject} ${tpl.category}`.toLowerCase().includes(queryLower)
    );

    const activeCustomerSpec =
      TRANSACTIONAL_EMAIL_CATALOG.find((c) => c.kind === selectedTransactionalKind) ||
      TRANSACTIONAL_EMAIL_CATALOG[0];

    const activeCustomerRendered = buildTransactionalEmailPayload({
      kind: activeCustomerSpec.kind,
      customerName: sampleOrder.customerName || 'Amara Okafor',
      order: sampleOrder,
      storeName: brandName,
      supportEmail,
      taxLabel: siteSettings.taxLabel,
      socialLinks,
      baseUrl,
    });

    const activeMarketingTpl =
      mergedTemplates.find((t) => t.id === selectedMarketingId) || mergedTemplates[0];

    const activeMarketingHtml = activeMarketingTpl
      ? renderWealvanoEmailHtml({
          subject: activeMarketingTpl.subject,
          previewText: activeMarketingTpl.previewText,
          eyebrow: activeMarketingTpl.category.replace('_', ' '),
          statusPill: activeMarketingTpl.category === 'abandoned_cart' ? 'Bag Reminder' : 'Editorial',
          accentTone: activeMarketingTpl.category === 'abandoned_cart' ? 'amber' : 'neutral',
          blocks: activeMarketingTpl.blocks,
          footerText: activeMarketingTpl.footerText,
          products,
          storeName: brandName,
          supportEmail,
          socialLinks,
          baseUrl,
        })
      : '';

    const currentPreviewSubject =
      tplGalleryTab === 'customer_emails'
        ? activeCustomerRendered.subject
        : activeMarketingTpl?.subject || '';
    const currentPreviewHtml =
      tplGalleryTab === 'customer_emails' ? activeCustomerRendered.html : activeMarketingHtml;
    const isCustomMarketingTpl =
      activeMarketingTpl && !DEFAULT_EMAIL_TEMPLATES.some((d) => d.id === activeMarketingTpl.id);

    const handleSendTemplateSample = async () => {
      if (!tplTestTo.includes('@')) {
        showToast('Enter a valid destination email address');
        return;
      }
      setSendingTplTest(true);
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/emails/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            to: tplTestTo.trim(),
            subject: `[PREVIEW] ${currentPreviewSubject}`,
            html: currentPreviewHtml,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          showToast(
            data.error || 'Preview rendered — configure Email Settings to dispatch live mail'
          );
          return;
        }
        showToast(`Sample email dispatched to ${tplTestTo}`);
      } catch {
        showToast('Unable to reach server mail endpoint');
      } finally {
        setSendingTplTest(false);
      }
    };

    const handleSaveCustomTemplate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!tplForm.name.trim() || !tplForm.subject.trim()) {
        showToast('Template name and subject are required');
        return;
      }
      setSavingTemplate(true);
      const id = tplForm.id || `tpl-${Date.now().toString(36)}`;
      try {
        const blocks: EmailBlock[] = [
          ...(tplForm.heading.trim()
            ? [{ id: 'blk-h', type: 'headline' as const, heading: tplForm.heading.trim() }]
            : []),
          ...(tplForm.body.trim()
            ? [{ id: 'blk-b', type: 'text' as const, content: tplForm.body.trim() }]
            : []),
          ...(tplForm.ctaText.trim()
            ? [
                {
                  id: 'blk-c',
                  type: 'cta' as const,
                  buttonText: tplForm.ctaText.trim(),
                  buttonUrl: tplForm.ctaUrl.trim() || '/shop',
                },
              ]
            : []),
        ];
        await setDoc(doc(db, 'emailTemplates', id), {
          name: tplForm.name.trim().slice(0, 80),
          category: tplForm.category,
          subject: tplForm.subject.trim().slice(0, 160),
          previewText: tplForm.previewText.trim().slice(0, 200),
          blocks: blocks.length > 0 ? blocks : DEFAULT_EMAIL_TEMPLATES[0].blocks,
          footerText:
            tplForm.footerText.trim() ||
            `${brandName} — Contemporary Wardrobe for Women, Men, Girls & Boys.`,
          updatedAt: serverTimestamp(),
        });
        await onReloadAdmin();
        setSelectedMarketingId(id);
        setTplGalleryTab('marketing_templates');
        setTplEditorOpen(false);
        showToast(`Saved template "${tplForm.name.trim()}"`);
      } catch (err) {
        console.error('Save email template error:', err);
        showToast(err instanceof Error ? err.message : 'Unable to save template');
      } finally {
        setSavingTemplate(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400 font-medium">
              Customer Communications &amp; Design Studio
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl mt-1">
              Customer Emails &amp; Template Gallery
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Inspect every automated transactional email customers receive (order receipts, tracking, refunds) and customize branded campaign templates with live desktop/mobile preview.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTplForm({
                id: '',
                name: 'New Season Capsule Release',
                category: 'marketing',
                subject: `Introducing Our Latest Capsule — ${brandName}`,
                previewText: 'New monochrome pieces tailored for everyday expression.',
                heading: 'Season Highlight',
                body: `Explore our latest collection curated for ${brandName}. Every piece is dispatched with insured local tracking.`,
                ctaText: 'SHOP NEW ARRIVALS',
                ctaUrl: '/shop?category=new',
                footerText: `${brandName} — Contemporary Wardrobe for Women, Men, Girls & Boys.`,
              });
              setTplEditorOpen((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium tracking-[0.14em] uppercase shadow-xs shadow-indigo-600/20"
          >
            <Plus className="w-4 h-4" />
            <span>{tplEditorOpen ? 'Close Template Form' : 'New Marketing Template'}</span>
          </button>
        </div>

        {tplEditorOpen && (
          <form
            onSubmit={handleSaveCustomTemplate}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800">
              <h3 className="font-editorial text-xl">
                {tplForm.id ? 'Edit Marketing Template' : 'Create Marketing Email Template'}
              </h3>
              <button
                type="button"
                onClick={() => setTplEditorOpen(false)}
                className="text-xs uppercase tracking-[0.12em] text-neutral-500 hover:text-neutral-950"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  required
                  value={tplForm.name}
                  onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Category
                </label>
                <select
                  value={tplForm.category}
                  onChange={(e) =>
                    setTplForm({ ...tplForm, category: e.target.value as EmailTemplate['category'] })
                  }
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
                >
                  <option value="marketing">Marketing</option>
                  <option value="abandoned_cart">Abandoned Basket</option>
                  <option value="transactional">Transactional Style</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Email Subject Line
                </label>
                <input
                  type="text"
                  required
                  value={tplForm.subject}
                  onChange={(e) => setTplForm({ ...tplForm, subject: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Headline Inside Email
                </label>
                <input
                  type="text"
                  value={tplForm.heading}
                  onChange={(e) => setTplForm({ ...tplForm, heading: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Inbox Preview Snippet
                </label>
                <input
                  type="text"
                  value={tplForm.previewText}
                  onChange={(e) => setTplForm({ ...tplForm, previewText: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Body Copy
              </label>
              <textarea
                rows={3}
                value={tplForm.body}
                onChange={(e) => setTplForm({ ...tplForm, body: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Button Label
                </label>
                <input
                  type="text"
                  value={tplForm.ctaText}
                  onChange={(e) => setTplForm({ ...tplForm, ctaText: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Button URL
                </label>
                <input
                  type="text"
                  value={tplForm.ctaUrl}
                  onChange={(e) => setTplForm({ ...tplForm, ctaUrl: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingTemplate}
                  className="w-full px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium tracking-[0.14em] uppercase disabled:opacity-50"
                >
                  {savingTemplate ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Sub-tab & Search bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTplGalleryTab('customer_emails')}
              className={`px-3.5 py-2 rounded-lg text-xs uppercase tracking-[0.12em] font-medium transition-colors ${
                tplGalleryTab === 'customer_emails'
                  ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/20'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              Customer Notifications ({TRANSACTIONAL_EMAIL_CATALOG.length})
            </button>
            <button
              type="button"
              onClick={() => setTplGalleryTab('marketing_templates')}
              className={`px-3.5 py-2 rounded-lg text-xs uppercase tracking-[0.12em] font-medium transition-colors ${
                tplGalleryTab === 'marketing_templates'
                  ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/20'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              Marketing Templates ({mergedTemplates.length})
            </button>
          </div>
          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Filter email templates"
              placeholder="Search email templates..."
              value={tplSearch}
              onChange={(e) => setTplSearch(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {/* Two-column Gallery + Live Interactive Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Selectable Email Cards */}
          <div className="lg:col-span-5 space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
            {tplGalleryTab === 'customer_emails' ? (
              filteredCustomerEmails.map((spec) => {
                const selected = activeCustomerSpec.kind === spec.kind;
                return (
                  <button
                    key={spec.kind}
                    type="button"
                    onClick={() => setSelectedTransactionalKind(spec.kind)}
                    className={`w-full text-left rounded-xl border p-4 transition-all ${
                      selected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-indigo-500 dark:border-indigo-400 shadow-xs'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-sm text-neutral-950 dark:text-white">
                          {spec.name}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                          {spec.trigger}
                        </p>
                      </div>
                      <span className="text-[10px] uppercase tracking-[0.12em] font-mono text-neutral-500 shrink-0">
                        {spec.audience}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              filteredMarketingTemplates.map((tpl) => {
                const selected = activeMarketingTpl?.id === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border p-4 transition-all space-y-3 ${
                      selected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-indigo-500 dark:border-indigo-400 shadow-xs'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedMarketingId(tpl.id)}
                      className="w-full text-left"
                    >
                      <p className="text-[10px] uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400 font-semibold">
                        {tpl.category.replace('_', ' ')}
                      </p>
                      <h3 className="font-editorial text-xl mt-0.5 text-neutral-950 dark:text-white">
                        {tpl.name}
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
                        {tpl.subject}
                      </p>
                      {tpl.previewText && (
                        <p className="text-[11px] text-neutral-500 mt-1 line-clamp-2">
                          {tpl.previewText}
                        </p>
                      )}
                    </button>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-200/70 dark:border-neutral-800">
                      <button
                        type="button"
                        onClick={() => {
                          setCampaignDraft({
                            id: null,
                            title: tpl.name,
                            subject: tpl.subject,
                            previewText: tpl.previewText || '',
                            segmentRule: 'all_subscribed',
                            segmentName: 'All Subscribed Contacts',
                            blocks: tpl.blocks,
                            footerText: tpl.footerText,
                            scheduledFor: '',
                          });
                          setComposerOpen(true);
                          onNavigateTab?.('email_campaigns');
                          showToast(`Loaded "${tpl.name}" in Campaign Composer`);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-medium uppercase tracking-[0.12em] hover:bg-indigo-700"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Use in Composer</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const dupId = `${tpl.id}-${Date.now().toString(36)}`;
                            await setDoc(doc(db, 'emailTemplates', dupId), {
                              name: `${tpl.name} Copy`,
                              category: tpl.category,
                              subject: tpl.subject,
                              previewText: tpl.previewText || '',
                              blocks: tpl.blocks,
                              footerText: tpl.footerText,
                              updatedAt: serverTimestamp(),
                            });
                            await onReloadAdmin();
                            setSelectedMarketingId(dupId);
                            showToast('Template duplicated');
                          } catch (err) {
                            console.error('Duplicate template error:', err);
                            showToast('Unable to duplicate template');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] uppercase tracking-[0.12em] hover:border-indigo-500"
                      >
                        Duplicate
                      </button>
                      {!DEFAULT_EMAIL_TEMPLATES.some((d) => d.id === tpl.id) && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const firstHeading =
                                tpl.blocks.find((b) => b.heading)?.heading || '';
                              const firstBody =
                                tpl.blocks.find((b) => b.type === 'text')?.content || '';
                              const firstCta = tpl.blocks.find((b) => b.type === 'cta');
                              setTplForm({
                                id: tpl.id,
                                name: tpl.name,
                                category: tpl.category,
                                subject: tpl.subject,
                                previewText: tpl.previewText || '',
                                heading: firstHeading,
                                body: firstBody,
                                ctaText: firstCta?.buttonText || 'EXPLORE COLLECTION',
                                ctaUrl: firstCta?.buttonUrl || '/shop',
                                footerText: tpl.footerText,
                              });
                              setTplEditorOpen(true);
                            }}
                            aria-label={`Edit ${tpl.name}`}
                            className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-indigo-500"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteDoc(doc(db, 'emailTemplates', tpl.id));
                                await onReloadAdmin();
                                showToast('Custom template deleted');
                              } catch (err) {
                                console.error('Delete template error:', err);
                                showToast('Unable to delete template');
                              }
                            }}
                            aria-label={`Delete ${tpl.name}`}
                            className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-red-600 dark:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right column: Sticky Live Sandboxed Email Design Preview */}
          <div className="lg:col-span-7 lg:sticky lg:top-[5.25rem] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-neutral-100 dark:border-neutral-800">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400 font-semibold">
                  {tplGalleryTab === 'customer_emails'
                    ? `Automated Trigger · ${activeCustomerSpec.audience}`
                    : `Editorial Template${isCustomMarketingTpl ? ' · Custom' : ''}`}
                </p>
                <h3 className="font-editorial text-xl text-neutral-950 dark:text-white mt-0.5 truncate">
                  {currentPreviewSubject}
                </h3>
                {tplGalleryTab === 'customer_emails' && (
                  <p className="text-[11px] text-neutral-500 mt-0.5">{activeCustomerSpec.trigger}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTplPreviewDevice('desktop')}
                  aria-label="Desktop template preview"
                  className={`p-2 rounded-lg border transition-colors ${
                    tplPreviewDevice === 'desktop'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setTplPreviewDevice('mobile')}
                  aria-label="Mobile template preview"
                  className={`p-2 rounded-lg border transition-colors ${
                    tplPreviewDevice === 'mobile'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950 p-3 flex justify-center">
              <iframe
                title="Customer Email HTML Design Preview"
                sandbox=""
                srcDoc={currentPreviewHtml}
                className={`bg-white rounded-lg border border-neutral-200 transition-all h-[560px] ${
                  tplPreviewDevice === 'mobile' ? 'w-[375px]' : 'w-full'
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="email"
                aria-label="Sample email recipient"
                value={tplTestTo}
                onChange={(e) => setTplTestTo(e.target.value)}
                placeholder="recipient@email.com"
                className="flex-1 min-w-[200px] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={sendingTplTest}
                onClick={() => void handleSendTemplateSample()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium uppercase tracking-[0.12em] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingTplTest ? 'Sending Sample...' : 'Send Sample Email'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ABANDONED CARTS
  if (section === 'abandoned_carts') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl">Abandoned Basket Recovery</h2>
          <p className="text-xs text-neutral-500 mt-1">
            Monitor saved customer baskets and dispatch respectful recovery emails only to opted-in accounts.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const payload = buildFirestoreSiteSettingsPayload(
                siteSettings,
                {
                  abandonedCartEnabled: abandonedDelays.enabled,
                  abandonedCartDelay1Hours: Number(abandonedDelays.d1) || 1,
                  abandonedCartDelay2Hours: Number(abandonedDelays.d2) || 24,
                  abandonedCartDelay3Hours: Number(abandonedDelays.d3) || 48,
                },
                DEFAULT_SITE_SETTINGS
              );
              await setDoc(doc(db, 'siteSettings', 'main'), {
                ...payload,
                updatedAt: serverTimestamp(),
              });
              await onRefreshCatalog();
              showToast('Abandoned basket reminder schedule saved');
            } catch (err) {
              console.error('Save abandoned basket schedule error:', err);
              showToast(err instanceof Error ? err.message : 'Unable to save schedule');
            }
          }}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em]">
            <input
              type="checkbox"
              checked={abandonedDelays.enabled}
              onChange={(e) => setAbandonedDelays({ ...abandonedDelays, enabled: e.target.checked })}
            />
            <span>Reminders Active</span>
          </label>
          <div>
            <label className="block text-[11px] uppercase text-neutral-500 mb-1">1st Email (hrs)</label>
            <input
              type="number"
              min="1"
              value={abandonedDelays.d1}
              onChange={(e) => setAbandonedDelays({ ...abandonedDelays, d1: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase text-neutral-500 mb-1">2nd Email (hrs)</label>
            <input
              type="number"
              min="1"
              value={abandonedDelays.d2}
              onChange={(e) => setAbandonedDelays({ ...abandonedDelays, d2: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase text-neutral-500 mb-1">3rd Email (hrs)</label>
            <input
              type="number"
              min="1"
              value={abandonedDelays.d3}
              onChange={(e) => setAbandonedDelays({ ...abandonedDelays, d3: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-[0.14em]"
          >
            Save Schedule
          </button>
        </form>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
          {abandonedCarts.length === 0 ? (
            <p className="p-6 text-sm text-neutral-500">No abandoned customer baskets recorded.</p>
          ) : (
            abandonedCarts.map((ac) => (
              <div key={ac.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm tabular-nums">
                <div>
                  <p className="font-medium">
                    {ac.customerName || ac.email} ({ac.email})
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {ac.items.length} items · {formatGBP(ac.subtotal)} · Stage {ac.reminderStage} ·{' '}
                    {ac.marketingOptIn ? 'Opted In' : 'Opted Out'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!ac.marketingOptIn}
                  onClick={async () => {
                    try {
                      const mail = buildTransactionalEmailPayload({
                        kind: 'abandoned_basket',
                        customerName: ac.customerName || 'Valued Client',
                        order: { items: ac.items, subtotal: ac.subtotal, total: ac.subtotal, currency: 'GBP' },
                        storeName: brandName,
                        supportEmail,
                        socialLinks,
                        baseUrl: window.location.origin,
                      });
                      const res = await fetch('/api/emails/transactional', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ to: ac.email, subject: mail.subject, html: mail.html }),
                      });
                      const data = (await res.json()) as { sent?: boolean; error?: string; message?: string };
                      if (!data.sent) {
                        showToast(data.error || data.message || 'Configure email provider before sending');
                        return;
                      }
                      await updateDoc(doc(db, 'abandonedCarts', ac.id), {
                        status: 'reminded',
                        reminderStage: (ac.reminderStage || 0) + 1,
                        lastRemindedAt: new Date().toISOString(),
                        updatedAt: serverTimestamp(),
                      });
                      await onReloadAdmin();
                      showToast(`Reminder sent to ${ac.email}`);
                    } catch (err) {
                      console.error('Send abandoned basket reminder error:', err);
                      showToast('Unable to dispatch reminder');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-neutral-950 dark:border-white text-xs uppercase tracking-[0.12em] disabled:opacity-40"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send Reminder</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // CUSTOMER SEGMENTS
  if (section === 'segments') {
    const builtInRules: Array<{ rule: CustomerSegment['rule']; title: string }> = [
      { rule: 'all_subscribed', title: 'All Subscribed Contacts' },
      { rule: 'new_customers', title: 'New Customers' },
      { rule: 'returning_customers', title: 'Returning Customers' },
      { rule: 'recent_30d_buyers', title: 'Recent Buyers (Last 30 Days)' },
      { rule: 'lapsed_90d_buyers', title: 'Inactive Customers (90+ Days)' },
      { rule: 'high_value_300', title: 'High-Value Customers (£300+)' },
      { rule: 'women_interest', title: 'Women Collection Buyers' },
      { rule: 'men_interest', title: 'Men Collection Buyers' },
      { rule: 'girls_interest', title: 'Girls Collection Buyers' },
      { rule: 'boys_interest', title: 'Boys Collection Buyers' },
    ];

    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Customer Audience Segments</h2>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!segForm.name.trim()) return;
            await addDoc(collection(db, 'customerSegments'), {
              name: segForm.name.trim(),
              description: segForm.description.trim(),
              rule: segForm.rule,
              createdAt: serverTimestamp(),
            });
            setSegForm({ name: '', description: '', rule: 'recent_30d_buyers' });
            await onReloadAdmin();
            showToast('Custom segment created');
          }}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] uppercase text-neutral-500 mb-1">Segment Name</label>
            <input
              type="text"
              required
              value={segForm.name}
              onChange={(e) => setSegForm({ ...segForm, name: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase text-neutral-500 mb-1">Audience Rule</label>
            <select
              value={segForm.rule}
              onChange={(e) => setSegForm({ ...segForm, rule: e.target.value as CustomerSegment['rule'] })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            >
              {builtInRules.map((r) => (
                <option key={r.rule} value={r.rule}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase text-neutral-500 mb-1">Notes</label>
            <input
              type="text"
              value={segForm.description}
              onChange={(e) => setSegForm({ ...segForm, description: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-[0.14em]"
          >
            Save Segment
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
          {builtInRules.map((b) => {
            const count = matchSegmentRecipients({
              rule: b.rule,
              customers,
              privateProfiles,
              orders,
              subscribers,
              products,
            }).length;
            return (
              <div
                key={b.rule}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4 flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-sm">{b.title}</p>
                  <p className="text-[11px] font-mono text-neutral-500">{b.rule}</p>
                </div>
                <span className="font-editorial text-2xl">{count}</span>
              </div>
            );
          })}
          {segments.map((seg) => (
            <div
              key={seg.id}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4 flex items-center justify-between"
            >
              <div>
                <p className="font-medium text-sm">{seg.name}</p>
                <p className="text-[11px] text-neutral-500">{seg.description || seg.rule}</p>
              </div>
              <button
                type="button"
                aria-label={`Delete segment ${seg.name}`}
                onClick={async () => {
                  await deleteDoc(doc(db, 'customerSegments', seg.id));
                  await onReloadAdmin();
                }}
                className="text-red-600 dark:text-red-400"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // DISCOUNTS & PROMOTIONS
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl">Discounts & Promotional Rules</h2>
          <p className="text-xs text-neutral-500 mt-1">
            Create global, product-specific, collection-specific, or VIP customer promo codes with optional schedules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportDiscountsReport(discounts)}
          className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
        >
          Export Discounts CSV
        </button>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const code = discountForm.code.trim().toUpperCase();
          if (!code || !/^[A-Z0-9_-]+$/.test(code)) {
            showToast('Code must contain only letters, numbers, hyphens, or underscores');
            return;
          }
          await setDoc(doc(db, 'discountCodes', code), {
            code,
            type: discountForm.type,
            value: Number(discountForm.value) || 10,
            minOrderAmount: Number(discountForm.minOrderAmount) || 0,
            active: true,
            scope: discountForm.scope,
            targetValue: discountForm.targetValue.trim(),
            startsAt: discountForm.startsAt,
            endsAt: discountForm.endsAt,
            usageCount: 0,
            attributedRevenue: 0,
            createdAt: serverTimestamp(),
          });
          setDiscountForm({
            code: '',
            type: 'percentage',
            value: '10',
            minOrderAmount: '100',
            scope: 'all',
            targetValue: '',
            startsAt: '',
            endsAt: '',
          });
          await onReloadAdmin();
          showToast(`Promotion ${code} created`);
        }}
        className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] uppercase text-neutral-500 mb-1">Code</label>
          <input
            type="text"
            required
            placeholder="WELCOME10"
            value={discountForm.code}
            onChange={(e) => setDiscountForm({ ...discountForm, code: e.target.value })}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono uppercase"
          />
        </div>
        <div>
          <label className="block text-[11px] uppercase text-neutral-500 mb-1">Type</label>
          <select
            value={discountForm.type}
            onChange={(e) =>
              setDiscountForm({ ...discountForm, type: e.target.value as 'percentage' | 'fixed' })
            }
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed (£)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] uppercase text-neutral-500 mb-1">Value</label>
          <input
            type="number"
            min="1"
            required
            value={discountForm.value}
            onChange={(e) => setDiscountForm({ ...discountForm, value: e.target.value })}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] uppercase text-neutral-500 mb-1">Min Order (£)</label>
          <input
            type="number"
            min="0"
            required
            value={discountForm.minOrderAmount}
            onChange={(e) => setDiscountForm({ ...discountForm, minOrderAmount: e.target.value })}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] uppercase text-neutral-500 mb-1">Scope</label>
          <select
            value={discountForm.scope}
            onChange={(e) =>
              setDiscountForm({ ...discountForm, scope: e.target.value as DiscountScope })
            }
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
          >
            <option value="all">Storewide</option>
            <option value="category">Specific Collection</option>
            <option value="product">Specific Product SKU/ID</option>
            <option value="customer">Specific Customer Email</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] uppercase text-neutral-500 mb-1">
            Target (if scoped)
          </label>
          <input
            type="text"
            placeholder="women / WLV-W-001 / email"
            value={discountForm.targetValue}
            onChange={(e) => setDiscountForm({ ...discountForm, targetValue: e.target.value })}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] uppercase text-neutral-500 mb-1">End Date</label>
          <input
            type="date"
            value={discountForm.endsAt}
            onChange={(e) => setDiscountForm({ ...discountForm, endsAt: e.target.value })}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-[0.14em]"
        >
          Create Code
        </button>
      </form>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
        {discounts.map((d) => (
          <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm tabular-nums">
            <div>
              <span className="font-mono font-medium">{d.code}</span>
              <span className="text-neutral-500 ml-3">
                {d.type === 'percentage' ? `${d.value}% off` : `${formatGBP(d.value)} off`} · Min{' '}
                {formatGBP(d.minOrderAmount)} · Scope: {d.scope || 'all'}
                {d.targetValue ? ` (${d.targetValue})` : ''}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={async () => {
                  await updateDoc(doc(db, 'discountCodes', d.id), { active: !d.active });
                  await onReloadAdmin();
                  showToast(`Discount ${d.code} updated`);
                }}
                className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
              >
                {d.active ? 'Active' : 'Inactive'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteDoc(doc(db, 'discountCodes', d.id));
                  await onReloadAdmin();
                  showToast('Discount deleted');
                }}
                className="text-xs uppercase tracking-[0.12em] text-red-600 dark:text-red-400"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
