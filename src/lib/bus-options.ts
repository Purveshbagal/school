import "server-only";
import { prisma } from "@/lib/db";

/** Every bus added under Buses, for the admission form's "Select Bus" dropdown. */
export async function loadBusOptions() {
  const buses = await prisma.bus.findMany({
    orderBy: { vehicleNumber: "asc" },
    select: {
      id: true,
      vehicleNumber: true,
      drivers: { where: { status: "ACTIVE" }, select: { name: true }, orderBy: { name: "asc" } },
    },
  });
  return buses.map((b) => ({
    id: b.id,
    vehicleNumber: b.vehicleNumber,
    driverNames: b.drivers.map((d) => d.name),
  }));
}

/**
 * The bus a student is on: the one picked on the admission form, or — for students
 * saved before buses could be picked — the bus of the driver picked back then.
 */
export async function studentBusId(student: {
  assignedBusId: string | null;
  assignedDriverId: string | null;
}): Promise<string | null> {
  if (student.assignedBusId) return student.assignedBusId;
  if (!student.assignedDriverId) return null;
  const driver = await prisma.busDriver.findUnique({
    where: { id: student.assignedDriverId },
    select: { busId: true },
  });
  return driver?.busId ?? null;
}
