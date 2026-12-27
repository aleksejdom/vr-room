export type HotspotType = "scene_link" | "info_text" | "url_link" | "image" | "video" | "room_label";

export type TourStatus = "draft" | "published" | "archived";

interface BaseHotspot {
  id: string;
  sceneId: string;
  pitch: number;
  yaw: number;
  label?: string;
  /** Icon-ID aus HOTSPOT_ICONS (src/lib/hotspot-icons.ts) */
  iconType: string;
  iconColor: string;
  order: number;
}

export interface SceneLinkHotspot extends BaseHotspot {
  type: "scene_link";
  content: {
    targetSceneId: string;
    transitionType?: "fade" | "instant";
  };
}

export interface InfoTextHotspot extends BaseHotspot {
  type: "info_text";
  content: {
    title: string;
    description?: string;
    imageUrl?: string;
  };
}

export interface UrlLinkHotspot extends BaseHotspot {
  type: "url_link";
  content: {
    url: string;
    openInNewTab: boolean;
  };
}

export interface VideoHotspot extends BaseHotspot {
  type: "video";
  content: {
    videoUrl: string;
    autoplay: boolean;
    thumbnail?: string;
  };
}

export interface ImageHotspot extends BaseHotspot {
  type: "image";
  content: {
    images: { url: string; caption?: string }[];
  };
}

/** Beschilderung: Text wird direkt im Panorama angezeigt, kein Klick nötig */
export interface RoomLabelHotspot extends BaseHotspot {
  type: "room_label";
  content: {
    text: string;
  };
}

export type Hotspot =
  | SceneLinkHotspot
  | InfoTextHotspot
  | UrlLinkHotspot
  | VideoHotspot
  | ImageHotspot
  | RoomLabelHotspot;

export interface PanoramaImage {
  id: string;
  sceneId: string;
  storageKey: string;
  url: string;
  thumbnailUrl: string;
  width: number | null;
  height: number | null;
  fileSize: number | null;
}

export interface Scene {
  id: string;
  tourId: string;
  name: string;
  order: number;
  initialYaw: number;
  initialPitch: number;
  initialZoom: number;
  /** Begradigungswinkel der Auto-Horizont-Ausrichtung (Grad, sphereCorrection) */
  horizonTilt: number;
  horizonRoll: number;
  ambientAudio: string | null;
  panoramaImage: PanoramaImage | null;
  hotspots: Hotspot[];
}

export interface EmbedSettings {
  defaultWidth: string;
  defaultHeight: string;
  showControls: boolean;
  showTitle: boolean;
  showFullscreen: boolean;
  autoRotate: boolean;
  autoRotateSpeed: number;
}

export interface Tour {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  status: TourStatus;
  startSceneId: string | null;
  scenes: Scene[];
  embedSettings: EmbedSettings;
}

/** Auf der öffentlichen Seite haben alle Szenen ein Bild */
export type PublicScene = Omit<Scene, "tourId" | "ambientAudio" | "panoramaImage"> & {
  panoramaImage: { url: string; thumbnailUrl: string };
};

export interface PublicTour {
  id: string;
  name: string;
  slug: string;
  startSceneId: string | null;
  scenes: PublicScene[];
}
