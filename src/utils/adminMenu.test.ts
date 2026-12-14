import test from 'node:test';
import assert from 'node:assert/strict';
import {
  moveAdminGroup,
  moveAdminMenuItem,
  resolveOrderedAdminMenu,
  serializeAdminMenuOrder,
} from './adminMenu';

const sampleDefault = [
  {
    group: 'OVERVIEW',
    items: [
      { id: 'overview', label: 'Dashboard' },
      { id: 'analytics_summary', label: 'Analytics Summary' },
    ],
  },
  {
    group: 'STORE MANAGEMENT',
    items: [
      { id: 'products', label: 'Products' },
      { id: 'categories', label: 'Categories' },
      { id: 'banners', label: 'Banners' },
    ],
  },
  {
    group: 'SETTINGS',
    items: [
      { id: 'store_settings', label: 'Store Settings' },
      { id: 'email_settings', label: 'Email Settings' },
    ],
  },
];

test('resolveOrderedAdminMenu preserves default structure when no saved order exists', () => {
  const resolved = resolveOrderedAdminMenu(sampleDefault);
  assert.deepEqual(resolved, sampleDefault);
});

test('resolveOrderedAdminMenu respects saved group and item order and restores missing items safely', () => {
  const saved = [
    { group: 'SETTINGS', itemIds: ['email_settings', 'store_settings'] },
    { group: 'STORE MANAGEMENT', itemIds: ['categories', 'products'] }, // banners omitted
  ];
  const resolved = resolveOrderedAdminMenu(sampleDefault, saved);
  assert.deepEqual(
    resolved.map((g) => g.group),
    ['SETTINGS', 'STORE MANAGEMENT', 'OVERVIEW']
  );
  assert.deepEqual(
    resolved[0].items.map((i) => i.id),
    ['email_settings', 'store_settings']
  );
  assert.deepEqual(
    resolved[1].items.map((i) => i.id),
    ['categories', 'products', 'banners']
  );
  assert.deepEqual(
    resolved[2].items.map((i) => i.id),
    ['overview', 'analytics_summary']
  );
});

test('moveAdminGroup and moveAdminMenuItem reorder deterministically and serialize cleanly', () => {
  const movedGroup = moveAdminGroup(sampleDefault, 1, -1);
  assert.equal(movedGroup[0].group, 'STORE MANAGEMENT');
  assert.equal(movedGroup[1].group, 'OVERVIEW');

  const movedItem = moveAdminMenuItem(movedGroup, 0, 2, -1);
  assert.deepEqual(
    movedItem[0].items.map((i) => i.id),
    ['products', 'banners', 'categories']
  );

  const serialized = serializeAdminMenuOrder(movedItem);
  assert.deepEqual(serialized[0], {
    group: 'STORE MANAGEMENT',
    itemIds: ['products', 'banners', 'categories'],
  });
});
