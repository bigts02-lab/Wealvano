import type { Product, SiteSettings, StoreCurrencyCode, StoreRegionKey } from '../types/store';

export interface StoreRegionMeta {
  region: StoreRegionKey;
  label: string;
  shortLabel: string;
  currency: StoreCurrencyCode;
  symbol: string;
  defaultRatePerGbp: number;
}

export const DEFAULT_FX_RATES = {
  ngnPerGbp: 2050,
  usdPerGbp: 1.28,
  eurPerGbp: 1.18,
  cadPerGbp: 1.78,
} as const;

export const STORE_REGIONS: Record<StoreRegionKey, StoreRegionMeta> = {
  NG: {
    region: 'NG',
    label: 'Nigeria Store',
    shortLabel: 'Nigeria',
    currency: 'NGN',
    symbol: '₦',
    defaultRatePerGbp: DEFAULT_FX_RATES.ngnPerGbp,
  },
  GB: {
    region: 'GB',
    label: 'United Kingdom Store',
    shortLabel: 'United Kingdom',
    currency: 'GBP',
    symbol: '£',
    defaultRatePerGbp: 1,
  },
  US: {
    region: 'US',
    label: 'United States Store',
    shortLabel: 'United States',
    currency: 'USD',
    symbol: '$',
    defaultRatePerGbp: DEFAULT_FX_RATES.usdPerGbp,
  },
  EU: {
    region: 'EU',
    label: 'Europe Store',
    shortLabel: 'Europe',
    currency: 'EUR',
    symbol: '€',
    defaultRatePerGbp: DEFAULT_FX_RATES.eurPerGbp,
  },
  CA: {
    region: 'CA',
    label: 'Canada Store',
    shortLabel: 'Canada',
    currency: 'CAD',
    symbol: 'CA$',
    defaultRatePerGbp: DEFAULT_FX_RATES.cadPerGbp,
  },
};

export const STORE_REGION_LIST: StoreRegionMeta[] = [
  STORE_REGIONS.NG,
  STORE_REGIONS.GB,
  STORE_REGIONS.US,
  STORE_REGIONS.EU,
  STORE_REGIONS.CA,
];

export type FxRatesConfig = Partial<
  Pick<SiteSettings, 'ngnPerGbp' | 'usdPerGbp' | 'eurPerGbp' | 'cadPerGbp'>
>;

export function isValidStoreRegion(value: unknown): value is StoreRegionKey {
  return value === 'NG' || value === 'GB' || value === 'US' || value === 'EU' || value === 'CA';
}

export function getExchangeRateForRegion(
  region: StoreRegionKey,
  rates?: FxRatesConfig
): number {
  switch (region) {
    case 'NG':
      return typeof rates?.ngnPerGbp === 'number' && rates.ngnPerGbp > 0
        ? rates.ngnPerGbp
        : DEFAULT_FX_RATES.ngnPerGbp;
    case 'US':
      return typeof rates?.usdPerGbp === 'number' && rates.usdPerGbp > 0
        ? rates.usdPerGbp
        : DEFAULT_FX_RATES.usdPerGbp;
    case 'EU':
      return typeof rates?.eurPerGbp === 'number' && rates.eurPerGbp > 0
        ? rates.eurPerGbp
        : DEFAULT_FX_RATES.eurPerGbp;
    case 'CA':
      return typeof rates?.cadPerGbp === 'number' && rates.cadPerGbp > 0
        ? rates.cadPerGbp
        : DEFAULT_FX_RATES.cadPerGbp;
    case 'GB':
    default:
      return 1;
  }
}

export function convertGbpAmount(
  gbpAmount: number,
  region: StoreRegionKey,
  rates?: FxRatesConfig
): number {
  if (!Number.isFinite(gbpAmount) || gbpAmount <= 0) return 0;
  const rate = getExchangeRateForRegion(region, rates);
  if (region === 'NG') {
    return Math.round(gbpAmount * rate);
  }
  return Number((gbpAmount * rate).toFixed(2));
}

export function resolveProductRegionPrices(
  product: Pick<Product, 'price' | 'discountPrice' | 'priceNgn' | 'discountPriceNgn'>,
  region: StoreRegionKey,
  rates?: FxRatesConfig
): {
  currency: StoreCurrencyCode;
  regularPrice: number;
  effectivePrice: number;
  hasDiscount: boolean;
} {
  const meta = STORE_REGIONS[region];
  if (region === 'NG') {
    const hasExplicitNgn = typeof product.priceNgn === 'number' && product.priceNgn > 0;
    const regularPrice = hasExplicitNgn
      ? Math.round(product.priceNgn as number)
      : convertGbpAmount(product.price, 'NG', rates);

    let effectivePrice = regularPrice;
    if (
      hasExplicitNgn &&
      typeof product.discountPriceNgn === 'number' &&
      product.discountPriceNgn >= 0 &&
      product.discountPriceNgn < regularPrice
    ) {
      effectivePrice = Math.round(product.discountPriceNgn);
    } else if (
      !hasExplicitNgn &&
      typeof product.discountPrice === 'number' &&
      product.discountPrice >= 0 &&
      product.discountPrice < product.price
    ) {
      effectivePrice = convertGbpAmount(product.discountPrice, 'NG', rates);
    }

    return {
      currency: 'NGN',
      regularPrice,
      effectivePrice,
      hasDiscount: effectivePrice < regularPrice,
    };
  }

  const regularPrice = convertGbpAmount(product.price, region, rates);
  const hasGbpDiscount =
    typeof product.discountPrice === 'number' &&
    product.discountPrice >= 0 &&
    product.discountPrice < product.price;
  const effectivePrice = hasGbpDiscount
    ? convertGbpAmount(product.discountPrice as number, region, rates)
    : regularPrice;

  return {
    currency: meta.currency,
    regularPrice,
    effectivePrice,
    hasDiscount: effectivePrice < regularPrice,
  };
}

