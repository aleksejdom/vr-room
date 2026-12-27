"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { analyticsEvents, projects, tours } from "@/lib/db/schema";
import { requireUserId } from "@/lib/server/access";
import { nameSchema, uuidSchema } from "@/lib/validation";

const projectSchema = z.object({
  name: nameSchema,
  description: z.string().trim().max(500).optional(),
});

function parseProject(formData: FormData) {
  return projectSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
  });
}

export async function createProject(formData: FormData) {
  const userId = await requireUserId();
  const parsed = parseProject(formData);
  if (!parsed.success) return { error: "Bitte gib einen Namen mit höchstens 100 Zeichen ein." };

  await db.insert(projects).values({
    name: parsed.data.name,
    description: parsed.data.description || null,
    ownerId: userId,
  });
  revalidatePath("/dashboard");
  return { success: true as const };
}

export async function updateProject(projectId: string, formData: FormData) {
  const userId = await requireUserId();
  const parsed = parseProject(formData);
  if (!uuidSchema.safeParse(projectId).success || !parsed.success) {
    return { error: "Bitte gib einen Namen mit höchstens 100 Zeichen ein." };
  }

  const updated = await db
    .update(projects)
    .set({
      name: parsed.data.name,
      description: parsed.data.description || null,
      updatedAt: new Date(),
    })
    .where(and(eq(projects.id, projectId), eq(projects.ownerId, userId)))
    .returning({ id: projects.id });
  if (updated.length === 0) return { error: "Projekt nicht gefunden." };

  revalidatePath("/dashboard");
  return { success: true as const };
}

export async function deleteProject(projectId: string) {
  const userId = await requireUserId();
  if (!uuidSchema.safeParse(projectId).success) return { error: "Projekt nicht gefunden." };

  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, projectId), eq(projects.ownerId, userId)),
    columns: { id: true },
  });
  if (!project) return { error: "Projekt nicht gefunden." };

  await db.transaction(async (tx) => {
    // analytics_events verweist ohne ON DELETE auf Touren: ohne diesen Schritt
    // ließe sich kein Projekt löschen, dessen Tour schon einmal besucht wurde.
    const projectTours = tx
      .select({ id: tours.id })
      .from(tours)
      .where(eq(tours.projectId, projectId));
    await tx.delete(analyticsEvents).where(inArray(analyticsEvents.tourId, projectTours));
    await tx.delete(projects).where(eq(projects.id, projectId));
  });

  revalidatePath("/dashboard");
  return { success: true as const };
}
