export type SalesRangeMode = "today" | "week" | "month" | "date";

/**
 * PostgREST interpreta el primer `.` tras el operador como separador; milisegundos en ISO-8601
 * (`2026-05-01T04:00:00.000Z`) suelen provocar 400 "failed to parse filter".
 */
export function toIsoTimestampForPostgrest(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

export function endOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

export function getSalesReportingRange(mode: SalesRangeMode, selectedDate: string) {
  const now = new Date();
  if (mode === "today") {
    return { from: startOfDay(now), to: endOfDay(now) };
  }
  if (mode === "week") {
    const day = now.getDay();
    const diff = day === 0 ? 6 : day - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - diff);
    return { from: startOfDay(monday), to: endOfDay(now) };
  }
  if (mode === "month") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: startOfDay(first), to: endOfDay(now) };
  }
  const specific = selectedDate ? new Date(`${selectedDate}T12:00:00`) : now;
  return { from: startOfDay(specific), to: endOfDay(specific) };
}
