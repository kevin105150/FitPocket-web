import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Search,
  Sliders,
  Trash2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Sparkles,
  Camera,
  Loader2,
  Edit2,
  GripVertical,
  RotateCcw,
  AlertTriangle,
  Leaf,
} from 'lucide-react';
import { Reorder, useDragControls, motion, AnimatePresence } from 'motion/react';
import {
  CarbCycleType,
  CustomFood,
  FoodRecord,
  FoodSearchResult,
  MealConfig,
  MealType,
  NutritionGoalPreset,
} from '../types';
import { StorageService } from '../services/storage';
import { optimizeImageForAi } from '../utils/imageOptimizer';
import { CloudFoodService, isTfdaFood } from '../services/cloudFoodService';
import { OpenFoodService } from '../services/openFoodService';
import { CARB_CYCLE_INFO, getCarbCycleBadgeStyle } from '../data/defaults';
import { DateNavigator } from './DateNavigator';
import { AddFoodModal, FoodTab } from './AddFoodModal';
import { checkAiKeyOrWarn, getAiRequestParams } from '../utils/aiHelper';
import { getCurrentDefaultMealType } from '../utils/mealUtils';
import { PortionModal } from './PortionModal';
import { CustomFoodModal } from './CustomFoodModal';
import { GoalSettingModal } from './GoalSettingModal';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { getTodayString } from '../utils/dateUtils';
import {
  extractCloudLinkFromId,
  generateStableCustomFoodId,
  hasCustomId,
} from '../utils/foodIdentity';

interface DietTrackerProps {
  currentDate: string;
  onDateChange: (date: string) => void;
}

interface MealSectionProps {
  meal: MealConfig;
  mealRecords: FoodRecord[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onDelete: () => void;
  onEditName: () => void;
  onAddFood: (tab?: FoodTab) => void;
  onClearMeal: () => void;
  onDeleteRecord: (id: string) => void;
  onEditRecord: (record: FoodRecord) => void;
}

const MealSection: React.FC<MealSectionProps> = ({
  meal,
  mealRecords,
  isExpanded,
  onToggleExpand,
  onDelete,
  onEditName,
  onAddFood,
  onClearMeal,
  onDeleteRecord,
  onEditRecord,
}) => {
  const dragControls = useDragControls();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmDeleteRecordId, setConfirmDeleteRecordId] = useState<string | null>(null);

  useModalBackHandler(showDeleteModal, () => setShowDeleteModal(false));

  const mealCals = Math.round(mealRecords.reduce((s, r) => s + (r.calories || 0), 0));
  const mealP = Math.round(mealRecords.reduce((s, r) => s + (r.protein || 0), 0));
  const mealC = Math.round(mealRecords.reduce((s, r) => s + (r.carbs || 0), 0));
  const mealF = Math.round(mealRecords.reduce((s, r) => s + (r.fat || 0), 0));

  return (
    <Reorder.Item
      value={meal}
      layout="position"
      dragListener={false}
      dragControls={dragControls}
      className="bg-white rounded-3xl border border-slate-200/70 shadow-2xs overflow-hidden list-none"
    >
      {/* Meal Header */}
      <div className="px-5 py-3 flex items-start justify-between hover:bg-slate-50/70 transition">
        <div className="flex items-start gap-2.5 flex-1 min-w-0">
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="p-1 -ml-1.5 h-8 flex items-center justify-center cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 transition-colors touch-none shrink-0"
            title="按住此處拖曳排序"
          >
            <GripVertical className="w-5 h-5" />
          </div>

          <div 
            className="flex flex-col flex-1 min-w-0 cursor-pointer"
            onClick={onToggleExpand}
          >
            {/* Row 1: 餐別＆筆 */}
            <div className="flex items-center gap-1.5 min-w-0 max-w-full h-8">
              <span 
                onClick={(e) => {
                  e.stopPropagation();
                  onEditName();
                }}
                className="font-black text-base text-slate-900 truncate min-w-0 shrink cursor-pointer hover:text-sky-700 transition-colors"
                title="點擊修改餐別名稱"
              >
                {meal.customName}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditName();
                }}
                className="p-1 text-slate-400 hover:text-sky-600 transition-colors cursor-pointer shrink-0"
                title="修改名稱"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Row 2: 大卡 與 CPF 放同一排 */}
            <div className="flex items-center gap-1 flex-wrap pt-0.5 pb-0.5">
              <span className="text-[11px] font-bold text-sky-800 bg-sky-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                {mealCals} kcal
              </span>
              {mealRecords.length > 0 && (
                <>
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                    C:{mealC}
                  </span>
                  <span className="text-[11px] font-bold text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                    P:{mealP}
                  </span>
                  <span className="text-[11px] font-bold text-rose-800 bg-rose-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                    F:{mealF}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 右側按鍵：高度與餐別名稱及筆保持水平齊平 */}
        <div className="flex items-center gap-0.5 shrink-0 h-8 -mr-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddFood();
            }}
            className="p-1.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-xl transition cursor-pointer"
            title="新增飲食"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowDeleteModal(true);
            }}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer shrink-0"
            title="刪除此餐次"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <div 
            className="text-slate-400 p-1.5 hover:text-slate-600 rounded-xl transition cursor-pointer" 
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand();
            }}
            title={isExpanded ? "收合餐別" : "展開餐別"}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>
      </div>

      {/* Meal Item List with smooth accordion height transition */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden border-t border-slate-100"
          >
            <div className="px-5 pb-4 pt-1">
              {mealRecords.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {mealRecords.map((item) => (
                    <div key={item.id} className="relative overflow-hidden py-1">
                      {/* Beneath Action Row */}
                      <div className="absolute inset-y-1.5 right-1 flex items-stretch gap-1 z-0">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteRecord(item.id);
                            setConfirmDeleteRecordId(null);
                          }}
                          className="px-3.5 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl flex items-center justify-center transition cursor-pointer"
                        >
                          確定
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRecordId(null)}
                          className="px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl flex items-center justify-center transition cursor-pointer"
                        >
                          取消
                        </button>
                      </div>

                      {/* Sliding Card Content */}
                      <motion.div
                        animate={{ x: confirmDeleteRecordId === item.id ? -125 : 0 }}
                        transition={{ type: 'spring', stiffness: 580, damping: 28, mass: 0.4 }}
                        className="relative z-10 bg-white py-1 flex items-start justify-between gap-3 w-full will-change-transform transform-gpu"
                      >
                        <div className="min-w-0 flex-1">
                          {/* 1. 名稱 & 膠囊 */}
                          <div className="flex items-center gap-1.5 min-w-0 max-w-full h-8">
                            <span className="font-bold text-sm text-slate-800 truncate min-w-0 shrink">{item.name}</span>
                          </div>

                          {/* 2. 品牌 */}
                          <div className="text-[11px] font-semibold text-slate-400 -mt-0.5 mb-1">
                            {item.brand || (item.aiSource ? 'AI辨識' : '自訂')}
                          </div>

                          {/* 3. 重量 · 熱量 · CPF 一排 */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 pb-0.5">
                            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                              {item.loggedAmount}{item.loggedUnit}
                            </span>
                            <span className="text-[11px] font-bold text-sky-800 bg-sky-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                              {item.calories} kcal
                            </span>
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">C:{item.carbs}</span>
                            <span className="text-[10px] font-bold text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">P:{item.protein}</span>
                            <span className="text-[10px] font-bold text-rose-800 bg-rose-50 px-1.5 py-0.5 rounded-full whitespace-nowrap">F:{item.fat}</span>
                          </div>
                        </div>

                        {/* 右側按鍵：高度與食品名稱及筆保持水平齊平 */}
                        <div className="flex items-center gap-0.5 shrink-0 h-8">
                          <button
                            type="button"
                            onClick={() => onEditRecord(item)}
                            className="p-1.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition cursor-pointer"
                            title="修改飲食內容"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRecordId(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer shrink-0"
                            title="刪除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  onClick={() => onAddFood()}
                  className="py-4 text-center text-xs font-semibold text-slate-400 hover:text-sky-700 cursor-pointer border-2 border-dashed border-slate-100 hover:border-sky-200 rounded-2xl mt-1 transition-all"
                >
                  + 點擊記錄 {meal.customName}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Meal Safety Confirm Modal */}
      {showDeleteModal && (
        <div 
          onClick={() => setShowDeleteModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl space-y-4 animate-in fade-in zoom-in-95 duration-150 cursor-default"
          >
            <div className="flex items-center gap-2.5 text-rose-600">
              <div className="p-2 bg-rose-50 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-black text-slate-900">確認刪除餐別？</h3>
            </div>
            {mealRecords.length > 0 ? (
              <p className="text-sm text-slate-600 leading-relaxed">
                餐別「<strong className="text-slate-900">{meal.customName}</strong>」目前有 <strong className="text-slate-900">{mealRecords.length} 筆</strong> 飲食紀錄。<br />
                請選擇要「僅清空食物紀錄」還是「徹底刪除整個餐次類別」。
              </p>
            ) : (
              <p className="text-sm text-slate-600 leading-relaxed">
                確定要刪除「<strong className="text-slate-900">{meal.customName}</strong>」這個餐次類別嗎？
              </p>
            )}
            <div className="flex flex-col gap-2 pt-2">
              {mealRecords.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClearMeal();
                    setShowDeleteModal(false);
                  }}
                  className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-2xl transition cursor-pointer shadow-xs"
                >
                  僅清空食物紀錄
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                  setShowDeleteModal(false);
                }}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-2xl transition cursor-pointer shadow-xs"
              >
                {mealRecords.length > 0 ? '徹底刪除此餐次類別' : '確認刪除'}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDeleteModal(false);
                }}
                className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl transition cursor-pointer"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </Reorder.Item>
  );
};

