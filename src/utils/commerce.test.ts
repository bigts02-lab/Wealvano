import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDiscountAmount,
  calculateOrderTotals,
  calculateShippingFee,
  filterAndSortProducts,
  getEffectivePrice,
  isBannerActive,
  isProductVisibleToShopper,
  mergeCatalogProducts,
  resolveStoreCategories,
  slugify,
  validateDiscountCode,
} from './commerce';
import { DEFAULT_CATEGORIES } from '../data/catalogSeed';
import type { DiscountCode, Product, PromoBanner } from '../types/store';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    sku: 'WLV-W-01',
    name: 'Tailored Wool Blazer',
    slug: 'tailored-wool-blazer',
    category: 'women',
    subcategory: 'Tailoring',
    description: 'Clean single-breasted tailoring with structured shoulders.',
    price: 290,
    discountPrice: null,
    status: 'active',
    sizes: ['XS', 'S', 'M', 'L'],
    colorNames: ['Black', 'Charcoal'],
    colorHexes: ['#141414', '#3F3F46'],
    images: ['/img1.jpg'],
    stock: 12,
    featured: true,
    newArrival: true,
    popularity: 95,
  },
  {
    id: 'p2',
    sku: 'WLV-M-01',
    name: 'Tailored Wool Overcoat',
    slug: 'tailored-wool-overcoat',
    category: 'men',
    subcategory: 'Outerwear',
    description: 'Longline tailored coat with clean lapels.',
    price: 420,
    discountPrice: 340,
    status: 'active',
    sizes: ['M', 'L', 'XL'],
    colorNames: ['Charcoal'],
    colorHexes: ['#27272A'],
    images: ['/img2.jpg'],
    stock: 0,
    featured: true,
    newArrival: false,
    popularity: 88,
  },
  {
    id: 'p3',
    sku: 'WLV-G-01',
    name: 'Pleated Pinafore Dress',
    slug: 'pleated-pinafore-dress',
    category: 'girls',
    subcategory: 'Dresses',
    description: 'Classic pleated silhouette for everyday and special outings.',
    price: 95,
    discountPrice: null,
    status: 'draft',
    sizes: ['6Y', '8Y', '10Y'],
    colorNames: ['Black'],
    colorHexes: ['#111111'],
    images: ['/img3.jpg'],
    stock: 8,
    featured: false,
    newArrival: true,
    popularity: 70,
  },
];

test('getEffectivePrice uses discountPrice only when lower than regular price', () => {
  assert.equal(getEffectivePrice({ price: 290, discountPrice: null }), 290);
  assert.equal(getEffectivePrice({ price: 420, discountPrice: 340 }), 340);
});

test('isProductVisibleToShopper hides drafts and future-scheduled items', () => {
  const now = Date.parse('2026-06-15T12:00:00Z');
  assert.equal(isProductVisibleToShopper({ status: 'active' }, now), true);
  assert.equal(isProductVisibleToShopper({ status: 'draft' }, now), false);
  assert.equal(isProductVisibleToShopper({ status: 'scheduled', publishAt: '2026-07-01T00:00:00Z' }, now), false);
  assert.equal(isProductVisibleToShopper({ status: 'scheduled', publishAt: '2026-06-01T00:00:00Z' }, now), true);
});

test('isBannerActive enforces enabled flag, placement, and start/end dates', () => {
  const now = Date.parse('2026-06-15T12:00:00Z');
  const banner: PromoBanner = {
    id: 'b1',
    headline: 'Summer Tailoring',
    description: 'Collection 01',
    buttonText: 'Shop Now',
    buttonTarget: '/shop',
    desktopImage: '/d.jpg',
    mobileImage: '/m.jpg',
    transition: 'fade',
    placement: 'shop',
    startDate: '2026-06-01',
    endDate: '2026-06-30',
    displayOrder: 1,
    enabled: true,
  };
  assert.equal(isBannerActive(banner, 'shop', now), true);
  assert.equal(isBannerActive(banner, 'home', now), false);
  assert.equal(isBannerActive({ ...banner, enabled: false }, 'shop', now), false);
  assert.equal(isBannerActive({ ...banner, endDate: '2026-06-10' }, 'shop', now), false);
});

test('filterAndSortProducts hides drafts from shoppers and includes them for admin', () => {
  const shopperVisible = filterAndSortProducts(sampleProducts, {
    category: 'all',
    searchQuery: '',
    size: 'all',
    color: 'all',
    availability: 'all',
    maxPrice: null,
    sortBy: 'price_asc',
  });
  assert.deepEqual(shopperVisible.map((p) => p.id), ['p1', 'p2']);

  const adminVisible = filterAndSortProducts(
    sampleProducts,
    {
      category: 'all',
      searchQuery: '',
      size: 'all',
      color: 'all',
      availability: 'in_stock',
      maxPrice: null,
      sortBy: 'price_asc',
    },
    true
  );
  assert.deepEqual(adminVisible.map((p) => p.id), ['p3', 'p1']);
});

