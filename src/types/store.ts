export type DefaultCategoryKey = 'women' | 'men' | 'girls' | 'boys';
export type CategoryKey = DefaultCategoryKey | (string & {});

export interface StoreCategoryConfig {
  id: string;
  key: string;
  label: string;
  description: string;
  image: string;
  enabled: boolean;
  displayOrder: number;
  isSystem?: boolean;
}

export type OrderStatus =
  | 'pending'
  | 'payment_confirmed'
  | 'processing'
  | 'ready_for_dispatch'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'refunded';

export type PaymentStatus = 'awaiting_payment' | 'paid' | 'failed' | 'refunded';

export type ProductPublishStatus = 'active' | 'draft' | 'scheduled';

export type StoreRegionKey = 'NG' | 'GB' | 'US' | 'EU' | 'CA';
export type StoreCurrencyCode = 'NGN' | 'GBP' | 'USD' | 'EUR' | 'CAD';

export interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  category: CategoryKey;
  subcategory: string;
  description: string;
  price: number;
  discountPrice?: number | null;
  priceNgn?: number | null;
  discountPriceNgn?: number | null;
  costPrice?: number | null; // Loaded exclusively from admin-only productMeta
  status?: ProductPublishStatus;
  publishAt?: string | null;
  sizes: string[];
  colorNames: string[];
  colorHexes: string[];
  images: string[];
  stock: number;
  featured: boolean;
  newArrival: boolean;
  popularity: number;
  collectionTag?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductMetaRecord {
  id: string;
  productId: string;
  costPrice: number;
  lowStockThreshold?: number;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: 'received' | 'sold' | 'adjusted' | 'returned';
  quantityDelta: number;
  note: string;
  actorEmail?: string;
  createdAt?: unknown;
}

export type BrandDisplayMode = 'name' | 'logo' | 'both';

export type SocialPlatform =
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'x'
  | 'pinterest'
  | 'youtube'
  | 'linkedin'
  | 'threads'
  | 'whatsapp'
  | 'snapchat'
  | 'custom';

export interface SocialLink {
  id: string;
  platform: SocialPlatform;
  label: string;
  handle: string;
  url: string;
  enabled: boolean;
  displayOrder: number;
}

export interface AdminMenuGroupOrder {
  group: string;
  itemIds: string[];
}

export interface SiteSettings {
  heroImage: string;
  heroSeason: string;
  heroHeadline: string;
  heroDescription: string;
  heroButtonText: string;
  heroButtonTarget: string;
  editorialImage: string;
  editorialKicker: string;
  editorialHeadline: string;
  editorialDescription: string;
  editorialButtonText: string;
  womenBannerImage: string;
  womenBannerDescription: string;
  menBannerImage: string;
  menBannerDescription: string;
  girlsBannerImage: string;
  girlsBannerDescription: string;
  boysBannerImage: string;
  boysBannerDescription: string;
  categories?: StoreCategoryConfig[];
  creativeCollectionImage: string;
  creativeCollectionTitle: string;
  creativeCollectionNumber: string;
  standardShippingRate: number;
  expressShippingRate: number;
  freeShippingThreshold: number;
  catalogSeeded?: boolean;
  storeName?: string;
  applyStoreNameToHeader?: boolean;
  storeSupportEmail?: string;
  brandDisplayMode?: BrandDisplayMode;
  brandLogoUrl?: string;
  socialLinks?: SocialLink[];
  taxRatePercent?: number;
  taxLabel?: string;
  defaultStoreRegion?: StoreRegionKey;
  ngnPerGbp?: number;
  usdPerGbp?: number;
  eurPerGbp?: number;
  cadPerGbp?: number;
  abandonedCartDelay1Hours?: number;
  abandonedCartDelay2Hours?: number;
  abandonedCartDelay3Hours?: number;
  abandonedCartEnabled?: boolean;
  adminMenuOrder?: AdminMenuGroupOrder[];
  updatedAt?: unknown;
}

export type BannerTransition = 'fade' | 'slide' | 'crossfade' | 'zoom';
export type BannerPlacement = 'home' | 'shop' | 'both';

export interface PromoBanner {
  id: string;
  eyebrow?: string;
  headline: string;
  description: string;
  buttonText: string;
  buttonTarget: string;
  desktopImage: string;
  mobileImage: string;
  transition: BannerTransition;
  placement: BannerPlacement;
  startDate?: string;
  endDate?: string;
  displayOrder: number;
  enabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  price: number;
  quantity: number;
  size: string;
  colorName: string;
  image: string;
  maxStock: number;
}

export type DiscountScope = 'all' | 'product' | 'category' | 'customer';

