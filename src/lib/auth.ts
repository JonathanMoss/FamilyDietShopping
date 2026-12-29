import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { eq, and, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { householdSettings, members, sessions } from "@/db/schema";

export const SESSION_COOKIE_NAME = "fd_session";
export const ACTIVE_MEMBER_COOKIE = "fd_active_member";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthMember {
  id: string;
  name: string;
  avatarColor: string;
  role: "ADMIN" | "MEMBER" | "MANAGED";
  username: string | null;
  sex: "MALE" | "FEMALE" | "OTHER";
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activityLevel: "SEDENTARY" | "LIGHT" | "MODERATE" | "ACTIVE" | "VERY_ACTIVE";
  goalType: "LOSE" | "MAINTAIN" | "GAIN";
  goalDeltaKcal: number;
  dailyKcalTarget: number;
  manualTargetOverride: boolean;
  dietType: string;
  allergies: string[];
  dislikes: string[];
  dietaryNotes: string;
  fastingEnabled: boolean;
  fastingPreset: string;
  eatingWindowStart: string;
  eatingWindowEnd: string;
  defaultMealSlots: { label: string; time: string }[];
}

export function serializeMember(row: typeof members.$inferSelect): AuthMember {
  return {
    id: row.id,
    name: row.name,
    avatarColor: row.avatarColor,
    role: row.role as AuthMember["role"],
    username: row.username,
    sex: row.sex as AuthMember["sex"],
    birthYear: row.birthYear,
    heightCm: row.heightCm,
    weightKg: row.weightKg,
    activityLevel: row.activityLevel as AuthMember["activityLevel"],
    goalType: row.goalType as AuthMember["goalType"],
    goalDeltaKcal: row.goalDeltaKcal,
    dailyKcalTarget: row.dailyKcalTarget,
    manualTargetOverride: Boolean(row.manualTargetOverride),
    dietType: row.dietType,
    allergies: safeParseJsonArray<string>(row.allergiesJson, []),
    dislikes: safeParseJsonArray<string>(row.dislikesJson, []),
    dietaryNotes: row.dietaryNotes,
    fastingEnabled: Boolean(row.fastingEnabled),
    fastingPreset: row.fastingPreset,
    eatingWindowStart: row.eatingWindowStart,
    eatingWindowEnd: row.eatingWindowEnd,
    defaultMealSlots: safeParseJsonArray<{ label: string; time: string }>(
      row.defaultMealSlotsJson,
      [
        { label: "Breakfast", time: "08:00" },
        { label: "Lunch", time: "13:00" },
        { label: "Dinner", time: "18:30" },
      ]
    ),
  };
}

export function safeParseJsonArray<T>(raw: string | null | undefined, fallback: T[]): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashToken(token: string): string {
  const secret = process.env.APP_SECRET || "family-diet-local-secret";
  return crypto.createHmac("sha256", secret).update(token).digest("hex");
}

export async function shouldUseSecureCookie(): Promise<boolean> {
  const mode = (process.env.COOKIE_SECURE || "auto").toLowerCase();
  if (mode === "true") return true;
  if (mode === "false") return false;
  try {
    const h = await headers();
    const proto = h.get("x-forwarded-proto") || "";
    return proto.toLowerCase().includes("https");
  } catch {
    return false;
  }
}

export async function createSession(memberId: string): Promise<string> {
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  db.insert(sessions)
    .values({
      tokenHash,
      memberId,
      expiresAt,
      createdAt: now,
    })
    .run();

  const cookieStore = await cookies();
  const secure = await shouldUseSecureCookie();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    expires: new Date(expiresAt),
  });

  return rawToken;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const db = getDb();
    db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken))).run();
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(ACTIVE_MEMBER_COOKIE);
}


export function isForwardAuthEnabled(): boolean {
  return (process.env.AUTH_TRUST_FORWARD_HEADER || "").toLowerCase() === "true";
}

export function resolveForwardAuthMember(
  rawUser: string | null | undefined,
  rawName?: string | null,
  rawGroups?: string | null
): AuthMember | null {
  if (!isForwardAuthEnabled()) return null;
  const username = (rawUser || "").trim().toLowerCase();
  if (!username) return null;

  const db = getDb();
  const existing = db.select().from(members).where(eq(members.username, username)).get();
  if (existing) return serializeMember(existing);

  const groups = (rawGroups || "")
    .split(",")
    .map((g) => g.trim().toLowerCase())
    .filter(Boolean);
  const isAdmin = groups.includes("admins") || groups.includes("admin") || !hasAnyUsers();
  const displayName =
    (rawName || "").trim() || username.charAt(0).toUpperCase() + username.slice(1);
  const now = Date.now();
  const id = crypto.randomUUID();

  db.insert(householdSettings)
    .values({ id: 1, householdName: "Our Family", updatedAt: now })
    .onConflictDoNothing()
    .run();

  db.insert(members)
    .values({
      id,
      name: displayName,
      role: isAdmin ? "ADMIN" : "MEMBER",
      username,
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  const created = db.select().from(members).where(eq(members.id, id)).get();
  return created ? serializeMember(created) : null;
}

export async function getForwardAuthMember(): Promise<AuthMember | null> {
  if (!isForwardAuthEnabled()) return null;
  try {
    const h = await headers();
    const headerName = (process.env.AUTH_FORWARD_HEADER || "remote-user").toLowerCase();
    return resolveForwardAuthMember(
      h.get(headerName),
      h.get("remote-name"),
      h.get("remote-groups")
    );
  } catch {
    return null;
  }
}

export async function getSessionMember(): Promise<AuthMember | null> {
  const forwarded = await getForwardAuthMember();
  if (forwarded) return forwarded;

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const db = getDb();
  const now = Date.now();
  const row = db
    .select({
      member: members,
    })
    .from(sessions)
    .innerJoin(members, eq(sessions.memberId, members.id))
    .where(and(eq(sessions.tokenHash, hashToken(rawToken)), gt(sessions.expiresAt, now)))
    .get();

  if (!row) return null;
  return serializeMember(row.member);
}

export function hasAnyUsers(): boolean {
  const db = getDb();
  const first = db.select({ id: members.id }).from(members).limit(1).get();
  return Boolean(first);
}

export function canEditMember(actor: AuthMember, targetMemberId: string): boolean {
  if (actor.role === "ADMIN") return true;
  return actor.id === targetMemberId;
}

export async function getActiveMemberId(actor: AuthMember): Promise<string> {
  if (actor.role !== "ADMIN") return actor.id;
  const cookieStore = await cookies();
  const requested = cookieStore.get(ACTIVE_MEMBER_COOKIE)?.value;
  if (!requested) return actor.id;
  const db = getDb();
  const exists = db.select({ id: members.id }).from(members).where(eq(members.id, requested)).get();
  return exists ? exists.id : actor.id;
}