test('validateDiscountCode supports expiry, category scope, and customer email restriction', () => {
  const now = Date.parse('2026-06-15T12:00:00Z');
  const catCode: DiscountCode = {
    id: 'WOMEN20',
    code: 'WOMEN20',
    type: 'percentage',
    value: 20,
    minOrderAmount: 50,
    active: true,
    scope: 'category',
    targetValue: 'women',
    startsAt: '2026-06-01',
    endsAt: '2026-06-30',
  };
  const amt = calculateDiscountAmount(390, catCode, {
    items: [
      { productId: 'p1', sku: 'WLV-W-01', name: 'Blazer', price: 290, quantity: 1, size: 'M', colorName: 'Black', image: '/1.jpg', maxStock: 5 },
      { productId: 'p2', sku: 'WLV-M-01', name: 'Coat', price: 100, quantity: 1, size: 'L', colorName: 'Black', image: '/2.jpg', maxStock: 5 },
    ],
    products: sampleProducts,
    nowMs: now,
  });
  assert.equal(amt, 58); // 20% of 290 only!

  const expired = validateDiscountCode({ ...catCode, endsAt: '2026-06-10' }, 390, { nowMs: now });
  assert.equal(expired.valid, false);
});

test('calculateShippingFee applies free threshold for standard shipping only', () => {
  const rates = { standardShippingRate: 12, expressShippingRate: 24, freeShippingThreshold: 250 };
  assert.equal(calculateShippingFee(200, 'standard', rates), 12);
  assert.equal(calculateShippingFee(250, 'standard', rates), 0);
  assert.equal(calculateShippingFee(300, 'express', rates), 24);
});

test('calculateOrderTotals combines subtotal, discount, and shipping accurately', () => {
  const totals = calculateOrderTotals({
    items: [
      {
        productId: 'p1',
        sku: 'WLV-W-01',
        name: 'Tailored Wool Blazer',
        price: 200,
        quantity: 1,
        size: 'M',
        colorName: 'Black',
        image: '/img1.jpg',
        maxStock: 10,
      },
    ],
    discount: {
      id: 'SAVE20',
      code: 'SAVE20',
      type: 'fixed',
      value: 20,
      minOrderAmount: 50,
      active: true,
    },
    shippingMethod: 'standard',
    rates: { standardShippingRate: 12, expressShippingRate: 24, freeShippingThreshold: 250 },
  });
  assert.deepEqual(totals, {
    subtotal: 200,
    discountAmount: 20,
    shippingFee: 12,
    taxAmount: 0,
    total: 192,
  });

  const taxedTotals = calculateOrderTotals({
    items: [
      {
        productId: 'p1',
        sku: 'WLV-W-01',
        name: 'Tailored Wool Blazer',
        price: 200,
        quantity: 1,
        size: 'M',
        colorName: 'Black',
        image: '/img1.jpg',
        maxStock: 10,
      },
    ],
    discount: null,
    shippingMethod: 'standard',
    rates: { standardShippingRate: 12, expressShippingRate: 24, freeShippingThreshold: 250 },
    taxRatePercent: 7.5,
  });
  assert.deepEqual(taxedTotals, {
    subtotal: 200,
    discountAmount: 0,
    shippingFee: 12,
    taxAmount: 15,
    total: 227,
  });
});

test('slugify normalizes product names to URL-safe slugs', () => {
  assert.equal(slugify('WEALVANO Tailored Wool Coat 01'), 'wealvano-tailored-wool-coat-01');
});

test('mergeCatalogProducts preserves unseeded starter products when a new product is added before full seed', () => {
  const customProduct: Product = {
    ...sampleProducts[0],
    id: 'wlv-custom-1',
    sku: 'WLV-C-01',
    name: 'Linen Studio Coat',
    slug: 'linen-studio-coat',
  };
  const editedDefault: Product = {
    ...sampleProducts[1],
    name: 'Edited Wool Overcoat',
  };
  const merged = mergeCatalogProducts([customProduct, editedDefault], sampleProducts, false);
  assert.equal(merged.length, 4);
  assert.equal(merged[0].id, 'wlv-custom-1');
  assert.equal(merged.find((p) => p.id === 'p2')?.name, 'Edited Wool Overcoat');
  assert.equal(merged.find((p) => p.id === 'p3')?.id, 'p3');

  const seededOnly = mergeCatalogProducts([customProduct], sampleProducts, true);
  assert.deepEqual(seededOnly.map((p) => p.id), ['wlv-custom-1']);
});

test('resolveStoreCategories applies legacy banner fields and preserves custom categories sorted by order', () => {
  const legacyResolved = resolveStoreCategories(
    {
      womenBannerImage: '/custom-women.jpg',
      womenBannerDescription: 'Updated women copy',
    },
    DEFAULT_CATEGORIES
  );
  assert.equal(legacyResolved.find((c) => c.key === 'women')?.image, '/custom-women.jpg');
  assert.equal(legacyResolved.find((c) => c.key === 'women')?.description, 'Updated women copy');

  const customResolved = resolveStoreCategories(
    {
      categories: [
        {
          id: 'cat-acc',
          key: 'Accessories & Bags',
          label: 'Accessories',
          description: 'Everyday leather goods.',
          image: '/acc.jpg',
          enabled: true,
          displayOrder: 1,
        },
        ...DEFAULT_CATEGORIES.map((c, idx) => ({ ...c, displayOrder: idx + 2 })),
      ],
    },
    DEFAULT_CATEGORIES
  );
  assert.equal(customResolved[0].key, 'accessories-bags');
  assert.equal(customResolved[0].label, 'Accessories');
  assert.equal(customResolved.length, 5);

  const imagelessResolved = resolveStoreCategories(
    {
      categories: [
        {
          id: 'footwear',
          key: 'footwear',
          label: 'Footwear',
          description: 'Clean everyday footwear.',
          image: '',
          enabled: true,
          displayOrder: 1,
        },
      ],
    },
    DEFAULT_CATEGORIES
  );
  assert.equal(imagelessResolved[0].image, '');
});
