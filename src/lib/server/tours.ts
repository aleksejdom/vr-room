import "server-only";
import { cache } from "react";
import { and, count, desc, eq, gte, inArray, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { analyticsEvents, projects, tours } from "@/lib/db/schema";
import { getUserId } from "@/lib/server/access";
import { uuidSchema } from "@/lib/validation";
import type { EmbedSettings, Hotspot, PublicTour, Scene, Tour } from "@/types/tour";

async function queryTour(where: SQL) {
  return db.query.tours.findFirst({
    where,
    with: {
      project: { columns: { ownerId: true } },
      scenes: {
        with: {
          panoramaImage: true,
          hotspots: { orderBy: (h, { asc }) => [asc(h.order)] },
        },
        orderBy: (s, { asc }) => [asc(s.order), asc(s.createdAt)],
      },
      embedSettings: true,
    },
  });
}
type TourRow = NonNullable<Awaited<ReturnType<typeof queryTour>>>;
type SceneRow = TourRow["scenes"][number];

export function mediaUrl(storageKey: string) {
  return `/api/media/${storageKey}`;
}

/** Ältere Uploads haben kein eigenes Vorschaubild; dort dient das Original. */
export function thumbnailUrl(image: { storageKey: string; thumbnailUrl: string | null }) {
  return image.thumbnailUrl?.startsWith("/api/media/")
    ? image.thumbnailUrl
    : mediaUrl(image.storageKey);
}

function toHotspot(row: SceneRow["hotspots"][number]): Hotspot {
  return {
    id: row.id,
    sceneId: row.sceneId,
    type: row.type,
    pitch: row.pitch,
    yaw: row.yaw,
    label: row.label ?? "",
    iconType: row.iconType ?? "arrow",
    iconColor: row.iconColor ?? "#ffffff",
    order: row.order ?? 0,
    content: row.content,
  } as Hotspot;
}

function toSceneView(row: Omit<SceneRow, "panoramaImage">) {
  return {
    id: row.id,
    name: row.name,
    order: row.order,
    initialYaw: row.initialYaw ?? 0,
    initialPitch: row.initialPitch ?? 0,
    initialZoom: row.initialZoom ?? 50,
    horizonTilt: row.horizonTilt ?? 0,
    horizonRoll: row.horizonRoll ?? 0,
    hotspots: row.hotspots.map(toHotspot),
  };
}

type NewSceneRow = Omit<SceneRow, "panoramaImage"> & { panoramaImage: SceneRow["panoramaImage"] | null };

export function toEditorScene(row: NewSceneRow): Scene {
  const image = row.panoramaImage;
  return {
    ...toSceneView(row),
    tourId: row.tourId,
    ambientAudio: row.ambientAudio,
    panoramaImage: image && {
      id: image.id,
      sceneId: image.sceneId,
      storageKey: image.storageKey,
      url: mediaUrl(image.storageKey),
      thumbnailUrl: thumbnailUrl(image),
      width: image.width,
      height: image.height,
      fileSize: image.fileSize,
    },
  };
}

function toEmbedSettings(tour: TourRow): EmbedSettings {
  const s = tour.embedSettings;
  return {
    defaultWidth: s?.defaultWidth ?? "100%",
    defaultHeight: s?.defaultHeight ?? "600px",
    showControls: s?.showControls ?? true,
    showTitle: s?.showTitle ?? true,
    showFullscreen: s?.showFullscreen ?? true,
    autoRotate: s?.autoRotate ?? false,
    autoRotateSpeed: s?.autoRotateSpeed ?? 1,
  };
}

export async function getEditorTour(tourId: string, userId: string): Promise<Tour | null> {
  if (!uuidSchema.safeParse(tourId).success) return null;
  const row = await queryTour(eq(tours.id, tourId));
  if (!row || row.project.ownerId !== userId) return null;
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    slug: row.slug,
    status: row.status,
    startSceneId: row.startSceneId,
    scenes: row.scenes.map(toEditorScene),
    embedSettings: toEmbedSettings(row),
  };
}

/**
 * Tour für die öffentliche Ansicht. Entwürfe sieht nur ihr Besitzer (Vorschau).
 * Gecacht pro Request, damit Metadaten und Seite sich eine Abfrage teilen.
 */
export const getPublicTour = cache(async (slug: string) => {
  const row = await queryTour(eq(tours.slug, slug));
  if (!row) return null;
  const isPreview = row.status !== "published";
  if (isPreview && row.project.ownerId !== (await getUserId())) return null;

  const visible = row.scenes.filter((s) => s.panoramaImage);
  const tour: PublicTour = {
    id: row.id,
    name: row.name,
    slug: row.slug,
    startSceneId: visible.some((s) => s.id === row.startSceneId)
      ? row.startSceneId
      : (visible[0]?.id ?? null),
    scenes: visible.map((s) => ({
      ...toSceneView(s),
      panoramaImage: {
        url: mediaUrl(s.panoramaImage!.storageKey),
        thumbnailUrl: thumbnailUrl(s.panoramaImage!),
      },
    })),
  };
  return {
    tour,
    isPreview,
    embedSettings: toEmbedSettings(row),
    allowedDomains: row.allowedDomains ?? [],
  };
});

const VIEW_WINDOW_DAYS = 30;

/** Projekte mit Touren, Vorschaubildern und Besuchen für die Übersicht. */
export async function getProjectOverview(userId: string) {
  const rows = await db.query.projects.findMany({
    where: eq(projects.ownerId, userId),
    orderBy: [desc(projects.updatedAt)],
    with: {
      tours: {
        columns: { id: true, name: true, slug: true, status: true, startSceneId: true, updatedAt: true },
        orderBy: (t, { desc }) => [desc(t.updatedAt)],
        with: {
          scenes: {
            columns: { id: true },
            with: { panoramaImage: { columns: { storageKey: true, thumbnailUrl: true } } },
            orderBy: (s, { asc }) => [asc(s.order), asc(s.createdAt)],
          },
        },
      },
    },
  });

  const tourIds = rows.flatMap((p) => p.tours.map((t) => t.id));
  const since = new Date(Date.now() - VIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const viewRows = tourIds.length
    ? await db
        .select({ tourId: analyticsEvents.tourId, views: count() })
        .from(analyticsEvents)
        .where(
          and(
            inArray(analyticsEvents.tourId, tourIds),
            eq(analyticsEvents.eventType, "tour_view"),
            gte(analyticsEvents.createdAt, since)
          )
        )
        .groupBy(analyticsEvents.tourId)
    : [];
  const views = new Map(viewRows.map((r) => [r.tourId, r.views]));

  return rows.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    tours: project.tours.map((tour) => {
      const cover =
        tour.scenes.find((s) => s.id === tour.startSceneId && s.panoramaImage) ??
        tour.scenes.find((s) => s.panoramaImage);
      return {
        id: tour.id,
        name: tour.name,
        slug: tour.slug,
        isPublished: tour.status === "published",
        sceneCount: tour.scenes.length,
        views: views.get(tour.id) ?? 0,
        coverUrl: cover?.panoramaImage ? thumbnailUrl(cover.panoramaImage) : null,
      };
    }),
  }));
}

export type ProjectOverview = Awaited<ReturnType<typeof getProjectOverview>>[number];
export type TourOverview = ProjectOverview["tours"][number];
