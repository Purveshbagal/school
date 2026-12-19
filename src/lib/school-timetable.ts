// Weekly class timetable (Admin → School Timetable, student app → School timetable).
// Pure helpers, shared by the admin form (client) and the server.

export const TIMETABLE_DAYS = [
  { day: 1, name: "Monday", short: "Mon" },
  { day: 2, name: "Tuesday", short: "Tue" },
  { day: 3, name: "Wednesday", short: "Wed" },
  { day: 4, name: "Thursday", short: "Thu" },
  { day: 5, name: "Friday", short: "Fri" },
  { day: 6, name: "Saturday", short: "Sat" },
] as const;

export type SlotKind = "PERIOD" | "BREAK";

export type Slot = {
  day: number;
  kind: SlotKind;
  subject: string | null;
  startTime: string;
  endTime: string;
  duration: number;
};

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_SLOTS_PER_DAY = 20;

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const fromMinutes = (total: number) => {
  const t = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

/** "13:30" → "1:30 PM". */
export function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** 45 → "45 min", 90 → "1 hr 30 min". */
export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** 1 (Monday) … 7 (Sunday) for a moment, in IST. */
export function istWeekday(t: number | Date = Date.now()): number {
  const name = new Date(t).toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", weekday: "short" });
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name) + 1;
}

/**
 * Checks the slots sent by the Set Timetable form. Returns them sorted by day and
 * start time, with end time and duration made consistent, or an error message.
 */
export function validateSlots(input: unknown): { slots: Slot[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "Timetable data is not valid" };
  const slots: Slot[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return { error: "Timetable data is not valid" };
    const r = raw as Record<string, unknown>;
    const day = Number(r.day);
    const dayInfo = TIMETABLE_DAYS.find((d) => d.day === day);
    if (!dayInfo) return { error: "Timetable data is not valid" };
    const kind: SlotKind = r.kind === "BREAK" ? "BREAK" : "PERIOD";
    const subject = String(r.subject ?? "").trim();
    const startTime = String(r.startTime ?? "");
    const duration = Math.round(Number(r.duration));
    if (!TIME_PATTERN.test(startTime)) return { error: `${dayInfo.name}: enter a start time for every row` };
    if (!Number.isFinite(duration) || duration < 1 || duration > 600)
      return { error: `${dayInfo.name}: duration must be between 1 and 600 minutes` };
    if (kind === "PERIOD" && !subject) return { error: `${dayInfo.name}: enter the subject for every period` };
    if (subject.length > 80) return { error: `${dayInfo.name}: subject name is too long` };
    const end = toMinutes(startTime) + duration;
    if (end > 24 * 60) return { error: `${dayInfo.name}: a row ends after midnight` };
    slots.push({ day, kind, subject: subject || null, startTime, endTime: fromMinutes(end), duration });
  }

  slots.sort((a, b) => a.day - b.day || a.startTime.localeCompare(b.startTime));
  for (const d of TIMETABLE_DAYS) {
    const daySlots = slots.filter((s) => s.day === d.day);
    if (daySlots.length > MAX_SLOTS_PER_DAY) return { error: `${d.name}: at most ${MAX_SLOTS_PER_DAY} rows` };
    for (let i = 1; i < daySlots.length; i++) {
      if (daySlots[i].startTime < daySlots[i - 1].endTime) {
        return {
          error: `${d.name}: ${formatTime12(daySlots[i].startTime)} overlaps the row before it (ends ${formatTime12(daySlots[i - 1].endTime)})`,
        };
      }
    }
  }
  if (slots.length === 0) return { error: "Add at least one period" };
  return { slots };
}
