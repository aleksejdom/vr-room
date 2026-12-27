import {
  Footprints,
  Image as ImageIcon,
  Info,
  Link2,
  Play,
  Signpost,
  type LucideIcon,
} from "lucide-react";
import type { Hotspot, HotspotType, Scene } from "@/types/tour";

export const HOTSPOT_TYPES: Record<
  HotspotType,
  { label: string; icon: LucideIcon; marker: string }
> = {
  scene_link: { label: "Übergang", icon: Footprints, marker: "arrow" },
  info_text: { label: "Info", icon: Info, marker: "info" },
  image: { label: "Bilder", icon: ImageIcon, marker: "camera" },
  video: { label: "Video", icon: Play, marker: "play" },
  url_link: { label: "Weblink", icon: Link2, marker: "link" },
  room_label: { label: "Raumschild", icon: Signpost, marker: "arrow" },
};

function defaultContent(type: HotspotType, scenes: Scene[], sceneId: string) {
  switch (type) {
    case "scene_link": {
      const index = scenes.findIndex((s) => s.id === sceneId);
      const next = scenes[index + 1] ?? scenes.find((s) => s.id !== sceneId);
      return { targetSceneId: next?.id ?? "", transitionType: "fade" };
    }
    case "info_text":
      return { title: "", description: "" };
    case "url_link":
      return { url: "", openInNewTab: true };
    case "video":
      return { videoUrl: "", autoplay: false };
    case "image":
      return { images: [] };
    case "room_label":
      return { text: scenes.find((s) => s.id === sceneId)?.name ?? "Raum" };
  }
}

export function createHotspot(
  type: HotspotType,
  scene: Scene,
  scenes: Scene[],
  position: { pitch: number; yaw: number }
): Hotspot {
  return {
    id: crypto.randomUUID(),
    sceneId: scene.id,
    type,
    ...position,
    label: "",
    iconType: HOTSPOT_TYPES[type].marker,
    iconColor: "#ffffff",
    order: scene.hotspots.length,
    content: defaultContent(type, scenes, scene.id),
  } as Hotspot;
}

/** Name in der Hotspot-Liste */
export function hotspotTitle(h: Hotspot, scenes: { id: string; name: string }[]): string {
  if (h.type === "room_label") return h.content.text || HOTSPOT_TYPES.room_label.label;
  if (h.label) return h.label;
  if (h.type === "scene_link") {
    const target = scenes.find((s) => s.id === h.content.targetSceneId);
    if (target) return `Nach ${target.name}`;
  }
  if (h.type === "info_text" && h.content.title) return h.content.title;
  return HOTSPOT_TYPES[h.type].label;
}

/** Was fehlt, damit Besucher mit dem Hotspot etwas anfangen können? */
export function hotspotProblem(h: Hotspot, scenes: { id: string }[]): string | null {
  switch (h.type) {
    case "scene_link":
      return scenes.some((s) => s.id === h.content.targetSceneId) ? null : "Zielszene fehlt";
    case "info_text":
      return h.content.title || h.content.description ? null : "Text fehlt";
    case "url_link":
      return h.content.url && h.content.url !== "https://" ? null : "Adresse fehlt";
    case "video":
      return h.content.videoUrl ? null : "Video-Adresse fehlt";
    case "image":
      return h.content.images.length > 0 ? null : "Noch kein Bild";
    case "room_label":
      return h.content.text ? null : "Text fehlt";
  }
}
