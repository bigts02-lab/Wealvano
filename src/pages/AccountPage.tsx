import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { Eye, EyeOff, KeyRound, LogOut, Package, RotateCcw, Shield, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useStore } from '../context/StoreContext';
import type { OrderRecord, ReturnRequest } from '../types/store';
import { formatMoney } from '../utils/currency';
import { toMillis } from '../utils/analytics';
import { buildTransactionalEmailPayload } from '../utils/emailTemplates';
import { AuthCredentialPanel } from '../components/AuthCredentialPanel';
import { ResilientImage } from '../components/ResilientImage';

export function AccountPage() {
  const {
    user,
    authReady,
    isAdmin,
    changePassword,
    signOut,
    products,
    wishlistIds,
    toggleWishlist,
    navigate,
    showToast,
    activeStoreName,
    siteSettings,
    getProductRegionPricing,
    formatStoreAmount,
  } = useStore();

  const [tab, setTab] = useState<'orders' | 'returns' | 'wishlist' | 'profile'>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [returnModalOrder, setReturnModalOrder] = useState<OrderRecord | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const [profile, setProfile] = useState({
    displayName: '',
    phone: '',
    addressLine1: '',
    city: '',
    postalCode: '',
    country: 'United Kingdom',
    marketingOptIn: true,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setOrders([]);
      setReturns([]);
      return;
    }

    setLoadingOrders(true);
    void (async () => {
      try {
        const [ordersSnap, returnsSnap] = await Promise.all([
          getDocs(query(collection(db, 'orders'), where('userId', '==', user.uid), limit(30))),
          getDocs(query(collection(db, 'returns'), where('userId', '==', user.uid), limit(30))).catch(() => null),
        ]);
        const loadedOrders = ordersSnap.docs
          .map((d) => ({ ...(d.data() as Omit<OrderRecord, 'id'>), id: d.id }))
          .sort((a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0));
        setOrders(loadedOrders);
        if (returnsSnap) {
          const loadedReturns = returnsSnap.docs
            .map((d) => ({ ...(d.data() as Omit<ReturnRequest, 'id'>), id: d.id }))
            .sort((a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0));
          setReturns(loadedReturns);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      } finally {
        setLoadingOrders(false);
      }
    })();

    void (async () => {
      try {
        const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'profile'));
        const priv = privSnap.exists() ? privSnap.data() : {};
        setProfile({
          displayName: user.displayName || '',
          phone: String(priv.phone || ''),
          addressLine1: String(priv.addressLine1 || ''),
          city: String(priv.city || ''),
          postalCode: String(priv.postalCode || ''),
          country: String(priv.country || 'United Kingdom'),
          marketingOptIn: priv.marketingOptIn !== false,
        });
      } catch {
        // ignore
      }
    })();
  }, [authReady, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'private', 'profile'),
        {
          uid: user.uid,
          email: user.email || '',
          phone: profile.phone.trim(),
          addressLine1: profile.addressLine1.trim(),
          city: profile.city.trim(),
          postalCode: profile.postalCode.trim(),
          country: profile.country.trim(),
          marketingOptIn: profile.marketingOptIn,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      if (user.email) {
        const subId = user.email.toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        await setDoc(
          doc(db, 'newsletterSubscribers', subId),
          {
            email: user.email.toLowerCase(),
            status: profile.marketingOptIn ? 'subscribed' : 'unsubscribed',
            source: 'account',
            createdAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
      showToast('Account & delivery preferences saved');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !returnModalOrder || returnReason.trim().length < 4) {
      showToast('Please explain your return reason (at least 4 characters)');
      return;
    }
    setSubmittingReturn(true);
    const returnId = `ret-${returnModalOrder.orderNumber.toLowerCase()}-${Date.now()}`;
    const itemSummary = returnModalOrder.items
      .map((i) => `${i.name} (${i.size}) x${i.quantity}`)
      .join(', ')
      .slice(0, 480);

    try {
      const payload = {
        orderId: returnModalOrder.id,
        orderNumber: returnModalOrder.orderNumber,
        userId: user.uid,
        customerName: returnModalOrder.customerName,
        customerEmail: returnModalOrder.customerEmail,
        reason: returnReason.trim().slice(0, 500),
        itemSummary,
        requestedAmount: returnModalOrder.total,
        status: 'requested' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'returns', returnId), payload);
      setReturns((prev) => [{ ...payload, id: returnId }, ...prev]);

      const emailPayload = buildTransactionalEmailPayload({
        kind: 'return_requested',
        customerName: returnModalOrder.customerName,
        order: returnModalOrder,
        storeName: activeStoreName,
        supportEmail: siteSettings.storeSupportEmail,
        taxLabel: siteSettings.taxLabel,
        socialLinks: siteSettings.socialLinks,
        baseUrl: window.location.origin,
        extraNote: `Reason: ${returnReason.trim()}`,
      });
      void fetch('/api/emails/transactional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: returnModalOrder.customerEmail,
          subject: emailPayload.subject,
          html: emailPayload.html,
        }),
      }).catch(() => {});

      setReturnModalOrder(null);
      setReturnReason('');
      setTab('returns');
      showToast(`Return request submitted for ${returnModalOrder.orderNumber}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'returns');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="bg-white text-neutral-950 pt-28 pb-24 min-h-screen">
      <div className="max-w-[1200px] mx-auto px-6 sm:px-10">
        <div className="border-b border-neutral-200 pb-6 mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.22em] uppercase text-neutral-500 mb-2">
              {activeStoreName} Account
            </p>
            <h1 className="font-editorial text-4xl">
              {user ? user.displayName || user.email : 'Customer Account'}
            </h1>
          </div>

          {user && (
            <div className="flex items-center gap-3">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 text-white text-xs tracking-[0.16em] uppercase"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Admin Dashboard</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-neutral-300 text-xs tracking-[0.16em] uppercase hover:border-neutral-950"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        {!user || !user.emailVerified ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5 space-y-4">
              <AuthCredentialPanel modeLabel="shopper" />
              {user && !user.emailVerified && (
                <p className="text-xs text-neutral-600 border border-neutral-200 bg-neutral-50 p-3 leading-relaxed">
                  Orders placed while signed in are automatically saved to your account and appear in your Orders history once your email is verified.
                </p>
              )}
            </div>

            <div className="lg:col-span-7">
              <h2 className="font-editorial text-2xl mb-4">
                Saved Wishlist ({wishlistedProducts.length})
              </h2>
              {wishlistedProducts.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  Save pieces while browsing to view them here.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-5">
                  {wishlistedProducts.map((p) => (
                    <div key={p.id} className="group">
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${p.slug}`)}
                        className="block w-full aspect-[3/4] bg-[#F4F4F4] overflow-hidden mb-2"
                      >
                        <ResilientImage
                          src={p.images[0]}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <p className="text-sm font-medium truncate">{p.name}</p>
                      <p className="text-xs text-neutral-600 tabular-nums">
                        {formatStoreAmount(getProductRegionPricing(p).effectivePrice)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap gap-2 border-b border-neutral-200 mb-8">
              {[
                { id: 'orders', label: `Orders (${orders.length})` },
                { id: 'returns', label: `Returns (${returns.length})` },
                { id: 'wishlist', label: `Wishlist (${wishlistedProducts.length})` },
                { id: 'profile', label: 'Details & Preferences' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`px-5 py-3 text-xs tracking-[0.16em] uppercase border-b-2 transition-colors ${
                    tab === t.id
                      ? 'border-neutral-950 text-neutral-950 font-medium'
                      : 'border-transparent text-neutral-500 hover:text-neutral-950'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'orders' && (
              <div className="space-y-4">
                {loadingOrders ? (
                  <p className="text-sm text-neutral-500">Loading your orders...</p>
                ) : orders.length === 0 ? (
                  <div className="border border-neutral-200 p-10 text-center">
                    <Package className="w-7 h-7 text-neutral-300 mx-auto mb-3" />
                    <p className="font-editorial text-2xl mb-2">No orders yet</p>
                    <p className="text-sm text-neutral-500 mb-5">
                      Explore the current collection to place your first order.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/shop')}
                      className="px-6 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase"
                    >
                      Shop Collection
                    </button>
                  </div>
                ) : (
                  orders.map((order) => {
                    const hasReturn = returns.some((r) => r.orderId === order.id);
                    const canRequestReturn =
                      !hasReturn &&
                      (order.status === 'delivered' || order.status === 'shipped' || order.paymentStatus === 'paid');
                    return (
                      <div key={order.id} className="border border-neutral-200 p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-100">
                          <div>
                            <p className="font-mono text-xs text-neutral-500">{order.orderNumber}</p>
                            <p className="text-sm text-neutral-700 mt-0.5">
                              {order.shippingAddress}, {order.shippingCity}, {order.shippingCountry}
                            </p>
                            {order.shippingMethod && (
                              <p className="text-xs text-neutral-500 mt-0.5 capitalize">
                                Delivery: {order.shippingMethod}
                              </p>
                            )}
                            {order.trackingNumber && (
                              <p className="text-xs text-neutral-500 mt-1 font-mono">
                                Tracking: {order.trackingCarrier ? `${order.trackingCarrier} · ` : ''}
                                {order.trackingNumber}
                              </p>
                            )}
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="text-base font-medium">
                              {formatMoney(order.total, order.currency || 'GBP')}
                            </p>
                            <p className="text-xs uppercase tracking-[0.12em] text-neutral-500">
                              {order.status.replace(/_/g, ' ')} · {order.paymentStatus.replace(/_/g, ' ')}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2.5 text-sm">
                          {order.items.map((item, idx) => {
                            const matchedProd = products.find((p) => p.id === item.productId);
                            const thumb = item.image || matchedProd?.images[0] || '';
                            return (
                              <div key={idx} className="flex items-center justify-between gap-4">
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(`/product/${matchedProd?.slug || item.productId}`)
                                  }
                                  className="flex items-center gap-3 text-left min-w-0 group"
                                >
                                  <div className="w-11 aspect-[3/4] bg-[#F4F4F4] overflow-hidden shrink-0">
                                    <ResilientImage
                                      src={thumb}
                                      alt={item.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <span className="text-neutral-700 group-hover:text-neutral-950 group-hover:underline underline-offset-4 truncate">
                                    {item.name} ({item.size}, {item.colorName}) × {item.quantity}
                                  </span>
                                </button>
                                <span className="tabular-nums shrink-0">
                                  {formatMoney(item.price * item.quantity, order.currency || 'GBP')}
                                </span>
                              </div>
                            );
                          })}
                          {typeof order.taxAmount === 'number' && order.taxAmount > 0 && (
                            <div className="flex justify-between text-xs text-neutral-500 pt-1 border-t border-neutral-100">
                              <span>
                                Tax{order.taxRatePercent ? ` (${order.taxRatePercent}%)` : ''}
                              </span>
                              <span className="tabular-nums">
                                {formatMoney(order.taxAmount, order.currency || 'GBP')}
                              </span>
                            </div>
                          )}
                        </div>

                        {canRequestReturn && (
                          <div className="pt-2 border-t border-neutral-100 flex justify-end">
                            <button
                              type="button"
                              onClick={() => setReturnModalOrder(order)}
                              className="inline-flex items-center gap-2 text-xs tracking-[0.14em] uppercase underline underline-offset-4 text-neutral-700 hover:text-neutral-950"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Request Return / Refund</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'returns' && (
              <div className="space-y-4">
                {returns.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-8">
                    You have not submitted any return requests.
                  </p>
                ) : (
                  returns.map((ret) => (
                    <div key={ret.id} className="border border-neutral-200 p-6 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-neutral-500">
                          Order {ret.orderNumber}
                        </span>
                        <span className="text-xs tracking-[0.14em] uppercase font-medium">
                          {ret.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-sm font-medium">{ret.itemSummary}</p>
                      <p className="text-xs text-neutral-600">Reason: {ret.reason}</p>
                      {ret.returnInstructions && (
                        <div className="mt-2 p-3 bg-neutral-50 border border-neutral-200 text-xs text-neutral-700">
                          Return Instructions: {ret.returnInstructions}
                        </div>
                      )}
                      {ret.refundReference && (
                        <p className="text-xs font-mono text-neutral-600">
                          Refund Reference: {ret.refundReference} (
                          {formatMoney(
                            ret.refundAmount ?? ret.requestedAmount,
                            orders.find((o) => o.id === ret.orderId)?.currency || 'GBP'
                          )}
                          )
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'wishlist' && (
              <div>
                {wishlistedProducts.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-8">Your wishlist is currently empty.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                    {wishlistedProducts.map((p) => (
                      <div key={p.id} className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${p.slug}`)}
                          className="aspect-[3/4] bg-[#F4F4F4] overflow-hidden mb-3"
                        >
                          <ResilientImage
                            src={p.images[0]}
                            alt={p.name}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{p.name}</p>
                            <p className="text-xs text-neutral-600 tabular-nums mt-0.5">
                              {formatStoreAmount(getProductRegionPricing(p).effectivePrice)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void toggleWishlist(p)}
                            aria-label={`Remove ${p.name} from wishlist`}
                            className="p-1 text-neutral-400 hover:text-neutral-950"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'profile' && (
              <div className="max-w-lg space-y-10">
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div>
                    <label htmlFor="prof-email" className="block text-xs tracking-[0.14em] uppercase text-neutral-500 mb-1.5">
                      Account Email
                    </label>
                    <input
                      id="prof-email"
                      type="text"
                      disabled
                      value={user.email || ''}
                      className="w-full border border-neutral-200 bg-neutral-50 px-3.5 py-3 text-sm text-neutral-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-phone" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Phone
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      value={profile.phone}
                      onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-addr" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Default Street Address
                    </label>
                    <input
                      id="prof-addr"
                      type="text"
                      value={profile.addressLine1}
                      onChange={(e) => setProfile({ ...profile, addressLine1: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="prof-city" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                        City
                      </label>
                      <input
                        id="prof-city"
                        type="text"
                        value={profile.city}
                        onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                        className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-post" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                        Postal Code
                      </label>
                      <input
                        id="prof-post"
                        type="text"
                        value={profile.postalCode}
                        onChange={(e) => setProfile({ ...profile, postalCode: e.target.value })}
                        className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-country" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                        Country
                      </label>
                      <input
                        id="prof-country"
                        type="text"
                        value={profile.country}
                        onChange={(e) => setProfile({ ...profile, country: e.target.value })}
                        className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-3 pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profile.marketingOptIn}
                      onChange={(e) => setProfile({ ...profile, marketingOptIn: e.target.checked })}
                      className="mt-1"
                    />
                    <span className="text-xs text-neutral-600 leading-relaxed">
                      Receive {activeStoreName} collection releases, seasonal campaigns, and basket reminders.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-7 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase hover:bg-neutral-800"
                  >
                    {savingProfile ? 'Saving...' : 'Save Preferences'}
                  </button>
                </form>

                {user.providerData.some((p) => p.providerId === 'password') && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setPasswordFeedback(null);
                      if (newPassword !== confirmPassword) {
                        setPasswordFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
                        return;
                      }
                      setUpdatingPassword(true);
                      const res = await changePassword(currentPassword, newPassword);
                      if (res.ok) {
                        setCurrentPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                        setPasswordFeedback({
                          type: 'success',
                          text: 'Your password has been updated.',
                        });
                      } else {
                        setPasswordFeedback({
                          type: 'error',
                          text: res.error || 'Could not update password.',
                        });
                      }
                      setUpdatingPassword(false);
                    }}
                    className="border-t border-neutral-200 pt-8 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-neutral-500" />
                        <h3 className="font-editorial text-2xl">Change Password</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowPasswords((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-neutral-500 hover:text-neutral-950"
                      >
                        {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showPasswords ? 'Hide' : 'Show'}</span>
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor="prof-cur-pw"
                        className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5"
                      >
                        Current Password
                      </label>
                      <input
                        id="prof-cur-pw"
                        type={showPasswords ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="prof-new-pw"
                          className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5"
                        >
                          New Password
                        </label>
                        <input
                          id="prof-new-pw"
                          type={showPasswords ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="prof-conf-pw"
                          className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5"
                        >
                          Confirm New Password
                        </label>
                        <input
                          id="prof-conf-pw"
                          type={showPasswords ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat password"
                          className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                        />
                      </div>
                    </div>

                    {passwordFeedback && (
                      <div
                        role="alert"
                        className={`p-3 border text-xs ${
                          passwordFeedback.type === 'error'
                            ? 'border-red-300 bg-red-50 text-red-800'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {passwordFeedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={updatingPassword}
                      className="px-7 py-3 border border-neutral-950 text-neutral-950 text-xs tracking-[0.18em] uppercase hover:bg-neutral-950 hover:text-white transition-colors disabled:opacity-50"
                    >
                      {updatingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Return Request Modal */}
      {returnModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div role="dialog" aria-label="Request Return" className="bg-white max-w-md w-full p-6 border border-neutral-200 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h2 className="font-editorial text-2xl">Return Request · {returnModalOrder.orderNumber}</h2>
              <button type="button" onClick={() => setReturnModalOrder(null)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitReturn} className="space-y-4">
              <div>
                <label htmlFor="ret-reason" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                  Reason for Return
                </label>
                <textarea
                  id="ret-reason"
                  rows={3}
                  required
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Sizing, fit, or damaged garment details..."
                  className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReturn}
                className="w-full py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase"
              >
                {submittingReturn ? 'Submitting...' : 'Submit Return Request'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
