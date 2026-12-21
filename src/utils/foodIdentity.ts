import type { CloudFood, CloudFoodSource, CustomFood, FoodSearchResult } from '../types';

/**
 * Normalizes brand names, especially for Taiwanese convenience stores:
 * 7-11 / 7-Eleven / 統一超商 -> '7-11'
 * 全家 / 全家便利商店 / FamilyMart -> '全家'
 * 萊爾富 / Hi-Life -> '萊爾富'
 * OK / OK超商 / OK·MART / OKmart -> 'OK'
 */
export function normalizeBrandName(brandName: string): string {
  const b = (brandName || '').trim();
  if (!b || b === '自訂飲食') return '自訂';

  if (/^(7-?11|7-?eleven|seven(-?eleven)?|統一超商|小七|711)$/i.test(b) || /7-?eleven/i.test(b) || /統一超商/.test(b)) {
    return '7-11';
  }
  if (/^(全家(便利商店)?|familymart)$/i.test(b) || /全家便利商店/.test(b) || /familymart/i.test(b)) {
    return '全家';
  }
  if (/^(萊爾富(便利商店)?|hi-?life)$/i.test(b) || /萊爾富/.test(b) || /hi-?life/i.test(b)) {
    return '萊爾富';
  }
  if (/^(ok(超商|便利商店|mart|·mart)?)$/i.test(b) || /ok(超商|mart|·mart)/i.test(b)) {
    return 'OK';
  }

  return b;
}

/**
 * Deterministic DJB2 32-bit signed integer hash converted to Base36.
 */
export function safeStringHash(str: string): string {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) + str.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Generates a deterministic Firestore document ID for a given collection source.
 * Keeps compatibility with legacy search lookups.
 */
export function generateDeterministicDocIdForSource(
  source: CloudFoodSource,
  food: { brand?: string; name: string; servingUnit?: string; barcode?: string }
): string {
  const nameTrimmed = (food.name || '').trim();
  if (source === 'cloud_foods') {
    const normBrand = normalizeBrandName(food.brand || '');
    const cleanBrand = normBrand.toLowerCase().replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '');
    const cleanName = nameTrimmed.toLowerCase().replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '');
    const cleanUnit = (food.servingUnit || 'g').trim().toLowerCase().replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '');
    const rawKey = `${normBrand}___${nameTrimmed}___${cleanUnit}`;
    const hash = safeStringHash(rawKey);
    const prefix = cleanBrand ? `${cleanBrand}_` : '';
    const namePart = cleanName.slice(0, 16);
    return `cf_${prefix}${namePart}_${hash}`;
  }

  if (source === 'open_foods') {
    const rawBrand = (food.brand || '').trim();
    const normBrand = rawBrand ? normalizeBrandName(rawBrand) : 'Open Food Facts';
    const cleanBrand = normBrand.toLowerCase().replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '');
    const cleanName = nameTrimmed.toLowerCase().replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '');
    const cleanUnit = (food.servingUnit || 'g').trim().toLowerCase().replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '');
    const cleanBarcode = (food.barcode || '').trim();
    const rawKey = `${normBrand}___${nameTrimmed}___${cleanUnit}___${cleanBarcode}`;
    const hash = safeStringHash(rawKey);
    const prefix = cleanBrand ? `${cleanBrand}_` : 'off_';
    const namePart = cleanName.slice(0, 16);
    return `of_${prefix}${namePart}_${hash}`;
  }

  if (source === 'subway_foods') {
    const cleanName = nameTrimmed.toLowerCase().replace(/\s+/g, '');
    return `subway_${safeStringHash(cleanName)}`;
  }

  if (source === 'mcdonald_foods') {
    const cleanName = nameTrimmed.toLowerCase().replace(/\s+/g, '');
    return `mcd_${safeStringHash(cleanName)}`;
  }

  // family_foods does not use name/brand/unit hashing
  return '';
}

/**
 * Generates a permanent, unique custom food ID.
 */
export function generateStableCustomFoodId(now: number = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `custom_${now}_${rand}`;
}

/**
 * Checks whether an ID represents a user-owned/legacy custom food ID
 * rather than a pure cloud/official preset ID.
 */
