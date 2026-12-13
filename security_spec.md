# WEALVANO CLOTHING — Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any collection not explicitly matched is denied for all reads and writes.
2. **Verified Admin Bootstrapping**: Admin privileges require `request.auth != null && request.auth.token.email_verified == true` and either a bootstrapped admin email (`rawmarket03@gmail.com`, `rawmarket360@gmail.com`) or an existing `/admins/{uid}` marker document.
3. **Catalog & Margin Protection**: Only admins may create, update, or delete `/products/{productId}` (including GBP & NGN pricing), `/promoBanners/{bannerId}`, `/siteSettings/{settingId}` (including tax, FX rates, branding, and store name toggles), and `/discountCodes/{codeId}`. Wholesale `costPrice` is isolated in admin-only `/productMeta/{productId}` so cost margins are never exposed publicly.
4. **Discount Code Anti-Scraping**: Shoppers may only fetch a single `/discountCodes/{codeId}` by exact ID (`get`), never `list` all codes.
5. **PII & Status Isolation**: Customer PII (`email`, `phone`, `addressLine1`, `city`, `postalCode`, `country`), `marketingOptIn`, `accountStatus`, and `internalNotes` live in `/users/{userId}/private/{docId}` readable by owner or admin; only admins may change `accountStatus` or `internalNotes`.
6. **Order Privacy & State Locking**:
   - Signed-in order creation must set `userId == request.auth.uid`; guest order creation (`request.auth == null`) must set `userId == 'guest'`.
   - Orders must start with `status == 'pending'`, valid `paymentStatus` (`'awaiting_payment'` or `'paid'`), and `createdAt == request.time`.
   - Order reads (`get`, `list`) are restricted to the owning authenticated user (`resource.data.userId == request.auth.uid`) or an admin.
   - Only admins may update order `status`, `paymentStatus`, tracking info, or refund fields.
7. **Returns & Refunds Isolation**: Signed-in customers may create `/returns/{returnId}` for themselves with initial `status == 'requested'` and `createdAt == request.time`, and read only their own return requests. Only admins may review, approve, reject, or mark refunds.
8. **Analytics & Abandoned Carts Privacy**: Guests/shoppers may only write (`create`) validated consent-gated `/analyticsEvents/{id}` and heartbeat `/visitorSessions/{id}` documents; only admins may read/list/delete telemetry. `/abandonedCarts/{userId}` is accessible strictly by the owning user or an admin.
9. **Wholesale & Newsletter PII Protection**: Anyone may submit (`create`) a `/wholesaleEnquiries/{id}` or `/newsletterSubscribers/{id}` with initial status (`'new'` / `'subscribed'`) and server `request.time`; only admins may list or read them.
10. **Admin-Only Operations & Immutable Audit Trail**: `/expenses`, `/inventoryMovements`, `/emailTemplates`, `/emailCampaigns`, `/customerSegments`, and `/adminNotifications` are strictly admin-only. `/adminAuditLogs` allows admin read & create only (`update` and `delete` denied).
11. **Path ID Hardening**: All single-document operations validate `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, <= 128 chars).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Product**: Non-admin or admin sends `{ ...validProduct, shadowFlag: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Unverified Admin Email Spoof**: User with `email: "rawmarket03@gmail.com"` and `email_verified: false` attempts to write `/products/p1` -> Rejected by `email_verified == true`.
3. **Self-Assigned Admin Escalation**: Regular user writes `/admins/{theirUid}` -> Rejected by `isAdmin()`.
4. **Discount Code Enumeration**: Regular shopper calls `getDocs(collection(db, 'discountCodes'))` (`list`) -> Rejected because `allow list` requires `isAdmin()`.
5. **Cross-User PII & Account Status Escalation**: Signed-in user A tries to read user B's `/users/userB/private/profile`, or attempts to change their own `accountStatus` from `'suspended'` to `'active'` -> Rejected by `isAdmin()` check on status updates.
6. **Order Impersonation**: Signed-in user A creates an order with `userId: 'userB'` -> Rejected by `incoming().userId == request.auth.uid`.
7. **Order / Return Status Shortcutting**: Customer updates their own order `status` to `'delivered'` or return `status` to `'refunded'` -> Rejected because order & return updates require `isAdmin()`.
8. **Guest Order List Scraping**: Unauthenticated or signed-in non-admin user queries `/orders` with `userId == 'guest'` -> Rejected because `allow list` requires `isAdmin() || (isVerified() && existing().userId == request.auth.uid)`.
9. **Wholesale / Telemetry / Email Scraping**: Non-admin queries `/wholesaleEnquiries`, `/analyticsEvents`, `/productMeta`, or `/emailCampaigns` -> Rejected by `isAdmin()`.
10. **Newsletter Subscriber Scraping**: Non-admin reads `/newsletterSubscribers/{id}` -> Rejected by `allow get, list: if isAdmin()`.
11. **Oversized ID Poisoning**: Attacker targets `/products/${'a'.repeat(200)}` -> Rejected by `isValidId()`.
12. **Client-Forged Timestamp or Audit Log Tampering**: Client submits an order/return with forged `createdAt`, or tries to `update`/`delete` `/adminAuditLogs/{id}` -> Rejected by `request.time` and immutable log rules.
