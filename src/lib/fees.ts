import { prisma } from "@/lib/db";
import { feeStructureAmount } from "@/lib/rte";
import { academicYearKey, sameAcademicYear } from "@/lib/academic-year";

export async function getStudentFeeSummary(studentId: string, opts: { withPhoto?: boolean } = {}) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    omit: { photoUrl: !opts.withPhoto },
    include: {
      standard: true,
      payments: { orderBy: { paymentDate: "desc" } },
    },
  });
  if (!student) return null;

  const feeStructures = await prisma.feeStructure.findMany({
    where: { standardId: student.standardId },
    include: { components: true },
  });
  const feeStructure =
    feeStructures.find((item) => sameAcademicYear(item.academicYear, student.academicYear)) ?? null;

  const baseFee = student.customFee ?? feeStructureAmount(feeStructure, student.rte);
  const standardFee = Math.max(0, baseFee - (student.discount || 0));
  const busFee = student.schoolBus ? student.busFeeSnapshot || 0 : 0;
  const openingBalance = student.openingBalance || 0;
  const totalFee = standardFee + busFee + openingBalance;
  // Only count payments made in the student's *current* academic year — anything paid
  // in a prior year is already netted into openingBalance at the last "Switch Year", so
  // counting it again here would double-subtract it.
  const totalPaid = student.payments
    .filter((p) => sameAcademicYear(p.academicYear, student.academicYear))
    .reduce((sum, p) => sum + p.amount, 0);
  const balance = totalFee - totalPaid;

  return {
    student,
    feeStructure,
    standardFee,
    busFee,
    openingBalance,
    totalFee,
    totalPaid,
    balance, // positive = due, negative = advance
    due: Math.max(0, balance),
    advance: Math.max(0, -balance),
  };
}

async function computePendingByStudent() {
  const [students, feeStructures] = await Promise.all([
    prisma.student.findMany({
      where: { status: "ACTIVE" },
      include: { payments: true, standard: true },
    }),
    prisma.feeStructure.findMany({ include: { components: true } }),
  ]);

  const feeStructureMap = new Map(
    feeStructures.map((item) => [
      `${item.standardId}_${academicYearKey(item.academicYear)}`,
      item,
    ])
  );

  const pendingByStudent = students.map((student) => {
    const feeStructure = feeStructureMap.get(
      `${student.standardId}_${academicYearKey(student.academicYear)}`
    );
    const baseFee =
      student.customFee ??
      feeStructureAmount(feeStructure, student.rte);
    const standardFee = Math.max(0, baseFee - (student.discount || 0));
    const busFee = student.schoolBus ? student.busFeeSnapshot || 0 : 0;
    const openingBalance = student.openingBalance || 0;
    const totalFee = openingBalance + standardFee + busFee;
    // Same year-scoping as getStudentFeeSummary — see comment there.
    const totalPaid = student.payments
      .filter((p) => sameAcademicYear(p.academicYear, student.academicYear))
      .reduce((sum, p) => sum + p.amount, 0);
    const due = Math.max(0, totalFee - totalPaid);
    // Apportion the paid amount across the three components, oldest debt
    // (carried-forward opening balance) first, then standard fee, then bus fee,
    // so all three are shown separately as requested.
    const openingPaid = Math.min(totalPaid, openingBalance);
    const standardPaid = Math.max(0, Math.min(totalPaid - openingBalance, standardFee));
    const busPaid = Math.max(0, Math.min(totalPaid - openingBalance - standardFee, busFee));
    const openingDue = Math.max(0, openingBalance - openingPaid);
    const standardDue = Math.max(0, standardFee - standardPaid);
    const busDue = Math.max(0, busFee - busPaid);
    return { student, totalFee, totalPaid, due, openingDue, standardDue, busDue };
  });

  return pendingByStudent;
}

type DueInput = {
  id: string;
  standardId: string;
  academicYear: string;
  customFee: number | null;
  rte: boolean;
  discount: number | null;
  schoolBus: boolean;
  busFeeSnapshot: number | null;
  openingBalance: number | null;
};

/** Balance per student (same maths as getStudentFeeSummary's `balance`: positive = due,
 * negative = advance), computed with two queries for the whole list instead of a full fee
 * summary per student. */
