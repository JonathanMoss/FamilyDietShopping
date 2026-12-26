"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AuthMember } from "@/lib/auth";

interface AppContextValue {
  loading: boolean;
  needsSetup: boolean;
  actor: AuthMember | null;
  activeMember: AuthMember | null;
  members: AuthMember[];
  householdName: string;
  refreshAuth: () => Promise<void>;
  switchActiveMember: (memberId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const PUBLIC_PATHS = ["/login", "/setup"];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [actor, setActor] = useState<AuthMember | null>(null);
  const [activeMemberId, setActiveMemberId] = useState<string | null>(null);
  const [members, setMembers] = useState<AuthMember[]>([]);
  const [householdName, setHouseholdName] = useState("Our Family");

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await res.json();
      if (data.needsSetup) {
        setNeedsSetup(true);
        setActor(null);
        setMembers([]);
        if (pathname !== "/setup") {
          router.replace("/setup");
        }
        return;
      }
      setNeedsSetup(false);
      if (!res.ok || !data.actor) {
        setActor(null);
        setMembers([]);
        if (!PUBLIC_PATHS.includes(pathname)) {
          router.replace("/login");
        }
        return;
      }
      setActor(data.actor);
      setActiveMemberId(data.activeMemberId || data.actor.id);
      setMembers(data.members || []);
      setHouseholdName(data.householdName || "Our Family");
      if (PUBLIC_PATHS.includes(pathname)) {
        router.replace("/");
      }
    } finally {
      setLoading(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const switchActiveMember = useCallback(async (memberId: string) => {
    const res = await fetch("/api/auth/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activeMemberId: memberId }),
    });
    if (res.ok) {
      setActiveMemberId(memberId);
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setActor(null);
    setMembers([]);
    router.replace("/login");
  }, [router]);

  const activeMember =
    members.find((m) => m.id === activeMemberId) || actor || null;

  return (
    <AppContext.Provider
      value={{
        loading,
        needsSetup,
        actor,
        activeMember,
        members,
        householdName,
        refreshAuth,
        switchActiveMember,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
