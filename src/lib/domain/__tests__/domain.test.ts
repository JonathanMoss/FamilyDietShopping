import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initializeDatabase } from "@/db/init";
import {
  calculateFoodKcal,
  calculateRecipeKcalPerServing,
  calculateTdee,
  calculateUkAlcoholUnits,
  deriveKcalPer100,
} from "../calories";
import { extractRecipeFromHtml, parseIngredientLine } from "@/lib/recipe-importer";
import {
  checkDietaryConflicts,
  formatCountdown,
  getFastingWindowStatus,
  isTimeInsideWindow,
} from "../schedule";
import { aggregateShoppingItems } from "../shopping";
import {
  extractUkStoreAndKeywords,
  formatBrandName,
  sanitizeLuceneQuery,
  suggestAisleFromCategories,
  suggestPortionsForProduct,
} from "@/lib/nutrition-api";

describe("Calorie & TDEE Engine", () => {
  it("calculates Mifflin-St Jeor BMR, TDEE, and deficit target", () => {
    const res = calculateTdee({
      sex: "MALE",
      birthYear: 1990,
      heightCm: 180,
      weightKg: 80,
      activityLevel: "MODERATE",
      goalType: "LOSE",
      goalDeltaKcal: -400,
      currentYear: 2026,
    });
    // age=36 -> BMR = 800 + 1125 - 180 + 5 = 1750; TDEE = 1750 * 1.55 = 2713; target = 2313
    expect(res.age).toBe(36);
    expect(res.bmr).toBe(1750);
    expect(res.tdee).toBe(2713);
    expect(res.recommendedTarget).toBe(2313);
    expect(res.belowSafeFloor).toBe(false);
  });

  it("derives kcal per 100g from per-serving custom branded food input", () => {
    // e.g. Fage Greek Yogurt pot: 81 kcal per 150g pot -> 54 kcal / 100g
    const per100 = deriveKcalPer100({
      mode: "perServing",
      kcalValue: 81,
      servingAmountInBaseUnit: 150,
    });
    expect(per100).toBe(54);

    // 2 pots of 150g = 300g = 162 kcal
    const twoPots = calculateFoodKcal({
      kcalPer100: per100,
      quantity: 2,
      unit: "portion",
      customPortionAmount: 150,
    });
    expect(twoPots).toBe(162);
  });

  it("computes recipe calories per serving across metric & named portions", () => {
    const { totalKcal, kcalPerServing } = calculateRecipeKcalPerServing(
      [
        { kcalPer100: 120, quantity: 0.4, unit: "kg" }, // 400g chicken -> 480 kcal
        { kcalPer100: 350, quantity: 2, unit: "portion", customPortionAmount: 75 }, // 150g rice -> 525 kcal
        { kcalPer100: 824, quantity: 1, unit: "tbsp" }, // 15ml oil -> 123.6 kcal
      ],
      2
    );
    expect(totalKcal).toBe(1129);
    expect(kcalPerServing).toBe(564);
  });
});

describe("Eating Schedule & Fasting Window Engine", () => {
  it("tracks 16:8 eating and fasting windows accurately", () => {
    const eatingNow = new Date(2026, 5, 1, 15, 30, 0);
    const statusEating = getFastingWindowStatus({
      fastingEnabled: true,
      eatingWindowStart: "12:00",
      eatingWindowEnd: "20:00",
      now: eatingNow,
    });
    expect(statusEating.state).toBe("EATING");
    expect(statusEating.secondsRemaining).toBe(4.5 * 3600);
    expect(formatCountdown(statusEating.secondsRemaining)).toBe("4h 30m 00s");

    const fastingNow = new Date(2026, 5, 1, 9, 0, 0);
    const statusFasting = getFastingWindowStatus({
      fastingEnabled: true,
      eatingWindowStart: "12:00",
      eatingWindowEnd: "20:00",
      now: fastingNow,
    });
    expect(statusFasting.state).toBe("FASTING");
    expect(statusFasting.secondsRemaining).toBe(3 * 3600);
  });

  it("supports overnight eating windows and meal time validation", () => {
    expect(isTimeInsideWindow("22:30", "20:00", "04:00", true)).toBe(true);
    expect(isTimeInsideWindow("02:15", "20:00", "04:00", true)).toBe(true);
    expect(isTimeInsideWindow("12:00", "20:00", "04:00", true)).toBe(false);
    expect(isTimeInsideWindow("12:00", "20:00", "04:00", false)).toBe(true);
  });

  it("detects allergy and dislike conflicts", () => {
    const conflicts = checkDietaryConflicts({
      memberAllergies: ["peanuts", "dairy"],
      memberDislikes: ["broccoli"],
      ingredientNames: ["Chicken Breast", "Broccoli", "Greek Yogurt"],
      allergenTags: ["dairy"],
    });
    expect(conflicts.allergyMatches).toEqual(["dairy"]);
    expect(conflicts.dislikeMatches).toEqual(["broccoli"]);
  });
});

