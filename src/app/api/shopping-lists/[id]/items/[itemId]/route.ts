import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { shoppingListItems } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";
import { emitShoppingEvent } from "@/lib/events";

const patchSchema = z.object({
  isChecked: z.boolean().optional(),
  displayName: z.string().trim().min(1).max(120).optional(),
  displayQuantity: z.string().trim().min(1).max(40).optional(),
  aisleCategoryId: z.string().trim().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, itemId } = await context.params;
  const db = getDb();
  const existing = db
    .select()
    .from(shoppingListItems)
    .where(and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.shoppingListId, id)))
    .get();
  if (!existing) return NextResponse.json({ error: "Item not found" }, { status: 404 });

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const d = parsed.data;
  const now = Date.now();
  const nextChecked =
    d.isChecked !== undefined ? (d.isChecked ? 1 : 0) : existing.isChecked;

  db.update(shoppingListItems)
    .set({
      isChecked: nextChecked,
      checkedByMemberId: nextChecked ? actor.id : null,
      displayName: d.displayName ?? existing.displayName,
      displayQuantity: d.displayQuantity ?? existing.displayQuantity,
      aisleCategoryId: d.aisleCategoryId ?? existing.aisleCategoryId,
      updatedAt: now,
    })
    .where(eq(shoppingListItems.id, itemId))
    .run();

  emitShoppingEvent({
    type: "item_toggled",
    listId: id,
    itemId,
    isChecked: Boolean(nextChecked),
    timestamp: now,
  });

  return NextResponse.json({ ok: true, isChecked: Boolean(nextChecked) });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, itemId } = await context.params;
  const db = getDb();
  db.delete(shoppingListItems)
    .where(and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.shoppingListId, id)))
    .run();

  emitShoppingEvent({ type: "item_deleted", listId: id, itemId, timestamp: Date.now() });
  return NextResponse.json({ ok: true });
}
