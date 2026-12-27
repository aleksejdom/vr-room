"use client";

import { Flag, ImageUp, Loader2, Ruler, ScanEye } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { makeStartScene, renameScene } from "@/components/editor/SceneList";
import { rejectToast } from "@/components/editor/SceneUploadZone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SceneUpload } from "@/hooks/useSceneUploads";
import { MAX_UPLOAD_BYTES, PANORAMA_ACCEPT } from "@/lib/upload";
import { formatFileSize } from "@/lib/utils";
import { useActiveScene, useEditorStore } from "@/store/editorStore";

/** Einstellungen der geöffneten Szene */
export function ScenePanel({
  uploads,
  onReplace,
  onSaveView,
}: {
  uploads: Record<string, SceneUpload>;
  onReplace: (sceneId: string, file: File) => void;
  onSaveView: () => void;
}) {
  const scene = useActiveScene();
  const startSceneId = useEditorStore((s) => s.tour?.startSceneId ?? s.tour?.scenes[0]?.id);
  const setLevelPanelOpen = useEditorStore((s) => s.setLevelPanelOpen);
  const upload = scene && uploads[scene.id];

  const { getInputProps, open } = useDropzone({
    onDropAccepted: ([file]) => scene && onReplace(scene.id, file),
    onDropRejected: rejectToast,
    accept: PANORAMA_ACCEPT,
    maxSize: MAX_UPLOAD_BYTES,
    multiple: false,
    noClick: true,
    noKeyboard: true,
    noDrag: true,
  });

  if (!scene) {
    return <p className="p-6 text-center text-sm text-muted-foreground">Öffne zuerst eine Szene.</p>;
  }
  const image = scene.panoramaImage;
  const isStart = scene.id === startSceneId;

  return (
    <div className="space-y-6 p-4">
      <div className="space-y-2">
        <Label htmlFor="scene-name">Name der Szene</Label>
        <Input
          key={`${scene.id}-${scene.name}`}
          id="scene-name"
          defaultValue={scene.name}
          maxLength={100}
          onBlur={(e) => renameScene(scene, e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      </div>

      <div className="space-y-2">
        <Button
          variant="outline"
          className="w-full justify-start"
          onClick={() => makeStartScene(scene)}
          disabled={isStart}
        >
          <Flag />
          {isStart ? "Rundgang beginnt hier" : "Rundgang hier beginnen"}
        </Button>
        {image && (
          <>
            <Button variant="outline" className="w-full justify-start" onClick={onSaveView}>
              <ScanEye />
              Blickrichtung als Startansicht
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setLevelPanelOpen(true)}
            >
              <Ruler />
              Horizont begradigen
            </Button>
          </>
        )}
      </div>

      {image && (
        <div className="space-y-3 border-t pt-5">
          <div>
            <h3 className="text-sm font-semibold">Panorama</h3>
            <p className="text-sm text-muted-foreground">
              {image.width && image.height ? `${image.width} × ${image.height} Pixel` : "Größe unbekannt"}
              {image.fileSize ? `, ${formatFileSize(image.fileSize)}` : ""}
            </p>
          </div>
          <input {...getInputProps()} />
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={open}
            disabled={!!upload && !upload.error}
          >
            {upload && !upload.error ? <Loader2 className="animate-spin" /> : <ImageUp />}
            Bild austauschen
          </Button>
          <p className="text-sm text-muted-foreground">
            {upload?.error ?? "Hotspots und Startansicht bleiben erhalten."}
          </p>
        </div>
      )}
    </div>
  );
}
