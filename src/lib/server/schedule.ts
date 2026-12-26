import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import {
  foodPortions,
  foods,
  members,
  scheduledMeals,
  sharedMeals,
} from "@/db/schema";
import { serializeMember, type AuthMember } from "@/lib/auth";
import { calculateFoodKcal, calculateUkAlcoholUnits } from "@/lib/domain/calories";
import { checkDietaryConflicts, isTimeInsideWindow } from "@/lib/domain/schedule";
import { listHydratedRecipes, type HydratedRecipe } from "@/lib/server/recipes";

export interface HydratedScheduledMeal {
  id: string;
  memberId: string;
  date: string;
  mealTime: string;
  slotLabel: string;
  sharedMealId: string | null;
  sharedParticipants: { memberId: string; memberName: string; portionMultiplier: number }[];
  recipeId: string | null;
  foodId: string | null;
  foodPortionId: string | null;
  portionAmount: number | null;
  portionUnit: string | null;
  portionLabel: string | null;
  portionMultiplier: number;
  title: string;
  brand: string | null;
  kcal: number;
  alcoholUnits: number;
  isCompleted: boolean;
  isLeftover: boolean;
  extraCookServings: number;
  isCounterTally: boolean;
  isAdHoc: boolean;
  customKcal: number | null;
  notes: string | null;
  outsideEatingWindow: boolean;
  allergyMatches: string[];
  dislikeMatches: string[];
}

