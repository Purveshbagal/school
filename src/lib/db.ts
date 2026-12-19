import { PrismaClient } from "@/generated/prisma/client";

function createPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    // Photos are stored inline as base64 data URLs (up to a few MB each). Loading them with
    // every student/teacher row made list pages, the dashboard and fee reports pull megabytes
    // per request. They are left out by default; the few pages that show a photo ask for it
    // explicitly with `select: { photoUrl: true }` or `omit: { photoUrl: false }`.
    omit: {
      student: { photoUrl: true },
      teacher: { photoUrl: true },
    },
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
