export type MealType =
  | 'BREAKFAST'
  | 'LUNCH'
  | 'DINNER'
  | 'SNACK'
  | 'MEAL_5'
  | 'MEAL_6'
  | 'MEAL_7'
  | 'MEAL_8'
  | 'MEAL_9'
  | 'MEAL_10';

export interface MealConfig {
  mealType: MealType;
  customName: string;
  isCustom: boolean;
  updatedAt?: number;
}

export interface FoodRecord {
  id: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  sourceFoodId?: string;
  barcode?: string;
  brand?: string;
  loggedAmount: number; // actual amount consumed (e.g. 1.5 or 200)
  loggedUnit: string;   // actual unit used (e.g. "份", "g", "ml")
  baseServingAmount?: number; // original base single serving size e.g. 100
  baseServingUnit?: string;   // original base single serving unit e.g. "g"
  baseCalories?: number;      // original base calories for base serving size
  baseCarbs?: number;
  baseSugars?: number;
  baseFiber?: number;
  baseProtein?: number;
  baseFat?: number;
  baseSodium?: number;
  basePotassium?: number;
  name: string;
  calories: number;
  carbs: number;
  sugars: number;
  fiber: number;
  protein: number;
  fat: number;
  sodium: number;
  potassium: number;
  note?: string;
  createdAt: number;
  updatedAt?: number;
  aiSource?: 'vision' | 'estimation';
  isOpenFood?: boolean;
}

export type CloudFoodSource =
  | 'cloud_foods'
  | 'open_foods'
  | 'family_foods'
  | 'mcdonald_foods'
  | 'subway_foods';

export interface CustomFood {
  id: string;
  name: string;
  brand: string;
  servingAmount: number;
  servingUnit: string;
  calories: number;
  carbs: number;
  sugars: number;
  fiber: number;
  protein: number;
  fat: number;
  sodium: number;
  potassium: number;
  imageUrl?: string;
  barcode?: string;
  updatedAt?: number;
  aiSource?: 'vision' | 'estimation';
  isSharedToCloud?: boolean;
  cloudDocId?: string;
  cloudSource?: CloudFoodSource;
  cloudUpdatedAt?: number;
}

export interface CloudFood {
  id: string;
  name: string;
  brand: string;
  servingAmount: number;
  servingUnit: string;
  calories: number;
  carbs: number;
  sugars: number;
  fiber: number;
  protein: number;
  fat: number;
  sodium: number;
  potassium: number;
  imageUrl?: string;
  barcode?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FoodSearchResult {
  id: string;
  name: string;
  brand: string;
  calories: number;
  carbs: number;
  sugars: number;
  fiber: number;
  protein: number;
  fat: number;
  sodium: number;
  potassium: number;
  servingAmount: number;
  servingUnit: string;
  servingSizeText?: string;
  imageUrl?: string;
  isLocalPreset?: boolean;
  isUserCustom?: boolean;
  isCloudPreset?: boolean;
  barcode?: string;
  aiSource?: 'vision' | 'estimation';
  lastLoggedAmount?: number;
  lastLoggedUnit?: string;
  lastLoggedCalories?: number;
  lastLoggedCarbs?: number;
  lastLoggedProtein?: number;
  lastLoggedFat?: number;
  isOpenFood?: boolean;
  cloudDocId?: string;
  cloudSource?: CloudFoodSource;
  cloudUpdatedAt?: number;
  updatedAt?: number;
  isSharedToCloud?: boolean;
}

export type CarbCycleType = 'HIGH' | 'MEDIUM' | 'LOW' | 'CUSTOM';

export interface CarbCycleInfo {
  type: CarbCycleType;
  displayName: string;
  shortName: string;
  emoji: string;
  description: string;
}

export interface DailyConfig {
  date: string; // YYYY-MM-DD
  carbCycle: CarbCycleType;
  customGoals?: Partial<NutritionGoalPreset>;
  targetGoal?: NutritionGoalPreset; // Snapshot of target on that date (non-retroactive)
  presetsSnapshot?: Record<CarbCycleType, NutritionGoalPreset>;
  activeMeals?: MealConfig[];
  updatedAt: number;
}

export interface PresetHistoryEntry {
  effectiveDate: string; // YYYY-MM-DD (takes effect on or after this date)
  presets: Record<CarbCycleType, NutritionGoalPreset>;
  updatedAt: number;
}

export interface NutritionGoalPreset {
  type: CarbCycleType;
  calories: number;
  carbs: number;
  fat: number;
  protein: number;
  sodium: number;
  potassium: number;
}

export interface DeletedRecord {
  id: string;
  type: string;
  deletedAt: number;
}

export interface WaterRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amountMl: number;
  timestamp: number;
  updatedAt?: number;
}