describe("Metric Shopping List Aggregation", () => {
  it("merges metric units, preserves brands, adds pack hints, and sorts by aisle", () => {
    const items = aggregateShoppingItems([
      {
        foodId: "food-chicken",
        foodName: "Chicken Breast",
        brand: null,
        baseUnit: "g",
        quantity: 450,
        unit: "g",
        aisleCategoryId: "aisle-meat",
        aisleSortOrder: 2,
        sourceLabel: "Mon Dinner (Shared ×2)",
      },
      {
        foodId: "food-chicken",
        foodName: "Chicken Breast",
        brand: null,
        baseUnit: "g",
        quantity: 0.75,
        unit: "kg",
        aisleCategoryId: "aisle-meat",
        aisleSortOrder: 2,
        sourceLabel: "Thu Lunch (Alex ×1)",
      },
      {
        foodId: "food-yogurt",
        foodName: "Greek Yogurt 0%",
        brand: "Fage",
        baseUnit: "g",
        quantity: 3,
        unit: "portion",
        defaultPortionLabel: "1 pot",
        defaultPortionAmount: 150,
        customPortionAmount: 150,
        aisleCategoryId: "aisle-dairy",
        aisleSortOrder: 3,
        sourceLabel: "Tue Breakfast (Alex)",
      },
      {
        foodId: "food-broccoli",
        foodName: "Broccoli",
        brand: null,
        baseUnit: "g",
        quantity: 300,
        unit: "g",
        aisleCategoryId: "aisle-produce",
        aisleSortOrder: 1,
        sourceLabel: "Mon Dinner",
      },
    ]);

    expect(items.map((i) => i.displayName)).toEqual([
      "Broccoli",
      "Chicken Breast",
      "Greek Yogurt 0%",
    ]);
    expect(items[1].displayQuantity).toBe("1.2 kg");
    expect(items[1].sourceBreakdown).toHaveLength(2);
    expect(items[2].brand).toBe("Fage");
    expect(items[2].displayQuantity).toBe("450 g (~3 × 1 pot)");
  });
});

describe("SQLite Initialization & Seeding", () => {
  it("initializes schema and seeds aisles and starter foods idempotently", () => {
    const sqlite = new Database(":memory:");
    initializeDatabase(sqlite);
    initializeDatabase(sqlite); // idempotent second call

    const aisleCount = (
      sqlite.prepare("SELECT COUNT(*) as c FROM aisle_categories").get() as { c: number }
    ).c;
    const foodCount = (
      sqlite.prepare("SELECT COUNT(*) as c FROM foods").get() as { c: number }
    ).c;
    const portionCount = (
      sqlite.prepare("SELECT COUNT(*) as c FROM food_portions").get() as { c: number }
    ).c;

    const schedCols = (
      sqlite.pragma("table_info(scheduled_meals)") as Array<{ name: string }>
    ).map((c) => c.name);
    expect(schedCols).toContain("is_counter_tally");
    expect(schedCols).toContain("is_ad_hoc");
    expect(schedCols).toContain("is_leftover");
    expect(schedCols).toContain("extra_cook_servings");

    expect(aisleCount).toBe(10);
    expect(foodCount).toBeGreaterThanOrEqual(30);
    expect(portionCount).toBeGreaterThanOrEqual(30);
    sqlite.close();
  });
});

