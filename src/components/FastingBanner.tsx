"use client";

import React, { useEffect, useState } from "react";
import { Clock, Flame, Moon } from "lucide-react";
import type { AuthMember } from "@/lib/auth";
import { formatCountdown, getFastingWindowStatus } from "@/lib/domain/schedule";

export function FastingBanner({ member }: { member: AuthMember }) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!member.fastingEnabled) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [member.fastingEnabled]);

  if (!member.fastingEnabled) {
    return (
      <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-500">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-stone-800">Flexible Eating Schedule</p>
            <p className="text-xs text-stone-500">
              Intermittent fasting window is turned off for {member.name}. Enable it in Profile & TDEE.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const status = getFastingWindowStatus({
    fastingEnabled: true,
    eatingWindowStart: member.eatingWindowStart,
    eatingWindowEnd: member.eatingWindowEnd,
    now,
  });

  const isEating = status.state === "EATING";

  return (
    <div
      className={`rounded-2xl border p-4 shadow-xs ${
        isEating
          ? "border-teal-200 bg-gradient-to-r from-teal-50 via-white to-emerald-50"
          : "border-amber-200 bg-gradient-to-r from-amber-50 via-white to-orange-50"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
              isEating ? "bg-teal-700 text-white" : "bg-amber-600 text-white"
            }`}
          >
            {isEating ? <Flame className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isEating ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"
                }`}
              >
                {isEating ? "Eating Window Open" : "Fasting Window Active"}
              </span>
              <span className="text-xs font-medium text-stone-500">
                {member.fastingPreset} ({member.eatingWindowStart} – {member.eatingWindowEnd})
              </span>
            </div>
            <p className="mt-1 text-xs text-stone-600">
              {isEating
                ? `Eating window closes at ${status.nextTransitionTime}`
                : `Next eating window opens at ${status.nextTransitionTime}`}
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
            Time Remaining
          </p>
          <p
            className={`font-mono text-xl font-bold tabular-nums ${
              isEating ? "text-teal-800" : "text-amber-800"
            }`}
          >
            {formatCountdown(status.secondsRemaining)}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200/70">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isEating ? "bg-teal-600" : "bg-amber-500"
            }`}
            style={{ width: `${status.progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
