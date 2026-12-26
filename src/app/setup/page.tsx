"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Flame, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { ACTIVITY_LABELS, calculateTdee, type ActivityLevel, type GoalType, type Sex } from "@/lib/domain/calories";

export default function SetupPage() {
  const router = useRouter();
  const { refreshAuth } = useApp();
  const [householdName, setHouseholdName] = useState("Our Family");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [sex, setSex] = useState<Sex>("OTHER");
  const [birthYear, setBirthYear] = useState(1988);
  const [heightCm, setHeightCm] = useState(175);
  const [weightKg, setWeightKg] = useState(75);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>("MODERATE");
  const [goalType, setGoalType] = useState<GoalType>("MAINTAIN");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const tdee = useMemo(
    () =>
      calculateTdee({
        sex,
        birthYear,
        heightCm,
        weightKg,
        activityLevel,
        goalType,
      }),
    [sex, birthYear, heightCm, weightKg, activityLevel, goalType]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdName,
          name,
          username,
          password,
          sex,
          birthYear: Number(birthYear),
          heightCm: Number(heightCm),
          weightKg: Number(weightKg),
          activityLevel,
          goalType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Setup failed");
        return;
      }
      await refreshAuth();
      router.replace("/");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4">
      <div className="w-full max-w-xl rounded-3xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900">Welcome to Family Diet & Shopping</h1>
            <p className="text-sm text-stone-500">
              First-run setup: create your Household Admin account.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Household Name
              </label>
              <input
                type="text"
                required
                value={householdName}
                onChange={(e) => setHouseholdName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                placeholder="e.g. The Moss Family"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Your Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                placeholder="e.g. Alex"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Username</label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                placeholder="e.g. alex"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Password (min 6 characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4">
            <h2 className="text-xs font-bold uppercase tracking-wide text-stone-500">
              Initial Calorie Target (TDEE Calculator)
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-stone-600">Sex</label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as Sex)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Neutral</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-600">Birth Year</label>
                <input
                  type="number"
                  value={birthYear}
                  onChange={(e) => setBirthYear(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-600">Height (cm)</label>
                <input
                  type="number"
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-600">Weight (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-stone-600">Activity Level</label>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                >
                  {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-stone-600">Goal</label>
                <select
                  value={goalType}
                  onChange={(e) => setGoalType(e.target.value as GoalType)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                >
                  <option value="LOSE">Lose weight (-400 kcal)</option>
                  <option value="MAINTAIN">Maintain weight</option>
                  <option value="GAIN">Gain weight (+300 kcal)</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl bg-teal-50 px-3.5 py-2.5 text-sm text-teal-900">
              <span>
                Estimated TDEE: <strong>{tdee.tdee} kcal</strong>
              </span>
              <span>
                Daily Target: <strong>{tdee.recommendedTarget} kcal</strong>
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting ? "Creating Household..." : "Create Admin & Enter App"}
          </button>
        </form>
      </div>
    </div>
  );
}