export async function getBalancesForStudents(students: DueInput[]): Promise<Map<string, number>> {
  const dues = new Map<string, number>();
  if (students.length === 0) return dues;

  const [payments, feeStructures] = await Promise.all([
    prisma.feePayment.findMany({
      where: { studentId: { in: students.map((s) => s.id) } },
      select: { studentId: true, amount: true, academicYear: true },
    }),
    prisma.feeStructure.findMany({
      where: { standardId: { in: [...new Set(students.map((s) => s.standardId))] } },
      include: { components: true },
    }),
  ]);

  const paymentsByStudent = new Map<string, typeof payments>();
  for (const p of payments) {
    const list = paymentsByStudent.get(p.studentId);
    if (list) list.push(p);
    else paymentsByStudent.set(p.studentId, [p]);
  }

  for (const student of students) {
    const feeStructure =
      feeStructures.find(
        (item) =>
          item.standardId === student.standardId &&
          sameAcademicYear(item.academicYear, student.academicYear)
      ) ?? null;
    const baseFee = student.customFee ?? feeStructureAmount(feeStructure, student.rte);
    const standardFee = Math.max(0, baseFee - (student.discount || 0));
    const busFee = student.schoolBus ? student.busFeeSnapshot || 0 : 0;
    const totalFee = standardFee + busFee + (student.openingBalance || 0);
    const totalPaid = (paymentsByStudent.get(student.id) ?? [])
      .filter((p) => sameAcademicYear(p.academicYear, student.academicYear))
      .reduce((sum, p) => sum + p.amount, 0);
    dues.set(student.id, totalFee - totalPaid);
  }
  return dues;
}

export async function getPendingFeesReport() {
  const [standards, pendingByStudent] = await Promise.all([
    prisma.standard.findMany({ orderBy: { order: "asc" } }),
    computePendingByStudent(),
  ]);

  const grandTotal = pendingByStudent.reduce((sum, p) => sum + p.due, 0);
  const grandTotalOpening = pendingByStudent.reduce((sum, p) => sum + p.openingDue, 0);
  const grandTotalStandard = pendingByStudent.reduce((sum, p) => sum + p.standardDue, 0);
  const grandTotalBus = pendingByStudent.reduce((sum, p) => sum + p.busDue, 0);
  const grandTotalPaid = pendingByStudent.reduce((sum, p) => sum + p.totalPaid, 0);

  const groups = standards.map((standard) => {
    const inStandard = pendingByStudent.filter((p) => p.student.standardId === standard.id);
    const pendingStudents = inStandard
      .filter((p) => p.due > 0)
      .map((p) => ({
        id: p.student.id,
        name: p.student.name,
        admissionNo: p.student.admissionNo,
        due: p.due,
        paid: p.totalPaid,
        openingDue: p.openingDue,
        standardDue: p.standardDue,
        busDue: p.busDue,
      }))
      .sort((a, b) => b.due - a.due);
    const totalDue = inStandard.reduce((sum, p) => sum + p.due, 0);
    // Whole class, including students who have fully paid (and so aren't in `students`).
    const totalPaid = inStandard.reduce((sum, p) => sum + p.totalPaid, 0);
    return { standard, totalDue, totalPaid, students: pendingStudents };
  });

  return { grandTotal, grandTotalOpening, grandTotalStandard, grandTotalBus, grandTotalPaid, groups };
}

/** Total fees owed by all active students, split into what's been collected toward that
 * fee and what's still pending — collected is capped per-student at their total fee, so
 * totalFees === totalCollected + totalPending always, exactly (advance payments beyond a
 * student's fee aren't counted here since they aren't part of what's "owed"). */
export async function getFeesOverview() {
  const pendingByStudent = await computePendingByStudent();

  const totalFees = pendingByStudent.reduce((sum, p) => sum + p.totalFee, 0);
  const totalPending = pendingByStudent.reduce((sum, p) => sum + p.due, 0);
  const totalCollected = totalFees - totalPending;

  return { totalFees, totalCollected, totalPending };
}

/** Determines which fee-payment threshold (if any) gates a given exam's result, based on
 * the exam's name — "semester"/"semister" exams require 40% paid, "annual" exams require
 * 95% paid, everything else is ungated. Matching is name-based (not a stored exam type) so
 * the rule keeps applying even if the exam is deleted and recreated with the same name. */
export function getExamFeeGateThreshold(examName: string): number | null {
  const name = examName.toLowerCase();
  if (name.includes("annual")) return 0.95;
  if (name.includes("semester") || name.includes("semister")) return 0.4;
  return null;
}

/** Checks whether a student has paid enough of their current-year fees to clear the given
 * threshold (0-1). Returns paidPct so callers can show it in a "fees pending" message. */
export async function checkFeePaymentGate(studentId: string, threshold: number) {
  const summary = await getStudentFeeSummary(studentId);
  if (!summary) return { passed: false, paidPct: 0 };
  const paidPct = summary.totalFee > 0 ? summary.totalPaid / summary.totalFee : 1;
  return { passed: paidPct >= threshold, paidPct };
}

/** Flat, highest-due-first list of active students who still owe fees — used as the
 * default shortlist on the "Payment In" search screen before the admin types anything. */
export async function getPendingFeesStudents(limit = 25) {
  const pendingByStudent = await computePendingByStudent();
  return pendingByStudent
    .filter((p) => p.due > 0)
    .sort((a, b) => b.due - a.due)
    .slice(0, limit)
    .map((p) => ({
      id: p.student.id,
      name: p.student.name,
      admissionNo: p.student.admissionNo,
      standardName: p.student.standard.name,
      fatherName: p.student.fatherName,
      due: p.due,
    }));
}