export function hasCustomId(id?: string): boolean {
  const clean = (id || '').trim();
  if (!clean) return false;
  if (clean.startsWith('custom_')) return true;
  if (/^(cloud_|open_|off_|family_|mcd_|subway_|tfda_|preset_|cf_|of_)/.test(clean)) {
    return false;
  }
  return true;
}

/**
 * Extracts raw Firestore document ID and collection source from a prefixed FoodSearchResult ID.
 */
export function extractCloudLinkFromId(id?: string): { cloudDocId?: string; cloudSource?: CloudFoodSource } {
  const clean = (id || '').trim();
  if (!clean) return {};

  if (clean.startsWith('cloud_')) {
    return { cloudDocId: clean.slice('cloud_'.length), cloudSource: 'cloud_foods' };
  }
  if (clean.startsWith('open_')) {
    return { cloudDocId: clean.slice('open_'.length), cloudSource: 'open_foods' };
  }
  if (clean.startsWith('family_family_')) {
    return { cloudDocId: clean.slice('family_'.length), cloudSource: 'family_foods' };
  }
  if (clean.startsWith('family_')) {
    return { cloudDocId: clean, cloudSource: 'family_foods' };
  }
  if (clean.startsWith('mcd_mcd_')) {
    return { cloudDocId: clean.slice('mcd_'.length), cloudSource: 'mcdonald_foods' };
  }
  if (clean.startsWith('mcd_')) {
    return { cloudDocId: clean, cloudSource: 'mcdonald_foods' };
  }
  if (clean.startsWith('subway_subway_')) {
    return { cloudDocId: clean.slice('subway_'.length), cloudSource: 'subway_foods' };
  }
  if (clean.startsWith('subway_')) {
    return { cloudDocId: clean, cloudSource: 'subway_foods' };
  }
  if (clean.startsWith('cf_')) {
    return { cloudDocId: clean, cloudSource: 'cloud_foods' };
  }
  if (clean.startsWith('of_')) {
    return { cloudDocId: clean, cloudSource: 'open_foods' };
  }
  return {};
}

/**
 * Determines whether a food belongs to "本機自訂" (non-exclusive with cloud identity).
 * Rule: hasLegacyId || !hasCloudDocId
 */
export function isLocalCustomFood(food: {
  id?: string;
  isUserCustom?: boolean;
  isLocalPreset?: boolean;
  cloudDocId?: string;
}): boolean {
  if (food.isLocalPreset) return false;
  const hasLegacyId = Boolean(food.isUserCustom) || hasCustomId(food.id);
  const resolvedCloudDocId =
    (food.cloudDocId || '').trim() || extractCloudLinkFromId(food.id).cloudDocId || '';
  const hasCloudDocId = Boolean(resolvedCloudDocId);
  return hasLegacyId || !hasCloudDocId;
}

/**
 * Determines whether a food is linked to or comes from the cloud food database.
 * Can be true at the same time as isLocalCustomFood().
 */
export function isCloudLinkedFood(food: {
  id?: string;
  cloudDocId?: string;
  isCloudPreset?: boolean;
}): boolean {
  if (food.isCloudPreset) return true;
  if ((food.cloudDocId || '').trim()) return true;
  return false;
}

/**
 * Detects whether changing name/brand/unit (or barcode for open_foods) will change
 * the deterministic Firestore document ID for an already-linked cloud food.
 */
export function resolveCloudDocIdChange(params: {
  oldCloudDocId?: string;
  oldCloudSource?: CloudFoodSource;
  targetSource?: CloudFoodSource;
  brand?: string;
  name: string;
  servingUnit?: string;
  barcode?: string;
}): {
  willChange: boolean;
  oldDocId?: string;
  newDocId?: string;
  source?: CloudFoodSource;
} {
  const oldDocId = (params.oldCloudDocId || '').trim();
  const source = params.targetSource || params.oldCloudSource || 'cloud_foods';
  const nameTrimmed = (params.name || '').trim();

  if (!nameTrimmed) {
    return { willChange: false, oldDocId: oldDocId || undefined, source };
  }

  const newDocId = generateDeterministicDocIdForSource(source, {
    brand: params.brand,
    name: nameTrimmed,
    servingUnit: params.servingUnit,
    barcode: params.barcode,
  });

  if (!oldDocId || !newDocId) {
    return { willChange: false, oldDocId: oldDocId || undefined, newDocId: newDocId || undefined, source };
  }

  const sameCollection = !params.oldCloudSource || params.oldCloudSource === source;
  return {
    willChange: sameCollection && newDocId !== oldDocId,
    oldDocId,
    newDocId,
    source,
  };
}

