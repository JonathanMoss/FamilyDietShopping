export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return formatDateISO(new Date());
}

export function parseDateISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, days: number): string {
  const dt = parseDateISO(iso);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

export function getWeekStartISO(iso: string): string {
  const dt = parseDateISO(iso);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return formatDateISO(dt);
}

export function getWeekDates(weekStartISO: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysISO(weekStartISO, i));
}

export function formatShortDay(iso: string): string {
  const dt = parseDateISO(iso);
  return dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
