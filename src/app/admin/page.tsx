"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Plus,
  Shield,
  Trash2,
  UserPlus,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";

interface Aisle {
  id: string;
  name: string;
  sortOrder: number;
  icon: string;
}

const AVATAR_COLORS = ["#0f766e", "#0284c7", "#7c3aed", "#d97706", "#e11d48", "#15803d"];

export default function AdminPage() {
  const { actor, members, householdName, refreshAuth } = useApp();
  const [hName, setHName] = useState(householdName);
  const [aisles, setAisles] = useState<Aisle[]>([]);
  const [newAisleName, setNewAisleName] = useState("");
  const [notice, setNotice] = useState("");

  // New Member Form
  const [mName, setMName] = useState("");
  const [mRole, setMRole] = useState<"MEMBER" | "MANAGED" | "ADMIN">("MEMBER");
  const [mUsername, setMUsername] = useState("");
  const [mPassword, setMPassword] = useState("");
  const [mColor, setMColor] = useState(AVATAR_COLORS[1]);
  const [mError, setMError] = useState("");

  useEffect(() => {
    setHName(householdName);
  }, [householdName]);

  const loadAisles = useCallback(async () => {
    const res = await fetch("/api/admin/aisles", { cache: "no-store" });
    if (res.ok) setAisles((await res.json()).aisles || []);
  }, []);

  useEffect(() => {
    loadAisles();
  }, [loadAisles]);

  async function saveHouseholdName(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/household", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ householdName: hName }),
    });
    if (res.ok) {
      await refreshAuth();
      setNotice("Household name updated.");
      setTimeout(() => setNotice(""), 3000);
    }
  }

  async function createMember(e: React.FormEvent) {
    e.preventDefault();
    setMError("");
    const res = await fetch("/api/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: mName.trim(),
        role: mRole,
        avatarColor: mColor,
        username: mRole === "MANAGED" ? null : mUsername.trim(),
        password: mRole === "MANAGED" ? null : mPassword,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMError(data.error || "Could not create member");
      return;
    }
    setMName("");
    setMUsername("");
    setMPassword("");
    await refreshAuth();
    setNotice(`Added ${data.member.name} to household.`);
    setTimeout(() => setNotice(""), 3000);
  }

  async function deleteMember(id: string, name: string) {
    if (!confirm(`Remove ${name} and their meal schedule?`)) return;
    const res = await fetch(`/api/members/${id}`, { method: "DELETE" });
    if (res.ok) await refreshAuth();
  }

  async function saveAislesOrder(nextAisles: Aisle[]) {
    const ordered = nextAisles.map((a, idx) => ({ ...a, sortOrder: idx + 1 }));
    setAisles(ordered);
    await fetch("/api/admin/aisles", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aisles: ordered }),
    });
  }

  function moveAisle(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= aisles.length) return;
    const copy = [...aisles];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    saveAislesOrder(copy);
  }

  async function addAisle(e: React.FormEvent) {
    e.preventDefault();
    if (!newAisleName.trim()) return;
    const res = await fetch("/api/admin/aisles", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        aisles: [
          ...aisles,
          { name: newAisleName.trim(), sortOrder: aisles.length + 1, icon: "shopping-basket" },
        ],
      }),
    });
    if (res.ok) {
      setNewAisleName("");
      loadAisles();
    }
  }

  if (actor && actor.role !== "ADMIN") {
    return (
      <AppShell>
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <Shield className="mx-auto h-10 w-10 text-stone-300" />
          <p className="mt-3 text-sm font-semibold text-stone-700">
            Household Admin access is required for this page.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Household Admin</h2>
            <p className="text-sm text-stone-500">
              Manage family accounts, login-less child profiles, supermarket aisle order, and database backups.
            </p>
          </div>
          <a
            href="/api/admin/backup"
            className="inline-flex items-center gap-2 rounded-xl border border-teal-700 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100"
          >
            <Download className="h-4 w-4" />
            Download SQLite Backup (.db)
          </a>
        </div>

        {notice && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-800">
            {notice}
          </div>
        )}

        {/* Household Settings */}
        <form
          onSubmit={saveHouseholdName}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-stone-200 bg-white p-5"
        >
          <div className="flex-1 min-w-[220px]">
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Household Name
            </label>
            <input
              type="text"
              required
              value={hName}
              onChange={(e) => setHName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Save Name
          </button>
        </form>

        {/* Family Members & Managed Profiles */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <UserPlus className="h-5 w-5 text-teal-700" />
            Family Members & Managed Profiles
          </h3>

          <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-stone-900">
                      {m.name}{" "}
                      <span className="ml-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">
                        {m.role === "MANAGED" ? "Managed (No Login)" : m.role}
                      </span>
                    </p>
                    <p className="text-xs text-stone-500">
                      {m.username ? `@${m.username} · ` : ""}
                      Target: {m.dailyKcalTarget} kcal/day · {m.dietType}
                    </p>
                  </div>
                </div>
                {actor && m.id !== actor.id && (
                  <button
                    type="button"
                    onClick={() => deleteMember(m.id, m.name)}
                    className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={createMember}
            className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-3"
          >
            <h4 className="text-xs font-bold uppercase tracking-wide text-stone-600">
              Add Family Member or Managed Child Profile
            </h4>
            {mError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{mError}</div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-stone-600">Name *</label>
                <input
                  type="text"
                  required
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                  placeholder="e.g. Sam"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-600">Profile Type</label>
                <select
                  value={mRole}
                  onChange={(e) => setMRole(e.target.value as "MEMBER" | "MANAGED" | "ADMIN")}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="MEMBER">Family Member (Login)</option>
                  <option value="MANAGED">Managed Profile (No Login — e.g. Child)</option>
                  <option value="ADMIN">Household Admin (Parent)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-600">Avatar Color</label>
                <div className="flex gap-1.5 pt-1.5">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setMColor(c)}
                      className={`h-6 w-6 rounded-full ${
                        mColor === c ? "ring-2 ring-stone-900 ring-offset-2" : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {mRole !== "MANAGED" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-stone-600">Username *</label>
                  <input
                    type="text"
                    required
                    value={mUsername}
                    onChange={(e) => setMUsername(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-stone-600">
                    Password (min 6 chars) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={mPassword}
                    onChange={(e) => setMPassword(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Add Member
            </button>
          </form>
        </section>

        {/* Supermarket Aisle Order */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-stone-900">Supermarket Aisle Order</h3>
            <p className="text-xs text-stone-500">
              Match the order you walk through your local supermarket.
            </p>
          </div>
          <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
            {aisles.map((a, idx) => (
              <div key={a.id} className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-sm font-medium text-stone-800">
                  {idx + 1}. {a.name}
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => moveAisle(idx, -1)}
                    disabled={idx === 0}
                    className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveAisle(idx, 1)}
                    disabled={idx === aisles.length - 1}
                    className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={addAisle} className="flex gap-2">
            <input
              type="text"
              value={newAisleName}
              onChange={(e) => setNewAisleName(e.target.value)}
              placeholder="Add custom aisle (e.g. World Foods, Baby)..."
              className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Add Aisle
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