/**
 * In-place upsert into a CustomFood list.
 * Matches strictly by fixed `id` (never by name + brand) so edits never create duplicates
 * or merge distinct custom foods that share the same name/brand.
 */
export function upsertCustomFoodInList(
  list: CustomFood[],
  incoming: CustomFood,
  now: number = Date.now()
): { list: CustomFood[]; saved: CustomFood; isUpdate: boolean } {
  const nextList = [...list];
  const finalBrand = (incoming.brand || '').trim() || '自訂';
  const rawIncomingId = (incoming.id || '').trim();

  let index = rawIncomingId ? nextList.findIndex((f) => f.id === rawIncomingId) : -1;
  // Support legacy UI wrapper prefix `custom_<existingId>` without ever mutating stored `id`
  if (index < 0 && rawIncomingId.startsWith('custom_')) {
    const stripped = rawIncomingId.slice('custom_'.length);
    if (stripped) {
      index = nextList.findIndex((f) => f.id === stripped);
    }
  }

  if (index >= 0) {
    const existing = nextList[index];
    const monotonicUpdatedAt = Math.max(now, (existing.updatedAt || 0) + 1);
    const saved: CustomFood = {
      ...existing,
      ...incoming,
      id: existing.id, // Permanently immutable once created
      brand: finalBrand,
      updatedAt: monotonicUpdatedAt,
      cloudDocId: incoming.cloudDocId !== undefined ? incoming.cloudDocId : existing.cloudDocId,
      cloudSource: incoming.cloudSource !== undefined ? incoming.cloudSource : existing.cloudSource,
      cloudUpdatedAt: incoming.cloudUpdatedAt !== undefined ? incoming.cloudUpdatedAt : existing.cloudUpdatedAt,
    };
    nextList[index] = saved;
    return { list: nextList, saved, isUpdate: true };
  }

  const fixedId =
    rawIncomingId && hasCustomId(rawIncomingId)
      ? rawIncomingId
      : generateStableCustomFoodId(now);
  const extractedLink =
    rawIncomingId && !hasCustomId(rawIncomingId) ? extractCloudLinkFromId(rawIncomingId) : {};

  const saved: CustomFood = {
    ...incoming,
    id: fixedId,
    brand: finalBrand,
    updatedAt: Math.max(now, incoming.updatedAt || 0),
    cloudDocId: incoming.cloudDocId || extractedLink.cloudDocId,
    cloudSource: incoming.cloudSource || extractedLink.cloudSource,
  };
  nextList.unshift(saved);
  return { list: nextList, saved, isUpdate: false };
}

function pickPreferredBrand(primaryBrand?: string, fallbackBrand?: string): string {
  const p = (primaryBrand || '').trim();
  const f = (fallbackBrand || '').trim();
  if (p && p !== '自訂') return p;
  if (f && f !== '自訂') return f;
  return p || f || '自訂';
}

function mergeTwoFoodRecords(a: CustomFood, b: CustomFood): CustomFood {
  const aTime = a.updatedAt || 0;
  const bTime = b.updatedAt || 0;
  const newer = bTime > aTime ? b : a;
  const older = bTime > aTime ? a : b;

  return {
    ...older,
    ...newer,
    id: hasCustomId(a.id) ? a.id : (hasCustomId(b.id) ? b.id : newer.id),
    name: (newer.name || '').trim() || (older.name || '').trim(),
    brand: pickPreferredBrand(newer.brand, older.brand),
    barcode: (newer.barcode || '').trim() || (older.barcode || '').trim() || undefined,
    cloudDocId: newer.cloudDocId || older.cloudDocId,
    cloudSource: newer.cloudSource || older.cloudSource,
    cloudUpdatedAt: Math.max(a.cloudUpdatedAt || 0, b.cloudUpdatedAt || 0) || undefined,
    isSharedToCloud: newer.isSharedToCloud ?? older.isSharedToCloud,
    updatedAt: Math.max(aTime, bTime),
  };
}

