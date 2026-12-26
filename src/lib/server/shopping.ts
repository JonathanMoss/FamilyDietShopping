import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import {
  aisleCategories,
  foodPortions,
  foods,
  members,
  recipeIngredients,
  recipes,
  scheduledMeals,
} from "@/db/schema";
import { formatShortDay } from "@/lib/dates";
import { aggregateShoppingItems, type ShoppingSourceInput } from "@/lib/domain/shopping";

export function buildAggregatedItemsFromSchedule(params: {
  startDate: string;
  endDate: string;
  memberIds: string[];
}) {
  const db = getDb();
  if (params.memberIds.length === 0) return [];

  const meals = db
    .select()
    .from(scheduledMeals)
    .where(
      and(
        inArray(scheduledMeals.memberId, params.memberIds),
        gte(scheduledMeals.date, params.startDate),
        lte(scheduledMeals.date, params.endDate)
      )
    )
    .all();

  if (meals.length === 0) return [];

  const memberMap = new Map(db.select().from(members).all().map((m) => [m.id, m.name]));
  const aisleMap = new Map(
    db
      .select()
      .from(aisleCategories)
      .orderBy(asc(aisleCategories.sortOrder))
      .all()
      .map((a) => [a.id, a])
  );
  const foodMap = new Map(db.select().from(foods).all().map((f) => [f.id, f]));
  const portionMap = new Map(db.select().from(foodPortions).all().map((p) => [p.id, p]));
  const recipeMap = new Map(db.select().from(recipes).all().map((r) => [r.id, r]));

  const allRecipeIngs = db.select().from(recipeIngredients).all();
  const ingsByRecipe = new Map<string, (typeof recipeIngredients.$inferSelect)[]>();
  for (const ing of allRecipeIngs) {
    const arr = ingsByRecipe.get(ing.recipeId) ?? [];
    arr.push(ing);
    ingsByRecipe.set(ing.recipeId, arr);
  }

  const inputs: ShoppingSourceInput[] = [];

  for (const meal of meals) {
    // Skip leftover entries and ad-hoc eating-out meals so they aren't added to the supermarket list
    if (meal.isLeftover || meal.isAdHoc) continue;

    const memberName = memberMap.get(meal.memberId) || "Member";
    const dayLabel = formatShortDay(meal.date);

    if (meal.recipeId && recipeMap.has(meal.recipeId)) {
      const recipe = recipeMap.get(meal.recipeId)!;
      const ings = ingsByRecipe.get(recipe.id) ?? [];
      const totalServingsToBuy = meal.portionMultiplier + (meal.extraCookServings ?? 0);
      const scale = totalServingsToBuy / Math.max(0.1, recipe.servings);

      for (const ing of ings) {
        const food = foodMap.get(ing.foodId);
        if (!food) continue;
        const customPortion = ing.foodPortionId ? portionMap.get(ing.foodPortionId) : null;
        const aisle = food.aisleCategoryId ? aisleMap.get(food.aisleCategoryId) : null;

        inputs.push({
          foodId: food.id,
          foodName: food.name,
          brand: food.brand,
          baseUnit: food.baseUnit === "ml" ? "ml" : "g",
          quantity: ing.quantity * scale,
          unit: ing.unit,
          defaultPortionLabel: food.defaultPortionLabel,
          defaultPortionAmount: food.defaultPortionAmount,
          customPortionAmount: customPortion?.amountInBaseUnit ?? null,
          aisleCategoryId: food.aisleCategoryId,
          aisleSortOrder: aisle?.sortOrder ?? 999,
          isPantryStaple: Boolean(food.isPantryStaple),
          estimatedPriceGbp: food.estimatedPriceGbp ?? null,
          packSizeBase: food.packSizeBase ?? null,
          sourceLabel: `${dayLabel} ${meal.slotLabel}: ${recipe.title} (${memberName} ×${totalServingsToBuy}${meal.extraCookServings ? " incl. batch" : ""})`,
        });
      }
    } else if (meal.foodId && foodMap.has(meal.foodId)) {
      const food = foodMap.get(meal.foodId)!;
      const customPortion = meal.foodPortionId ? portionMap.get(meal.foodPortionId) : null;
      const aisle = food.aisleCategoryId ? aisleMap.get(food.aisleCategoryId) : null;
      const amount = meal.portionAmount ?? food.defaultPortionAmount ?? 100;
      const unit = meal.portionUnit || (customPortion ? "portion" : food.baseUnit);

      inputs.push({
        foodId: food.id,
        foodName: food.name,
        brand: food.brand,
        baseUnit: food.baseUnit === "ml" ? "ml" : "g",
        quantity: amount,
        unit,
        defaultPortionLabel: food.defaultPortionLabel,
        defaultPortionAmount: food.defaultPortionAmount,
        customPortionAmount: customPortion?.amountInBaseUnit ?? null,
        aisleCategoryId: food.aisleCategoryId,
        aisleSortOrder: aisle?.sortOrder ?? 999,
        isPantryStaple: Boolean(food.isPantryStaple),
        estimatedPriceGbp: food.estimatedPriceGbp ?? null,
        packSizeBase: food.packSizeBase ?? null,
        sourceLabel: `${dayLabel} ${meal.slotLabel} (${memberName})`,
      });
    }
  }

  return aggregateShoppingItems(inputs);
}
