"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Flame,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Trash2,
  Utensils,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { WeightChart } from "@/components/WeightChart";
import { todayISO } from "@/lib/dates";
import {
  ACTIVITY_LABELS,
  calculateTdee,
  type ActivityLevel,
  type GoalType,
  type Sex,
} from "@/lib/domain/calories";
import { FASTING_PRESETS } from "@/lib/domain/schedule";

interface WeightLogEntry {
  id: string;
  date: string;
  weightKg: number;
  notes: string | null;
}

const DIET_TYPES = [
  "OMNIVORE",
  "VEGETARIAN",
  "VEGAN",
  "PESCATARIAN",
  "KETO",
  "MEDITERRANEAN",
  "GLUTEN_FREE",
  "DAIRY_FREE",
  "CUSTOM",
];

export default function ProfilePage() {
  const { activeMember, refreshAuth } = useApp();
  const [name, setName] = useState("");
  const [sex, setSex] = useState<Sex>("OTHER");
  const [birthYear, setBirthYear] = useState(1990);
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(70);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>("MODERATE");
  const [goalType, setGoalType] = useState<GoalType>("MAINTAIN");
  const [goalDeltaKcal, setGoalDeltaKcal] = useState(0);
  const [manualTargetOverride, setManualTargetOverride] = useState(false);
  const [dailyKcalTarget, setDailyKcalTarget] = useState(2000);

  const [dietType, setDietType] = useState("OMNIVORE");
  const [allergiesText, setAllergiesText] = useState("");
  const [dislikesText, setDislikesText] = useState("");
  const [dietaryNotes, setDietaryNotes] = useState("");

  const [fastingEnabled, setFastingEnabled] = useState(false);
  const [fastingPreset, setFastingPreset] = useState("16:8");
  const [eatingWindowStart, setEatingWindowStart] = useState("12:00");
  const [eatingWindowEnd, setEatingWindowEnd] = useState("20:00");
  const [mealSlots, setMealSlots] = useState<{ label: string; time: string }[]>([]);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Weight Check-In History
  const [weightLogs, setWeightLogs] = useState<WeightLogEntry[]>([]);
  const [newWeightKg, setNewWeightKg] = useState("");
  const [newWeightDate, setNewWeightDate] = useState(() => todayISO());
  const [newWeightNotes, setNewWeightNotes] = useState("");

  const loadWeightLogs = useCallback(async (memberId: string) => {
    const res = await fetch(`/api/weight-logs?memberId=${encodeURIComponent(memberId)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      setWeightLogs((await res.json()).logs || []);
    }
  }, []);

  useEffect(() => {
    if (!activeMember) return;
    setName(activeMember.name);
    setSex(activeMember.sex);
    setBirthYear(activeMember.birthYear);
    setHeightCm(activeMember.heightCm);
    setWeightKg(activeMember.weightKg);
    setNewWeightKg(String(activeMember.weightKg));
    setActivityLevel(activeMember.activityLevel);
    setGoalType(activeMember.goalType);
    setGoalDeltaKcal(activeMember.goalDeltaKcal);
    setManualTargetOverride(activeMember.manualTargetOverride);
    setDailyKcalTarget(activeMember.dailyKcalTarget);
    setDietType(activeMember.dietType);
    setAllergiesText(activeMember.allergies.join(", "));
    setDislikesText(activeMember.dislikes.join(", "));
    setDietaryNotes(activeMember.dietaryNotes || "");
    setFastingEnabled(activeMember.fastingEnabled);
    setFastingPreset(activeMember.fastingPreset);
    setEatingWindowStart(activeMember.eatingWindowStart);
    setEatingWindowEnd(activeMember.eatingWindowEnd);
    setMealSlots(activeMember.defaultMealSlots || []);
    loadWeightLogs(activeMember.id);
  }, [activeMember, loadWeightLogs]);

  async function addWeightLog() {
    if (!activeMember || !Number(newWeightKg)) return;
    const res = await fetch("/api/weight-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        date: newWeightDate,
        weightKg: Number(newWeightKg),
        notes: newWeightNotes.trim() || null,
      }),
    });
    if (res.ok) {
      setNewWeightNotes("");
      loadWeightLogs(activeMember.id);
    }
  }

  async function deleteWeightLog(id: string) {
    if (!activeMember) return;
    await fetch(`/api/weight-logs?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    loadWeightLogs(activeMember.id);
  }

  async function syncLatestWeightToTdee(latestKg: number) {
    if (!activeMember) return;
    setWeightKg(latestKg);
    const nextTdee = calculateTdee({
      sex,
      birthYear,
      heightCm,
      weightKg: latestKg,
      activityLevel,
      goalType,
      goalDeltaKcal,
    });
    const res = await fetch(`/api/members/${activeMember.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        weightKg: latestKg,
        manualTargetOverride: false,
        dailyKcalTarget: nextTdee.recommendedTarget,
      }),
    });
    if (res.ok) {
      await refreshAuth();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    }
  }

  const latestWeightLog = weightLogs.length > 0 ? weightLogs[weightLogs.length - 1] : null;
  const firstWeightLog = weightLogs.length > 0 ? weightLogs[0] : null;
  const weightDelta =
    latestWeightLog && firstWeightLog && weightLogs.length >= 2
      ? Math.round((latestWeightLog.weightKg - firstWeightLog.weightKg) * 10) / 10
      : null;

  const tdee = useMemo(
    () =>
      calculateTdee({
        sex,
        birthYear,
        heightCm,
        weightKg,
        activityLevel,
        goalType,
        goalDeltaKcal,
      }),
    [sex, birthYear, heightCm, weightKg, activityLevel, goalType, goalDeltaKcal]
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMember) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await fetch(`/api/members/${activeMember.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          sex,
          birthYear: Number(birthYear),
          heightCm: Number(heightCm),
          weightKg: Number(weightKg),
          activityLevel,
          goalType,
          goalDeltaKcal: Number(goalDeltaKcal),
          manualTargetOverride,
          dailyKcalTarget: manualTargetOverride
            ? Number(dailyKcalTarget)
            : tdee.recommendedTarget,
          dietType,
          allergies: allergiesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          dislikes: dislikesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          dietaryNotes,
          fastingEnabled,
          fastingPreset,
          eatingWindowStart,
          eatingWindowEnd,
          defaultMealSlots: mealSlots.filter((s) => s.label.trim()),
        }),
      });
      if (res.ok) {
        await refreshAuth();
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 3000);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      {activeMember && (
        <form onSubmit={handleSave} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-stone-900">
                Profile, TDEE & Eating Window — {activeMember.name}
              </h2>
              <p className="text-sm text-stone-500">
                Customize calorie targets, dietary restrictions, and timed eating windows.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savedNotice ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {savedNotice ? "Saved!" : saving ? "Saving..." : "Save Profile"}
            </button>
          </div>

          {/* TDEE & CALORIE CALCULATOR */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
              <Flame className="h-5 w-5 text-teal-700" />
              Calorie & TDEE Calculator (Mifflin-St Jeor)
            </h3>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">Sex</label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as Sex)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Neutral</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Birth Year
                </label>
                <input
                  type="number"
                  value={birthYear}
                  onChange={(e) => setBirthYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Height (cm)
                </label>
                <input
                  type="number"
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Activity Level
                </label>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">Goal</label>
                <select
                  value={goalType}
                  onChange={(e) => {
                    const g = e.target.value as GoalType;
                    setGoalType(g);
                    setGoalDeltaKcal(g === "LOSE" ? -400 : g === "GAIN" ? 300 : 0);
                  }}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="LOSE">Lose weight (Calorie Deficit)</option>
                  <option value="MAINTAIN">Maintain weight</option>
                  <option value="GAIN">Gain weight (Calorie Surplus)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Daily Deficit / Surplus (kcal)
                </label>
                <input
                  type="number"
                  step="50"
                  disabled={goalType === "MAINTAIN"}
                  value={goalDeltaKcal}
                  onChange={(e) => setGoalDeltaKcal(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono disabled:bg-stone-100"
                />
              </div>
            </div>

            <div className="grid gap-3 rounded-2xl bg-teal-50 p-4 sm:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold uppercase text-teal-700">BMR</p>
                <p className="font-mono text-xl font-bold text-teal-950">{tdee.bmr} kcal</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-teal-700">
                  Maintenance (TDEE)
                </p>
                <p className="font-mono text-xl font-bold text-teal-950">{tdee.tdee} kcal</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-teal-700">
                  Calculated Daily Target
                </p>
                <p className="font-mono text-xl font-bold text-teal-800">
                  {tdee.recommendedTarget} kcal
                </p>
              </div>
            </div>

            {tdee.belowSafeFloor && !manualTargetOverride && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Calculated target is below typical adult minimum guidelines. Consider a gentler deficit.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={manualTargetOverride}
                  onChange={(e) => setManualTargetOverride(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                Override daily calorie target manually
              </label>
              {manualTargetOverride && (
                <input
                  type="number"
                  min={600}
                  max={8000}
                  value={dailyKcalTarget}
                  onChange={(e) => setDailyKcalTarget(Number(e.target.value))}
                  className="w-32 rounded-xl border border-stone-300 px-3 py-1.5 font-mono text-sm font-bold"
                />
              )}
            </div>
          </section>

          {/* WEIGHT CHECK-IN HISTORY & TREND */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
                <Scale className="h-5 w-5 text-teal-700" />
                Weight Check-In History
              </h3>
              {weightDelta !== null && (
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                    weightDelta <= 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                  }`}
                >
                  Change: {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg
                </span>
              )}
            </div>

            {latestWeightLog && Math.abs(latestWeightLog.weightKg - activeMember.weightKg) >= 0.2 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs text-teal-900">
                <span>
                  Latest weigh-in is <strong>{latestWeightLog.weightKg} kg</strong> (profile is{" "}
                  {activeMember.weightKg} kg). Refresh your TDEE target?
                </span>
                <button
                  type="button"
                  onClick={() => syncLatestWeightToTdee(latestWeightLog.weightKg)}
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Update Weight & TDEE
                </button>
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-12">
              <input
                type="date"
                value={newWeightDate}
                onChange={(e) => setNewWeightDate(e.target.value)}
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm sm:col-span-3"
              />
              <input
                type="number"
                step="0.1"
                min="8"
                max="300"
                value={newWeightKg}
                onChange={(e) => setNewWeightKg(e.target.value)}
                placeholder="Weight (kg)"
                className="rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm sm:col-span-3"
              />
              <input
                type="text"
                value={newWeightNotes}
                onChange={(e) => setNewWeightNotes(e.target.value)}
                placeholder="Optional note (e.g. morning weigh-in)"
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm sm:col-span-4"
              />
              <button
                type="button"
                onClick={addWeightLog}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-stone-900 px-3 py-2 text-sm font-semibold text-white hover:bg-stone-800 sm:col-span-2"
              >
                <Plus className="h-4 w-4" />
                Log
              </button>
            </div>

            <WeightChart logs={weightLogs} goalType={goalType} />

            {weightLogs.length > 0 && (
              <div className="max-h-40 overflow-y-auto divide-y divide-stone-100 rounded-xl border border-stone-200">
                {[...weightLogs].reverse().map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-3.5 py-2 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-stone-700">{l.date}</span>
                      <span className="ml-3 font-mono font-bold text-teal-800">
                        {l.weightKg} kg
                      </span>
                      {l.notes && <span className="ml-2 text-stone-500">· {l.notes}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteWeightLog(l.id)}
                      className="text-stone-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* DIETARY PROFILE */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
              <Utensils className="h-5 w-5 text-teal-700" />
              Bespoke Dietary Profile
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Diet Type
                </label>
                <select
                  value={dietType}
                  onChange={(e) => setDietType(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {DIET_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Allergies (comma-separated)
                </label>
                <input
                  type="text"
                  value={allergiesText}
                  onChange={(e) => setAllergiesText(e.target.value)}
                  placeholder="e.g. peanuts, shellfish, dairy"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Disliked Ingredients (comma-separated)
                </label>
                <input
                  type="text"
                  value={dislikesText}
                  onChange={(e) => setDislikesText(e.target.value)}
                  placeholder="e.g. mushrooms, olives"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Dietary Notes
              </label>
              <textarea
                rows={2}
                value={dietaryNotes}
                onChange={(e) => setDietaryNotes(e.target.value)}
                placeholder="Any personal goals, preferences, or medical notes..."
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </section>

          {/* TIMED EATING & FASTING WINDOW */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
                <Clock className="h-5 w-5 text-teal-700" />
                Timed Eating & Intermittent Fasting Window
              </h3>
              <label className="flex items-center gap-2 text-sm font-semibold text-stone-800">
                <input
                  type="checkbox"
                  checked={fastingEnabled}
                  onChange={(e) => setFastingEnabled(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                Enable Eating Window Countdown
              </label>
            </div>

            {fastingEnabled && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Fasting Preset
                  </label>
                  <select
                    value={fastingPreset}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFastingPreset(val);
                      if (val !== "CUSTOM" && FASTING_PRESETS[val]) {
                        setEatingWindowStart(FASTING_PRESETS[val].start);
                        setEatingWindowEnd(FASTING_PRESETS[val].end);
                      }
                    }}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(FASTING_PRESETS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Eating Window Starts
                  </label>
                  <input
                    type="time"
                    value={eatingWindowStart}
                    onChange={(e) => {
                      setEatingWindowStart(e.target.value);
                      setFastingPreset("CUSTOM");
                    }}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Eating Window Ends
                  </label>
                  <input
                    type="time"
                    value={eatingWindowEnd}
                    onChange={(e) => {
                      setEatingWindowEnd(e.target.value);
                      setFastingPreset("CUSTOM");
                    }}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {/* Default Meal Slots */}
            <div className="border-t border-stone-100 pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Default Meal Slots
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setMealSlots((prev) => [...prev, { label: "Snack", time: "16:00" }])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Slot
                </button>
              </div>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {mealSlots.map((slot, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={slot.label}
                      onChange={(e) =>
                        setMealSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s))
                        )
                      }
                      className="flex-1 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
                    />
                    <input
                      type="time"
                      value={slot.time}
                      onChange={(e) =>
                        setMealSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, time: e.target.value } : s))
                        )
                      }
                      className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setMealSlots((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-stone-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </form>
      )}
    </AppShell>
  );
}
