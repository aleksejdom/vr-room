"use client";

import { useEffect, useRef, useState } from "react";
import { PanoramaViewer, type PanoramaViewerRef } from "@/components/viewer/PanoramaViewer";
import type { Hotspot } from "@/types/tour";

const START_ROLL = 7;
const LEVEL_DELAY_MS = 700;
const LEVEL_DURATION_MS = 1700;

const link = (id: string, yaw: number, pitch: number, target: string, label: string): Hotspot => ({
  id,
  sceneId: "",
  type: "scene_link",
  yaw,
  pitch,
  label,
  iconType: "footprints",
  iconColor: "#ffffff",
  order: 0,
  content: { targetSceneId: target },
});

const SCENES = {
  wohnen: {
    image: "/demo/wohnen.jpg",
    preview: "/demo/wohnen-thumb.jpg",
    yaw: 12,
    hotspots: [link("demo-1", 101, -15, "kueche", "Zur Küche")],
  },
  kueche: {
    image: "/demo/kueche.jpg",
    preview: "/demo/kueche-thumb.jpg",
    yaw: 2,
    hotspots: [link("demo-2", -86, -17, "wohnen", "Ins Wohnzimmer")],
  },
};

/**
 * Echter Rundgang auf der Startseite. Die Aufnahme startet schief und spielt
 * sich ein wie eine Wasserwaage: dieselbe Horizont-Korrektur wie im Editor.
 */
export function DemoTour() {
  const [sceneId, setSceneId] = useState<keyof typeof SCENES>("wohnen");
  const [ready, setReady] = useState(false);
  const [roll, setRoll] = useState(START_ROLL);
  const viewerRef = useRef<PanoramaViewerRef>(null);
  const isLevel = roll === 0;

  useEffect(() => {
    if (!ready) return;
    let frame = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame = requestAnimationFrame(() => setRoll(0));
      return () => cancelAnimationFrame(frame);
    }
    const start = performance.now() + LEVEL_DELAY_MS;
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / LEVEL_DURATION_MS));
      // Gedämpftes Einpendeln, wie die Blase in der Libelle
      setRoll(t === 1 ? 0 : START_ROLL * Math.pow(1 - t, 2) * Math.cos(t * Math.PI * 2.2));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  const scene = SCENES[sceneId];

  return (
    <div className="relative h-full w-full">
      <PanoramaViewer
        ref={viewerRef}
        imageUrl={scene.image}
        previewUrl={scene.preview}
        hotspots={scene.hotspots}
        initialYaw={scene.yaw}
        initialPitch={-4}
        initialZoom={20}
        // In Blickrichtung Yaw 0 kippt die Korrektur um die Z-Achse das Bild seitlich
        horizonRoll={sceneId === "wohnen" ? roll : 0}
        embedding="page"
        onReady={() => setReady(true)}
        onHotspotClick={async (h) => {
          if (h.type !== "scene_link") return;
          await viewerRef.current?.animateTo(h.yaw, h.pitch);
          setSceneId(h.content.targetSceneId as keyof typeof SCENES);
        }}
      />
      <LevelReadout roll={roll} visible={ready} isLevel={isLevel} />
    </div>
  );
}

/** Die Libelle: Blase wandert mit der Neigung und steht am Ende in der Mitte. */
function LevelReadout({ roll, visible, isLevel }: { roll: number; visible: boolean; isLevel: boolean }) {
  if (!visible) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center">
      <div className="on-pano flex items-center gap-4 rounded-full py-2 pr-5 pl-2">
        <svg viewBox="0 0 120 32" className="h-8 w-30" aria-hidden="true">
          <rect width="120" height="32" rx="16" fill="var(--level)" />
          <circle cx={60 + (roll / START_ROLL) * 38} cy="16" r="11" fill="#fff" />
          <path d="M46 0v32M74 0v32" stroke="var(--ink)" strokeWidth="2" />
        </svg>
        <span className="text-sm font-medium">
          {isLevel ? (
            <>
              <span className="pointer-coarse:hidden">Zieh am Bild und sieh dich um</span>
              <span className="hidden pointer-coarse:inline">Mit zwei Fingern umsehen</span>
            </>
          ) : (
            "Horizont wird begradigt"
          )}
        </span>
      </div>
    </div>
  );
}