export interface DiscountCode {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrderAmount: number;
  active: boolean;
  scope?: DiscountScope;
  targetValue?: string;
  startsAt?: string;
  endsAt?: string;
  usageCount?: number;
  attributedRevenue?: number;
  createdAt?: unknown;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  shippingCountry: string;
  items: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
    size: string;
    colorName: string;
    image: string;
  }>;
  subtotal: number;
  shippingFee: number;
  shippingMethod?: 'standard' | 'express';
  taxAmount?: number;
  taxRatePercent?: number;
  discountAmount: number;
  discountCode?: string;
  total: number;
  currency?: string;
  storeRegion?: string;
  paymentProvider: string;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  trackingCarrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  refundAmount?: number;
  refundReference?: string;
  refundedAt?: string;
  internalNotes?: string;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ReturnStatus =
  | 'requested'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'item_received'
  | 'refund_processing'
  | 'refunded'
  | 'closed';

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  reason: string;
  itemSummary: string;
  requestedAmount: number;
  refundAmount?: number;
  refundReference?: string;
  returnInstructions?: string;
  adminNotes?: string;
  status: ReturnStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseRecord {
  id: string;
  category: 'cogs' | 'shipping' | 'payment_fees' | 'marketing' | 'operations' | 'other';
  description: string;
  amount: number;
  date: string;
  orderNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WholesaleEnquiry {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  phone: string;
  country: string;
  businessType: string;
  productsOfInterest: string;
  estimatedQuantity: string;
  message: string;
  status: 'new' | 'reviewed' | 'responded' | 'archived';
  createdAt?: unknown;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  status: 'subscribed' | 'unsubscribed';
  source?: string;
  createdAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  uid: string;
  displayName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerPrivateRecord {
  uid: string;
  email: string;
  phone?: string;
  addressLine1?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  accountStatus?: 'active' | 'suspended';
  marketingOptIn?: boolean;
  internalNotes?: string;
  updatedAt?: unknown;
}

export interface AbandonedCartRecord {
  id: string;
  userId: string;
  customerName: string;
  email: string;
  items: CartItem[];
  subtotal: number;
  marketingOptIn: boolean;
  status: 'active' | 'reminded' | 'recovered' | 'dismissed';
  reminderStage: number;
  lastRemindedAt?: string;
  updatedAt?: unknown;
}

export type AnalyticsEventType =
  | 'page_view'
  | 'product_view'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'checkout_start'
  | 'purchase';

export interface AnalyticsEvent {
  id: string;
  eventType: AnalyticsEventType;
  sessionId: string;
  userId?: string;
  path: string;
  productId?: string;
  productName?: string;
  category?: string;
  value?: number;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  deviceType: 'desktop' | 'mobile';
  locale?: string;
  createdAt?: unknown;
}

export interface VisitorSession {
  id: string;
  sessionId: string;
  isReturning: boolean;
  deviceType: 'desktop' | 'mobile';
  referrer?: string;
  utmSource?: string;
  lastPath: string;
  locale?: string;
  lastActiveAt?: unknown;
  createdAt?: unknown;
}

export type EmailBlockType = 'hero' | 'headline' | 'text' | 'product_grid' | 'cta' | 'divider' | 'footer';

export interface EmailBlock {
  id: string;
  type: EmailBlockType;
  content?: string;
  heading?: string;
  imageUrl?: string;
  buttonText?: string;
  buttonUrl?: string;
  productIds?: string[];
}

export interface EmailTemplate {
  id: string;
  name: string;
  category: 'marketing' | 'transactional' | 'abandoned_cart';
  subject: string;
  previewText: string;
  blocks: EmailBlock[];
  footerText: string;
  updatedAt?: unknown;
}

export interface EmailCampaign {
  id: string;
  title: string;
  subject: string;
  previewText: string;
  segmentId: string;
  segmentName: string;
  templateId?: string;
  blocks: EmailBlock[];
  footerText: string;
  status: 'draft' | 'scheduled' | 'sent' | 'failed';
  scheduledFor?: string;
  sentAt?: string;
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerSegment {
  id: string;
  name: string;
  description: string;
  rule:
    | 'all_subscribed'
    | 'new_customers'
    | 'returning_customers'
    | 'recent_30d_buyers'
    | 'lapsed_90d_buyers'
    | 'high_value_300'
    | 'women_interest'
    | 'men_interest'
    | 'girls_interest'
    | 'boys_interest';
  createdAt?: unknown;
}

export interface AdminNotification {
  id: string;
  type: 'order' | 'stock' | 'return' | 'wholesale' | 'payment' | 'email';
  title: string;
  detail: string;
  read: boolean;
  targetTab?: string;
  createdAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export interface CustomPaymentMethod {
  id: string;
  name: string;
  description: string;
  instructions: string;
  accountDetails: string;
  enabled: boolean;
}

export interface PublicPaymentMethods {
  stripe: { enabled: boolean; mode: 'test' | 'live'; publishableKey: string };
  paystack: { enabled: boolean; mode: 'test' | 'live'; publicKey: string };
  paypal: { enabled: boolean; mode: 'sandbox' | 'live'; clientId: string };
  bankTransfer: {
    enabled: boolean;
    accountName: string;
    bankName: string;
    accountReference: string;
    instructions: string;
  };
  customMethods?: CustomPaymentMethod[];
}

export type EmailProviderType = 'none' | 'resend' | 'sendgrid' | 'postmark' | 'custom_webhook';

export interface EmailProviderPublicStatus {
  provider: EmailProviderType;
  enabled: boolean;
  fromName: string;
  fromEmail: string;
  replyToEmail: string;
  sendingDomain: string;
  webhookUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  dnsChecklist: {
    spfRecord: string;
    dkimRecord: string;
    dmarcRecord: string;
    domainVerified: boolean;
  };
  connectionStatus: 'connected' | 'awaiting_configuration' | 'disconnected';
  lastVerifiedAt?: string;
  lastError?: string;
}
