"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Loader2, Ruler, ScanEye, X } from "lucide-react";
import { toast } from "sonner";
import { EditorToolbar } from "@/components/editor/EditorToolbar";
import { HotspotPanel } from "@/components/editor/HotspotPanel";
import { LevelCorrectionPanel } from "@/components/editor/LevelCorrectionPanel";
import { SceneList } from "@/components/editor/SceneList";
import { ScenePanel } from "@/components/editor/ScenePanel";
import { SceneUploadZone } from "@/components/editor/SceneUploadZone";
import { SharePanel } from "@/components/editor/SharePanel";
import { PanoramaViewer, type PanoramaViewerRef } from "@/components/viewer/PanoramaViewer";
import { useAutosave } from "@/hooks/useAutosave";
import { useSceneUploads } from "@/hooks/useSceneUploads";
import { updateSceneViewport } from "@/lib/actions/tours";
import { createHotspot, HOTSPOT_TYPES } from "@/lib/hotspot-types";
import { cn } from "@/lib/utils";
import { useActiveScene, useEditorStore, type EditorPanel } from "@/store/editorStore";
import type { Tour } from "@/types/tour";

const RAD_TO_DEG = 180 / Math.PI;

const PANELS: { id: EditorPanel; label: string }[] = [
  { id: "scenes", label: "Szenen" },
  { id: "hotspots", label: "Hotspots" },
  { id: "scene", label: "Ansicht" },
  { id: "share", label: "Teilen" },
];

/**
 * Der Editor übernimmt die Tour einmal in den Store und führt sie dort weiter.
 * Spätere Server-Renderings (nach Server-Actions) ändern den Store nicht, sonst
 * gingen gerade getippte Änderungen verloren.
 */
export function TourEditor({ initialTour }: { initialTour: Tour }) {
  const [initial] = useState(initialTour);
  const isLoaded = useEditorStore((s) => s.tour?.id === initial.id);

  useEffect(() => {
    useEditorStore.getState().setTour(initial);
  }, [initial]);

  if (!isLoaded) {
    return (
      <div className="grid h-dvh place-items-center" role="status">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
        <span className="sr-only">Editor lädt</span>
      </div>
    );
  }
  return <Editor />;
}