/**
 * Safely deduplicates a list of CustomFood records.
 * Protection rule: If two items BOTH have non-empty, DIFFERENT custom IDs,
 * they are NEVER merged even if normalized name+brand or derived cloudDocId matches.
 */
export function dedupeCustomFoodsSafe(foods: CustomFood[]): CustomFood[] {
  const result: CustomFood[] = [];

  for (const incoming of foods) {
    const incomingHasCustomId = hasCustomId(incoming.id);
    const incomingNameBrand = `${(incoming.name || '').trim().toLowerCase()}___${normalizeBrandName(incoming.brand || '').toLowerCase()}`;

    let matchIndex = -1;

    for (let i = 0; i < result.length; i++) {
      const existing = result[i];
      const existingHasCustomId = hasCustomId(existing.id);

      // Exact same ID always merges in-place
      if (incoming.id && existing.id && incoming.id === existing.id) {
        matchIndex = i;
        break;
      }

      // Protection: two distinct non-empty custom IDs must NEVER be merged
      if (incomingHasCustomId && existingHasCustomId && incoming.id !== existing.id) {
        continue;
      }

      // Match by same cloudDocId when at least one side lacks a custom ID
      if (
        incoming.cloudDocId &&
        existing.cloudDocId &&
        incoming.cloudDocId === existing.cloudDocId &&
        (!incoming.cloudSource || !existing.cloudSource || incoming.cloudSource === existing.cloudSource)
      ) {
        matchIndex = i;
        break;
      }

      // Match by normalized name + brand only when at least one side lacks a custom ID
      const existingNameBrand = `${(existing.name || '').trim().toLowerCase()}___${normalizeBrandName(existing.brand || '').toLowerCase()}`;
      if (incomingNameBrand === existingNameBrand && incomingNameBrand !== '___自訂') {
        matchIndex = i;
        break;
      }
    }

    if (matchIndex >= 0) {
      result[matchIndex] = mergeTwoFoodRecords(result[matchIndex], incoming);
    } else {
      result.push(incoming);
    }
  }

  return result;
}

export interface IncomingCloudFoodPayload extends Partial<CustomFood> {
  cloudDocId?: string;
  cloudSource?: CloudFoodSource;
  cloudUpdatedAt?: number;
}

/**
 * Merges incoming cloud foods into local custom foods while preventing stale cloud records
 * from overwriting newer local edits, and preserving local fixed custom IDs.
 */
