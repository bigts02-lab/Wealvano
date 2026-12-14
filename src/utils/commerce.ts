import type {
  BannerPlacement,
  CartItem,
  CategoryKey,
  DiscountCode,
  Product,
  PromoBanner,
  SiteSettings,
  StoreCategoryConfig,
} from '../types/store';

export interface ShopFilterState {
  category: CategoryKey | 'all' | 'new' | 'sale';
  searchQuery: string;
  size: string;
  color: string;
  availability: 'all' | 'in_stock';
  maxPrice: number | null;
  sortBy: 'newest' | 'price_asc' | 'price_desc' | 'popularity';
}

export function getEffectivePrice(product: Pick<Product, 'price' | 'discountPrice'>): number {
  if (
    typeof product.discountPrice === 'number' &&
    product.discountPrice >= 0 &&
    product.discountPrice < product.price
  ) {
    return product.discountPrice;
  }
  return product.price;
}

export function formatGBP(amount: number): string {
  return `£${amount.toFixed(2).replace(/\.00$/, '')}`;
}

export function isProductVisibleToShopper(
  product: Pick<Product, 'status' | 'publishAt'>,
  nowMs = Date.now()
): boolean {
  const status = product.status || 'active';
  if (status === 'draft') return false;
  if (status === 'scheduled' && product.publishAt) {
    const pubMs = Date.parse(product.publishAt);
    if (!Number.isNaN(pubMs) && pubMs > nowMs) return false;
  }
  return true;
}

