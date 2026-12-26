export interface FastingStatus {
  state: "EATING" | "FASTING" | "DISABLED";
  secondsRemaining: number;
  progressPercent: number;
  nextTransitionTime: string;
  eatingHours: number;
  fastingHours: number;
}

export const FASTING_PRESETS: Record<string, { label: string; start: string; end: string }> = {
  "16:8": { label: "16:8 (12:00 – 20:00)", start: "12:00", end: "20:00" },
  "14:10": { label: "14:10 (10:00 – 20:00)", start: "10:00", end: "20:00" },
  "18:6": { label: "18:6 (13:00 – 19:00)", start: "13:00", end: "19:00" },
  "20:4": { label: "20:4 (15:00 – 19:00)", start: "15:00", end: "19:00" },
  CUSTOM: { label: "Custom window", start: "12:00", end: "20:00" },
};

export function parseTimeToMinutes(timeStr: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return 0;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return h * 60 + m;
}

export function isTimeInsideWindow(
  mealTime: string,
  windowStart: string,
  windowEnd: string,
  fastingEnabled = true
): boolean {
  if (!fastingEnabled) return true;
  const mealMin = parseTimeToMinutes(mealTime);
  const startMin = parseTimeToMinutes(windowStart);
  const endMin = parseTimeToMinutes(windowEnd);

  if (startMin === endMin) return true;
  if (startMin < endMin) {
    return mealMin >= startMin && mealMin <= endMin;
  }
  // Overnight eating window (e.g. 20:00 -> 04:00)
  return mealMin >= startMin || mealMin <= endMin;
}

export function getFastingWindowStatus(params: {
  fastingEnabled: boolean;
  eatingWindowStart: string;
  eatingWindowEnd: string;
  now?: Date;
}): FastingStatus {
  if (!params.fastingEnabled) {
    return {
      state: "DISABLED",
      secondsRemaining: 0,
      progressPercent: 0,
      nextTransitionTime: "",
      eatingHours: 24,
      fastingHours: 0,
    };
  }

  const now = params.now ?? new Date();
  const startMin = parseTimeToMinutes(params.eatingWindowStart);
  const endMin = parseTimeToMinutes(params.eatingWindowEnd);
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const startSec = startMin * 60;
  const endSec = endMin * 60;
  const daySec = 24 * 3600;

  const eatingDurationSec =
    startSec < endSec ? endSec - startSec : daySec - startSec + endSec;
  const fastingDurationSec = Math.max(60, daySec - eatingDurationSec);

  const inEating =
    startSec < endSec
      ? nowSec >= startSec && nowSec < endSec
      : nowSec >= startSec || nowSec < endSec;

  if (inEating) {
    const elapsed =
      nowSec >= startSec ? nowSec - startSec : daySec - startSec + nowSec;
    const remaining = Math.max(0, eatingDurationSec - elapsed);
    const progress = eatingDurationSec > 0 ? Math.min(100, (elapsed / eatingDurationSec) * 100) : 0;
    return {
      state: "EATING",
      secondsRemaining: remaining,
      progressPercent: Math.round(progress * 10) / 10,
      nextTransitionTime: params.eatingWindowEnd,
      eatingHours: Math.round((eatingDurationSec / 3600) * 10) / 10,
      fastingHours: Math.round((fastingDurationSec / 3600) * 10) / 10,
    };
  }

  const elapsed =
    nowSec >= endSec ? nowSec - endSec : daySec - endSec + nowSec;
  const remaining = Math.max(0, fastingDurationSec - elapsed);
  const progress = fastingDurationSec > 0 ? Math.min(100, (elapsed / fastingDurationSec) * 100) : 0;

  return {
    state: "FASTING",
    secondsRemaining: remaining,
    progressPercent: Math.round(progress * 10) / 10,
    nextTransitionTime: params.eatingWindowStart,
    eatingHours: Math.round((eatingDurationSec / 3600) * 10) / 10,
    fastingHours: Math.round((fastingDurationSec / 3600) * 10) / 10,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  }
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

export function checkDietaryConflicts(params: {
  memberAllergies: string[];
  memberDislikes: string[];
  ingredientNames: string[];
  allergenTags: string[];
}): { allergyMatches: string[]; dislikeMatches: string[] } {
  const norm = (s: string) => s.trim().toLowerCase();
  const haystack = [
    ...params.ingredientNames.map(norm),
    ...params.allergenTags.map(norm),
  ].filter(Boolean);

  const allergyMatches = params.memberAllergies
    .map((a) => a.trim())
    .filter((a) => {
      const target = norm(a);
      return target.length > 0 && haystack.some((h) => h.includes(target) || target.includes(h));
    });

  const dislikeMatches = params.memberDislikes
    .map((d) => d.trim())
    .filter((d) => {
      const target = norm(d);
      return target.length > 0 && haystack.some((h) => h.includes(target));
    });

  return {
    allergyMatches: Array.from(new Set(allergyMatches)),
    dislikeMatches: Array.from(new Set(dislikeMatches)),
  };
}