export const DietTracker: React.FC<DietTrackerProps> = ({
  currentDate,
  onDateChange,
}) => {
  // State
  const [foodRecords, setFoodRecords] = useState<FoodRecord[]>([]);
  const [activeMeals, setActiveMeals] = useState<MealConfig[]>(() => StorageService.getActiveMeals(currentDate));
  const [activeCycle, setActiveCycle] = useState<CarbCycleType>(() => {
    const daily = StorageService.getDailyConfig(currentDate);
    return daily?.carbCycle || StorageService.getActiveCarbCycle();
  });
  const [presets, setPresets] = useState<Record<CarbCycleType, NutritionGoalPreset>>(
    StorageService.getPresets()
  );

  // Net Carbs (扣除膳食纖維) mode state
  const [useNetCarbsMode, setUseNetCarbsMode] = useState<boolean>(() => {
    return StorageService.getNetCarbsMode();
  });
  const [showNetCarbsTooltip, setShowNetCarbsTooltip] = useState(false);

  const handleUpdateNetCarbsMode = (enabled: boolean) => {
    setUseNetCarbsMode(enabled);
    StorageService.setNetCarbsMode(enabled);
  };

  const toggleNetCarbsMode = () => {
    const next = !useNetCarbsMode;
    handleUpdateNetCarbsMode(next);
  };

  // 依目前時段與使用者現有餐別智慧推算預設餐別 (04-11:早餐, 11-16:午餐, 16-21:晚餐, 21-04:點心/宵夜)
  const getSmartMealType = (): MealType => {
    const currentMeals = activeMeals && activeMeals.length > 0 ? activeMeals : StorageService.getActiveMeals(currentDate);
    return getCurrentDefaultMealType(currentMeals);
  };

  // Direct AI Photo upload state
  const [isAiPhotoLoading, setIsAiPhotoLoading] = useState(false);
  const [aiPhotoProgress, setAiPhotoProgress] = useState(0);
  const [aiPhotoStatus, setAiPhotoStatus] = useState('');
  const [aiPhotoError, setAiPhotoError] = useState('');
  const directCameraRef = useRef<HTMLInputElement>(null);
  const directPhotoMealTypeRef = useRef<MealType>(getCurrentDefaultMealType(StorageService.getActiveMeals(currentDate)));

  // Modals state
  const [showAddFood, setShowAddFood] = useState(false);
  const [addFoodInitialTab, setAddFoodInitialTab] = useState<FoodTab>('ALL');
  const [selectedMealForAdd, setSelectedMealForAdd] = useState<MealType>(() => getCurrentDefaultMealType(StorageService.getActiveMeals(currentDate)));
  const [foodForPortion, setFoodForPortion] = useState<FoodSearchResult | null>(null);
  const [showCustomFoodModal, setShowCustomFoodModal] = useState(false);
  const [prefilledBarcodeForCustom, setPrefilledBarcodeForCustom] = useState<string>('');
  const [prefilledFoodForCustom, setPrefilledFoodForCustom] = useState<CustomFood | null>(null);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<FoodRecord | null>(null);
  const [aiReviewFood, setAiReviewFood] = useState<FoodSearchResult | null>(null);
  const [mealTypeToClear, setMealTypeToClear] = useState<string | null>(null);

  // Trigger direct camera capture
  const triggerDirectPhoto = (mealType?: MealType) => {
    if (!checkAiKeyOrWarn()) return;
    const targetMeal = mealType || getSmartMealType();
    setSelectedMealForAdd(targetMeal);
    directPhotoMealTypeRef.current = targetMeal;
    directCameraRef.current?.click();
  };

  const handleDirectPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAiPhotoLoading(true);
    setAiPhotoError('');
    setAiPhotoProgress(10);
    setAiPhotoStatus('正在初始化 AI 辨識系統...');

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        setAiPhotoProgress(25);
        setAiPhotoStatus('正在優化圖片以加快辨識速度...');

        // 核心優化：校正方向與壓縮圖片 (最佳化為 1280x1280，Gemini 視覺識別清晰高解析度)
        const optimizedBase64 = await optimizeImageForAi(base64, 1280, 1280, 0.85);

        const aiParams = getAiRequestParams();
        const model = StorageService.getSelectedAiModel();
        
        setAiPhotoProgress(40);
        setAiPhotoStatus(`[${model}] 資料上傳中...`);

        // Smooth progression timer during active network fetch
        let currentProgress = 40;
        const progressInterval = setInterval(() => {
          if (currentProgress < 85) {
            currentProgress += 3; // Slightly faster incremental animation
            const roundedProgress = Math.min(Math.round(currentProgress), 85);
            setAiPhotoProgress(roundedProgress);
            
            if (roundedProgress >= 40 && roundedProgress < 58) {
              setAiPhotoStatus(`[${model}] 資料上傳中...`);
            } else {
              setAiPhotoStatus(`[${model}] AI分析中...`);
            }
          }
        }, 200);

        let res;
        try {
          res = await fetch('/api/ai/estimate-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: optimizedBase64,
              mimeType: 'image/jpeg',
              customApiKey: aiParams.customApiKey,
              apiKeySource: aiParams.apiKeySource,
              userEmail: aiParams.userEmail,
              userUid: aiParams.userUid,
              model,
            }),
          });
        } finally {
          clearInterval(progressInterval);
        }

        setAiPhotoProgress(88);
        setAiPhotoStatus('分析完成！');

        const resText = await res.text().catch(() => '');
        let resJson: any = null;
        if (resText) {
          try {
            resJson = JSON.parse(resText);
          } catch {}
        }

        if (!res.ok) {
          const errMsg = resJson?.error || resJson?.message || '';
          if (res.status === 503 || errMsg.includes('503') || errMsg.includes('high demand') || errMsg.includes('忙碌')) {
            throw new Error('AI 伺服器忙碌中，請稍後重試');
          }
          if (res.status === 429 || errMsg.includes('429')) {
            throw new Error('Gemini API 額度已達上限，請稍後重試或至設定更換 API Key');
          }
          throw new Error(errMsg || '照片辨識失敗');
        }

        if (!resJson) {
          throw new Error('AI 伺服器回應格式異常，請稍後重試。');
        }
        const result = resJson;
        if (result._usage) {
          StorageService.recordApiUsage(result._usage);
        }

        const usedModel = result._modelUsed || model;
        const isFallback = usedModel !== model;

        setAiPhotoProgress(96);
        if (isFallback) {
          setAiPhotoStatus(`[${usedModel}] 資料擷取中... (由 ${model} 自動切換後援)`);
        } else {
          setAiPhotoStatus(`[${usedModel}] 資料擷取中...`);
        }

        const parseNum = (val: any, fallback: number) => {
          const n = Number(val);
          return isNaN(n) ? fallback : n;
        };
        const defaultAmount = parseNum(result.defaultServingAmount, 200) || 200;
        const ratio = defaultAmount / 100;
        const calories = Math.round(parseNum(result.caloriesPer100g, 150) * ratio * 10) / 10;
        const carbs = Math.round(parseNum(result.carbsPer100g, 0) * ratio * 10) / 10;
        const protein = Math.round(parseNum(result.proteinPer100g, 10) * ratio * 10) / 10;
        const fat = Math.round(parseNum(result.fatPer100g, 5) * ratio * 10) / 10;
        const sugars = Math.round(parseNum(result.sugarsPer100g, 0) * ratio * 10) / 10;
        const fiber = Math.round(parseNum(result.fiberPer100g, 0) * ratio * 10) / 10;
        const sodium = Math.round(parseNum(result.sodiumPer100g, 0) * ratio * 10) / 10;
        const potassium = Math.round(parseNum(result.potassiumPer100g, 0) * ratio * 10) / 10;

        // Extract and normalize brand (e.g. 7-11, 全家, 萊爾富, OK) and barcode
        const rawBrand = result.brand ? String(result.brand).trim() : '';
        const normalizedBrand = (rawBrand && rawBrand !== 'AI辨識' && rawBrand !== 'AI 視覺辨識')
          ? CloudFoodService.normalizeBrand(rawBrand)
          : 'AI辨識';
        const detectedBarcode = result.barcode ? String(result.barcode).trim() : undefined;

        const foodItem: FoodSearchResult = {
          id: 'ai_photo_' + Date.now(),
          name: result.name || '照片辨識料理',
          brand: normalizedBrand,
          barcode: detectedBarcode,
          calories,
          carbs,
          protein,
          fat,
          sugars,
          fiber,
          sodium,
          potassium,
          servingAmount: defaultAmount,
          servingUnit: result.servingUnit || 'g',
          servingSizeText: result.servingSizeText || `1份 (${defaultAmount}${result.servingUnit || 'g'})`,
          isUserCustom: true,
          aiSource: 'vision',
        };

        setAiReviewFood(foodItem);
      } catch (err: any) {
        setAiPhotoError(err.message || '無法辨識此照片，請嘗試重新拍攝');
      } finally {
        setIsAiPhotoLoading(false);
        if (e.target) e.target.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  // Collapsible meals state
  const [expandedMeals, setExpandedMeals] = useState<Record<string, boolean>>({
    BREAKFAST: true,
    LUNCH: true,
    DINNER: true,
    SNACK: true,
  });

  // Load day records & config
  const refreshRecords = () => {
    setFoodRecords(StorageService.getFoodRecordsByDate(currentDate));
    setActiveMeals(StorageService.getActiveMeals(currentDate));
    setPresets(StorageService.getPresets(currentDate));
    
    // Load daily config if exists, fallback to global active cycle
    const dailyConfig = StorageService.getDailyConfig(currentDate);
    const dayCycle = dailyConfig?.carbCycle || StorageService.getActiveCarbCycle();
    setActiveCycle(dayCycle);
  };

  // Custom modal states for iframe safety (replacing window.prompt / window.confirm)
  const [showAddMealModal, setShowAddMealModal] = useState(false);
  const [newMealNameInput, setNewMealNameInput] = useState('');
  const [editingMealState, setEditingMealState] = useState<{ mealType: string; customName: string } | null>(null);
  
  // Safe delete modal states
  const [mealOptionsTarget, setMealOptionsTarget] = useState<{ mealType: string; customName: string; itemCount: number } | null>(null);
  const [mealCategoryToDelete, setMealCategoryToDelete] = useState<{ mealType: string; customName: string } | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<FoodRecord | null>(null);

  useModalBackHandler(showAddMealModal, () => setShowAddMealModal(false));
  useModalBackHandler(editingMealState !== null, () => setEditingMealState(null));
  useModalBackHandler(mealOptionsTarget !== null, () => setMealOptionsTarget(null));
  useModalBackHandler(mealCategoryToDelete !== null, () => setMealCategoryToDelete(null));
  useModalBackHandler(recordToDelete !== null, () => setRecordToDelete(null));
  useModalBackHandler(mealTypeToClear !== null, () => setMealTypeToClear(null));

  const handleOpenAddMealModal = () => {
    if (activeMeals.length >= 10) return;
    setNewMealNameInput(`新餐次 ${activeMeals.length + 1}`);
    setShowAddMealModal(true);
  };

  const handleConfirmAddMeal = () => {
    if (!newMealNameInput.trim()) return;
    const nextIndex = activeMeals.length + 1;
    const mealTypes: MealType[] = [
      'BREAKFAST',
      'LUNCH',
      'DINNER',
      'SNACK',
      'MEAL_5',
      'MEAL_6',
      'MEAL_7',
      'MEAL_8',
      'MEAL_9',
      'MEAL_10',
    ];
    
    const usedTypes = activeMeals.map(m => m.mealType);
    const nextType = mealTypes.find(t => !usedTypes.includes(t)) || (`MEAL_${nextIndex}` as MealType);
    
    const newMeal: MealConfig = {
      mealType: nextType,
      customName: newMealNameInput.trim(),
      isCustom: true,
    };
    const updated = [...activeMeals, newMeal];
    setActiveMeals(updated);
    StorageService.saveActiveMeals(updated, currentDate);
    setShowAddMealModal(false);
    setNewMealNameInput('');
  };

  const handleDeleteMeal = (mealType: string) => {
    // Delete associated food records on this date
    StorageService.deleteFoodRecordsByMeal(currentDate, mealType);
    
    const updated = activeMeals.filter((m) => m.mealType !== mealType);
    setActiveMeals(updated);
    StorageService.saveActiveMeals(updated, currentDate);
    
    setExpandedMeals(prev => {
      const next = { ...prev };
      delete next[mealType];
      return next;
    });
    
    refreshRecords(); // Refresh to update UI
  };

  const handleOpenEditMealModal = (mealType: string, currentName: string) => {
    setEditingMealState({ mealType, customName: currentName });
  };

  const handleConfirmEditMeal = () => {
    if (!editingMealState) return;
    const { mealType, customName } = editingMealState;
    if (customName.trim()) {
      const updated = activeMeals.map(m => 
        m.mealType === mealType ? { ...m, customName: customName.trim() } : m
      );
      setActiveMeals(updated);
      StorageService.saveActiveMeals(updated, currentDate);
    }
    setEditingMealState(null);
  };

  const handleReorderMeals = (newOrder: MealConfig[]) => {
    setActiveMeals(newOrder);
    StorageService.saveActiveMeals(newOrder, currentDate);
  };

  useEffect(() => {
    refreshRecords();
    const unsubscribe = StorageService.onDataChange(() => {
      refreshRecords();
    });
    return () => unsubscribe();
  }, [currentDate]);

  // Current active goal preset (merged with daily custom goals if any, non-retroactive)
  const currentDailyConfig = StorageService.getDailyConfig(currentDate);
  const effectiveCycle = currentDailyConfig?.carbCycle || activeCycle;
  const currentGoal: NutritionGoalPreset = StorageService.getTargetGoalForDate(currentDate, effectiveCycle);

  // Calculate totals
  const totalCalories = foodRecords.reduce((sum, r) => sum + (r.calories || 0), 0);
  const totalCarbs = foodRecords.reduce((sum, r) => sum + (r.carbs || 0), 0);
  const totalProtein = foodRecords.reduce((sum, r) => sum + (r.protein || 0), 0);
  const totalFat = foodRecords.reduce((sum, r) => sum + (r.fat || 0), 0);
  const totalSugars = foodRecords.reduce((sum, r) => sum + (r.sugars || 0), 0);
  const totalFiber = foodRecords.reduce((sum, r) => sum + (r.fiber || 0), 0);
  const totalSodium = foodRecords.reduce((sum, r) => sum + (r.sodium || 0), 0);
  const totalPotassium = foodRecords.reduce((sum, r) => sum + (r.potassium || 0), 0);

  const calDiff = currentGoal.calories - totalCalories;
  const calPercent = Math.min(100, Math.round((totalCalories / (currentGoal.calories || 1)) * 100));

  // Change carb cycle
  const handleSelectCycle = (cycle: CarbCycleType) => {
    setActiveCycle(cycle);
    // If selecting cycle on today, also keep default active cycle aligned
    if (currentDate === getTodayString()) {
      StorageService.setActiveCarbCycle(cycle);
    }
    // Save to daily config for this specific date
    const existing = StorageService.getDailyConfig(currentDate);
    StorageService.saveDailyConfig({
      date: currentDate,
      carbCycle: cycle,
      customGoals: existing?.customGoals,
      activeMeals: existing?.activeMeals || activeMeals,
      updatedAt: Date.now()
    });
  };

  // Delete item
  const handleDeleteRecord = (id: string) => {
    StorageService.deleteFoodRecord(id);
    refreshRecords();
  };

  // Edit item
  const handleSaveEditRecord = (updated: FoodRecord) => {
    StorageService.saveFoodRecord(updated);
    setEditingRecord(null);
    refreshRecords();
  };

  // Clear entire meal
  const handleClearMeal = (mealType: string) => {
    setMealTypeToClear(mealType);
  };

  const confirmClearMeal = () => {
    if (mealTypeToClear) {
      StorageService.deleteFoodRecordsByMeal(currentDate, mealTypeToClear);
      refreshRecords();
      setMealTypeToClear(null);
    }
  };

  // Handle open add food modal
  const handleOpenAddFood = (mealType?: MealType, initialTab: FoodTab = 'ALL') => {
    const targetMeal = mealType || getSmartMealType();
    setSelectedMealForAdd(targetMeal);
    setAddFoodInitialTab(initialTab);
    setShowAddFood(true);
  };

  // Handle food selected from search
  const handleSelectFood = (food: FoodSearchResult, mealType?: MealType) => {
    const targetMeal = mealType || selectedMealForAdd || getSmartMealType();
    setSelectedMealForAdd(targetMeal);
    // Always route through foodForPortion so AddFoodModal remains active underneath
    // and closing/saving reliably stays on the search modal instead of dropping to home
    setFoodForPortion(food);
  };

  // Helper to ensure user/AI added foods are saved to Custom Food list & Cloud DB
  const ensureCustomAndCloudPersistence = (food: {
    id?: string;
    name: string;
    brand?: string;
    barcode?: string;
    servingAmount?: number;
    servingUnit?: string;
    calories: number;
    carbs: number;
    protein: number;
    fat: number;
    sugars?: number;
    fiber?: number;
    sodium?: number;
    potassium?: number;
    imageUrl?: string;
    isUserCustom?: boolean;
    aiSource?: 'vision' | 'estimation';
  }) => {
    const rawId = (food.id || '').trim();
    const extracted = extractCloudLinkFromId(rawId);
    const cleanedAiId = rawId
      ? `custom_${rawId.replace(/^(ai_photo_|ai_est_|ai_estimation_|ai_)/, '')}`
      : generateStableCustomFoodId();
    const stableId =
      rawId && rawId.startsWith('custom_')
        ? rawId
        : rawId && hasCustomId(rawId) && !rawId.startsWith('ai_')
        ? rawId
        : cleanedAiId;
    const customToSave: CustomFood = {
      id: stableId,
      name: food.name,
      brand: food.brand || (food.aiSource ? 'AI辨識' : '自訂'),
      servingAmount: food.servingAmount || 100,
      servingUnit: food.servingUnit || 'g',
      calories: food.calories,
      carbs: food.carbs,
      protein: food.protein,
      fat: food.fat,
      sugars: food.sugars || 0,
      fiber: food.fiber || 0,
      sodium: food.sodium || 0,
      potassium: food.potassium || 0,
      barcode: food.barcode,
      imageUrl: food.imageUrl,
      updatedAt: Date.now(),
      isSharedToCloud: true,
      cloudDocId: extracted.cloudDocId,
      cloudSource: extracted.cloudSource,
    };
    const saved = StorageService.saveCustomFood(customToSave);
    CloudFoodService.uploadInBackground(
      saved,
      { oldCloudDocId: saved.cloudDocId, oldCloudSource: saved.cloudSource },
      (res) => {
        if (res.success && res.cloudDocId) {
          StorageService.updateCustomFoodCloudMeta(saved.id, {
            cloudDocId: res.cloudDocId,
            cloudSource: res.cloudSource,
            cloudUpdatedAt: res.cloudUpdatedAt,
          });
        }
      }
    );
  };

  // Handle fast add food directly from search modal
  const handleFastAddFood = (food: FoodSearchResult, mealType?: MealType) => {
    const targetMeal = mealType || selectedMealForAdd;
    const baseServing = food.servingAmount || 100;
    const amountToLog = (food.lastLoggedAmount !== undefined && food.lastLoggedAmount !== null && food.lastLoggedAmount > 0)
      ? food.lastLoggedAmount
      : baseServing;
    const ratio = baseServing > 0 ? amountToLog / baseServing : 1;

    // Ensure custom/AI food is saved to custom list and cloud DB
    if (food.isUserCustom || food.aiSource || food.id.startsWith('ai_') || food.id.startsWith('custom_')) {
      ensureCustomAndCloudPersistence(food);
    }

    // Ensure Open Food Facts item is saved to open_foods collection in Firebase
    if (food.isOpenFood || food.id.startsWith('off_') || food.id.startsWith('open_')) {
      OpenFoodService.uploadInBackground(food);
    }

    const hasLastLoggedExact =
      food.lastLoggedAmount !== undefined &&
      food.lastLoggedAmount === amountToLog &&
      food.lastLoggedCalories !== undefined;

    const loggedCalories = hasLastLoggedExact
      ? food.lastLoggedCalories!
      : Math.round(food.calories * ratio * 10) / 10;
    const loggedCarbs = hasLastLoggedExact && food.lastLoggedCarbs !== undefined
      ? food.lastLoggedCarbs
      : Math.round(food.carbs * ratio * 10) / 10;
    const loggedProtein = hasLastLoggedExact && food.lastLoggedProtein !== undefined
      ? food.lastLoggedProtein
      : Math.round(food.protein * ratio * 10) / 10;
    const loggedFat = hasLastLoggedExact && food.lastLoggedFat !== undefined
      ? food.lastLoggedFat
      : Math.round(food.fat * ratio * 10) / 10;

    const record: FoodRecord = {
      id: 'record_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      sourceFoodId: food.id,
      name: food.name,
      brand: food.brand,
      barcode: food.barcode,
      mealType: targetMeal,
      date: currentDate,
      calories: loggedCalories,
      carbs: loggedCarbs,
      protein: loggedProtein,
      fat: loggedFat,
      sugars: food.sugars ? Math.round(food.sugars * ratio * 10) / 10 : 0,
      fiber: food.fiber ? Math.round(food.fiber * ratio * 10) / 10 : 0,
      sodium: food.sodium ? Math.round(food.sodium * ratio * 10) / 10 : 0,
      potassium: food.potassium ? Math.round(food.potassium * ratio * 10) / 10 : 0,
      loggedAmount: amountToLog,
      loggedUnit: food.lastLoggedUnit || food.servingUnit || 'g',
      baseServingAmount: baseServing,
      baseServingUnit: food.servingUnit || 'g',
      baseCalories: food.calories,
      baseCarbs: food.carbs,
      baseProtein: food.protein,
      baseFat: food.fat,
      baseSugars: food.sugars || 0,
      baseFiber: food.fiber || 0,
      baseSodium: food.sodium || 0,
      basePotassium: food.potassium || 0,
      aiSource: food.aiSource,
      createdAt: Date.now(),
    };
    StorageService.saveFoodRecord(record);
    refreshRecords();
  };

  // Handle portion confirm
  const handleConfirmPortion = (record: FoodRecord) => {
    // If food is AI or custom generated, save to custom list & cloud DB
    if (record.aiSource || record.sourceFoodId?.startsWith('ai_') || record.sourceFoodId?.startsWith('custom_')) {
      ensureCustomAndCloudPersistence({
        id: record.sourceFoodId,
        name: record.name,
        brand: record.brand,
        barcode: record.barcode,
        servingAmount: record.baseServingAmount || record.loggedAmount,
        servingUnit: record.baseServingUnit || record.loggedUnit,
        calories: record.baseCalories || record.calories,
        carbs: record.baseCarbs || record.carbs,
        protein: record.baseProtein || record.protein,
        fat: record.baseFat || record.fat,
        sugars: record.baseSugars || record.sugars,
        fiber: record.baseFiber || record.fiber,
        sodium: record.baseSodium || record.sodium,
        potassium: record.basePotassium || record.potassium,
        aiSource: record.aiSource,
      });
    }

    // If food is from Open Food Facts, save to open_foods collection in Firebase
    if (record.isOpenFood || record.sourceFoodId?.startsWith('off_') || record.sourceFoodId?.startsWith('open_')) {
      OpenFoodService.uploadInBackground({
        id: record.sourceFoodId,
        name: record.name,
        brand: record.brand,
        barcode: record.barcode,
        servingAmount: record.baseServingAmount || record.loggedAmount,
        servingUnit: record.baseServingUnit || record.loggedUnit,
        calories: record.baseCalories || record.calories,
        carbs: record.baseCarbs || record.carbs,
        protein: record.baseProtein || record.protein,
        fat: record.baseFat || record.fat,
        sugars: record.baseSugars || record.sugars,
        fiber: record.baseFiber || record.fiber,
        sodium: record.baseSodium || record.sodium,
        potassium: record.basePotassium || record.potassium,
      });
    }

    StorageService.saveFoodRecord(record);
    setFoodForPortion(null);
    refreshRecords();
  };

  // Handle save custom food (cloud upload is coordinated inside CustomFoodModal for CUSTOM mode)
  const handleSaveCustomFood = (customFood: CustomFood, consumedAmount: number) => {
    const saved = StorageService.saveCustomFood(customFood);
    
    const ratio = consumedAmount / (saved.servingAmount || 1);
    const record: FoodRecord = {
      id: 'record_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      sourceFoodId: saved.id,
      name: customFood.name,
      brand: customFood.brand,
      barcode: customFood.barcode,
      mealType: selectedMealForAdd!,
      date: currentDate,
      calories: Math.round(customFood.calories * ratio * 10) / 10,
      carbs: Math.round(customFood.carbs * ratio * 10) / 10,
      protein: Math.round(customFood.protein * ratio * 10) / 10,
      fat: Math.round(customFood.fat * ratio * 10) / 10,
      sugars: Math.round((customFood.sugars || 0) * ratio * 10) / 10,
      fiber: Math.round((customFood.fiber || 0) * ratio * 10) / 10,
      sodium: Math.round((customFood.sodium || 0) * ratio * 10) / 10,
      potassium: Math.round((customFood.potassium || 0) * ratio * 10) / 10,
      loggedAmount: consumedAmount,
      loggedUnit: customFood.servingUnit,
      baseServingAmount: customFood.servingAmount,
      baseServingUnit: customFood.servingUnit,
      baseCalories: customFood.calories,
      baseCarbs: customFood.carbs,
      baseProtein: customFood.protein,
      baseFat: customFood.fat,
      baseSugars: customFood.sugars || 0,
      baseFiber: customFood.fiber || 0,
      baseSodium: customFood.sodium || 0,
      basePotassium: customFood.potassium || 0,
      createdAt: Date.now(),
    };
    StorageService.saveFoodRecord(record);
    setShowCustomFoodModal(false);
    setShowAddFood(false);
    refreshRecords();
  };

  // Handle goal saved (non-retroactive starting from today)
  const handleSaveGoals = (newPresets: Record<CarbCycleType, NutritionGoalPreset>, applyToPast = false) => {
    setPresets(newPresets);
    const today = getTodayString();
    StorageService.savePresets(newPresets, today, applyToPast);
    refreshRecords();
  };

  const toggleExpand = (type: string) => {
    setExpandedMeals((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  const cycles: CarbCycleType[] = ['HIGH', 'MEDIUM', 'LOW', 'CUSTOM'];

  return (
    <div className="space-y-4 pb-24 max-w-2xl mx-auto">
      {/* Hidden camera file input */}
      <input
        type="file"
        ref={directCameraRef}
        accept="image/*"
        capture="environment"
        onChange={handleDirectPhotoUpload}
        className="hidden"
      />

      {/* Date Navigator */}
      <DateNavigator currentDate={currentDate} onDateChange={onDateChange} />

      {/* Primary Smart Entry Bar */}
      <div className="relative group">
        <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
          <Search className="w-5 h-5 text-slate-400 group-focus-within:text-sky-500 transition-colors" />
        </div>
        <input
          type="text"
          readOnly
          onClick={() => handleOpenAddFood(getSmartMealType())}
          placeholder="點擊搜尋、拍照或 AI 智慧辨識..."
          className="w-full pl-12 pr-4 py-4 bg-white border border-slate-200/80 rounded-2xl shadow-sm text-sm font-bold text-slate-700 focus:outline-none cursor-pointer hover:border-sky-400 hover:shadow-md transition-all"
        />
        <div className="absolute inset-y-0 right-3 flex items-center">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-100 p-1 rounded-xl">
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (!checkAiKeyOrWarn()) return;
                handleOpenAddFood(getSmartMealType(), 'AI_SCAN');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white text-purple-700 hover:bg-purple-50 rounded-lg transition font-black text-[10px] shadow-2xs active:scale-95 border border-purple-100"
            >
              <Sparkles className="w-3 h-3" />
              <span>AI智慧搜尋</span>
            </button>
          </div>
        </div>
      </div>

      {/* AI Photo Processing Banner */}
      {isAiPhotoLoading && (
        <div className="bg-purple-700 text-white p-5 rounded-3xl shadow-lg space-y-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex items-center gap-3">
            <div className="relative">
              <Loader2 className="w-6 h-6 animate-spin shrink-0 text-purple-200 opacity-40" />
              <div className="absolute inset-0 flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5 text-white animate-pulse" />
              </div>
            </div>
            <div className="flex-1">
              <div className="font-bold text-sm">Gemini AI 智慧視覺辨識中</div>
              <div className="text-[10px] text-purple-200 mt-0.5 font-medium">
                {aiPhotoStatus}
              </div>
            </div>
            <div className="text-xs font-black text-purple-200">
              {aiPhotoProgress}%
            </div>
          </div>
          
          <div className="w-full h-1.5 bg-purple-900/30 rounded-full overflow-hidden">
            <div 
              className="h-full bg-linear-to-r from-purple-400 to-indigo-300 transition-all duration-500 ease-out shadow-[0_0_8px_rgba(192,132,252,0.6)]"
              style={{ width: `${aiPhotoProgress}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* AI Photo Error Banner */}
      {aiPhotoError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-2xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{aiPhotoError}</span>
          </div>
          <button
            onClick={() => setAiPhotoError('')}
            className="text-rose-500 hover:text-rose-800 font-bold cursor-pointer"
          >
            關閉
          </button>
        </div>
      )}

      {/* Calorie & 7 Nutrients Summary Card */}
      <div className="bg-white rounded-3xl border border-sky-950/5 shadow-sm p-5 space-y-4">
        {/* Top Carb Cycle Switcher Pills */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
            {cycles.map((c) => {
              const info = CARB_CYCLE_INFO[c];
              const isSelected = effectiveCycle === c;
              const badgeStyle = getCarbCycleBadgeStyle(c, isSelected);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleSelectCycle(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 ${badgeStyle}`}
                >
                  <span>{info.emoji}</span>
                  <span>{info.shortName}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowGoalModal(true)}
            className="p-1.5 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-xl transition cursor-pointer"
            title="設定熱量與營養素目標"
          >
            <Sliders className="w-4 h-4" />
          </button>
        </div>

        {/* Big Calorie Progress Display */}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">今日攝取</div>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-3xl font-black text-slate-900">{Math.round(totalCalories)}</span>
              <span className="text-sm font-semibold text-slate-400">/ {currentGoal.calories} kcal</span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              {calDiff >= 0 ? '剩餘可攝取' : '超出預算'}
            </div>
            <div
              className={`text-2xl font-black mt-0.5 ${
                calDiff >= 0 ? 'text-sky-700' : 'text-rose-600'
              }`}
            >
              {Math.abs(Math.round(calDiff))}{' '}
              <span className="text-xs font-semibold">kcal</span>
            </div>
          </div>
        </div>

        {/* Visual Calorie Bar */}
        <div className="space-y-1">
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                calDiff >= 0 ? 'bg-sky-500' : 'bg-rose-500'
              }`}
              style={{ width: `${Math.min(100, calPercent)}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-medium text-slate-400 px-0.5">
            <span>進度 {calPercent}%</span>
            <span>目標 {currentGoal.calories} kcal</span>
          </div>
        </div>

        {/* 3 Main Macros (Carbs, Protein, Fat) */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          {/* Carbs */}
          {(() => {
            const displayedCarbs = useNetCarbsMode
              ? Math.max(0, Math.round(totalCarbs - totalFiber))
              : Math.round(totalCarbs);
            const carbPercent = Math.round((displayedCarbs / (currentGoal.carbs || 1)) * 100);

            return (
              <div className="relative bg-amber-50/60 border border-amber-200/50 p-2.5 rounded-2xl flex flex-col justify-between">
                <div>
                  <div className="flex items-center text-xs font-bold text-amber-800 mb-1">
                    <span className="flex items-center gap-1">
                      <span>碳水 (C)</span>
                      {useNetCarbsMode && (
                        <button
                          type="button"
                          onClick={() => setShowNetCarbsTooltip((prev) => !prev)}
                          className="p-0.5 rounded hover:bg-amber-100 text-amber-700 transition cursor-pointer shrink-0"
                          title="點擊查看淨碳水計算明細"
                        >
                          <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                        </button>
                      )}
                    </span>
                  </div>

                  {/* Net Carbs White Popover Hint */}
                  {useNetCarbsMode && showNetCarbsTooltip && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowNetCarbsTooltip(false)}
                      />
                      <div className="absolute top-9 left-0 z-50 p-3 bg-white text-slate-800 rounded-2xl shadow-xl border border-amber-200/90 text-xs space-y-1.5 min-w-[165px] animate-in fade-in zoom-in-95 duration-150">
                        <div className="font-bold text-amber-900 border-b border-amber-100 pb-1 text-[11px] flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Leaf className="w-3 h-3 text-emerald-600" />
                            <span>淨碳水明細</span>
                          </span>
                          <span className="text-[10px] text-amber-600 font-normal">已扣纖維</span>
                        </div>
                        <div className="flex justify-between text-[11px] pt-0.5 text-slate-600">
                          <span>總碳水：</span>
                          <span className="font-bold text-slate-900">{Math.round(totalCarbs)} g</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-amber-700">
                          <span>膳食纖維：</span>
                          <span className="font-bold">-{Math.round(totalFiber)} g</span>
                        </div>
                        <div className="flex justify-between text-xs font-black text-amber-950 pt-1 border-t border-amber-100">
                          <span>淨碳水：</span>
                          <span className="text-amber-700">{displayedCarbs} g</span>
                        </div>
                      </div>
                    </>
                  )}

                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-lg font-black text-slate-900">{displayedCarbs}</span>
                    <span className="text-xs font-medium text-slate-400">/ {currentGoal.carbs}g</span>
                  </div>
                </div>

                <div className="mt-2">
                  <div className="w-full h-1.5 bg-amber-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, carbPercent)}%`,
                      }}
                    />
                  </div>
                  <div className="text-right text-[10px] font-bold text-amber-600 mt-1">
                    {carbPercent}%
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Protein */}
          {(() => {
            const proteinPercent = Math.round((totalProtein / (currentGoal.protein || 1)) * 100);
            return (
              <div className="bg-blue-50/60 border border-blue-200/50 p-2.5 rounded-2xl flex flex-col justify-between">
                <div>
                  <div className="text-xs font-bold text-blue-800 mb-1">
                    <span>蛋白質 (P)</span>
                  </div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-lg font-black text-slate-900">{Math.round(totalProtein)}</span>
                    <span className="text-xs font-medium text-slate-400">/ {currentGoal.protein}g</span>
                  </div>
                </div>

                <div className="mt-2">
                  <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, proteinPercent)}%`,
                      }}
                    />
                  </div>
                  <div className="text-right text-[10px] font-bold text-blue-600 mt-1">
                    {proteinPercent}%
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Fat */}
          {(() => {
            const fatPercent = Math.round((totalFat / (currentGoal.fat || 1)) * 100);
            return (
              <div className="bg-rose-50/60 border border-rose-200/50 p-2.5 rounded-2xl flex flex-col justify-between">
                <div>
                  <div className="text-xs font-bold text-rose-800 mb-1">
                    <span>脂肪 (F)</span>
                  </div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-lg font-black text-slate-900">{Math.round(totalFat)}</span>
                    <span className="text-xs font-medium text-slate-400">/ {currentGoal.fat}g</span>
                  </div>
                </div>

                <div className="mt-2">
                  <div className="w-full h-1.5 bg-rose-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, fatPercent)}%`,
                      }}
                    />
                  </div>
                  <div className="text-right text-[10px] font-bold text-rose-600 mt-1">
                    {fatPercent}%
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* 4 Micro Nutrients (Sugars, Fiber, Sodium, Potassium) */}
        <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-center text-xs">
          <div className="p-1.5 bg-slate-50 rounded-xl">
            <span className="text-[10px] text-slate-400 block font-semibold">糖分</span>
            <span className="font-bold text-slate-800">{Math.round(totalSugars)}g</span>
          </div>
          <div className="p-1.5 bg-slate-50 rounded-xl">
            <span className="text-[10px] text-slate-400 block font-semibold">膳食纖維</span>
            <span className="font-bold text-slate-800">{Math.round(totalFiber)}g</span>
          </div>
          <div className="p-1.5 bg-slate-50 rounded-xl">
            <span className="text-[10px] text-slate-400 block font-semibold">鈉含量</span>
            <span className="font-bold text-slate-800">
              {Math.round(totalSodium)} <span className="text-[9px]">mg</span>
            </span>
          </div>
          <div className="p-1.5 bg-slate-50 rounded-xl">
            <span className="text-[10px] text-slate-400 block font-semibold">鉀含量</span>
            <span className="font-bold text-slate-800">
              {Math.round(totalPotassium)} <span className="text-[9px]">mg</span>
            </span>
          </div>
        </div>
      </div>

      {/* Meals Sections */}
      <Reorder.Group
        axis="y"
        values={activeMeals}
        onReorder={handleReorderMeals}
        className="space-y-3"
      >
        {activeMeals.map((meal) => {
          const itemsInMeal = foodRecords.filter((r) => r.mealType === meal.mealType);
          return (
            <MealSection
              key={meal.mealType}
              meal={meal}
              mealRecords={itemsInMeal}
              isExpanded={expandedMeals[meal.mealType] ?? true}
              onToggleExpand={() => toggleExpand(meal.mealType)}
              onDelete={() => handleDeleteMeal(meal.mealType)}
              onEditName={() => handleOpenEditMealModal(meal.mealType, meal.customName)}
              onAddFood={(tab) => handleOpenAddFood(meal.mealType, tab)}
              onClearMeal={() => handleClearMeal(meal.mealType)}
              onDeleteRecord={(id) => handleDeleteRecord(id)}
              onEditRecord={setEditingRecord}
            />
          );
        })}
      </Reorder.Group>

      {/* Add Meal Button */}
      {activeMeals.length < 10 && (
        <button
          type="button"
          onClick={handleOpenAddMealModal}
          className="w-full py-5 border-2 border-dashed border-slate-200 rounded-3xl text-sm font-black text-slate-400 hover:border-sky-400 hover:text-sky-800 hover:bg-sky-50/30 transition flex items-center justify-center gap-2 cursor-pointer group"
        >
          <Plus className="w-5 h-5 group-hover:scale-110 transition" />
          <span>新增自訂餐次 (最多 10 個)</span>
        </button>
      )}

      {/* Modals */}
      {showAddFood && (
        <AddFoodModal
          initialMealType={selectedMealForAdd || getSmartMealType()}
          availableMeals={activeMeals.map(m => ({ type: m.mealType, name: m.customName }))}
          currentDate={currentDate}
          initialTab={addFoodInitialTab}
          onClose={() => setShowAddFood(false)}
          onMealTypeChange={(mealType) => setSelectedMealForAdd(mealType)}
          onSelectFood={(food, mealType) => handleSelectFood(food, mealType || selectedMealForAdd || getSmartMealType())}
          onFastAddFood={(food, mealType) => handleFastAddFood(food, mealType || selectedMealForAdd || getSmartMealType())}
          onOpenCustomFoodModal={(prefilledData) => {
            if (typeof prefilledData === 'string') {
              setPrefilledBarcodeForCustom(prefilledData);
              setPrefilledFoodForCustom(null);
            } else if (prefilledData && typeof prefilledData === 'object') {
              setPrefilledFoodForCustom(prefilledData as CustomFood);
              setPrefilledBarcodeForCustom('');
            } else {
              setPrefilledBarcodeForCustom('');
              setPrefilledFoodForCustom(null);
            }
            setShowCustomFoodModal(true);
          }}
        />
      )}

      {foodForPortion && (
        <CustomFoodModal
          mode="ADD_RECORD"
          initialMealType={selectedMealForAdd || getSmartMealType()}
          availableMeals={activeMeals.map(m => ({ type: m.mealType, name: m.customName }))}
          initialFood={{
             id: foodForPortion.id,
             name: foodForPortion.name,
             brand: foodForPortion.brand || '',
             barcode: foodForPortion.barcode,
             calories: foodForPortion.calories,
             carbs: foodForPortion.carbs,
             protein: foodForPortion.protein,
             fat: foodForPortion.fat,
             sugars: foodForPortion.sugars,
             fiber: foodForPortion.fiber,
             sodium: foodForPortion.sodium,
             potassium: foodForPortion.potassium,
             servingAmount: foodForPortion.servingAmount || 100,
             servingUnit: foodForPortion.servingUnit || 'g',
             aiSource: foodForPortion.aiSource,
             isSharedToCloud: foodForPortion.isSharedToCloud,
             cloudDocId: foodForPortion.cloudDocId,
             cloudSource: foodForPortion.cloudSource,
             cloudUpdatedAt: foodForPortion.cloudUpdatedAt,
          }}
          initialConsumedAmount={(() => {
             if (foodForPortion.lastLoggedAmount !== undefined && foodForPortion.lastLoggedAmount !== null && foodForPortion.lastLoggedAmount > 0) {
                return foodForPortion.lastLoggedAmount;
             }
             const allRecords = StorageService.getAllFoodRecords();
             const cleanTargetId = foodForPortion.id.replace(/^(custom_|cloud_|preset_|tfda_|ai_photo_|ai_est_|ai_estimation_|record_)/, '');
             const targetName = foodForPortion.name.trim().toLowerCase();
             const matching = allRecords
                .filter(r => {
                   const cleanSourceId = (r.sourceFoodId || r.id).replace(/^(custom_|cloud_|preset_|tfda_|ai_photo_|ai_est_|ai_estimation_|record_)/, '');
                   const rName = r.name.trim().toLowerCase();
                   return (
                     cleanSourceId === cleanTargetId ||
                     r.sourceFoodId === foodForPortion.id ||
                     r.id === foodForPortion.id ||
                     rName === targetName
                   );
                })
                .sort((a, b) => b.createdAt - a.createdAt);
             if (matching.length > 0 && matching[0].loggedAmount > 0) {
                return matching[0].loggedAmount;
             }
             return foodForPortion.servingAmount || 100;
          })()}
          onClose={() => {
            setFoodForPortion(null);
            setShowAddFood(true);
          }}
          onSave={(food, consumedAmount, mealType, syncOptions) => {
             const targetMeal = mealType || selectedMealForAdd || getSmartMealType();
             // AI 辨識、自訂食品或使用者修改過的雲端食品，儲存後皆保留固定自訂 ID
             const isAiOrCustom =
               food.aiSource ||
               food.id?.startsWith('ai_') ||
               food.id?.startsWith('custom_') ||
               foodForPortion?.isUserCustom ||
               foodForPortion?.aiSource ||
               Boolean(syncOptions?.oldCloudDocId);
             let targetSourceId = food.id;

             if (isAiOrCustom) {
                const rawExistingId = (foodForPortion?.id || food.id || '').trim();
                const isAlreadyCustom = hasCustomId(rawExistingId) && !rawExistingId.startsWith('ai_');
                targetSourceId = isAlreadyCustom
                  ? rawExistingId
                  : (hasCustomId(food.id) ? food.id : generateStableCustomFoodId());

                const customToSave: CustomFood = {
                   ...food,
                   id: targetSourceId,
                   updatedAt: Date.now(),
                   cloudDocId: food.cloudDocId ?? syncOptions?.oldCloudDocId,
                   cloudSource: food.cloudSource ?? syncOptions?.oldCloudSource,
                };
                
                // 1. 以固定 ID 原地儲存至自訂食品（自動觸發同步備份至個人 Google Drive）
                const savedCustom = StorageService.saveCustomFood(customToSave);
                targetSourceId = savedCustom.id;

                // 2. 有勾選同步公共雲端時：先寫入新雲端文件，再清理舊 docId
                if (food.isSharedToCloud) {
                   CloudFoodService.uploadInBackground(savedCustom, syncOptions, (res) => {
                      if (res.success && res.cloudDocId) {
                         StorageService.updateCustomFoodCloudMeta(savedCustom.id, {
                            cloudDocId: res.cloudDocId,
                            cloudSource: res.cloudSource,
                            cloudUpdatedAt: res.cloudUpdatedAt,
                         });
                      }
                   });
                }
             }

             const ratio = consumedAmount / (food.servingAmount || 1);
             const record: FoodRecord = {
                id: 'record_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                sourceFoodId: targetSourceId,
                name: food.name,
                brand: food.brand,
                barcode: food.barcode,
                mealType: targetMeal,
                date: currentDate,
                calories: Math.round(food.calories * ratio * 10) / 10,
                carbs: Math.round(food.carbs * ratio * 10) / 10,
                protein: Math.round(food.protein * ratio * 10) / 10,
                fat: Math.round(food.fat * ratio * 10) / 10,
                sugars: Math.round((food.sugars || 0) * ratio * 10) / 10,
                fiber: Math.round((food.fiber || 0) * ratio * 10) / 10,
                sodium: Math.round((food.sodium || 0) * ratio * 10) / 10,
                potassium: Math.round((food.potassium || 0) * ratio * 10) / 10,
                loggedAmount: consumedAmount,
                loggedUnit: food.servingUnit,
                baseServingAmount: food.servingAmount || 100,
                baseServingUnit: food.servingUnit || 'g',
                baseCalories: food.calories,
                baseCarbs: food.carbs,
                baseProtein: food.protein,
                baseFat: food.fat,
                baseSugars: food.sugars || 0,
                baseFiber: food.fiber || 0,
                baseSodium: food.sodium || 0,
                basePotassium: food.potassium || 0,
                aiSource: food.aiSource,
                createdAt: Date.now(),
             };
             StorageService.saveFoodRecord(record);
             setFoodForPortion(null);
             setShowAddFood(true);
             refreshRecords();
          }}
        />
      )}

      {showCustomFoodModal && (
        <CustomFoodModal
          initialFood={prefilledFoodForCustom ? prefilledFoodForCustom : (prefilledBarcodeForCustom ? { name: '', calories: 0, carbs: 0, protein: 0, fat: 0, barcode: prefilledBarcodeForCustom } as any : undefined)}
          onClose={() => {
            setShowCustomFoodModal(false);
            setPrefilledBarcodeForCustom('');
            setPrefilledFoodForCustom(null);
          }}
          onSave={handleSaveCustomFood}
        />
      )}

      {showGoalModal && (
        <GoalSettingModal
          currentDate={getTodayString()}
          currentCycle={effectiveCycle}
          presets={presets}
          useNetCarbsMode={useNetCarbsMode}
          onToggleNetCarbsMode={handleUpdateNetCarbsMode}
          onClose={() => setShowGoalModal(false)}
          onSave={handleSaveGoals}
        />
      )}

      {aiReviewFood && (
        <CustomFoodModal
          mode="AI_REVIEW"
          initialMealType={directPhotoMealTypeRef.current || selectedMealForAdd || getSmartMealType()}
          availableMeals={activeMeals.map(m => ({ type: m.mealType, name: m.customName }))}
          initialFood={{
             id: aiReviewFood.id,
             name: aiReviewFood.name,
             brand: aiReviewFood.brand,
             barcode: aiReviewFood.barcode,
             calories: aiReviewFood.calories,
             carbs: aiReviewFood.carbs,
             protein: aiReviewFood.protein,
             fat: aiReviewFood.fat,
             sugars: aiReviewFood.sugars,
             fiber: aiReviewFood.fiber,
             sodium: aiReviewFood.sodium,
             potassium: aiReviewFood.potassium,
             servingAmount: aiReviewFood.servingAmount || 100,
             servingUnit: aiReviewFood.servingUnit || 'g',
          }}
          initialConsumedAmount={aiReviewFood.servingAmount || 100}
          onClose={() => setAiReviewFood(null)}
          onSave={(food, consumedAmount, mealType) => {
             const targetMeal = mealType || directPhotoMealTypeRef.current || selectedMealForAdd || getSmartMealType();
             // 1. Save to custom foods preset
             StorageService.saveCustomFood(food);
             // 2. Add as a food record
             const ratio = consumedAmount / (food.servingAmount || 1);
             const record: FoodRecord = {
                id: 'record_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                name: food.name,
                brand: food.brand,
                barcode: food.barcode,
                mealType: targetMeal,
                date: currentDate,
                calories: Math.round(food.calories * ratio * 10) / 10,
                carbs: Math.round(food.carbs * ratio * 10) / 10,
                protein: Math.round(food.protein * ratio * 10) / 10,
                fat: Math.round(food.fat * ratio * 10) / 10,
                sugars: Math.round((food.sugars || 0) * ratio * 10) / 10,
                fiber: Math.round((food.fiber || 0) * ratio * 10) / 10,
                sodium: Math.round((food.sodium || 0) * ratio * 10) / 10,
                potassium: Math.round((food.potassium || 0) * ratio * 10) / 10,
                loggedAmount: consumedAmount,
                loggedUnit: food.servingUnit,
                createdAt: Date.now(),
             };
             StorageService.saveFoodRecord(record);
             setAiReviewFood(null);
             refreshRecords();
          }}
        />
      )}

      {editingRecord && (
        <CustomFoodModal
          mode="EDIT_RECORD"
          initialMealType={editingRecord.mealType}
          initialFood={(() => {
             const isTfda = isTfdaFood({ id: editingRecord.id, brand: editingRecord.brand });
             if (isTfda) {
                // For TFDA foods, always project the base serving size back to 100g,
                // and scale the base nutrition values back to per-100g base.
                const ratio = 100 / (editingRecord.loggedAmount || 1);
                return {
                   id: editingRecord.id,
                   name: editingRecord.name,
                   brand: editingRecord.brand || '台灣衛福部基礎食材庫',
                   calories: Math.round(editingRecord.calories * ratio * 10) / 10,
                   carbs: Math.round(editingRecord.carbs * ratio * 10) / 10,
                   protein: Math.round(editingRecord.protein * ratio * 10) / 10,
                   fat: Math.round(editingRecord.fat * ratio * 10) / 10,
                   sugars: editingRecord.sugars ? Math.round(editingRecord.sugars * ratio * 10) / 10 : 0,
                   fiber: editingRecord.fiber ? Math.round(editingRecord.fiber * ratio * 10) / 10 : 0,
                   sodium: editingRecord.sodium ? Math.round(editingRecord.sodium * ratio * 10) / 10 : 0,
                   potassium: editingRecord.potassium ? Math.round(editingRecord.potassium * ratio * 10) / 10 : 0,
                   servingAmount: 100,
                   servingUnit: 'g',
                   barcode: editingRecord.barcode,
                };
             }
             const customFoods = StorageService.getCustomFoods();
             const recSourceId = (editingRecord.sourceFoodId || '').trim();
             const matchedCustom =
               customFoods.find((cf) =>
                 recSourceId &&
                 (cf.id === recSourceId ||
                   `custom_${cf.id}` === recSourceId ||
                   cf.id === recSourceId.replace(/^custom_/, ''))
               ) ||
               customFoods.find((cf) => cf.id === editingRecord.id) ||
               (!recSourceId
                 ? customFoods.find((cf) => cf.name === editingRecord.name && cf.brand === editingRecord.brand)
                 : undefined);
             if (matchedCustom && Number(matchedCustom.servingAmount) > 0) {
                return {
                   ...matchedCustom,
                };
             }
             if (editingRecord.baseServingAmount && editingRecord.baseCalories !== undefined && editingRecord.baseServingAmount > 0) {
                return {
                   id: editingRecord.sourceFoodId || editingRecord.id,
                   name: editingRecord.name,
                   brand: editingRecord.brand || '',
                   calories: editingRecord.baseCalories,
                   carbs: editingRecord.baseCarbs ?? editingRecord.carbs,
                   protein: editingRecord.baseProtein ?? editingRecord.protein,
                   fat: editingRecord.baseFat ?? editingRecord.fat,
                   sugars: editingRecord.baseSugars ?? editingRecord.sugars ?? 0,
                   fiber: editingRecord.baseFiber ?? editingRecord.fiber ?? 0,
                   sodium: editingRecord.baseSodium ?? editingRecord.sodium ?? 0,
                   potassium: editingRecord.basePotassium ?? editingRecord.potassium ?? 0,
                   servingAmount: editingRecord.baseServingAmount,
                   servingUnit: editingRecord.baseServingUnit || editingRecord.loggedUnit || 'g',
                   barcode: editingRecord.barcode,
                };
             }
             const logged = editingRecord.loggedAmount || 100;
             const unit = editingRecord.baseServingUnit || editingRecord.loggedUnit || 'g';
             const isSingleUnit = ['份', '個', '顆', '碗', '包', '片', '盤', '杯', '罐', '支', '塊', '條', '盒'].includes(unit);
             const baseServing = isSingleUnit ? 1 : 100;
             const ratio = logged > 0 ? baseServing / logged : 1;
             return {
                id: editingRecord.id,
                name: editingRecord.name,
                brand: editingRecord.brand || '',
                calories: Math.round((editingRecord.calories || 0) * ratio * 10) / 10,
                carbs: Math.round((editingRecord.carbs || 0) * ratio * 10) / 10,
                protein: Math.round((editingRecord.protein || 0) * ratio * 10) / 10,
                fat: Math.round((editingRecord.fat || 0) * ratio * 10) / 10,
                sugars: Math.round((editingRecord.sugars || 0) * ratio * 10) / 10,
                fiber: Math.round((editingRecord.fiber || 0) * ratio * 10) / 10,
                sodium: Math.round((editingRecord.sodium || 0) * ratio * 10) / 10,
                potassium: Math.round((editingRecord.potassium || 0) * ratio * 10) / 10,
                servingAmount: baseServing,
                servingUnit: unit,
                barcode: editingRecord.barcode,
             };
          })()}
          initialConsumedAmount={editingRecord.loggedAmount}
          onClose={() => setEditingRecord(null)}
          onSave={(food, consumedAmount, _mealType, syncOptions) => {
             const ratio = consumedAmount / (food.servingAmount || 1);
             let linkedSourceId = editingRecord.sourceFoodId;

             // 如果這筆紀錄關聯到自訂食品，一律以原本的固定 ID 原地更新
             const existingCustomFoods = StorageService.getCustomFoods();
             const existingCustom = existingCustomFoods.find(
               (cf) =>
                 (editingRecord.sourceFoodId &&
                   (cf.id === editingRecord.sourceFoodId ||
                     `custom_${cf.id}` === editingRecord.sourceFoodId ||
                     cf.id === editingRecord.sourceFoodId.replace(/^custom_/, ''))) ||
                 cf.id === food.id
             );

             if (existingCustom || (editingRecord.sourceFoodId && hasCustomId(editingRecord.sourceFoodId))) {
                const targetId = existingCustom ? existingCustom.id : editingRecord.sourceFoodId!;
                const updatedCustom: CustomFood = {
                   ...food,
                   id: targetId,
                   updatedAt: Date.now(),
                   cloudDocId: food.cloudDocId ?? existingCustom?.cloudDocId ?? syncOptions?.oldCloudDocId,
                   cloudSource: food.cloudSource ?? existingCustom?.cloudSource ?? syncOptions?.oldCloudSource,
                   cloudUpdatedAt: existingCustom?.cloudUpdatedAt,
                };
                const savedCustom = StorageService.saveCustomFood(updatedCustom);
                linkedSourceId = savedCustom.id;
                
                // 如果有勾選同步，先寫新雲端文件再刪舊文件
                if (food.isSharedToCloud) {
                   CloudFoodService.uploadInBackground(
                      savedCustom,
                      {
                        oldCloudDocId: syncOptions?.oldCloudDocId ?? existingCustom?.cloudDocId,
                        oldCloudSource: syncOptions?.oldCloudSource ?? existingCustom?.cloudSource,
                      },
                      (res) => {
                        if (res.success && res.cloudDocId) {
                           StorageService.updateCustomFoodCloudMeta(savedCustom.id, {
                              cloudDocId: res.cloudDocId,
                              cloudSource: res.cloudSource,
                              cloudUpdatedAt: res.cloudUpdatedAt,
                           });
                        }
                      }
                   );
                }
             }

             const record: FoodRecord = {
                ...editingRecord,
                sourceFoodId: linkedSourceId,
                name: food.name,
                brand: food.brand,
                calories: Math.round(food.calories * ratio * 10) / 10,
                carbs: Math.round(food.carbs * ratio * 10) / 10,
                protein: Math.round(food.protein * ratio * 10) / 10,
                fat: Math.round(food.fat * ratio * 10) / 10,
                sugars: Math.round((food.sugars || 0) * ratio * 10) / 10,
                fiber: Math.round((food.fiber || 0) * ratio * 10) / 10,
                sodium: Math.round((food.sodium || 0) * ratio * 10) / 10,
                potassium: Math.round((food.potassium || 0) * ratio * 10) / 10,
                loggedAmount: consumedAmount,
                loggedUnit: food.servingUnit,
                baseServingAmount: food.servingAmount,
                baseServingUnit: food.servingUnit,
                baseCalories: food.calories,
                baseCarbs: food.carbs,
                baseProtein: food.protein,
                baseFat: food.fat,
                baseSugars: food.sugars || 0,
                baseFiber: food.fiber || 0,
                baseSodium: food.sodium || 0,
                basePotassium: food.potassium || 0,
                barcode: food.barcode,
                updatedAt: Date.now(),
             };
             StorageService.saveFoodRecord(record);
             setEditingRecord(null);
             refreshRecords();
          }}
        />
      )}

      {/* Add Meal Custom Modal */}
      {showAddMealModal && (
        <div 
          onClick={() => setShowAddMealModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl space-y-4 animate-in fade-in zoom-in-95 duration-150 cursor-default"
          >
            <h3 className="text-lg font-black text-slate-900">新增自訂餐次</h3>
            <p className="text-xs text-slate-500">請輸入餐次名稱（例如：下午茶、訓練前餐、宵夜）</p>
            <input
              type="text"
              value={newMealNameInput}
              onChange={(e) => setNewMealNameInput(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold text-slate-800 focus:outline-none focus:border-sky-500"
              placeholder="請輸入餐次名稱"
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmAddMeal(); }}
            />
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddMealModal(false)}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmAddMeal}
                className="flex-1 py-3 bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm rounded-2xl transition cursor-pointer shadow-sm"
              >
                確認新增
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Meal Name Custom Modal */}
      {editingMealState && (
        <div 
          onClick={() => setEditingMealState(null)}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl space-y-4 animate-in fade-in zoom-in-95 duration-150 cursor-default"
          >
            <h3 className="text-lg font-black text-slate-900">修改餐別名稱</h3>
            <p className="text-xs text-slate-500">請輸入新的餐次名稱</p>
            <input
              type="text"
              value={editingMealState.customName}
              onChange={(e) => setEditingMealState({ ...editingMealState, customName: e.target.value })}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold text-slate-800 focus:outline-none focus:border-sky-500"
              placeholder="餐次名稱"
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmEditMeal(); }}
            />
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMealState(null)}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmEditMeal}
                className="flex-1 py-3 bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm rounded-2xl transition cursor-pointer shadow-sm"
              >
                儲存修改
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
