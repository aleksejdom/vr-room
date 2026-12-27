import { z } from "zod";

export const uuidSchema = z.uuid();
export const nameSchema = z.string().trim().min(1).max(100);

const angle = (limit: number) => z.number().min(-limit).max(limit);
const text = (max: number) => z.string().max(max);

const base = {
  id: z.uuid(),
  pitch: angle(90),
  // PSV liefert je nach Rechenweg 0…360 oder −180…180
  yaw: angle(360),
  label: text(200).nullish(),
  iconType: text(40),
  iconColor: z.string().regex(/^#[0-9a-f]{6}$/i),
};

// Unfertige Hotspots (leere URL, noch keine Zielszene) sind erlaubt: der Editor
// speichert automatisch, also auch mitten in der Eingabe. Ob eine URL sicher
// ist, entscheidet safeHttpUrl() dort, wo sie geöffnet wird.
export const hotspotSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("scene_link"),
    content: z.object({
      targetSceneId: z.union([z.uuid(), z.literal("")]),
      transitionType: z.enum(["fade", "instant"]).optional(),
    }),
  }),
  z.object({
    ...base,
    type: z.literal("info_text"),
    content: z.object({
      title: text(200),
      description: text(5000).optional(),
      imageUrl: text(2000).optional(),
    }),
  }),
  z.object({
    ...base,
    type: z.literal("url_link"),
    content: z.object({ url: text(2000), openInNewTab: z.boolean().default(true) }),
  }),
  z.object({
    ...base,
    type: z.literal("video"),
    content: z.object({
      videoUrl: text(2000),
      autoplay: z.boolean().default(false),
      thumbnail: text(2000).optional(),
    }),
  }),
  z.object({
    ...base,
    type: z.literal("image"),
    content: z.object({
      images: z.array(z.object({ url: text(2000), caption: text(300).optional() })).max(20),
    }),
  }),
  z.object({
    ...base,
    type: z.literal("room_label"),
    content: z.object({ text: text(100) }),
  }),
]);

export const sceneHotspotsSchema = z
  .array(z.object({ sceneId: z.uuid(), hotspots: z.array(hotspotSchema).max(200) }))
  .max(200);

const cssSize = z
  .string()
  .trim()
  .regex(/^\d{1,4}(px|%|vh|vw|rem)$/, "Größe mit Einheit angeben, z. B. 100% oder 600px");

export const embedSettingsSchema = z.object({
  defaultWidth: cssSize,
  defaultHeight: cssSize,
  showControls: z.boolean(),
  showTitle: z.boolean(),
  showFullscreen: z.boolean(),
  autoRotate: z.boolean(),
  autoRotateSpeed: z.number().min(0.1).max(5),
});
export type EmbedSettingsInput = z.infer<typeof embedSettingsSchema>;
