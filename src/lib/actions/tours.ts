"use server";

import { and, eq, inArray, max, notInArray, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";
import {
  analyticsEvents,
  embedSettings,
  hotspots,
  panoramaImages,
  projects,
  scenes,
  tours,
} from "@/lib/db/schema";
import { detectHorizon } from "@/lib/horizon";
import { r2 } from "@/lib/r2";
import { findOwnedScene, findOwnedTour, requireUserId } from "@/lib/server/access";
import { mediaUrl, toEditorScene } from "@/lib/server/tours";
import { generateSlug } from "@/lib/utils";
import {
  embedSettingsSchema,
  nameSchema,
  sceneHotspotsSchema,
  uuidSchema,
  type EmbedSettingsInput,
} from "@/lib/validation";
import type { Hotspot } from "@/types/tour";

const NOT_FOUND = { error: "Nicht gefunden. Lade die Seite neu." };
const INVALID_NAME = { error: "Bitte gib einen Namen mit höchstens 100 Zeichen ein." };
const OK = { success: true as const };

/**
 * Leert den Router-Cache, damit Editor und Übersicht beim nächsten Öffnen den
 * gespeicherten Stand zeigen. Ein offener Editor behält seinen eigenen Stand:
 * er übernimmt Server-Daten nur beim ersten Laden einer Tour.
 */
function refreshTour(tourId: string) {
  revalidatePath(`/tours/${tourId}`);
  revalidatePath("/dashboard");
}

async function touchTour(tourId: string) {
  await db.update(tours).set({ updatedAt: new Date() }).where(eq(tours.id, tourId));
  refreshTour(tourId);
}

// ── Touren ──────────────────────────────────────────────────────────────────

export async function createTour(projectId: string, name: string) {
  const userId = await requireUserId();
  const parsedName = nameSchema.safeParse(name);
  if (!parsedName.success) return INVALID_NAME;
  if (!uuidSchema.safeParse(projectId).success) return NOT_FOUND;

  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, projectId), eq(projects.ownerId, userId)),
    columns: { id: true },
  });
  if (!project) return NOT_FOUND;

  const tourId = await db.transaction(async (tx) => {
    const [tour] = await tx
      .insert(tours)
      .values({
        projectId,
        name: parsedName.data,
        slug: generateSlug(parsedName.data, nanoid(8)),
        status: "draft",
      })
      .returning({ id: tours.id });
    await tx.insert(embedSettings).values({ tourId: tour.id });
    return tour.id;
  });

  revalidatePath("/dashboard");
  redirect(`/tours/${tourId}`);
}

export async function updateTourName(tourId: string, name: string) {
  const userId = await requireUserId();
  const parsedName = nameSchema.safeParse(name);
  if (!parsedName.success) return INVALID_NAME;
  const tour = await findOwnedTour(tourId, userId);
  if (!tour) return NOT_FOUND;

  // War die Tour schon einmal öffentlich, bleibt ihre Adresse bestehen —
  // sonst brächen verschickte Links und eingebettete iFrames.
  const wasPublic = tour.status === "published" || tour.publishedAt !== null;
  const slug = wasPublic ? tour.slug : generateSlug(parsedName.data, nanoid(8));
  await db
    .update(tours)
    .set({ name: parsedName.data, slug, updatedAt: new Date() })
    .where(eq(tours.id, tourId));
  refreshTour(tourId);
  return { ...OK, slug };
}

export async function setTourPublished(tourId: string, published: boolean) {
  const userId = await requireUserId();
  const tour = await findOwnedTour(tourId, userId);
  if (!tour) return NOT_FOUND;

  if (published) {
    const [scene] = await db
      .select({ id: scenes.id })
      .from(scenes)
      .innerJoin(panoramaImages, eq(panoramaImages.sceneId, scenes.id))
      .where(eq(scenes.tourId, tourId))
      .limit(1);
    if (!scene) return { error: "Lade zuerst mindestens ein Panorama hoch." };
  }

  await db
    .update(tours)
    .set({
      status: published ? "published" : "draft",
      ...(published && { publishedAt: new Date() }),
      updatedAt: new Date(),
    })
    .where(eq(tours.id, tourId));
  refreshTour(tourId);
  return OK;
}

