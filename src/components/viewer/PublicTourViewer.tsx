"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { LayoutGrid, Maximize, Minimize, Minus, Pause, Play, Plus, Share2 } from "lucide-react";
import { nanoid } from "nanoid";
import { LogoMark } from "@/components/common/Logo";
import { PanoThumb } from "@/components/common/PanoThumb";
import { HotspotModal } from "@/components/viewer/HotspotModal";
import { PanoramaViewer, type PanoramaViewerRef } from "@/components/viewer/PanoramaViewer";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import type { EmbedSettings, Hotspot, PublicTour } from "@/types/tour";

export type ViewerOptions = Pick<
  EmbedSettings,
  "showTitle" | "showControls" | "showFullscreen" | "autoRotate" | "autoRotateSpeed"
> & { showBranding: boolean; showShare: boolean };

const DEFAULT_OPTIONS: ViewerOptions = {
  showTitle: true,
  showControls: true,
  showFullscreen: true,
  autoRotate: false,
  autoRotateSpeed: 1,
  showBranding: true,
  showShare: true,
};

export function PublicTourViewer({
  tour,
  options,
  /** Vorschau des Besitzers: zählt nicht als Besuch */
  isPreview = false,
}: {
  tour: PublicTour;
  options?: Partial<ViewerOptions>;
  isPreview?: boolean;
}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const viewerRef = useRef<PanoramaViewerRef>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const navigatingRef = useRef(false);

  const [activeSceneId, setActiveSceneId] = useState(tour.startSceneId);
  const [openHotspot, setOpenHotspot] = useState<Hotspot | null>(null);
  const [stripVisible, setStripVisible] = useState(true);
  const [rotating, setRotating] = useState(opts.autoRotate);

  const activeScene = tour.scenes.find((s) => s.id === activeSceneId) ?? tour.scenes[0];
  const track = useTracking(tour.id, !isPreview);

  useEffect(() => track("tour_view"), [track]);
  useEffect(() => {
    if (activeSceneId) track("scene_view", activeSceneId);
  }, [activeSceneId, track]);

  usePreloadScenes(tour, activeSceneId);

  useEffect(() => {
    stripRef.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeSceneId]);

  const handleHotspotClick = async (hotspot: Hotspot) => {
    // Raumschilder sind reine Beschriftung
    if (hotspot.type === "room_label" || navigatingRef.current) return;
    track("hotspot_click", activeSceneId ?? undefined, hotspot.id);

    if (hotspot.type !== "scene_link") {
      setOpenHotspot(hotspot);
      return;
    }
    const { targetSceneId } = hotspot.content;
    if (!tour.scenes.some((s) => s.id === targetSceneId)) return;
    navigatingRef.current = true;
    await viewerRef.current?.animateTo(hotspot.yaw, hotspot.pitch);
    setActiveSceneId(targetSceneId);
    setTimeout(() => {
      navigatingRef.current = false;
    }, 600);
  };

  const share = async () => {
    const url = `${window.location.origin}/tour/${tour.slug}`;
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      // Abbrechen des Teilen-Dialogs ist kein Fehler
      await navigator.share({ title: tour.name, url }).catch(() => {});
    } else {
      await copyText(url, "Link kopiert");
    }
  };

  if (!activeScene) {
    return (
      <div className="grid h-full place-items-center bg-ink p-6 text-center text-white">
        <p>
          <span className="block text-lg font-semibold">{tour.name}</span>
          <span className="text-white/75">Dieser Rundgang hat noch keine Bilder.</span>
        </p>
      </div>
    );
  }

  const hasStrip = opts.showControls && tour.scenes.length > 1;

  return (
    <div className="relative h-full w-full overflow-hidden bg-ink">
      <PanoramaViewer
        ref={viewerRef}
        imageUrl={activeScene.panoramaImage.url}
        previewUrl={activeScene.panoramaImage.thumbnailUrl}
        hotspots={activeScene.hotspots}
        initialYaw={activeScene.initialYaw}
        initialPitch={activeScene.initialPitch}
        initialZoom={activeScene.initialZoom}
        horizonTilt={activeScene.horizonTilt}
        horizonRoll={activeScene.horizonRoll}
        autoRotateSpeed={rotating ? opts.autoRotateSpeed : 0}
        onHotspotClick={handleHotspotClick}
      />

      {opts.showTitle && (
        <div className="on-pano pointer-events-none absolute top-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg px-4 py-2.5">
          <h1 className="truncate text-base leading-tight font-semibold">{tour.name}</h1>
          <p aria-live="polite" className="truncate text-sm text-white/80">
            {activeScene.name}
            {isPreview && " (Vorschau, noch nicht öffentlich)"}
          </p>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3">
        <div className="flex items-end justify-between gap-2">
          <div className="pointer-events-auto flex gap-1.5">
            {hasStrip && (
              <ControlButton
                label={stripVisible ? "Szenen ausblenden" : "Szenen einblenden"}
                pressed={stripVisible}
                onClick={() => setStripVisible((v) => !v)}
              >
                <LayoutGrid />
              </ControlButton>
            )}
            {opts.showBranding && (
               
              <a
                href="/"
                target="_blank"
                rel="noopener"
                className="on-pano flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-ink max-sm:hidden"
              >
                <LogoMark className="h-4" />
                VR-Rooms
              </a>
            )}
          </div>

          <div className="pointer-events-auto flex gap-1.5">
            {opts.showControls && (
              <>
                <ControlButton
                  label={rotating ? "Drehung anhalten" : "Langsam drehen"}
                  onClick={() => setRotating((v) => !v)}
                >
                  {rotating ? <Pause /> : <Play />}
                </ControlButton>
                <ControlButton
                  label="Herauszoomen"
                  onClick={() => viewerRef.current?.zoomBy(-20)}
                  className="max-sm:hidden"
                >
                  <Minus />
                </ControlButton>
                <ControlButton
                  label="Heranzoomen"
                  onClick={() => viewerRef.current?.zoomBy(20)}
                  className="max-sm:hidden"
                >
                  <Plus />
                </ControlButton>
              </>
            )}
            {opts.showShare && !isPreview && (
              <ControlButton label="Rundgang teilen" onClick={share}>
                <Share2 />
              </ControlButton>
            )}
            {opts.showFullscreen && <FullscreenButton />}
          </div>
        </div>

        {hasStrip && stripVisible && (
          <nav aria-label="Szenen" className="pointer-events-auto -mx-3 -mb-3">
            <div ref={stripRef} className="scrollbar-hide flex gap-2 overflow-x-auto p-3 pt-1">
              {tour.scenes.map((scene) => {
                const isActive = scene.id === activeScene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    aria-current={isActive || undefined}
                    onClick={() => setActiveSceneId(scene.id)}
                    className={cn(
                      "on-pano relative w-32 shrink-0 overflow-hidden rounded-lg text-left outline-offset-2 outline-white focus-visible:outline-3 sm:w-36",
                      isActive && "ring-3 ring-level"
                    )}
                  >
                    <PanoThumb
                      src={scene.panoramaImage.thumbnailUrl}
                      sizes="288px"
                      className="h-16 w-full sm:h-18"
                    />
                    <span className="block truncate px-2.5 py-1.5 text-sm">{scene.name}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      <HotspotModal hotspot={openHotspot} onClose={() => setOpenHotspot(null)} />
    </div>
  );
}

function ControlButton({
  label,
  pressed,
  onClick,
  className,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "on-pano grid size-11 place-items-center rounded-lg outline-offset-2 outline-white hover:bg-ink focus-visible:outline-3 [&_svg]:size-5",
        className
      )}
    >
      {children}
    </button>
  );
}

const subscribeFullscreen = (onChange: () => void) => {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
};

function FullscreenButton() {
  const active = useSyncExternalStore(
    subscribeFullscreen,
    () => !!document.fullscreenElement,
    () => false
  );
  // iPhones kennen keinen Vollbildmodus für Webseiten
  const supported = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenEnabled,
    () => false
  );
  if (!supported) return null;

  // Das ganze Dokument, nicht nur den Viewer: Hotspot-Fenster hängen am <body>
  const toggle = () =>
    (active ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
      () => {}
    );
  return (
    <ControlButton label={active ? "Vollbild beenden" : "Vollbild"} onClick={toggle}>
      {active ? <Minimize /> : <Maximize />}
    </ControlButton>
  );
}

function useTracking(tourId: string, enabled: boolean) {
  const [sessionId] = useState(() => nanoid());
  return useCallback(
    (eventType: string, sceneId?: string, hotspotId?: string) => {
      if (!enabled) return;
      void fetch("/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tourId, sceneId, hotspotId, eventType, sessionId }),
        keepalive: true,
      }).catch(() => {});
    },
    [tourId, enabled, sessionId]
  );
}

/**
 * Lädt die übrigen Panoramen im Hintergrund in den HTTP-Cache, damit
 * Szenenwechsel ohne Wartezeit laufen: verlinkte Szenen zuerst, dann der Rest.
 * Im Datensparmodus nur, was von hier aus direkt erreichbar ist.
 */
function usePreloadScenes(tour: PublicTour, activeSceneId: string | null) {
  const loaded = useRef<Set<string>>(new Set());

  useEffect(() => {
    const current = tour.scenes.find((s) => s.id === activeSceneId);
    if (current) loaded.current.add(current.panoramaImage.url);

    const linkedIds = new Set(
      current?.hotspots.flatMap((h) => (h.type === "scene_link" ? [h.content.targetSceneId] : []))
    );
    const linked = tour.scenes.filter((s) => linkedIds.has(s.id));
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    const candidates = connection?.saveData ? linked : [...linked, ...tour.scenes];
    const queue = [...new Set(candidates.map((s) => s.panoramaImage.url))].filter(
      (url) => !loaded.current.has(url)
    );
    if (queue.length === 0) return;

    const controller = new AbortController();
    // Kurz warten, damit das aktive Panorama zuerst Bandbreite bekommt
    const timer = setTimeout(async () => {
      for (const url of queue) {
        try {
          const res = await fetch(url, { priority: "low", signal: controller.signal });
          await res.blob(); // Body vollständig lesen, sonst landet er nicht im Cache
          loaded.current.add(url);
        } catch {
          if (controller.signal.aborted) return;
          // Offline o. ä.: die Szene lädt dann beim Klick regulär
        }
      }
    }, 1000);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeSceneId, tour.scenes]);
}