export interface WeightRecord {
  id: string;
  date: string; // YYYY-MM-DD
  morningWeightKg?: number | null;
  morningTime?: string | null;
  eveningWeightKg?: number | null;
  eveningTime?: string | null;
  createdAt: number;
  updatedAt?: number;
}

export interface ExerciseSet {
  id: string;
  exerciseId: string;
  setIndex: number;
  reps: number;
  weight: number;
  durationMinutes?: number;
  isCompleted: boolean;
}

export interface WorkoutExercise {
  id: string;
  workoutId: string;
  name: string;
  bodyPart?: string;
  sets: number;
  reps: number;
  weight: number;
  supersetGroupId?: number | null;
  isCardio?: boolean;
  exerciseSets: ExerciseSet[];
  updatedAt?: number;
}

export interface WorkoutRecord {
  id: string;
  date: string; // YYYY-MM-DD
  bodyPart: string;
  note?: string;
  exercises: WorkoutExercise[];
  updatedAt: number;
}

export interface UserProfile {
  gender: 'male' | 'female';
  age: number;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'heavy' | 'athlete';
  fitnessGoal: 'fat_loss' | 'maintain' | 'muscle_gain';
  updatedAt?: number;
}

export type AiKeySource = 'custom' | 'developer';

export type AiWhitelistStatus = 'approved' | 'pending' | 'rejected' | 'not_requested';

export interface AiWhitelistUser {
  id?: string;
  email: string;
  uid?: string;
  displayName?: string;
  photoURL?: string;
  status: 'approved' | 'pending' | 'rejected';
  dailyLimit: number; // default: 20
  todayUsage: number;
  todayTokens?: number;
  totalUsage: number;
  quotaCycleDate: string; // "YYYY-MM-DD" Pacific Time
  requestedAt: number;
  approvedAt?: number | null;
  lastUsedAt?: number;
  totalTokensUsed?: number;
  notes?: string;
}

export interface DeveloperQuotaInfo {
  dailyLimit: number;
  todayUsage: number;
  todayTokens?: number;
  remaining: number;
  totalTokensUsed: number;
  quotaCycleDate: string;
  status: 'approved' | 'pending' | 'rejected' | 'not_requested';
  isAdmin?: boolean;
}

export interface ApiFeatureUsage {
  calls: number;
  tokens: number;
}

export interface ApiUsageStats {
  totalCalls: number;
  totalTokens: number;
  promptTokens: number;
  candidatesTokens: number;
  // Daily Quota Tracking (Automatically resets on Google API Daily Reset Time: 00:00 PT)
  dailyCalls: number;
  dailyTokens: number;
  dailyPromptTokens: number;
  dailyCandidatesTokens: number;
  quotaCycleDate: string; // The Pacific Time date string e.g. "2026-09-20"
  // Custom limits configured by user (null = unlimited)
  dailyCallsLimit: number | null; // e.g. 1500 calls/day
  dailyTokensLimit: number | null; // e.g. 1000000 tokens/day
  lastUsedAt?: number;
  breakdownByFeature?: Record<string, ApiFeatureUsage>;
  breakdownByModel?: Record<string, ApiFeatureUsage>;
  updatedAt?: number;
}

