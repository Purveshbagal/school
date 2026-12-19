"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { isObjectId } from "@/lib/driver-auth";
import { validateSlots } from "@/lib/school-timetable";

const TIMETABLE_PATH = "/school-timetable";

async function timetableEditor(): Promise<string | null> {
  const session = await getSession();
  if (!session) return null;
  if (session.role !== "admin" && !session.permissions.includes(TIMETABLE_PATH)) return null;
  return session.teacherName || session.username;
}

/** Saves a standard's whole week. The new row becomes the timetable in use; the old one stays as history. */
export async function saveSchoolTimetableAction(
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const editor = await timetableEditor();
  if (!editor) return { error: "Not authorized" };

  const standardId = String(formData.get("standardId") || "");
  if (!isObjectId(standardId)) return { error: "Select a standard" };
  const standard = await prisma.standard.findUnique({ where: { id: standardId }, select: { id: true } });
  if (!standard) return { error: "Selected standard no longer exists" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(String(formData.get("slots") || "[]"));
  } catch {
    return { error: "Timetable data is not valid" };
  }
  const result = validateSlots(parsed);
  if ("error" in result) return { error: result.error };

  await prisma.schoolTimetable.create({
    data: { standardId, slots: result.slots, createdBy: editor },
  });
  revalidatePath(TIMETABLE_PATH);
  redirect(`${TIMETABLE_PATH}?standard=${standardId}&saved=1`);
}

export async function deleteSchoolTimetableAction(formData: FormData): Promise<{ error?: string } | void> {
  if (!(await timetableEditor())) return { error: "Not authorized" };
  const id = String(formData.get("id") || "");
  if (!isObjectId(id)) return { error: "Timetable not found" };
  await prisma.schoolTimetable.deleteMany({ where: { id } });
  revalidatePath(TIMETABLE_PATH);
}
