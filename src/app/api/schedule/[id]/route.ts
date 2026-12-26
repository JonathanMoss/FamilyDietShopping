import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { scheduledMeals } from "@/db/schema";
import { canEditMember, getSessionMember } from "@/lib/auth";
import { getMemberSchedule } from "@/lib/server/schedule";

const updateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  mealTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  slotLabel: z.string().trim().min(1).max(40).optional(),
  portionMultiplier: z.number().positive().max(20).optional(),
  foodPortionId: z.string().nullable().optional(),
  portionAmount: z.number().positive().nullable().optional(),
  portionUnit: z
    .enum(["g", "kg", "ml", "L", "tsp", "tbsp", "piece", "portion"])
    .nullable()
    .optional(),
  customTitle: z.string().trim().min(1).max(120).nullable().optional(),
  customKcal: z.number().min(0).max(10000).nullable().optional(),
  isCompleted: z.boolean().optional(),
  isLeftover: z.boolean().optional(),
  extraCookServings: z.number().min(0).max(20).optional(),
  notes: z.string().max(400).nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(scheduledMeals).where(eq(scheduledMeals.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Scheduled meal not found" }, { status: 404 });
  }
  if (!canEditMember(actor, existing.memberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = updateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }
  const d = parsed.data;

  db.update(scheduledMeals)
    .set({
      date: d.date ?? existing.date,
      mealTime: d.mealTime ?? existing.mealTime,
      slotLabel: d.slotLabel ?? existing.slotLabel,
      portionMultiplier: d.portionMultiplier ?? existing.portionMultiplier,
      foodPortionId:
        d.foodPortionId !== undefined ? d.foodPortionId : existing.foodPortionId,
      portionAmount:
        d.portionAmount !== undefined ? d.portionAmount : existing.portionAmount,
      portionUnit: d.portionUnit !== undefined ? d.portionUnit : existing.portionUnit,
      customTitle: d.customTitle !== undefined ? d.customTitle : existing.customTitle,
      customKcal: d.customKcal !== undefined ? d.customKcal : existing.customKcal,
      isCompleted:
        d.isCompleted !== undefined ? (d.isCompleted ? 1 : 0) : existing.isCompleted,
      isLeftover:
        d.isLeftover !== undefined ? (d.isLeftover ? 1 : 0) : existing.isLeftover,
      extraCookServings:
        d.extraCookServings !== undefined ? d.extraCookServings : existing.extraCookServings,
      notes: d.notes !== undefined ? d.notes : existing.notes,
    })
    .where(eq(scheduledMeals.id, id))
    .run();

  const nextDate = d.date ?? existing.date;
  const { meals } = getMemberSchedule({
    memberId: existing.memberId,
    startDate: nextDate,
    endDate: nextDate,
  });
  return NextResponse.json({ meal: meals.find((m) => m.id === id) });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(scheduledMeals).where(eq(scheduledMeals.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!canEditMember(actor, existing.memberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  db.delete(scheduledMeals).where(eq(scheduledMeals.id, id)).run();
  return NextResponse.json({ ok: true });
}
