import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { scheduledMeals } from "@/db/schema";
import { canEditMember, getActiveMemberId, getSessionMember } from "@/lib/auth";
import { addDaysISO, getWeekStartISO, todayISO } from "@/lib/dates";
import { getMemberSchedule } from "@/lib/server/schedule";

export const dynamic = "force-dynamic";

const createScheduledMealSchema = z.object({
  memberId: z.string().min(1).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealTime: z.string().regex(/^\d{2}:\d{2}$/),
  slotLabel: z.string().trim().min(1).max(40).default("Meal"),
  recipeId: z.string().nullable().optional(),
  foodId: z.string().nullable().optional(),
  foodPortionId: z.string().nullable().optional(),
  portionAmount: z.number().positive().nullable().optional(),
  portionUnit: z
    .enum(["g", "kg", "ml", "L", "tsp", "tbsp", "piece", "portion"])
    .nullable()
    .optional(),
  portionMultiplier: z.number().positive().max(20).default(1),
  customTitle: z.string().trim().max(120).nullable().optional(),
  customKcal: z.number().min(0).max(10000).nullable().optional(),
  isLeftover: z.boolean().default(false),
  extraCookServings: z.number().min(0).max(20).default(0),
  isCounterTally: z.boolean().default(false),
  isAdHoc: z.boolean().default(false),
  replaceScheduledMealId: z.string().nullable().optional(),
  leftoverDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  leftoverSlotLabel: z.string().trim().max(40).nullable().optional(),
  leftoverMealTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  notes: z.string().max(400).nullable().optional(),
});

export async function GET(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const requestedMemberId = searchParams.get("memberId") || (await getActiveMemberId(actor));
  const defaultStart = getWeekStartISO(todayISO());
  const startDate = searchParams.get("startDate") || defaultStart;
  const endDate = searchParams.get("endDate") || addDaysISO(startDate, 6);

  const result = getMemberSchedule({
    memberId: requestedMemberId,
    startDate,
    endDate,
  });

  if (!result.member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  return NextResponse.json({
    member: result.member,
    startDate,
    endDate,
    meals: result.meals,
  });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = createScheduledMealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid meal entry" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const targetMemberId = d.memberId || (await getActiveMemberId(actor));
  if (!canEditMember(actor, targetMemberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!d.recipeId && !d.foodId && (!d.customTitle || d.customKcal === undefined)) {
    return NextResponse.json(
      { error: "Select a recipe, a food item, or enter a quick calorie entry." },
      { status: 400 }
    );
  }

  const db = getDb();

  // Optional: replace a planned meal for this member on this day (e.g., ate out instead of planned dinner)
  if (d.replaceScheduledMealId) {
    db.delete(scheduledMeals)
      .where(
        and(
          eq(scheduledMeals.id, d.replaceScheduledMealId),
          eq(scheduledMeals.memberId, targetMemberId)
        )
      )
      .run();
  }

  const id = crypto.randomUUID();
  db.insert(scheduledMeals)
    .values({
      id,
      memberId: targetMemberId,
      date: d.date,
      mealTime: d.mealTime,
      slotLabel: d.slotLabel,
      sharedMealId: null,
      recipeId: d.recipeId || null,
      foodId: d.foodId || null,
      foodPortionId: d.foodPortionId || null,
      portionAmount: d.portionAmount ?? null,
      portionUnit: d.portionUnit ?? null,
      portionMultiplier: d.portionMultiplier,
      customTitle: d.customTitle || null,
      customKcal: d.customKcal ?? null,
      isCompleted: d.isAdHoc ? 1 : 0,
      isLeftover: d.isLeftover ? 1 : 0,
      extraCookServings: d.extraCookServings,
      isCounterTally: d.isCounterTally ? 1 : 0,
      isAdHoc: d.isAdHoc ? 1 : 0,
      notes: d.notes || null,
      createdAt: Date.now(),
    })
    .run();

  // Optional batch-cook leftover scheduling (e.g. cook extra tonight -> eat tomorrow lunch without double shopping!)
  if (d.recipeId && d.leftoverDate && d.extraCookServings > 0) {
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: targetMemberId,
        date: d.leftoverDate,
        mealTime: d.leftoverMealTime || "13:00",
        slotLabel: d.leftoverSlotLabel || "Lunch (Leftovers)",
        sharedMealId: null,
        recipeId: d.recipeId,
        foodId: null,
        foodPortionId: null,
        portionAmount: null,
        portionUnit: null,
        portionMultiplier: d.extraCookServings,
        customTitle: d.customTitle || null,
        customKcal: null,
        isCompleted: 0,
        isLeftover: 1,
        extraCookServings: 0,
        notes: `Leftovers from ${d.date}`,
        createdAt: Date.now(),
      })
      .run();
  }

  const { meals } = getMemberSchedule({
    memberId: targetMemberId,
    startDate: d.date,
    endDate: d.date,
  });
  return NextResponse.json({ meal: meals.find((m) => m.id === id) }, { status: 201 });
}
