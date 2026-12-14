import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('firestore.rules includes default-deny catch-all and rules_version 2', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #1 & #11: enforces strict key allowlists and path ID hardening', () => {
  assert.match(rulesContent, /function isValidId\(id\)/);
  assert.match(rulesContent, /data\.keys\(\)\.hasAll/);
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly/);
});

test('Dirty Dozen #2: admin verification mandates email_verified == true for both admins', () => {
  assert.match(rulesContent, /function isVerified\(\) \{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/);
  assert.match(rulesContent, /function isAdmin\(\) \{\s*return isVerified\(\)/);
  assert.match(rulesContent, /rawmarket03@gmail\.com/);
  assert.match(rulesContent, /rawmarket360@gmail\.com/);
  assert.match(rulesContent, /brandDisplayMode in \['name', 'logo', 'both'\]/);
  assert.match(rulesContent, /data\.socialLinks\.size\(\) <= 15/);
  assert.match(rulesContent, /data\.priceNgn <= 50000000/);
  assert.match(rulesContent, /data\.taxRatePercent <= 50/);
  assert.match(rulesContent, /data\.defaultStoreRegion in \['NG', 'GB', 'US', 'EU', 'CA'\]/);
  assert.match(rulesContent, /data\.category\.matches\('\^\[a-z0-9-\]\+\$'\)/);
  assert.match(rulesContent, /data\.categories\.size\(\) <= 30/);
  assert.match(rulesContent, /data\.adminMenuOrder\.size\(\) <= 15/);
});

test('Dirty Dozen #4, #8, #9, #10: list queries enforce ownership or admin across sensitive collections', () => {
  assert.match(rulesContent, /match \/discountCodes\/\{codeId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesContent, /match \/wholesaleEnquiries\/\{enquiryId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesContent, /match \/newsletterSubscribers\/\{subscriberId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesContent, /match \/orders\/\{orderId\}[\s\S]*?allow list: if isAdmin\(\) \|\| \(isVerified\(\) && existing\(\)\.userId == request\.auth\.uid\);/);
  assert.match(rulesContent, /match \/returns\/\{returnId\}[\s\S]*?allow list: if isAdmin\(\) \|\| \(isVerified\(\) && existing\(\)\.userId == request\.auth\.uid\);/);
  assert.match(rulesContent, /match \/analyticsEvents\/\{eventId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesContent, /match \/productMeta\/\{productId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesContent, /match \/emailCampaigns\/\{campaignId\}[\s\S]*?allow list: if isAdmin\(\);/);
});

test('Dirty Dozen #5, #6, #7, #12: PII isolation, status locking, immutable audit logs, and server timestamps', () => {
  assert.match(rulesContent, /match \/private\/\{docId\}[\s\S]*?allow get: if isValidId\(userId\) && isValidId\(docId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);
  assert.match(rulesContent, /incoming\(\)\.status == 'pending'/);
  assert.match(rulesContent, /incoming\(\)\.status == 'requested'/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /match \/adminAuditLogs\/\{logId\}[\s\S]*?allow update: if false;\s*allow delete: if false;/);
});
