"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { confirmPanoramaUpload, createScene } from "@/lib/actions/tours";
import { sceneNameFromFile, uploadPanorama } from "@/lib/upload";
import { useEditorStore } from "@/store/editorStore";

export interface SceneUpload {
  file: File;
  /** 0–100; ab 100 verarbeitet der Server das Bild */
  progress: number;
  error?: string;
}

/**
 * Lädt Panoramen in den Editor. Jede Datei wird zu einer eigenen Szene, benannt
 * nach dem Dateinamen. Hochgeladen wird nacheinander, damit große Bilder sich
 * nicht gegenseitig ausbremsen.
 */
export function useSceneUploads() {
  const [uploads, setUploads] = useState<Record<string, SceneUpload>>({});

  const uploadToScene = useCallback(async (sceneId: string, file: File) => {
    const update = (patch: Partial<SceneUpload>) =>
      setUploads((all) => ({
        ...all,
        [sceneId]: { ...(all[sceneId] ?? { progress: 0 }), file, ...patch },
      }));

    update({ progress: 0, error: undefined });
    try {
      const image = await uploadPanorama(file, sceneId, (progress) => update({ progress }));
      const result = await confirmPanoramaUpload(sceneId, image);
      if ("error" in result) throw new Error(result.error);

      useEditorStore.getState().setScenePanorama(sceneId, {
        storageKey: image.key,
        url: image.url,
        thumbnailUrl: image.thumbnailUrl,
        width: image.width,
        height: image.height,
        fileSize: image.fileSize,
      });
      setUploads((all) => {
        const rest = { ...all };
        delete rest[sceneId];
        return rest;
      });
      if (image.height > 0 && Math.abs(image.width / image.height - 2) > 0.05) {
        toast.warning(`„${file.name}“ ist kein 2:1-Panorama`, {
          description: "Das Bild kann im Rundgang verzerrt aussehen.",
        });
      }
    } catch (err) {
      update({ error: err instanceof Error ? err.message : "Upload fehlgeschlagen." });
    }
  }, []);

  const addFiles = useCallback(
    async (files: File[]) => {
      const { tour, activeSceneId } = useEditorStore.getState();
      if (!tour || files.length === 0) return;

      // Eine leere, geöffnete Szene zuerst füllen, statt eine zweite anzulegen
      const active = tour.scenes.find((s) => s.id === activeSceneId);
      const queue: { sceneId: string; file: File }[] = [];
      let rest = files;
      if (active && !active.panoramaImage) {
        queue.push({ sceneId: active.id, file: files[0] });
        rest = files.slice(1);
      }

      for (const file of rest) {
        const result = await createScene(tour.id, sceneNameFromFile(file.name) || "Neue Szene");
        if ("error" in result) {
          toast.error(`„${file.name}“ konnte nicht angelegt werden`, { description: result.error });
          continue;
        }
        // Zur ersten neuen Szene springen, die weiteren im Hintergrund füllen
        useEditorStore.getState().addScene(result.scene, queue.length === 0);
        queue.push({ sceneId: result.scene.id, file });
      }

      setUploads((all) => ({
        ...all,
        ...Object.fromEntries(queue.map((q) => [q.sceneId, { file: q.file, progress: 0 }])),
      }));
      for (const { sceneId, file } of queue) await uploadToScene(sceneId, file);
    },
    [uploadToScene]
  );

  return { uploads, addFiles, uploadToScene };
}
