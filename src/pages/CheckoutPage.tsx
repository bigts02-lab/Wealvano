import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ExternalLink,
  Globe,
  Landmark,
  Lock,
  ShieldCheck,
  Truck,
  Wallet,
  Zap,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useStore } from '../context/StoreContext';
import type { DiscountCode, OrderRecord, PublicPaymentMethods } from '../types/store';
import {
  calculateOrderTotals,
  generateOrderNumber,
  validateDiscountCode,
} from '../utils/commerce';
import {
  detectRegionFromCountry,
  formatMoney,
  STORE_REGIONS,
} from '../utils/currency';
import { buildTransactionalEmailPayload } from '../utils/emailTemplates';
import { ResilientImage } from '../components/ResilientImage';
import { StoreRegionPicker } from '../components/StoreRegionPicker';

export function CheckoutPage() {
  const {
    cart,
    products,
    user,
    signInWithGoogle,
    siteSettings,
    clearCart,
    navigate,
    showToast,
    trackEvent,
    activeStoreName,
    activeStore,
    storeRegion,
    setStoreRegion,
    reportShippingCountry,
    convertGbpToStore,
    formatStoreAmount,
    resolveCartItemPrice,
  } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [shippingCountry, setShippingCountry] = useState(
    () => STORE_REGIONS[storeRegion]?.shortLabel || 'United Kingdom'
  );
  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express'>('standard');

  const [deliveryPickerOpen, setDeliveryPickerOpen] = useState(false);
  const [paymentPickerOpen, setPaymentPickerOpen] = useState(false);
  const deliveryPickerRef = useRef<HTMLDivElement | null>(null);
  const paymentPickerRef = useRef<HTMLDivElement | null>(null);

  const [discountInput, setDiscountInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<DiscountCode | null>(null);
  const [discountFeedback, setDiscountFeedback] = useState<string | null>(null);

  const [paymentMethods, setPaymentMethods] = useState<PublicPaymentMethods | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>('bank_transfer');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const trackedStartRef = useRef(false);

  const [confirmedOrder, setConfirmedOrder] = useState<{
    order: Omit<OrderRecord, 'id' | 'createdAt' | 'updatedAt'>;
    serverMessage: string;
    authorizationUrl?: string;
    bankInstructions?: PublicPaymentMethods['bankTransfer'];
    customInstructions?: { name: string; accountDetails?: string; instructions?: string };
  } | null>(null);

  useEffect(() => {
    if (cart.length > 0 && !trackedStartRef.current) {
      trackedStartRef.current = true;
      trackEvent({ eventType: 'checkout_start', path: '/checkout' });
    }
  }, [cart.length, trackEvent]);

  // Dismiss custom selector pickers on outside click or Escape
  useEffect(() => {
    if (!deliveryPickerOpen && !paymentPickerOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (deliveryPickerOpen && deliveryPickerRef.current && !deliveryPickerRef.current.contains(target)) {
        setDeliveryPickerOpen(false);
      }
      if (paymentPickerOpen && paymentPickerRef.current && !paymentPickerRef.current.contains(target)) {
        setPaymentPickerOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDeliveryPickerOpen(false);
        setPaymentPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [deliveryPickerOpen, paymentPickerOpen]);

  useEffect(() => {
    if (user) {
      if (!customerName && user.displayName) setCustomerName(user.displayName);
      if (!customerEmail && user.email) setCustomerEmail(user.email);
      void (async () => {
        try {
          const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'profile'));
          if (privSnap.exists()) {
            const d = privSnap.data();
            if (d.addressLine1 && !shippingAddress) setShippingAddress(String(d.addressLine1));
            if (d.city && !shippingCity) setShippingCity(String(d.city));
            if (d.postalCode && !shippingPostalCode) setShippingPostalCode(String(d.postalCode));
            if (d.country) {
              const savedCountry = String(d.country);
              setShippingCountry(savedCountry);
              reportShippingCountry(savedCountry);
            }
          }
        } catch {
          // ignore prefill failures
        }
      })();
    }
  }, [user, reportShippingCountry]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/payments/methods');
        if (res.ok) {
          const data = (await res.json()) as PublicPaymentMethods;
          setPaymentMethods(data);
          if (data.paystack.enabled && storeRegion === 'NG') setSelectedProvider('paystack');
          else if (data.stripe.enabled) setSelectedProvider('stripe');
          else if (data.paystack.enabled) setSelectedProvider('paystack');
          else if (data.paypal.enabled) setSelectedProvider('paypal');
          else if (data.bankTransfer.enabled) setSelectedProvider('bank_transfer');
          else if (data.customMethods && data.customMethods.length > 0) {
            setSelectedProvider(`custom:${data.customMethods[0].id}`);
          } else {
            setSelectedProvider('bank_transfer');
          }
        }
      } catch {
        // ignore
      }
    })();
  }, [storeRegion]);

  // Convert cart items & rates into active regional currency
  const localizedCart = useMemo(
    () =>
      cart.map((item) => ({
        ...item,
        price: resolveCartItemPrice(item),
      })),
    [cart, resolveCartItemPrice]
  );

  const rates = useMemo(
    () => ({
      standardShippingRate: convertGbpToStore(siteSettings.standardShippingRate ?? 12),
      expressShippingRate: convertGbpToStore(siteSettings.expressShippingRate ?? 24),
      freeShippingThreshold: convertGbpToStore(siteSettings.freeShippingThreshold ?? 250),
    }),
    [
      convertGbpToStore,
      siteSettings.standardShippingRate,
      siteSettings.expressShippingRate,
      siteSettings.freeShippingThreshold,
    ]
  );

  const taxRatePercent =
    typeof siteSettings.taxRatePercent === 'number' && siteSettings.taxRatePercent > 0
      ? Math.min(50, siteSettings.taxRatePercent)
      : 0;
  const taxLabel = siteSettings.taxLabel?.trim() || 'VAT';

  const totals = calculateOrderTotals({
    items: localizedCart,
    discount: appliedDiscount,
    shippingMethod,
    rates,
    taxRatePercent,
    currency: activeStore.currency,
    products,
    customerEmail,
  });

  const countryMismatchRegion = useMemo(() => {
    const matched = detectRegionFromCountry(shippingCountry);
    return matched && matched !== storeRegion ? matched : null;
  }, [shippingCountry, storeRegion]);

  const deliveryOptions = useMemo(
    () => [
      {
        id: 'standard' as const,
        title: 'Standard Delivery',
        subtitle: `3–5 business days (Free over ${formatStoreAmount(rates.freeShippingThreshold)})`,
        priceLabel:
          totals.subtotal - totals.discountAmount >= rates.freeShippingThreshold
            ? 'Free'
            : formatStoreAmount(rates.standardShippingRate),
        icon: Truck,
      },
      {
        id: 'express' as const,
        title: 'Express Courier',
        subtitle: '1–2 business days · Priority dispatched tracking',
        priceLabel: formatStoreAmount(rates.expressShippingRate),
        icon: Zap,
      },
    ],
    [rates, totals.subtotal, totals.discountAmount, formatStoreAmount]
  );

  const activeDeliveryOption =
    deliveryOptions.find((o) => o.id === shippingMethod) || deliveryOptions[0];

  const paymentOptions = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      subtitle: string;
      icon: typeof CreditCard;
    }> = [];

    if (paymentMethods?.stripe.enabled) {
      list.push({
        id: 'stripe',
        title: 'Card Payment (Stripe)',
        subtitle: `Verified Stripe PaymentIntent (${paymentMethods.stripe.mode} mode)`,
        icon: CreditCard,
      });
    }
    if (paymentMethods?.paystack.enabled) {
      list.push({
        id: 'paystack',
        title: 'Paystack Checkout',
        subtitle: `Cards, bank & transfer via Paystack (${paymentMethods.paystack.mode} mode)`,
        icon: Globe,
      });
    }
    if (paymentMethods?.paypal.enabled) {
      list.push({
        id: 'paypal',
        title: 'PayPal',
        subtitle: `Authorize payment via PayPal (${paymentMethods.paypal.mode} mode)`,
        icon: Wallet,
      });
    }
    if (paymentMethods?.bankTransfer.enabled ?? true) {
      list.push({
        id: 'bank_transfer',
        title: 'Bank Transfer / Direct Invoice',
        subtitle: 'Receives bank transfer details immediately after order confirmation',
        icon: Landmark,
      });
    }
    if (paymentMethods?.customMethods && paymentMethods.customMethods.length > 0) {
      paymentMethods.customMethods.forEach((m) => {
        if (!m.enabled) return;
        list.push({
          id: `custom:${m.id}`,
          title: m.name,
          subtitle: m.description || 'Complete payment using this method',
          icon: Wallet,
        });
      });
    }
    return list;
  }, [paymentMethods]);

  const activePaymentOption =
    paymentOptions.find((p) => p.id === selectedProvider) || paymentOptions[0];

  const handleApplyDiscount = async () => {
    const code = discountInput.trim().toUpperCase();
    setDiscountFeedback(null);
    if (!code) return;
    if (!/^[a-zA-Z0-9_-]+$/.test(code)) {
      setDiscountFeedback('Invalid discount code format.');
      return;
    }

    try {
      const snap = await getDoc(doc(db, 'discountCodes', code));
      if (!snap.exists()) {
        setAppliedDiscount(null);
        setDiscountFeedback('Discount code not found.');
        return;
      }
      const data = snap.data() as Omit<DiscountCode, 'id'>;
      const localizedMinOrder = convertGbpToStore(data.minOrderAmount || 0);
      const localizedDiscountValue =
        data.type === 'fixed' ? convertGbpToStore(data.value || 0) : data.value;

      const fullCode: DiscountCode = {
        ...data,
        id: snap.id,
        minOrderAmount: localizedMinOrder,
        value: localizedDiscountValue,
      };
      const check = validateDiscountCode(fullCode, totals.subtotal, {
        items: localizedCart,
        products,
        customerEmail,
      });
      if (!check.valid) {
        setAppliedDiscount(null);
        setDiscountFeedback(check.reason || 'This discount code is not applicable.');
        return;
      }
      setAppliedDiscount(fullCode);
      setDiscountFeedback(`Applied ${code}`);
    } catch {
      setDiscountFeedback('Unable to verify discount code right now.');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (cart.length === 0) {
      setErrorMsg('Your shopping bag is empty.');
      return;
    }
    if (
      !customerName.trim() ||
      !customerEmail.trim() ||
      !shippingAddress.trim() ||
      !shippingCity.trim() ||
      !shippingPostalCode.trim() ||
      !shippingCountry.trim()
    ) {
      setErrorMsg('Please complete all required delivery details.');
      return;
    }

    setSubmitting(true);
    const orderNumber = generateOrderNumber();
    const orderId = `${orderNumber.toLowerCase()}-${Date.now()}`;

    try {
      const payRes = await fetch('/api/payments/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
          orderNumber,
          amount: totals.total,
          currency: activeStore.currency,
          customerEmail: customerEmail.trim(),
        }),
      });

      const payData = (await payRes.json()) as {
        ok?: boolean;
        error?: string;
        paymentStatus?: 'awaiting_payment' | 'paid';
        paymentReference?: string;
        authorizationUrl?: string;
        instructions?: PublicPaymentMethods['bankTransfer'];
        customInstructions?: { name: string; accountDetails?: string; instructions?: string };
        message?: string;
      };

      if (!payRes.ok || !payData.ok) {
        setErrorMsg(payData.error || 'Payment initialization failed. Please check payment details.');
        setSubmitting(false);
        return;
      }

      const orderPayload = {
        orderNumber: orderNumber.slice(0, 40),
        userId: user ? user.uid : 'guest',
        customerEmail: customerEmail.trim().slice(0, 160),
        customerName: customerName.trim().slice(0, 120),
        shippingAddress: shippingAddress.trim().slice(0, 300),
        shippingCity: shippingCity.trim().slice(0, 80),
        shippingPostalCode: shippingPostalCode.trim().slice(0, 30),
        shippingCountry: shippingCountry.trim().slice(0, 80),
        shippingMethod,
        items: localizedCart.map((i) => ({
          productId: i.productId,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
          size: i.size,
          colorName: i.colorName,
          image: i.image,
        })),
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        taxAmount: totals.taxAmount,
        taxRatePercent,
        discountAmount: totals.discountAmount,
        ...(appliedDiscount ? { discountCode: appliedDiscount.code.slice(0, 32) } : {}),
        total: totals.total,
        currency: activeStore.currency,
        storeRegion,
        paymentProvider: selectedProvider.slice(0, 40),
        paymentStatus: payData.paymentStatus || 'awaiting_payment',
        ...(payData.paymentReference
          ? { paymentReference: payData.paymentReference.slice(0, 120) }
          : {}),
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'orders', orderId), orderPayload);
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, 'orders');
      }

      trackEvent({
        eventType: 'purchase',
        path: '/checkout',
        value: totals.total,
      });

      if (user && user.emailVerified) {
        void deleteDoc(doc(db, 'abandonedCarts', user.uid)).catch(() => {});
      }

      const emailPayload = buildTransactionalEmailPayload({
        kind: 'order_confirmation',
        customerName: customerName.trim(),
        order: { ...orderPayload, id: orderId },
        storeName: activeStoreName,
        supportEmail: siteSettings.storeSupportEmail,
        taxLabel,
        socialLinks: siteSettings.socialLinks,
        baseUrl: window.location.origin,
      });
      void fetch('/api/emails/transactional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: customerEmail.trim(),
          subject: emailPayload.subject,
          html: emailPayload.html,
        }),
      }).catch(() => {});

      clearCart();
      setConfirmedOrder({
        order: orderPayload,
        serverMessage: payData.message || 'Order recorded.',
        authorizationUrl: payData.authorizationUrl,
        bankInstructions: payData.instructions,
        customInstructions: payData.customInstructions,
      });
      showToast(`Order ${orderNumber} recorded`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    const { order, serverMessage, authorizationUrl, bankInstructions, customInstructions } = confirmedOrder;
    const ordCur = order.currency || 'GBP';
    return (
      <div className="bg-white text-neutral-950 pt-28 pb-24 min-h-screen px-6 sm:px-10">
        <div className="max-w-2xl mx-auto border border-neutral-200 p-8 sm:p-12">
          <div className="flex items-center gap-3 text-neutral-950 mb-4">
            <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
            <p className="text-xs tracking-[0.22em] uppercase">{activeStoreName} · Order Confirmation</p>
          </div>

          <h1 className="font-editorial text-3xl sm:text-4xl mb-3">
            Order {order.orderNumber} Recorded
          </h1>
          <p className="text-sm text-neutral-600 leading-relaxed mb-6">{serverMessage}</p>

          <div className="bg-neutral-50 border border-neutral-200 p-5 space-y-2 text-sm mb-8">
            <div className="flex justify-between">
              <span className="text-neutral-500">Order Status</span>
              <span className="uppercase tracking-[0.12em] text-xs font-medium">{order.status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Payment Status</span>
              <span className="uppercase tracking-[0.12em] text-xs font-medium">
                {order.paymentStatus.replace('_', ' ')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Delivery Method</span>
              <span className="uppercase tracking-[0.12em] text-xs font-medium">
                {order.shippingMethod || 'standard'}
              </span>
            </div>
            {order.paymentReference && (
              <div className="flex justify-between">
                <span className="text-neutral-500">Payment Reference</span>
                <span className="font-mono text-xs">{order.paymentReference}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-neutral-500">Delivery To</span>
              <span className="text-right">
                {order.customerName}, {order.shippingAddress}, {order.shippingCity}{' '}
                {order.shippingPostalCode}, {order.shippingCountry}
              </span>
            </div>
          </div>

          {bankInstructions && (
            <div className="border border-neutral-950 p-5 mb-8 space-y-2 text-sm">
              <p className="text-xs tracking-[0.18em] uppercase font-semibold">
                Bank Transfer Instructions
              </p>
              <p>Account Name: {bankInstructions.accountName}</p>
              <p>Bank: {bankInstructions.bankName}</p>
              <p>Reference: {order.orderNumber} ({order.paymentReference})</p>
              <p className="text-xs text-neutral-600 pt-1">{bankInstructions.instructions}</p>
            </div>
          )}

          {customInstructions && (
            <div className="border border-neutral-950 p-5 mb-8 space-y-2 text-sm">
              <p className="text-xs tracking-[0.18em] uppercase font-semibold">
                {customInstructions.name} Instructions
              </p>
              {customInstructions.accountDetails && (
                <p className="font-mono text-xs">{customInstructions.accountDetails}</p>
              )}
              {order.paymentReference && (
                <p>Reference: {order.orderNumber} ({order.paymentReference})</p>
              )}
              {customInstructions.instructions && (
                <p className="text-xs text-neutral-600 pt-1">{customInstructions.instructions}</p>
              )}
            </div>
          )}

          {authorizationUrl && (
            <div className="mb-8">
              <a
                href={authorizationUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-neutral-950 text-white text-xs tracking-[0.2em] uppercase"
              >
                <span>Complete Payment Authorization</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          )}

          <div className="border-t border-neutral-200 pt-6 mb-8 space-y-3">
            {order.items.map((item, idx) => {
              const matchedProd = products.find((p) => p.id === item.productId);
              const thumb = item.image || matchedProd?.images[0] || '';
              return (
                <div key={idx} className="flex items-center justify-between gap-4 text-sm">
                  <button
                    type="button"
                    onClick={() => navigate(`/product/${matchedProd?.slug || item.productId}`)}
                    className="flex items-center gap-3 text-left min-w-0 group"
                  >
                    <div className="w-11 aspect-[3/4] bg-[#F4F4F4] overflow-hidden shrink-0">
                      <ResilientImage
                        src={thumb}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="truncate group-hover:underline underline-offset-4">
                      {item.name} ({item.size}, {item.colorName}) × {item.quantity}
                    </span>
                  </button>
                  <span className="tabular-nums shrink-0">
                    {formatMoney(item.price * item.quantity, ordCur)}
                  </span>
                </div>
              );
            })}
            <div className="border-t border-neutral-200 pt-3 space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between text-neutral-600">
                <span>Shipping</span>
                <span>{order.shippingFee === 0 ? 'Free' : formatMoney(order.shippingFee, ordCur)}</span>
              </div>
              {(order.taxAmount ?? 0) > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>
                    {taxLabel} {order.taxRatePercent ? `(${order.taxRatePercent}%)` : ''}
                  </span>
                  <span>{formatMoney(order.taxAmount || 0, ordCur)}</span>
                </div>
              )}
              <div className="flex justify-between font-medium text-base pt-2 border-t border-neutral-200">
                <span>Total ({ordCur})</span>
                <span>{formatMoney(order.total, ordCur)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-7 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase"
            >
              Continue Shopping
            </button>
            {user && (
              <button
                type="button"
                onClick={() => navigate('/account')}
                className="px-7 py-3 border border-neutral-300 text-xs tracking-[0.18em] uppercase hover:border-neutral-950"
              >
                View Order History
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white text-neutral-950 pt-24 pb-24 min-h-screen">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-10">
        <div className="border-b border-neutral-200 pb-6 mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.22em] uppercase text-neutral-500 mb-2">
              {activeStoreName} · {activeStore.label}
            </p>
            <h1 className="font-editorial text-4xl text-neutral-950">Checkout</h1>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <StoreRegionPicker variant="light" compact />
            {!user && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => navigate('/account')}
                  className="tracking-[0.14em] uppercase underline underline-offset-4 text-neutral-700 hover:text-neutral-950"
                >
                  Sign In with Email
                </button>
                <span className="text-neutral-300" aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="tracking-[0.14em] uppercase underline underline-offset-4 text-neutral-700 hover:text-neutral-950"
                >
                  Google Sign In (or Guest)
                </button>
              </div>
            )}
          </div>
        </div>

        {cart.length === 0 ? (
          <div className="py-20 text-center border border-neutral-200 bg-neutral-50">
            <h2 className="font-editorial text-3xl mb-3">Your shopping bag is empty</h2>
            <p className="text-sm text-neutral-600 mb-6">
              Add items from the {activeStoreName} collection before proceeding to checkout.
            </p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-7 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase"
            >
              Browse Shop
            </button>
          </div>
        ) : (
          <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            {/* Left: Delivery & Payment */}
            <div className="lg:col-span-7 space-y-10">
              {/* Contact & Delivery */}
              <section className="space-y-4">
                <h2 className="font-editorial text-2xl pb-3 border-b border-neutral-200">
                  Delivery Details
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="chk-name" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="chk-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-email" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="chk-email"
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="chk-address" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                    Street Address
                  </label>
                  <input
                    id="chk-address"
                    type="text"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="chk-city" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      City
                    </label>
                    <input
                      id="chk-city"
                      type="text"
                      required
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-postal" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Postal Code
                    </label>
                    <input
                      id="chk-postal"
                      type="text"
                      required
                      value={shippingPostalCode}
                      onChange={(e) => setShippingPostalCode(e.target.value)}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-country" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Country
                    </label>
                    <input
                      id="chk-country"
                      type="text"
                      required
                      value={shippingCountry}
                      onChange={(e) => {
                        const val = e.target.value;
                        setShippingCountry(val);
                        reportShippingCountry(val);
                      }}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                </div>

                {countryMismatchRegion && (
                  <div className="border border-neutral-300 bg-neutral-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-neutral-700">
                      Your shipping destination matches{' '}
                      <strong className="font-medium text-neutral-950">
                        {STORE_REGIONS[countryMismatchRegion].label} (
                        {STORE_REGIONS[countryMismatchRegion].currency}{' '}
                        {STORE_REGIONS[countryMismatchRegion].symbol})
                      </strong>
                      . You are currently checking out on the {activeStore.label}.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStoreRegion(countryMismatchRegion, true);
                        showToast(`Switched to ${STORE_REGIONS[countryMismatchRegion].label}`);
                      }}
                      className="px-3.5 py-1.5 bg-neutral-950 text-white text-[11px] tracking-[0.14em] uppercase shrink-0"
                    >
                      Switch to {STORE_REGIONS[countryMismatchRegion].label}
                    </button>
                  </div>
                )}
              </section>

              {/* Shipping Method Custom Selector Picker */}
              <section className="space-y-4">
                <h2 className="font-editorial text-2xl pb-3 border-b border-neutral-200">
                  Delivery Method
                </h2>

                <div ref={deliveryPickerRef} className="relative">
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={deliveryPickerOpen}
                    aria-label="Select delivery method"
                    onClick={() => {
                      setPaymentPickerOpen(false);
                      setDeliveryPickerOpen((v) => !v);
                    }}
                    className="w-full border border-neutral-300 hover:border-neutral-950 bg-white px-4 py-3.5 text-left flex items-center justify-between gap-4 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-9 h-9 bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
                        <activeDeliveryOption.icon className="w-4 h-4 text-neutral-950" strokeWidth={1.5} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-neutral-950 truncate">
                          {activeDeliveryOption.title}
                        </p>
                        <p className="text-xs text-neutral-500 truncate mt-0.5">
                          {activeDeliveryOption.subtitle}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-medium tabular-nums">
                        {activeDeliveryOption.priceLabel}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-neutral-500 transition-transform ${
                          deliveryPickerOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {deliveryPickerOpen && (
                    <div
                      role="listbox"
                      aria-label="Delivery options"
                      className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-neutral-950 shadow-xl divide-y divide-neutral-100"
                    >
                      {deliveryOptions.map((opt) => {
                        const selected = opt.id === shippingMethod;
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setShippingMethod(opt.id);
                              setDeliveryPickerOpen(false);
                            }}
                            className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 transition-colors ${
                              selected ? 'bg-neutral-50' : 'hover:bg-neutral-50'
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <span
                                className={`w-8 h-8 border flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'bg-neutral-950 border-neutral-950 text-white'
                                    : 'bg-neutral-50 border-neutral-200 text-neutral-700'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-neutral-950">{opt.title}</p>
                                <p className="text-xs text-neutral-500 mt-0.5">{opt.subtitle}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-sm font-medium tabular-nums">{opt.priceLabel}</span>
                              {selected && <Check className="w-4 h-4 text-neutral-950" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Payment Provider Custom Selector Picker */}
              <section className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
                  <h2 className="font-editorial text-2xl">Payment Method</h2>
                  <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Server-Verified ({activeStore.currency})</span>
                  </span>
                </div>

                {activePaymentOption && (
                  <div ref={paymentPickerRef} className="relative">
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={paymentPickerOpen}
                      aria-label="Select payment method"
                      onClick={() => {
                        setDeliveryPickerOpen(false);
                        setPaymentPickerOpen((v) => !v);
                      }}
                      className="w-full border border-neutral-300 hover:border-neutral-950 bg-white px-4 py-3.5 text-left flex items-center justify-between gap-4 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-9 h-9 bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
                          <activePaymentOption.icon className="w-4 h-4 text-neutral-950" strokeWidth={1.5} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-neutral-950 truncate">
                            {activePaymentOption.title}
                          </p>
                          <p className="text-xs text-neutral-500 truncate mt-0.5">
                            {activePaymentOption.subtitle}
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform ${
                          paymentPickerOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {paymentPickerOpen && (
                      <div
                        role="listbox"
                        aria-label="Payment method options"
                        className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-neutral-950 shadow-xl divide-y divide-neutral-100"
                      >
                        {paymentOptions.map((opt) => {
                          const selected = opt.id === selectedProvider;
                          const Icon = opt.icon;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                setSelectedProvider(opt.id);
                                setPaymentPickerOpen(false);
                              }}
                              className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 transition-colors ${
                                selected ? 'bg-neutral-50' : 'hover:bg-neutral-50'
                              }`}
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <span
                                  className={`w-8 h-8 border flex items-center justify-center shrink-0 ${
                                    selected
                                      ? 'bg-neutral-950 border-neutral-950 text-white'
                                      : 'bg-neutral-50 border-neutral-200 text-neutral-700'
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-neutral-950">{opt.title}</p>
                                  <p className="text-xs text-neutral-500 mt-0.5">{opt.subtitle}</p>
                                </div>
                              </div>
                              {selected && <Check className="w-4 h-4 text-neutral-950 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-4 border border-red-300 bg-red-50 text-sm text-red-900"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 bg-neutral-950 text-white text-xs font-medium tracking-[0.2em] uppercase hover:bg-neutral-800 transition-colors disabled:opacity-50"
              >
                {submitting
                  ? 'Processing Order...'
                  : `Place Order · ${formatStoreAmount(totals.total)}`}
              </button>
            </div>

            {/* Right: Order Summary */}
            <aside className="lg:col-span-5">
              <div className="border border-neutral-200 bg-[#FAFAFA] p-6 sm:p-8 lg:sticky lg:top-24 space-y-6">
                <div className="flex items-baseline justify-between pb-3 border-b border-neutral-200">
                  <h2 className="font-editorial text-2xl">Order Summary</h2>
                  <span className="text-[11px] font-mono uppercase text-neutral-500">
                    {activeStore.currency}
                  </span>
                </div>

                <ul className="divide-y divide-neutral-200">
                  {localizedCart.map((item) => (
                    <li
                      key={`${item.productId}-${item.size}-${item.colorName}`}
                      className="py-3.5 first:pt-0 flex items-center gap-4"
                    >
                      <div className="w-14 aspect-[3/4] bg-neutral-200 shrink-0 overflow-hidden">
                        <ResilientImage
                          src={item.image}
                          alt={item.name}
                          loading="eager"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{item.name}</p>
                        <p className="text-xs text-neutral-500">
                          {item.colorName} · Size {item.size} · Qty {item.quantity}
                        </p>
                      </div>
                      <p className="text-sm font-medium tabular-nums">
                        {formatStoreAmount(item.price * item.quantity)}
                      </p>
                    </li>
                  ))}
                </ul>

                {/* Discount Code */}
                <div className="pt-2 border-t border-neutral-200">
                  <label htmlFor="chk-discount" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-2">
                    Discount Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="chk-discount"
                      type="text"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder="Enter code"
                      className="flex-1 bg-white border border-neutral-300 px-3 py-2.5 text-sm uppercase outline-none focus:border-neutral-950"
                    />
                    <button
                      type="button"
                      onClick={() => void handleApplyDiscount()}
                      className="px-5 py-2.5 border border-neutral-950 text-xs tracking-[0.16em] uppercase hover:bg-neutral-950 hover:text-white transition-colors"
                    >
                      Apply
                    </button>
                  </div>
                  {discountFeedback && (
                    <p className="text-xs text-neutral-600 mt-1.5">{discountFeedback}</p>
                  )}
                </div>

                {/* Totals */}
                <div className="space-y-2.5 pt-4 border-t border-neutral-200 text-sm tabular-nums">
                  <div className="flex justify-between text-neutral-600">
                    <span>Subtotal</span>
                    <span>{formatStoreAmount(totals.subtotal)}</span>
                  </div>
                  {totals.discountAmount > 0 && (
                    <div className="flex justify-between text-neutral-950">
                      <span>Discount ({appliedDiscount?.code})</span>
                      <span>-{formatStoreAmount(totals.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-neutral-600">
                    <span>Shipping ({activeDeliveryOption.title})</span>
                    <span>
                      {totals.shippingFee === 0 ? 'Free' : formatStoreAmount(totals.shippingFee)}
                    </span>
                  </div>
                  {(totals.taxAmount > 0 || taxRatePercent > 0) && (
                    <div className="flex justify-between text-neutral-600">
                      <span>
                        {taxLabel} ({taxRatePercent}%)
                      </span>
                      <span>{formatStoreAmount(totals.taxAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-medium text-neutral-950 pt-3 border-t border-neutral-200">
                    <span>Total ({activeStore.currency})</span>
                    <span>{formatStoreAmount(totals.total)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-neutral-500 pt-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Orders are confirmed accurately based on live payment verification.</span>
                </div>
              </div>
            </aside>
          </form>
        )}
      </div>
    </div>
  );
}
