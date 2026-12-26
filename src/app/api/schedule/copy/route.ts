import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { scheduledMeals } from "@/db/schema";
import { canEditMember, getSessionMember } from "@/lib/auth";
import { addDaysISO, parseDateISO } from "@/lib/dates";

const copySchema = z.object({
  memberId: z.string().min(1),
  sourceStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = copySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid copy request" }, { status: 400 });
  }

  const d = parsed.data;
  if (!canEditMember(actor, d.memberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const sourceRows = db
    .select()
    .from(scheduledMeals)
    .where(
      and(
        eq(scheduledMeals.memberId, d.memberId),
        gte(scheduledMeals.date, d.sourceStartDate),
        lte(scheduledMeals.date, d.sourceEndDate)
      )
    )
    .all();

  const srcOrigin = parseDateISO(d.sourceStartDate).getTime();
  const now = Date.now();
  let copied = 0;

  for (const row of sourceRows) {
    const offsetDays = Math.round(
      (parseDateISO(row.date).getTime() - srcOrigin) / (24 * 60 * 60 * 1000)
    );
    const targetDate = addDaysISO(d.targetStartDate, offsetDays);
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: d.memberId,
        date: targetDate,
        mealTime: row.mealTime,
        slotLabel: row.slotLabel,
        sharedMealId: null,
        recipeId: row.recipeId,
        foodId: row.foodId,
        foodPortionId: row.foodPortionId,
        portionAmount: row.portionAmount,
        portionUnit: row.portionUnit,
        portionMultiplier: row.portionMultiplier,
        customTitle: row.customTitle,
        customKcal: row.customKcal,
        isCompleted: 0,
        notes: row.notes,
        createdAt: now,
      })
      .run();
    copied++;
  }

  return NextResponse.json({ copied });
}
