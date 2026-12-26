import crypto from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { shoppingListItems, shoppingLists } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";
import { emitShoppingEvent } from "@/lib/events";

const addItemSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  brand: z.string().trim().max(80).nullable().optional(),
  displayQuantity: z.string().trim().min(1).max(40).default("1"),
  aisleCategoryId: z.string().trim().default("aisle-other"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const list = db.select().from(shoppingLists).where(eq(shoppingLists.id, id)).get();
  if (!list) return NextResponse.json({ error: "Shopping list not found" }, { status: 404 });

  const parsed = addItemSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid item" }, { status: 400 });
  }

  const d = parsed.data;
  const itemId = crypto.randomUUID();
  const now = Date.now();

  db.insert(shoppingListItems)
    .values({
      id: itemId,
      shoppingListId: id,
      foodId: null,
      displayName: d.displayName,
      brand: d.brand || null,
      quantity: 1,
      unit: "piece",
      displayQuantity: d.displayQuantity,
      aisleCategoryId: d.aisleCategoryId || "aisle-other",
      isChecked: 0,
      checkedByMemberId: null,
      isManual: 1,
      sourceBreakdownJson: JSON.stringify([`Added manually by ${actor.name}`]),
      updatedAt: now,
    })
    .run();

  emitShoppingEvent({ type: "item_added", listId: id, itemId, timestamp: now });
  return NextResponse.json({ id: itemId }, { status: 201 });
}
