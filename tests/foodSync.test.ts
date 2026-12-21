import assert from 'node:assert/strict';
import type { CloudFood, CustomFood, FoodSearchResult } from '../src/types';
import {
  dedupeCustomFoodsSafe,
  executeCloudSyncWithCleanup,
  generateDeterministicDocIdForSource,
  generateStableCustomFoodId,
  isCloudLinkedFood,
  isLocalCustomFood,
  mergeCloudFoodsIntoLocalCustom,
  mergeSearchResultsSafe,
  resolveCloudDocIdChange,
  upsertCustomFoodInList,
} from '../src/utils/foodIdentity';

async function runTests() {
  // 1. Fixed ID in-place update (editing name, brand, barcode, calories, unit)
  {
    const initial: CustomFood = {
      id: 'custom_1700000000_abc123',
      name: '茶葉蛋',
      brand: '7-11',
      servingAmount: 1,
      servingUnit: '顆',
      calories: 75,
      carbs: 1,
      sugars: 0,
      fiber: 0,
      protein: 7,
      fat: 5,
      sodium: 280,
      potassium: 70,
      barcode: '4710001',
      updatedAt: 1000,
      cloudDocId: 'cf_711_茶葉蛋_old',
      cloudSource: 'cloud_foods',
      cloudUpdatedAt: 900,
    };

    const edited: CustomFood = {
      ...initial,
      name: '所長茶葉蛋',
      brand: '全家',
      barcode: '4710099',
      servingUnit: '份',
      calories: 92,
    };

    const res = upsertCustomFoodInList([initial], edited, 2000);
    assert.equal(res.isUpdate, true, 'should update in-place');
    assert.equal(res.list.length, 1, 'should not create duplicate item');
    assert.equal(res.saved.id, 'custom_1700000000_abc123', 'id must stay permanently immutable');
    assert.equal(res.saved.name, '所長茶葉蛋');
    assert.equal(res.saved.brand, '全家');
    assert.equal(res.saved.barcode, '4710099');
    assert.equal(res.saved.calories, 92);
    assert.equal(res.saved.updatedAt, 2000);

    // Legacy UI wrapper prefix `custom_<id>` still updates in-place without changing stored id
    const wrappedIdFood: CustomFood = {
      ...res.saved,
      id: `custom_${res.saved.id}`,
      calories: 95,
    };
    const resWrapped = upsertCustomFoodInList(res.list, wrappedIdFood, 2000);
    assert.equal(resWrapped.list.length, 1);
    assert.equal(resWrapped.saved.id, 'custom_1700000000_abc123');
    assert.equal(resWrapped.saved.calories, 95);
    assert.ok((resWrapped.saved.updatedAt || 0) > 2000, 'updatedAt must monotonically advance');

    // Empty id generates a new custom_<ts>_<rand> id
    const newIdRes = upsertCustomFoodInList(
      resWrapped.list,
      { ...initial, id: '', name: '無糖豆漿', brand: '義美', calories: 120 },
      3000
    );
    assert.equal(newIdRes.isUpdate, false);
    assert.equal(newIdRes.list.length, 2);
    assert.match(newIdRes.saved.id, /^custom_\d+_[a-z0-9]+$/);
    assert.ok(generateStableCustomFoodId(123).startsWith('custom_123_'));
  }

  // 2. Older cloud data must NOT overwrite newer local custom edits (only link missing cloudDocId)
  {
    const localUnlinked: CustomFood = {
      id: 'custom_local_1',
      name: '高蛋白拿鐵(本機已改)',
      brand: '全家',
      barcode: '4718888',
      servingAmount: 1,
      servingUnit: '杯',
      calories: 185,
      carbs: 12,
      sugars: 6,
      fiber: 0,
      protein: 22,
      fat: 5,
      sodium: 140,
      potassium: 200,
      updatedAt: 5000,
    };

    const olderCloud = {
      id: 'cloud_cf_old',
      cloudDocId: 'cf_全家_高蛋白拿鐵本機已改_xyz',
      cloudSource: 'cloud_foods' as const,
      name: '高蛋白拿鐵(本機已改)',
      brand: '全家',
      barcode: '4710000',
      servingAmount: 1,
      servingUnit: '杯',
      calories: 250,
      carbs: 30,
      protein: 10,
      fat: 9,
      cloudUpdatedAt: 3000,
      updatedAt: 3000,
    };

    const merged = mergeCloudFoodsIntoLocalCustom([localUnlinked], [olderCloud]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].id, 'custom_local_1');
    assert.equal(merged[0].calories, 185, 'must not overwrite newer local calories');
    assert.equal(merged[0].barcode, '4718888', 'must not overwrite newer local barcode');
    assert.equal(merged[0].cloudDocId, olderCloud.cloudDocId, 'must attach missing cloudDocId');
    assert.equal(merged[0].cloudSource, 'cloud_foods');
    assert.equal(merged[0].cloudUpdatedAt, 3000);

    // Newer cloud updates values while preserving fixed local id
    const newerCloud = {
      ...olderCloud,
      calories: 210,
      brand: '自訂',
      cloudUpdatedAt: 7000,
      updatedAt: 7000,
    };
    const mergedNewer = mergeCloudFoodsIntoLocalCustom(merged, [newerCloud]);
    assert.equal(mergedNewer[0].id, 'custom_local_1', 'local id must never be cleared or replaced');
    assert.equal(mergedNewer[0].calories, 210);
    assert.equal(mergedNewer[0].brand, '全家', 'must prefer non-empty non-自訂 brand');
  }

  // 3. Cloud sync writes NEW doc FIRST, then deletes OLD doc; delete failure does not roll back
  {
    const oldDocId = generateDeterministicDocIdForSource('cloud_foods', {
      brand: '7-11',
      name: '茶葉蛋',
      servingUnit: '顆',
    });
    const newDocId = generateDeterministicDocIdForSource('cloud_foods', {
      brand: '全家',
      name: '所長茶葉蛋',
      servingUnit: '份',
    });

    const changeCheck = resolveCloudDocIdChange({
      oldCloudDocId: oldDocId,
      oldCloudSource: 'cloud_foods',
      targetSource: 'cloud_foods',
      brand: '全家',
      name: '所長茶葉蛋',
      servingUnit: '份',
    });
    assert.equal(changeCheck.willChange, true);
    assert.equal(changeCheck.oldDocId, oldDocId);
    assert.equal(changeCheck.newDocId, newDocId);

    const ops: string[] = [];
    const store = new Map<string, CloudFood>();
    store.set(`cloud_foods/${oldDocId}`, {
      id: oldDocId,
      name: '茶葉蛋',
      brand: '7-11',
      servingAmount: 1,
      servingUnit: '顆',
      calories: 75,
      carbs: 1,
      sugars: 0,
      fiber: 0,
      protein: 7,
      fat: 5,
      sodium: 280,
      potassium: 70,
      createdAt: 1000,
      updatedAt: 1000,
    });

    const foodToSync: CustomFood = {
      id: 'custom_sync_1',
      name: '所長茶葉蛋',
      brand: '全家',
      servingAmount: 1,
      servingUnit: '份',
      calories: 92,
      carbs: 2,
      sugars: 1,
      fiber: 0,
      protein: 8,
      fat: 6,
      sodium: 310,
      potassium: 80,
      cloudDocId: oldDocId,
      cloudSource: 'cloud_foods',
      isSharedToCloud: true,
    };

    const syncRes = await executeCloudSyncWithCleanup(
      foodToSync,
      { oldCloudDocId: oldDocId, oldCloudSource: 'cloud_foods', targetSource: 'cloud_foods', now: 9000 },
      {
        writeDoc: async (source, docId, data) => {
          ops.push(`WRITE:${source}/${docId}`);
          store.set(`${source}/${docId}`, data);
        },
        deleteDoc: async (source, docId) => {
          ops.push(`DELETE:${source}/${docId}`);
          store.delete(`${source}/${docId}`);
        },
      }
    );

    assert.equal(syncRes.success, true);
    assert.equal(syncRes.cloudDocId, newDocId);
    assert.equal(syncRes.deletedOldDocId, oldDocId);
    assert.deepEqual(ops, [
      `WRITE:cloud_foods/${newDocId}`,
      `DELETE:cloud_foods/${oldDocId}`,
    ], 'must write new doc before deleting old doc');
    assert.equal(store.has(`cloud_foods/${newDocId}`), true);
    assert.equal(store.has(`cloud_foods/${oldDocId}`), false);

    // Delete failure must NOT roll back saved new doc
    const failDelRes = await executeCloudSyncWithCleanup(
      foodToSync,
      { oldCloudDocId: oldDocId, oldCloudSource: 'cloud_foods', targetSource: 'cloud_foods', now: 9500 },
      {
        writeDoc: async (source, docId, data) => {
          store.set(`${source}/${docId}`, data);
        },
        deleteDoc: async () => {
          throw new Error('PERMISSION_DENIED');
        },
      }
    );
    assert.equal(failDelRes.success, true, 'must succeed even if old doc deletion fails');
    assert.equal(failDelRes.deletedOldDocId, undefined);
    assert.ok(failDelRes.cleanupWarning?.includes('刪除失敗'));

    // Write failure must NOT delete old doc
    let deleteCalledOnWriteFail = false;
    const failWriteRes = await executeCloudSyncWithCleanup(
      foodToSync,
      { oldCloudDocId: oldDocId, oldCloudSource: 'cloud_foods', targetSource: 'cloud_foods', now: 9600 },
      {
        writeDoc: async () => {
          throw new Error('NETWORK_ERROR');
        },
        deleteDoc: async () => {
          deleteCalledOnWriteFail = true;
        },
      }
    );
    assert.equal(failWriteRes.success, false);
    assert.equal(deleteCalledOnWriteFail, false, 'must never delete old doc when write fails');
  }

  // 4. Two same-name, same-brand custom foods with different IDs must NOT be merged
  {
    const variantA: CustomFood = {
      id: 'custom_var_a',
      name: '雞胸肉',
      brand: '7-11',
      servingAmount: 100,
      servingUnit: 'g',
      calories: 110,
      carbs: 0,
      sugars: 0,
      fiber: 0,
      protein: 23,
      fat: 1.5,
      sodium: 300,
      potassium: 250,
      updatedAt: 1000,
    };
    const variantB: CustomFood = {
      id: 'custom_var_b',
      name: '雞胸肉',
      brand: '7-11',
      servingAmount: 150,
      servingUnit: 'g',
      calories: 195,
      carbs: 2,
      sugars: 0,
      fiber: 0,
      protein: 34,
      fat: 4.5,
      sodium: 450,
      potassium: 300,
      updatedAt: 2000,
    };

    const upserted = upsertCustomFoodInList([variantA], variantB, 2000);
    assert.equal(upserted.list.length, 2, 'upsert must never merge distinct custom IDs by name+brand');

    const deduped = dedupeCustomFoodsSafe([variantA, variantB]);
    assert.equal(deduped.length, 2, 'dedupe must never collapse distinct custom IDs');

    const searchA: FoodSearchResult = { ...variantA, isUserCustom: true, isLocalPreset: false };
    const searchB: FoodSearchResult = { ...variantB, isUserCustom: true, isLocalPreset: false };
    const mergedSearch = mergeSearchResultsSafe([[searchA, searchB]]);
    assert.equal(mergedSearch.length, 2, 'search merge must keep both custom variants');
  }

  // 5. Synced custom food keeps BOTH custom & cloud identity
  {
    const syncedCustom: FoodSearchResult = {
      id: 'custom_synced_1',
      name: '燕麥飲',
      brand: '愛之味',
      servingAmount: 290,
      servingUnit: 'ml',
      calories: 130,
      carbs: 22,
      sugars: 0,
      fiber: 3,
      protein: 3,
      fat: 3,
      sodium: 90,
      potassium: 150,
      isUserCustom: true,
      isCloudPreset: true,
      cloudDocId: 'cf_愛之味_燕麥飲_xyz',
      cloudSource: 'cloud_foods',
      isLocalPreset: false,
    };
    const pureCloud: FoodSearchResult = {
      id: 'cloud_cf_純雲端_123',
      name: '純雲端飲料',
      brand: '全家',
      servingAmount: 300,
      servingUnit: 'ml',
      calories: 100,
      carbs: 20,
      sugars: 10,
      fiber: 0,
      protein: 2,
      fat: 1,
      sodium: 50,
      potassium: 60,
      isUserCustom: false,
      isCloudPreset: true,
      cloudDocId: 'cf_純雲端_123',
      cloudSource: 'cloud_foods',
      isLocalPreset: false,
    };

    assert.equal(isLocalCustomFood(syncedCustom), true, 'synced custom food must appear in custom filter');
    assert.equal(isCloudLinkedFood(syncedCustom), true, 'synced custom food must show cloud badge');
    assert.equal(isLocalCustomFood(pureCloud), false, 'pure cloud food must not appear as custom food');
    assert.equal(isCloudLinkedFood(pureCloud), true, 'pure cloud food must show cloud badge');
  }

  console.log('ALL 5 PLAN-A FOOD SYNC TESTS PASSED');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
