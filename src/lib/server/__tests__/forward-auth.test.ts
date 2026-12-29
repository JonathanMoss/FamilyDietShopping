import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { isForwardAuthEnabled, resolveForwardAuthMember } from "@/lib/auth";

describe("forward-auth SSO support", () => {
  let tmpDir: string;
  const origTrust = process.env.AUTH_TRUST_FORWARD_HEADER;
  const origDb = process.env.DATABASE_PATH;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fd-sso-test-"));
    process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
  });

  beforeEach(() => {
    getDb().delete(members).run();
  });

  afterAll(() => {
    if (origTrust === undefined) delete process.env.AUTH_TRUST_FORWARD_HEADER;
    else process.env.AUTH_TRUST_FORWARD_HEADER = origTrust;
    if (origDb === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = origDb;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("is disabled by default and ignores forwarded headers", () => {
    delete process.env.AUTH_TRUST_FORWARD_HEADER;
    expect(isForwardAuthEnabled()).toBe(false);
    expect(resolveForwardAuthMember("dad", "Dad", "admins,family")).toBeNull();
  });

  it("auto-provisions admin and member accounts from Remote-User and Remote-Groups", () => {
    process.env.AUTH_TRUST_FORWARD_HEADER = "true";
    expect(isForwardAuthEnabled()).toBe(true);

    const dad = resolveForwardAuthMember("Dad", "Dad", "admins,family");
    expect(dad).not.toBeNull();
    expect(dad?.username).toBe("dad");
    expect(dad?.name).toBe("Dad");
    expect(dad?.role).toBe("ADMIN");

    const james = resolveForwardAuthMember("james", "James", "family");
    expect(james).not.toBeNull();
    expect(james?.username).toBe("james");
    expect(james?.role).toBe("MEMBER");

    const dadAgain = resolveForwardAuthMember("dad", "Dad", "admins");
    expect(dadAgain?.id).toBe(dad?.id);
  });
});
