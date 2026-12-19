"use client";

import { useActionState, useState } from "react";
import { Coffee, Copy, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { saveSchoolTimetableAction } from "@/app/actions/school-timetable";
import {
  MAX_SLOTS_PER_DAY,
  TIME_PATTERN,
  TIMETABLE_DAYS,
  formatMinutes,
  formatTime12,
  fromMinutes,
  toMinutes,
  type SlotKind,
} from "@/lib/school-timetable";
import { cn } from "@/lib/utils";

type Row = { key: number; kind: SlotKind; subject: string; startTime: string; duration: string };
type Week = Record<number, Row[]>;

let nextKey = 1;
const newKey = () => nextKey++;

const endOf = (row: Row): string | null => {
  const minutes = Number(row.duration);
  if (!TIME_PATTERN.test(row.startTime) || !Number.isFinite(minutes) || minutes <= 0) return null;
  return fromMinutes(toMinutes(row.startTime) + Math.round(minutes));
};

function emptyWeek(): Week {
  return Object.fromEntries(TIMETABLE_DAYS.map((d) => [d.day, [] as Row[]]));
}

/**
 * Applies a change to row `index` of a day. Rows after it that started exactly when the
 * row before them ended keep following on, so changing one duration shifts the rest of the day.
 */
function updateDay(rows: Row[], index: number, patch: Partial<Row>): Row[] {
  const next = rows.map((r) => ({ ...r }));
  next[index] = { ...next[index], ...patch };
  for (let j = index + 1; j < next.length; j++) {
    const oldPrevEnd = endOf(rows[j - 1]);
    if (oldPrevEnd === null || rows[j].startTime !== oldPrevEnd) break;
    const newPrevEnd = endOf(next[j - 1]);
    if (newPrevEnd === null) break;
    next[j].startTime = newPrevEnd;
  }
  return next;
}

export function SetTimetableForm({
  standardId,
  standardName,
  subjects,
  initialSlots,
}: {
  standardId: string;
  standardName: string;
  subjects: string[];
  initialSlots: { day: number; kind: string; subject: string | null; startTime: string; duration: number }[];
}) {
  const [state, formAction, pending] = useActionState(saveSchoolTimetableAction, undefined);
  const [dayStart, setDayStart] = useState(() => {
    const first = initialSlots.find((s) => s.day === 1) ?? initialSlots[0];
    return first?.startTime ?? "10:00";
  });
  const [periodMinutes, setPeriodMinutes] = useState("40");
  const [breakMinutes, setBreakMinutes] = useState("15");
  const [week, setWeek] = useState<Week>(() => {
    const w = emptyWeek();
    for (const s of initialSlots) {
      w[s.day]?.push({
        key: newKey(),
        kind: s.kind === "BREAK" ? "BREAK" : "PERIOD",
        subject: s.subject ?? "",
        startTime: s.startTime,
        duration: String(s.duration),
      });
    }
    return w;
  });

  const setDay = (day: number, rows: Row[]) => setWeek((w) => ({ ...w, [day]: rows }));

  function addRow(day: number, kind: SlotKind) {
    const rows = week[day];
    if (rows.length >= MAX_SLOTS_PER_DAY) return;
    const last = rows[rows.length - 1];
    const startTime = (last && endOf(last)) || dayStart;
    setDay(day, [
      ...rows,
      {
        key: newKey(),
        kind,
        subject: kind === "BREAK" ? "Break" : "",
        startTime,
        duration: kind === "BREAK" ? breakMinutes : periodMinutes,
      },
    ]);
  }

  function copyDay(fromDay: number, toDays: number[]) {
    setWeek((w) => {
      const copy = { ...w };
      for (const d of toDays) copy[d] = w[fromDay].map((r) => ({ ...r, key: newKey() }));
      return copy;
    });
  }

  const slots = TIMETABLE_DAYS.flatMap((d) =>
    week[d.day].map((r) => ({
      day: d.day,
      kind: r.kind,
      subject: r.subject.trim(),
      startTime: r.startTime,
      duration: Number(r.duration),
    }))
  );
  const periodCount = slots.filter((s) => s.kind === "PERIOD").length;

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="standardId" value={standardId} />
      <input type="hidden" name="slots" value={JSON.stringify(slots)} />
      <datalist id="school-timetable-subjects">
        {subjects.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <Card>
        <CardHeader>
          <CardTitle>Defaults for new rows</CardTitle>
          <p className="text-xs text-muted-foreground">
            New rows start when the previous one ends. Changing a duration moves the following rows too.
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="dayStart">School starts at</Label>
              <Input id="dayStart" type="time" value={dayStart} onChange={(e) => setDayStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="periodMinutes">Period duration (min)</Label>
              <Input
                id="periodMinutes"
                type="number"
                min={1}
                max={600}
                value={periodMinutes}
                onChange={(e) => setPeriodMinutes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="breakMinutes">Break duration (min)</Label>
              <Input
                id="breakMinutes"
                type="number"
                min={1}
                max={600}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={week[1].length === 0}
                onClick={() => {
                  if (window.confirm("Replace Tuesday – Saturday with Monday's timetable?")) copyDay(1, [2, 3, 4, 5, 6]);
                }}
              >
                <Copy /> Copy Monday to all days
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {TIMETABLE_DAYS.map((d) => {
          const rows = week[d.day];
          return (
            <Card key={d.day}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {d.name}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {rows.filter((r) => r.kind === "PERIOD").length} periods
                    </span>
                  </span>
                  <NativeSelect
                    aria-label={`Copy another day into ${d.name}`}
                    className="w-auto text-xs"
                    value=""
                    onChange={(e) => {
                      const from = Number(e.target.value);
                      if (from && window.confirm(`Replace ${d.name} with a copy of ${TIMETABLE_DAYS[from - 1].name}?`))
                        copyDay(from, [d.day]);
                    }}
                  >
                    <option value="">Copy from…</option>
                    {TIMETABLE_DAYS.filter((o) => o.day !== d.day && week[o.day].length > 0).map((o) => (
                      <option key={o.day} value={o.day}>
                        {o.name}
                      </option>
                    ))}
                  </NativeSelect>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {rows.length === 0 && (
                  <p className="rounded-lg border border-dashed border-border py-4 text-center text-xs text-muted-foreground">
                    No periods — leave empty for a holiday.
                  </p>
                )}
                {rows.map((row, i) => {
                  const end = endOf(row);
                  const isBreak = row.kind === "BREAK";
                  return (
                    <div
                      key={row.key}
                      className={cn(
                        "grid grid-cols-[1fr_auto] gap-2 rounded-lg border p-2 sm:grid-cols-[6.5rem_1fr_7rem_5rem_auto] sm:items-center",
                        isBreak ? "border-warning/40 bg-warning/5" : "border-border"
                      )}
                    >
                      <NativeSelect
                        aria-label="Type"
                        value={row.kind}
                        onChange={(e) => {
                          const kind = e.target.value as SlotKind;
                          setDay(
                            d.day,
                            updateDay(rows, i, {
                              kind,
                              subject: kind === "BREAK" && !row.subject ? "Break" : kind === "PERIOD" && row.subject === "Break" ? "" : row.subject,
                            })
                          );
                        }}
                      >
                        <option value="PERIOD">Period</option>
                        <option value="BREAK">Break</option>
                      </NativeSelect>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove row"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive sm:order-last"
                        onClick={() => setDay(d.day, rows.filter((_, j) => j !== i))}
                      >
                        <Trash2 />
                      </Button>
                      <div className="relative col-span-2 sm:col-span-1">
                        {isBreak && (
                          <Coffee className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-warning" />
                        )}
                        <Input
                          aria-label="Subject"
                          list={isBreak ? undefined : "school-timetable-subjects"}
                          maxLength={80}
                          placeholder={isBreak ? "Break name (e.g. Lunch)" : "Subject"}
                          className={isBreak ? "pl-7" : undefined}
                          value={row.subject}
                          onChange={(e) => setDay(d.day, updateDay(rows, i, { subject: e.target.value }))}
                        />
                      </div>
                      <Input
                        aria-label="Start time"
                        type="time"
                        value={row.startTime}
                        onChange={(e) => setDay(d.day, updateDay(rows, i, { startTime: e.target.value }))}
                      />
                      <div className="relative">
                        <Input
                          aria-label="Duration in minutes"
                          type="number"
                          min={1}
                          max={600}
                          className="pr-9"
                          value={row.duration}
                          onChange={(e) => setDay(d.day, updateDay(rows, i, { duration: e.target.value }))}
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          min
                        </span>
                      </div>
                      <p className="col-span-2 text-xs text-muted-foreground sm:col-span-5">
                        {end
                          ? `${formatTime12(row.startTime)} – ${formatTime12(end)} · ${formatMinutes(Math.round(Number(row.duration)))}`
                          : "Enter start time and duration"}
                      </p>
                    </div>
                  );
                })}
                <div className="flex gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={rows.length >= MAX_SLOTS_PER_DAY}
                    onClick={() => addRow(d.day, "PERIOD")}
                  >
                    <Plus /> Period
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={rows.length >= MAX_SLOTS_PER_DAY}
                    onClick={() => addRow(d.day, "BREAK")}
                  >
                    <Coffee /> Break
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {state?.error && (
        <div className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">{state.error}</div>
      )}

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/95 p-3 shadow-sm backdrop-blur">
        <p className="text-sm text-muted-foreground">
          {standardName} · {periodCount} period{periodCount === 1 ? "" : "s"} a week. Saving keeps the old timetable in
          History.
        </p>
        <Button type="submit" disabled={pending || slots.length === 0}>
          <Save /> {pending ? "Saving..." : "Save Timetable"}
        </Button>
      </div>
    </form>
  );
}
