import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { createSession, serializeMember, verifyPassword } from "@/lib/auth";

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Username and password are required." }, { status: 400 });
    }

    const db = getDb();
    const user = db
      .select()
      .from(members)
      .where(eq(members.username, parsed.data.username.toLowerCase()))
      .get();

    if (!user || user.role === "MANAGED" || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    await createSession(user.id);
    return NextResponse.json({ member: serializeMember(user) });
  } catch {
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