export function mergeCloudFoodsIntoLocalCustom(
  localFoods: CustomFood[],
  cloudFoods: IncomingCloudFoodPayload[]
): CustomFood[] {
  const result = localFoods.map((f) => ({ ...f }));

  for (const cloud of cloudFoods) {
    const cloudDocId = (cloud.cloudDocId || '').trim() || extractCloudLinkFromId(cloud.id).cloudDocId || '';
    const cloudSource: CloudFoodSource | undefined =
      cloud.cloudSource || extractCloudLinkFromId(cloud.id).cloudSource || (cloudDocId ? 'cloud_foods' : undefined);
    const cloudUpdatedAt = Number(cloud.cloudUpdatedAt || cloud.updatedAt || 0);
    const cloudNameBrand = `${(cloud.name || '').trim().toLowerCase()}___${normalizeBrandName(cloud.brand || '').toLowerCase()}`;

    // 1. Prefer exact cloudDocId match
    let matchIndex = cloudDocId
      ? result.findIndex(
          (local) =>
            local.cloudDocId === cloudDocId &&
            (!local.cloudSource || !cloudSource || local.cloudSource === cloudSource)
        )
      : -1;

    // 2. Fallback: exact custom ID match if provided
    if (matchIndex < 0 && cloud.id && hasCustomId(cloud.id)) {
      matchIndex = result.findIndex((local) => local.id === cloud.id);
    }

    // 3. Fallback: normalized name+brand ONLY if there is a single unlinked match
    //    (never force-merge when multiple distinct custom IDs share the same name+brand)
    if (matchIndex < 0 && cloudNameBrand !== '___自訂') {
      const candidates: number[] = [];
      for (let i = 0; i < result.length; i++) {
        const local = result[i];
        const localNB = `${(local.name || '').trim().toLowerCase()}___${normalizeBrandName(local.brand || '').toLowerCase()}`;
        const hasDifferentCloudDoc = Boolean(local.cloudDocId && cloudDocId && local.cloudDocId !== cloudDocId);
        if (localNB === cloudNameBrand && !hasDifferentCloudDoc) {
          candidates.push(i);
        }
      }
      if (candidates.length === 1) {
        matchIndex = candidates[0];
      }
    }

    if (matchIndex < 0) {
      // No local custom food matched: do not turn arbitrary cloud foods into local custom foods
      continue;
    }

    const local = result[matchIndex];
    const localUpdatedAt = Number(local.updatedAt || 0);
    const isLocalNewer = cloudUpdatedAt > 0 && localUpdatedAt > cloudUpdatedAt;

    if (isLocalNewer) {
      // Local custom version is newer: never overwrite name, brand, barcode, or nutrition!
      // Only fill in cloud linking metadata if missing locally.
      if (!local.cloudDocId && cloudDocId) {
        result[matchIndex] = {
          ...local,
          cloudDocId,
          cloudSource,
          cloudUpdatedAt,
        };
      }
      continue;
    }

    // Cloud is newer or local has no newer timestamp: merge while preserving fixed local ID
    result[matchIndex] = {
      ...local,
      name: (cloud.name || '').trim() || local.name,
      brand: pickPreferredBrand(cloud.brand, local.brand),
      barcode: (cloud.barcode || '').trim() || local.barcode || undefined,
      servingAmount: cloud.servingAmount !== undefined ? Number(cloud.servingAmount) : local.servingAmount,
      servingUnit: (cloud.servingUnit || '').trim() || local.servingUnit,
      calories: cloud.calories !== undefined ? Number(cloud.calories) : local.calories,
      carbs: cloud.carbs !== undefined ? Number(cloud.carbs) : local.carbs,
      sugars: cloud.sugars !== undefined ? Number(cloud.sugars) : local.sugars,
      fiber: cloud.fiber !== undefined ? Number(cloud.fiber) : local.fiber,
      protein: cloud.protein !== undefined ? Number(cloud.protein) : local.protein,
      fat: cloud.fat !== undefined ? Number(cloud.fat) : local.fat,
      sodium: cloud.sodium !== undefined ? Number(cloud.sodium) : local.sodium,
      potassium: cloud.potassium !== undefined ? Number(cloud.potassium) : local.potassium,
      imageUrl: cloud.imageUrl || local.imageUrl,
      id: local.id, // Always preserve existing local custom ID
      cloudDocId: cloudDocId || local.cloudDocId,
      cloudSource: cloudSource || local.cloudSource,
      cloudUpdatedAt: cloudUpdatedAt || local.cloudUpdatedAt,
      updatedAt: Math.max(localUpdatedAt, cloudUpdatedAt),
    };
  }

  return result;
}

/**
 * Safely merges search results across local custom, preset, cloud, and store lists.
 * - Distinct local custom IDs are NEVER collapsed even with identical name/brand/calories.
 * - When a cloud item matches a local custom item, merges them into one card keeping
 *   BOTH custom and cloud identity badges while protecting newer local edits.
 */