export function formatMoney(amount: number, currency: string = 'GBP'): string {
  const normalized = currency.toUpperCase();
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  if (normalized === 'NGN') {
    return `₦${Math.round(safeAmount).toLocaleString('en-US')}`;
  }

  const symbolMap: Record<string, string> = {
    GBP: '£',
    USD: '$',
    EUR: '€',
    CAD: 'CA$',
  };
  const symbol = symbolMap[normalized] || '£';
  const rounded = Number(safeAmount.toFixed(2));
  const hasDecimals = Math.abs(rounded % 1) > 0.001;

  return `${symbol}${rounded.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

const EU_COUNTRY_CODES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
  'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'NO',
]);

const EU_COUNTRY_NAMES = [
  'france', 'germany', 'italy', 'spain', 'netherlands', 'belgium',
  'ireland', 'portugal', 'austria', 'switzerland', 'sweden', 'denmark',
  'norway', 'finland', 'greece', 'poland', 'europe',
];

const CA_TIMEZONES = new Set([
  'America/Toronto', 'America/Vancouver', 'America/Edmonton',
  'America/Winnipeg', 'America/Halifax', 'America/St_Johns',
  'America/Regina', 'America/Montreal',
]);

export function detectRegionFromCountry(input?: string | null): StoreRegionKey | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();

  if (upper === 'NG' || upper === 'NGA') return 'NG';
  if (upper === 'GB' || upper === 'UK' || upper === 'GBR') return 'GB';
  if (upper === 'US' || upper === 'USA') return 'US';
  if (upper === 'CA' || upper === 'CAN') return 'CA';
  if (upper === 'EU' || EU_COUNTRY_CODES.has(upper)) return 'EU';

  const lower = raw.toLowerCase();
  if (lower.includes('nigeria') || lower.includes('lagos') || lower.includes('abuja')) return 'NG';
  if (
    lower.includes('united kingdom') ||
    lower === 'uk' ||
    lower.includes('great britain') ||
    lower.includes('britain') ||
    lower.includes('england') ||
    lower.includes('scotland') ||
    lower.includes('wales') ||
    lower.includes('london')
  ) {
    return 'GB';
  }
  if (
    lower.includes('united states') ||
    lower === 'usa' ||
    lower === 'u.s.' ||
    lower.includes('america')
  ) {
    return 'US';
  }
  if (lower.includes('canada') || lower.includes('toronto') || lower.includes('vancouver')) {
    return 'CA';
  }
  if (EU_COUNTRY_NAMES.some((name) => lower.includes(name))) {
    return 'EU';
  }
  return null;
}

export function detectRegionFromSignals(signals: {
  countryCode?: string | null;
  countryName?: string | null;
  timeZone?: string | null;
  locale?: string | null;
}): StoreRegionKey | null {
  const fromCode = detectRegionFromCountry(signals.countryCode);
  if (fromCode) return fromCode;

  const fromName = detectRegionFromCountry(signals.countryName);
  if (fromName) return fromName;

  const tz = (signals.timeZone || '').trim();
  if (tz) {
    if (tz === 'Africa/Lagos') return 'NG';
    if (tz === 'Europe/London') return 'GB';
    if (CA_TIMEZONES.has(tz)) return 'CA';
    if (tz.startsWith('Europe/')) return 'EU';
    if (
      tz.startsWith('America/New_York') ||
      tz.startsWith('America/Chicago') ||
      tz.startsWith('America/Denver') ||
      tz.startsWith('America/Los_Angeles') ||
      tz.startsWith('America/Phoenix') ||
      tz.startsWith('Pacific/Honolulu') ||
      tz.startsWith('America/Anchorage')
    ) {
      return 'US';
    }
  }

  const locale = (signals.locale || '').trim();
  if (locale.includes('-') || locale.includes('_')) {
    const parts = locale.split(/[-_]/);
    const regionPart = parts[parts.length - 1];
    const fromLocale = detectRegionFromCountry(regionPart);
    if (fromLocale) return fromLocale;
  }

  return null;
}

export function getRegionCurrency(region: StoreRegionKey): StoreCurrencyCode {
  return STORE_REGIONS[region].currency;
}