function Editor() {
  const tour = useEditorStore((s) => s.tour)!;
  const activeScene = useActiveScene();
  const placingType = useEditorStore((s) => s.placingType);
  const selectedHotspotId = useEditorStore((s) => s.selectedHotspotId);
  const isLevelPanelOpen = useEditorStore((s) => s.isLevelPanelOpen);
  const panel = useEditorStore((s) => s.panel);
  const {
    addHotspot,
    updateHotspot,
    selectHotspot,
    cancelPlacing,
    patchScene,
    setLevelPanelOpen,
    setPanel,
  } = useEditorStore.getState();

  const viewerRef = useRef<PanoramaViewerRef>(null);
  const flush = useAutosave();
  const { uploads, addFiles, uploadToScene } = useSceneUploads();
  const [savingView, setSavingView] = useState(false);

  useEffect(() => {
    if (!placingType) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && cancelPlacing();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [placingType, cancelPlacing]);

  const placeHotspot = (pitch: number, yaw: number) => {
    if (!placingType || !activeScene) return;
    addHotspot(createHotspot(placingType, activeScene, tour.scenes, { pitch, yaw }));
  };

  const placeInCenter = () => {
    const position = viewerRef.current?.getPosition();
    if (position) placeHotspot(position.pitch, position.yaw);
  };

  const saveView = async () => {
    const view = viewerRef.current?.getPosition();
    if (!activeScene || !view) return;
    setSavingView(true);
    const result = await updateSceneViewport(activeScene.id, view.yaw, view.pitch, view.zoom).catch(
      () => ({ error: "Verbindung unterbrochen." })
    );
    setSavingView(false);
    if ("error" in result) {
      toast.error("Startansicht nicht gespeichert", { description: result.error });
      return;
    }
    patchScene(activeScene.id, {
      initialYaw: view.yaw,
      initialPitch: view.pitch,
      initialZoom: view.zoom,
    });
    toast.success(`„${activeScene.name}“ öffnet jetzt mit dieser Ansicht`);
  };

  const image = activeScene?.panoramaImage;
  const upload = activeScene && uploads[activeScene.id];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-card">
      <EditorToolbar flush={flush} />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside aria-label="Szenen" className="hidden w-72 shrink-0 flex-col border-r lg:flex">
          <SceneList uploads={uploads} onFiles={addFiles} />
        </aside>

        <main className="relative h-[42dvh] shrink-0 overflow-hidden bg-ink lg:h-auto lg:min-w-0 lg:flex-1">
          {activeScene && image ? (
            <>
              <PanoramaViewer
                ref={viewerRef}
                imageUrl={image.url}
                previewUrl={image.thumbnailUrl}
                hotspots={activeScene.hotspots}
                selectedHotspotId={selectedHotspotId}
                initialYaw={activeScene.initialYaw}
                initialPitch={activeScene.initialPitch}
                initialZoom={activeScene.initialZoom}
                horizonTilt={activeScene.horizonTilt}
                horizonRoll={activeScene.horizonRoll}
                showLevelGrid={isLevelPanelOpen}
                onHotspotClick={(h) => selectHotspot(h.id)}
                onSphereClick={(pitch, yaw) => placeHotspot(pitch * RAD_TO_DEG, yaw * RAD_TO_DEG)}
                onHotspotMove={(id, pitch, yaw) => updateHotspot(activeScene.id, id, { pitch, yaw })}
                isEditorMode
                isPlacingHotspot={!!placingType}
              />

              {placingType ? (
                <div
                  role="status"
                  className="absolute inset-x-2 top-2 z-10 mx-auto flex w-fit max-w-[calc(100%-1rem)] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-level py-1.5 pr-1.5 pl-4 text-sm font-medium text-ink shadow-lg"
                >
                  <span>{HOTSPOT_TYPES[placingType].label}: Klick auf die Stelle im Bild</span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      onClick={placeInCenter}
                      className="flex h-9 items-center gap-1.5 rounded-md bg-ink px-3 text-white"
                    >
                      <Crosshair className="size-4" />
                      In die Bildmitte
                    </button>
                    <button
                      type="button"
                      onClick={cancelPlacing}
                      aria-label="Setzen abbrechen"
                      className="grid size-9 place-items-center rounded-md hover:bg-ink/10"
                    >
                      <X className="size-4" />
                    </button>
                  </span>
                </div>
              ) : (
                <div className="absolute top-2 right-2 z-10 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLevelPanelOpen(!isLevelPanelOpen)}
                    aria-pressed={isLevelPanelOpen}
                    className={cn(
                      "flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium",
                      isLevelPanelOpen ? "bg-level text-ink" : "on-pano hover:bg-ink"
                    )}
                  >
                    <Ruler className="size-4" />
                    Horizont
                  </button>
                  <button
                    type="button"
                    onClick={saveView}
                    disabled={savingView}
                    title="Besucher sehen diese Blickrichtung zuerst, wenn sie die Szene betreten"
                    className="on-pano flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-ink"
                  >
                    {savingView ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ScanEye className="size-4" />
                    )}
                    Als Startansicht
                  </button>
                </div>
              )}

              {isLevelPanelOpen && (
                <LevelCorrectionPanel
                  key={activeScene.id}
                  scene={activeScene}
                  getYawDeg={() => viewerRef.current?.getPosition()?.yaw ?? null}
                  onClose={() => setLevelPanelOpen(false)}
                />
              )}
              {upload && !upload.error && (
                <p
                  role="status"
                  className="on-pano absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg px-4 py-2 text-sm"
                >
                  <Loader2 className="size-4 animate-spin" />
                  {upload.progress < 100
                    ? `Neues Bild lädt hoch, ${upload.progress} %`
                    : "Neues Bild wird aufbereitet"}
                </p>
              )}
            </>
          ) : (
            <SceneUploadZone
              key={activeScene?.id ?? "empty"}
              title={
                activeScene ? `Panorama für „${activeScene.name}“` : "Beginne mit deinen Panoramen"
              }
              upload={upload}
              onFiles={addFiles}
              onRetry={() => activeScene && upload && uploadToScene(activeScene.id, upload.file)}
            />
          )}
        </main>

        <section
          aria-label="Einstellungen"
          className="flex min-h-0 flex-1 flex-col lg:w-84 lg:flex-none lg:border-l"
        >
          <div role="group" aria-label="Bereich" className="flex shrink-0 border-b px-2">
            {PANELS.map(({ id, label }) => {
              // Am Desktop steht die Szenenliste links, dort gibt es keinen Tab
              const selected = panel === id;
              const fallback = panel === "scenes" && id === "hotspots";
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected || fallback}
                  onClick={() => setPanel(id)}
                  className={cn(
                    "-mb-px h-11 flex-1 border-b-3 border-transparent px-1 text-sm font-medium text-muted-foreground hover:text-foreground",
                    selected && "border-ink text-foreground",
                    fallback && "lg:border-ink lg:text-foreground",
                    id === "scenes" && "lg:hidden"
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {panel === "scenes" && (
            <div className="flex min-h-0 flex-1 flex-col lg:hidden">
              <SceneList uploads={uploads} onFiles={addFiles} />
            </div>
          )}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto",
              panel === "scenes" && "hidden lg:block"
            )}
          >
            {(panel === "hotspots" || panel === "scenes") && (
              <HotspotPanel onFocus={(h) => viewerRef.current?.lookAt(h.yaw, h.pitch)} />
            )}
            {panel === "scene" && (
              <ScenePanel uploads={uploads} onReplace={uploadToScene} onSaveView={saveView} />
            )}
            {panel === "share" && <SharePanel />}
          </div>
        </section>
      </div>
    </div>
  );
}
