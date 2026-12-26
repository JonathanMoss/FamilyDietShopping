"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  Carrot,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Coffee,
  Copy,
  Droplets,
  Flame,
  Minus,
  Pencil,
  Plus,
  Scale,
  ShoppingCart,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
  Wine,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { FastingBanner } from "@/components/FastingBanner";
import { QuickPlateModal } from "@/components/QuickPlateModal";
import { WeightChart, type WeightPoint } from "@/components/WeightChart";
import {
  addDaysISO,
  formatShortDay,
  getWeekDates,
  getWeekStartISO,
  todayISO,
} from "@/lib/dates";
import type { HydratedFood, HydratedRecipe } from "@/lib/server/recipes";
import type { HydratedScheduledMeal } from "@/lib/server/schedule";

function currentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const { activeMember } = useApp();
  const [today] = useState(() => todayISO());
  const [selectedDate, setSelectedDate] = useState(() => todayISO());
  const [weekMeals, setWeekMeals] = useState<HydratedScheduledMeal[]>([]);
  const [goToCombos, setGoToCombos] = useState<HydratedRecipe[]>([]);
  const [foods, setFoods] = useState<HydratedFood[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightPoint[]>([]);
  const [waterGlasses, setWaterGlasses] = useState(0);
  const [waterGoal, setWaterGoal] = useState(8);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  // Modals
  const [plateOpen, setPlateOpen] = useState(false);
  const [adHocOpen, setAdHocOpen] = useState(false);
  const [adHocDate, setAdHocDate] = useState(() => todayISO());
  const [adHocTitle, setAdHocTitle] = useState("");
  const [adHocKcal, setAdHocKcal] = useState("850");
  const [adHocTime, setAdHocTime] = useState(() => currentTimeHHMM());
  const [adHocSlot, setAdHocSlot] = useState("Dinner (Eating Out)");
  const [adHocReplaceId, setAdHocReplaceId] = useState("");
  const [adHocNotes, setAdHocNotes] = useState("");
  const [adHocDateMeals, setAdHocDateMeals] = useState<HydratedScheduledMeal[]>([]);

  // Unplanned Snack/Drink inside Beverage & Snack Bank
  const [unplannedOpen, setUnplannedOpen] = useState(false);
  const [unplannedTitle, setUnplannedTitle] = useState("");
  const [unplannedKcal, setUnplannedKcal] = useState("150");

  // Inline time override state (any meal on the day's timeline)
  const [editingTimeMealId, setEditingTimeMealId] = useState<string | null>(null);
  const [editingTimeValue, setEditingTimeValue] = useState("12:00");

  // Inline edit state for ad-hoc / custom meals (update title, calories, time, date anytime)
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editKcal, setEditKcal] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editDate, setEditDate] = useState("");

  const weekStart = getWeekStartISO(selectedDate);
  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const weekEnd = weekDates[6];
  const isViewingToday = selectedDate === today;

  const loadSchedule = useCallback(async () => {
    if (!activeMember) return;
    setLoading(true);
    try {
      const [sRes, rRes, fRes, hRes, wRes] = await Promise.all([
        fetch(
          `/api/schedule?memberId=${encodeURIComponent(activeMember.id)}&startDate=${weekStart}&endDate=${weekEnd}`,
          { cache: "no-store" }
        ),
        fetch("/api/recipes", { cache: "no-store" }),
        fetch("/api/foods", { cache: "no-store" }),
        fetch(
          `/api/hydration?memberId=${encodeURIComponent(activeMember.id)}&date=${selectedDate}`,
          { cache: "no-store" }
        ),
        fetch(`/api/weight-logs?memberId=${encodeURIComponent(activeMember.id)}`, {
          cache: "no-store",
        }),
      ]);
      if (sRes.ok) setWeekMeals((await sRes.json()).meals || []);
      if (rRes.ok) {
        const rData = await rRes.json();
        setGoToCombos(
          ((rData.recipes || []) as HydratedRecipe[]).filter((r) => r.kind !== "MEAL")
        );
      }
      if (fRes.ok) setFoods((await fRes.json()).foods || []);
      if (hRes.ok) {
        const hData = await hRes.json();
        setWaterGlasses(hData.waterGlasses ?? 0);
        setWaterGoal(hData.waterGoal ?? 8);
      }
      if (wRes.ok) setWeightLogs((await wRes.json()).logs || []);
    } finally {
      setLoading(false);
    }
  }, [activeMember, weekStart, weekEnd, selectedDate]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  // Keep the "Replace a planned meal?" list synced when changing date inside the Eating Out modal
  useEffect(() => {
    if (!adHocOpen || !activeMember) return;
    let cancelled = false;
    fetch(
      `/api/schedule?memberId=${encodeURIComponent(activeMember.id)}&startDate=${adHocDate}&endDate=${adHocDate}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : { meals: [] }))
      .then((d) => {
        if (!cancelled) {
          setAdHocDateMeals(
            ((d.meals || []) as HydratedScheduledMeal[]).filter((m) => !m.isCounterTally)
          );
          setAdHocReplaceId("");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [adHocOpen, adHocDate, activeMember]);

  // Split Selected Day's entries cleanly: Main Meal Timeline vs Beverage/Snack Bank Counter Tallies
  const todayAllEntries = useMemo(
    () => weekMeals.filter((m) => m.date === selectedDate),
    [weekMeals, selectedDate]
  );
  const todayTimelineMeals = useMemo(
    () =>
      todayAllEntries
        .filter((m) => !m.isCounterTally)
        .sort((a, b) => a.mealTime.localeCompare(b.mealTime)),
    [todayAllEntries]
  );
  const todayCounterTallies = useMemo(
    () => todayAllEntries.filter((m) => m.isCounterTally),
    [todayAllEntries]
  );

  // Tally lookup by recipeId for the Beverage & Snack Bank counters
  const tallyByRecipeId = useMemo(() => {
    const map = new Map<string, HydratedScheduledMeal>();
    for (const t of todayCounterTallies) {
      if (t.recipeId) map.set(t.recipeId, t);
    }
    return map;
  }, [todayCounterTallies]);

  const unplannedBankItems = useMemo(
    () => todayCounterTallies.filter((t) => !t.recipeId),
    [todayCounterTallies]
  );

  // Calorie calculations
  const target = activeMember?.dailyKcalTarget || 2000;
  const mainMealsKcal = todayTimelineMeals.reduce((sum, m) => sum + m.kcal, 0);
  const bankUsedKcal = todayCounterTallies.reduce((sum, m) => sum + m.kcal, 0);
  const plannedToday = mainMealsKcal + bankUsedKcal;
  const eatenToday = todayAllEntries
    .filter((m) => m.isCompleted)
    .reduce((sum, m) => sum + m.kcal, 0);
  const remaining = target - plannedToday;
  const pct = Math.min(100, Math.round((plannedToday / Math.max(1, target)) * 100));

  // Auto-calculated Beverage & Snack Bank: Target - Main Meals = Allowance; Allowance - Used = Available
  const bankAllowance = Math.max(0, target - mainMealsKcal);
  const bankAvailable = target - mainMealsKcal - bankUsedKcal;
  const bankPct =
    bankAllowance > 0
      ? Math.min(100, Math.round((bankUsedKcal / bankAllowance) * 100))
      : bankUsedKcal > 0
        ? 100
        : 0;

  // 7-day Calorie Balance & Calorie Bank
  const dailyTotals = useMemo(() => {
    return weekDates.map((d) => {
      const dayKcal = weekMeals
        .filter((m) => m.date === d)
        .reduce((sum, m) => sum + m.kcal, 0);
      return {
        date: d,
        shortLabel: formatShortDay(d).split(" ")[0],
        kcal: dayKcal,
      };
    });
  }, [weekDates, weekMeals]);

  const plannedDays = dailyTotals.filter((d) => d.kcal > 0);
  const weekPlannedKcal = plannedDays.reduce((s, d) => s + d.kcal, 0);
  const weekBankOnPlannedDays = plannedDays.length * target - weekPlannedKcal;
  const weekAvg =
    plannedDays.length > 0 ? Math.round(weekPlannedKcal / plannedDays.length) : 0;
  const maxBarKcal = Math.max(target * 1.15, ...dailyTotals.map((d) => d.kcal), 1000);

  // UK Alcohol Units (Today & This Week — includes +1 counter tallies automatically!)
  const todayUnits =
    Math.round(todayAllEntries.reduce((s, m) => s + (m.alcoholUnits || 0), 0) * 10) / 10;
  const weekUnits =
    Math.round(weekMeals.reduce((s, m) => s + (m.alcoholUnits || 0), 0) * 10) / 10;

  async function updateWater(nextGlasses: number) {
    if (!activeMember) return;
    const clamped = Math.max(0, Math.min(30, nextGlasses));
    setWaterGlasses(clamped);
    await fetch("/api/hydration", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        date: selectedDate,
        waterGlasses: clamped,
        waterGoal,
      }),
    });
  }

  async function copyYesterday() {
    if (!activeMember) return;
    const prevDay = addDaysISO(selectedDate, -1);
    const res = await fetch("/api/schedule/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        sourceStartDate: prevDay,
        sourceEndDate: prevDay,
        targetStartDate: selectedDate,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setNotice(
        d.copied > 0
          ? `Copied ${d.copied} meal${d.copied === 1 ? "" : "s"} from ${formatShortDay(prevDay)} onto ${formatShortDay(selectedDate)}.`
          : `No meals found on ${formatShortDay(prevDay)} to copy.`
      );
      setTimeout(() => setNotice(""), 4000);
      loadSchedule();
    }
  }

  async function adjustDrinkSnackTally(recipeId: string, delta: 1 | -1) {
    if (!activeMember) return;
    const res = await fetch("/api/schedule/tally", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        date: selectedDate,
        recipeId,
        delta,
      }),
    });
    if (res.ok) loadSchedule();
  }

  async function submitAdHocMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMember || !adHocTitle.trim()) return;
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        date: adHocDate,
        mealTime: adHocTime,
        slotLabel: adHocSlot,
        customTitle: adHocTitle.trim(),
        customKcal: Math.max(0, Number(adHocKcal) || 0),
        isAdHoc: true,
        replaceScheduledMealId: adHocReplaceId || null,
        notes: adHocNotes.trim() || null,
      }),
    });
    if (res.ok) {
      const loggedDate = adHocDate;
      setAdHocTitle("");
      setAdHocKcal("850");
      setAdHocReplaceId("");
      setAdHocNotes("");
      setAdHocOpen(false);
      if (loggedDate !== selectedDate) {
        setSelectedDate(loggedDate);
      } else {
        loadSchedule();
      }
    }
  }

  async function addUnplannedBankItem(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMember || !unplannedTitle.trim()) return;
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        date: selectedDate,
        mealTime: currentTimeHHMM(),
        slotLabel: "Snack / Drink",
        customTitle: unplannedTitle.trim(),
        customKcal: Math.max(0, Number(unplannedKcal) || 0),
        isCounterTally: true,
        isAdHoc: true,
      }),
    });
    if (res.ok) {
      setUnplannedTitle("");
      setUnplannedKcal("150");
      setUnplannedOpen(false);
      loadSchedule();
    }
  }

  async function saveInlineTime(mealId: string, nextTime: string) {
    setEditingTimeMealId(null);
    if (!/^\d{2}:\d{2}$/.test(nextTime)) return;
    await fetch(`/api/schedule/${mealId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mealTime: nextTime }),
    });
    loadSchedule();
  }

  function startEditingCustomMeal(meal: HydratedScheduledMeal) {
    setEditingMealId(meal.id);
    setEditTitle(meal.title);
    setEditKcal(String(meal.kcal));
    setEditTime(meal.mealTime);
    setEditDate(meal.date);
  }

  async function saveCustomMealEdits(e: React.FormEvent, meal: HydratedScheduledMeal) {
    e.preventDefault();
    const payload: Record<string, unknown> = {};
    if (editTitle.trim()) payload.customTitle = editTitle.trim();
    if (!meal.recipeId && !meal.foodId) {
      payload.customKcal = Math.max(0, Number(editKcal) || 0);
    }
    if (/^\d{2}:\d{2}$/.test(editTime)) {
      payload.mealTime = editTime;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(editDate)) {
      payload.date = editDate;
    }
    await fetch(`/api/schedule/${meal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setEditingMealId(null);
    loadSchedule();
  }

  async function adjustPortion(meal: HydratedScheduledMeal, delta: number) {
    if (meal.recipeId) {
      const next = Math.max(0.25, Math.round((meal.portionMultiplier + delta * 0.25) * 100) / 100);
      await fetch(`/api/schedule/${meal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portionMultiplier: next }),
      });
      loadSchedule();
    } else if (meal.foodId) {
      const isNamed = meal.portionUnit === "portion" || meal.portionUnit === "piece";
      const step = isNamed ? 0.5 : 25;
      const current = meal.portionAmount ?? 100;
      const next = Math.max(isNamed ? 0.5 : 10, Math.round((current + delta * step) * 10) / 10);
      await fetch(`/api/schedule/${meal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portionAmount: next }),
      });
      loadSchedule();
    }
  }

  async function toggleCompleted(meal: HydratedScheduledMeal) {
    await fetch(`/api/schedule/${meal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isCompleted: !meal.isCompleted }),
    });
    loadSchedule();
  }

  async function deleteMeal(id: string) {
    await fetch(`/api/schedule/${id}`, { method: "DELETE" });
    loadSchedule();
  }

  return (
    <AppShell>
      {activeMember && (
        <div className="space-y-5">
          {/* Header with Flexible Day Navigator (Yesterday / Any Date / Today / Tomorrow) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(addDaysISO(selectedDate, -1))}
                    aria-label="Previous day"
                    className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <input
                    type="date"
                    aria-label="Select date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                    className="bg-transparent px-1.5 py-1 text-sm font-bold text-stone-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDate(addDaysISO(selectedDate, 1))}
                    aria-label="Next day"
                    className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="text-xl font-bold text-stone-900">
                  {selectedDate === today
                    ? "Today"
                    : selectedDate === addDaysISO(today, -1)
                      ? "Yesterday"
                      : selectedDate === addDaysISO(today, 1)
                        ? "Tomorrow"
                        : formatShortDay(selectedDate)}
                </h2>

                {!isViewingToday && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(today)}
                    className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    Jump to Today
                  </button>
                )}
              </div>
              <p className="mt-1 text-sm text-stone-500">
                {activeMember.name} · {formatShortDay(selectedDate)} · Target {target} kcal/day
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setAdHocDate(selectedDate);
                  setAdHocTime(isViewingToday ? currentTimeHHMM() : "19:00");
                  setAdHocReplaceId("");
                  setAdHocOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Store className="h-3.5 w-3.5" />
                Eating Out / Ad-Hoc
              </button>
              <button
                type="button"
                onClick={() => setPlateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100"
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                Quick Plate
              </button>
              <button
                type="button"
                onClick={copyYesterday}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Prev Day
              </button>
              <Link
                href="/schedule"
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Plan Week
              </Link>
            </div>
          </div>

          {notice && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-800">
              {notice}
            </div>
          )}

          {/* Live Fasting / Eating Window */}
          <FastingBanner member={activeMember} />

          {/* Calorie Budget + 7-Day Calorie Bank Chart */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-stone-700">
                  <Flame className="h-4 w-4 text-teal-700" />
                  Daily Calorie Budget
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    remaining >= 0
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {remaining >= 0
                    ? `${remaining} kcal remaining`
                    : `${Math.abs(remaining)} kcal over`}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-stone-900">
                  {plannedToday}
                </span>
                <span className="text-sm text-stone-500">/ {target} kcal total</span>
                <span className="ml-auto text-xs text-stone-500">
                  Meals: <strong>{mainMealsKcal}</strong> · Drinks/Snacks:{" "}
                  <strong>{bankUsedKcal}</strong>
                  {eatenToday > 0 ? ` · Eaten: ${eatenToday}` : ""}
                </span>
              </div>

              <div className="h-3 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    remaining < 0 ? "bg-red-500" : "bg-teal-600"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* 7-Day Calorie Balance Bar Chart & Bank */}
              <div className="border-t border-stone-100 pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-stone-500">
                    7-Day Calorie Balance (Avg: {weekAvg} kcal/day)
                  </span>
                  {plannedDays.length > 0 && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        weekBankOnPlannedDays >= 0
                          ? "bg-teal-50 text-teal-800"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {weekBankOnPlannedDays >= 0
                        ? `Calorie Bank: +${weekBankOnPlannedDays} kcal saved`
                        : `Weekly Balance: ${Math.abs(weekBankOnPlannedDays)} kcal over`}
                    </span>
                  )}
                </div>

                <div className="relative grid h-28 grid-cols-7 items-end gap-2 pt-4">
                  <div
                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-stone-400/70"
                    style={{
                      bottom: `${Math.min(92, Math.round((target / maxBarKcal) * 80) + 18)}%`,
                    }}
                  />
                  {dailyTotals.map((d) => {
                    const barPct =
                      d.kcal > 0 ? Math.max(8, Math.round((d.kcal / maxBarKcal) * 100)) : 0;
                    const over = d.kcal > target;
                    const isSelectedBar = d.date === selectedDate;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => setSelectedDate(d.date)}
                        title={`View ${formatShortDay(d.date)}`}
                        className="flex h-full flex-col items-center justify-end gap-1 rounded-lg hover:bg-stone-50"
                      >
                        <span className="font-mono text-[10px] text-stone-500">
                          {d.kcal > 0 ? d.kcal : ""}
                        </span>
                        <div
                          className={`flex h-16 w-full items-end justify-center rounded-md px-1 ${
                            isSelectedBar ? "bg-teal-50 ring-1 ring-teal-500" : "bg-stone-100/80"
                          }`}
                        >
                          <div
                            className={`w-full rounded-t-md transition-all ${
                              over
                                ? "bg-red-400"
                                : isSelectedBar
                                  ? "bg-teal-700"
                                  : "bg-teal-500/80"
                            }`}
                            style={{ height: `${barPct}%` }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            isSelectedBar ? "text-teal-800 underline" : "text-stone-500"
                          }`}
                        >
                          {d.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Water & UK Alcohol Units Column */}
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-700">
                    <Droplets className="h-4 w-4" />
                    Water Today
                  </span>
                  <span className="font-mono text-xs font-semibold text-stone-500">
                    {(waterGlasses * 0.25).toFixed(2)} L / {(waterGoal * 0.25).toFixed(1)} L
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => updateWater(waterGlasses - 1)}
                    aria-label="Remove glass of water"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <div className="text-center">
                    <span className="font-mono text-2xl font-bold text-stone-900">
                      {waterGlasses}
                    </span>
                    <span className="text-xs text-stone-500"> / {waterGoal} glasses</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateWater(waterGlasses + 1)}
                    aria-label="Add glass of water"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white hover:bg-sky-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-8 gap-1">
                  {Array.from({ length: waterGoal }, (_, i) => (
                    <div
                      key={i}
                      className={`h-2 rounded-full ${
                        i < waterGlasses ? "bg-sky-500" : "bg-stone-100"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-purple-700">
                      <Wine className="h-4 w-4" />
                      UK Alcohol Units
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        weekUnits > 14
                          ? "bg-red-100 text-red-700"
                          : "bg-purple-50 text-purple-700"
                      }`}
                    >
                      Week: {weekUnits} / 14
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-stone-900">
                    {todayUnits}{" "}
                    <span className="font-sans text-xs font-normal text-stone-500">
                      units today
                    </span>
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className={`h-full rounded-full ${
                        weekUnits > 14 ? "bg-red-500" : "bg-purple-600"
                      }`}
                      style={{ width: `${Math.min(100, Math.round((weekUnits / 14) * 100))}%` }}
                    />
                  </div>
                </div>

                <Link
                  href="/shopping"
                  className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  Open Family Shopping List
                </Link>
              </div>
            </div>
          </div>

          {/* Compact Weight Progress Card on Today Dashboard */}
          {weightLogs.length > 0 && (
            <section className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-stone-900">
                  <Scale className="h-4 w-4 text-teal-700" />
                  Weight Trend — {weightLogs[weightLogs.length - 1].weightKg.toFixed(1)} kg
                </h3>
                <Link
                  href="/profile"
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Log weigh-in &amp; full graph →
                </Link>
              </div>
              <WeightChart
                logs={weightLogs}
                goalType={activeMember.goalType}
                compact
              />
            </section>
          )}

          {/* BEVERAGE & SNACK BANK (+1 / -1 Dedicated Today Counter Panel) */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
                  <Coffee className="h-5 w-5 text-teal-700" />
                  Beverage &amp; Snack Bank
                </h3>
                <p className="text-xs text-stone-500">
                  Tap <strong>+1</strong> each time you have a brew, drink, or snack — keeps your Meal Timeline clean while updating calories, UK alcohol units &amp; shopping list.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUnplannedOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Unplanned Snack / Drink
                </button>
                <Link
                  href="/recipes?tab=combos"
                  className="rounded-xl bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                >
                  Manage Go-Tos →
                </Link>
              </div>
            </div>

            {/* Auto-Calculated Calories Available Bar */}
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-stone-600">
                  Allowance after Main Meals:{" "}
                  <strong className="font-mono text-stone-900">{bankAllowance} kcal</strong> · Used
                  today: <strong className="font-mono text-teal-800">{bankUsedKcal} kcal</strong>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                    bankAvailable >= 0
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {bankAvailable >= 0
                    ? `${bankAvailable} kcal available`
                    : `${Math.abs(bankAvailable)} kcal over`}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    bankAvailable < 0 ? "bg-red-500" : "bg-teal-600"
                  }`}
                  style={{ width: `${bankPct}%` }}
                />
              </div>
            </div>

            {/* Inline Unplanned Snack/Drink Form */}
            {unplannedOpen && (
              <form
                onSubmit={addUnplannedBankItem}
                className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 sm:grid-cols-12"
              >
                <input
                  type="text"
                  required
                  value={unplannedTitle}
                  onChange={(e) => setUnplannedTitle(e.target.value)}
                  placeholder="e.g. Digestive biscuit, Pint at pub, Flat white..."
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs sm:col-span-6"
                />
                <input
                  type="number"
                  required
                  min="0"
                  value={unplannedKcal}
                  onChange={(e) => setUnplannedKcal(e.target.value)}
                  placeholder="kcal"
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-mono text-xs sm:col-span-3"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 sm:col-span-3"
                >
                  Add to Bank
                </button>
              </form>
            )}

            {/* +1 / -1 Counter Grid for Go-To Drinks & Snacks */}
            {goToCombos.length === 0 && unplannedBankItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 p-5 text-center">
                <p className="text-xs text-stone-600">
                  No saved go-to drinks or snacks yet. Build your regulars (like decaf brew, tea with milk, double JD &amp; Pepsi Max, or celery &amp; carrots) in{" "}
                  <Link href="/recipes?tab=combos" className="font-semibold text-teal-700 underline">
                    Drinks &amp; Snacks
                  </Link>{" "}
                  to tap <strong>+1</strong> here anytime.
                </p>
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {goToCombos.map((item) => {
                  const tally = tallyByRecipeId.get(item.id);
                  const count = tally ? Math.round(tally.portionMultiplier) : 0;
                  const totalItemKcal = tally ? tally.kcal : 0;
                  const totalItemUnits = tally ? tally.alcoholUnits : 0;

                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition-colors ${
                        count > 0
                          ? "border-teal-300 bg-teal-50/40"
                          : "border-stone-200 bg-stone-50/50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {item.kind === "BEVERAGE" && (
                            <Coffee className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                          )}
                          {item.kind === "ALCOHOL" && (
                            <Wine className="h-3.5 w-3.5 shrink-0 text-purple-700" />
                          )}
                          {item.kind === "SNACK" && (
                            <Carrot className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          )}
                          <p className="truncate text-xs font-bold text-stone-900">{item.title}</p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          {item.kcalPerServing} kcal each
                          {count > 0 && (
                            <span className="ml-1.5 font-mono font-bold text-teal-800">
                              · {totalItemKcal} kcal
                            </span>
                          )}
                          {totalItemUnits > 0 && (
                            <span className="ml-1.5 font-mono font-semibold text-purple-700">
                              · {totalItemUnits}u
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => adjustDrinkSnackTally(item.id, -1)}
                          disabled={count === 0}
                          aria-label={`Remove one ${item.title}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 disabled:opacity-30"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-bold text-stone-900">
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustDrinkSnackTally(item.id, 1)}
                          aria-label={`Add one ${item.title}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-700 text-white hover:bg-teal-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Unplanned Ad-Hoc Bank Items (editable kcal + delete) */}
                {unplannedBankItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/40 p-3"
                  >
                    {editingMealId === item.id ? (
                      <form
                        onSubmit={(e) => saveCustomMealEdits(e, item)}
                        className="flex w-full items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                        />
                        <input
                          type="number"
                          min="0"
                          value={editKcal}
                          onChange={(e) => setEditKcal(e.target.value)}
                          className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 font-mono text-xs"
                        />
                        <button
                          type="submit"
                          aria-label="Save"
                          className="rounded-lg bg-teal-700 p-1.5 text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                            Unplanned
                          </span>
                          <p className="mt-0.5 truncate text-xs font-bold text-stone-900">
                            {item.title}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-teal-800">
                            {item.kcal} kcal
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditingCustomMeal(item)}
                            aria-label="Edit calories"
                            className="rounded-lg p-1.5 text-stone-500 hover:bg-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMeal(item.id)}
                            aria-label="Remove item"
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Today's Main Meal Timeline (Inline Time Override + Inline Ad-Hoc Kcal Edit) */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Meal Timeline — {formatShortDay(selectedDate)}
                </h3>
                <p className="text-[11px] text-stone-400">
                  Tip: Tap any meal time to shift it for this day, or tap the calorie badge on an ad-hoc meal to update title, calories, date, or time.
                </p>
              </div>
              <Link href="/schedule" className="text-xs font-semibold text-teal-700 hover:underline">
                Full weekly planner →
              </Link>
            </div>

            {loading ? (
              <p className="mt-4 text-sm text-stone-500">Loading today&apos;s meals...</p>
            ) : todayTimelineMeals.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-stone-300 p-8 text-center">
                <p className="text-sm font-medium text-stone-700">No main meals scheduled for today yet.</p>
                <p className="mt-1 text-xs text-stone-500">
                  Log an unexpected meal out, build a Quick Plate, or copy yesterday&apos;s meals.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAdHocTime(currentTimeHHMM());
                      setAdHocOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                  >
                    <Store className="h-4 w-4" />
                    Log Eating Out / Ad-Hoc
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlateOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                  >
                    <UtensilsCrossed className="h-4 w-4" />
                    Build Quick Plate
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-stone-100">
                {todayTimelineMeals.map((meal) => {
                  const isCustomKcalMeal = !meal.recipeId && !meal.foodId;
                  return (
                    <div
                      key={meal.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      {editingMealId === meal.id ? (
                        <form
                          onSubmit={(e) => saveCustomMealEdits(e, meal)}
                          className="grid w-full gap-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3 sm:grid-cols-12"
                        >
                          <input
                            type="text"
                            required
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm sm:col-span-4"
                          />
                          <input
                            type="number"
                            required
                            min="0"
                            value={editKcal}
                            onChange={(e) => setEditKcal(e.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-sm sm:col-span-2"
                          />
                          <input
                            type="date"
                            required
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                          />
                          <input
                            type="time"
                            required
                            value={editTime}
                            onChange={(e) => setEditTime(e.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                          />
                          <div className="flex gap-1 sm:col-span-2">
                            <button
                              type="submit"
                              className="flex-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMealId(null)}
                              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs text-stone-600"
                            >
                              ×
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => toggleCompleted(meal)}
                              aria-label={meal.isCompleted ? "Mark not eaten" : "Mark eaten"}
                              className="mt-0.5 text-teal-700 hover:text-teal-800"
                            >
                              {meal.isCompleted ? (
                                <CheckCircle2 className="h-5 w-5" />
                              ) : (
                                <Circle className="h-5 w-5 text-stone-300" />
                              )}
                            </button>

                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {editingTimeMealId === meal.id ? (
                                  <input
                                    type="time"
                                    autoFocus
                                    value={editingTimeValue}
                                    onChange={(e) => setEditingTimeValue(e.target.value)}
                                    onBlur={() => saveInlineTime(meal.id, editingTimeValue)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        saveInlineTime(meal.id, editingTimeValue);
                                      } else if (e.key === "Escape") {
                                        setEditingTimeMealId(null);
                                      }
                                    }}
                                    className="rounded-md border border-teal-600 bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-stone-900"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    title="Tap to override meal time for today"
                                    onClick={() => {
                                      setEditingTimeMealId(meal.id);
                                      setEditingTimeValue(meal.mealTime);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 font-mono text-xs font-semibold text-stone-700 hover:bg-teal-100 hover:text-teal-900"
                                  >
                                    <Clock className="h-3 w-3" />
                                    {meal.mealTime}
                                  </button>
                                )}

                                <span className="text-xs font-medium text-stone-500">
                                  {meal.slotLabel}
                                </span>
                                {meal.isAdHoc && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                    <Store className="h-3 w-3" />
                                    Eating Out / Ad-Hoc
                                  </span>
                                )}
                                {meal.sharedMealId && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                                    <Users className="h-3 w-3" />
                                    Shared ({meal.portionMultiplier}×)
                                  </span>
                                )}
                                {meal.isLeftover && (
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    Leftovers
                                  </span>
                                )}
                                {meal.extraCookServings > 0 && (
                                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                    Batch (+{meal.extraCookServings} extra)
                                  </span>
                                )}
                                {meal.alcoholUnits > 0 && (
                                  <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                                    {meal.alcoholUnits} UK units
                                  </span>
                                )}
                              </div>

                              <p
                                className={`mt-1 text-sm font-semibold ${
                                  meal.isCompleted ? "text-stone-400 line-through" : "text-stone-900"
                                }`}
                              >
                                {meal.title}
                                {meal.brand && (
                                  <span className="ml-1.5 font-normal text-stone-500">
                                    ({meal.brand})
                                  </span>
                                )}
                              </p>

                              {meal.notes && (
                                <p className="text-xs text-stone-500">{meal.notes}</p>
                              )}
                              {meal.portionLabel && (
                                <p className="text-xs text-stone-500">Portion: {meal.portionLabel}</p>
                              )}
                              {!meal.portionLabel && meal.recipeId && meal.portionMultiplier !== 1 && (
                                <p className="text-xs text-stone-500">
                                  Portion scale: {meal.portionMultiplier}× serving
                                </p>
                              )}

                              {(meal.outsideEatingWindow ||
                                meal.allergyMatches.length > 0 ||
                                meal.dislikeMatches.length > 0) && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {meal.outsideEatingWindow && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                      <AlertTriangle className="h-3 w-3" />
                                      Outside eating window
                                    </span>
                                  )}
                                  {meal.allergyMatches.length > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                      <AlertTriangle className="h-3 w-3" />
                                      Allergy: {meal.allergyMatches.join(", ")}
                                    </span>
                                  )}
                                  {meal.dislikeMatches.length > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                                      Dislike: {meal.dislikeMatches.join(", ")}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {(meal.recipeId || meal.foodId) && (
                              <div className="flex items-center rounded-xl border border-stone-200 bg-stone-50 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => adjustPortion(meal, -1)}
                                  aria-label="Decrease portion"
                                  className="rounded-lg p-1 text-stone-600 hover:bg-white"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="px-2 font-mono text-xs font-semibold text-stone-700">
                                  {meal.recipeId
                                    ? `${meal.portionMultiplier}×`
                                    : `${meal.portionAmount ?? ""}${
                                        meal.portionUnit === "portion"
                                          ? "×"
                                          : meal.portionUnit || ""
                                      }`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustPortion(meal, 1)}
                                  aria-label="Increase portion"
                                  className="rounded-lg p-1 text-stone-600 hover:bg-white"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}

                            {isCustomKcalMeal ? (
                              <button
                                type="button"
                                title="Click to update title, calories, or time"
                                onClick={() => startEditingCustomMeal(meal)}
                                className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-sm font-bold text-teal-800 hover:bg-teal-100"
                              >
                                {meal.kcal} kcal
                                <Pencil className="h-3 w-3 text-teal-700" />
                              </button>
                            ) : (
                              <span className="rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-sm font-bold text-teal-800">
                                {meal.kcal} kcal
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => deleteMeal(meal.id)}
                              aria-label="Remove meal"
                              className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* EATING OUT / AD-HOC MEAL MODAL (Any Date: Yesterday / Today / Tomorrow / Custom) */}
      {adHocOpen && activeMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="h-5 w-5 text-amber-600" />
                <h3 className="text-lg font-bold text-stone-900">Log Eating Out / Ad-Hoc Meal</h3>
              </div>
              <button
                type="button"
                onClick={() => setAdHocOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Log retrospectively (past day), live today, or plan ahead for tomorrow for{" "}
              <strong>{activeMember.name}</strong>. Calories and time can be updated anytime.
            </p>

            <form onSubmit={submitAdHocMeal} className="mt-4 space-y-3.5">
              {/* Flexible Date Picker with Quick Yesterday / Today / Tomorrow Shortcuts */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-700">Date *</label>
                  <div className="flex gap-1">
                    {[
                      { label: "Yesterday", val: addDaysISO(today, -1) },
                      { label: "Today", val: today },
                      { label: "Tomorrow", val: addDaysISO(today, 1) },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setAdHocDate(preset.val)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          adHocDate === preset.val
                            ? "bg-teal-700 text-white"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={adHocDate}
                  onChange={(e) => setAdHocDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Meal / Restaurant / Takeaway *
                </label>
                <input
                  type="text"
                  required
                  value={adHocTitle}
                  onChange={(e) => setAdHocTitle(e.target.value)}
                  placeholder="e.g. Chinese Takeaway, Pub Lunch, Nando's"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Calories (kcal) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={adHocKcal}
                    onChange={(e) => setAdHocKcal(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Time</label>
                  <input
                    type="time"
                    required
                    value={adHocTime}
                    onChange={(e) => setAdHocTime(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Slot</label>
                  <input
                    type="text"
                    required
                    value={adHocSlot}
                    onChange={(e) => setAdHocSlot(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Optional Replace a Planned Meal on the Chosen Date */}
              {adHocDateMeals.length > 0 && (
                <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3">
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Replace a planned meal on {formatShortDay(adHocDate)}? (Optional)
                  </label>
                  <select
                    value={adHocReplaceId}
                    onChange={(e) => setAdHocReplaceId(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Keep all planned meals (add alongside)</option>
                    {adHocDateMeals.map((m) => (
                      <option key={m.id} value={m.id}>
                        Replace: {m.mealTime} {m.slotLabel} — {m.title} ({m.kcal} kcal)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={adHocNotes}
                  onChange={(e) => setAdHocNotes(e.target.value)}
                  placeholder="e.g. Sweet & sour chicken + egg fried rice"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAdHocOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  Log Meal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeMember && (
        <QuickPlateModal
          open={plateOpen}
          onClose={() => setPlateOpen(false)}
          memberId={activeMember.id}
          date={selectedDate}
          foods={foods}
          onSaved={loadSchedule}
        />
      )}
    </AppShell>
  );
}
