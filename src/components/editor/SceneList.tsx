"use client";

import { useState } from "react";
import { useDropzone } from "react-dropzone";
import {
  ArrowDown,
  ArrowUp,
  Flag,
  GripVertical,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PanoThumb } from "@/components/common/PanoThumb";
import { rejectToast } from "@/components/editor/SceneUploadZone";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { SceneUpload } from "@/hooks/useSceneUploads";
import { deleteScene, setStartScene, updateSceneName, updateSceneOrder } from "@/lib/actions/tours";
import { MAX_UPLOAD_BYTES, PANORAMA_ACCEPT } from "@/lib/upload";
import { cn, pluralize } from "@/lib/utils";
import { useEditorStore } from "@/store/editorStore";
import type { Scene } from "@/types/tour";

export async function renameScene(scene: Scene, value: string) {
  const name = value.trim();
  if (!name || name === scene.name) return;
  const { patchScene } = useEditorStore.getState();
  patchScene(scene.id, { name });
  const result = await updateSceneName(scene.id, name).catch(() => ({
    error: "Verbindung unterbrochen.",
  }));
  if ("error" in result) {
    patchScene(scene.id, { name: scene.name });
    toast.error("Name nicht gespeichert", { description: result.error });
  }
}

export async function makeStartScene(scene: Scene) {
  const { tour, patchTour } = useEditorStore.getState();
  if (!tour) return;
  const previous = tour.startSceneId;
  patchTour({ startSceneId: scene.id });
  const result = await setStartScene(tour.id, scene.id).catch(() => ({
    error: "Verbindung unterbrochen.",
  }));
  if ("error" in result) {
    patchTour({ startSceneId: previous });
    toast.error("Startszene nicht gespeichert", { description: result.error });
  } else {
    toast.success(`Der Rundgang beginnt jetzt in „${scene.name}“`);
  }
}