export async function deleteTour(tourId: string) {
  const userId = await requireUserId();
  if (!(await findOwnedTour(tourId, userId))) return NOT_FOUND;

  await db.transaction(async (tx) => {
    await tx.delete(analyticsEvents).where(eq(analyticsEvents.tourId, tourId));
    await tx.delete(tours).where(eq(tours.id, tourId));
  });
  revalidatePath("/dashboard");
  return OK;
}

export async function setStartScene(tourId: string, sceneId: string) {
  const userId = await requireUserId();
  const scene = await findOwnedScene(sceneId, userId);
  if (!scene || scene.tourId !== tourId) return NOT_FOUND;

  await db
    .update(tours)
    .set({ startSceneId: sceneId, updatedAt: new Date() })
    .where(eq(tours.id, tourId));
  refreshTour(tourId);
  return OK;
}

export async function updateEmbedSettings(tourId: string, input: EmbedSettingsInput) {
  const userId = await requireUserId();
  const parsed = embedSettingsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await findOwnedTour(tourId, userId))) return NOT_FOUND;

  await db
    .insert(embedSettings)
    .values({ tourId, ...parsed.data })
    .onConflictDoUpdate({ target: embedSettings.tourId, set: parsed.data });
  refreshTour(tourId);
  return OK;
}

// ── Szenen ──────────────────────────────────────────────────────────────────

export async function createScene(tourId: string, name: string) {
  const userId = await requireUserId();
  const parsedName = nameSchema.safeParse(name);
  if (!parsedName.success) return INVALID_NAME;
  if (!(await findOwnedTour(tourId, userId))) return NOT_FOUND;

  const [{ last }] = await db
    .select({ last: max(scenes.order) })
    .from(scenes)
    .where(eq(scenes.tourId, tourId));
  const [scene] = await db
    .insert(scenes)
    .values({ tourId, name: parsedName.data, order: last === null ? 0 : last + 1 })
    .returning();

  await touchTour(tourId);
  return { scene: toEditorScene({ ...scene, panoramaImage: null, hotspots: [] }) };
}

export async function updateSceneName(sceneId: string, name: string) {
  const userId = await requireUserId();
  const parsedName = nameSchema.safeParse(name);
  if (!parsedName.success) return INVALID_NAME;
  const scene = await findOwnedScene(sceneId, userId);
  if (!scene) return NOT_FOUND;

  await db.update(scenes).set({ name: parsedName.data }).where(eq(scenes.id, sceneId));
  await touchTour(scene.tourId);
  return OK;
}

export async function deleteScene(sceneId: string) {
  const userId = await requireUserId();
  const scene = await findOwnedScene(sceneId, userId);
  if (!scene) return NOT_FOUND;

  await db.transaction(async (tx) => {
    // Statistik behalten, aber von der Szene lösen (FK ohne ON DELETE)
    await tx
      .update(analyticsEvents)
      .set({ sceneId: null })
      .where(eq(analyticsEvents.sceneId, sceneId));
    // Links aus anderen Szenen liefen sonst ins Leere
    const siblings = tx
      .select({ id: scenes.id })
      .from(scenes)
      .where(eq(scenes.tourId, scene.tourId));
    await tx
      .update(hotspots)
      .set({ content: { targetSceneId: "", transitionType: "fade" } })
      .where(
        and(
          eq(hotspots.type, "scene_link"),
          inArray(hotspots.sceneId, siblings),
          sql`${hotspots.content}->>'targetSceneId' = ${sceneId}`
        )
      );
    await tx
      .update(tours)
      .set({ startSceneId: null })
      .where(and(eq(tours.id, scene.tourId), eq(tours.startSceneId, sceneId)));
    await tx.delete(scenes).where(eq(scenes.id, sceneId));
  });
  await touchTour(scene.tourId);
  return OK;
}

