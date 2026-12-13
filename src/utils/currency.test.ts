import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertGbpAmount,
  detectRegionFromCountry,
  detectRegionFromSignals,
  formatMoney,
  resolveProductRegionPrices,
} from './currency';

test('resolveProductRegionPrices uses explicit Naira price when set for NG store', () => {
  const result = resolveProductRegionPrices(
    { price: 290, discountPrice: 240, priceNgn: 420000, discountPriceNgn: 365000 },
    'NG',
    { ngnPerGbp: 2000 }
  );
  assert.deepEqual(result, {
    currency: 'NGN',
    regularPrice: 420000,
    effectivePrice: 365000,
    hasDiscount: true,
  });
});

test('resolveProductRegionPrices converts from GBP using configured exchange rate when explicit NGN price is absent', () => {
  const result = resolveProductRegionPrices(
    { price: 200, discountPrice: null, priceNgn: null, discountPriceNgn: null },
    'NG',
    { ngnPerGbp: 2100 }
  );
  assert.deepEqual(result, {
    currency: 'NGN',
    regularPrice: 420000,
    effectivePrice: 420000,
    hasDiscount: false,
  });
});

test('convertGbpAmount and formatMoney format NGN, GBP, USD, EUR, and CAD cleanly', () => {
  assert.equal(formatMoney(420000, 'NGN'), '₦420,000');
  assert.equal(formatMoney(290, 'GBP'), '£290');
  assert.equal(formatMoney(convertGbpAmount(100, 'US', { usdPerGbp: 1.3 }), 'USD'), '$130');
  assert.equal(formatMoney(convertGbpAmount(100, 'EU', { eurPerGbp: 1.15 }), 'EUR'), '€115');
  assert.equal(formatMoney(convertGbpAmount(100, 'CA', { cadPerGbp: 1.75 }), 'CAD'), 'CA$175');
});

test('detectRegionFromCountry and detectRegionFromSignals resolve Nigeria, UK, US, Europe, and Canada', () => {
  assert.equal(detectRegionFromCountry('Nigeria'), 'NG');
  assert.equal(detectRegionFromCountry('NG'), 'NG');
  assert.equal(detectRegionFromCountry('United Kingdom'), 'GB');
  assert.equal(detectRegionFromCountry('USA'), 'US');
  assert.equal(detectRegionFromCountry('Canada'), 'CA');
  assert.equal(detectRegionFromCountry('France'), 'EU');

  assert.equal(detectRegionFromSignals({ timeZone: 'Africa/Lagos' }), 'NG');
  assert.equal(detectRegionFromSignals({ timeZone: 'Europe/London' }), 'GB');
  assert.equal(detectRegionFromSignals({ locale: 'en-US' }), 'US');
  assert.equal(detectRegionFromSignals({ countryCode: 'NG', timeZone: 'Europe/London' }), 'NG');
});