export function SceneList({
  uploads,
  onFiles,
}: {
  uploads: Record<string, SceneUpload>;
  onFiles: (files: File[]) => void;
}) {
  const scenes = useEditorStore((s) => s.tour?.scenes) ?? [];
  const tourId = useEditorStore((s) => s.tour?.id);
  const startSceneId = useEditorStore((s) => s.tour?.startSceneId) ?? scenes[0]?.id;
  const activeSceneId = useEditorStore((s) => s.activeSceneId);
  const { setActiveScene, reorderScenes, removeScene } = useEditorStore.getState();

  const [deleting, setDeleting] = useState<Scene | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);

  const { getInputProps, open } = useDropzone({
    onDropAccepted: onFiles,
    onDropRejected: rejectToast,
    accept: PANORAMA_ACCEPT,
    maxSize: MAX_UPLOAD_BYTES,
    noClick: true,
    noKeyboard: true,
    noDrag: true,
  });

  const move = async (from: number, to: number) => {
    if (!tourId || from === to || from < 0 || to < 0 || to >= scenes.length) return;
    const before = scenes.map((s) => s.id);
    const ids = [...before];
    ids.splice(to, 0, ...ids.splice(from, 1));
    reorderScenes(ids);
    const result = await updateSceneOrder(tourId, ids).catch(() => ({
      error: "Verbindung unterbrochen.",
    }));
    if ("error" in result) {
      reorderScenes(before);
      toast.error("Reihenfolge nicht gespeichert", { description: result.error });
    }
  };

  const endDrag = () => {
    setDragId(null);
    setOverId(null);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    const result = await deleteScene(deleting.id).catch(() => ({
      error: "Verbindung unterbrochen.",
    }));
    if ("error" in result) {
      toast.error("Szene nicht gelöscht", { description: result.error });
      return;
    }
    removeScene(deleting.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul className="flex-1 space-y-1 overflow-y-auto p-2">
        {scenes.map((scene, index) => {
          const upload = uploads[scene.id];
          const isActive = scene.id === activeSceneId;
          return (
            <li
              key={scene.id}
              draggable={renameId !== scene.id}
              onDragStart={(e) => {
                setDragId(scene.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", scene.name);
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setOverId(scene.id);
              }}
              onDrop={(e) => {
                if (!dragId) return;
                e.preventDefault();
                void move(scenes.findIndex((s) => s.id === dragId), index);
                endDrag();
              }}
              onDragEnd={endDrag}
              className={cn(
                "group relative flex items-center gap-1 rounded-lg pr-1 transition-colors",
                isActive ? "bg-accent" : "hover:bg-secondary/70",
                dragId === scene.id && "opacity-40",
                overId === scene.id && dragId !== scene.id && "outline-2 outline-dashed outline-primary"
              )}
            >
              <GripVertical
                aria-hidden
                className="size-4 shrink-0 cursor-grab text-muted-foreground/50 group-hover:text-muted-foreground max-lg:hidden"
              />
              {/* Ganze Zeile anklickbar, ohne Knöpfe ineinander zu schachteln */}
              <button
                type="button"
                onClick={() => setActiveScene(scene.id)}
                aria-current={isActive || undefined}
                aria-label={`Szene ${scene.name} öffnen`}
                className="absolute inset-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <PanoThumb
                src={scene.panoramaImage?.thumbnailUrl}
                sizes="160px"
                className="pointer-events-none my-1.5 h-12 w-18 shrink-0 rounded-md max-lg:ml-1.5"
              />
              <div className={cn("min-w-0 flex-1 px-1.5", renameId !== scene.id && "pointer-events-none")}>
                {renameId === scene.id ? (
                  <Input
                    defaultValue={scene.name}
                    aria-label="Name der Szene"
                    maxLength={100}
                    autoFocus
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => {
                      void renameScene(scene, e.currentTarget.value);
                      setRenameId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") {
                        e.currentTarget.value = scene.name;
                        e.currentTarget.blur();
                      }
                    }}
                    className="relative h-8 px-2"
                  />
                ) : (
                  <p className="truncate text-sm font-medium">{scene.name}</p>
                )}
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  {upload?.error ? (
                    <>
                      <TriangleAlert className="size-3 text-destructive" />
                      Upload fehlgeschlagen
                    </>
                  ) : upload ? (
                    <>
                      <Loader2 className="size-3 animate-spin" />
                      {upload.progress < 100 ? `${upload.progress} %` : "Wird aufbereitet"}
                    </>
                  ) : scene.id === startSceneId ? (
                    <>
                      <Flag className="size-3" />
                      Startszene
                    </>
                  ) : (
                    pluralize(scene.hotspots.length, "Hotspot", "Hotspots")
                  )}
                </p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Aktionen für ${scene.name}`}
                  className="relative grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground"
                >
                  <MoreVertical className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => setRenameId(scene.id)}>
                    <Pencil />
                    Umbenennen
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => makeStartScene(scene)}
                    disabled={scene.id === startSceneId}
                  >
                    <Flag />
                    Als Startszene setzen
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => move(index, index - 1)} disabled={index === 0}>
                    <ArrowUp />
                    Nach oben
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => move(index, index + 1)}
                    disabled={index === scenes.length - 1}
                  >
                    <ArrowDown />
                    Nach unten
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleting(scene)}>
                    <Trash2 />
                    Löschen
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ul>

      <div className="border-t p-3">
        <input {...getInputProps()} />
        <Button variant="outline" className="w-full" onClick={open}>
          <Plus />
          Panoramen hinzufügen
        </Button>
      </div>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(next) => !next && setDeleting(null)}
        title={`„${deleting?.name ?? ""}“ löschen?`}
        description="Panorama und Hotspots dieser Szene gehen verloren. Übergänge aus anderen Szenen verlieren ihr Ziel."
        confirmLabel="Szene löschen"
        onConfirm={handleDelete}
      />
    </div>
  );
}