export async function updateSceneOrder(tourId: string, orderedIds: string[]) {
  const userId = await requireUserId();
  if (!uuidSchema.array().max(500).safeParse(orderedIds).success) return NOT_FOUND;
  if (!(await findOwnedTour(tourId, userId))) return NOT_FOUND;

  await db.transaction(async (tx) => {
    for (const [order, id] of orderedIds.entries()) {
      await tx
        .update(scenes)
        .set({ order })
        .where(and(eq(scenes.id, id), eq(scenes.tourId, tourId)));
    }
  });
  await touchTour(tourId);
  return OK;
}

export async function confirmPanoramaUpload(
  sceneId: string,
  upload: {
    key: string;
    thumbnailKey: string | null;
    width: number;
    height: number;
    fileSize: number;
  }
) {
  const userId = await requireUserId();
  const scene = await findOwnedScene(sceneId, userId);
  if (!scene) return NOT_FOUND;

  // Nur Dateien annehmen, die dieser Nutzer für genau diese Szene hochgeladen hat
  const prefix = `panoramas/${userId}/${sceneId}/`;
  const keys = [upload.key, upload.thumbnailKey].filter((k) => k !== null);
  if (keys.some((k) => typeof k !== "string" || !k.startsWith(prefix) || k.includes(".."))) {
    return { error: "Der Upload passt nicht zu dieser Szene. Bitte lade das Bild erneut hoch." };
  }

  const values = {
    storageKey: upload.key,
    url: mediaUrl(upload.key),
    thumbnailUrl: mediaUrl(upload.thumbnailKey ?? upload.key),
    width: Math.round(upload.width),
    height: Math.round(upload.height),
    fileSize: Math.round(upload.fileSize),
  };
  await db
    .insert(panoramaImages)
    .values({ sceneId, ...values })
    .onConflictDoUpdate({
      target: panoramaImages.sceneId,
      set: { ...values, uploadedAt: new Date() },
    });
  await touchTour(scene.tourId);
  return OK;
}

export async function updateSceneViewport(
  sceneId: string,
  yaw: number,
  pitch: number,
  zoom: number
) {
  const userId = await requireUserId();
  if (![yaw, pitch, zoom].every(Number.isFinite)) return { error: "Ungültige Ansicht." };
  const scene = await findOwnedScene(sceneId, userId);
  if (!scene) return NOT_FOUND;

  await db
    .update(scenes)
    .set({ initialYaw: yaw, initialPitch: pitch, initialZoom: zoom })
    .where(eq(scenes.id, sceneId));
  await touchTour(scene.tourId);
  return OK;
}

/**
 * Richtet eine Szene automatisch am Horizont aus: lädt das Panorama aus dem
 * Storage, erkennt die dominante horizontale Linie im Bild und speichert
 * daraus die Begradigungswinkel (horizonTilt/-Roll); die Startansicht wird
 * auf den Horizont nivelliert (initialPitch = 0).
 */
export async function alignSceneHorizon(sceneId: string) {
  const userId = await requireUserId();
  const scene = await findOwnedScene(sceneId, userId);
  if (!scene) return NOT_FOUND;
  if (!scene.panoramaImage) return { error: "Diese Szene hat noch kein Panorama." };

  let buffer: Buffer;
  try {
    const object = await r2.send(
      new GetObjectCommand({
        Bucket: process.env.MINIO_BUCKET_NAME!,
        Key: scene.panoramaImage.storageKey,
      })
    );
    buffer = Buffer.from(await object.Body!.transformToByteArray());
  } catch (err) {
    console.error("[alignSceneHorizon] storage error:", err);
    return { error: "Panorama konnte nicht geladen werden." };
  }

  let detection;
  try {
    detection = await detectHorizon(buffer);
  } catch (err) {
    console.error("[alignSceneHorizon] detection error:", err);
    return { error: "Bild konnte nicht analysiert werden." };
  }
  if (!detection) {
    return { error: "Kein eindeutiger Horizont erkannt. Richte das Bild mit dem Regler aus." };
  }

  const round = (v: number) => Math.round(v * 100) / 100;
  const tilt = round(detection.tiltDeg);
  const roll = round(detection.rollDeg);
  // Nach der Begradigung liegt der Horizont per Definition auf Pitch 0 —
  // die Startansicht wird also nivelliert, nicht auf die erkannte Linie
  // (z. B. eine Bodenkante) zentriert.
  const pitch = 0;

  await db
    .update(scenes)
    .set({ initialPitch: pitch, horizonTilt: tilt, horizonRoll: roll })
    .where(eq(scenes.id, sceneId));
  await touchTour(scene.tourId);
  return { ...OK, pitch, tilt, roll };
}