export function mergeSearchResultsSafe(groups: FoodSearchResult[][]): FoodSearchResult[] {
  const result: FoodSearchResult[] = [];
  const customIndexByCloudDoc = new Map<string, number>();
  const customIndexById = new Map<string, number>();
  const nonCustomSeen = new Set<string>();

  for (const group of groups) {
    for (const item of group) {
      const itemIsCustom = isLocalCustomFood(item);
      const itemCloudLink = {
        cloudDocId: (item.cloudDocId || '').trim() || extractCloudLinkFromId(item.id).cloudDocId,
        cloudSource: item.cloudSource || extractCloudLinkFromId(item.id).cloudSource,
      };
      const cloudKey = itemCloudLink.cloudDocId
        ? `${itemCloudLink.cloudSource || 'cloud_foods'}::${itemCloudLink.cloudDocId}`
        : '';

      if (itemIsCustom) {
        const existingIdx = customIndexById.get(item.id);
        if (existingIdx !== undefined) {
          continue;
        }
        const idx = result.length;
        result.push({
          ...item,
          isUserCustom: true,
          isCloudPreset: Boolean(item.isCloudPreset || itemCloudLink.cloudDocId),
          cloudDocId: item.cloudDocId || itemCloudLink.cloudDocId,
          cloudSource: item.cloudSource || itemCloudLink.cloudSource,
        });
        customIndexById.set(item.id, idx);
        if (cloudKey && !customIndexByCloudDoc.has(cloudKey)) {
          customIndexByCloudDoc.set(cloudKey, idx);
        }
        continue;
      }

      // Non-custom item (preset / cloud / store): check if linked to an already-present custom food
      let matchedCustomIdx: number | undefined;
      if (cloudKey && customIndexByCloudDoc.has(cloudKey)) {
        matchedCustomIdx = customIndexByCloudDoc.get(cloudKey);
      } else {
        // Fallback: match single unlinked custom food with same normalized name + brand
        const itemNB = `${(item.name || '').trim().toLowerCase()}___${normalizeBrandName(item.brand || '').toLowerCase()}`;
        const matches: number[] = [];
        for (let i = 0; i < result.length; i++) {
          const existing = result[i];
          if (!isLocalCustomFood(existing)) continue;
          const existingNB = `${(existing.name || '').trim().toLowerCase()}___${normalizeBrandName(existing.brand || '').toLowerCase()}`;
          const hasDifferentCloudDoc = Boolean(
            existing.cloudDocId && itemCloudLink.cloudDocId && existing.cloudDocId !== itemCloudLink.cloudDocId
          );
          if (existingNB === itemNB && !hasDifferentCloudDoc) {
            matches.push(i);
          }
        }
        if (matches.length === 1) {
          matchedCustomIdx = matches[0];
        }
      }

      if (matchedCustomIdx !== undefined) {
        const localCustom = result[matchedCustomIdx];
        const localTime = Number(localCustom.updatedAt || 0);
        const cloudTime = Number(item.cloudUpdatedAt || item.updatedAt || 0);
        const isLocalNewer = cloudTime > 0 && localTime > cloudTime;

        if (isLocalNewer) {
          result[matchedCustomIdx] = {
            ...localCustom,
            isUserCustom: true,
            isCloudPreset: true,
            cloudDocId: localCustom.cloudDocId || itemCloudLink.cloudDocId,
            cloudSource: localCustom.cloudSource || itemCloudLink.cloudSource,
            cloudUpdatedAt: localCustom.cloudUpdatedAt || cloudTime || undefined,
          };
        } else {
          result[matchedCustomIdx] = {
            ...localCustom,
            isUserCustom: true,
            isCloudPreset: true,
            cloudDocId: localCustom.cloudDocId || itemCloudLink.cloudDocId,
            cloudSource: localCustom.cloudSource || itemCloudLink.cloudSource,
            cloudUpdatedAt: cloudTime || localCustom.cloudUpdatedAt,
            name: localCustom.name,
            brand: pickPreferredBrand(localCustom.brand, item.brand),
            barcode: localCustom.barcode || item.barcode,
          };
        }
        if (cloudKey) customIndexByCloudDoc.set(cloudKey, matchedCustomIdx);
        continue;
      }

      // Deduplicate pure non-custom items by cloudKey or normalized name+brand+id
      const nbKey = `nb_${(item.name || '').trim().toLowerCase()}___${normalizeBrandName(item.brand || '').toLowerCase()}`;
      const bcKey = (item.barcode || '').trim() ? `bc_${item.barcode!.trim().toLowerCase()}` : '';
      const idKey = item.id ? `id_${item.id.toLowerCase()}` : '';
      const keys = [cloudKey ? `cl_${cloudKey}` : '', nbKey, bcKey, idKey].filter(Boolean);
      if (keys.some((k) => nonCustomSeen.has(k))) continue;
      keys.forEach((k) => nonCustomSeen.add(k));
      result.push(item);
    }
  }

  return result;
}

export interface CloudSyncAdapter {
  readDoc?: (source: CloudFoodSource, docId: string) => Promise<CloudFood | null>;
  writeDoc: (source: CloudFoodSource, docId: string, data: CloudFood) => Promise<void>;
  deleteDoc: (source: CloudFoodSource, docId: string) => Promise<void>;
}

