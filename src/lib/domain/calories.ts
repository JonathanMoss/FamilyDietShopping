export type Sex = "MALE" | "FEMALE" | "OTHER";
export type ActivityLevel = "SEDENTARY" | "LIGHT" | "MODERATE" | "ACTIVE" | "VERY_ACTIVE";
export type GoalType = "LOSE" | "MAINTAIN" | "GAIN";
export type MeasurementUnit = "g" | "kg" | "ml" | "L" | "tsp" | "tbsp" | "piece" | "portion";

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  VERY_ACTIVE: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  SEDENTARY: "Sedentary (desk job, little exercise)",
  LIGHT: "Lightly active (1-3 days/week)",
  MODERATE: "Moderately active (3-5 days/week)",
  ACTIVE: "Very active (6-7 days/week)",
  VERY_ACTIVE: "Extra active (physical job / 2x training)",
};

export interface TdeeInput {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
  goalDeltaKcal?: number;
  currentYear?: number;
}

export interface TdeeResult {
  age: number;
  bmr: number;
  tdee: number;
  recommendedTarget: number;
  belowSafeFloor: boolean;
}

export function calculateBmr(
  sex: Sex,
  birthYear: number,
  heightCm: number,
  weightKg: number,
  currentYear = new Date().getFullYear()
): { age: number; bmr: number } {
  const age = Math.max(1, Math.min(120, currentYear - birthYear));
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const sexOffset = sex === "MALE" ? 5 : sex === "FEMALE" ? -161 : -78;
  return {
    age,
    bmr: Math.max(400, Math.round(base + sexOffset)),
  };
}

export function calculateTdee(input: TdeeInput): TdeeResult {
  const { age, bmr } = calculateBmr(
    input.sex,
    input.birthYear,
    input.heightCm,
    input.weightKg,
    input.currentYear
  );
  const multiplier = ACTIVITY_MULTIPLIERS[input.activityLevel] ?? 1.55;
  const tdee = Math.round(bmr * multiplier);

  let delta = input.goalDeltaKcal ?? 0;
  if (input.goalDeltaKcal === undefined) {
    delta = input.goalType === "LOSE" ? -400 : input.goalType === "GAIN" ? 300 : 0;
  }
  const signedDelta =
    input.goalType === "MAINTAIN"
      ? 0
      : input.goalType === "LOSE"
        ? -Math.abs(delta)
        : Math.abs(delta);

  const recommendedTarget = Math.max(800, Math.round(tdee + signedDelta));
  const safeFloor = input.sex === "MALE" ? 1500 : 1200;

  return {
    age,
    bmr,
    tdee,
    recommendedTarget,
    belowSafeFloor: age >= 18 && recommendedTarget < safeFloor,
  };
}

/**
 * Converts user calorie input (either per 100g/100ml or per serving/portion)
 * into canonical kcal_per_100.
 */
export function deriveKcalPer100(params: {
  mode: "per100" | "perServing";
  kcalValue: number;
  servingAmountInBaseUnit?: number | null;
}): number {
  const safeKcal = Math.max(0, Number.isFinite(params.kcalValue) ? params.kcalValue : 0);
  if (params.mode === "per100") {
    return Math.round(safeKcal * 100) / 100;
  }
  const amount = params.servingAmountInBaseUnit ?? 0;
  if (amount <= 0) {
    return Math.round(safeKcal * 100) / 100;
  }
  return Math.round(((safeKcal / amount) * 100) * 100) / 100;
}

/**
 * Converts a food quantity & unit to base amount (grams or milliliters) for calorie math.
 */
export function convertQuantityToBaseAmount(params: {
  quantity: number;
  unit: MeasurementUnit | string;
  defaultPortionAmount?: number | null;
  customPortionAmount?: number | null;
}): number {
  const q = Math.max(0, Number.isFinite(params.quantity) ? params.quantity : 0);
  switch (params.unit) {
    case "g":
    case "ml":
      return q;
    case "kg":
    case "L":
      return q * 1000;
    case "tsp":
      return q * 5;
    case "tbsp":
      return q * 15;
    case "portion":
    case "piece": {
      const unitWeight = params.customPortionAmount ?? params.defaultPortionAmount ?? 100;
      return q * Math.max(0, unitWeight);
    }
    default:
      return q;
  }
}

export function calculateFoodKcal(params: {
  kcalPer100: number;
  quantity: number;
  unit: MeasurementUnit | string;
  defaultPortionAmount?: number | null;
  customPortionAmount?: number | null;
}): number {
  const baseAmount = convertQuantityToBaseAmount({
    quantity: params.quantity,
    unit: params.unit,
    defaultPortionAmount: params.defaultPortionAmount,
    customPortionAmount: params.customPortionAmount,
  });
  return Math.round((baseAmount * Math.max(0, params.kcalPer100)) / 100);
}

export interface RecipeIngredientKcalInput {
  kcalPer100: number;
  quantity: number;
  unit: string;
  defaultPortionAmount?: number | null;
  customPortionAmount?: number | null;
}

export function calculateRecipeKcalPerServing(
  ingredients: RecipeIngredientKcalInput[],
  servings: number
): { totalKcal: number; kcalPerServing: number } {
  const safeServings = Math.max(0.1, Number.isFinite(servings) ? servings : 1);
  let totalExact = 0;
  for (const ing of ingredients) {
    const baseAmount = convertQuantityToBaseAmount({
      quantity: ing.quantity,
      unit: ing.unit,
      defaultPortionAmount: ing.defaultPortionAmount,
      customPortionAmount: ing.customPortionAmount,
    });
    totalExact += (baseAmount * Math.max(0, ing.kcalPer100)) / 100;
  }
  return {
    totalKcal: Math.round(totalExact),
    kcalPerServing: Math.round(totalExact / safeServings),
  };
}

/**
 * Official UK Alcohol Units formula: (volume_ml * abv_percent) / 1000
 */
export function calculateUkAlcoholUnits(params: {
  abvPercent?: number | null;
  quantity: number;
  unit: MeasurementUnit | string;
  defaultPortionAmount?: number | null;
  customPortionAmount?: number | null;
}): number {
  const abv = params.abvPercent ?? 0;
  if (!Number.isFinite(abv) || abv <= 0) return 0;
  const volumeMl = convertQuantityToBaseAmount({
    quantity: params.quantity,
    unit: params.unit,
    defaultPortionAmount: params.defaultPortionAmount,
    customPortionAmount: params.customPortionAmount,
  });
  return Math.round(((volumeMl * abv) / 1000) * 100) / 100;
}