export function getMemberSchedule(params: {
  memberId: string;
  startDate: string;
  endDate: string;
}): { member: AuthMember | null; meals: HydratedScheduledMeal[] } {
  const db = getDb();
  const memberRow = db.select().from(members).where(eq(members.id, params.memberId)).get();
  if (!memberRow) return { member: null, meals: [] };
  const member = serializeMember(memberRow);

  const rows = db
    .select()
    .from(scheduledMeals)
    .where(
      and(
        eq(scheduledMeals.memberId, params.memberId),
        gte(scheduledMeals.date, params.startDate),
        lte(scheduledMeals.date, params.endDate)
      )
    )
    .orderBy(asc(scheduledMeals.date), asc(scheduledMeals.mealTime))
    .all();

  if (rows.length === 0) return { member, meals: [] };

  const recipesMap = new Map<string, HydratedRecipe>();
  for (const r of listHydratedRecipes()) {
    recipesMap.set(r.id, r);
  }

  const allFoods = db.select().from(foods).all();
  const foodsMap = new Map(allFoods.map((f) => [f.id, f]));

  const allPortions = db.select().from(foodPortions).all();
  const portionsMap = new Map(allPortions.map((p) => [p.id, p]));

  const sharedIds = Array.from(
    new Set(rows.map((r) => r.sharedMealId).filter((x): x is string => Boolean(x)))
  );
  const participantsByShared = new Map<
    string,
    { memberId: string; memberName: string; portionMultiplier: number }[]
  >();

  if (sharedIds.length > 0) {
    const sharedRows = db
      .select({
        sharedMealId: scheduledMeals.sharedMealId,
        memberId: scheduledMeals.memberId,
        portionMultiplier: scheduledMeals.portionMultiplier,
        memberName: members.name,
      })
      .from(scheduledMeals)
      .innerJoin(members, eq(scheduledMeals.memberId, members.id))
      .where(inArray(scheduledMeals.sharedMealId, sharedIds))
      .all();

    for (const sr of sharedRows) {
      if (!sr.sharedMealId) continue;
      const arr = participantsByShared.get(sr.sharedMealId) ?? [];
      arr.push({
        memberId: sr.memberId,
        memberName: sr.memberName,
        portionMultiplier: sr.portionMultiplier,
      });
      participantsByShared.set(sr.sharedMealId, arr);
    }
  }

  const sharedMetaMap = new Map<string, typeof sharedMeals.$inferSelect>();
  if (sharedIds.length > 0) {
    const sRows = db.select().from(sharedMeals).where(inArray(sharedMeals.id, sharedIds)).all();
    for (const s of sRows) sharedMetaMap.set(s.id, s);
  }

  const hydrated: HydratedScheduledMeal[] = rows.map((row) => {
    let title = row.customTitle || "Meal";
    let brand: string | null = null;
    let kcal = Math.round(row.customKcal ?? 0);
    let alcoholUnits = 0;
    let portionLabel: string | null = null;
    let ingredientNames: string[] = [];
    let allergenTags: string[] = [];

    if (row.recipeId && recipesMap.has(row.recipeId)) {
      const recipe = recipesMap.get(row.recipeId)!;
      title =
        (row.sharedMealId ? sharedMetaMap.get(row.sharedMealId)?.title : null) ||
        row.customTitle ||
        recipe.title;
      kcal = Math.round(recipe.kcalPerServing * row.portionMultiplier);
      const scale = row.portionMultiplier / Math.max(0.1, recipe.servings);
      alcoholUnits =
        Math.round(
          recipe.ingredients.reduce(
            (sum, ing) =>
              sum +
              calculateUkAlcoholUnits({
                abvPercent: ing.abvPercent,
                quantity: ing.quantity * scale,
                unit: ing.unit,
                defaultPortionAmount: ing.defaultPortionAmount,
                customPortionAmount: ing.portionAmountInBaseUnit,
              }),
            0
          ) * 100
        ) / 100;
      ingredientNames = recipe.ingredients.map((i) => i.foodName);
      allergenTags = recipe.ingredients.flatMap((i) => i.allergenTags);
    } else if (row.foodId && foodsMap.has(row.foodId)) {
      const food = foodsMap.get(row.foodId)!;
      const customPortion = row.foodPortionId ? portionsMap.get(row.foodPortionId) : null;
      title = row.customTitle || food.name;
      brand = food.brand;
      const amount = row.portionAmount ?? food.defaultPortionAmount ?? 100;
      const unit = row.portionUnit ?? (customPortion ? "portion" : food.baseUnit);
      portionLabel = customPortion
        ? `${amount} × ${customPortion.label} (${Math.round(amount * customPortion.amountInBaseUnit)} ${food.baseUnit})`
        : unit === "portion" && food.defaultPortionLabel
          ? `${amount} × ${food.defaultPortionLabel}`
          : `${amount} ${unit}`;
      kcal = calculateFoodKcal({
        kcalPer100: food.kcalPer100,
        quantity: amount,
        unit,
        defaultPortionAmount: food.defaultPortionAmount,
        customPortionAmount: customPortion?.amountInBaseUnit ?? null,
      });
      alcoholUnits = calculateUkAlcoholUnits({
        abvPercent: food.abvPercent,
        quantity: amount,
        unit,
        defaultPortionAmount: food.defaultPortionAmount,
        customPortionAmount: customPortion?.amountInBaseUnit ?? null,
      });
      ingredientNames = [food.name];
      try {
        const parsed = JSON.parse(food.allergenTagsJson);
        if (Array.isArray(parsed)) allergenTags = parsed;
      } catch {
        allergenTags = [];
      }
    }

    const conflicts = checkDietaryConflicts({
      memberAllergies: member.allergies,
      memberDislikes: member.dislikes,
      ingredientNames,
      allergenTags,
    });

    const outsideEatingWindow = !isTimeInsideWindow(
      row.mealTime,
      member.eatingWindowStart,
      member.eatingWindowEnd,
      member.fastingEnabled
    );

    return {
      id: row.id,
      memberId: row.memberId,
      date: row.date,
      mealTime: row.mealTime,
      slotLabel: row.slotLabel,
      sharedMealId: row.sharedMealId,
      sharedParticipants: row.sharedMealId
        ? participantsByShared.get(row.sharedMealId) ?? []
        : [],
      recipeId: row.recipeId,
      foodId: row.foodId,
      foodPortionId: row.foodPortionId,
      portionAmount: row.portionAmount,
      portionUnit: row.portionUnit,
      portionLabel,
      portionMultiplier: row.portionMultiplier,
      title,
      brand,
      kcal,
      alcoholUnits,
      isCompleted: Boolean(row.isCompleted),
      isLeftover: Boolean(row.isLeftover),
      extraCookServings: row.extraCookServings ?? 0,
      isCounterTally: Boolean(row.isCounterTally),
      isAdHoc: Boolean(row.isAdHoc),
      customKcal: row.customKcal ?? null,
      notes: row.notes,
      outsideEatingWindow,
      allergyMatches: conflicts.allergyMatches,
      dislikeMatches: conflicts.dislikeMatches,
    };
  });

  return { member, meals: hydrated };
}
