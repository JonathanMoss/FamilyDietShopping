import crypto from "crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { shoppingListItems, shoppingLists } from "@/db/schema";
import { getSessionMember, safeParseJsonArray } from "@/lib/auth";
import { buildAggregatedItemsFromSchedule } from "@/lib/server/shopping";

export const dynamic = "force-dynamic";

const generateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memberIds: z.array(z.string().min(1)).min(1, "Select at least one family member"),
});

export async function GET() {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const lists = db.select().from(shoppingLists).orderBy(desc(shoppingLists.createdAt)).all();
  const allItems = db.select().from(shoppingListItems).all();

  const stats = new Map<string, { total: number; checked: number }>();
  for (const item of allItems) {
    const s = stats.get(item.shoppingListId) ?? { total: 0, checked: 0 };
    s.total += 1;
    if (item.isChecked) s.checked += 1;
    stats.set(item.shoppingListId, s);
  }

  return NextResponse.json({
    lists: lists.map((l) => {
      const s = stats.get(l.id) ?? { total: 0, checked: 0 };
      return {
        ...l,
        memberIds: safeParseJsonArray<string>(l.memberIdsJson, []),
        totalItems: s.total,
        checkedItems: s.checked,
      };
    }),
  });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = generateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid shopping list request" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const aggregated = buildAggregatedItemsFromSchedule({
    startDate: d.startDate,
    endDate: d.endDate,
    memberIds: d.memberIds,
  });

  const db = getDb();
  const listId = crypto.randomUUID();
  const now = Date.now();

  db.insert(shoppingLists)
    .values({
      id: listId,
      name: d.name,
      startDate: d.startDate,
      endDate: d.endDate,
      memberIdsJson: JSON.stringify(d.memberIds),
      createdByMemberId: actor.id,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  for (const item of aggregated) {
    db.insert(shoppingListItems)
      .values({
        id: crypto.randomUUID(),
        shoppingListId: listId,
        foodId: item.foodId,
        displayName: item.displayName,
        brand: item.brand,
        quantity: item.quantity,
        unit: item.unit,
        displayQuantity: item.displayQuantity,
        aisleCategoryId: item.aisleCategoryId || "aisle-other",
        isChecked: 0,
        checkedByMemberId: null,
        isManual: 0,
        isPantryStaple: item.isPantryStaple ? 1 : 0,
        estimatedCostGbp: item.estimatedCostGbp,
        sourceBreakdownJson: JSON.stringify(item.sourceBreakdown),
        updatedAt: now,
      })
      .run();
  }

  const created = db.select().from(shoppingLists).where(eq(shoppingLists.id, listId)).get();
  return NextResponse.json(
    {
      list: created,
      itemCount: aggregated.length,
    },
    { status: 201 }
  );
}
