import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { householdSettings, members } from "@/db/schema";
import {
  ACTIVE_MEMBER_COOKIE,
  getActiveMemberId,
  getSessionMember,
  hasAnyUsers,
  serializeMember,
  shouldUseSecureCookie,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await getSessionMember();
  if (!actor) {
    if (!hasAnyUsers()) {
      return NextResponse.json({ needsSetup: true, actor: null });
    }
    return NextResponse.json({ needsSetup: false, actor: null }, { status: 401 });
  }

  const db = getDb();
  const activeMemberId = await getActiveMemberId(actor);
  const allMembers = db.select().from(members).all().map(serializeMember);
  const settings = db.select().from(householdSettings).where(eq(householdSettings.id, 1)).get();

  return NextResponse.json({
    needsSetup: false,
    actor,
    activeMemberId,
    householdName: settings?.householdName || "Our Family",
    members: allMembers,
  });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Only admins can switch active profiles." }, { status: 403 });
  }

  const body = (await req.json()) as { activeMemberId?: string };
  if (!body.activeMemberId) {
    return NextResponse.json({ error: "activeMemberId is required" }, { status: 400 });
  }

  const db = getDb();
  const target = db.select().from(members).where(eq(members.id, body.activeMemberId)).get();
  if (!target) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_MEMBER_COOKIE, target.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: await shouldUseSecureCookie(),
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });

  return NextResponse.json({ activeMemberId: target.id });
}
