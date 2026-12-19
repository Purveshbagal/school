import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { SearchParamSelect } from "@/app/(app)/hall-tickets/search-param-select";
import { isObjectId } from "@/lib/driver-auth";
import { ArrowLeft } from "lucide-react";
import { SetTimetableForm } from "./set-timetable-form";

export default async function SetSchoolTimetablePage({
  searchParams,
}: {
  searchParams: Promise<{ standard?: string; from?: string }>;
}) {
  const { standard: standardParam, from } = await searchParams;
  const standards = await prisma.standard.findMany({ orderBy: { order: "asc" }, select: { id: true, name: true } });
  const standard = standards.find((s) => s.id === standardParam) ?? standards[0];
  if (!standard) notFound();

  // Start from the chosen history version, else the timetable in use, else empty.
  const [base, subjects] = await Promise.all([
    from && isObjectId(from)
      ? prisma.schoolTimetable.findFirst({ where: { id: from, standardId: standard.id } })
      : prisma.schoolTimetable.findFirst({ where: { standardId: standard.id }, orderBy: { createdAt: "desc" } }),
    prisma.subject.findMany({ where: { standardId: standard.id }, orderBy: { name: "asc" }, select: { name: true } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Set School Timetable"
        description="Fill the whole week once — it repeats every week until you set a new one."
        actions={
          <Button variant="outline" render={<Link href={`/school-timetable?standard=${standard.id}`} />}>
            <ArrowLeft /> Back
          </Button>
        }
      />

      <SearchParamSelect
        param="standard"
        label="Standard"
        value={standard.id}
        options={standards.map((s) => ({ value: s.id, label: s.name }))}
        resetParams={["from"]}
        className="mb-5 max-w-xs"
      />

      <SetTimetableForm
        key={`${standard.id}-${base?.id ?? "new"}`}
        standardId={standard.id}
        standardName={standard.name}
        subjects={subjects.map((s) => s.name)}
        initialSlots={base?.slots ?? []}
      />
    </div>
  );
}
