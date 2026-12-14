import type { AdminMenuGroupOrder } from '../types/store';

export interface AdminMenuItemSpec<T extends string = string> {
  id: T;
  label: string;
}

export interface AdminMenuGroupSpec<T extends string = string> {
  group: string;
  items: Array<AdminMenuItemSpec<T>>;
}

export function resolveOrderedAdminMenu<T extends string>(
  defaultGroups: Array<AdminMenuGroupSpec<T>>,
  customOrder?: AdminMenuGroupOrder[]
): Array<AdminMenuGroupSpec<T>> {
  const itemLookup = new Map<T, AdminMenuItemSpec<T>>();
  const defaultGroupMap = new Map<string, Array<AdminMenuItemSpec<T>>>();
  const groupNamesOrder = defaultGroups.map((g) => g.group);

  for (const grp of defaultGroups) {
    defaultGroupMap.set(grp.group, grp.items);
    for (const item of grp.items) {
      itemLookup.set(item.id, item);
    }
  }

  if (!Array.isArray(customOrder) || customOrder.length === 0) {
    return defaultGroups.map((g) => ({ group: g.group, items: [...g.items] }));
  }

  const assignedIds = new Set<T>();
  const resolvedGroups = new Map<string, Array<AdminMenuItemSpec<T>>>();
  const orderedGroupNames: string[] = [];

  for (const savedGrp of customOrder) {
    if (!defaultGroupMap.has(savedGrp.group) || resolvedGroups.has(savedGrp.group)) continue;
    const validItems: Array<AdminMenuItemSpec<T>> = [];
    for (const rawId of savedGrp.itemIds || []) {
      const id = rawId as T;
      const spec = itemLookup.get(id);
      if (spec && !assignedIds.has(id)) {
        assignedIds.add(id);
        validItems.push(spec);
      }
    }
    resolvedGroups.set(savedGrp.group, validItems);
    orderedGroupNames.push(savedGrp.group);
  }

  // Ensure any newly introduced default groups are appended
  for (const gName of groupNamesOrder) {
    if (!resolvedGroups.has(gName)) {
      resolvedGroups.set(gName, []);
      orderedGroupNames.push(gName);
    }
  }

  // Ensure no default item is ever lost
  for (const grp of defaultGroups) {
    const targetList = resolvedGroups.get(grp.group)!;
    for (const item of grp.items) {
      if (!assignedIds.has(item.id)) {
        assignedIds.add(item.id);
        targetList.push(item);
      }
    }
  }

  return orderedGroupNames
    .map((groupName) => ({
      group: groupName,
      items: resolvedGroups.get(groupName) || [],
    }))
    .filter((g) => g.items.length > 0);
}

export function serializeAdminMenuOrder<T extends string>(
  groups: Array<AdminMenuGroupSpec<T>>
): AdminMenuGroupOrder[] {
  return groups.map((g) => ({
    group: g.group,
    itemIds: g.items.map((i) => i.id),
  }));
}

export function moveAdminGroup<T extends string>(
  groups: Array<AdminMenuGroupSpec<T>>,
  groupIndex: number,
  delta: -1 | 1
): Array<AdminMenuGroupSpec<T>> {
  const targetIndex = groupIndex + delta;
  if (
    groupIndex < 0 ||
    groupIndex >= groups.length ||
    targetIndex < 0 ||
    targetIndex >= groups.length
  ) {
    return groups;
  }
  const next = groups.map((g) => ({ group: g.group, items: [...g.items] }));
  const [picked] = next.splice(groupIndex, 1);
  next.splice(targetIndex, 0, picked);
  return next;
}

export function moveAdminMenuItem<T extends string>(
  groups: Array<AdminMenuGroupSpec<T>>,
  groupIndex: number,
  itemIndex: number,
  delta: -1 | 1
): Array<AdminMenuGroupSpec<T>> {
  const grp = groups[groupIndex];
  if (!grp) return groups;
  const targetItemIndex = itemIndex + delta;
  if (
    itemIndex < 0 ||
    itemIndex >= grp.items.length ||
    targetItemIndex < 0 ||
    targetItemIndex >= grp.items.length
  ) {
    return groups;
  }
  const next = groups.map((g) => ({ group: g.group, items: [...g.items] }));
  const targetItems = next[groupIndex].items;
  const [picked] = targetItems.splice(itemIndex, 1);
  targetItems.splice(targetItemIndex, 0, picked);
  return next;
}