export function isBannerActive(
  banner: Pick<PromoBanner, 'enabled' | 'placement' | 'startDate' | 'endDate'>,
  placement: BannerPlacement,
  nowMs = Date.now()
): boolean {
  if (!banner.enabled) return false;
  if (banner.placement !== 'both' && banner.placement !== placement) return false;
  if (banner.startDate) {
    const startMs = Date.parse(banner.startDate);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (banner.endDate) {
    // Inclusive end date: treat YYYY-MM-DD as end of day if date-only
    const rawEnd = banner.endDate.length === 10 ? `${banner.endDate}T23:59:59.999Z` : banner.endDate;
    const endMs = Date.parse(rawEnd);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function filterAndSortProducts(
  products: Product[],
  filters: ShopFilterState,
  includeUnpublished = false,
  nowMs = Date.now()
): Product[] {
  const queryText = filters.searchQuery.trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (!includeUnpublished && !isProductVisibleToShopper(p, nowMs)) return false;

    if (filters.category === 'new') {
      if (!p.newArrival) return false;
    } else if (filters.category === 'sale') {
      if (!(typeof p.discountPrice === 'number' && p.discountPrice < p.price)) return false;
    } else if (filters.category !== 'all') {
      if (p.category !== filters.category) return false;
    }

    if (queryText) {
      const hay = `${p.name} ${p.sku} ${p.category} ${p.subcategory} ${p.description} ${p.collectionTag || ''}`.toLowerCase();
      if (!hay.includes(queryText)) return false;
    }

    if (filters.size !== 'all' && !p.sizes.includes(filters.size)) {
      return false;
    }

    if (
      filters.color !== 'all' &&
      !p.colorNames.some((c) => c.toLowerCase() === filters.color.toLowerCase())
    ) {
      return false;
    }

    if (filters.availability === 'in_stock' && p.stock <= 0) {
      return false;
    }

    const effective = getEffectivePrice(p);
    if (filters.maxPrice !== null && effective > filters.maxPrice) {
      return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'price_asc':
        return getEffectivePrice(a) - getEffectivePrice(b);
      case 'price_desc':
        return getEffectivePrice(b) - getEffectivePrice(a);
      case 'popularity':
        return b.popularity - a.popularity;
      case 'newest':
      default:
        return Number(b.newArrival) - Number(a.newArrival) || b.popularity - a.popularity;
    }
  });
}

export function calculateSubtotal(items: CartItem[]): number {
  return Number(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
  );
}

export interface DiscountValidationContext {
  items?: CartItem[];
  products?: Product[];
  customerEmail?: string;
  nowMs?: number;
}

export function validateDiscountCode(
  discount: DiscountCode | null,
  subtotal: number,
  context: DiscountValidationContext = {}
): { valid: boolean; reason?: string; eligibleSubtotal: number } {
  if (!discount) return { valid: false, reason: 'No discount code provided.', eligibleSubtotal: 0 };
  if (!discount.active) {
    return { valid: false, reason: 'This discount code is no longer active.', eligibleSubtotal: 0 };
  }
  const nowMs = context.nowMs ?? Date.now();
  if (discount.startsAt) {
    const startMs = Date.parse(discount.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) {
      return { valid: false, reason: 'This promotion has not started yet.', eligibleSubtotal: 0 };
    }
  }
  if (discount.endsAt) {
    const rawEnd = discount.endsAt.length === 10 ? `${discount.endsAt}T23:59:59.999Z` : discount.endsAt;
    const endMs = Date.parse(rawEnd);
    if (!Number.isNaN(endMs) && nowMs > endMs) {
      return { valid: false, reason: 'This promotional code has expired.', eligibleSubtotal: 0 };
    }
  }
  if (subtotal < discount.minOrderAmount) {
    return {
      valid: false,
      reason: `Minimum order of ${formatGBP(discount.minOrderAmount)} required for this code.`,
      eligibleSubtotal: 0,
    };
  }

  const scope = discount.scope || 'all';
  const target = (discount.targetValue || '').trim().toLowerCase();

  if (scope === 'customer') {
    const email = (context.customerEmail || '').trim().toLowerCase();
    if (!email || email !== target) {
      return {
        valid: false,
        reason: 'This code is restricted to a specific customer email.',
        eligibleSubtotal: 0,
      };
    }
    return { valid: true, eligibleSubtotal: subtotal };
  }

  if (scope === 'product' && context.items) {
    const matched = context.items.filter(
      (i) => i.productId.toLowerCase() === target || i.sku.toLowerCase() === target
    );
    const eligibleSubtotal = calculateSubtotal(matched);
    if (eligibleSubtotal <= 0) {
      return {
        valid: false,
        reason: 'This discount applies to a specific product not in your bag.',
        eligibleSubtotal: 0,
      };
    }
    return { valid: true, eligibleSubtotal };
  }

  if (scope === 'category' && context.items && context.products) {
    const matched = context.items.filter((i) => {
      const prod = context.products?.find((p) => p.id === i.productId);
      return prod?.category.toLowerCase() === target;
    });
    const eligibleSubtotal = calculateSubtotal(matched);
    if (eligibleSubtotal <= 0) {
      return {
        valid: false,
        reason: `This discount applies to ${discount.targetValue} collection items only.`,
        eligibleSubtotal: 0,
      };
    }
    return { valid: true, eligibleSubtotal };
  }

  return { valid: true, eligibleSubtotal: subtotal };
}

export function calculateDiscountAmount(
  subtotal: number,
  discount: DiscountCode | null,
  context: DiscountValidationContext = {}
): number {
  if (!discount || subtotal <= 0) return 0;
  const check = validateDiscountCode(discount, subtotal, context);
  if (!check.valid || check.eligibleSubtotal <= 0) return 0;

  if (discount.type === 'percentage') {
    return Number(
      Math.min(check.eligibleSubtotal, (check.eligibleSubtotal * discount.value) / 100).toFixed(2)
    );
  }
  return Number(Math.min(check.eligibleSubtotal, discount.value).toFixed(2));
}

export function calculateShippingFee(
  subtotalAfterDiscount: number,
  method: 'standard' | 'express',
  rates: { standardShippingRate: number; expressShippingRate: number; freeShippingThreshold: number }
): number {
  if (subtotalAfterDiscount <= 0) return 0;
  if (method === 'express') return rates.expressShippingRate;
  if (subtotalAfterDiscount >= rates.freeShippingThreshold) return 0;
  return rates.standardShippingRate;
}

export function calculateOrderTotals(params: {
  items: CartItem[];
  discount: DiscountCode | null;
  shippingMethod: 'standard' | 'express';
  rates: { standardShippingRate: number; expressShippingRate: number; freeShippingThreshold: number };
  taxRatePercent?: number;
  currency?: string;
  products?: Product[];
  customerEmail?: string;
  nowMs?: number;
}) {
  const subtotal = calculateSubtotal(params.items);
  const discountAmount = calculateDiscountAmount(subtotal, params.discount, {
    items: params.items,
    products: params.products,
    customerEmail: params.customerEmail,
    nowMs: params.nowMs,
  });
  const discountedSubtotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
  const shippingFee = calculateShippingFee(discountedSubtotal, params.shippingMethod, params.rates);
  const normalizedTaxRate =
    typeof params.taxRatePercent === 'number' && params.taxRatePercent > 0
      ? Math.min(50, params.taxRatePercent)
      : 0;
  const rawTax = (discountedSubtotal * normalizedTaxRate) / 100;
  const taxAmount =
    params.currency?.toUpperCase() === 'NGN'
      ? Math.round(rawTax)
      : Number(rawTax.toFixed(2));
  const rawTotal = discountedSubtotal + shippingFee + taxAmount;
  const total =
    params.currency?.toUpperCase() === 'NGN'
      ? Math.round(rawTotal)
      : Number(rawTotal.toFixed(2));

  return {
    subtotal,
    discountAmount,
    shippingFee,
    taxAmount,
    total,
  };
}

export function generateOrderNumber(): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `WLV-${rand}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function mergeCatalogProducts(
  firestoreProducts: Product[],
  defaultProducts: Product[],
  catalogSeeded: boolean
): Product[] {
  if (firestoreProducts.length === 0) return defaultProducts;
  if (catalogSeeded) return firestoreProducts;

  const byId = new Map<string, Product>();
  const customFirst: Product[] = [];
  const defaultIds = new Set(defaultProducts.map((p) => p.id));

  for (const fp of firestoreProducts) {
    byId.set(fp.id, fp);
    if (!defaultIds.has(fp.id)) {
      customFirst.push(fp);
    }
  }

  const mergedDefaults = defaultProducts.map((dp) => byId.get(dp.id) || dp);
  return [...customFirst, ...mergedDefaults];
}

export function resolveStoreCategories(
  settings: Partial<SiteSettings> | undefined,
  defaults: StoreCategoryConfig[]
): StoreCategoryConfig[] {
  const legacyOverrides: Record<string, { image?: string; description?: string }> = {
    women: {
      image: settings?.womenBannerImage,
      description: settings?.womenBannerDescription,
    },
    men: {
      image: settings?.menBannerImage,
      description: settings?.menBannerDescription,
    },
    girls: {
      image: settings?.girlsBannerImage,
      description: settings?.girlsBannerDescription,
    },
    boys: {
      image: settings?.boysBannerImage,
      description: settings?.boysBannerDescription,
    },
  };

  if (Array.isArray(settings?.categories) && settings.categories.length > 0) {
    const seen = new Set<string>();
    const normalized: StoreCategoryConfig[] = [];
    for (const item of settings.categories) {
      const key = slugify(item.key || item.label || item.id);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const hasExplicitImage = typeof item.image === 'string';
      normalized.push({
        id: item.id || `cat-${key}`,
        key,
        label: (item.label || key).trim(),
        description: (item.description || '').trim(),
        image: hasExplicitImage
          ? item.image.trim()
          : (legacyOverrides[key]?.image || '').trim(),
        enabled: item.enabled !== false,
        displayOrder: Number(item.displayOrder) || normalized.length + 1,
        isSystem: Boolean(item.isSystem || legacyOverrides[key]),
      });
    }
    return normalized.sort((a, b) => a.displayOrder - b.displayOrder);
  }

  return defaults
    .map((cat) => {
      const ov = legacyOverrides[cat.key];
      return {
        ...cat,
        image: ov?.image?.trim() || cat.image,
        description: ov?.description?.trim() || cat.description,
      };
    })
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

const DEFAULT_FALLBACK_IMG = '/src/assets/images/wealvano_editorial_banner_1796976664753.jpg';

export function buildFirestoreSiteSettingsPayload(
  base: SiteSettings,
  patch: Partial<SiteSettings>,
  defaults: SiteSettings
): Record<string, unknown> {
  const merged: SiteSettings = { ...defaults, ...base, ...patch };
  const nonEmpty = (val: unknown, fallback: string, maxLen = 500): string => {
    const s = typeof val === 'string' ? val.trim() : '';
    return (s || fallback).slice(0, maxLen);
  };
  const optionalStr = (val: unknown, maxLen: number): string =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

  const payload: Record<string, unknown> = {
    heroImage: nonEmpty(merged.heroImage, defaults.heroImage || DEFAULT_FALLBACK_IMG, 500),
    heroSeason: optionalStr(merged.heroSeason, 80),
    heroHeadline: nonEmpty(merged.heroHeadline, defaults.heroHeadline || 'WEALVANO', 140),
    heroDescription: nonEmpty(merged.heroDescription, defaults.heroDescription || 'Contemporary fashion', 400),
    heroButtonText: nonEmpty(merged.heroButtonText, defaults.heroButtonText || 'EXPLORE', 50),
    heroButtonTarget: nonEmpty(merged.heroButtonTarget, defaults.heroButtonTarget || '/shop', 120),
    editorialImage: nonEmpty(merged.editorialImage, defaults.editorialImage || DEFAULT_FALLBACK_IMG, 500),
    editorialKicker: optionalStr(merged.editorialKicker, 80),
    editorialHeadline: nonEmpty(merged.editorialHeadline, defaults.editorialHeadline || 'New Collection', 140),
    editorialDescription: optionalStr(merged.editorialDescription, 400),
    editorialButtonText: nonEmpty(merged.editorialButtonText, defaults.editorialButtonText || 'DISCOVER MORE', 50),
    womenBannerImage: nonEmpty(merged.womenBannerImage, defaults.womenBannerImage || DEFAULT_FALLBACK_IMG, 500),
    womenBannerDescription: optionalStr(merged.womenBannerDescription, 240),
    menBannerImage: nonEmpty(merged.menBannerImage, defaults.menBannerImage || DEFAULT_FALLBACK_IMG, 500),
    menBannerDescription: optionalStr(merged.menBannerDescription, 240),
    girlsBannerImage: nonEmpty(merged.girlsBannerImage, defaults.girlsBannerImage || DEFAULT_FALLBACK_IMG, 500),
    girlsBannerDescription: optionalStr(merged.girlsBannerDescription, 240),
    boysBannerImage: nonEmpty(merged.boysBannerImage, defaults.boysBannerImage || DEFAULT_FALLBACK_IMG, 500),
    boysBannerDescription: optionalStr(merged.boysBannerDescription, 240),
    creativeCollectionImage: nonEmpty(
      merged.creativeCollectionImage,
      defaults.creativeCollectionImage || DEFAULT_FALLBACK_IMG,
      500
    ),
    creativeCollectionTitle: optionalStr(merged.creativeCollectionTitle, 100),
    creativeCollectionNumber: optionalStr(merged.creativeCollectionNumber, 40),
    standardShippingRate: Math.max(0, Number(merged.standardShippingRate) || 0),
    expressShippingRate: Math.max(0, Number(merged.expressShippingRate) || 0),
    freeShippingThreshold: Math.max(0, Number(merged.freeShippingThreshold) || 0),
    catalogSeeded: Boolean(merged.catalogSeeded),
    storeName: optionalStr(merged.storeName, 120) || 'WEALVANO',
    applyStoreNameToHeader: merged.applyStoreNameToHeader !== false,
    storeSupportEmail: optionalStr(merged.storeSupportEmail, 160) || 'support@wealvano.com',
    brandDisplayMode:
      merged.brandDisplayMode === 'name' ||
      merged.brandDisplayMode === 'logo' ||
      merged.brandDisplayMode === 'both'
        ? merged.brandDisplayMode
        : 'both',
    brandLogoUrl: optionalStr(merged.brandLogoUrl, 500),
    socialLinks: Array.isArray(merged.socialLinks) ? merged.socialLinks.slice(0, 15) : [],
    taxRatePercent: Math.min(50, Math.max(0, Number(merged.taxRatePercent ?? 0))),
    taxLabel: optionalStr(merged.taxLabel, 40) || 'VAT',
    defaultStoreRegion:
      merged.defaultStoreRegion === 'NG' ||
      merged.defaultStoreRegion === 'GB' ||
      merged.defaultStoreRegion === 'US' ||
      merged.defaultStoreRegion === 'EU' ||
      merged.defaultStoreRegion === 'CA'
        ? merged.defaultStoreRegion
        : 'GB',
    ngnPerGbp: Math.min(1000000, Math.max(1, Number(merged.ngnPerGbp ?? 2050))),
    usdPerGbp: Math.min(1000, Math.max(0.01, Number(merged.usdPerGbp ?? 1.28))),
    eurPerGbp: Math.min(1000, Math.max(0.01, Number(merged.eurPerGbp ?? 1.17))),
    cadPerGbp: Math.min(1000, Math.max(0.01, Number(merged.cadPerGbp ?? 1.74))),
    abandonedCartDelay1Hours: Math.max(0, Number(merged.abandonedCartDelay1Hours ?? 1)),
    abandonedCartDelay2Hours: Math.max(0, Number(merged.abandonedCartDelay2Hours ?? 24)),
    abandonedCartDelay3Hours: Math.max(0, Number(merged.abandonedCartDelay3Hours ?? 48)),
    abandonedCartEnabled: merged.abandonedCartEnabled !== false,
  };

  if (Array.isArray(merged.categories)) {
    payload.categories = merged.categories.slice(0, 30);
  }
  if (Array.isArray(merged.adminMenuOrder)) {
    payload.adminMenuOrder = merged.adminMenuOrder.slice(0, 15);
  }

  return payload;
}
