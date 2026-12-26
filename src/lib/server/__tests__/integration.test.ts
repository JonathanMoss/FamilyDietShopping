import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  dailyHydration,
  foodPortions,
  foods,
  members,
  recipeIngredients,
  recipes,
  scheduledMeals,
  weightLogs,
} from "@/db/schema";
import { canEditMember, hashPassword, verifyPassword, type AuthMember } from "@/lib/auth";
import { recalculateRecipeKcal } from "@/lib/server/recipes";
import { getMemberSchedule } from "@/lib/server/schedule";
import { buildAggregatedItemsFromSchedule } from "@/lib/server/shopping";
import { getDb, getSqlite } from "@/db";

let tmpDbPath = "";

describe("Isolated SQLite Integration Tests (Auth, Tally, Eating Out, Batch Leftovers, Weight & Hydration)", () => {
  const adminId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const childId = crypto.randomUUID();
  const comboId = crypto.randomUUID();
  const dinnerRecipeId = crypto.randomUUID();

  beforeAll(() => {
    tmpDbPath = path.join(os.tmpdir(), `family-diet-int-${Date.now()}.db`);
    process.env.DATABASE_PATH = tmpDbPath;
    // Reset cached singleton so getDb() binds cleanly to our isolated test DB
    const g = globalThis as unknown as {
      __familyDietSqlite?: unknown;
      __familyDietDb?: unknown;
    };
    g.__familyDietSqlite = undefined;
    g.__familyDietDb = undefined;

    const db = getDb();
    const now = Date.now();

    db.insert(members)
      .values([
        {
          id: adminId,
          name: "Alex",
          role: "ADMIN",
          username: "alex",
          passwordHash: hashPassword("supersecret123"),
          dailyKcalTarget: 2000,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: memberId,
          name: "Jordan",
          role: "MEMBER",
          username: "jordan",
          passwordHash: hashPassword("memberpass123"),
          dailyKcalTarget: 1800,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: childId,
          name: "Sam",
          role: "MANAGED",
          username: null,
          passwordHash: null,
          dailyKcalTarget: 1400,
          allergiesJson: JSON.stringify(["peanuts"]),
          createdAt: now,
          updatedAt: now,
        },
      ])
      .run();

    // Build a Go-To Alcoholic Drink: Double JD (50ml @ 40% ABV) + Pepsi Max (250ml)
    db.insert(recipes)
      .values({
        id: comboId,
        kind: "ALCOHOL",
        title: "Double JD & Pepsi Max",
        servings: 1,
        prepMinutes: 1,
        cookMinutes: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(recipeIngredients)
      .values([
        {
          id: crypto.randomUUID(),
          recipeId: comboId,
          foodId: "food-jack-daniels",
          quantity: 1,
          unit: "portion",
          foodPortionId: "fp-jd-2", // Double 50ml
          sortOrder: 0,
        },
        {
          id: crypto.randomUUID(),
          recipeId: comboId,
          foodId: "food-pepsi-max",
          quantity: 1,
          unit: "portion",
          foodPortionId: "fp-pmax-1", // 250ml glass
          sortOrder: 1,
        },
      ])
      .run();
    recalculateRecipeKcal(comboId);

    // Build a Dinner Recipe: 400g Chicken Breast + 1 tbsp Olive Oil (pantry staple), 2 servings
    // Also set an estimated price on Chicken Breast (£4.50 per 500g pack)
    db.update(foods)
      .set({ estimatedPriceGbp: 4.5, packSizeBase: 500 })
      .where(eq(foods.id, "food-chicken-breast"))
      .run();

    db.insert(recipes)
      .values({
        id: dinnerRecipeId,
        kind: "MEAL",
        title: "Roast Chicken",
        servings: 2,
        prepMinutes: 10,
        cookMinutes: 30,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(recipeIngredients)
      .values([
        {
          id: crypto.randomUUID(),
          recipeId: dinnerRecipeId,
          foodId: "food-chicken-breast",
          quantity: 400,
          unit: "g",
          sortOrder: 0,
        },
        {
          id: crypto.randomUUID(),
          recipeId: dinnerRecipeId,
          foodId: "food-olive-oil",
          quantity: 1,
          unit: "tbsp",
          sortOrder: 1,
        },
      ])
      .run();
    recalculateRecipeKcal(dinnerRecipeId);
  });

  afterAll(() => {
    try {
      getSqlite().close();
    } catch {
      // ignore
    }
    for (const suffix of ["", "-wal", "-shm"]) {
      const f = `${tmpDbPath}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  });

  it("enforces scrypt password verification and Admin/Member RBAC boundaries", () => {
    const db = getDb();
    const alexRow = db.select().from(members).where(eq(members.id, adminId)).get()!;
    expect(verifyPassword("supersecret123", alexRow.passwordHash)).toBe(true);
    expect(verifyPassword("wrong-pass", alexRow.passwordHash)).toBe(false);

    const adminActor = { id: adminId, role: "ADMIN" } as AuthMember;
    const regularActor = { id: memberId, role: "MEMBER" } as AuthMember;

    // Admin can edit self, other members, and managed child profiles
    expect(canEditMember(adminActor, adminId)).toBe(true);
    expect(canEditMember(adminActor, memberId)).toBe(true);
    expect(canEditMember(adminActor, childId)).toBe(true);

    // Regular member can ONLY edit self
    expect(canEditMember(regularActor, memberId)).toBe(true);
    expect(canEditMember(regularActor, adminId)).toBe(false);
    expect(canEditMember(regularActor, childId)).toBe(false);
  });

  it("computes UK alcohol units and shopping quantities for +1 Beverage & Snack Bank tallies", () => {
    const db = getDb();
    const date = "2026-12-27";

    // Simulate tapping +1 twice on Double JD & Pepsi Max (2 × 50ml @ 40% ABV = 4.0 UK units)
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: adminId,
        date,
        mealTime: "20:30",
        slotLabel: "Drink",
        recipeId: comboId,
        portionMultiplier: 2,
        isCompleted: 1,
        isCounterTally: 1,
        isAdHoc: 0,
        createdAt: Date.now(),
      })
      .run();

    const { meals } = getMemberSchedule({ memberId: adminId, startDate: date, endDate: date });
    expect(meals).toHaveLength(1);
    expect(meals[0].isCounterTally).toBe(true);
    expect(meals[0].alcoholUnits).toBe(4);
    expect(meals[0].kcal).toBe(224); // 2 × (111 + 1)

    const shop = buildAggregatedItemsFromSchedule({
      startDate: date,
      endDate: date,
      memberIds: [adminId],
    });
    const jdItem = shop.find((i) => i.foodId === "food-jack-daniels");
    const pepsiItem = shop.find((i) => i.foodId === "food-pepsi-max");
    expect(jdItem?.quantity).toBe(100); // 2 × 50ml
    expect(pepsiItem?.quantity).toBe(500); // 2 × 250ml
  });

  it("handles Batch Cooking + Leftovers without double-counting shopping, and skips Eating Out meals", () => {
    const db = getDb();
    const day1 = "2026-12-28";
    const day2 = "2026-12-29";
    const now = Date.now();

    // Day 1 Dinner: 1× serving eaten tonight + 1× extra batch-cooked for Day 2 lunch
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: adminId,
        date: day1,
        mealTime: "18:30",
        slotLabel: "Dinner",
        recipeId: dinnerRecipeId,
        portionMultiplier: 1,
        extraCookServings: 1,
        isLeftover: 0,
        isAdHoc: 0,
        createdAt: now,
      })
      .run();

    // Day 2 Lunch: 1× leftover (counts toward Day 2 calories, skipped on Shopping List)
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: adminId,
        date: day2,
        mealTime: "13:00",
        slotLabel: "Lunch (Leftovers)",
        recipeId: dinnerRecipeId,
        portionMultiplier: 1,
        extraCookServings: 0,
        isLeftover: 1,
        isAdHoc: 0,
        createdAt: now,
      })
      .run();

    // Day 2 Dinner: Ad-hoc Eating Out (Chinese Takeaway, 950 kcal — counts calories, skipped on Shopping List)
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: adminId,
        date: day2,
        mealTime: "19:30",
        slotLabel: "Dinner (Eating Out)",
        customTitle: "Chinese Takeaway",
        customKcal: 950,
        isAdHoc: 1,
        isCompleted: 1,
        createdAt: now,
      })
      .run();

    // Verify calories on Day 2 include BOTH Leftovers + Chinese Takeaway
    const day2Schedule = getMemberSchedule({
      memberId: adminId,
      startDate: day2,
      endDate: day2,
    });
    expect(day2Schedule.meals).toHaveLength(2);
    const leftoverMeal = day2Schedule.meals.find((m) => m.isLeftover)!;
    const adHocMeal = day2Schedule.meals.find((m) => m.isAdHoc)!;
    expect(leftoverMeal.kcal).toBeGreaterThan(250);
    expect(adHocMeal.kcal).toBe(950);

    // Verify Shopping List across Day 1–Day 2 buys EXACTLY 2 servings (400g chicken, NOT 600g!)
    // and flags Olive Oil as a Cupboard/Pantry Staple while estimating Chicken pack cost (£4.50)
    const shop = buildAggregatedItemsFromSchedule({
      startDate: day1,
      endDate: day2,
      memberIds: [adminId],
    });
    const chicken = shop.find((i) => i.foodId === "food-chicken-breast");
    const oil = shop.find((i) => i.foodId === "food-olive-oil");
    expect(chicken?.quantity).toBe(400);
    expect(chicken?.isPantryStaple).toBe(false);
    expect(chicken?.estimatedCostGbp).toBe(4.5);
    expect(oil?.isPantryStaple).toBe(true);
    expect(shop.some((i) => i.displayName.includes("Chinese"))).toBe(false);
  });

  it("persists weight check-ins, custom food portions, and daily water hydration", () => {
    const db = getDb();
    const now = Date.now();

    db.insert(weightLogs)
      .values([
        { id: crypto.randomUUID(), memberId: adminId, date: "2026-12-01", weightKg: 82.4, createdAt: now },
        { id: crypto.randomUUID(), memberId: adminId, date: "2026-12-15", weightKg: 81.1, createdAt: now + 1 },
      ])
      .run();

    db.insert(dailyHydration)
      .values({
        id: crypto.randomUUID(),
        memberId: adminId,
        date: "2026-12-26",
        waterGlasses: 6,
        waterGoal: 8,
        updatedAt: now,
      })
      .run();

    const weights = db.select().from(weightLogs).where(eq(weightLogs.memberId, adminId)).all();
    const water = db.select().from(dailyHydration).where(eq(dailyHydration.memberId, adminId)).get();
    const jdPortions = db
      .select()
      .from(foodPortions)
      .where(eq(foodPortions.foodId, "food-jack-daniels"))
      .all();

    expect(weights).toHaveLength(2);
    expect(weights[1].weightKg).toBe(81.1);
    expect(water?.waterGlasses).toBe(6);
    expect(jdPortions.map((p) => p.label)).toEqual(["Single (25ml)", "Double (50ml)"]);
  });
});