export interface CloudSyncCleanupOptions {
  oldCloudDocId?: string;
  oldCloudSource?: CloudFoodSource;
  targetSource?: CloudFoodSource;
  now?: number;
}

export interface CloudSyncCleanupResult {
  success: boolean;
  food?: CloudFood;
  cloudDocId?: string;
  cloudSource?: CloudFoodSource;
  cloudUpdatedAt?: number;
  deletedOldDocId?: string;
  cleanupWarning?: string;
  reason?: string;
}

/**
 * Core Plan-A cloud sync flow:
 * 1. Write the new deterministic document FIRST.
 * 2. Only after the write succeeds, if oldCloudDocId exists, source matches, and
 *    newDocId !== oldCloudDocId, delete the old document to avoid ghost duplicates.
 * 3. Delete failures never roll back the saved new document.
 */
export async function executeCloudSyncWithCleanup(
  food: CustomFood,
  options: CloudSyncCleanupOptions | undefined,
  adapter: CloudSyncAdapter
): Promise<CloudSyncCleanupResult> {
  const now = options?.now ?? Date.now();
  const targetSource: CloudFoodSource = options?.targetSource || food.cloudSource || 'cloud_foods';
  const oldCloudDocId = (options?.oldCloudDocId ?? food.cloudDocId ?? '').trim();
  const oldCloudSource: CloudFoodSource | undefined = options?.oldCloudSource ?? food.cloudSource;
  const normalizedBrand = normalizeBrandName(food.brand || '');
  const newDocId = generateDeterministicDocIdForSource(targetSource, {
    brand: normalizedBrand,
    name: food.name,
    servingUnit: food.servingUnit || 'g',
    barcode: food.barcode,
  });

  if (!newDocId) {
    return { success: false, reason: '無法為此集合產生雲端文件 ID' };
  }

  let existingCreatedAt = now;
  if (adapter.readDoc) {
    try {
      const existing = await adapter.readDoc(targetSource, newDocId);
      if (existing?.createdAt) {
        existingCreatedAt = existing.createdAt;
      }
    } catch {
      // Non-fatal; continue with write
    }
  }

  const cloudFood: CloudFood = {
    id: newDocId,
    name: food.name.trim(),
    brand: normalizedBrand,
    servingAmount: Number(food.servingAmount) || 100,
    servingUnit: food.servingUnit || 'g',
    calories: Number(food.calories) || 0,
    carbs: Number(food.carbs) || 0,
    sugars: Number(food.sugars) || 0,
    fiber: Number(food.fiber) || 0,
    protein: Number(food.protein) || 0,
    fat: Number(food.fat) || 0,
    sodium: Number(food.sodium) || 0,
    potassium: Number(food.potassium) || 0,
    imageUrl: food.imageUrl || '',
    barcode: food.barcode?.trim() || '',
    createdAt: existingCreatedAt,
    updatedAt: now,
  };

  // Step 1: Write new cloud document FIRST
  try {
    await adapter.writeDoc(targetSource, newDocId, cloudFood);
  } catch (err: any) {
    return {
      success: false,
      reason: err?.message || '寫入雲端失敗',
    };
  }

  // Step 2: Only after write succeeds, delete old doc if same collection and docId changed
  let deletedOldDocId: string | undefined;
  let cleanupWarning: string | undefined;
  const shouldDeleteOld =
    Boolean(oldCloudDocId) &&
    oldCloudSource === targetSource &&
    newDocId !== oldCloudDocId;

  if (shouldDeleteOld) {
    try {
      await adapter.deleteDoc(oldCloudSource!, oldCloudDocId);
      deletedOldDocId = oldCloudDocId;
    } catch (delErr: any) {
      cleanupWarning = `舊雲端文件（${oldCloudDocId}）刪除失敗，但不影響已儲存的新資料：${delErr?.message || delErr}`;
    }
  }

  return {
    success: true,
    food: cloudFood,
    cloudDocId: newDocId,
    cloudSource: targetSource,
    cloudUpdatedAt: cloudFood.updatedAt,
    deletedOldDocId,
    cleanupWarning,
  };
}
