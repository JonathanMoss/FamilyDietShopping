"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ChefHat,
  Flame,
  LayoutTemplate,
  LogOut,
  Settings,
  ShoppingCart,
  User,
  Users,
} from "lucide-react";
import { useApp } from "./AppContext";

const NAV_ITEMS = [
  { href: "/", label: "Today", icon: Flame },
  { href: "/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/recipes", label: "Recipes & Foods", shortLabel: "Foods", icon: ChefHat },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/shopping", label: "Shopping", icon: ShoppingCart },
  { href: "/profile", label: "Profile & TDEE", shortLabel: "Profile", icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { loading, actor, activeMember, members, householdName, switchActiveMember, logout } =
    useApp();

  if (loading || !actor || !activeMember) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
          <p className="text-sm text-stone-500">Loading household...</p>
        </div>
      </div>
    );
  }

  const isViewingOther = actor.id !== activeMember.id;

  return (
    <div className="min-h-screen bg-stone-50 pb-20 md:flex md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-stone-200 md:bg-white">
        <div className="border-b border-stone-200 p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white font-bold shadow-sm">
              <Flame className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-stone-900">{householdName}</h1>
              <p className="truncate text-xs text-stone-500">Diet & Shopping Hub</p>
            </div>
          </div>

          {/* Admin Profile Switcher */}
          <div className="mt-4">
            <label
              htmlFor="desktop-member-switcher"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-stone-400"
            >
              {actor.role === "ADMIN" ? "Managing Profile" : "Signed In As"}
            </label>
            {actor.role === "ADMIN" ? (
              <select
                id="desktop-member-switcher"
                value={activeMember.id}
                onChange={(e) => switchActiveMember(e.target.value)}
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-800 focus:border-teal-600 focus:outline-none"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.role === "MANAGED" ? "(Managed)" : m.id === actor.id ? "(You)" : ""}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-800">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: activeMember.avatarColor }}
                />
                <span className="truncate">{activeMember.name}</span>
              </div>
            )}
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-teal-50 text-teal-800"
                    : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-teal-700" : "text-stone-400"}`} />
                {item.label}
              </Link>
            );
          })}

          {actor.role === "ADMIN" && (
            <Link
              href="/admin"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                pathname === "/admin"
                  ? "bg-teal-50 text-teal-800"
                  : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              <Settings
                className={`h-4 w-4 ${pathname === "/admin" ? "text-teal-700" : "text-stone-400"}`}
              />
              Household Admin
            </Link>
          )}
        </nav>

        <div className="border-t border-stone-200 p-3">
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            <LogOut className="h-4 w-4" />
            Sign Out ({actor.name})
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Flame className="h-4 w-4" />
            </div>
            <span className="truncate text-sm font-bold text-stone-900">{householdName}</span>
          </div>
          <div className="flex items-center gap-2">
            {actor.role === "ADMIN" ? (
              <select
                aria-label="Switch active family member"
                value={activeMember.id}
                onChange={(e) => switchActiveMember(e.target.value)}
                className="max-w-[140px] rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-xs font-medium text-stone-800"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">
                {activeMember.name}
              </span>
            )}
            {actor.role === "ADMIN" && (
              <Link
                href="/admin"
                aria-label="Household Admin"
                className={`rounded-lg p-2 ${
                  pathname === "/admin" ? "bg-teal-50 text-teal-700" : "text-stone-500"
                }`}
              >
                <Settings className="h-4 w-4" />
              </Link>
            )}
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="rounded-lg p-2 text-stone-500"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Banner when Admin is managing another family member */}
        {isViewingOther && (
          <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900">
            <span className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-amber-700" />
              Viewing & editing schedule and diet for <strong>{activeMember.name}</strong>
              {activeMember.role === "MANAGED" ? " (Managed Profile)" : ""}
            </span>
            <button
              type="button"
              onClick={() => switchActiveMember(actor.id)}
              className="rounded-md bg-amber-200/70 px-2 py-0.5 text-amber-950 hover:bg-amber-200"
            >
              Back to {actor.name}
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden"
      >
        {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[4], NAV_ITEMS[5]].map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? "text-teal-700" : "text-stone-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel || item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