/** Persistiert die manuelle Level-Korrektur (Kuula-Stil) einer Szene. */
export async function updateSceneLevel(sceneId: string, tilt: number, roll: number) {
  const userId = await requireUserId();
  if (![tilt, roll].every((v) => Number.isFinite(v) && Math.abs(v) <= 45)) {
    return { error: "Die Korrektur muss zwischen −45° und 45° liegen." };
  }
  const scene = await findOwnedScene(sceneId, userId);
  if (!scene) return NOT_FOUND;

  await db
    .update(scenes)
    .set({ horizonTilt: tilt, horizonRoll: roll })
    .where(eq(scenes.id, sceneId));
  await touchTour(scene.tourId);
  return OK;
}

// ── Hotspots ────────────────────────────────────────────────────────────────

/** Speichert die Hotspots der übergebenen Szenen — alles oder nichts. */
export async function saveHotspots(
  tourId: string,
  input: { sceneId: string; hotspots: Hotspot[] }[]
) {
  const userId = await requireUserId();
  const parsed = sceneHotspotsSchema.safeParse(input);
  if (!parsed.success) {
    console.error("[saveHotspots] invalid input:", parsed.error.issues.slice(0, 3));
    return { error: "Ein Hotspot enthält ungültige oder zu lange Angaben." };
  }
  if (!(await findOwnedTour(tourId, userId))) return NOT_FOUND;

  const sceneIds = parsed.data.map((s) => s.sceneId);
  if (sceneIds.length === 0) return OK;
  const owned = await db
    .select({ id: scenes.id })
    .from(scenes)
    .where(and(eq(scenes.tourId, tourId), inArray(scenes.id, sceneIds)));
  const ownedIds = new Set(owned.map((s) => s.id));

  await db.transaction(async (tx) => {
    for (const { sceneId, hotspots: next } of parsed.data) {
      // Szene wurde inzwischen gelöscht (z. B. in einem anderen Tab)
      if (!ownedIds.has(sceneId)) continue;

      await tx.delete(hotspots).where(
        and(
          eq(hotspots.sceneId, sceneId),
          next.length > 0
            ? notInArray(
                hotspots.id,
                next.map((h) => h.id)
              )
            : undefined
        )
      );
      if (next.length === 0) continue;

      await tx
        .insert(hotspots)
        .values(
          next.map((h, order) => ({
            id: h.id,
            sceneId,
            type: h.type,
            pitch: h.pitch,
            yaw: h.yaw,
            label: h.label || null,
            iconType: h.iconType,
            iconColor: h.iconColor,
            content: h.content,
            order,
          }))
        )
        .onConflictDoUpdate({
          target: hotspots.id,
          set: {
            pitch: sql`excluded.pitch`,
            yaw: sql`excluded.yaw`,
            label: sql`excluded.label`,
            iconType: sql`excluded.icon_type`,
            iconColor: sql`excluded.icon_color`,
            content: sql`excluded.content`,
            order: sql`excluded.order`,
          },
          // IDs kommen vom Client: nie Hotspots fremder Szenen überschreiben
          setWhere: eq(hotspots.sceneId, sceneId),
        });
    }
  });
  await touchTour(tourId);
  return OK;
}
