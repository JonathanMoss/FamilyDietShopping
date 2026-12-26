import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { dietTemplates } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  db.delete(dietTemplates).where(eq(dietTemplates.id, id)).run();
  return NextResponse.json({ ok: true });
}
