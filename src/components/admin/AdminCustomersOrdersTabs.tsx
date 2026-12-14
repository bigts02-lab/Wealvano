import { useState } from 'react';
import type { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Printer, X } from 'lucide-react';
import { db } from '../../firebase';
import type {
  AbandonedCartRecord,
  AnalyticsEvent,
  CustomerPrivateRecord,
  CustomerRecord,
  NewsletterSubscriber,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  Product,
  ReturnRequest,
  ReturnStatus,
  SocialLink,
} from '../../types/store';
import { toMillis } from '../../utils/analytics';
import { formatGBP } from '../../utils/commerce';
import { formatMoney } from '../../utils/currency';
import {
  exportCustomersReport,
  exportOrdersReport,
  exportReturnsRefundsReport,
  exportSubscribersReport,
} from '../../utils/csvExport';
import { buildTransactionalEmailPayload, type TransactionalEmailKind } from '../../utils/emailTemplates';
import { ResilientImage } from '../ResilientImage';
import { logAdminAction, PrintableInvoiceModal } from './AdminShared';

export function AdminCustomersOrdersTabs({
  section,
  user,
  products,
  customers,
  privateProfiles,
  orders,
  returns,
  events,
  abandonedCarts,
  subscribers,
  storeName,
  supportEmail,
  taxLabel,
  socialLinks,
  onReloadAdmin,
  showToast,
}: {
  section:
    | 'customers_users'
    | 'customers_profiles'
    | 'customers_activity'
    | 'newsletter'
    | 'orders_all'
    | 'orders_pending'
    | 'orders_processing'
    | 'orders_shipped'
    | 'orders_delivered'
    | 'orders_cancelled'
    | 'orders_returns';
  user: User;
  products: Product[];
  customers: CustomerRecord[];
  privateProfiles: Record<string, CustomerPrivateRecord>;
  orders: OrderRecord[];
  returns: ReturnRequest[];
  events: AnalyticsEvent[];
  abandonedCarts: AbandonedCartRecord[];
  subscribers: NewsletterSubscriber[];
  storeName?: string;
  supportEmail?: string;
  taxLabel?: string;
  socialLinks?: SocialLink[];
  onReloadAdmin: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const resolveItemImage = (productId: string, itemImage?: string) =>
    itemImage || products.find((p) => p.id === productId)?.images[0] || '';
  const actorEmail = user.email || 'admin@wealvano.com';
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [profileNotesDraft, setProfileNotesDraft] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [orderSearch, setOrderSearch] = useState('');
  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [trackingDrafts, setTrackingDrafts] = useState<
    Record<string, { carrier: string; number: string; url: string }>
  >({});

  const [returnManualRef, setReturnManualRef] = useState<Record<string, string>>({});
  const [returnNotesDraft, setReturnNotesDraft] = useState<Record<string, string>>({});
  const [returnInstDraft, setReturnInstDraft] = useState<Record<string, string>>({});
  const [processingRefundId, setProcessingRefundId] = useState<string | null>(null);

  const sendOrderLifecycleEmail = async (order: OrderRecord, status: OrderStatus, paymentStatus: PaymentStatus) => {
    let kind: TransactionalEmailKind | null = null;
    if (status === 'shipped') kind = 'order_dispatched';
    else if (status === 'delivered') kind = 'order_delivered';
    else if (status === 'processing' || status === 'ready_for_dispatch') kind = 'order_processing';
    else if (status === 'cancelled') kind = 'order_cancelled';
    else if (paymentStatus === 'paid' && status === 'payment_confirmed') kind = 'payment_confirmation';

    if (!kind) return;
    const payload = buildTransactionalEmailPayload({
      kind,
      customerName: order.customerName,
      order,
      storeName,
      supportEmail,
      taxLabel,
      socialLinks,
      baseUrl: window.location.origin,
    });
    try {
      await fetch('/api/emails/transactional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: order.customerEmail,
          subject: payload.subject,
          html: payload.html,
        }),
      });
    } catch {
      // Non-blocking notification
    }
  };

  const handleUpdateOrder = async (
    order: OrderRecord,
    status: OrderStatus,
    paymentStatus: PaymentStatus,
    tracking?: { carrier: string; number: string; url: string }
  ) => {
    try {
      const nextTracking = tracking || trackingDrafts[order.id];
      const patch: Record<string, unknown> = {
        status,
        paymentStatus,
        updatedAt: serverTimestamp(),
      };
      if (nextTracking) {
        patch.trackingCarrier = nextTracking.carrier.trim();
        patch.trackingNumber = nextTracking.number.trim();
        patch.trackingUrl = nextTracking.url.trim();
      }
      await updateDoc(doc(db, 'orders', order.id), patch);
      await logAdminAction({
        actorEmail,
        action: 'order.updated',
        entityType: 'order',
        entityId: order.id,
        summary: `${order.orderNumber} -> ${status} (${paymentStatus})`,
      });
      await sendOrderLifecycleEmail(
        {
          ...order,
          trackingCarrier: nextTracking?.carrier ?? order.trackingCarrier,
          trackingNumber: nextTracking?.number ?? order.trackingNumber,
          trackingUrl: nextTracking?.url ?? order.trackingUrl,
        },
        status,
        paymentStatus
      );
      await onReloadAdmin();
      showToast(`Order ${order.orderNumber} updated`);
    } catch (err) {
      console.error('Update order error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to update order');
    }
  };

  const handleSaveCustomerAdminFields = async (
    uid: string,
    accountStatus: 'active' | 'suspended',
    internalNotes: string
  ) => {
    setSavingProfile(true);
    try {
      const existing = privateProfiles[uid];
      await setDoc(
        doc(db, 'users', uid, 'private', 'profile'),
        {
          uid,
          email: existing?.email || `${uid}@unknown`,
          phone: existing?.phone || '',
          addressLine1: existing?.addressLine1 || '',
          city: existing?.city || '',
          postalCode: existing?.postalCode || '',
          country: existing?.country || '',
          marketingOptIn: existing?.marketingOptIn !== false,
          accountStatus,
          internalNotes: internalNotes.trim().slice(0, 1000),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAction({
        actorEmail,
        action: 'customer.updated',
        entityType: 'user',
        entityId: uid,
        summary: `Account status ${accountStatus} updated`,
      });
      await onReloadAdmin();
      showToast('Customer profile updated');
    } catch (err) {
      console.error('Update customer profile error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to save customer profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateReturnStatus = async (ret: ReturnRequest, nextStatus: ReturnStatus) => {
    try {
      await updateDoc(doc(db, 'returns', ret.id), {
        status: nextStatus,
        returnInstructions: (returnInstDraft[ret.id] ?? ret.returnInstructions ?? '').slice(0, 1000),
        adminNotes: (returnNotesDraft[ret.id] ?? ret.adminNotes ?? '').slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actorEmail,
        action: 'return.updated',
        entityType: 'return',
        entityId: ret.id,
        summary: `Return ${ret.orderNumber} -> ${nextStatus}`,
      });
      await onReloadAdmin();
      showToast(`Return status updated to ${nextStatus.replace('_', ' ')}`);
    } catch (err) {
      console.error('Update return status error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to update return status');
    }
  };

  const handleExecuteRefund = async (ret: ReturnRequest) => {
    setProcessingRefundId(ret.id);
    try {
      const linkedOrder = orders.find((o) => o.id === ret.orderId);
      const token = await user.getIdToken();
      const manualRef = returnManualRef[ret.id]?.trim();
      const res = await fetch('/api/payments/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provider: linkedOrder?.paymentProvider || 'bank_transfer',
          paymentReference: linkedOrder?.paymentReference || '',
          amount: ret.requestedAmount,
          currency: linkedOrder?.currency || 'GBP',
          ...(manualRef ? { manualReference: manualRef } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        refundReference?: string;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Refund failed — enter a verified manual transfer reference or configure gateway credentials.');
        return;
      }

      const refStr = data.refundReference || manualRef || `REF-${Date.now()}`;
      await updateDoc(doc(db, 'returns', ret.id), {
        status: 'refunded',
        refundAmount: ret.requestedAmount,
        refundReference: refStr,
        adminNotes: (returnNotesDraft[ret.id] ?? ret.adminNotes ?? '').slice(0, 1000),
        updatedAt: serverTimestamp(),
      });

      if (linkedOrder) {
        await updateDoc(doc(db, 'orders', linkedOrder.id), {
          status: 'refunded',
          paymentStatus: 'refunded',
          refundAmount: ret.requestedAmount,
          refundReference: refStr,
          refundedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      }

      const mail = buildTransactionalEmailPayload({
        kind: 'refund_confirmation',
        customerName: ret.customerName,
        order: {
          ...(linkedOrder || {}),
          orderNumber: ret.orderNumber,
          total: ret.requestedAmount,
          currency: linkedOrder?.currency || 'GBP',
          refundReference: refStr,
        },
        storeName,
        supportEmail,
        taxLabel,
        socialLinks,
        baseUrl: window.location.origin,
      });
      await fetch('/api/emails/transactional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: ret.customerEmail, subject: mail.subject, html: mail.html }),
      }).catch(() => {});

      await logAdminAction({
        actorEmail,
        action: 'refund.processed',
        entityType: 'return',
        entityId: ret.id,
        summary: `Refunded ${formatMoney(ret.requestedAmount, linkedOrder?.currency || 'GBP')} for ${ret.orderNumber} (${refStr})`,
      });
      await onReloadAdmin();
      showToast(`Refund processed (${refStr})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refund processing failed');
    } finally {
      setProcessingRefundId(null);
    }
  };

  // CUSTOMERS (Registered Users / Complete Customer Profiles)
  if (section === 'customers_users' || section === 'customers_profiles') {
    const filteredCustomers = customers.filter((c) => {
      const priv = privateProfiles[c.uid];
      if (!customerSearch.trim()) return true;
      const q = customerSearch.toLowerCase();
      return `${c.displayName} ${priv?.email || ''} ${priv?.country || ''} ${c.uid}`
        .toLowerCase()
        .includes(q);
    });

    const selectedCust = selectedUid ? customers.find((c) => c.uid === selectedUid) : null;
    const selectedPriv = selectedUid ? privateProfiles[selectedUid] : undefined;
    const selectedOrders = selectedUid
      ? orders.filter(
          (o) =>
            o.userId === selectedUid ||
            (selectedPriv?.email && o.customerEmail.toLowerCase() === selectedPriv.email.toLowerCase())
        )
      : [];
    const selectedReturns = selectedUid
      ? returns.filter((r) => r.userId === selectedUid)
      : [];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">
              {section === 'customers_profiles' ? 'Customer Profiles' : 'Registered Customers'}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Inspect profiles, spending history, shipping addresses, marketing opt-ins, and account status.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportCustomersReport(customers, privateProfiles, orders)}
            className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
          >
            Export Customers CSV
          </button>
        </div>

        <input
          type="text"
          aria-label="Search customers"
          placeholder="Search customer name, email, country..."
          value={customerSearch}
          onChange={(e) => setCustomerSearch(e.target.value)}
          className="w-full max-w-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs"
        />

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm tabular-nums">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase text-neutral-500">
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Email</th>
                <th className="p-3.5">Location</th>
                <th className="p-3.5">Orders</th>
                <th className="p-3.5">Total Spent</th>
                <th className="p-3.5">Marketing</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filteredCustomers.map((c) => {
                const priv = privateProfiles[c.uid];
                const custOrders = orders.filter(
                  (o) =>
                    o.userId === c.uid ||
                    (priv?.email && o.customerEmail.toLowerCase() === priv.email.toLowerCase())
                );
                const spent = custOrders
                  .filter((o) => o.status !== 'cancelled')
                  .reduce((s, o) => s + o.total, 0);
                return (
                  <tr key={c.id}>
                    <td className="p-3.5 font-medium">{c.displayName}</td>
                    <td className="p-3.5 text-xs text-neutral-500">{priv?.email || '—'}</td>
                    <td className="p-3.5 text-xs">{priv?.country || priv?.city || '—'}</td>
                    <td className="p-3.5">{custOrders.length}</td>
                    <td className="p-3.5">{formatGBP(spent)}</td>
                    <td className="p-3.5 text-xs">
                      {priv?.marketingOptIn !== false ? 'Opted In' : 'Opted Out'}
                    </td>
                    <td className="p-3.5 capitalize">{priv?.accountStatus || 'active'}</td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUid(c.uid);
                          setProfileNotesDraft(priv?.internalNotes || '');
                        }}
                        className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
                      >
                        Open Profile
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Customer Detail Drawer */}
        {selectedCust && (
          <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
            <div className="bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-100 w-full max-w-xl h-full overflow-y-auto p-6 space-y-6 border-l border-neutral-200 dark:border-neutral-800 shadow-2xl">
              <div className="flex items-start justify-between border-b border-neutral-200 dark:border-neutral-800 pb-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">Customer Profile</p>
                  <h3 className="font-editorial text-2xl mt-0.5">{selectedCust.displayName}</h3>
                  <p className="text-xs text-neutral-500">{selectedPriv?.email || selectedCust.uid}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  aria-label="Close customer profile drawer"
                  className="p-2 border border-neutral-300 dark:border-neutral-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="border border-neutral-200 dark:border-neutral-800 p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">Contact & Address</p>
                  <p>{selectedPriv?.phone || 'No phone stored'}</p>
                  <p>{selectedPriv?.addressLine1 || 'No street address'}</p>
                  <p>
                    {selectedPriv?.city || ''} {selectedPriv?.postalCode || ''}
                  </p>
                  <p>{selectedPriv?.country || ''}</p>
                </div>
                <div className="border border-neutral-200 dark:border-neutral-800 p-3 space-y-1 tabular-nums">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">Account Metrics</p>
                  <p>Orders: {selectedOrders.length}</p>
                  <p>
                    Total Spent:{' '}
                    {formatGBP(
                      selectedOrders
                        .filter((o) => o.status !== 'cancelled')
                        .reduce((s, o) => s + o.total, 0)
                    )}
                  </p>
                  <p>Returns: {selectedReturns.length}</p>
                  <p>Marketing: {selectedPriv?.marketingOptIn !== false ? 'Opted In' : 'Opted Out'}</p>
                </div>
              </div>

              <div className="space-y-3 border border-neutral-200 dark:border-neutral-800 p-4">
                <p className="text-xs uppercase tracking-[0.14em] text-neutral-500">
                  Admin Account Controls & Notes
                </p>
                <textarea
                  rows={3}
                  value={profileNotesDraft}
                  onChange={(e) => setProfileNotesDraft(e.target.value)}
                  placeholder="Internal customer support or fit notes (invisible to customer)..."
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() =>
                      void handleSaveCustomerAdminFields(
                        selectedCust.uid,
                        selectedPriv?.accountStatus || 'active',
                        profileNotesDraft
                      )
                    }
                    className="px-4 py-2 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs uppercase tracking-[0.14em]"
                  >
                    Save Notes
                  </button>
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() =>
                      void handleSaveCustomerAdminFields(
                        selectedCust.uid,
                        selectedPriv?.accountStatus === 'suspended' ? 'active' : 'suspended',
                        profileNotesDraft
                      )
                    }
                    className="px-4 py-2 border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-[0.14em]"
                  >
                    {selectedPriv?.accountStatus === 'suspended' ? 'Reactivate Account' : 'Suspend Account'}
                  </button>
                </div>
              </div>

              <div>
                <h4 className="font-editorial text-xl mb-2">Order History ({selectedOrders.length})</h4>
                {selectedOrders.length === 0 ? (
                  <p className="text-xs text-neutral-500">No orders placed yet.</p>
                ) : (
                  <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs tabular-nums">
                    {selectedOrders.map((o) => (
                      <div key={o.id} className="py-3 space-y-2">
                        <div className="flex justify-between">
                          <span>
                            <span className="font-mono">{o.orderNumber}</span> · {o.status.replace(/_/g, ' ')}
                          </span>
                          <span className="font-medium">{formatMoney(o.total, o.currency || 'GBP')}</span>
                        </div>
                        {o.items.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {o.items.map((it, idx) => (
                              <div
                                key={`${o.id}-cust-it-${idx}`}
                                className="flex items-center gap-2 border border-neutral-200 dark:border-neutral-800 pr-2 bg-neutral-50 dark:bg-neutral-950"
                              >
                                <div className="w-8 aspect-[3/4] bg-neutral-200 overflow-hidden shrink-0">
                                  <ResilientImage
                                    src={resolveItemImage(it.productId, it.image)}
                                    alt={it.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <span className="text-[11px] truncate max-w-[160px]">
                                  {it.name} ×{it.quantity}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // CUSTOMER ACTIVITY FEED
  if (section === 'customers_activity') {
    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Customer Activity Stream</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5">
            <h3 className="font-editorial text-xl mb-3">Consented Storefront Actions</h3>
            {events.length === 0 ? (
              <p className="text-xs text-neutral-500">
                No consented visitor events logged yet. Visitors see a compact privacy notice before tracking runs.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
                {events.slice(0, 20).map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="uppercase font-mono">{ev.eventType}</span>
                      <span className="text-neutral-500 ml-2">{ev.productName || ev.path}</span>
                    </div>
                    <span className="text-[11px] text-neutral-500 capitalize">{ev.deviceType}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5">
            <h3 className="font-editorial text-xl mb-3">Active Shopping Bags</h3>
            {abandonedCarts.length === 0 ? (
              <p className="text-xs text-neutral-500">No active saved customer bags currently tracked.</p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs tabular-nums">
                {abandonedCarts.map((ac) => (
                  <div key={ac.id} className="py-2.5 flex justify-between gap-4">
                    <div>
                      <p className="font-medium">{ac.customerName || ac.email}</p>
                      <p className="text-[11px] text-neutral-500">
                        {ac.items.length} items · {ac.status}
                      </p>
                    </div>
                    <p className="font-mono">{formatGBP(ac.subtotal)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // NEWSLETTER SUBSCRIBERS
  if (section === 'newsletter') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Newsletter Subscribers</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Manage email subscribers, consent status, and list exports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportSubscribersReport(subscribers)}
            className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
          >
            Export Subscribers CSV
          </button>
        </div>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
          {subscribers.length === 0 ? (
            <p className="p-6 text-sm text-neutral-500">No newsletter subscribers recorded yet.</p>
          ) : (
            subscribers.map((sub) => (
              <div key={sub.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-medium">{sub.email}</p>
                  <p className="text-[11px] text-neutral-500 capitalize">
                    Status: {sub.status} · Source: {sub.source || 'storefront'}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const next = sub.status === 'subscribed' ? 'unsubscribed' : 'subscribed';
                        await updateDoc(doc(db, 'newsletterSubscribers', sub.id), { status: next });
                        await onReloadAdmin();
                        showToast('Subscriber updated');
                      } catch (err) {
                        console.error('Toggle subscriber error:', err);
                        showToast('Unable to update subscriber');
                      }
                    }}
                    className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
                  >
                    Toggle Status
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteDoc(doc(db, 'newsletterSubscribers', sub.id));
                        await onReloadAdmin();
                        showToast('Subscriber removed');
                      } catch (err) {
                        console.error('Remove subscriber error:', err);
                        showToast('Unable to remove subscriber');
                      }
                    }}
                    className="text-xs uppercase tracking-[0.12em] text-red-600 dark:text-red-400"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // RETURNS & REFUNDS
  if (section === 'orders_returns') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Returns & Refunds Management</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Review return requests, send instructions, and process real gateway or verified manual refunds.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportReturnsRefundsReport(returns)}
            className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
          >
            Export Returns CSV
          </button>
        </div>

        {returns.length === 0 ? (
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-8 text-sm text-neutral-500">
            No customer return requests submitted yet.
          </div>
        ) : (
          <div className="space-y-4">
            {returns.map((ret) => {
              const linkedOrder = orders.find((o) => o.id === ret.orderId);
              const retCurrency = linkedOrder?.currency || 'GBP';
              return (
                <div
                  key={ret.id}
                  className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                    <div>
                      <p className="font-mono text-xs">{ret.orderNumber}</p>
                      <h3 className="text-sm font-medium mt-0.5">
                        {ret.customerName} ({ret.customerEmail})
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5">{ret.itemSummary}</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-sm font-medium">{formatMoney(ret.requestedAmount, retCurrency)}</p>
                      <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                        Status: {ret.status.replace(/_/g, ' ')}
                      </p>
                    </div>
                  </div>

                  {linkedOrder && linkedOrder.items.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {linkedOrder.items.map((it, idx) => (
                        <div
                          key={`${ret.id}-it-${idx}`}
                          className="flex items-center gap-2 border border-neutral-200 dark:border-neutral-800 pr-2.5 bg-neutral-50 dark:bg-neutral-950"
                        >
                          <div className="w-9 aspect-[3/4] bg-neutral-200 overflow-hidden shrink-0">
                            <ResilientImage
                              src={resolveItemImage(it.productId, it.image)}
                              alt={it.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-[11px]">
                            {it.name} ({it.size}) × {it.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-neutral-600 dark:text-neutral-300">
                    <strong className="font-medium">Reason:</strong> {ret.reason}
                  </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Return instructions to customer..."
                    value={returnInstDraft[ret.id] ?? ret.returnInstructions ?? ''}
                    onChange={(e) =>
                      setReturnInstDraft({ ...returnInstDraft, [ret.id]: e.target.value })
                    }
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Internal admin inspection notes..."
                    value={returnNotesDraft[ret.id] ?? ret.adminNotes ?? ''}
                    onChange={(e) =>
                      setReturnNotesDraft({ ...returnNotesDraft, [ret.id]: e.target.value })
                    }
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                  />
                  <select
                    aria-label={`Return status for ${ret.orderNumber}`}
                    value={ret.status}
                    onChange={(e) => void handleUpdateReturnStatus(ret, e.target.value as ReturnStatus)}
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
                  >
                    <option value="requested">Requested</option>
                    <option value="under_review">Under Review</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="item_received">Item Received</option>
                    <option value="refund_processing">Refund Processing</option>
                    <option value="refunded">Refunded</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                {ret.status !== 'refunded' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <input
                      type="text"
                      placeholder="Manual refund ref (for bank transfer) or leave blank for Stripe/Paystack/PayPal"
                      value={returnManualRef[ret.id] || ''}
                      onChange={(e) =>
                        setReturnManualRef({ ...returnManualRef, [ret.id]: e.target.value })
                      }
                      className="flex-1 min-w-[240px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={processingRefundId === ret.id}
                      onClick={() => void handleExecuteRefund(ret)}
                      className="px-4 py-2 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.14em] uppercase"
                    >
                      {processingRefundId === ret.id ? 'Processing Refund...' : 'Issue Refund'}
                    </button>
                  </div>
                )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ORDERS (filtered by section)
  const filterByOrderTab = (o: OrderRecord) => {
    if (section === 'orders_pending') {
      return o.status === 'pending' || o.status === 'payment_confirmed';
    }
    if (section === 'orders_processing') {
      return o.status === 'processing' || o.status === 'ready_for_dispatch';
    }
    if (section === 'orders_shipped') return o.status === 'shipped';
    if (section === 'orders_delivered') return o.status === 'delivered';
    if (section === 'orders_cancelled') return o.status === 'cancelled' || o.status === 'refunded';
    return true;
  };

  const filteredOrders = orders
    .filter(filterByOrderTab)
    .filter((o) => {
      if (!orderSearch.trim()) return true;
      const q = orderSearch.toLowerCase();
      return `${o.orderNumber} ${o.customerName} ${o.customerEmail}`.toLowerCase().includes(q);
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl">Order Fulfillment</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Update order statuses, attach courier tracking, trigger transactional emails, and print invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportOrdersReport(filteredOrders)}
          className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
        >
          Export Orders CSV
        </button>
      </div>

      <input
        type="text"
        aria-label="Search orders"
        placeholder="Search by order number, customer name, or email..."
        value={orderSearch}
        onChange={(e) => setOrderSearch(e.target.value)}
        className="w-full max-w-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs"
      />

      {filteredOrders.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-8 text-sm text-neutral-500">
          No orders matching this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((o) => {
            const draft = trackingDrafts[o.id] || {
              carrier: o.trackingCarrier || '',
              number: o.trackingNumber || '',
              url: o.trackingUrl || '',
            };
            const createdMs = toMillis(o.createdAt);
            return (
              <div
                key={o.id}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                  <div>
                    <div className="flex items-center gap-3">
                      <p className="font-mono text-sm font-medium">{o.orderNumber}</p>
                      {createdMs && (
                        <span className="text-[11px] text-neutral-500">
                          {new Date(createdMs).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
                      {o.customerName} · {o.customerEmail}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      {o.shippingAddress}, {o.shippingCity}, {o.shippingCountry}
                    </p>
                  </div>

                  <div className="text-right tabular-nums space-y-1">
                    <p className="text-base font-medium">
                      {formatMoney(o.total, o.currency || 'GBP')}
                    </p>
                    <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                      {o.paymentProvider.replace('_', ' ')} · {o.paymentStatus.replace('_', ' ')}
                      {o.currency ? ` · ${o.currency}` : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(o)}
                      className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] underline underline-offset-4"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print Invoice</span>
                    </button>
                  </div>
                </div>

                <div className="text-xs text-neutral-600 dark:text-neutral-300 space-y-2.5">
                  {o.items.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 aspect-[3/4] bg-[#F4F4F4] dark:bg-neutral-800 overflow-hidden shrink-0 border border-neutral-200 dark:border-neutral-700">
                          <ResilientImage
                            src={resolveItemImage(it.productId, it.image)}
                            alt={it.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-neutral-950 dark:text-neutral-100 truncate">
                            {it.name}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {it.size} · {it.colorName} × {it.quantity}
                          </p>
                        </div>
                      </div>
                      <span className="tabular-nums font-medium shrink-0">
                        {formatMoney(it.price * it.quantity, o.currency || 'GBP')}
                      </span>
                    </div>
                  ))}
                  {typeof o.taxAmount === 'number' && o.taxAmount > 0 && (
                    <p className="text-[11px] text-neutral-500 pt-1 border-t border-neutral-100 dark:border-neutral-800">
                      {taxLabel || 'Tax'}: {formatMoney(o.taxAmount, o.currency || 'GBP')}
                      {o.shippingMethod ? ` · Delivery: ${o.shippingMethod}` : ''}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 items-center">
                  <select
                    aria-label={`Order status for ${o.orderNumber}`}
                    value={o.status}
                    onChange={(e) =>
                      void handleUpdateOrder(o, e.target.value as OrderStatus, o.paymentStatus)
                    }
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
                  >
                    <option value="pending">Pending</option>
                    <option value="payment_confirmed">Payment Confirmed</option>
                    <option value="processing">Processing</option>
                    <option value="ready_for_dispatch">Ready for Dispatch</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="returned">Returned</option>
                    <option value="refunded">Refunded</option>
                  </select>

                  <select
                    aria-label={`Payment status for ${o.orderNumber}`}
                    value={o.paymentStatus}
                    onChange={(e) =>
                      void handleUpdateOrder(o, o.status, e.target.value as PaymentStatus)
                    }
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
                  >
                    <option value="awaiting_payment">Awaiting Payment</option>
                    <option value="paid">Paid</option>
                    <option value="failed">Failed</option>
                    <option value="refunded">Refunded</option>
                  </select>

                  <input
                    type="text"
                    placeholder="Courier (DHL / DPD)"
                    value={draft.carrier}
                    onChange={(e) =>
                      setTrackingDrafts({
                        ...trackingDrafts,
                        [o.id]: { ...draft, carrier: e.target.value },
                      })
                    }
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                  />

                  <input
                    type="text"
                    placeholder="Tracking Number"
                    value={draft.number}
                    onChange={(e) =>
                      setTrackingDrafts({
                        ...trackingDrafts,
                        [o.id]: { ...draft, number: e.target.value },
                      })
                    }
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
                  />

                  <button
                    type="button"
                    onClick={() => void handleUpdateOrder(o, o.status, o.paymentStatus, draft)}
                    className="px-3 py-2 border border-neutral-950 dark:border-white text-xs tracking-[0.12em] uppercase"
                  >
                    Save Tracking
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PrintableInvoiceModal
        order={invoiceOrder}
        products={products}
        storeName={storeName}
        supportEmail={supportEmail}
        taxLabel={taxLabel}
        onClose={() => setInvoiceOrder(null)}
      />
    </div>
  );
}
