import type {
  BannerPlacement,
  CartItem,
  CategoryKey,
  DiscountCode,
  Product,
  PromoBanner,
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