describe("UK Nutrition Lookup Helpers", () => {
  it("formats Open Food Facts slugified brand names cleanly", () => {
    expect(formatBrandName(["xx:kellogg-s"])).toBe("Kellogg's");
    expect(formatBrandName(["xx:sainsbury-s"])).toBe("Sainsbury's");
    expect(formatBrandName("RICHMOND")).toBe("Richmond");
    expect(formatBrandName(["xx:Richmond"])).toBe("Richmond");
  });

  it("sanitizes Lucene query syntax and suggests UK supermarket aisles", () => {
    expect(sanitizeLuceneQuery('Special K (flakes): "cerial"')).toBe("Special K flakes cerial");
    expect(suggestAisleFromCategories(["en:breakfast-cereals", "en:cereal-flakes"])).toBe(
      "aisle-pantry"
    );
    expect(suggestAisleFromCategories(["en:pork-sausages"])).toBe("aisle-meat");
    expect(suggestAisleFromCategories(["en:yogurts"])).toBe("aisle-dairy");
  });

  it("suggests UK everyday portions (bowl, slice, single sausage, serving)", () => {
    const cereal = suggestPortionsForProduct({
      name: "Special K The Original",
      categories: ["en:breakfast-cereals"],
      baseUnit: "g",
      defaultPortionLabel: "30g",
      defaultPortionAmount: 30,
    });
    expect(cereal.map((p) => p.label)).toEqual(["30g", "1 average bowl", "1 large bowl"]);

    const sausages = suggestPortionsForProduct({
      name: "Richmond Sausages",
      categories: ["en:sausages"],
      baseUnit: "g",
      defaultPortionLabel: "2 sausages (103 g)",
      defaultPortionAmount: 103,
    });
    expect(sausages[0]).toMatchObject({ label: "2 sausages (103 g)", amountInBaseUnit: 103 });
    expect(sausages[1]).toMatchObject({ label: "1 sausage", amountInBaseUnit: 51.5 });

    const bread = suggestPortionsForProduct({
      name: "Warburtons Wholemeal Loaf",
      categories: ["en:plant-based-foods-and-beverages", "en:breads"],
      baseUnit: "g",
    });
    expect(bread.map((p) => p.label)).toEqual(["1 medium slice", "1 thick slice", "2 slices"]);

    const crumpets = suggestPortionsForProduct({
      name: "Warburtons Buttermilk Crumpets",
      categories: ["en:plant-based-foods-and-beverages", "en:breads", "en:crumpets"],
      baseUnit: "g",
    });
    expect(crumpets.map((p) => p.label)).toEqual(["1 crumpet", "2 crumpets"]);
  });

  it("extracts UK supermarket names from free-text or 2-key lookup queries", () => {
    expect(extractUkStoreAndKeywords({ query: "Aldi Sausage Rolls" })).toEqual({
      brand: "aldi",
      keywords: ["Sausage", "Rolls"],
    });
    expect(
      extractUkStoreAndKeywords({
        keywords: ["sausage rolls"],
        brandOrStore: "Tesco",
      })
    ).toEqual({
      brand: "tesco",
      keywords: ["sausage", "rolls"],
    });
  });
});

describe("UK Alcohol Units, Estimated Cost & Recipe URL Importer", () => {
  it("calculates official UK alcohol units accurately", () => {
    // Double JD (50ml @ 40% ABV) = 2.0 units
    expect(
      calculateUkAlcoholUnits({ abvPercent: 40, quantity: 50, unit: "ml" })
    ).toBe(2);
    // Medium red wine (175ml @ 13% ABV) = 2.28 units
    expect(
      calculateUkAlcoholUnits({ abvPercent: 13, quantity: 175, unit: "ml" })
    ).toBe(2.28);
    // Pint of 4.5% lager (568ml) = 2.56 units
    expect(
      calculateUkAlcoholUnits({ abvPercent: 4.5, quantity: 568, unit: "ml" })
    ).toBe(2.56);
  });

  it("estimates pack-rounded GBP cost and preserves pantry staple flags", () => {
    const items = aggregateShoppingItems([
      {
        foodId: "food-chicken",
        foodName: "Chicken Breast",
        baseUnit: "g",
        quantity: 650,
        unit: "g",
        aisleSortOrder: 2,
        isPantryStaple: false,
        estimatedPriceGbp: 4.5,
        packSizeBase: 500,
        sourceLabel: "Mon Dinner",
      },
      {
        foodId: "food-oil",
        foodName: "Olive Oil",
        baseUnit: "ml",
        quantity: 30,
        unit: "ml",
        aisleSortOrder: 7,
        isPantryStaple: true,
        estimatedPriceGbp: 5.0,
        packSizeBase: 500,
        sourceLabel: "Mon Dinner",
      },
    ]);
    // 650g needs 2 × 500g packs = £9.00
    expect(items[0].estimatedCostGbp).toBe(9);
    expect(items[0].isPantryStaple).toBe(false);
    expect(items[1].isPantryStaple).toBe(true);
    expect(items[1].estimatedCostGbp).toBe(5);
  });

  it("parses schema.org/Recipe JSON-LD and metric ingredient lines", () => {
    const html = `<html><head><script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Recipe",
      name: "Quick Chicken Pasta",
      recipeYield: "4 servings",
      prepTime: "PT15M",
      cookTime: "PT25M",
      recipeIngredient: ["400g chicken breast", "1 1/2 tbsp olive oil", "2 tins chopped tomatoes"],
      recipeInstructions: [{ text: "Cook chicken" }, { text: "Simmer sauce" }],
    })}</script></head></html>`;

    const imported = extractRecipeFromHtml(html);
    expect(imported?.title).toBe("Quick Chicken Pasta");
    expect(imported?.servings).toBe(4);
    expect(imported?.prepMinutes).toBe(15);
    expect(imported?.cookMinutes).toBe(25);
    expect(imported?.ingredients[0]).toMatchObject({ quantity: 400, unit: "g" });
    expect(parseIngredientLine("1 1/2 tbsp olive oil")).toMatchObject({
      quantity: 1.5,
      unit: "tbsp",
    });
  });
});
