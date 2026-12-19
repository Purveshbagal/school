import { Coffee } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TIMETABLE_DAYS, formatMinutes, formatTime12, type Slot } from "@/lib/school-timetable";
import { cn } from "@/lib/utils";

/** Monday–Saturday columns of a saved timetable. */
export function WeekView({ slots, today }: { slots: (Omit<Slot, "kind"> & { kind: string })[]; today?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {TIMETABLE_DAYS.map((d) => {
        const daySlots = slots.filter((s) => s.day === d.day);
        const isToday = today === d.day;
        return (
          <div
            key={d.day}
            className={cn("rounded-xl border p-3", isToday ? "border-primary/50 bg-primary/5" : "border-border")}
          >
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
              {d.name}
              {isToday && <Badge variant="info">Today</Badge>}
            </p>
            {daySlots.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">Holiday / no periods</p>
            ) : (
              <div className="space-y-1.5">
                {daySlots.map((s, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm",
                      s.kind === "BREAK" ? "bg-warning/10 text-warning" : "bg-muted/60"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      {s.kind === "BREAK" && <Coffee className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">{s.subject || (s.kind === "BREAK" ? "Break" : "Period")}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">
                      {formatTime12(s.startTime)} – {formatTime12(s.endTime)}
                      <span className="block">{formatMinutes(s.duration)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
