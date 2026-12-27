import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { scenes, tours } from "@/lib/db/schema";
import { uuidSchema } from "@/lib/validation";

/** Session höchstens einmal pro Request auflösen. */
export const getUserId = cache(async () => (await auth())?.user?.id ?? null);

export async function requireUserId(): Promise<string> {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");
  return userId;
}

/** Tour, wenn sie dem Nutzer gehört — sonst `null`. */
export async function findOwnedTour(tourId: string, userId: string) {
  if (!uuidSchema.safeParse(tourId).success) return null;
  const tour = await db.query.tours.findFirst({
    where: eq(tours.id, tourId),
    with: { project: { columns: { ownerId: true } } },
  });
  return tour?.project.ownerId === userId ? tour : null;
}

/** Szene samt Panorama, wenn sie dem Nutzer gehört — sonst `null`. */
export async function findOwnedScene(sceneId: string, userId: string) {
  if (!uuidSchema.safeParse(sceneId).success) return null;
  const scene = await db.query.scenes.findFirst({
    where: eq(scenes.id, sceneId),
    with: {
      panoramaImage: true,
      tour: { with: { project: { columns: { ownerId: true } } } },
    },
  });
  return scene?.tour.project.ownerId === userId ? scene : null;
}
