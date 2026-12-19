import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DeleteButton } from "@/components/delete-button";
import { deleteSchoolTimetableAction } from "@/app/actions/school-timetable";
import { SearchParamSelect } from "@/app/(app)/hall-tickets/search-param-select";
import { istWeekday } from "@/lib/school-timetable";
import { TIME_ZONE } from "@/lib/tracking";
import { CalendarRange, CheckCircle2, History, Pencil, Plus } from "lucide-react";
import { WeekView } from "./week-view";

const formatSavedAt = (date: Date) =>
  date.toLocaleString("en-IN", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

export default async function SchoolTimetablePage({
  searchParams,
}: {
  searchParams: Promise<{ standard?: string; saved?: string }>;
}) {
  const { standard: standardParam, saved } = await searchParams;
  const standards = await prisma.standard.findMany({ orderBy: { order: "asc" }, select: { id: true, name: true } });
  const standard = standards.find((s) => s.id === standardParam) ?? standards[0];

  if (!standard) {
    return (
      <div>
        <PageHeader title="School Timetable" />
        <Card>
          <CardContent>
            <p className="py-8 text-center text-sm text-muted-foreground">
              No standards yet. Add them in{" "}
              <Link href="/standards" className="text-primary underline">
                Standards &amp; Fee Structure
              </Link>{" "}
              first.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const versions = await prisma.schoolTimetable.findMany({
    where: { standardId: standard.id },
    orderBy: { createdAt: "desc" },
  });
  const [current, ...history] = versions;
  const today = istWeekday();
  const setHref = `/school-timetable/set?standard=${standard.id}`;

  return (
    <div>
      <PageHeader
        title="School Timetable"
        description="Weekly class timetable (Monday – Saturday). It repeats every week — students see it in the student app."
        actions={
          <Button render={<Link href={setHref} />}>
            {current ? <Pencil /> : <Plus />} Set Timetable
          </Button>
        }
      />

      <SearchParamSelect
        param="standard"
        label="Standard"
        value={standard.id}
        options={standards.map((s) => ({ value: s.id, label: s.name }))}
        resetParams={["saved"]}
        className="mb-5 max-w-xs"
      />

      {saved && current && (
        <div className="mb-5 flex items-center gap-2 rounded-lg bg-success/10 px-3.5 py-2.5 text-sm text-success">
          <CheckCircle2 className="h-4 w-4" /> Timetable saved. Students of {standard.name} now see this week.
        </div>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {standard.name} — Weekly Timetable
            {current && <Badge variant="success">In use</Badge>}
          </CardTitle>
          {current && (
            <p className="text-xs text-muted-foreground">
              Set on {formatSavedAt(current.createdAt)}
              {current.createdBy ? ` by ${current.createdBy}` : ""}
            </p>
          )}
        </CardHeader>
        <CardContent>
          {current ? (
            <WeekView slots={current.slots} today={today} />
          ) : (
            <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
              <CalendarRange className="h-8 w-8 text-muted-foreground/40" />
              <p>No timetable for {standard.name} yet.</p>
              <Button render={<Link href={setHref} />}>
                <Plus /> Set Timetable
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4" /> History
            <span className="text-xs font-normal text-muted-foreground">
              {history.length} older version{history.length === 1 ? "" : "s"}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Earlier timetables of {standard.name} appear here after you set a new one.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {history.map((v) => {
                const periods = v.slots.filter((s) => s.kind === "PERIOD").length;
                return (
                  <details key={v.id} className="group py-3 first:pt-0 last:pb-0">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">{formatSavedAt(v.createdAt)}</p>
                        <p className="text-xs text-muted-foreground">
                          {periods} period{periods === 1 ? "" : "s"} a week
                          {v.createdBy ? ` · by ${v.createdBy}` : ""} ·{" "}
                          <span className="text-primary group-open:hidden">View</span>
                          <span className="hidden text-primary group-open:inline">Hide</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          render={<Link href={`${setHref}&from=${v.id}`} />}
                        >
                          <Pencil /> Use again
                        </Button>
                        <DeleteButton
                          action={deleteSchoolTimetableAction}
                          hiddenFields={{ id: v.id }}
                          confirmMessage={`Delete the ${standard.name} timetable saved on ${formatSavedAt(v.createdAt)} from history?`}
                        />
                      </div>
                    </summary>
                    <div className="mt-3">
                      <WeekView slots={v.slots} />
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
