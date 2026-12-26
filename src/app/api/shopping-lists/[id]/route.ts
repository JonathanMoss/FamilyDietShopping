import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { aisleCategories, shoppingListItems, shoppingLists } from "@/db/schema";
import { getSessionMember, safeParseJsonArray } from "@/lib/auth";
import { emitShoppingEvent } from "@/lib/events";
import { buildAggregatedItemsFromSchedule } from "@/lib/server/shopping";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const list = db.select().from(shoppingLists).where(eq(shoppingLists.id, id)).get();
  if (!list) return NextResponse.json({ error: "Shopping list not found" }, { status: 404 });

  const aisles = db.select().from(aisleCategories).orderBy(asc(aisleCategories.sortOrder)).all();
  const aisleMap = new Map(aisles.map((a) => [a.id, a]));

  const items = db
    .select()
    .from(shoppingListItems)
    .where(eq(shoppingListItems.shoppingListId, id))
    .all()
    .map((item) => {
      const aisle = item.aisleCategoryId ? aisleMap.get(item.aisleCategoryId) : null;
      return {
        ...item,
        isChecked: Boolean(item.isChecked),
        isManual: Boolean(item.isManual),
        isPantryStaple: Boolean(item.isPantryStaple),
        estimatedCostGbp: item.estimatedCostGbp ?? null,
        sourceBreakdown: safeParseJsonArray<string>(item.sourceBreakdownJson, []),
        aisleName: aisle?.name || "Household & Other",
        aisleSortOrder: aisle?.sortOrder ?? 999,
      };
    })
    .sort((a, b) => {
      if (a.aisleSortOrder !== b.aisleSortOrder) return a.aisleSortOrder - b.aisleSortOrder;
      return a.displayName.localeCompare(b.displayName);
    });

  return NextResponse.json({
    list: {
      ...list,
      memberIds: safeParseJsonArray<string>(list.memberIdsJson, []),
    },
    aisles,
    items,
  });
}

// Refresh auto-generated items from current schedule while preserving manual items & checked state
export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const list = db.select().from(shoppingLists).where(eq(shoppingLists.id, id)).get();
  if (!list) return NextResponse.json({ error: "Shopping list not found" }, { status: 404 });

  const memberIds = safeParseJsonArray<string>(list.memberIdsJson, []);
  const existingAuto = db
    .select()
    .from(shoppingListItems)
    .where(
      and(eq(shoppingListItems.shoppingListId, id), eq(shoppingListItems.isManual, 0))
    )
    .all();

  const checkedKeys = new Set(
    existingAuto
      .filter((i) => i.isChecked)
      .map((i) => `${i.foodId || i.displayName.toLowerCase()}:${i.unit}`)
  );

  const aggregated = buildAggregatedItemsFromSchedule({
    startDate: list.startDate,
    endDate: list.endDate,
    memberIds,
  });

  const now = Date.now();
  db.delete(shoppingListItems)
    .where(and(eq(shoppingListItems.shoppingListId, id), eq(shoppingListItems.isManual, 0)))
    .run();

  for (const item of aggregated) {
    const key = `${item.foodId || item.displayName.toLowerCase()}:${item.unit}`;
    db.insert(shoppingListItems)
      .values({
        id: crypto.randomUUID(),
        shoppingListId: id,
        foodId: item.foodId,
        displayName: item.displayName,
        brand: item.brand,
        quantity: item.quantity,
        unit: item.unit,
        displayQuantity: item.displayQuantity,
        aisleCategoryId: item.aisleCategoryId || "aisle-other",
        isChecked: checkedKeys.has(key) ? 1 : 0,
        checkedByMemberId: null,
        isManual: 0,
        isPantryStaple: item.isPantryStaple ? 1 : 0,
        estimatedCostGbp: item.estimatedCostGbp,
        sourceBreakdownJson: JSON.stringify(item.sourceBreakdown),
        updatedAt: now,
      })
      .run();
  }

  db.update(shoppingLists).set({ updatedAt: now }).where(eq(shoppingLists.id, id)).run();
  emitShoppingEvent({ type: "list_updated", listId: id, timestamp: now });
  return NextResponse.json({ refreshed: aggregated.length });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  db.delete(shoppingLists).where(eq(shoppingLists.id, id)).run();
  return NextResponse.json({ ok: true });
}
